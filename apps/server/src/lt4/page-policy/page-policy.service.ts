// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Seitenregeln: Seitenschutz pro Seite und Löschanfragen.
// Die Prüfungen für den Kern stehen in page-policy-gate.ts.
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
import { Page, User } from '@docmost/db/types/entity.types';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import SpaceAbilityFactory from '../../core/casl/abilities/space-ability.factory';
import {
  SpaceCaslAction,
  SpaceCaslSubject,
} from '../../core/casl/interfaces/space-ability.type';
import { PageAccessService } from '../../core/page/page-access/page-access.service';
import { PageService } from '../../core/page/services/page.service';
import { NotificationService } from '../../core/notification/notification.service';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../integrations/audit/audit.service';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import { getPageTitle } from '../../common/helpers';
import { hasPermission } from '../roles/role-store';
import {
  FLAG_OF,
  NO_PROTECTION,
  PagePolicyGate,
  ProtectedAction,
  ProtectionFlags,
  SpacePagePolicy,
  canCreateRootPage,
  canDeleteDirectly,
  isPageManager,
  setPagePolicyGate,
} from './page-policy-gate';

export const DELETE_REQUESTED_NOTIFICATION = 'lt4.delete_requested';
export const DELETE_DECIDED_NOTIFICATION = 'lt4.delete_decided';

const COLUMN_OF: Record<keyof ProtectionFlags, string> = {
  noCopy: 'no_copy',
  noOffline: 'no_offline',
  noOtherSpace: 'no_other_space',
  noExport: 'no_export',
  noDelete: 'no_delete',
};

const FLAG_KEYS = Object.keys(COLUMN_OF) as (keyof ProtectionFlags)[];

const NO_SPACE_POLICY: SpacePagePolicy = { ...NO_PROTECTION, directDelete: false };

function pickFlags(row: Partial<ProtectionFlags> | null | undefined): ProtectionFlags {
  const flags = { ...NO_PROTECTION };
  for (const k of FLAG_KEYS) flags[k] = !!row?.[k];
  return flags;
}

/** Höchstens so viele Ebenen nach oben/unten (Schutz gegen Schleifen). */
const MAX_DEPTH = 200;

type ProtectionRow = ProtectionFlags & { pageId: string; includeChildren: boolean };

export interface SetProtectionInput extends Partial<ProtectionFlags> {
  pageId: string;
  includeChildren: boolean;
}

export interface SetSpacePolicyInput extends Partial<SpacePagePolicy> {
  spaceId: string;
}

