// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Freunde-Menü: Freundschaftsanfragen, Online-Status und Online-Monitor.
//
// Online = mindestens eine offene WebSocket-Verbindung (jeder angemeldete
// Browser-Tab hat eine). Gezählt wird über socket.io (fetchSockets), das
// funktioniert auch mit dem Redis-Adapter über mehrere Server hinweg.
//
// - Freunde sehen sich gegenseitig online/offline und "zuletzt aktiv".
// - Wer "Online-Status verbergen" einschaltet, erscheint für Freunde immer
//   offline. Personen mit dem Rollenrecht presence_all sehen im
//   Online-Monitor trotzdem den echten Status (mit Hinweis "verborgen").
// - Freunde-Menü und Chat brauchen das Grundrecht "friends".
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User } from '@docmost/db/types/entity.types';
import {
  LT4_WS_CONNECTED,
  LT4_WS_DISCONNECTED,
  WsGateway,
} from '../../ws/ws.gateway';
import { hasPermission } from '../roles/role-store';

export const FRIENDS_WS_EVENT = 'lt4:friends';

/** Kurzer Puffer, damit ein Neuladen der Seite nicht als "offline" zählt. */
const OFFLINE_GRACE_MS = 4000;
/** Wie lange die gezählten Verbindungen eines Arbeitsbereichs gelten. */
const ONLINE_CACHE_MS = 3000;
const MAX_REQUESTS_PER_HOUR = 30;

export type Relation = 'none' | 'friend' | 'incoming' | 'outgoing';

interface PersonRow {
  id: string;
  name: string | null;
  avatarUrl: string | null;
  role: string | null;
  workspaceId: string;
  settings: unknown;
  lastActiveAt: Date | string | null;
}

export function isPresenceHidden(settings: unknown): boolean {
  return (settings as any)?.lt4Friends?.hidden === true;
}

export const MIN_RETENTION_DAYS = 1;
/** Höchstens 3 Jahre. */
export const MAX_RETENTION_DAYS = 1095;

export function clampRetention(n: number): number {
  return Math.min(MAX_RETENTION_DAYS, Math.max(MIN_RETENTION_DAYS, Math.round(n)));
}

/** Standard-Speicherdauer: LT4_CHAT_RETENTION_DAYS oder 30 Tage. */
export function defaultRetentionDays(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number.parseInt(String(env.LT4_CHAT_RETENTION_DAYS ?? ''), 10);
  if (!Number.isFinite(n) || n < 1) return 30;
  return clampRetention(n);
}

/** Speicherdauer eines Arbeitsbereichs (Einstellung, sonst Standard). */
export function retentionFromSettings(settings: unknown): number {
  const v = Number((settings as any)?.lt4Chat?.retentionDays);
  return Number.isFinite(v) && v >= 1 ? clampRetention(v) : defaultRetentionDays();
}

