// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Alte Seitenverläufe (page_history) löschen.
//
// - einzelne Versionen im Verlaufsfenster einer Seite
// - gesammelt: Versionen älter als X Tage, wahlweise ganz löschen oder
//   "ausdünnen" (pro Tag nur die letzte Version behalten); die neuesten N
//   Versionen jeder Seite bleiben immer erhalten
// - automatisch nach Zeitplan (Einstellung im Arbeitsbereich)
//
// Erlaubt nur mit dem Rollenrecht "history_delete". Jede Löschung landet im
// Audit-Log.
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User } from '@docmost/db/types/entity.types';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PageAccessService } from '../../core/page/page-access/page-access.service';
import { AUDIT_SERVICE, IAuditService } from '../../integrations/audit/audit.service';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import { hasPermission } from '../roles/role-store';

export type CleanupMode = 'all' | 'thin';

export interface CleanupRule {
  /** Nur Versionen, die älter als so viele Tage sind (0 = alle). */
  olderThanDays: number;
  /** Die neuesten N Versionen jeder Seite bleiben immer erhalten. */
  keepLatest: number;
  /** all = löschen, thin = pro Tag die letzte Version behalten. */
  mode: CleanupMode;
  /** Zeitzone für "pro Tag" beim Ausdünnen. */
  timeZone?: string;
}

export interface CleanupScope {
  spaceId?: string | null;
  pageId?: string | null;
}

export interface AutoCleanupSettings extends CleanupRule {
  enabled: boolean;
  lastRunAt: string | null;
  lastDeleted: number | null;
}

const SETTINGS_KEY = 'lt4PageHistoryCleanup';
const AUTO_INTERVAL_MS = 6 * 60 * 60 * 1000;
const AUTO_MIN_GAP_MS = 20 * 60 * 60 * 1000; // höchstens etwa einmal am Tag
const DELETE_CHUNK = 2000;

export const DEFAULT_AUTO_SETTINGS: AutoCleanupSettings = {
  enabled: false,
  olderThanDays: 180,
  keepLatest: 10,
  mode: 'thin',
  timeZone: 'Europe/Berlin',
  lastRunAt: null,
  lastDeleted: null,
};

