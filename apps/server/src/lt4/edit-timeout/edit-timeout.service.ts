// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Bearbeitungssperren (Editor-Timeouts): verhängen, aufheben, auflisten und
// die Prüfung für den Kern (edit-timeout-gate.ts).
//
// Regeln:
//  - Verhängen/Aufheben nur mit Rollenrecht "edit_timeouts" und nur für
//    Personen unterhalb der eigenen Rolle (Owner: alle außer Owner).
//  - Eine Sperre wirkt nur auf Personen, die unter der Rolle der sperrenden
//    Person stehen. Bei Gruppen bleiben z. B. Lehrkräfte in der Gruppe frei.
//    Owner sind nie gesperrt.
//  - Gesperrte Personen lesen weiter, dürfen aber keine Seiten bearbeiten,
//    anlegen, verschieben oder löschen (optional auch nicht kommentieren).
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
import { NotificationService } from '../../core/notification/notification.service';
import { CollabAccessService } from '../../collaboration/services/collab-access.service';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../integrations/audit/audit.service';
import { AuditResource } from '../../common/events/audit-events';
import {
  assertGroupRolesBelow,
  canActOnUser,
  hasPermission,
  isOwner,
} from '../roles/role-store';
import {
  ActiveEditTimeout,
  EditTimeoutGate,
  setEditTimeoutGate,
} from './edit-timeout-gate';

export const EDIT_TIMEOUT_NOTIFICATION = 'lt4.edit_timeout';

/** Höchstdauer einer befristeten Sperre: 1 Jahr */
const MAX_MINUTES = 366 * 24 * 60;
/** So lange gilt der Speicher-Cache höchstens (mehrere Server-Instanzen) */
const CACHE_TTL_MS = 30_000;
const MEMBER_TTL_MS = 15_000;
/** Höchstens so viele Benachrichtigungen bei Gruppensperren */
const MAX_NOTIFY = 500;

type UserLike = { id: string; role?: string | null; workspaceId?: string | null };

interface TimeoutRow {
  id: string;
  workspaceId: string;
  userId: string | null;
  groupId: string | null;
  spaceId: string | null;
  reason: string | null;
  blockComments: boolean;
  startsAt: Date;
  endsAt: Date | null;
  createdById: string | null;
  creatorRole: string | null;
}

export interface CreateEditTimeoutInput {
  userId?: string | null;
  groupId?: string | null;
  spaceId?: string | null;
  /** Dauer in Minuten; null/fehlend + endsAt fehlt = unbefristet */
  minutes?: number | null;
  /** fester Endzeitpunkt (ISO) statt Dauer */
  endsAt?: string | null;
  reason?: string | null;
  blockComments?: boolean;
}

const iso = (d: Date | string | null | undefined) =>
  d ? new Date(d).toISOString() : null;