@Injectable()
export class FriendsService {
  private readonly logger = new Logger(FriendsService.name);
  private onlineCache = new Map<string, { at: number; counts: Map<string, number> }>();
  private offlineTimers = new Map<string, NodeJS.Timeout>();
  private requestLog = new Map<string, number[]>();

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly ws: WsGateway,
  ) {}

  // ------------------------------------------------------------- Rechte

  assertCanUse(user: User) {
    if (!hasPermission(user, 'friends')) {
      throw new ForbiddenException('Friends and chat are not enabled for your role');
    }
  }

  canSeeAll(user: User) {
    return hasPermission(user, 'presence_all');
  }

  // ------------------------------------------------------- Online-Status

  /** Offene Verbindungen pro Person im Arbeitsbereich. */
  async onlineCounts(workspaceId: string, fresh = false): Promise<Map<string, number>> {
    const cached = this.onlineCache.get(workspaceId);
    if (!fresh && cached && Date.now() - cached.at < ONLINE_CACHE_MS) {
      return cached.counts;
    }
    const counts = new Map<string, number>();
    const server = this.ws.server;
    if (server) {
      try {
        const sockets = await server.in(`workspace-${workspaceId}`).fetchSockets();
        for (const s of sockets) {
          const uid = (s.data as any)?.userId;
          if (uid) counts.set(uid, (counts.get(uid) ?? 0) + 1);
        }
      } catch (err) {
        this.logger.warn(`Could not count connections: ${(err as Error).message}`);
      }
    }
    this.onlineCache.set(workspaceId, { at: Date.now(), counts });
    return counts;
  }

  private async userConnections(userId: string): Promise<number> {
    const server = this.ws.server;
    if (!server) return 0;
    try {
      return (await server.in(`user-${userId}`).fetchSockets()).length;
    } catch {
      return 0;
    }
  }

  @OnEvent(LT4_WS_CONNECTED)
  async onConnected(e: { userId: string; workspaceId: string }) {
    this.onlineCache.delete(e.workspaceId);
    const pending = this.offlineTimers.get(e.userId);
    if (pending) {
      // Neu geladen: war gar nicht offline
      clearTimeout(pending);
      this.offlineTimers.delete(e.userId);
      return;
    }
    if ((await this.userConnections(e.userId)) === 1) {
      await this.announcePresence(e.userId, e.workspaceId, true);
    }
  }

  @OnEvent(LT4_WS_DISCONNECTED)
  onDisconnected(e: { userId: string; workspaceId: string }) {
    this.onlineCache.delete(e.workspaceId);
    const existing = this.offlineTimers.get(e.userId);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(async () => {
      this.offlineTimers.delete(e.userId);
      if ((await this.userConnections(e.userId)) > 0) return;
      this.onlineCache.delete(e.workspaceId);
      await this.db
        .updateTable('users')
        .set({ lastActiveAt: new Date() })
        .where('id', '=', e.userId)
        .execute()
        .catch(() => undefined);
      await this.announcePresence(e.userId, e.workspaceId, false);
    }, OFFLINE_GRACE_MS);
    timer.unref?.();
    this.offlineTimers.set(e.userId, timer);
  }

  /** Teilt Freunden mit, dass jemand online/offline gegangen ist. */
  private async announcePresence(userId: string, workspaceId: string, online: boolean) {
    try {
      const me = await this.db
        .selectFrom('users')
        .select(['settings'])
        .where('id', '=', userId)
        .executeTakeFirst();
      if (!me || isPresenceHidden(me.settings)) return;
      const friendIds = await this.friendIds(userId, workspaceId);
      this.emitTo(friendIds, { type: 'presence', userId, online });
    } catch (err) {
      this.logger.warn(`Presence update failed: ${(err as Error).message}`);
    }
  }

  emitTo(userIds: string[], payload: Record<string, unknown>) {
    const server = this.ws.server;
    if (!server || !userIds.length) return;
    server.to(userIds.map((id) => `user-${id}`)).emit(FRIENDS_WS_EVENT, payload);
  }

  // ------------------------------------------------------------ Freunde

  async friendIds(userId: string, workspaceId: string): Promise<string[]> {
    const rows = await this.db
      .selectFrom('lt4Friendships')
      .select(['requesterId', 'addresseeId'])
      .where('workspaceId', '=', workspaceId)
      .where('status', '=', 'accepted')
      .where((eb) => eb.or([eb('requesterId', '=', userId), eb('addresseeId', '=', userId)]))
      .execute();
    return rows.map((r) => (r.requesterId === userId ? r.addresseeId : r.requesterId));
  }

  async areFriends(a: string, b: string, workspaceId: string): Promise<boolean> {
    const row = await this.findPair(a, b, workspaceId);
    return row?.status === 'accepted';
  }

  private findPair(a: string, b: string, workspaceId: string) {
    return this.db
      .selectFrom('lt4Friendships')
      .selectAll()
      .where('workspaceId', '=', workspaceId)
      .where((eb) =>
        eb.or([
          eb.and([eb('requesterId', '=', a), eb('addresseeId', '=', b)]),
          eb.and([eb('requesterId', '=', b), eb('addresseeId', '=', a)]),
        ]),
      )
      .executeTakeFirst();
  }

  private activePeople(workspaceId: string) {
    return this.db
      .selectFrom('users')
      .select(['id', 'name', 'avatarUrl', 'role', 'workspaceId', 'settings', 'lastActiveAt'])
      .where('workspaceId', '=', workspaceId)
      .where('deletedAt', 'is', null)
      .where('deactivatedAt', 'is', null);
  }

  private async loadTarget(user: User, targetId: string): Promise<PersonRow> {
    if (targetId === user.id) throw new BadRequestException('You cannot add yourself');
    const target = (await this.activePeople(user.workspaceId)
      .where('id', '=', targetId)
      .executeTakeFirst()) as PersonRow | undefined;
    if (!target) throw new NotFoundException('Person not found');
    return target;
  }

  /** Übersicht für das Freunde-Menü. */
  async overview(user: User) {
    this.assertCanUse(user);
    const rows = await this.db
      .selectFrom('lt4Friendships as f')
      .innerJoin('users as u', (join) =>
        join.on(
          sql`u.id`,
          '=',
          sql`CASE WHEN f.requester_id = ${user.id} THEN f.addressee_id ELSE f.requester_id END`,
        ),
      )
      .select([
        'f.id as friendshipId',
        'f.status',
        'f.requesterId',
        'f.createdAt',
        'f.acceptedAt',
        'u.id as userId',
        'u.name',
        'u.avatarUrl',
        'u.settings',
        'u.lastActiveAt',
      ])
      .where('f.workspaceId', '=', user.workspaceId)
      .where((eb) => eb.or([eb('f.requesterId', '=', user.id), eb('f.addresseeId', '=', user.id)]))
      .where('u.deletedAt', 'is', null)
      .where('u.deactivatedAt', 'is', null)
      .execute();

    const counts = await this.onlineCounts(user.workspaceId);
    const unreadRows = await this.db
      .selectFrom('lt4ChatMessages')
      .select(['senderId', sql<string>`count(*)`.as('n')])
      .where('recipientId', '=', user.id)
      .where('readAt', 'is', null)
      .groupBy('senderId')
      .execute();
    const unread = new Map(unreadRows.map((r) => [r.senderId, Number(r.n)]));
    const lastRows = await this.db
      .selectFrom('lt4ChatMessages')
      .select([
        sql<string>`CASE WHEN sender_id = ${user.id} THEN recipient_id ELSE sender_id END`.as('other'),
        sql<Date>`max(created_at)`.as('last'),
      ])
      .where((eb) => eb.or([eb('senderId', '=', user.id), eb('recipientId', '=', user.id)]))
      .groupBy(sql`1`)
      .execute();
    const lastAt = new Map(lastRows.map((r) => [r.other, r.last]));

    const friends = [];
    const incoming = [];
    const outgoing = [];
    for (const r of rows) {
      const person = { userId: r.userId, name: r.name, avatarUrl: r.avatarUrl };
      if (r.status === 'accepted') {
        const hidden = isPresenceHidden(r.settings);
        friends.push({
          ...person,
          online: !hidden && (counts.get(r.userId) ?? 0) > 0,
          lastActiveAt: hidden ? null : r.lastActiveAt,
          unread: unread.get(r.userId) ?? 0,
          lastMessageAt: lastAt.get(r.userId) ?? null,
          since: r.acceptedAt,
        });
      } else if (r.requesterId === user.id) {
        outgoing.push({ ...person, createdAt: r.createdAt });
      } else {
        incoming.push({ ...person, createdAt: r.createdAt });
      }
    }
    friends.sort(
      (a, b) =>
        Number(b.online) - Number(a.online) ||
        (a.name ?? '').localeCompare(b.name ?? '', 'de'),
    );

    return {
      friends,
      incoming,
      outgoing,
      hidden: isPresenceHidden(user.settings),
      canSeeAll: this.canSeeAll(user),
      retentionDays: await this.retentionDays(user.workspaceId),
    };
  }

  /** Zähler für das Symbol in der Kopfzeile. */
  async summary(user: User) {
    if (!hasPermission(user, 'friends')) return { enabled: false, unread: 0, incoming: 0 };
    const [unread, incoming] = await Promise.all([
      this.db
        .selectFrom('lt4ChatMessages as m')
        .innerJoin('lt4Friendships as f', (join) =>
          join.on(
            sql`LEAST(f.requester_id, f.addressee_id)`,
            '=',
            sql`LEAST(m.sender_id, m.recipient_id)`,
          ).on(
            sql`GREATEST(f.requester_id, f.addressee_id)`,
            '=',
            sql`GREATEST(m.sender_id, m.recipient_id)`,
          ),
        )
        .select(sql<string>`count(*)`.as('n'))
        .where('m.recipientId', '=', user.id)
        .where('m.readAt', 'is', null)
        .where('f.status', '=', 'accepted')
        .executeTakeFirst(),
      this.db
        .selectFrom('lt4Friendships')
        .select(sql<string>`count(*)`.as('n'))
        .where('addresseeId', '=', user.id)
        .where('status', '=', 'pending')
        .executeTakeFirst(),
    ]);
    return {
      enabled: true,
      unread: Number(unread?.n ?? 0),
      incoming: Number(incoming?.n ?? 0),
    };
  }

  /** Personen suchen, um sie als Freund hinzuzufügen (nur Name, keine E-Mail). */
  async search(user: User, query: string) {
    this.assertCanUse(user);
    const q = query.trim();
    if (q.length < 2) return { items: [] };
    const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const people = (await this.activePeople(user.workspaceId)
      .where('id', '!=', user.id)
      .where('name', 'ilike', like)
      .orderBy('name')
      .limit(40)
      .execute()) as PersonRow[];
    const allowed = people.filter((p) => hasPermission(p, 'friends')).slice(0, 20);
    if (!allowed.length) return { items: [] };

    const pairs = await this.db
      .selectFrom('lt4Friendships')
      .select(['requesterId', 'addresseeId', 'status'])
      .where('workspaceId', '=', user.workspaceId)
      .where((eb) =>
        eb.or([
          eb.and([eb('requesterId', '=', user.id), eb('addresseeId', 'in', allowed.map((p) => p.id))]),
          eb.and([eb('addresseeId', '=', user.id), eb('requesterId', 'in', allowed.map((p) => p.id))]),
        ]),
      )
      .execute();
    const relation = new Map<string, Relation>();
    for (const p of pairs) {
      const other = p.requesterId === user.id ? p.addresseeId : p.requesterId;
      relation.set(
        other,
        p.status === 'accepted' ? 'friend' : p.requesterId === user.id ? 'outgoing' : 'incoming',
      );
    }
    return {
      items: allowed.map((p) => ({
        userId: p.id,
        name: p.name,
        avatarUrl: p.avatarUrl,
        relation: relation.get(p.id) ?? 'none',
      })),
    };
  }

  private checkRequestRate(userId: string) {
    const now = Date.now();
    const log = (this.requestLog.get(userId) ?? []).filter((t) => now - t < 3600_000);
    if (log.length >= MAX_REQUESTS_PER_HOUR) {
      throw new BadRequestException('Too many friend requests. Please try again later.');
    }
    log.push(now);
    this.requestLog.set(userId, log);
  }

  /** Anfrage senden. Liegt schon eine Anfrage der anderen Person vor, wird sie angenommen. */
  async request(user: User, targetId: string) {
    this.assertCanUse(user);
    const target = await this.loadTarget(user, targetId);
    if (!hasPermission(target, 'friends')) {
      throw new BadRequestException('This person cannot use friends and chat');
    }
    const existing = await this.findPair(user.id, target.id, user.workspaceId);
    if (existing) {
      if (existing.status === 'accepted') return { relation: 'friend' as Relation };
      if (existing.requesterId === user.id) return { relation: 'outgoing' as Relation };
      return this.accept(user, target.id);
    }
    this.checkRequestRate(user.id);
    await this.db
      .insertInto('lt4Friendships')
      .values({
        workspaceId: user.workspaceId,
        requesterId: user.id,
        addresseeId: target.id,
        status: 'pending',
      })
      .onConflict((oc) => oc.doNothing())
      .execute();
    this.emitTo([target.id], {
      type: 'request',
      userId: user.id,
      name: user.name,
    });
    return { relation: 'outgoing' as Relation };
  }

  async accept(user: User, requesterId: string) {
    this.assertCanUse(user);
    const res = await this.db
      .updateTable('lt4Friendships')
      .set({ status: 'accepted', acceptedAt: new Date() })
      .where('workspaceId', '=', user.workspaceId)
      .where('requesterId', '=', requesterId)
      .where('addresseeId', '=', user.id)
      .where('status', '=', 'pending')
      .executeTakeFirst();
    if (!Number(res.numUpdatedRows)) throw new NotFoundException('Friend request not found');
    this.emitTo([requesterId], { type: 'accepted', userId: user.id, name: user.name });
    this.emitTo([user.id], { type: 'changed' });
    return { relation: 'friend' as Relation };
  }

  /** Anfrage ablehnen, eigene Anfrage zurückziehen oder Freundschaft beenden. */
  async remove(user: User, otherId: string) {
    this.assertCanUse(user);
    const res = await this.db
      .deleteFrom('lt4Friendships')
      .where('workspaceId', '=', user.workspaceId)
      .where((eb) =>
        eb.or([
          eb.and([eb('requesterId', '=', user.id), eb('addresseeId', '=', otherId)]),
          eb.and([eb('requesterId', '=', otherId), eb('addresseeId', '=', user.id)]),
        ]),
      )
      .executeTakeFirst();
    if (Number(res.numDeletedRows)) {
      this.emitTo([otherId, user.id], { type: 'changed' });
    }
    return { relation: 'none' as Relation };
  }

  async setHidden(user: User, hidden: boolean) {
    this.assertCanUse(user);
    await this.db
      .updateTable('users')
      .set({
        settings: sql`COALESCE(settings, '{}'::jsonb) || jsonb_build_object('lt4Friends', ${JSON.stringify({ hidden })}::text::jsonb)`,
      })
      .where('id', '=', user.id)
      .execute();
    const friends = await this.friendIds(user.id, user.workspaceId);
    const online = (await this.userConnections(user.id)) > 0;
    this.emitTo(friends, {
      type: 'presence',
      userId: user.id,
      online: hidden ? false : online,
      hidden,
    });
    return { hidden };
  }

  // ------------------------------------------------- Speicherdauer (Admins)

  async retentionDays(workspaceId: string): Promise<number> {
    const row = await this.db
      .selectFrom('workspaces')
      .select(['settings'])
      .where('id', '=', workspaceId)
      .executeTakeFirst();
    return retentionFromSettings(row?.settings);
  }

  async getChatSettings(user: User) {
    if (!hasPermission(user, 'settings')) throw new ForbiddenException();
    return {
      retentionDays: await this.retentionDays(user.workspaceId),
      defaultDays: defaultRetentionDays(),
      min: MIN_RETENTION_DAYS,
      max: MAX_RETENTION_DAYS,
    };
  }

  async updateChatSettings(user: User, days: number) {
    if (!hasPermission(user, 'settings')) throw new ForbiddenException();
    if (!Number.isInteger(days) || days < MIN_RETENTION_DAYS || days > MAX_RETENTION_DAYS) {
      throw new BadRequestException('Retention must be between 1 and 1095 days');
    }
    await this.db
      .updateTable('workspaces')
      .set({
        settings: sql`jsonb_set(coalesce(settings, '{}'::jsonb), '{lt4Chat}', ${JSON.stringify({ retentionDays: days })}::text::jsonb)`,
      })
      .where('id', '=', user.workspaceId)
      .execute();
    return this.getChatSettings(user);
  }

  // ------------------------------------------------------ Online-Monitor

  async monitor(user: User) {
    if (!this.canSeeAll(user)) throw new ForbiddenException();
    const people = (await this.activePeople(user.workspaceId)
      .orderBy('name')
      .limit(5000)
      .execute()) as PersonRow[];
    const counts = await this.onlineCounts(user.workspaceId, true);
    const friendSet = new Set(
      hasPermission(user, 'friends') ? await this.friendIds(user.id, user.workspaceId) : [],
    );
    const items = people.map((p) => ({
      userId: p.id,
      name: p.name,
      avatarUrl: p.avatarUrl,
      role: p.role,
      online: (counts.get(p.id) ?? 0) > 0,
      connections: counts.get(p.id) ?? 0,
      lastActiveAt: p.lastActiveAt,
      hidden: isPresenceHidden(p.settings),
      isFriend: friendSet.has(p.id),
      isSelf: p.id === user.id,
    }));
    items.sort(
      (a, b) =>
        Number(b.online) - Number(a.online) ||
        (a.name ?? '').localeCompare(b.name ?? '', 'de'),
    );
    return {
      items,
      online: items.filter((i) => i.online).length,
      total: items.length,
    };
  }
}
