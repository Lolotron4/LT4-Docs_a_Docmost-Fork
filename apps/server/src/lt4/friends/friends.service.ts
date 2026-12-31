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
// - Chatten: mit Freunden; mit allen, wenn man das Recht "chat_all" hat;
//   sonst je nach Einstellung der anderen Person ("Wer darf mir schreiben":
//   alle / Freunde von Freunden / nur Freunde). Blockierte Personen können
//   nicht schreiben und keine Anfragen senden, außer sie haben eine
//   Ausnahme-Rolle (Einstellungen > Freunde und Chat).
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User } from '@docmost/db/types/entity.types';
import {
  LT4_WS_CONNECTED,
  LT4_WS_DISCONNECTED,
  WsGateway,
} from '../../ws/ws.gateway';
import { hasPermission, roleKeysOf } from '../roles/role-store';
import { gameInvitesOf } from '../games/game-summary';
import { ChatNotificationService } from './chat-notification.service';
import {
  ChatSettings,
  chatSettingsFromWorkspace,
  defaultRetentionDays,
  MAX_CALL_PEOPLE,
  MAX_FILE_MB,
  MAX_FILE_RULES,
  MAX_RETENTION_DAYS,
  MIN_CALL_PEOPLE,
  MIN_FILE_MB,
  MIN_RETENTION_DAYS,
  normalizeChatSettings,
  publicChatSettings,
} from './chat-settings';
import { defaultStunUrls, iceConfig, invalidIceUrls, turnConfig } from './call-ice';

export const FRIENDS_WS_EVENT = 'lt4:friends';
/** Jemand darf eine Unterhaltung evtl. nicht mehr nutzen (laufende Anrufe prüfen). */
export const LT4_CHAT_ACCESS_CHANGED = 'lt4.chat.access_changed';

/** Kurzer Puffer, damit ein Neuladen der Seite nicht als "offline" zählt. */
const OFFLINE_GRACE_MS = 4000;
/** Wie lange die gezählten Verbindungen eines Arbeitsbereichs gelten. */
const ONLINE_CACHE_MS = 3000;
const MAX_REQUESTS_PER_HOUR = 30;
export const MAX_NOTE_LENGTH = 1000;

export type Relation = 'none' | 'friend' | 'incoming' | 'outgoing' | 'blocked';

/** Wer darf mir Nachrichten schicken? (users.settings.lt4Friends.messagePolicy) */
export const MESSAGE_POLICIES = ['everyone', 'fof', 'friends'] as const;
export type MessagePolicy = (typeof MESSAGE_POLICIES)[number];

export function messagePolicyOf(settings: unknown): MessagePolicy {
  const p = (settings as any)?.lt4Friends?.messagePolicy;
  return MESSAGE_POLICIES.includes(p) ? p : 'friends';
}

/** Wer darf mich anrufen? contacts = alle, die mir schreiben dürfen. */
export const CALL_POLICIES = ['contacts', 'friends', 'nobody'] as const;
export type CallPolicy = (typeof CALL_POLICIES)[number];

export function callPolicyOf(settings: unknown): CallPolicy {
  const p = (settings as any)?.lt4Friends?.callPolicy;
  return CALL_POLICIES.includes(p) ? p : 'friends';
}

/** Vor dem Öffnen externer Links im Chat nachfragen? (Standard: ja) */
export function confirmLinksOf(settings: unknown): boolean {
  return (settings as any)?.lt4Friends?.confirmLinks !== false;
}

type RoleHolderLike = { id: string; role: string | null; workspaceId: string };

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

@Injectable()
export class FriendsService {
  private readonly logger = new Logger(FriendsService.name);
  private onlineCache = new Map<string, { at: number; counts: Map<string, number> }>();
  private offlineTimers = new Map<string, NodeJS.Timeout>();
  private requestLog = new Map<string, number[]>();

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly ws: WsGateway,
    private readonly chatNotifications: ChatNotificationService,
    private readonly events: EventEmitter2,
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

  // ------------------------------------------- Blockieren und Kontakt