export function validTimeZone(tz: unknown): string {
  if (typeof tz !== 'string' || !tz) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

function clampInt(v: unknown, min: number, max: number, fallback: number) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function normalizeRule(r: Partial<CleanupRule> | null | undefined): CleanupRule {
  return {
    olderThanDays: clampInt(r?.olderThanDays, 0, 3650, 90),
    keepLatest: clampInt(r?.keepLatest, 0, 1000, 1),
    mode: r?.mode === 'thin' ? 'thin' : 'all',
    timeZone: validTimeZone(r?.timeZone),
  };
}

function normalizeAuto(raw: any): AutoCleanupSettings {
  const base = { ...DEFAULT_AUTO_SETTINGS, ...(raw && typeof raw === 'object' ? raw : {}) };
  const rule = normalizeRule(base);
  return {
    ...rule,
    // Automatisch nie "alles" löschen: mindestens 1 Tag alt
    olderThanDays: Math.max(1, rule.olderThanDays),
    enabled: base.enabled === true,
    lastRunAt: typeof base.lastRunAt === 'string' ? base.lastRunAt : null,
    lastDeleted: typeof base.lastDeleted === 'number' ? base.lastDeleted : null,
  };
}

@Injectable()
export class PageHistoryCleanupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Lt4PageHistoryCleanup');
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly pageRepo: PageRepo,
    private readonly pageAccessService: PageAccessService,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.runAutoCleanup(), AUTO_INTERVAL_MS);
    this.timer.unref?.();
    setTimeout(() => void this.runAutoCleanup(), 3 * 60_000).unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  assertAllowed(user: User) {
    if (!hasPermission(user, 'history_delete')) throw new ForbiddenException();
  }

  // ------------------------------------------------------------ Überblick

  async overview(user: User) {
    this.assertAllowed(user);
    const total = await sql<{
      versions: string;
      pages: string;
      bytes: string | null;
      oldest: Date | null;
    }>`
      SELECT count(*)::text AS versions,
             count(DISTINCT page_id)::text AS pages,
             sum(pg_column_size(content))::text AS bytes,
             min(created_at) AS oldest
      FROM page_history
      WHERE workspace_id = ${user.workspaceId}
    `.execute(this.db);

    const bySpace = await sql<{
      spaceId: string;
      name: string | null;
      versions: string;
      bytes: string | null;
    }>`
      SELECT s.id AS "spaceId", s.name AS name,
             count(*)::text AS versions,
             sum(pg_column_size(ph.content))::text AS bytes
      FROM page_history ph
      JOIN pages p ON p.id = ph.page_id
      JOIN spaces s ON s.id = p.space_id
      WHERE ph.workspace_id = ${user.workspaceId}
      GROUP BY s.id, s.name
      ORDER BY count(*) DESC
    `.execute(this.db);

    const t = total.rows[0];
    return {
      stats: {
        versions: Number(t?.versions ?? 0),
        pages: Number(t?.pages ?? 0),
        bytes: Number(t?.bytes ?? 0),
        oldest: t?.oldest ?? null,
      },
      spaces: bySpace.rows.map((r) => ({
        spaceId: r.spaceId,
        name: r.name,
        versions: Number(r.versions),
        bytes: Number(r.bytes ?? 0),
      })),
      auto: await this.getAutoSettings(user.workspaceId),
    };
  }

  // ---------------------------------------------------- einzelne Versionen

  async deleteVersions(historyIds: string[], user: User) {
    this.assertAllowed(user);
    const ids = [...new Set(historyIds)];
    if (ids.length === 0) return { deleted: 0 };

    const rows = await this.db
      .selectFrom('pageHistory')
      .select(['id', 'pageId', 'createdAt', 'title'])
      .where('id', 'in', ids)
      .where('workspaceId', '=', user.workspaceId)
      .execute();
    if (rows.length !== ids.length) throw new NotFoundException('Page history not found');

    const byPage = new Map<string, typeof rows>();
    for (const r of rows) {
      const list = byPage.get(r.pageId) ?? [];
      list.push(r);
      byPage.set(r.pageId, list);
    }
    const pages = new Map<string, { spaceId: string; title: string | null }>();
    for (const pageId of byPage.keys()) {
      const page = await this.pageRepo.findById(pageId);
      if (!page || page.workspaceId !== user.workspaceId) {
        throw new NotFoundException('Page not found');
      }
      await this.pageAccessService.validateCanView(page, user);
      pages.set(pageId, { spaceId: page.spaceId, title: page.title });
    }

    const res = await this.db
      .deleteFrom('pageHistory')
      .where('id', 'in', ids)
      .where('workspaceId', '=', user.workspaceId)
      .executeTakeFirst();

    for (const [pageId, list] of byPage) {
      const page = pages.get(pageId);
      this.auditService.log({
        event: AuditEvent.PAGE_HISTORY_DELETED,
        resourceType: AuditResource.PAGE,
        resourceId: pageId,
        spaceId: page?.spaceId,
        metadata: {
          pageTitle: page?.title ?? null,
          count: list.length,
          versions: list
            .map((r) => new Date(r.createdAt).toISOString())
            .sort()
            .slice(0, 50),
        },
      });
    }
    return { deleted: Number(res.numDeletedRows ?? 0) };
  }

  // ------------------------------------------------------------ gesammelt

  private async checkScope(scope: CleanupScope, user: User) {
    if (scope.pageId) {
      const page = await this.pageRepo.findById(scope.pageId);
      if (!page || page.workspaceId !== user.workspaceId) {
        throw new NotFoundException('Page not found');
      }
      await this.pageAccessService.validateCanView(page, user);
      return { spaceId: page.spaceId, pageTitle: page.title };
    }
    if (scope.spaceId) {
      const space = await this.db
        .selectFrom('spaces')
        .select(['id', 'name'])
        .where('id', '=', scope.spaceId)
        .where('workspaceId', '=', user.workspaceId)
        .executeTakeFirst();
      if (!space) throw new NotFoundException('Space not found');
      return { spaceId: space.id, spaceName: space.name };
    }
    return {};
  }

  /** Kandidaten: id + Größe der Versionen, die die Regel löschen würde. */
  private async candidates(workspaceId: string, scope: CleanupScope, rule: CleanupRule) {
    const tz = validTimeZone(rule.timeZone);
    const cutoff = new Date(Date.now() - rule.olderThanDays * 24 * 60 * 60 * 1000);
    const spaceFilter = scope.spaceId
      ? sql`AND ph.page_id IN (SELECT id FROM pages WHERE space_id = ${scope.spaceId} AND workspace_id = ${workspaceId})`
      : sql``;
    const pageFilter = scope.pageId ? sql`AND ph.page_id = ${scope.pageId}` : sql``;
    const thinFilter = rule.mode === 'thin' ? sql`AND r.day_rn > 1` : sql``;

    const result = await sql<{ id: string; pageId: string; size: number }>`
      WITH r AS (
        SELECT ph.id, ph.page_id, ph.created_at,
               pg_column_size(ph.content) AS size,
               row_number() OVER (PARTITION BY ph.page_id ORDER BY ph.created_at DESC, ph.id DESC) AS rn,
               row_number() OVER (
                 PARTITION BY ph.page_id, (ph.created_at AT TIME ZONE ${tz})::date
                 ORDER BY ph.created_at DESC, ph.id DESC
               ) AS day_rn
        FROM page_history ph
        WHERE ph.workspace_id = ${workspaceId}
        ${spaceFilter}
        ${pageFilter}
      )
      SELECT r.id, r.page_id AS "pageId", coalesce(r.size, 0)::int AS size
      FROM r
      WHERE r.rn > ${rule.keepLatest}
        AND r.created_at < ${cutoff}
        ${thinFilter}
    `.execute(this.db);
    return result.rows;
  }

  async preview(scope: CleanupScope, ruleIn: Partial<CleanupRule>, user: User) {
    this.assertAllowed(user);
    await this.checkScope(scope, user);
    const rule = normalizeRule(ruleIn);
    const rows = await this.candidates(user.workspaceId, scope, rule);
    return {
      versions: rows.length,
      pages: new Set(rows.map((r) => r.pageId)).size,
      bytes: rows.reduce((s, r) => s + Number(r.size || 0), 0),
    };
  }

  private async deleteIds(workspaceId: string, ids: string[]) {
    let deleted = 0;
    for (let i = 0; i < ids.length; i += DELETE_CHUNK) {
      const chunk = ids.slice(i, i + DELETE_CHUNK);
      const res = await this.db
        .deleteFrom('pageHistory')
        .where('id', 'in', chunk)
        .where('workspaceId', '=', workspaceId)
        .executeTakeFirst();
      deleted += Number(res.numDeletedRows ?? 0);
    }
    return deleted;
  }

  async purge(scope: CleanupScope, ruleIn: Partial<CleanupRule>, user: User) {
    this.assertAllowed(user);
    if (scope.pageId && scope.spaceId) throw new BadRequestException();
    const info = await this.checkScope(scope, user);
    const rule = normalizeRule(ruleIn);
    const rows = await this.candidates(user.workspaceId, scope, rule);
    const bytes = rows.reduce((s, r) => s + Number(r.size || 0), 0);
    const pages = new Set(rows.map((r) => r.pageId)).size;
    const deleted = await this.deleteIds(
      user.workspaceId,
      rows.map((r) => r.id),
    );

    this.auditService.log({
      event: AuditEvent.PAGE_HISTORY_PURGED,
      resourceType: scope.pageId ? AuditResource.PAGE : scope.spaceId ? AuditResource.SPACE : AuditResource.WORKSPACE,
      resourceId: scope.pageId ?? scope.spaceId ?? user.workspaceId,
      spaceId: (info as any).spaceId,
      metadata: {
        ...info,
        count: deleted,
        pages,
        bytes,
        olderThanDays: rule.olderThanDays,
        keepLatest: rule.keepLatest,
        mode: rule.mode,
      },
    });
    return { deleted, pages, bytes };
  }

  // ----------------------------------------------------------- automatisch

  async getAutoSettings(workspaceId: string): Promise<AutoCleanupSettings> {
    const row = await this.db
      .selectFrom('workspaces')
      .select(sql<any>`settings->${SETTINGS_KEY}`.as('value'))
      .where('id', '=', workspaceId)
      .executeTakeFirst();
    return normalizeAuto(row?.value);
  }

  private async writeAutoSettings(workspaceId: string, value: AutoCleanupSettings) {
    await this.db
      .updateTable('workspaces')
      .set({
        settings: sql`jsonb_set(coalesce(settings, '{}'::jsonb), ${sql.lit(`{${SETTINGS_KEY}}`)}, ${JSON.stringify(value)}::text::jsonb)`,
      })
      .where('id', '=', workspaceId)
      .execute();
  }

  async updateAutoSettings(
    input: Partial<AutoCleanupSettings>,
    user: User,
  ): Promise<AutoCleanupSettings> {
    this.assertAllowed(user);
    const before = await this.getAutoSettings(user.workspaceId);
    const next = normalizeAuto({
      ...before,
      enabled: input.enabled,
      olderThanDays: input.olderThanDays,
      keepLatest: input.keepLatest,
      mode: input.mode,
      timeZone: input.timeZone ?? before.timeZone,
    });
    await this.writeAutoSettings(user.workspaceId, next);
    const pick = (s: AutoCleanupSettings) => ({
      enabled: s.enabled,
      olderThanDays: s.olderThanDays,
      keepLatest: s.keepLatest,
      mode: s.mode,
    });
    this.auditService.log({
      event: AuditEvent.PAGE_HISTORY_CLEANUP_UPDATED,
      resourceType: AuditResource.WORKSPACE,
      resourceId: user.workspaceId,
      changes: { before: pick(before), after: pick(next) },
    });
    return next;
  }

  async runAutoCleanup() {
    if (this.running) return;
    this.running = true;
    try {
      const rows = await sql<{ id: string; value: any }>`
        SELECT id, settings->${SETTINGS_KEY} AS value
        FROM workspaces
        WHERE (settings->${SETTINGS_KEY}->>'enabled')::boolean IS TRUE
      `.execute(this.db);
      for (const row of rows.rows) {
        const s = normalizeAuto(row.value);
        if (!s.enabled) continue;
        if (s.lastRunAt && Date.now() - new Date(s.lastRunAt).getTime() < AUTO_MIN_GAP_MS) continue;
        try {
          const list = await this.candidates(row.id, {}, s);
          const deleted = await this.deleteIds(row.id, list.map((r) => r.id));
          const bytes = list.reduce((a, r) => a + Number(r.size || 0), 0);
          // Einstellungen frisch lesen, damit eine gleichzeitige Änderung nicht verloren geht
          const fresh = await this.getAutoSettings(row.id);
          await this.writeAutoSettings(row.id, {
            ...fresh,
            lastRunAt: new Date().toISOString(),
            lastDeleted: deleted,
          });
          if (deleted > 0) {
            this.logger.log(`Workspace ${row.id}: ${deleted} alte Seitenversionen gelöscht`);
            await this.auditService.logWithContext(
              {
                event: AuditEvent.PAGE_HISTORY_PURGED,
                resourceType: AuditResource.WORKSPACE,
                resourceId: row.id,
                metadata: {
                  automatic: true,
                  count: deleted,
                  pages: new Set(list.map((r) => r.pageId)).size,
                  bytes,
                  olderThanDays: s.olderThanDays,
                  keepLatest: s.keepLatest,
                  mode: s.mode,
                },
              },
              { workspaceId: row.id, actorType: 'system' },
            );
          }
        } catch (err: any) {
          this.logger.warn(`Automatisches Aufräumen fehlgeschlagen (${row.id}): ${err?.message}`);
        }
      }
    } catch (err: any) {
      this.logger.warn(`Automatisches Aufräumen fehlgeschlagen: ${err?.message}`);
    } finally {
      this.running = false;
    }
  }
}
