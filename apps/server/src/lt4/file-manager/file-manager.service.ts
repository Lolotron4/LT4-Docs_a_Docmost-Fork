// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Datei-Manager: Übersicht aller Dateien (Anhänge) pro Bereich und gesamt.
//
// Sichtbar ist eine Datei, wenn die Person Mitglied des Bereichs ist und die
// Seite öffnen darf, zu der die Datei gehört (Seitenrechte werden beachtet).
// Das ist dieselbe Regel wie beim Herunterladen über /api/files/…
// Dateien auf Seiten, die für die Person gerade durch eine Prüfung oder einen
// Lernpfad gesperrt sind, fehlen in Liste, Zählung, ZIP und beim Löschen.
//
// "Verwendet" heißt: die ID der Datei steht im Inhalt (oder Titelbild) einer
// Seite, die nicht im Papierkorb liegt. Die Verwendung wird bei jeder Abfrage
// frisch aus pages.content ermittelt, damit nie eine gerade eingefügte Datei
// als ungenutzt gelöscht wird.
//
// Löschen dürfen:
//   - Bereichs-Admins (wie im Docmost-Kern) und Personen mit dem Rollenrecht
//     "files" in allen Bereichen, die sie sehen,
//   - wer eine Datei hochgeladen hat, die eigene Datei, wenn sie nicht mehr
//     verwendet wird und die Person im Bereich Seiten bearbeiten darf.
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { MultipartFile } from '@fastify/multipart';
import * as path from 'path';
import { InjectKysely } from 'nestjs-kysely';
import { RawBuilder, sql } from 'kysely';
import * as JSZip from 'jszip';
import { Readable } from 'stream';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { SpaceMemberRepo } from '@docmost/db/repos/space/space-member.repo';
import { PagePermissionRepo } from '@docmost/db/repos/page/page-permission.repo';
import SpaceAbilityFactory from '../../core/casl/abilities/space-ability.factory';
import {
  SpaceCaslAction,
  SpaceCaslSubject,
} from '../../core/casl/interfaces/space-ability.type';
import { AttachmentService } from '../../core/attachment/services/attachment.service';
import { StorageService } from '../../integrations/storage/storage.service';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../integrations/audit/audit.service';
import {
  AuditEvent,
  AuditResource,
} from '../../common/events/audit-events';
import { hasPermission } from '../roles/role-store';
import { ExternalStorageRouter } from '../external-storage/external-storage.router';
import { CollaborationGateway } from '../../collaboration/collaboration.gateway';
import { AttachmentRepo } from '@docmost/db/repos/attachment/attachment.repo';
import { prepareFile } from '../../core/attachment/attachment.utils';
import { streamMultipartFile } from '../../common/helpers';
import { lockedPageIds } from '../common/page-locks';
import { fileUrl } from './file-node-attrs';

export const FILE_KINDS = [
  'image',
  'video',
  'audio',
  'pdf',
  'document',
  'archive',
  'other',
] as const;
export type FileKind = (typeof FILE_KINDS)[number];
export type FileStatus = 'used' | 'unused' | 'trash';
export type FileSort = 'date' | 'name' | 'size';

const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp', '.avif', '.heic', '.ico'];
const VIDEO_EXT = ['.mp4', '.mov', '.webm', '.mkv', '.avi', '.m4v'];
const AUDIO_EXT = ['.mp3', '.wav', '.ogg', '.m4a', '.flac', '.aac', '.opus'];
const DOC_EXT = [
  '.doc', '.docx', '.odt', '.rtf', '.txt', '.md', '.csv',
  '.xls', '.xlsx', '.ods', '.ppt', '.pptx', '.odp', '.epub', '.json', '.xml', '.html',
];
/** In diese Formate wandelt der Browser um (Datei ersetzen). */
const REPLACE_EXT = ['.mp3', '.ogg', '.wav'];
const ARCHIVE_EXT = ['.zip', '.rar', '.7z', '.tar', '.gz', '.tgz', '.bz2', '.xz'];

/** Ungenutzte Dateien, die jünger sind, werden beim Sammel-Löschen ausgelassen. */
export const BULK_DELETE_MIN_AGE_HOURS = 24;
/** Grenzen für das ZIP-Herunterladen. */
export const ZIP_MAX_FILES = 300;
export const ZIP_MAX_BYTES = 2 * 1024 * 1024 * 1024;

const UUID_RE = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