  /** Rollen aus "Ausnahmen" (Einstellungen > Freunde und Chat) können nicht blockiert werden. */
  isBlockExempt(person: RoleHolderLike, settings: ChatSettings): boolean {
    const keys = roleKeysOf(person as any);
    return keys.some((k) => settings.blockExemptRoles.includes(k));
  }

  /** Wen habe ich blockiert, wer hat mich blockiert (beschränkt auf otherIds)? */
  async blockSets(userId: string, otherIds?: string[]) {
    let q = this.db
      .selectFrom('lt4UserBlocks')
      .select(['blockerId', 'blockedId'])
      .where((eb) => eb.or([eb('blockerId', '=', userId), eb('blockedId', '=', userId)]));
    if (otherIds) {
      if (!otherIds.length) return { iBlocked: new Set<string>(), blockedMe: new Set<string>() };
      q = q.where((eb) =>
        eb.or([eb('blockerId', 'in', otherIds), eb('blockedId', 'in', otherIds)]),
      );
    }
    const rows = await q.execute();
    const iBlocked = new Set<string>();
    const blockedMe = new Set<string>();
    for (const r of rows) {
      if (r.blockerId === userId) iBlocked.add(r.blockedId);
      else blockedMe.add(r.blockerId);
    }
    return { iBlocked, blockedMe };
  }

  /** Welche Kandidaten haben mindestens einen gemeinsamen Freund mit mir? */
  private async withMutualFriend(workspaceId: string, candidates: string[], myFriends: Set<string>) {
    const result = new Set<string>();
    if (!candidates.length || !myFriends.size) return result;
    const friends = [...myFriends];
    const rows = await this.db
      .selectFrom('lt4Friendships')
      .select(['requesterId', 'addresseeId'])
      .where('workspaceId', '=', workspaceId)
      .where('status', '=', 'accepted')
      .where((eb) =>
        eb.or([
          eb.and([eb('requesterId', 'in', candidates), eb('addresseeId', 'in', friends)]),
          eb.and([eb('addresseeId', 'in', candidates), eb('requesterId', 'in', friends)]),
        ]),
      )
      .execute();
    const cand = new Set(candidates);
    for (const r of rows) {
      if (cand.has(r.requesterId)) result.add(r.requesterId);
      if (cand.has(r.addresseeId)) result.add(r.addresseeId);
    }
    return result;
  }

  /**
   * Mit wem darf `user` einen Einzelchat führen?
   * - 'start': neuen Chat beginnen: Freund, Recht chat_all oder die
   *   Einstellung "Wer darf mir schreiben" der anderen Person erlaubt es.
   * - 'reply': bestehender Chat: zusätzlich, wenn die andere Person mich
   *   anschreiben darf (z. B. Lehrkraft mit chat_all hat mir geschrieben).
   * Blockieren schließt aus, außer die blockierte Person hat eine Ausnahme-Rolle.
   */
  async contactable(user: User, otherIds: string[], mode: 'start' | 'reply'): Promise<Set<string>> {
    const ids = [...new Set(otherIds)].filter((id) => id && id !== user.id);
    const result = new Set<string>();
    if (!ids.length) return result;
    const settings = await this.chatSettings(user.workspaceId);
    const people = (await this.activePeople(user.workspaceId)
      .where('id', 'in', ids)
      .execute()) as PersonRow[];
    const friends = new Set(await this.friendIds(user.id, user.workspaceId));
    const { iBlocked, blockedMe } = await this.blockSets(user.id, ids);
    const meExempt = this.isBlockExempt(user as any, settings);
    const meAll = hasPermission(user, 'chat_all');
    const myPolicy = messagePolicyOf(user.settings);
    const needFof = people
      .filter(
        (p) =>
          !friends.has(p.id) &&
          (messagePolicyOf(p.settings) === 'fof' || (mode === 'reply' && myPolicy === 'fof')),
      )
      .map((p) => p.id);
    const mutual = await this.withMutualFriend(user.workspaceId, needFof, friends);
    for (const p of people) {
      if (!hasPermission(p, 'friends')) continue;
      if (iBlocked.has(p.id) && !this.isBlockExempt(p, settings)) continue;
      if (blockedMe.has(p.id) && !meExempt) continue;
      if (friends.has(p.id)) {
        result.add(p.id);
        continue;
      }
      const policy = messagePolicyOf(p.settings);
      if (meAll || policy === 'everyone' || (policy === 'fof' && mutual.has(p.id))) {
        result.add(p.id);
        continue;
      }
      if (
        mode === 'reply' &&
        (hasPermission(p, 'chat_all') ||
          myPolicy === 'everyone' ||
          (myPolicy === 'fof' && mutual.has(p.id)))
      ) {
        result.add(p.id);
      }
    }
    return result;
  }

