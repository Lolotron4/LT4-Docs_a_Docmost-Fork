// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Wer darf das gemeinsame Spiel einer Seite sehen? Angemeldete Personen, die die Seite öffnen dürfen, und Gäste mit
// gültigem Link (Ablauf, Passwort und Gast-Freigabe prüft der Gastzugang).
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { randomUUID } from 'node:crypto';
import { FastifyReply, FastifyRequest } from 'fastify';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { Page, User, Workspace } from '@docmost/db/types/entity.types';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PageAccessService } from '../../core/page/page-access/page-access.service';
import { EnvironmentService } from '../../integrations/environment/environment.service';
import { canEditPage, findPageOrFail } from '../common/page-guards';
import { cleanGuestName, GuestWriteService } from '../guest-write/guest-write.service';
import {
  createGuestPlayToken, GUEST_PLAY_COOKIE, GUEST_PLAY_DAYS, GuestPlayer, isGuest, PageKey, parsePageKey, Player, readGuestPlayToken,
} from './page-games';

/** Schaut nur zu: passt zu keinem Platz */
const NOBODY = '00000000-0000-0000-0000-000000000000';

@Injectable()
export class PageGameAccessService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly pageRepo: PageRepo,
    private readonly pageAccess: PageAccessService,
    private readonly guests: GuestWriteService,
    private readonly env: EnvironmentService,
  ) {}

  /** Gehört das Spiel zu einem Block auf einer Seite? */
  async keyOf(conversationId: string): Promise<PageKey | null> {
    const row = await this.db.selectFrom('lt4ChatConversations').select('pairKey').where('id', '=', conversationId).where('kind', '=', 'game').executeTakeFirst();
    return parsePageKey(row?.pairKey);
  }

  /** Seite samt Inhalt, mit Rechteprüfung */
  async page(player: Player, pageId: string): Promise<{ page: Page; canEdit: boolean }> {
    if (isGuest(player)) {
      if (player.guestPage !== pageId) throw new NotFoundException('Page not found');
      return { page: await findPageOrFail(this.pageRepo, pageId, player, true), canEdit: false };
    }
    const page = await findPageOrFail(this.pageRepo, pageId, player, true);
    await this.pageAccess.validateCanView(page, player);
    return { page, canEdit: await canEditPage(this.pageAccess, page, player) };
  }

  async assertGame(player: Player, key: PageKey, conversationId: string) {
    if (isGuest(player)) {
      if (player.guestPage !== key.pageId) throw new NotFoundException('Game not found');
      return;
    }
    // Wer mitspielt, darf die Partie auch aus dem Freunde-Menü zu Ende spielen
    const member = await this.db
      .selectFrom('lt4ChatMembers')
      .select('userId')
      .where('conversationId', '=', conversationId)
      .where('userId', '=', player.id)
      .executeTakeFirst();
    if (member) return;
    const page = await findPageOrFail(this.pageRepo, key.pageId, player as User);
    await this.pageAccess.validateCanView(page, player as User);
  }

  async guest(pageId: string, workspace: Workspace, req: FastifyRequest): Promise<GuestPlayer> {
    const { page } = await this.guests.open(pageId, workspace, req);
    const known = readGuestPlayToken((req as any).cookies?.[GUEST_PLAY_COOKIE], workspace.id, this.env.getAppSecret());
    return { id: known?.id ?? NOBODY, name: known?.name ?? '', workspaceId: workspace.id, guestPage: page.id };
  }

  /** Mitspielen: Name merken, beim ersten Mal mit neuer Kennung */
  nameGuest(guest: GuestPlayer, rawName: string | undefined, res: FastifyReply): GuestPlayer {
    const name = cleanGuestName(rawName ?? '').slice(0, 30) || guest.name || '?';
    const next = { ...guest, id: guest.id === NOBODY ? randomUUID() : guest.id, name };
    const exp = Date.now() + GUEST_PLAY_DAYS * 86_400_000;
    res.setCookie(GUEST_PLAY_COOKIE, createGuestPlayToken({ id: next.id, name, exp }, guest.workspaceId, this.env.getAppSecret()), {
      httpOnly: true, sameSite: 'lax', path: '/', secure: this.env.isHttps(), expires: new Date(exp),
    });
    return next;
  }
}
