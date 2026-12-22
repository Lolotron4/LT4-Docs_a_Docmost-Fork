// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Druckvorlagen: persönlich, für den Arbeitsbereich oder an einer Seite
// hinterlegt (als Vorlage oder als fertige PDF-Druckdatei).
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { normalizePrintConfig } from '@docmost/editor-ext';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User } from '@docmost/db/types/entity.types';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { AttachmentRepo } from '@docmost/db/repos/attachment/attachment.repo';
import { PageAccessService } from '../../core/page/page-access/page-access.service';
import { AttachmentService } from '../../core/attachment/services/attachment.service';
import { hasPermission } from '../roles/role-store';

export type PrintTemplateScope = 'private' | 'workspace' | 'page';

/** Obergrenze je Person, je Seite und für gemeinsame Vorlagen */
const MAX_PER_SCOPE = 100;

@Injectable()
export class PrintTemplateService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly pageRepo: PageRepo,
    private readonly attachmentRepo: AttachmentRepo,
    private readonly pageAccess: PageAccessService,
    private readonly attachments: AttachmentService,
  ) {}

  private mayShare(user: User) {
    return hasPermission(user as any, 'templates_create') || hasPermission(user as any, 'templates');
  }

  private async findPage(pageId: string, user: User) {
    const page = await this.pageRepo.findById(pageId);
    if (!page || page.deletedAt || page.workspaceId !== user.workspaceId) {
      throw new NotFoundException('Page not found');
    }
    return page;
  }

  /** null = Seite nicht einsehbar (z. B. gesperrt während einer Prüfung) */
  private async pageRights(pageId: string, user: User): Promise<{ canEdit: boolean } | null> {
    const page = await this.findPage(pageId, user);
    try {
      await this.pageAccess.validateCanView(page, user);
    } catch (err) {
      if (err instanceof ForbiddenException) return null;
      throw err;
    }
    try {
      await this.pageAccess.validateCanEdit(page, user);
      return { canEdit: true };
    } catch (err) {
      if (err instanceof ForbiddenException) return { canEdit: false };
      throw err;
    }
  }

  async list(user: User, pageId?: string) {
    const page = pageId ? await this.pageRights(pageId, user) : null;
    const rows = await this.db
      .selectFrom('lt4PrintTemplates as t')
      .leftJoin('users as u', 'u.id', 't.creatorId')
      .leftJoin('attachments as a', 'a.id', 't.attachmentId')
      .select([
        't.id',
        't.scope',
        't.name',
        't.config',
        't.creatorId',
        't.attachmentId',
        'u.name as creatorName',
        'a.fileName',
        'a.fileSize',
      ])
      .where('t.workspaceId', '=', user.workspaceId)
      .where((eb) =>
        eb.or([
          eb('t.scope', '=', 'workspace'),
          eb.and([eb('t.scope', '=', 'private'), eb('t.creatorId', '=', user.id)]),
          ...(page
            ? [eb.and([eb('t.scope', '=', 'page'), eb('t.pageId', '=', pageId)])]
            : []),
        ]),
      )
      .orderBy('t.name')
      .orderBy('t.id')
      .execute();
    return {
      items: rows.map(({ attachmentId, fileName, fileSize, ...r }) => ({
        ...r,
        config: normalizePrintConfig(r.config),
        file: attachmentId
          ? { id: attachmentId, name: fileName, size: Number(fileSize ?? 0) }
          : null,
        canEdit:
          r.scope === 'page'
            ? page.canEdit
            : r.scope === 'private' || this.canEditShared(user, r.creatorId),
      })),
      canShare: this.mayShare(user),
      canEditPage: page?.canEdit ?? false,
    };
  }

  private canEditShared(user: User, creatorId: string | null) {
    return (
      hasPermission(user as any, 'templates') ||
      (creatorId === user.id && hasPermission(user as any, 'templates_create'))
    );
  }

  async create(
    user: User,
    dto: {
      scope: PrintTemplateScope;
      name: string;
      config: unknown;
      pageId?: string;
      attachmentId?: string;
    },
  ) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Name is required');
    if ((dto.scope === 'page') !== !!dto.pageId || (dto.attachmentId && dto.scope !== 'page')) {
      throw new BadRequestException('Invalid print template');
    }
    if (dto.scope === 'workspace' && !this.mayShare(user)) throw new ForbiddenException();
    if (dto.pageId) {
      await this.pageAccess.validateCanEdit(await this.findPage(dto.pageId, user), user);
    }
    if (dto.attachmentId) {
      const file = await this.attachmentRepo.findById(dto.attachmentId);
      if (!file || file.workspaceId !== user.workspaceId || file.pageId !== dto.pageId) {
        throw new NotFoundException('File not found');
      }
      if (file.fileExt?.toLowerCase() !== '.pdf') {
        throw new BadRequestException('Only PDF files can be stored for printing');
      }
    }

    const { n } = await this.db
      .selectFrom('lt4PrintTemplates')
      .select((eb) => eb.fn.countAll().as('n'))
      .where('workspaceId', '=', user.workspaceId)
      .where('scope', '=', dto.scope)
      .$if(dto.scope === 'private', (qb) => qb.where('creatorId', '=', user.id))
      .$if(dto.scope === 'page', (qb) => qb.where('pageId', '=', dto.pageId))
      .executeTakeFirstOrThrow();
    if (Number(n) >= MAX_PER_SCOPE) {
      throw new BadRequestException('Too many print templates');
    }

    return this.db
      .insertInto('lt4PrintTemplates')
      .values({
        workspaceId: user.workspaceId,
        creatorId: user.id,
        scope: dto.scope,
        pageId: dto.pageId ?? null,
        attachmentId: dto.attachmentId ?? null,
        name,
        config: sql`${JSON.stringify(normalizePrintConfig(dto.config))}::text::jsonb`,
      })
      .returning(['id'])
      .executeTakeFirstOrThrow();
  }

  private async findEditable(id: string, user: User) {
    const row = await this.db
      .selectFrom('lt4PrintTemplates')
      .select(['id', 'scope', 'creatorId', 'pageId', 'attachmentId'])
      .where('id', '=', id)
      .where('workspaceId', '=', user.workspaceId)
      .executeTakeFirst();
    if (!row) throw new NotFoundException('Print template not found');
    if (row.scope === 'page') {
      await this.pageAccess.validateCanEdit(await this.findPage(row.pageId, user), user);
    } else if (row.scope === 'private') {
      if (row.creatorId !== user.id) throw new NotFoundException('Print template not found');
    } else if (!this.canEditShared(user, row.creatorId)) {
      throw new ForbiddenException();
    }
    return row;
  }

  async update(user: User, dto: { id: string; name?: string; config?: unknown }) {
    await this.findEditable(dto.id, user);
    const name = dto.name?.trim();
    if (dto.name !== undefined && !name) throw new BadRequestException('Name is required');
    await this.db
      .updateTable('lt4PrintTemplates')
      .set({
        ...(name ? { name } : {}),
        ...(dto.config
          ? { config: sql`${JSON.stringify(normalizePrintConfig(dto.config))}::text::jsonb` }
          : {}),
        updatedAt: new Date(),
      })
      .where('id', '=', dto.id)
      .execute();
    return { id: dto.id };
  }

  async remove(user: User, id: string) {
    const row = await this.findEditable(id, user);
    await this.db.deleteFrom('lt4PrintTemplates').where('id', '=', id).execute();
    if (row.attachmentId) {
      // Die PDF bleibt, falls sie (z. B. als PDF-Block) auch auf einer Seite steht.
      const { rows } = await sql`
        select 1 from pages
        where workspace_id = ${user.workspaceId}
          and content::text like ${`%${row.attachmentId}%`}
        limit 1
      `.execute(this.db);
      const file = rows.length ? null : await this.attachmentRepo.findById(row.attachmentId);
      if (file) await this.attachments.deleteAttachment(file);
    }
    return { id };
  }
}