  /**
   * Bei wem darf es klingeln? Einzelanruf: je nach Einstellung der anderen Person.
   * Gruppe: alle Mitglieder, die Anrufe zulassen und die anrufende Person nicht blockiert haben.
   */
  async callable(user: User, otherIds: string[], kind: 'direct' | 'group'): Promise<string[]> {
    if (!otherIds.length) return [];
    const people = (await this.activePeople(user.workspaceId)
      .where('id', 'in', otherIds)
      .execute()) as PersonRow[];
    const friends = new Set(await this.friendIds(user.id, user.workspaceId));
    const { blockedMe } = await this.blockSets(user.id, otherIds);
    return people
      .filter((p) => hasPermission(p, 'friends'))
      .filter((p) => {
        const policy = callPolicyOf(p.settings);
        if (policy === 'nobody') return false;
        if (kind === 'group') return !blockedMe.has(p.id);
        return policy === 'contacts' || friends.has(p.id);
      })
      .map((p) => p.id);
  }

  accessChanged(workspaceId: string) {
    this.events.emit(LT4_CHAT_ACCESS_CHANGED, { workspaceId });
  }

  async block(user: User, targetId: string) {
    this.assertCanUse(user);
    if (targetId === user.id) throw new BadRequestException('You cannot block yourself');
    const target = (await this.activePeople(user.workspaceId)
      .where('id', '=', targetId)
      .executeTakeFirst()) as PersonRow | undefined;
    if (!target) throw new NotFoundException('Person not found');
    const settings = await this.chatSettings(user.workspaceId);
    if (this.isBlockExempt(target, settings)) {
      throw new ForbiddenException('This person cannot be blocked');
    }
    await this.db
      .insertInto('lt4UserBlocks')
      .values({ workspaceId: user.workspaceId, blockerId: user.id, blockedId: target.id })
      .onConflict((oc) => oc.doNothing())
      .execute();
    // Freundschaft und offene Anfragen enden
    await this.db
      .deleteFrom('lt4Friendships')
      .where('workspaceId', '=', user.workspaceId)
      .where((eb) =>
        eb.or([
          eb.and([eb('requesterId', '=', user.id), eb('addresseeId', '=', target.id)]),
          eb.and([eb('requesterId', '=', target.id), eb('addresseeId', '=', user.id)]),
        ]),
      )
      .execute();
    await this.chatNotifications.settleRequest(user.id, target.id, false);
    this.accessChanged(user.workspaceId);
    await this.dropHiddenChat(user, target.id);
    this.emitTo([user.id, target.id], { type: 'changed' });
    return { blocked: true };
  }

  /** Einzelchat nicht mehr erlaubt (blockiert/entfreundet)? Dann verschwinden auch die Benachrichtigungen. */
  private async dropHiddenChat(user: User, otherId: string) {
    if ((await this.contactable(user, [otherId], 'reply')).has(otherId)) return;
    const info = (await this.directInfo(user.id, user.workspaceId)).get(otherId);
    if (info) await this.chatNotifications.dropConversation(info.conversationId, [user.id, otherId]);
  }

  async unblock(user: User, targetId: string) {
    this.assertCanUse(user);
    await this.db
      .deleteFrom('lt4UserBlocks')
      .where('blockerId', '=', user.id)
      .where('blockedId', '=', targetId)
      .execute();
    this.emitTo([user.id, targetId], { type: 'changed' });
    return { blocked: false };
  }