export interface ListOptions {
  spaceId?: string | null;
  query?: string | null;
  kind?: FileKind | 'all' | null;
  status?: FileStatus | 'all' | null;
  mine?: boolean;
  /** Dateien aus dem Papierkorb weglassen */
  hideTrash?: boolean;
  /** Nur diese Dateiendungen (klein, mit Punkt) */
  exts?: string[];
  sort?: FileSort;
  order?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}

interface VisibleRow {
  id: string;
  fileName: string;
  fileExt: string;
  mimeType: string | null;
  fileSize: string | number | null;
  filePath: string;
  type: string;
  createdAt: Date;
  creatorId: string;
  creatorName: string | null;
  creatorAvatarUrl: string | null;
  spaceId: string;
  spaceName: string;
  spaceSlug: string;
  pageId: string;
  pageTitle: string | null;
  pageSlugId: string;
  pageDeletedAt: Date | null;
  status: FileStatus;
  kind: FileKind;
  total?: string | number;
  totalSize?: string | number;
}

const sqlList = (items: string[]) => sql.join(items.map((i) => sql.lit(i)));

const kindSql = sql<FileKind>`case
  when a.mime_type like 'image/%' or lower(a.file_ext) in (${sqlList(IMAGE_EXT)}) then 'image'
  when a.mime_type like 'video/%' or lower(a.file_ext) in (${sqlList(VIDEO_EXT)}) then 'video'
  when a.mime_type like 'audio/%' or lower(a.file_ext) in (${sqlList(AUDIO_EXT)}) then 'audio'
  when lower(a.file_ext) = '.pdf' then 'pdf'
  when lower(a.file_ext) in (${sqlList(DOC_EXT)}) then 'document'
  when lower(a.file_ext) in (${sqlList(ARCHIVE_EXT)}) then 'archive'
  else 'other' end`;