@Injectable()
export class PagePolicyService implements PagePolicyGate, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PagePolicyService.name);

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly pageRepo: PageRepo,
    private readonly spaceAbility: SpaceAbilityFactory,
    private readonly pageAccess: PageAccessService,
    private readonly pageService: PageService,
    private readonly notificationService: NotificationService,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
  ) {}

  onModuleInit() {
    setPagePolicyGate(this);
  }

  onModuleDestroy() {
    setPagePolicyGate(null);
  }

  // ------------------------------------------------------------ Gate

  async isManager(user: Pick<User, 'id'> & Partial<User>, spaceId: string) {
    if (hasPermission(user, 'spaces')) return true;
    try {
      const ability = await this.spaceAbility.createForUser(user as User, spaceId);
      return ability.can(SpaceCaslAction.Manage, SpaceCaslSubject.Settings);
    } catch {
      return false;
    }
  }

  /** Eigene Zeile (Tiefe 0) und Zeilen von Vorfahren, die an Unterseiten weitergeben. */
  private async ancestorRows(pageId: string): Promise<(ProtectionRow & { depth: number })[]> {
    const { rows } = await sql<any>`
      WITH RECURSIVE anc AS (
        SELECT id, parent_page_id, 0 AS depth FROM pages WHERE id = ${pageId}
        UNION ALL
        SELECT p.id, p.parent_page_id, anc.depth + 1
        FROM pages p JOIN anc ON p.id = anc.parent_page_id
        WHERE anc.depth < ${MAX_DEPTH}
      )
      SELECT pp.page_id, pp.no_copy, pp.no_offline, pp.no_other_space, pp.no_export,
             pp.no_delete, pp.include_children, anc.depth
      FROM anc JOIN lt4_page_protection pp ON pp.page_id = anc.id
      WHERE anc.depth = 0 OR pp.include_children
      ORDER BY anc.depth
    `.execute(this.db);
    // Kysely wandelt Spaltennamen (CamelCasePlugin) auch bei rohem SQL um
    return rows.map((r: any) => ({
      pageId: r.pageId ?? r.page_id,
      noCopy: !!(r.noCopy ?? r.no_copy),
      noOffline: !!(r.noOffline ?? r.no_offline),
      noOtherSpace: !!(r.noOtherSpace ?? r.no_other_space),
      noExport: !!(r.noExport ?? r.no_export),
      noDelete: !!(r.noDelete ?? r.no_delete),
      includeChildren: !!(r.includeChildren ?? r.include_children),
      depth: Number(r.depth),
    }));
  }

  async spacePolicy(spaceId: string): Promise<SpacePagePolicy> {
    if (!spaceId) return { ...NO_SPACE_POLICY };
    const row = await this.db
      .selectFrom('lt4SpacePagePolicy')
      .selectAll()
      .where('spaceId', '=', spaceId)
      .executeTakeFirst();
    if (!row) return { ...NO_SPACE_POLICY };
    return { ...pickFlags(row), directDelete: !!row.directDelete };
  }

  private async spaceFlagsOfPage(pageId: string): Promise<ProtectionFlags> {
    const page = await this.db
      .selectFrom('pages')
      .select('spaceId')
      .where('id', '=', pageId)
      .executeTakeFirst();
    return pickFlags(page ? await this.spacePolicy(page.spaceId) : null);
  }

  /** Schutz aus Seite, Vorfahren (die weitergeben) und Bereich. */
  async effectiveProtection(pageId: string): Promise<ProtectionFlags> {
    const flags = await this.spaceFlagsOfPage(pageId);
    for (const r of await this.ancestorRows(pageId)) {
      for (const k of FLAG_KEYS) {
        if (r[k]) flags[k] = true;
      }
    }
    return flags;
  }

  async treeBlocked(pageId: string, action: ProtectedAction): Promise<boolean> {
    const flag = FLAG_OF[action];
    if ((await this.effectiveProtection(pageId))[flag]) return true;
    const column = sql.ref(`pp.${COLUMN_OF[flag]}`);
    const { rows } = await sql<any>`
      WITH RECURSIVE d AS (
        SELECT id, 1 AS depth FROM pages WHERE parent_page_id = ${pageId} AND deleted_at IS NULL
        UNION ALL
        SELECT p.id, d.depth + 1 FROM pages p JOIN d ON p.parent_page_id = d.id
        WHERE p.deleted_at IS NULL AND d.depth < ${MAX_DEPTH}
      )
      SELECT 1 FROM d JOIN lt4_page_protection pp ON pp.page_id = d.id
      WHERE ${column} LIMIT 1
    `.execute(this.db);
    return rows.length > 0;
  }

  async blockedInList(
    rootId: string,
    pages: { id: string; parentPageId?: string | null }[],
    action: ProtectedAction,
  ): Promise<Set<string>> {
    const flag = FLAG_OF[action];
    if ((await this.spaceFlagsOfPage(rootId))[flag]) {
      return new Set(pages.map((p) => p.id));
    }
    const ids = pages.map((p) => p.id);
    const rows = ids.length
      ? await this.db
          .selectFrom('lt4PageProtection')
          .selectAll()
          .where('pageId', 'in', ids)
          .execute()
      : [];
    const own = new Map(rows.map((r) => [r.pageId, r]));
    // Erbt die Wurzel von ihren Vorfahren?
    const rootInherited = (await this.ancestorRows(rootId)).some(
      (r) => r.depth > 0 && r[flag],
    );
    const byId = new Map(pages.map((p) => [p.id, p]));
    const passesDown = new Map<string, boolean>();
    const passes = (id: string, guard = 0): boolean => {
      if (passesDown.has(id)) return passesDown.get(id)!;
      const r = own.get(id);
      let value = !!(r && r[flag] && r.includeChildren);
      if (!value) {
        const parentId = byId.get(id)?.parentPageId;
        value =
          id === rootId
            ? rootInherited
            : parentId && byId.has(parentId) && guard < MAX_DEPTH
              ? passes(parentId, guard + 1)
              : false;
      }
      passesDown.set(id, value);
      return value;
    };
    const blocked = new Set<string>();
    for (const p of pages) {
      const r = own.get(p.id);
      const inherited =
        p.id === rootId
          ? rootInherited
          : p.parentPageId && byId.has(p.parentPageId)
            ? passes(p.parentPageId)
            : false;
      if ((r && r[flag]) || inherited) blocked.add(p.id);
    }
    return blocked;
  }

  async clearDeleteRequest(pageId: string) {
    await this.db.deleteFrom('lt4PageDeleteRequests').where('pageId', '=', pageId).execute();
  }

  // ------------------------------------------------------------ Hilfen

  private async loadPage(pageId: string, user: User) {
    const page = await this.pageRepo.findById(pageId);
    if (!page || page.deletedAt || page.workspaceId !== user.workspaceId) {
      throw new NotFoundException('Page not found');
    }
    return page;
  }

  private async assertManager(user: User, page: Page) {
    if (!(await isPageManager(user, page.spaceId))) {
      throw new ForbiddenException(
        'Only space admins and people who manage spaces can do this',
      );
    }
  }

  private async nearestSource(pageId: string) {
    const rows = await this.ancestorRows(pageId);
    const src = rows.find((r) => r.depth > 0 && FLAG_KEYS.some((k) => r[k]));
    if (!src) return null;
    const page = await this.db
      .selectFrom('pages')
      .select(['id', 'slugId', 'title'])
      .where('id', '=', src.pageId)
      .executeTakeFirst();
    return page ?? null;
  }

  // ------------------------------------------------------------ Infos

  /** Alles, was die Oberfläche zu einer Seite braucht. */
  async info(pageId: string, user: User) {
    const page = await this.loadPage(pageId, user);
    await this.pageAccess.validateCanView(page, user);
    const manager = await isPageManager(user, page.spaceId);
    const own = await this.db
      .selectFrom('lt4PageProtection')
      .selectAll()
      .where('pageId', '=', page.id)
      .executeTakeFirst();
    const effective = await this.effectiveProtection(page.id);
    const space = await this.spacePolicy(page.spaceId);
    return {
      canManage: manager,
      canDeleteDirectly: await canDeleteDirectly(user, page),
      canCreateRootPage: await canCreateRootPage(user, page.spaceId),
      // wirksam für diese Person (Admins sind ausgenommen)
      protection: manager ? { ...NO_PROTECTION } : effective,
      // eingestellter Schutz (für die Anzeige)
      effective,
      own: own ? { ...pickFlags(own), includeChildren: own.includeChildren } : null,
      // Seitenschutz und Löschregel des Bereichs
      space,
      inheritedFrom: await this.nearestSource(page.id),
      deleteRequest: await this.requestFor(page.id),
    };
  }

  /** Darf die Person in diesem Bereich Hauptseiten anlegen? (für die Seitenleiste) */
  async spaceInfo(spaceId: string, user: User) {
    return {
      canCreateRootPage: await canCreateRootPage(user, spaceId),
      canManage: await isPageManager(user, spaceId),
    };
  }

  // ------------------------------------------------------------ Seitenschutz

  async setProtection(input: SetProtectionInput, user: User) {
    const page = await this.loadPage(input.pageId, user);
    await this.assertManager(user, page);
    const flags = pickFlags(input);
    const any = Object.values(flags).some(Boolean);
    const before = await this.db
      .selectFrom('lt4PageProtection')
      .selectAll()
      .where('pageId', '=', page.id)
      .executeTakeFirst();
    if (!any) {
      await this.db.deleteFrom('lt4PageProtection').where('pageId', '=', page.id).execute();
    } else {
      const values = {
        ...flags,
        includeChildren: input.includeChildren !== false,
        updatedById: user.id,
        updatedAt: new Date(),
      };
      await this.db
        .insertInto('lt4PageProtection')
        .values({ pageId: page.id, workspaceId: page.workspaceId, ...values })
        .onConflict((oc) => oc.column('pageId').doUpdateSet(values))
        .execute();
    }
    this.auditService.log({
      event: 'lt4.page_protection_updated' as any,
      resourceType: AuditResource.PAGE,
      resourceId: page.id,
      spaceId: page.spaceId,
      changes: {
        before: before ? { ...pickFlags(before), includeChildren: before.includeChildren } : null,
        after: any ? { ...flags, includeChildren: input.includeChildren !== false } : null,
      },
      metadata: { title: getPageTitle(page.title) },
    });
    return this.info(page.id, user);
  }

  // ------------------------------------------------------------ Bereich

  private async assertSpaceManager(user: User, spaceId: string) {
    const space = await this.db
      .selectFrom('spaces')
      .select(['id', 'workspaceId', 'name'])
      .where('id', '=', spaceId)
      .executeTakeFirst();
    if (!space || space.workspaceId !== user.workspaceId) {
      throw new NotFoundException('Space not found');
    }
    if (!(await isPageManager(user, spaceId))) {
      throw new ForbiddenException(
        'Only space admins and people who manage spaces can do this',
      );
    }
    return space;
  }

  async getSpacePolicy(spaceId: string, user: User) {
    await this.assertSpaceManager(user, spaceId);
    return this.spacePolicy(spaceId);
  }

  async setSpacePolicy(input: SetSpacePolicyInput, user: User) {
    const space = await this.assertSpaceManager(user, input.spaceId);
    const before = await this.spacePolicy(space.id);
    const after: SpacePagePolicy = {
      ...pickFlags(input),
      directDelete: !!input.directDelete,
    };
    if (!Object.values(after).some(Boolean)) {
      await this.db
        .deleteFrom('lt4SpacePagePolicy')
        .where('spaceId', '=', space.id)
        .execute();
    } else {
      const values = { ...after, updatedById: user.id, updatedAt: new Date() };
      await this.db
        .insertInto('lt4SpacePagePolicy')
        .values({ spaceId: space.id, workspaceId: space.workspaceId, ...values })
        .onConflict((oc) => oc.column('spaceId').doUpdateSet(values))
        .execute();
    }
    this.auditService.log({
      event: 'lt4.space_page_policy_updated' as any,
      resourceType: AuditResource.SPACE,
      resourceId: space.id,
      spaceId: space.id,
      changes: { before, after },
      metadata: { name: space.name },
    });
    return this.spacePolicy(space.id);
  }

  // ------------------------------------------------------------ Löschanfragen

  private async requestFor(pageId: string) {
    const row = await this.db
      .selectFrom('lt4PageDeleteRequests as r')
      .leftJoin('users as u', 'u.id', 'r.requestedById')
      .select([
        'r.id',
        'r.pageId',
        'r.reason',
        'r.createdAt',
        'r.requestedById',
        'u.name as requestedByName',
        'u.avatarUrl as requestedByAvatarUrl',
      ])
      .where('r.pageId', '=', pageId)
      .executeTakeFirst();
    return row ?? null;
  }

  /** Personen, die Löschanfragen in diesem Bereich bestätigen (Bereichs-Admins). */
  private async spaceAdminIds(spaceId: string): Promise<string[]> {
    const rows = await this.db
      .selectFrom('spaceMembers')
      .select('userId')
      .where('spaceId', '=', spaceId)
      .where('role', '=', 'admin')
      .where('userId', 'is not', null)
      .union(
        this.db
          .selectFrom('spaceMembers')
          .innerJoin('groupUsers', 'groupUsers.groupId', 'spaceMembers.groupId')
          .select('groupUsers.userId')
          .where('spaceMembers.spaceId', '=', spaceId)
          .where('spaceMembers.role', '=', 'admin'),
      )
      .limit(200)
      .execute();
    return rows.map((r) => r.userId).filter((id): id is string => !!id);
  }

  async createRequest(pageId: string, reason: string | null | undefined, user: User) {
    const page = await this.loadPage(pageId, user);
    await this.pageAccess.validateCanEdit(page, user);
    const text = reason?.trim().slice(0, 1000) || null;
    const existing = await this.requestFor(page.id);
    if (existing) {
      if (existing.requestedById === user.id && text !== existing.reason) {
        await this.db
          .updateTable('lt4PageDeleteRequests')
          .set({ reason: text })
          .where('id', '=', existing.id)
          .execute();
      }
      return this.requestFor(page.id);
    }
    await this.db
      .insertInto('lt4PageDeleteRequests')
      .values({
        pageId: page.id,
        workspaceId: page.workspaceId,
        requestedById: user.id,
        reason: text,
      })
      .onConflict((oc) => oc.column('pageId').doNothing())
      .execute();

    this.auditService.log({
      event: 'lt4.page_delete_requested' as any,
      resourceType: AuditResource.PAGE,
      resourceId: page.id,
      spaceId: page.spaceId,
      metadata: { title: getPageTitle(page.title), reason: text },
    });

    for (const adminId of await this.spaceAdminIds(page.spaceId)) {
      if (adminId === user.id) continue;
      try {
        await this.notificationService.create({
          userId: adminId,
          workspaceId: page.workspaceId,
          type: DELETE_REQUESTED_NOTIFICATION,
          actorId: user.id,
          pageId: page.id,
          spaceId: page.spaceId,
          data: text ? { reason: text.slice(0, 200) } : null,
        });
      } catch (err) {
        this.logger.warn(`Benachrichtigung fehlgeschlagen: ${err}`);
      }
    }
    return this.requestFor(page.id);
  }

  async cancelRequest(pageId: string, user: User) {
    const page = await this.loadPage(pageId, user);
    const req = await this.requestFor(page.id);
    if (!req) return { ok: true };
    if (req.requestedById !== user.id) await this.assertManager(user, page);
    await this.db.deleteFrom('lt4PageDeleteRequests').where('id', '=', req.id).execute();
    return { ok: true };
  }

  async decide(pageId: string, approve: boolean, user: User) {
    const page = await this.pageRepo.findById(pageId);
    if (!page || page.workspaceId !== user.workspaceId) {
      throw new NotFoundException('Page not found');
    }
    await this.assertManager(user, page);
    const req = await this.requestFor(page.id);
    if (!req) throw new BadRequestException('This page is not marked for deletion');

    await this.db.deleteFrom('lt4PageDeleteRequests').where('id', '=', req.id).execute();

    if (approve && !page.deletedAt) {
      await this.pageService.removePage(page.id, user.id, page.workspaceId);
      this.auditService.log({
        event: AuditEvent.PAGE_TRASHED,
        resourceType: AuditResource.PAGE,
        resourceId: page.id,
        spaceId: page.spaceId,
        changes: {
          before: {
            pageId: page.id,
            slugId: page.slugId,
            title: getPageTitle(page.title),
            spaceId: page.spaceId,
          },
        },
        metadata: { lt4DeleteRequestBy: req.requestedById },
      });
    }

    if (req.requestedById && req.requestedById !== user.id) {
      try {
        await this.notificationService.create({
          userId: req.requestedById,
          workspaceId: page.workspaceId,
          type: DELETE_DECIDED_NOTIFICATION,
          actorId: user.id,
          pageId: page.id,
          spaceId: page.spaceId,
          data: { approved: approve, title: getPageTitle(page.title) },
        });
      } catch (err) {
        this.logger.warn(`Benachrichtigung fehlgeschlagen: ${err}`);
      }
    }
    return {
      ok: true,
      approved: approve,
      page: {
        id: page.id,
        slugId: page.slugId,
        spaceId: page.spaceId,
        parentPageId: page.parentPageId,
      },
    };
  }

  /** Spaces, in denen die Person Löschanfragen bestätigen darf (null = alle). */
  private async decidableSpaceIds(user: User): Promise<string[] | null> {
    if (hasPermission(user, 'spaces')) return null;
    const rows = await this.db
      .selectFrom('spaceMembers')
      .select('spaceId')
      .where('userId', '=', user.id)
      .where('role', '=', 'admin')
      .union(
        this.db
          .selectFrom('spaceMembers')
          .innerJoin('groupUsers', 'groupUsers.groupId', 'spaceMembers.groupId')
          .select('spaceMembers.spaceId')
          .where('groupUsers.userId', '=', user.id)
          .where('spaceMembers.role', '=', 'admin'),
      )
      .execute();
    return rows.map((r) => r.spaceId);
  }

  async listRequests(user: User) {
    const spaceIds = await this.decidableSpaceIds(user);
    if (spaceIds && spaceIds.length === 0) return { canDecide: false, items: [] };
    const items = await this.db
      .selectFrom('lt4PageDeleteRequests as r')
      .innerJoin('pages as p', 'p.id', 'r.pageId')
      .innerJoin('spaces as s', 's.id', 'p.spaceId')
      .leftJoin('users as u', 'u.id', 'r.requestedById')
      .select([
        'r.id',
        'r.pageId',
        'r.reason',
        'r.createdAt',
        'r.requestedById',
        'u.name as requestedByName',
        'u.avatarUrl as requestedByAvatarUrl',
        'p.title',
        'p.icon',
        'p.slugId',
        'p.spaceId',
        's.name as spaceName',
        's.slug as spaceSlug',
        sql<number>`(SELECT count(*)::int FROM pages c WHERE c.parent_page_id = p.id AND c.deleted_at IS NULL)`.as(
          'childCount',
        ),
      ])
      .where('r.workspaceId', '=', user.workspaceId)
      .where('p.deletedAt', 'is', null)
      .$if(!!spaceIds, (qb) => qb.where('p.spaceId', 'in', spaceIds!))
      .orderBy('r.createdAt', 'desc')
      .limit(500)
      .execute();
    return { canDecide: true, items };
  }

  async countRequests(user: User) {
    const spaceIds = await this.decidableSpaceIds(user);
    if (spaceIds && spaceIds.length === 0) return { canDecide: false, count: 0 };
    const row = await this.db
      .selectFrom('lt4PageDeleteRequests as r')
      .innerJoin('pages as p', 'p.id', 'r.pageId')
      .select((eb) => eb.fn.countAll<number>().as('count'))
      .where('r.workspaceId', '=', user.workspaceId)
      .where('p.deletedAt', 'is', null)
      .$if(!!spaceIds, (qb) => qb.where('p.spaceId', 'in', spaceIds!))
      .executeTakeFirst();
    return { canDecide: true, count: Number(row?.count ?? 0) };
  }
}