  /** Meine Einstellungen: wer darf mir schreiben, wen habe ich blockiert. */
  async privacy(user: User) {
    this.assertCanUse(user);
    const blocked = await this.db
      .selectFrom('lt4UserBlocks as b')
      .innerJoin('users as u', 'u.id', 'b.blockedId')
      .select(['u.id as userId', 'u.name', 'u.avatarUrl', 'b.createdAt'])
      .where('b.blockerId', '=', user.id)
      .orderBy('u.name')
      .execute();
    return {
      messagePolicy: messagePolicyOf(user.settings),
      callPolicy: callPolicyOf(user.settings),
      confirmLinks: confirmLinksOf(user.settings),
      blocked,
    };
  }

  async setConfirmLinks(user: User, confirmLinks: boolean) {
    this.assertCanUse(user);
    await this.setFriendSetting(user.id, { confirmLinks });
    return { confirmLinks };
  }

  // --------------------------------------------------- Private Notizen

  /** Eigene Notizen über andere Personen (Personen-ID -> Text). */
  private async notes(user: User): Promise<Record<string, string>> {
    const rows = await this.db
      .selectFrom('lt4FriendNotes')
      .select(['aboutId', 'note'])
      .where('ownerId', '=', user.id)
      .execute();
    return Object.fromEntries(rows.map((r) => [r.aboutId, r.note]));
  }

  /** Notiz über einen Freund speichern; leerer Text löscht sie (auch nach Ende der Freundschaft). */
  async setNote(user: User, aboutId: string, raw: string) {
    this.assertCanUse(user);
    const note = raw.replace(/\r\n?/g, '\n').replace(/\u0000/g, '').trim();
    if (note.length > MAX_NOTE_LENGTH) throw new BadRequestException('Note is too long');
    if (!note) {
      await this.db
        .deleteFrom('lt4FriendNotes')
        .where('ownerId', '=', user.id)
        .where('aboutId', '=', aboutId)
        .execute();
      return { note: '' };
    }
    if (!(await this.areFriends(user.id, aboutId, user.workspaceId))) {
      throw new ForbiddenException('You can only write notes about friends');
    }
    await this.db
      .insertInto('lt4FriendNotes')
      .values({ workspaceId: user.workspaceId, ownerId: user.id, aboutId, note })
      .onConflict((oc) =>
        oc.columns(['ownerId', 'aboutId']).doUpdateSet({ note, updatedAt: new Date() }),
      )
      .execute();
    return { note };
  }

  async setCallPolicy(user: User, callPolicy: CallPolicy) {
    this.assertCanUse(user);
    await this.setFriendSetting(user.id, { callPolicy });
    return { callPolicy };
  }

  async setMessagePolicy(user: User, policy: MessagePolicy) {
    this.assertCanUse(user);
    if (!MESSAGE_POLICIES.includes(policy)) throw new BadRequestException('Invalid setting');
    await this.setFriendSetting(user.id, { messagePolicy: policy });
    return { messagePolicy: policy };
  }