@Injectable()
export class FileManagerService {
  private readonly logger = new Logger(FileManagerService.name);

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly spaceMemberRepo: SpaceMemberRepo,
    private readonly pagePermissionRepo: PagePermissionRepo,
    private readonly spaceAbility: SpaceAbilityFactory,
    private readonly attachmentService: AttachmentService,
    private readonly storageService: StorageService,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
    private readonly attachmentRepo: AttachmentRepo,
    private readonly collaborationGateway: CollaborationGateway,
    private readonly externalStorage: ExternalStorageRouter,
  ) {}

  // ---------------------------------------------------------------------------
  // Sichtbarkeit

  /** Bereiche, deren Dateien die Person sehen darf (bei spaceId nur dieser). */
  private async visibleSpaceIds(user: User, spaceId?: string | null) {
    if (spaceId) {
      const ability = await this.spaceAbility.createForUser(user, spaceId);
      if (ability.cannot(SpaceCaslAction.Read, SpaceCaslSubject.Page)) {
        throw new ForbiddenException();
      }
      return [spaceId];
    }
    return this.spaceMemberRepo.getUserSpaceIds(user.id);
  }

  /**
   * CTE-Teil: alle Verweise auf Datei-IDs in Seiteninhalten und Titelbildern
   * des Arbeitsbereichs (inkl. Papierkorb, getrennt markiert).
   */
  private usageCte(workspaceId: string): RawBuilder<unknown> {
    return sql`refs as (
      select distinct m[1]::uuid as att_id, p.id as page_id, (p.deleted_at is not null) as trashed
      from pages p
      cross join lateral regexp_matches(
        coalesce(p.content::text, '') || ' ' || coalesce(p.cover_photo, ''),
        ${UUID_RE}, 'g'
      ) as m
      where p.workspace_id = ${workspaceId}
      union
      -- hinterlegte Druckdateien (PDF) einer Seite
      select pt.attachment_id, p.id, (p.deleted_at is not null)
      from lt4_print_templates pt
      join pages p on p.id = pt.page_id
      where pt.workspace_id = ${workspaceId} and pt.attachment_id is not null
    ),
    usage as (
      select att_id, bool_or(not trashed) as live, bool_or(trashed) as in_trash
      from refs group by att_id
    )`;
  }

  /**
   * CTE "vis": alle Dateien, die die Person sehen darf, mit Status und Art.
   * Danach kann gefiltert, sortiert oder gezählt werden.
   */
  private async visibleCte(user: User, workspaceId: string, spaceIds: string[], extra?: RawBuilder<unknown>) {
    const withFiles = await this.db
      .selectFrom('attachments')
      .select('pageId')
      .distinct()
      .where('workspaceId', '=', workspaceId)
      .where('spaceId', 'in', spaceIds)
      .where('pageId', 'is not', null)
      .where('deletedAt', 'is', null)
      .execute();
    const locked = await lockedPageIds(withFiles.map((r) => r.pageId), user.id);
    return sql`with ${this.usageCte(workspaceId)},
    vis as (
      select
        a.id, a.file_name, a.file_ext, a.mime_type, a.file_size, a.file_path, a.type,
        a.created_at, a.creator_id,
        u.name as creator_name, u.avatar_url as creator_avatar_url,
        s.id as space_id, s.name as space_name, s.slug as space_slug,
        pages.id as page_id, pages.title as page_title, pages.slug_id as page_slug_id,
        pages.deleted_at as page_deleted_at,
        case
          when coalesce(us.live, false) then 'used'
          when coalesce(us.in_trash, false) or pages.deleted_at is not null then 'trash'
          else 'unused'
        end as status,
        ${kindSql} as kind
      from attachments a
      join pages on pages.id = a.page_id
      join spaces s on s.id = a.space_id
      left join users u on u.id = a.creator_id
      left join usage us on us.att_id = a.id
      where a.workspace_id = ${workspaceId}
        and a.deleted_at is null
        and a.ai_chat_id is null
        and a.type in ('file', 'page-cover')
        and a.space_id = any(${spaceIds}::uuid[])
        and ${this.pagePermissionRepo.canUserAccessPageExpression(user.id)}
        ${locked.length ? sql`and a.page_id <> all(${locked}::uuid[])` : sql``}
        ${extra ?? sql``}
    )`;
  }

  // ---------------------------------------------------------------------------
  // Rechte

  /** Bereiche, in denen die Person beliebige Dateien löschen darf. */
  private async manageableSpaces(user: User, spaceIds: string[]) {
    const all = hasPermission(user as any, 'files');
    const manage = new Set<string>();
    const edit = new Set<string>();
    for (const id of [...new Set(spaceIds)]) {
      const ability = await this.spaceAbility.createForUser(user, id);
      if (all || ability.can(SpaceCaslAction.Manage, SpaceCaslSubject.Settings)) {
        manage.add(id);
      }
      if (ability.can(SpaceCaslAction.Edit, SpaceCaslSubject.Page)) edit.add(id);
    }
    return { manage, edit };
  }

  private canDelete(
    user: User,
    row: Pick<VisibleRow, 'spaceId' | 'creatorId' | 'status'>,
    rights: { manage: Set<string>; edit: Set<string> },
  ) {
    if (rights.manage.has(row.spaceId)) return true;
    return (
      row.creatorId === user.id &&
      row.status !== 'used' &&
      rights.edit.has(row.spaceId)
    );
  }

  /** Umgewandelte Audiodatei anstelle des Originals speichern. */
  private canReplace(
    user: User,
    row: Pick<VisibleRow, 'spaceId' | 'creatorId' | 'kind' | 'type' | 'pageDeletedAt'>,
    rights: { manage: Set<string>; edit: Set<string> },
  ) {
    if (row.kind !== 'audio' || row.type !== 'file' || row.pageDeletedAt) return false;
    if (rights.manage.has(row.spaceId)) return true;
    return row.creatorId === user.id && rights.edit.has(row.spaceId);
  }

  // ---------------------------------------------------------------------------
  // Liste

  async list(user: User, workspace: Workspace, opts: ListOptions) {
    const spaceIds = await this.visibleSpaceIds(user, opts.spaceId);
    const limit = Math.min(Math.max(Number(opts.limit) || 50, 1), 200);
    const offset = Math.max(Number(opts.offset) || 0, 0);
    if (spaceIds.length === 0) {
      return { items: [], total: 0, totalSize: 0, limit, offset };
    }

    const filters: RawBuilder<unknown>[] = [];
    const q = (opts.query ?? '').trim().slice(0, 200);
    if (q) {
      const like = `%${q.toLowerCase().replace(/[\\%_]/g, '\\$&')}%`;
      filters.push(sql`(lower(file_name) like ${like} or lower(coalesce(page_title, '')) like ${like})`);
    }
    if (opts.kind && opts.kind !== 'all' && FILE_KINDS.includes(opts.kind as FileKind)) {
      filters.push(sql`kind = ${opts.kind}`);
    }
    if (opts.status && opts.status !== 'all') {
      filters.push(sql`status = ${opts.status}`);
    }
    if (opts.exts) filters.push(sql`lower(file_ext) = any(${opts.exts}::text[])`);
    if (opts.hideTrash) filters.push(sql`status <> 'trash'`);
    if (opts.mine) filters.push(sql`creator_id = ${user.id}`);

    const where = filters.length ? sql`where ${sql.join(filters, sql` and `)}` : sql``;
    const dir = opts.order === 'asc' ? sql`asc` : sql`desc`;
    const orderBy =
      opts.sort === 'name'
        ? sql`lower(file_name) ${dir}, id`
        : opts.sort === 'size'
          ? sql`coalesce(file_size, 0) ${dir}, id`
          : sql`created_at ${dir}, id`;

    const { rows } = await sql<VisibleRow>`${await this.visibleCte(user, workspace.id, spaceIds)}
      select *, count(*) over() as total, coalesce(sum(file_size) over(), 0)::float8 as total_size
      from vis ${where}
      order by ${orderBy}
      limit ${limit} offset ${offset}`.execute(this.db);

    const total = rows.length ? Number(rows[0].total) : 0;
    const totalSize = rows.length ? Number(rows[0].totalSize) : 0;
    const rights = await this.manageableSpaces(user, rows.map((r) => r.spaceId));
    const usage = await this.usageDetails(user, workspace.id, rows.map((r) => r.id));
    const external = await this.externalLocations(workspace.id, rows.map((r) => r.filePath));

    return {
      items: rows.map((r) => ({
        ...this.toItem(r),
        ...(external.has(r.filePath)
          ? {
              location: 'external',
              locationId: external.get(r.filePath)!.id,
              locationName: external.get(r.filePath)!.name,
            }
          : {}),
        usedIn: usage.get(r.id)?.pages ?? [],
        hiddenUsages: usage.get(r.id)?.hidden ?? 0,
        canDelete: this.canDelete(user, r, rights),
        canReplace: this.canReplace(user, r, rights),
      })),
      total,
      totalSize,
      limit,
      offset,
    };
  }

  /** Audiodateien, die auf Seiten des Bereichs eingebaut sind und die die Person hören darf. */
  async audioInSpace(user: User, workspaceId: string, spaceId: string, limit: number) {
    const spaceIds = await this.visibleSpaceIds(user, spaceId);
    const { rows } = await sql<VisibleRow>`${await this.visibleCte(user, workspaceId, spaceIds)}
      select * from vis
      where kind = 'audio' and type = 'file' and status = 'used' and page_deleted_at is null
      order by lower(coalesce(page_title, '')), page_id, lower(file_name), id
      limit ${limit}`.execute(this.db);
    return rows;
  }

  /** Bereiche mit sichtbaren Dateien einer Art (ohne Papierkorb) und deren Anzahl. */
  async spacesWithKind(user: User, workspace: Workspace, kind: FileKind, mine: boolean, exts?: string[]) {
    const spaceIds = await this.visibleSpaceIds(user);
    if (spaceIds.length === 0) return [];
    const { rows } = await sql<{ spaceId: string; spaceName: string; count: string }>`
      ${await this.visibleCte(user, workspace.id, spaceIds, mine ? sql`and a.creator_id = ${user.id}` : undefined)}
      select space_id, space_name, count(*) as count from vis
      where kind = ${kind} and status <> 'trash' ${exts ? sql`and lower(file_ext) = any(${exts}::text[])` : sql``}
      group by space_id, space_name
      order by lower(space_name)`.execute(this.db);
    return rows.map((r) => ({ id: r.spaceId, name: r.spaceName, count: Number(r.count) }));
  }

  private toItem(r: VisibleRow) {
    return {
      id: r.id,
      fileName: r.fileName,
      fileExt: r.fileExt,
      mimeType: r.mimeType,
      fileSize: r.fileSize == null ? null : Number(r.fileSize),
      type: r.type,
      kind: r.kind,
      status: r.status,
      createdAt: r.createdAt,
      creator: r.creatorId
        ? { id: r.creatorId, name: r.creatorName, avatarUrl: r.creatorAvatarUrl }
        : null,
      space: { id: r.spaceId, name: r.spaceName, slug: r.spaceSlug },
      page: {
        id: r.pageId,
        title: r.pageTitle,
        slugId: r.pageSlugId,
        deleted: !!r.pageDeletedAt,
      },
      // Externer Speicher überschreibt das in list() (externalLocations).
      location: 'internal' as string,
      locationId: null as string | null,
      locationName: null as string | null,
      url: fileUrl(r.id, r.fileName),
    };
  }

  /**
   * Speicherort aus dem externen Speicher (lt4_external_files): Pfad ->
   * Speicherziel. Fehlt ein Eintrag, liegt die Datei auf diesem Server.
   */
  private async externalLocations(workspaceId: string, paths: string[]) {
    const out = new Map<string, { id: string; name: string }>();
    const list = paths.filter(Boolean);
    if (list.length === 0) return out;
    const { rows } = await sql<{ filePath: string; id: string; name: string }>`
      select f.file_path, t.id, t.name
      from lt4_external_files f
      join lt4_storage_targets t on t.id = f.target_id
      where f.workspace_id = ${workspaceId} and f.file_path in (${sql.join(list)})`.execute(this.db);
    for (const r of rows) out.set(r.filePath, { id: r.id, name: r.name });
    return out;
  }

  /**
   * Seiten, in denen die Dateien vorkommen. Seiten, die die Person nicht
   * öffnen darf oder die gerade gesperrt sind, werden nur gezählt.
   */
  private async usageDetails(user: User, workspaceId: string, ids: string[]) {
    const out = new Map<
      string,
      {
        pages: { id: string; title: string | null; slugId: string; spaceSlug: string; spaceName: string; trashed: boolean }[];
        hidden: number;
      }
    >();
    if (ids.length === 0) return out;
    const patterns = ids.map((id) => `%${id}%`);
    const memberSpaces = await this.spaceMemberRepo.getUserSpaceIds(user.id);

    // hinterlegte Druckdateien (PDF) der Seite
    const printFiles = sql`coalesce((
      select string_agg(pt.attachment_id::text, ' ') from lt4_print_templates pt
      where pt.page_id = pages.id), '')`;

    const { rows } = await sql<{
      attId: string;
      pageId: string;
      title: string | null;
      slugId: string;
      spaceSlug: string;
      spaceName: string;
      trashed: boolean;
      visible: boolean;
    }>`
      select distinct m[1]::uuid as att_id, pages.id as page_id, pages.title, pages.slug_id,
        s.slug as space_slug, s.name as space_name,
        (pages.deleted_at is not null) as trashed,
        (pages.space_id = any(${memberSpaces}::uuid[])
          and ${this.pagePermissionRepo.canUserAccessPageExpression(user.id)}) as visible
      from pages
      join spaces s on s.id = pages.space_id
      cross join lateral regexp_matches(
        coalesce(pages.content::text, '') || ' ' || coalesce(pages.cover_photo, '') || ' ' || ${printFiles},
        ${UUID_RE}, 'g'
      ) as m
      where pages.workspace_id = ${workspaceId}
        and (coalesce(pages.content::text, '') || ' ' || coalesce(pages.cover_photo, '') || ' ' || ${printFiles}) like any(${patterns}::text[])
        and m[1] = any(${ids}::text[])
      order by trashed, pages.title
    `.execute(this.db);

    const locked = new Set(await lockedPageIds(rows.filter((r) => r.visible).map((r) => r.pageId), user.id));
    for (const r of rows) {
      const entry = out.get(r.attId) ?? { pages: [], hidden: 0 };
      if (r.visible && !locked.has(r.pageId)) {
        entry.pages.push({
          id: r.pageId,
          title: r.title,
          slugId: r.slugId,
          spaceSlug: r.spaceSlug,
          spaceName: r.spaceName,
          trashed: r.trashed,
        });
      } else {
        entry.hidden++;
      }
      out.set(r.attId, entry);
    }
    return out;
  }

  // ---------------------------------------------------------------------------
  // Übersicht

  async stats(user: User, workspace: Workspace, spaceId?: string | null) {
    const spaceIds = await this.visibleSpaceIds(user, spaceId);
    const empty = {
      count: 0,
      size: 0,
      unusedCount: 0,
      unusedSize: 0,
      trashCount: 0,
      trashSize: 0,
      byKind: [] as { kind: FileKind; count: number; size: number }[],
      bySpace: [] as { spaceId: string; name: string; slug: string; count: number; size: number; unusedSize: number }[],
      canManage: false,
      cleanableCount: 0,
      cleanableSize: 0,
      bulkMinAgeHours: BULK_DELETE_MIN_AGE_HOURS,
    };
    if (spaceIds.length === 0) return empty;

    const { rows } = await sql<{
      spaceId: string;
      spaceName: string;
      spaceSlug: string;
      kind: FileKind;
      status: FileStatus;
      count: string;
      size: number;
      oldCount: string;
      oldSize: number;
    }>`${await this.visibleCte(user, workspace.id, spaceIds)}
      select space_id, space_name, space_slug, kind, status,
        count(*) as count, coalesce(sum(file_size), 0)::float8 as size,
        count(*) filter (where created_at < now() - make_interval(hours => ${BULK_DELETE_MIN_AGE_HOURS})) as old_count,
        coalesce(sum(file_size) filter (where created_at < now() - make_interval(hours => ${BULK_DELETE_MIN_AGE_HOURS})), 0)::float8 as old_size
      from vis
      group by space_id, space_name, space_slug, kind, status`.execute(this.db);

    const rights = await this.manageableSpaces(user, rows.map((r) => r.spaceId));
    const byKind = new Map<FileKind, { kind: FileKind; count: number; size: number }>();
    const bySpace = new Map<string, (typeof empty.bySpace)[number]>();
    const result = { ...empty, byKind: [], bySpace: [] } as typeof empty;

    for (const r of rows) {
      const count = Number(r.count);
      const size = Number(r.size);
      result.count += count;
      result.size += size;
      if (r.status === 'unused') {
        result.unusedCount += count;
        result.unusedSize += size;
        if (rights.manage.has(r.spaceId)) {
          result.cleanableCount += Number(r.oldCount);
          result.cleanableSize += Number(r.oldSize);
        }
      }
      if (r.status === 'trash') {
        result.trashCount += count;
        result.trashSize += size;
      }
      const k = byKind.get(r.kind) ?? { kind: r.kind, count: 0, size: 0 };
      k.count += count;
      k.size += size;
      byKind.set(r.kind, k);
      const s = bySpace.get(r.spaceId) ?? {
        spaceId: r.spaceId,
        name: r.spaceName,
        slug: r.spaceSlug,
        count: 0,
        size: 0,
        unusedSize: 0,
      };
      s.count += count;
      s.size += size;
      if (r.status === 'unused') s.unusedSize += size;
      bySpace.set(r.spaceId, s);
    }
    result.byKind = [...byKind.values()].sort((a, b) => b.size - a.size);
    result.bySpace = [...bySpace.values()].sort((a, b) => b.size - a.size);
    result.canManage = rights.manage.size > 0;
    return result;
  }

  // ---------------------------------------------------------------------------
  // Löschen

  /** Die gewünschten Dateien, soweit die Person sie sehen darf. */
  async loadVisible(user: User, workspaceId: string, ids: string[]) {
    const spaceIds = await this.spaceMemberRepo.getUserSpaceIds(user.id);
    if (spaceIds.length === 0 || ids.length === 0) return [];
    const { rows } = await sql<VisibleRow>`${await this.visibleCte(
      user,
      workspaceId,
      spaceIds,
      sql`and a.id = any(${ids}::uuid[])`,
    )} select * from vis`.execute(this.db);
    return rows;
  }

  async deleteFiles(user: User, workspace: Workspace, ids: string[]) {
    const rows = await this.loadVisible(user, workspace.id, [...new Set(ids)]);
    const rights = await this.manageableSpaces(user, rows.map((r) => r.spaceId));
    let deleted = 0;
    let freed = 0;
    const skipped: string[] = [];
    const visibleIds = new Set(rows.map((r) => r.id));
    for (const id of ids) if (!visibleIds.has(id)) skipped.push(id);

    for (const r of rows) {
      if (!this.canDelete(user, r, rights)) {
        skipped.push(r.id);
        continue;
      }
      if (await this.deleteOne(r)) {
        deleted++;
        freed += Number(r.fileSize ?? 0);
      } else {
        skipped.push(r.id);
      }
    }
    return { deleted, freed, skipped };
  }

  /** Alle ungenutzten Dateien (älter als 24 h) löschen, die die Person verwalten darf. */
  async deleteUnused(
    user: User,
    workspace: Workspace,
    opts: { spaceId?: string | null; includeTrash?: boolean; dryRun?: boolean },
  ) {
    const spaceIds = await this.visibleSpaceIds(user, opts.spaceId);
    const statuses = opts.includeTrash ? ['unused', 'trash'] : ['unused'];
    if (spaceIds.length === 0) return { deleted: 0, freed: 0, count: 0, size: 0 };
    const { rows } = await sql<VisibleRow>`${await this.visibleCte(user, workspace.id, spaceIds)}
      select * from vis
      where status = any(${statuses}::text[])
        and created_at < now() - make_interval(hours => ${BULK_DELETE_MIN_AGE_HOURS})
      order by created_at
      limit 5000`.execute(this.db);

    const rights = await this.manageableSpaces(user, rows.map((r) => r.spaceId));
    const targets = rows.filter((r) => rights.manage.has(r.spaceId));
    const size = targets.reduce((s, r) => s + Number(r.fileSize ?? 0), 0);
    if (opts.dryRun) return { deleted: 0, freed: 0, count: targets.length, size };

    let deleted = 0;
    let freed = 0;
    for (const r of targets) {
      if (await this.deleteOne(r)) {
        deleted++;
        freed += Number(r.fileSize ?? 0);
      }
    }
    return { deleted, freed, count: targets.length, size };
  }

  private async deleteOne(r: VisibleRow): Promise<boolean> {
    try {
      await this.attachmentService.deleteAttachment({
        id: r.id,
        filePath: r.filePath,
      } as any);
    } catch (err: any) {
      this.logger.warn(`Datei ${r.id} nicht gelöscht: ${err?.message ?? err}`);
      return false;
    }
    this.auditService.log({
      event: AuditEvent.ATTACHMENT_DELETED,
      resourceType: AuditResource.ATTACHMENT,
      resourceId: r.id,
      spaceId: r.spaceId,
      changes: {
        before: {
          fileName: r.fileName,
          pageId: r.pageId,
          creatorId: r.creatorId,
        },
      },
      metadata: { source: 'file-manager', status: r.status, fileSize: Number(r.fileSize ?? 0) },
    });
    return true;
  }

  // ---------------------------------------------------------------------------
  // Ersetzen (Audio umwandeln)

  /**
   * Speichert die umgewandelte Datei unter derselben ID und löscht das
   * Original. Seiten, Freigaben und Verlauf zeigen über die ID weiter auf die
   * Datei; Name, Adresse und Größe werden in den Seiten nachgezogen.
   */
  async replaceAudio(user: User, workspace: Workspace, id: string, upload: MultipartFile) {
    const [row] = await this.loadVisible(user, workspace.id, [id]);
    if (!row) throw new NotFoundException('File not found');
    const rights = await this.manageableSpaces(user, [row.spaceId]);
    if (!this.canReplace(user, row, rights)) throw new ForbiddenException();

    const prepared = await prepareFile(Promise.resolve(upload), { skipBuffer: true });
    if (!REPLACE_EXT.includes(prepared.fileExtension)) {
      throw new BadRequestException('Only MP3, OGG and WAV files can replace an audio file');
    }
    // Neuer Name auch bei gleichem Format: das Original bleibt bis zum Schluss
    // liegen, und Browser zeigen keine zwischengespeicherte alte Fassung.
    const folder = path.posix.dirname(row.filePath);
    const fileName = freeName(prepared.fileName, prepared.fileExtension, [
      row.fileName,
      path.posix.basename(row.filePath),
    ]);
    const filePath = `${folder}/${fileName}`;

    const fileSize = await streamMultipartFile(upload, (stream) =>
      this.attachmentService.uploadToDrive(filePath, stream),
    ).catch(async (err) => {
      await this.storageService.delete(filePath).catch(() => undefined);
      throw err;
    });
    if (!fileSize) {
      await this.storageService.delete(filePath).catch(() => undefined);
      throw new BadRequestException('Failed to upload file');
    }

    // Vor dem Löschen merken: die neue Fassung soll am selben Ort liegen
    const target = (await this.externalLocations(workspace.id, [row.filePath])).get(row.filePath);

    const mimeType = prepared.mimeType;
    try {
      await this.attachmentRepo.updateAttachment(
        { fileName, filePath, fileExt: prepared.fileExtension, mimeType, fileSize, updatedAt: new Date() },
        row.id,
      );
    } catch (err) {
      await this.storageService.delete(filePath).catch(() => undefined);
      throw err;
    }
    await this.storageService.delete(row.filePath).catch((err: any) =>
      this.logger.warn(`Original von ${row.id} nicht gelöscht: ${err?.message ?? err}`),
    );
    if (target) {
      // Klappt es nicht, bleibt die neue Datei auf diesem Server
      await this.externalStorage.moveToExternal(filePath, workspace.id, target.id).catch((err: any) =>
        this.logger.warn(`${row.id} nicht wieder nach "${target.name}" ausgelagert: ${err?.message ?? err}`),
      );
    }

    const file = { id: row.id, fileName, mimeType, fileSize };
    for (const pageId of await this.livePagesWith(workspace.id, row.id)) {
      try {
        await this.collaborationGateway.handleYjsEvent('lt4UpdateFile', `page.${pageId}`, { file, user });
      } catch (err: any) {
        // Nicht schlimm: die alte Adresse liefert über die ID schon die neue Datei
        this.logger.warn(`Seite ${pageId} zeigt noch den alten Dateinamen: ${err?.message ?? err}`);
      }
    }

    this.auditService.log({
      event: AuditEvent.ATTACHMENT_UPLOADED,
      resourceType: AuditResource.ATTACHMENT,
      resourceId: row.id,
      spaceId: row.spaceId,
      changes: {
        before: { fileName: row.fileName, fileSize: Number(row.fileSize ?? 0) },
        after: { fileName, fileSize },
      },
      metadata: { source: 'file-manager', replaced: true, fileName, pageId: row.pageId },
    });
    return { ...file, url: fileUrl(row.id, fileName), before: Number(row.fileSize ?? 0) };
  }

  private async livePagesWith(workspaceId: string, fileId: string): Promise<string[]> {
    const { rows } = await sql<{ id: string }>`
      select id from pages
      where workspace_id = ${workspaceId} and deleted_at is null
        and content::text like ${`%${fileId}%`}`.execute(this.db);
    return rows.map((r) => r.id);
  }

  // ---------------------------------------------------------------------------
  // Mehrere Dateien als ZIP

  async zip(user: User, workspace: Workspace, ids: string[]) {
    const unique = [...new Set(ids)];
    if (unique.length === 0) throw new BadRequestException('No files selected');
    if (unique.length > ZIP_MAX_FILES) {
      throw new BadRequestException(`At most ${ZIP_MAX_FILES} files per ZIP`);
    }
    const rows = await this.loadVisible(user, workspace.id, unique);
    if (rows.length === 0) throw new BadRequestException('No files found');
    const total = rows.reduce((s, r) => s + Number(r.fileSize ?? 0), 0);
    if (total > ZIP_MAX_BYTES) {
      throw new BadRequestException('Selection is too large for one ZIP (max. 2 GB)');
    }

    const zip = new JSZip();
    const used = new Set<string>();
    const multiSpace = new Set(rows.map((r) => r.spaceId)).size > 1;
    for (const r of rows) {
      const base = `${multiSpace ? `${safeName(r.spaceName)}/` : ''}${safeName(r.fileName) || r.id}`;
      let name = base;
      for (let i = 2; used.has(name.toLowerCase()); i++) {
        const dot = base.lastIndexOf('.');
        name =
          dot > base.lastIndexOf('/') + 1
            ? `${base.slice(0, dot)} (${i})${base.slice(dot)}`
            : `${base} (${i})`;
      }
      used.add(name.toLowerCase());
      try {
        const stream = await this.storageService.readStream(r.filePath);
        zip.file(name, stream as Readable, { binary: true });
      } catch (err: any) {
        this.logger.warn(`Datei ${r.id} fehlt im Speicher: ${err?.message ?? err}`);
      }
    }
    return zip.generateNodeStream({
      type: 'nodebuffer',
      streamFiles: true,
      compression: 'STORE',
    });
  }
}

/** Dateiname, der noch nicht vergeben ist: lied.mp3, lied-2.mp3 … */
export function freeName(name: string, ext: string, taken: string[]) {
  const base = name.slice(0, name.length - ext.length).slice(0, 200) || 'audio';
  let out = `${base}${ext}`;
  for (let i = 2; taken.includes(out); i++) out = `${base.replace(/-\d+$/, '')}-${i}${ext}`;
  return out;
}

function safeName(name: string) {
  return (name ?? '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/^\.+/, '_')
    .slice(0, 180);
}
