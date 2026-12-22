// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Erweiterter Zugriff für Gäste geteilter Links: Mit einem zusätzlichen Passwort
// dürfen sie Kommentare und Notizen schreiben. Pro Freigabe sind mehrere Passwörter
// möglich; löscht man eins, verlieren nur die Gäste mit diesem Passwort den Zugriff.
//
// Der Zugriff kommt immer zusätzlich zu den normalen Prüfungen der Freigabe
// (Teilen erlaubt, Gast-Freigabe der Seite, Ablauf, Passwort des Links).
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { randomUUID } from 'node:crypto';
import { FastifyReply, FastifyRequest } from 'fastify';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { Page, User, Workspace } from '@docmost/db/types/entity.types';
import { EnvironmentService } from '../../integrations/environment/environment.service';
import { comparePasswordHash, hashPassword } from '../../common/helpers/utils';
import { ShareService } from '../../core/share/share.service';
import { WsService } from '../../ws/ws.service';
import { ShareGuardService } from '../share-guard/share-guard.service';
import { createGuestToken, parseGuestToken, verifyGuestToken } from './guest-token';
import { FailedAttempts } from './failed-attempts';

export const MAX_GUEST_PASSWORDS = 10;
export const GUEST_LOGIN_REQUIRED = 'LT4_GUEST_LOGIN_REQUIRED';
const COOKIE_PREFIX = 'lt4guest_';
const SESSION_DAYS = 7;

export type GuestSession = { guestId: string; passwordId: string; name: string };

type ShareRef = { id: string; workspaceId: string };