  /** Ein Feld in users.settings.lt4Friends setzen, andere Felder bleiben. */
  private async setFriendSetting(userId: string, patch: Record<string, unknown>) {
    await this.db
      .updateTable('users')
      .set({
        settings: sql`jsonb_set(COALESCE(settings, '{}'::jsonb), '{lt4Friends}', COALESCE(settings->'lt4Friends', '{}'::jsonb) || ${JSON.stringify(patch)}::text::jsonb)`,
      })
      .where('id', '=', userId)
      .execute();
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
        'u.role',
      ])
      .where('f.workspaceId', '=', user.workspaceId)
      .where((eb) => eb.or([eb('f.requesterId', '=', user.id), eb('f.addresseeId', '=', user.id)]))
      .where('u.deletedAt', 'is', null)
      .where('u.deactivatedAt', 'is', null)
      .execute();

    const [counts, direct, settings, notes] = await Promise.all([
      this.onlineCounts(user.workspaceId),
      this.directInfo(user.id, user.workspaceId),
      this.chatSettings(user.workspaceId),
      this.notes(user),
    ]);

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
          unread: direct.get(r.userId)?.unread ?? 0,
          lastMessageAt: direct.get(r.userId)?.lastMessageAt ?? null,
          since: r.acceptedAt,
          canBlock: !this.isBlockExempt(
            { id: r.userId, role: r.role, workspaceId: user.workspaceId },
            settings,
          ),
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
      notes,
      retentionDays: settings.retentionDays,
      chat: publicChatSettings(settings),
    };
  }

  /** Ungelesene Nachrichten pro Unterhaltung (nur Unterhaltungen, in denen man Mitglied ist). */
  async unreadByConversation(userId: string): Promise<Map<string, number>> {
    const rows = await this.db
      .selectFrom('lt4ChatMembers as mem')
      .innerJoin('lt4ChatMessages as m', 'm.conversationId', 'mem.conversationId')
      .select(['mem.conversationId', sql<string>`count(*)`.as('n')])
      .where('mem.userId', '=', userId)
      .where((eb) => eb.or([eb('m.senderId', '!=', userId), eb('m.senderId', 'is', null)]))
      .where('m.kind', '!=', 'system')
      .where(sql<boolean>`m.created_at > coalesce(mem.last_read_at, mem.joined_at)`)
      .groupBy('mem.conversationId')
      .execute();
    return new Map(rows.map((r) => [r.conversationId, Number(r.n)]));
  }

  /** Einzel-Unterhaltung pro Freund: Ungelesene und letzte Nachricht. */
  async directInfo(userId: string, workspaceId: string, unreadMap?: Map<string, number>) {
    const convs = await this.db
      .selectFrom('lt4ChatConversations as c')
      .innerJoin('lt4ChatMembers as mem', 'mem.conversationId', 'c.id')
      .select(['c.id', 'c.pairKey', 'c.lastMessageAt'])
      .where('c.workspaceId', '=', workspaceId)
      .where('c.kind', '=', 'direct')
      .where('mem.userId', '=', userId)
      .execute();
    const unread = unreadMap ?? (await this.unreadByConversation(userId));
    const map = new Map<string, { conversationId: string; unread: number; lastMessageAt: unknown }>();
    for (const c of convs) {
      const other = (c.pairKey ?? '').split(':').find((id) => id !== userId);
      if (other) {
        map.set(other, {
          conversationId: c.id,
          unread: unread.get(c.id) ?? 0,
          lastMessageAt: c.lastMessageAt,
        });
      }
    }
    return map;
  }

  /** Zähler für das Symbol in der Kopfzeile. */
  async summary(user: User) {
    if (!hasPermission(user, 'friends')) return { enabled: false, unread: 0, incoming: 0, gameInvites: 0 };
    const [unreadMap, incoming] = await Promise.all([
      this.unreadByConversation(user.id),
      this.db
        .selectFrom('lt4Friendships')
        .select(sql<string>`count(*)`.as('n'))
        .where('addresseeId', '=', user.id)
        .where('status', '=', 'pending')
        .executeTakeFirst(),
    ]);
    // Einzelchats, die man nicht (mehr) führen darf, zählen nicht
    const direct = await this.directInfo(user.id, user.workspaceId, unreadMap);
    const friendSet = await this.contactable(user, [...direct.keys()], 'reply');
    let unread = 0;
    const hiddenConv = new Set<string>();
    for (const [other, info] of direct) if (!friendSet.has(other)) hiddenConv.add(info.conversationId);
    for (const [conv, n] of unreadMap) if (!hiddenConv.has(conv)) unread += n;
    const { gamesEnabled, disabledGames } = await this.chatSettings(user.workspaceId);
    const gameInvites = gamesEnabled ? (await gameInvitesOf(this.db, user.id, user.workspaceId, disabledGames)).length : 0;
    return { enabled: true, unread, incoming: Number(incoming?.n ?? 0), gameInvites };
  }

  /** Freundschaften und offene Anfragen der Person (andere Person -> Zustand). */
  private async friendshipStates(user: User): Promise<Map<string, Relation>> {
    const pairs = await this.db
      .selectFrom('lt4Friendships')
      .select(['requesterId', 'addresseeId', 'status'])
      .where('workspaceId', '=', user.workspaceId)
      .where((eb) => eb.or([eb('requesterId', '=', user.id), eb('addresseeId', '=', user.id)]))
      .execute();
    const states = new Map<string, Relation>();
    for (const p of pairs) {
      const other = p.requesterId === user.id ? p.addresseeId : p.requesterId;
      states.set(
        other,
        p.status === 'accepted' ? 'friend' : p.requesterId === user.id ? 'outgoing' : 'incoming',
      );
    }
    return states;
  }

  /** Beziehung zu Personen und ob man ihnen eine Freundschaftsanfrage senden darf. */
  async relations(user: User, people: RoleHolderLike[]) {
    const states = await this.friendshipStates(user);
    const settings = await this.chatSettings(user.workspaceId);
    const { iBlocked, blockedMe } = await this.blockSets(user.id, people.map((p) => p.id));
    const meExempt = this.isBlockExempt(user as any, settings);
    return new Map(
      people.map((p) => {
        const relation: Relation = iBlocked.has(p.id) ? 'blocked' : (states.get(p.id) ?? 'none');
        const canRequest =
          p.id !== user.id &&
          relation === 'none' &&
          hasPermission(p, 'friends') &&
          (meExempt || !blockedMe.has(p.id));
        return [p.id, { relation, canRequest }] as const;
      }),
    );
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
    const settings = await this.chatSettings(user.workspaceId);
    const blocks = await this.blockSets(user.id, people.map((p) => p.id));
    const meExempt = this.isBlockExempt(user as any, settings);
    // Wer mich blockiert hat, taucht nicht auf (außer ich habe eine Ausnahme-Rolle)
    const allowed = people
      .filter((p) => hasPermission(p, 'friends'))
      .filter((p) => meExempt || !blocks.blockedMe.has(p.id))
      .slice(0, 20);
    if (!allowed.length) return { items: [] };
    const canMessage = await this.contactable(user, allowed.map((p) => p.id), 'start');

    const relation = await this.friendshipStates(user);
    return {
      items: allowed.map((p) => ({
        userId: p.id,
        name: p.name,
        avatarUrl: p.avatarUrl,
        relation: blocks.iBlocked.has(p.id) ? ('blocked' as Relation) : (relation.get(p.id) ?? 'none'),
        canMessage: canMessage.has(p.id),
        canBlock: !this.isBlockExempt(p, settings),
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
    const settings = await this.chatSettings(user.workspaceId);
    const blocks = await this.blockSets(user.id, [target.id]);
    if (blocks.iBlocked.has(target.id)) {
      throw new BadRequestException('Unblock this person first');
    }
    if (blocks.blockedMe.has(target.id) && !this.isBlockExempt(user as any, settings)) {
      throw new BadRequestException('You cannot send a friend request to this person');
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
    await this.chatNotifications.friendRequest(user, target.id);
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
    await this.chatNotifications.settleRequest(user.id, requesterId, true);
    await this.chatNotifications.friendAccepted(user, requesterId);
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
      await this.chatNotifications.settleRequest(user.id, otherId, false);
      this.accessChanged(user.workspaceId);
      await this.dropHiddenChat(user, otherId);
      this.emitTo([otherId, user.id], { type: 'changed' });
    }
    return { relation: 'none' as Relation };
  }

  async setHidden(user: User, hidden: boolean) {
    this.assertCanUse(user);
    await this.setFriendSetting(user.id, { hidden });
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

  // ------------------------------------------------------ Einstellungen

  async chatSettings(workspaceId: string): Promise<ChatSettings> {
    const row = await this.db
      .selectFrom('workspaces')
      .select(['settings'])
      .where('id', '=', workspaceId)
      .executeTakeFirst();
    return chatSettingsFromWorkspace(row?.settings);
  }

  async retentionDays(workspaceId: string): Promise<number> {
    return (await this.chatSettings(workspaceId)).retentionDays;
  }

  private adminView(s: ChatSettings) {
    const { gifApiKey, callTurnSecret, ...rest } = s;
    return {
      ...rest,
      hasGifApiKey: !!gifApiKey,
      gifApiKeyHint: gifApiKey ? `…${gifApiKey.slice(-4)}` : '',
      callStunUrls: s.callStunUrls ?? defaultStunUrls(),
      defaultStunUrls: defaultStunUrls(),
      hasCallTurnSecret: !!callTurnSecret,
      /** TURN einsatzbereit (Einstellung oder Umgebungsvariablen)? */
      turnReady: !!turnConfig(s),
      turnFromEnv: !s.callTurnUrls && !!turnConfig(s),
      defaultRetentionDays: defaultRetentionDays(),
      limits: {
        minDays: MIN_RETENTION_DAYS,
        maxDays: MAX_RETENTION_DAYS,
        minFileMb: MIN_FILE_MB,
        maxFileMb: MAX_FILE_MB,
        maxRules: MAX_FILE_RULES,
        minCallPeople: MIN_CALL_PEOPLE,
        maxCallPeople: MAX_CALL_PEOPLE,
      },
    };
  }

  async getChatSettings(user: User) {
    if (!hasPermission(user, 'settings')) throw new ForbiddenException();
    return this.adminView(await this.chatSettings(user.workspaceId));
  }

  /** Verbindungsdaten für "Verbindung testen" (gespeicherte Einstellungen). */
  async testIce(user: User) {
    if (!hasPermission(user, 'settings')) throw new ForbiddenException();
    return iceConfig(await this.chatSettings(user.workspaceId));
  }

  /** Teil-Update; gifApiKey/callTurnSecret: undefined = behalten, '' = entfernen. */
  async updateChatSettings(user: User, input: Partial<ChatSettings>) {
    if (!hasPermission(user, 'settings')) throw new ForbiddenException();
    const badUrls = [
      ...invalidIceUrls(input.callStunUrls, 'stun'),
      ...invalidIceUrls(input.callTurnUrls, 'turn'),
    ];
    if (badUrls.length) throw new BadRequestException('Invalid STUN or TURN address');
    const current = await this.chatSettings(user.workspaceId);
    const merged: Record<string, unknown> = { ...current };
    for (const [k, v] of Object.entries(input)) {
      if (v !== undefined) merged[k] = typeof v === 'string' ? v.trim() : v;
    }
    const next = normalizeChatSettings(merged);
    await this.db
      .updateTable('workspaces')
      .set({
        settings: sql`jsonb_set(coalesce(settings, '{}'::jsonb), '{lt4Chat}', ${JSON.stringify(next)}::text::jsonb)`,
      })
      .where('id', '=', user.workspaceId)
      .execute();
    if (current.callsEnabled && !next.callsEnabled) this.accessChanged(user.workspaceId);
    return this.adminView(next);
  }

  // ------------------------------------------------------ Online-Monitor

  async monitor(user: User) {
    if (!this.canSeeAll(user)) throw new ForbiddenException();
    const people = (await this.activePeople(user.workspaceId)
      .orderBy('name')
      .limit(5000)
      .execute()) as PersonRow[];
    const counts = await this.onlineCounts(user.workspaceId, true);
    const relations = hasPermission(user, 'friends') ? await this.relations(user, people) : null;
    const canMessage = hasPermission(user, 'friends')
      ? await this.contactable(user, people.map((p) => p.id), 'start')
      : new Set<string>();
    const items = people.map((p) => ({
      userId: p.id,
      name: p.name,
      avatarUrl: p.avatarUrl,
      role: p.role,
      online: (counts.get(p.id) ?? 0) > 0,
      connections: counts.get(p.id) ?? 0,
      lastActiveAt: p.lastActiveAt,
      hidden: isPresenceHidden(p.settings),
      relation: relations?.get(p.id)?.relation ?? ('none' as Relation),
      canRequest: relations?.get(p.id)?.canRequest ?? false,
      canMessage: canMessage.has(p.id),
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