@Injectable()
export class EditTimeoutService implements EditTimeoutGate, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EditTimeoutService.name);
  /** workspaceId -> aktive (nicht aufgehobene, nicht abgelaufene) Sperren */
  private cache = new Map<string, { rows: TimeoutRow[]; loadedAt: number }>();
  private loading = new Map<string, Promise<TimeoutRow[]>>();
  /** userId -> { groupIds, at } */
  private memberCache = new Map<string, { groupIds: Set<string>; at: number }>();
  /** userId -> { role, workspaceId, at } (für Aufrufer ohne vollständigen Nutzer) */
  private userCache = new Map<string, { role: string | null; workspaceId: string | null; at: number }>();

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly notificationService: NotificationService,
    private readonly collabAccess: CollabAccessService,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
  ) {}

  onModuleInit() {
    setEditTimeoutGate(this);
  }

  onModuleDestroy() {
    setEditTimeoutGate(null);
  }

  // ------------------------------------------------------------ Gate

  private async rowsFor(workspaceId: string): Promise<TimeoutRow[]> {
    const hit = this.cache.get(workspaceId);
    if (hit && Date.now() - hit.loadedAt < CACHE_TTL_MS) return hit.rows;
    let p = this.loading.get(workspaceId);
    if (!p) {
      p = this.loadRows(workspaceId).finally(() => this.loading.delete(workspaceId));
      this.loading.set(workspaceId, p);
    }
    return p;
  }

  private async loadRows(workspaceId: string): Promise<TimeoutRow[]> {
    const { rows } = await sql<TimeoutRow>`
      SELECT t.id, t.workspace_id, t.user_id, t.group_id, t.space_id, t.reason,
             t.block_comments, t.starts_at, t.ends_at, t.created_by_id,
             c.role AS creator_role
      FROM lt4_edit_timeouts t
      LEFT JOIN users c ON c.id = t.created_by_id
      WHERE t.workspace_id = ${workspaceId}
        AND t.lifted_at IS NULL
        AND (t.ends_at IS NULL OR t.ends_at > now())
    `.execute(this.db);
    this.cache.set(workspaceId, { rows, loadedAt: Date.now() });
    return rows;
  }

  private invalidate(workspaceId: string) {
    this.cache.delete(workspaceId);
    this.memberCache.clear();
  }

  private async fillUser(user: UserLike): Promise<UserLike | null> {
    if (user.role && user.workspaceId) return user;
    const hit = this.userCache.get(user.id);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
      return { ...user, role: hit.role, workspaceId: hit.workspaceId };
    }
    const row = await this.db
      .selectFrom('users')
      .select(['role', 'workspaceId'])
      .where('id', '=', user.id)
      .executeTakeFirst();
    if (!row) return null;
    this.userCache.set(user.id, { role: row.role, workspaceId: row.workspaceId, at: Date.now() });
    return { ...user, role: row.role, workspaceId: row.workspaceId };
  }

  private async groupIdsOf(userId: string): Promise<Set<string>> {
    const hit = this.memberCache.get(userId);
    if (hit && Date.now() - hit.at < MEMBER_TTL_MS) return hit.groupIds;
    const rows = await this.db
      .selectFrom('groupUsers')
      .select('groupId')
      .where('userId', '=', userId)
      .execute();
    const groupIds = new Set(rows.map((r) => r.groupId));
    this.memberCache.set(userId, { groupIds, at: Date.now() });
    return groupIds;
  }

  /** Steht die Person unter der Rolle der sperrenden Person? */
  private appliesTo(row: TimeoutRow, user: UserLike): boolean {
    if (!row.createdById || !row.creatorRole) return true; // sperrende Person gelöscht
    if (row.createdById === user.id) return false;
    return canActOnUser(
      { id: row.createdById, role: row.creatorRole, workspaceId: row.workspaceId },
      user,
    );
  }

  private async matching(user: UserLike, spaceId: string | null): Promise<TimeoutRow[]> {
    const full = await this.fillUser(user);
    if (!full?.workspaceId || isOwner(full)) return [];
    const rows = await this.rowsFor(full.workspaceId);
    if (!rows.length) return [];
    const now = Date.now();
    const candidates = rows.filter(
      (r) =>
        new Date(r.startsAt).getTime() <= now &&
        (!r.endsAt || new Date(r.endsAt).getTime() > now) &&
        (spaceId === null || !r.spaceId || r.spaceId === spaceId),
    );
    if (!candidates.length) return [];
    const needsGroups = candidates.some((r) => r.groupId);
    const groupIds = needsGroups ? await this.groupIdsOf(full.id) : new Set<string>();
    return candidates.filter(
      (r) =>
        (r.userId === full.id || (r.groupId && groupIds.has(r.groupId))) &&
        this.appliesTo(r, full),
    );
  }

  async activeFor(user: UserLike, spaceId: string | null): Promise<ActiveEditTimeout | null> {
    const rows = await this.matching(user, spaceId);
    if (!rows.length) return null;
    // Die am längsten laufende Sperre zählt (unbefristet zuerst)
    rows.sort((a, b) => {
      if (!a.endsAt) return -1;
      if (!b.endsAt) return 1;
      return new Date(b.endsAt).getTime() - new Date(a.endsAt).getTime();
    });
    const r = rows[0];
    return {
      id: r.id,
      spaceId: r.spaceId,
      endsAt: iso(r.endsAt),
      reason: r.reason,
      blockComments: rows.some((x) => x.blockComments),
      groupId: r.groupId,
    };
  }

  // ------------------------------------------------------------ Für Betroffene

  /** Alle eigenen wirksamen Sperren (für den Hinweis in der Oberfläche). */
  async mine(user: User) {
    const rows = await this.matching(user, null);
    if (!rows.length) return { items: [] };
    const spaceIds = [...new Set(rows.map((r) => r.spaceId).filter(Boolean))] as string[];
    const spaces = spaceIds.length
      ? await this.db
          .selectFrom('spaces')
          .select(['id', 'name', 'slug'])
          .where('id', 'in', spaceIds)
          .execute()
      : [];
    const byId = new Map(spaces.map((s) => [s.id, s]));
    return {
      items: rows.map((r) => ({
        id: r.id,
        spaceId: r.spaceId,
        spaceName: r.spaceId ? byId.get(r.spaceId)?.name ?? null : null,
        spaceSlug: r.spaceId ? byId.get(r.spaceId)?.slug ?? null : null,
        endsAt: iso(r.endsAt),
        reason: r.reason,
        blockComments: r.blockComments,
        viaGroup: !!r.groupId,
      })),
    };
  }

  // ------------------------------------------------------------ Verwaltung

  private assertAllowed(user: User) {
    if (!hasPermission(user, 'edit_timeouts')) throw new ForbiddenException();
  }

  async list(user: User) {
    this.assertAllowed(user);
    const { rows } = await sql<any>`
      SELECT t.id, t.user_id, t.group_id, t.space_id, t.reason, t.block_comments,
             t.starts_at, t.ends_at, t.created_at, t.lifted_at,
             u.name AS user_name, u.email AS user_email, u.avatar_url AS user_avatar_url,
             u.role AS user_role,
             g.name AS group_name,
             s.name AS space_name,
             c.id AS creator_id, c.name AS creator_name, c.role AS creator_role,
             l.name AS lifted_by_name,
             (SELECT count(*)::int FROM group_users gu WHERE gu.group_id = t.group_id) AS group_member_count
      FROM lt4_edit_timeouts t
      LEFT JOIN users u ON u.id = t.user_id
      LEFT JOIN groups g ON g.id = t.group_id
      LEFT JOIN spaces s ON s.id = t.space_id
      LEFT JOIN users c ON c.id = t.created_by_id
      LEFT JOIN users l ON l.id = t.lifted_by_id
      WHERE t.workspace_id = ${user.workspaceId}
        AND (
          (t.lifted_at IS NULL AND (t.ends_at IS NULL OR t.ends_at > now()))
          OR t.created_at > now() - interval '30 days'
        )
      ORDER BY t.created_at DESC
      LIMIT 300
    `.execute(this.db);

    const now = Date.now();
    return {
      items: rows.map((r) => {
        const active =
          !r.liftedAt && (!r.endsAt || new Date(r.endsAt).getTime() > now);
        return {
          id: r.id,
          target: r.userId
            ? {
                type: 'user' as const,
                id: r.userId,
                name: r.userName ?? r.userEmail ?? null,
                avatarUrl: r.userAvatarUrl ?? null,
              }
            : {
                type: 'group' as const,
                id: r.groupId,
                name: r.groupName ?? null,
                memberCount: r.groupMemberCount ?? 0,
              },
          spaceId: r.spaceId,
          spaceName: r.spaceName ?? null,
          reason: r.reason,
          blockComments: r.blockComments,
          startsAt: iso(r.startsAt),
          endsAt: iso(r.endsAt),
          createdAt: iso(r.createdAt),
          liftedAt: iso(r.liftedAt),
          liftedByName: r.liftedByName ?? null,
          createdBy: r.creatorId ? { id: r.creatorId, name: r.creatorName } : null,
          status: r.liftedAt ? 'lifted' : active ? 'active' : 'expired',
          canLift: active && this.canManageRow(user, r),
        };
      }),
    };
  }

  /** Darf der Handelnde diese Sperre ändern/aufheben? */
  private canManageRow(
    user: User,
    r: { userId: string | null; userRole?: string | null; groupId: string | null; creatorId?: string | null; createdById?: string | null },
  ): boolean {
    if (isOwner(user)) return true;
    const creatorId = r.creatorId ?? r.createdById;
    if (creatorId === user.id) return true;
    if (r.userId) {
      return canActOnUser(user, { id: r.userId, role: r.userRole ?? null, workspaceId: user.workspaceId });
    }
    try {
      assertGroupRolesBelow(user, r.groupId ? [r.groupId] : []);
      return true;
    } catch {
      return false;
    }
  }

  private endsAtFrom(input: CreateEditTimeoutInput): Date | null {
    if (input.endsAt) {
      const d = new Date(input.endsAt);
      if (Number.isNaN(d.getTime())) throw new BadRequestException('Invalid end date');
      if (d.getTime() <= Date.now()) throw new BadRequestException('End date must be in the future');
      if (d.getTime() > Date.now() + MAX_MINUTES * 60_000) {
        throw new BadRequestException('End date is too far in the future');
      }
      return d;
    }
    if (input.minutes == null) return null;
    const m = Math.round(Number(input.minutes));
    if (!Number.isFinite(m) || m < 1 || m > MAX_MINUTES) {
      throw new BadRequestException('Invalid duration');
    }
    return new Date(Date.now() + m * 60_000);
  }

  /** Betroffene Personen (bei Gruppen nur die unterhalb der sperrenden Person). */
  private async affectedUserIds(
    row: { userId: string | null; groupId: string | null },
    actor: User,
  ): Promise<string[]> {
    if (row.userId) return [row.userId];
    if (!row.groupId) return [];
    const rows = await this.db
      .selectFrom('groupUsers')
      .innerJoin('users', 'users.id', 'groupUsers.userId')
      .select(['users.id', 'users.role', 'users.workspaceId'])
      .where('groupUsers.groupId', '=', row.groupId)
      .where('users.deletedAt', 'is', null)
      .execute();
    return rows
      .filter((u) => u.id !== actor.id && !isOwner(u) && canActOnUser(actor, u))
      .map((u) => u.id);
  }

  async create(input: CreateEditTimeoutInput, actor: User) {
    this.assertAllowed(actor);
    const hasUser = !!input.userId;
    const hasGroup = !!input.groupId;
    if (hasUser === hasGroup) throw new BadRequestException('Choose a person or a group');

    let targetName = '';
    if (input.userId) {
      if (input.userId === actor.id) throw new BadRequestException('You cannot time out yourself');
      const target = await this.db
        .selectFrom('users')
        .select(['id', 'name', 'email', 'role', 'workspaceId'])
        .where('id', '=', input.userId)
        .where('workspaceId', '=', actor.workspaceId)
        .where('deletedAt', 'is', null)
        .executeTakeFirst();
      if (!target) throw new NotFoundException('Member not found');
      if (isOwner(target) || !canActOnUser(actor, target)) {
        throw new ForbiddenException('This person has a role above or equal to your own');
      }
      targetName = target.name || target.email || '';
    } else {
      const group = await this.db
        .selectFrom('groups')
        .select(['id', 'name'])
        .where('id', '=', input.groupId!)
        .where('workspaceId', '=', actor.workspaceId)
        .executeTakeFirst();
      if (!group) throw new NotFoundException('Group not found');
      assertGroupRolesBelow(actor, [group.id]);
      targetName = group.name;
    }

    let spaceName: string | null = null;
    if (input.spaceId) {
      const space = await this.db
        .selectFrom('spaces')
        .select(['id', 'name'])
        .where('id', '=', input.spaceId)
        .where('workspaceId', '=', actor.workspaceId)
        .where('deletedAt', 'is', null)
        .executeTakeFirst();
      if (!space) throw new NotFoundException('Space not found');
      spaceName = space.name;
    }

    const endsAt = this.endsAtFrom(input);
    const reason = input.reason?.trim().slice(0, 500) || null;
    const blockComments = input.blockComments !== false;

    const { rows } = await sql<{ id: string }>`
      INSERT INTO lt4_edit_timeouts
        (workspace_id, user_id, group_id, space_id, reason, block_comments, ends_at, created_by_id)
      VALUES
        (${actor.workspaceId}, ${input.userId ?? null}, ${input.groupId ?? null},
         ${input.spaceId ?? null}, ${reason}, ${blockComments}, ${endsAt}, ${actor.id})
      RETURNING id
    `.execute(this.db);
    const id = rows[0].id;
    this.invalidate(actor.workspaceId);

    const userIds = await this.affectedUserIds(
      { userId: input.userId ?? null, groupId: input.groupId ?? null },
      actor,
    );
    // Offene Editoren der Betroffenen sofort auf "nur lesen" stellen
    await this.collabAccess.recheckAccess({ userIds });

    this.auditService.log({
      event: 'lt4.edit_timeout_created' as any,
      resourceType: input.userId ? AuditResource.USER : AuditResource.GROUP,
      resourceId: (input.userId ?? input.groupId)!,
      spaceId: input.spaceId ?? undefined,
      metadata: {
        name: targetName,
        endsAt: iso(endsAt),
        spaceName,
        reason,
        blockComments,
      },
    });

    await this.notify(userIds, actor, {
      kind: 'started',
      endsAt: iso(endsAt),
      reason,
      spaceName,
      blockComments,
    });

    return { id };
  }

  async lift(id: string, actor: User) {
    this.assertAllowed(actor);
    const { rows: found } = await sql<{
      id: string;
      userId: string | null;
      groupId: string | null;
      spaceId: string | null;
      endsAt: Date | null;
      liftedAt: Date | null;
      createdById: string | null;
    }>`
      SELECT id, user_id, group_id, space_id, ends_at, lifted_at, created_by_id
      FROM lt4_edit_timeouts
      WHERE id = ${id} AND workspace_id = ${actor.workspaceId}
    `.execute(this.db);
    const row = found[0];
    if (!row) throw new NotFoundException('Timeout not found');
    if (row.liftedAt) return { ok: true };

    let userRole: string | null = null;
    if (row.userId) {
      const u = await this.db
        .selectFrom('users')
        .select('role')
        .where('id', '=', row.userId)
        .executeTakeFirst();
      userRole = u?.role ?? null;
    }
    if (!this.canManageRow(actor, { ...row, userRole })) {
      throw new ForbiddenException('This timeout belongs to a person above or equal to your own role');
    }

    await sql`
      UPDATE lt4_edit_timeouts
      SET lifted_at = now(), lifted_by_id = ${actor.id}
      WHERE id = ${id}
    `.execute(this.db);
    this.invalidate(actor.workspaceId);

    const stillActive = !row.endsAt || new Date(row.endsAt).getTime() > Date.now();
    this.auditService.log({
      event: 'lt4.edit_timeout_lifted' as any,
      resourceType: row.userId ? AuditResource.USER : AuditResource.GROUP,
      resourceId: row.userId ?? row.groupId,
      spaceId: row.spaceId ?? undefined,
      metadata: { timeoutId: id },
    });
    if (stillActive) {
      const userIds = await this.affectedUserIds(row, actor);
      await this.notify(userIds, actor, { kind: 'lifted' });
    }
    return { ok: true };
  }

  private async notify(userIds: string[], actor: User, data: Record<string, unknown>) {
    for (const userId of userIds.slice(0, MAX_NOTIFY)) {
      if (userId === actor.id) continue;
      try {
        await this.notificationService.create({
          userId,
          workspaceId: actor.workspaceId,
          type: EDIT_TIMEOUT_NOTIFICATION,
          actorId: actor.id,
          data: data as any,
        });
      } catch (err) {
        this.logger.warn(`Could not notify ${userId} about edit timeout: ${err}`);
      }
    }
  }
}