/** Zeilenumbrüche, Steuerzeichen und unsichtbare Richtungszeichen raus. */
export function cleanGuestName(raw: string) {
  return raw
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

@Injectable()
export class GuestWriteService {
  private readonly failures = new FailedAttempts();

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly env: EnvironmentService,
    private readonly shareService: ShareService,
    private readonly shareGuard: ShareGuardService,
    private readonly wsService: WsService,
  ) {}

  // ------------------------------------------------------------ Verwaltung

  async getSettings(shareId: string) {
    const [enabled, passwords] = await Promise.all([
      this.isEnabled(shareId),
      this.db
        .selectFrom('lt4ShareGuestPasswords')
        .select(['id', 'label', 'createdAt', 'lastUsedAt'])
        .where('shareId', '=', shareId)
        .orderBy('createdAt')
        .execute(),
    ]);
    return { enabled, passwords };
  }

  private async isEnabled(shareId: string) {
    const row = await this.db
      .selectFrom('lt4ShareSettings')
      .select('guestWrite')
      .where('shareId', '=', shareId)
      .executeTakeFirst();
    return !!row?.guestWrite;
  }

  async setEnabled(share: ShareRef, enabled: boolean) {
    await this.db
      .insertInto('lt4ShareSettings')
      .values({ shareId: share.id, workspaceId: share.workspaceId, guestWrite: enabled })
      .onConflict((oc) =>
        oc.column('shareId').doUpdateSet({ guestWrite: enabled, updatedAt: sql`now()` }),
      )
      .execute();
  }

  private passwordHashes(shareId: string) {
    return this.db
      .selectFrom('lt4ShareGuestPasswords')
      .select(['id', 'passwordHash'])
      .where('shareId', '=', shareId)
      .execute();
  }

  private async findPassword(shareId: string, password: string) {
    const rows = await this.passwordHashes(shareId);
    const matches = await Promise.all(
      rows.map((r) => comparePasswordHash(password, r.passwordHash)),
    );
    return rows.find((_, i) => matches[i]) ?? null;
  }

  async addPassword(share: ShareRef, user: User, label: string | undefined, password: string) {
    const rows = await this.passwordHashes(share.id);
    if (rows.length >= MAX_GUEST_PASSWORDS) {
      throw new BadRequestException('Too many passwords for this link');
    }
    if (await this.findPassword(share.id, password)) {
      throw new BadRequestException('This password is already in use for this link');
    }
    await this.db
      .insertInto('lt4ShareGuestPasswords')
      .values({
        shareId: share.id,
        workspaceId: share.workspaceId,
        label: cleanGuestName(label ?? '') || `#${rows.length + 1}`,
        passwordHash: await hashPassword(password),
        creatorId: user.id,
      })
      .execute();
  }

  async removePassword(share: ShareRef, passwordId: string, deleteContent: boolean) {
    const row = await this.db
      .selectFrom('lt4ShareGuestPasswords')
      .select(['id', 'label'])
      .where('id', '=', passwordId)
      .where('shareId', '=', share.id)
      .executeTakeFirst();
    if (!row) throw new NotFoundException('Password not found');

    const deleted = await this.db.transaction().execute(async (trx) => {
      const comments = deleteContent
        ? await trx
            .deleteFrom('comments')
            .where('guestPasswordId', '=', row.id)
            .returning(['id', 'pageId', 'spaceId'])
            .execute()
        : [];
      if (deleteContent) {
        await trx.deleteFrom('lt4PageNotes').where('guestPasswordId', '=', row.id).execute();
      }
      await trx.deleteFrom('lt4ShareGuestPasswords').where('id', '=', row.id).execute();
      return comments;
    });
    for (const c of deleted) {
      void this.wsService.emitCommentEvent(c.spaceId, c.pageId, {
        operation: 'commentDeleted',
        pageId: c.pageId,
        commentId: c.id,
      });
    }
    return { label: row.label };
  }

  // ------------------------------------------------------------ Gäste

  /** Geteilte Seite mit allen üblichen Prüfungen öffnen und den Gast-Zugang lesen. */
  async open(pageId: string, workspace: Workspace, req: FastifyRequest) {
    const { page, share } = await this.shareService.getSharedPage({ pageId }, workspace.id, {
      includeContent: false,
    });
    if (!(await this.shareService.isSharingAllowed(workspace.id, share.spaceId))) {
      throw new NotFoundException('Shared page not found');
    }
    await this.shareGuard.assertAccess({ id: share.id, workspaceId: workspace.id }, req);
    const enabled = await this.isEnabled(share.id);
    const session = enabled ? await this.readSession(share.id, req) : null;
    return { page, shareId: share.id as string, enabled, session };
  }

  async openForWriting(
    pageId: string,
    workspace: Workspace,
    req: FastifyRequest,
  ): Promise<{ page: Page; session: GuestSession }> {
    const { page, session } = await this.open(pageId, workspace, req);
    if (!session) {
      throw new ForbiddenException({
        statusCode: 403,
        message: 'Extended access required',
        error: GUEST_LOGIN_REQUIRED,
      });
    }
    return { page, session };
  }

  private async readSession(shareId: string, req: FastifyRequest): Promise<GuestSession | null> {
    const token = parseGuestToken((req as any).cookies?.[COOKIE_PREFIX + shareId]);
    if (!token) return null;
    const row = await this.db
      .selectFrom('lt4ShareGuestPasswords')
      .select('passwordHash')
      .where('id', '=', token.passwordId)
      .where('shareId', '=', shareId)
      .executeTakeFirst();
    if (!row || !verifyGuestToken(token, shareId, row.passwordHash, this.env.getAppSecret())) {
      return null;
    }
    return { guestId: token.guestId, passwordId: token.passwordId, name: token.name };
  }

  async unlock(
    dto: { pageId: string; name: string; password: string },
    workspace: Workspace,
    req: FastifyRequest,
    res: FastifyReply,
  ) {
    const { shareId, enabled } = await this.open(dto.pageId, workspace, req);
    if (!enabled) throw new ForbiddenException('Extended access is turned off for this link');
    const name = cleanGuestName(dto.name);
    if (!name) throw new BadRequestException('Name is required');

    const key = `${shareId}|${req.ip}`;
    if (this.failures.isBlocked(key)) {
      throw new HttpException('Too many requests', HttpStatus.TOO_MANY_REQUESTS);
    }
    const match = await this.findPassword(shareId, dto.password);
    if (!match) {
      this.failures.add(key);
      throw new BadRequestException('Wrong password');
    }

    const exp = Date.now() + SESSION_DAYS * 86400_000;
    const token = createGuestToken(
      { exp, passwordId: match.id, guestId: randomUUID(), name },
      shareId,
      match.passwordHash,
      this.env.getAppSecret(),
    );
    res.setCookie(COOKIE_PREFIX + shareId, token, {
      ...this.cookieOptions(),
      expires: new Date(exp),
    });
    await this.db
      .updateTable('lt4ShareGuestPasswords')
      .set({ lastUsedAt: new Date() })
      .where('id', '=', match.id)
      .execute();
    return { enabled: true, name };
  }

  async lock(pageId: string, workspace: Workspace, req: FastifyRequest, res: FastifyReply) {
    const { shareId, enabled } = await this.open(pageId, workspace, req);
    res.clearCookie(COOKIE_PREFIX + shareId, this.cookieOptions());
    return { enabled, name: null };
  }

  private cookieOptions() {
    return {
      httpOnly: true,
      sameSite: 'lax' as const,
      path: '/',
      secure: this.env.isHttps(),
    };
  }
}
