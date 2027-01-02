// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Chat: Einzelchats zwischen Freunden und Gruppenchats.
//
// - Nachrichtenarten: text, gif, sticker, poll, file, voice, game (lt4/games), system (Gruppen-Ereignisse).
// - Nachrichten sind "temporär": sie werden nach der Speicherdauer des
//   Arbeitsbereichs (Einstellung, Standard 30 Tage) automatisch gelöscht,
//   Dateien/Sprachnachrichten nach ihrer eigenen (kürzeren) Speicherdauer.
// - Einzelchats gehen nur zwischen Freunden. Gruppen legt man mit Freunden an;
//   die Person, die die Gruppe erstellt hat, verwaltet Mitglieder und Namen.
// - Gelesen-Status über lt4_chat_members.last_read_at.
// - Live per WebSocket an alle Mitglieder (Ereignis "lt4:chat").
import {
  BadRequestException,
  ForbiddenException,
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
import { WsGateway } from '../../ws/ws.gateway';
import { StorageService } from '../../integrations/storage/storage.service';
import { FriendsService } from './friends.service';
import { chatSettingsFromWorkspace, defaultRetentionDays } from './chat-settings';
import { isAllowedGifUrl } from './gif.service';
import { gameSummaries } from '../games/game-summary';
import { StickerService } from './sticker.service';
import { ChatNotificationService } from './chat-notification.service';
import { filterExamChatOpen } from '../exam/exam-gate';

export const CHAT_WS_EVENT = 'lt4:chat';
export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_GROUP_MEMBERS = 50;
export const MAX_GROUP_NAME = 60;
const PAGE_SIZE = 50;
/** Höchstens so viele Nachrichten pro Person in RATE_WINDOW_MS. */
const RATE_LIMIT = 15;
const RATE_WINDOW_MS = 10_000;
const CLEANUP_INTERVAL_MS = 60 * 60_000;

export type MessageKind = 'text' | 'gif' | 'sticker' | 'poll' | 'file' | 'voice' | 'game' | 'system';

export interface PollData {
  question: string;
  options: { id: string; text: string }[];
  multiple: boolean;
  closed?: boolean;
}

export function cleanBody(body: string): string {
  // Steuerzeichen außer Zeilenumbruch/Tab entfernen, Ränder kürzen
  return (
    String(body ?? '')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .replace(/\r\n?/g, '\n')
      .trim()
  );
}

export function cleanLine(text: unknown, max: number): string {
  return cleanBody(String(text ?? '')).replace(/\s+/g, ' ').slice(0, max);
}

/** Prüft eine neue Umfrage und vergibt Options-IDs. */
export function validatePoll(input: any): PollData {
  const question = cleanLine(input?.question, 300);
  if (!question) throw new BadRequestException('Poll needs a question');
  const raw: unknown[] = Array.isArray(input?.options) ? input.options : [];
  const texts = raw.map((o) => cleanLine(o, 100)).filter(Boolean);
  if (texts.length < 2) throw new BadRequestException('Poll needs at least two options');
  if (texts.length > 10) throw new BadRequestException('Poll can have at most 10 options');
  return {
    question,
    options: texts.map((text, i) => ({ id: `o${i + 1}`, text })),
    multiple: input?.multiple === true,
  };
}

export function pairKey(a: string, b: string) {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export interface MemberRow {
  userId: string;
  role: string;
  name: string | null;
  avatarUrl: string | null;
  lastReadAt: Date | string | null;
  joinedAt: Date | string;
}

@Injectable()
export class ChatService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ChatService.name);
  private timer: NodeJS.Timeout | null = null;
  private sendLog = new Map<string, number[]>();

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly ws: WsGateway,
    private readonly friends: FriendsService,
    private readonly storage: StorageService,
    private readonly notifications: ChatNotificationService,
    private readonly stickers: StickerService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.cleanup(), CLEANUP_INTERVAL_MS);
    this.timer.unref?.();
    setTimeout(() => void this.cleanup(), 60_000).unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  // -------------------------------------------------------------- Löschen

  /**
   * Löscht abgelaufene Dateien (Speicherdauer für Dateien + Regeln je Größe) und Nachrichten
   * (Speicherdauer für Nachrichten) – pro Arbeitsbereich laut Einstellung.
   */
  async cleanup(workspaceId?: string): Promise<{ messages: number; files: number }> {
    const fallback = defaultRetentionDays();
    const wsFilter = workspaceId ? sql`AND w.id = ${workspaceId}` : sql``;
    const days = (key: string) => sql`LEAST(1095, GREATEST(1,
      COALESCE(NULLIF(w.settings->'lt4Chat'->>${key}, '')::int, ${fallback})))`;
    let files = 0;
    let messages = 0;
    try {
      // Dateien: allgemeine Speicherdauer (höchstens wie Nachrichten) und eigene Regeln je Größe
      let wsQuery = this.db
        .selectFrom('workspaces as w')
        .select(['w.id', 'w.settings'])
        .where((eb) =>
          eb.exists(
            eb.selectFrom('lt4ChatFiles as f').select('f.id').whereRef('f.workspaceId', '=', 'w.id'),
          ),
        );
      if (workspaceId) wsQuery = wsQuery.where('w.id', '=', workspaceId);
      for (const ws of await wsQuery.execute()) {
        const st = chatSettingsFromWorkspace(ws.settings);
        const general = Math.min(st.fileRetentionDays, st.retentionDays);
        const before = (d: number) => sql<Date>`now() - make_interval(days => ${d})`;
        const expired = await this.db
          .selectFrom('lt4ChatFiles')
          .select(['id', 'storagePath', 'messageId'])
          .where('workspaceId', '=', ws.id)
          .where((eb) =>
            eb.or([
              eb('createdAt', '<', before(general)),
              ...st.fileRetentionRules.map((r) =>
                eb.and([
                  eb('fileSize', '>', Math.floor(r.minSizeMb * 1024 * 1024) as any),
                  eb('createdAt', '<', before(Math.min(r.days, general))),
                ]),
              ),
            ]),
          )
          .limit(5000)
          .execute();
        for (const f of expired) {
          await this.storage.delete(f.storagePath).catch(() => undefined);
        }
        if (expired.length) {
          const ids = expired.map((f) => f.id);
          await this.db.deleteFrom('lt4ChatFiles').where('id', 'in', ids).execute();
          const msgIds = expired.map((f) => f.messageId).filter(Boolean) as string[];
          if (msgIds.length) {
            await this.db
              .updateTable('lt4ChatMessages')
              .set({ data: sql`coalesce(data, '{}'::jsonb) || '{"expired":true}'::jsonb` })
              .where('id', 'in', msgIds)
              .execute();
          }
          files += ids.length;
        }
      }

      const res = await sql`
        DELETE FROM lt4_chat_messages m
        USING workspaces w
        WHERE m.workspace_id = w.id
          ${wsFilter}
          AND m.created_at < now() - make_interval(days => ${days('retentionDays')})
          -- Spiele, die über Wochen laufen (Klicker, Fabriken, Tresor, Neonläufer ...): die Frist zählt ab dem letzten Zug
          AND NOT EXISTS (
            SELECT 1 FROM lt4_chat_games g
            WHERE g.message_id = m.id AND g.game IN ('clicker', 'sweep', 'dataworks', 'scrap', 'scratch', 'patterns', 'heap', 'vault', 'coldaisle', 'dash') AND g.status = 'running'
              AND g.turn_at >= now() - make_interval(days => ${days('retentionDays')})
          )
      `.execute(this.db);
      messages = Number(res.numAffectedRows ?? 0);

      // Spielrunden ohne Chat: die Frist zählt ab dem letzten Zug, die Spiele gehen mit
      const rounds = await sql<{ id: string }>`
        DELETE FROM lt4_chat_conversations c
        USING workspaces w
        WHERE c.workspace_id = w.id
          ${wsFilter}
          AND c.kind = 'game'
          AND c.created_at < now() - make_interval(days => ${days('retentionDays')})
          AND NOT EXISTS (
            SELECT 1 FROM lt4_chat_games g
            WHERE g.conversation_id = c.id
              AND g.turn_at >= now() - make_interval(days => ${days('retentionDays')})
          )
        RETURNING c.id
      `.execute(this.db);
      if (rounds.rows.length) {
        await this.db
          .deleteFrom('notifications')
          .where('type', 'in', ['lt4.game_turn', 'lt4.game_invite'])
          .where(sql<string>`data->>'conversationId'`, 'in', rounds.rows.map((r) => r.id))
          .execute();
      }

      let allQuery = this.db.selectFrom('workspaces').select(['id', 'settings']);
      if (workspaceId) allQuery = allQuery.where('id', '=', workspaceId);
      for (const ws of await allQuery.execute()) {
        await this.notifications.cleanup(ws.id, chatSettingsFromWorkspace(ws.settings).retentionDays);
      }
      if (messages || files) {
        this.logger.log(`Deleted ${messages} expired chat messages and ${files} files`);
      }
    } catch (err) {
      this.logger.warn(`Chat cleanup failed: ${(err as Error).message}`);
    }
    return { messages, files };
  }

  // ------------------------------------------------------------- Helfer

  /** Gruppen, in denen die Person ist. */
  async groupIds(userId: string): Promise<string[]> {
    const rows = await this.db
      .selectFrom('lt4ChatMembers as mem')
      .innerJoin('lt4ChatConversations as c', 'c.id', 'mem.conversationId')
      .select('c.id')
      .where('mem.userId', '=', userId)
      .where('c.kind', '=', 'group')
      .execute();
    return rows.map((r) => r.id);
  }

  async memberIds(conversationId: string): Promise<string[]> {
    const rows = await this.db
      .selectFrom('lt4ChatMembers')
      .select(['userId'])
      .where('conversationId', '=', conversationId)
      .execute();
    return rows.map((r) => r.userId);
  }

  async emit(conversationId: string, payload: Record<string, unknown>, extraUserIds: string[] = []) {
    const server = this.ws.server;
    if (!server) return;
    const all = new Set([...(await this.memberIds(conversationId)), ...extraUserIds]);
    // Wer gerade eine Prüfung schreibt, lädt alles danach neu
    const ids = await filterExamChatOpen(all);
    if (!ids.length) return;
    server.to(ids.map((id) => `user-${id}`)).emit(CHAT_WS_EVENT, { conversationId, ...payload });
  }

  /**
   * Prüft, ob die Person die Unterhaltung nutzen darf. Einzelchats nur,
   * solange man befreundet ist. Spielrunden ohne Chat (kind 'game') sind nur für
   * die Mini-Games da: kein Chat, keine Dateien, keine Anrufe.
   */
  async access(user: User, conversationId: string, allowRound = false) {
    this.friends.assertCanUse(user);
    const row = await this.db
      .selectFrom('lt4ChatConversations as c')
      .innerJoin('lt4ChatMembers as mem', 'mem.conversationId', 'c.id')
      .select(['c.id', 'c.kind', 'c.name', 'c.pairKey', 'c.createdBy', 'mem.role', 'mem.joinedAt'])
      .where('c.id', '=', conversationId)
      .where('c.workspaceId', '=', user.workspaceId)
      .where('mem.userId', '=', user.id)
      .executeTakeFirst();
    if (!row || (row.kind === 'game' && !allowRound)) throw new NotFoundException('Chat not found');
    if (row.kind === 'game') return row;
    if (row.kind === 'direct') {
      const other = (row.pairKey ?? '').split(':').find((id) => id !== user.id);
      if (!other || !(await this.friends.contactable(user, [other], 'reply')).has(other)) {
        throw new ForbiddenException('You cannot chat with this person');
      }
    } else {
      const settings = await this.friends.chatSettings(user.workspaceId);
      if (!settings.groupsEnabled) throw new ForbiddenException('Group chats are turned off');
    }
    return row;
  }

  private checkRate(userId: string) {
    const now = Date.now();
    const log = (this.sendLog.get(userId) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
    if (log.length >= RATE_LIMIT) {
      throw new BadRequestException('You are sending messages too fast');
    }
    log.push(now);
    this.sendLog.set(userId, log);
  }

  private toDto(row: any) {
    return {
      id: row.id as string,
      conversationId: row.conversationId as string,
      senderId: row.senderId as string | null,
      kind: row.kind as MessageKind,
      body: row.body as string,
      data: (row.data ?? null) as any,
      createdAt: row.createdAt,
    };
  }

  /** Speichert eine Nachricht und schickt sie live an alle Mitglieder. */
  async insertMessage(
    user: User | null,
    conversationId: string,
    workspaceId: string,
    kind: MessageKind,
    body: string,
    data: unknown,
    extraUserIds: string[] = [],
  ) {
    const row = await this.db
      .insertInto('lt4ChatMessages')
      .values({
        workspaceId,
        conversationId,
        senderId: user?.id ?? null,
        recipientId: null,
        kind,
        body,
        data:
          data === null || data === undefined
            ? null
            : (sql`${JSON.stringify(data)}::text::jsonb` as any),
      })
      .returning(['id', 'conversationId', 'senderId', 'kind', 'body', 'data', 'createdAt'])
      .executeTakeFirstOrThrow();
    await this.db
      .updateTable('lt4ChatConversations')
      .set({ lastMessageAt: row.createdAt as any })
      .where('id', '=', conversationId)
      .execute();
    if (user) {
      // Eigene Nachricht = alles davor gelesen
      await this.db
        .updateTable('lt4ChatMembers')
        .set({ lastReadAt: row.createdAt as any })
        .where('conversationId', '=', conversationId)
        .where('userId', '=', user.id)
        .execute();
      await this.notifications.markRead(user.id, conversationId);
    }
    const message = this.toDto(row);
    const conv = await this.db
      .selectFrom('lt4ChatConversations')
      .select(['kind', 'name'])
      .where('id', '=', conversationId)
      .executeTakeFirst();
    await this.emit(
      conversationId,
      {
        type: 'message',
        message: kind === 'poll' ? { ...message, poll: { votes: {} } } : message,
        senderName: user?.name ?? null,
        senderAvatarUrl: user?.avatarUrl ?? null,
        conversationKind: conv?.kind ?? 'direct',
        conversationName: conv?.name ?? null,
      },
      extraUserIds,
    );
    if (kind !== 'system') this.notifications.schedule(conversationId);
    return kind === 'poll' ? { ...message, poll: { votes: {} } } : message;
  }

  // ------------------------------------------------------- Unterhaltungen

  /** Alle Unterhaltungen: Gruppen und Einzelchats, die man führen darf (siehe contactable). */
  async conversations(user: User) {
    this.friends.assertCanUse(user);
    const settings = await this.friends.chatSettings(user.workspaceId);
    const rows = await this.db
      .selectFrom('lt4ChatConversations as c')
      .innerJoin('lt4ChatMembers as mem', 'mem.conversationId', 'c.id')
      .select(['c.id', 'c.kind', 'c.name', 'c.pairKey', 'c.createdAt', 'c.lastMessageAt', 'mem.role'])
      .where('c.workspaceId', '=', user.workspaceId)
      .where('mem.userId', '=', user.id)
      .execute();
    const otherOf = (key: string | null) =>
      (key ?? '').split(':').find((id) => id !== user.id) ?? null;
    const friendSet = await this.friends.contactable(
      user,
      rows.filter((r) => r.kind === 'direct').map((r) => otherOf(r.pairKey) ?? ''),
      'reply',
    );
    const unread = await this.friends.unreadByConversation(user.id);
    const visible = rows.filter((r) => {
      if (r.kind === 'group') return settings.groupsEnabled;
      const other = otherOf(r.pairKey);
      return !!other && friendSet.has(other);
    });
    if (!visible.length) return { items: [] };
    const ids = visible.map((r) => r.id);

    const counts = await this.db
      .selectFrom('lt4ChatMembers')
      .select(['conversationId', sql<string>`count(*)`.as('n')])
      .where('conversationId', 'in', ids)
      .groupBy('conversationId')
      .execute();
    const memberCount = new Map(counts.map((c) => [c.conversationId, Number(c.n)]));

    const last = await sql<{
      conversationId: string;
      senderId: string | null;
      kind: string;
      body: string;
      senderName: string | null;
    }>`
      SELECT DISTINCT ON (m.conversation_id) m.conversation_id AS "conversationId",
        m.sender_id AS "senderId", m.kind, m.body, u.name AS "senderName"
      FROM lt4_chat_messages m LEFT JOIN users u ON u.id = m.sender_id
      WHERE m.conversation_id IN (${sql.join(ids)})
      ORDER BY m.conversation_id, m.created_at DESC
    `.execute(this.db);
    const lastBy = new Map(last.rows.map((r) => [r.conversationId, r]));

    const otherIds = visible
      .filter((r) => r.kind === 'direct')
      .map((r) => otherOf(r.pairKey))
      .filter(Boolean) as string[];
    const others = otherIds.length
      ? await this.db
          .selectFrom('users')
          .select(['id', 'name', 'avatarUrl', 'role', 'workspaceId'])
          .where('id', 'in', otherIds)
          .execute()
      : [];
    const otherBy = new Map(others.map((o) => [o.id, o]));
    const relations = await this.friends.relations(user, others);

    const items = visible.map((r) => {
      const otherId = r.kind === 'direct' ? otherOf(r.pairKey) : null;
      const other = otherId ? otherBy.get(otherId) : undefined;
      const lm = lastBy.get(r.id);
      return {
        id: r.id,
        kind: r.kind,
        name: r.kind === 'group' ? r.name : other?.name ?? null,
        avatarUrl: other?.avatarUrl ?? null,
        otherUserId: otherId,
        relation: (otherId && relations.get(otherId)?.relation) || 'none',
        canRequest: !!otherId && !!relations.get(otherId)?.canRequest,
        isOwner: r.role === 'owner',
        memberCount: memberCount.get(r.id) ?? 0,
        unread: unread.get(r.id) ?? 0,
        lastMessageAt: r.lastMessageAt ?? r.createdAt,
        lastMessage: lm
          ? {
              senderId: lm.senderId,
              senderName: lm.senderName,
              kind: lm.kind,
              body: lm.body.slice(0, 120),
            }
          : null,
      };
    });
    items.sort(
      (a, b) =>
        new Date(b.lastMessageAt as any).getTime() - new Date(a.lastMessageAt as any).getTime(),
    );
    return { items };
  }

  /** Einzelchat öffnen (wird bei Bedarf angelegt). */
  async openDirect(user: User, otherId: string) {
    this.friends.assertCanUse(user);
    const key = pairKey(user.id, otherId);
    let conv = await this.db
      .selectFrom('lt4ChatConversations')
      .select(['id'])
      .where('workspaceId', '=', user.workspaceId)
      .where('pairKey', '=', key)
      .executeTakeFirst();
    // Neuer Chat: Freund, Recht chat_all oder Einstellung der anderen Person.
    // Bestehender Chat: auch antworten, wenn die andere Person mich anschreiben darf.
    const allowed = await this.friends.contactable(user, [otherId], conv ? 'reply' : 'start');
    if (!allowed.has(otherId)) {
      throw new ForbiddenException('You cannot chat with this person');
    }
    if (!conv) {
      await this.db
        .insertInto('lt4ChatConversations')
        .values({ workspaceId: user.workspaceId, kind: 'direct', pairKey: key, createdBy: user.id })
        .onConflict((oc) => oc.doNothing())
        .execute();
      conv = await this.db
        .selectFrom('lt4ChatConversations')
        .select(['id'])
        .where('workspaceId', '=', user.workspaceId)
        .where('pairKey', '=', key)
        .executeTakeFirstOrThrow();
    }
    const now = new Date();
    await this.db
      .insertInto('lt4ChatMembers')
      .values([
        { conversationId: conv.id, userId: user.id, lastReadAt: now },
        { conversationId: conv.id, userId: otherId, lastReadAt: now },
      ])
      .onConflict((oc) => oc.columns(['conversationId', 'userId']).doNothing())
      .execute();
    return { conversationId: conv.id };
  }

  async members(user: User, conversationId: string) {
    await this.access(user, conversationId);
    return { items: await this.memberRows(conversationId) };
  }

  private async memberRows(conversationId: string): Promise<MemberRow[]> {
    return (await this.db
      .selectFrom('lt4ChatMembers as mem')
      .innerJoin('users as u', 'u.id', 'mem.userId')
      .select(['mem.userId', 'mem.role', 'mem.lastReadAt', 'mem.joinedAt', 'u.name', 'u.avatarUrl'])
      .where('mem.conversationId', '=', conversationId)
      .orderBy('mem.role', 'desc')
      .orderBy('u.name')
      .execute()) as MemberRow[];
  }

  // ---------------------------------------------------------------- Gruppen

  private async assertGroupsEnabled(user: User) {
    const s = await this.friends.chatSettings(user.workspaceId);
    if (!s.groupsEnabled) throw new ForbiddenException('Group chats are turned off');
  }

  private async assertFriendsOf(user: User, ids: string[]) {
    const allowed = await this.friends.contactable(user, ids, 'start');
    for (const id of ids) {
      if (!allowed.has(id)) {
        throw new BadRequestException('You can only add people you are allowed to message');
      }
    }
  }

  private async names(ids: string[]): Promise<Map<string, string | null>> {
    if (!ids.length) return new Map();
    const rows = await this.db.selectFrom('users').select(['id', 'name']).where('id', 'in', ids).execute();
    return new Map(rows.map((r) => [r.id, r.name]));
  }

  async createGroup(user: User, rawName: string, memberIds: string[]) {
    this.friends.assertCanUse(user);
    await this.assertGroupsEnabled(user);
    const name = cleanLine(rawName, MAX_GROUP_NAME);
    if (!name) throw new BadRequestException('Group needs a name');
    const ids = [...new Set(memberIds.filter((id) => id !== user.id))];
    if (!ids.length) throw new BadRequestException('Add at least one friend');
    if (ids.length + 1 > MAX_GROUP_MEMBERS) throw new BadRequestException('Too many members');
    await this.assertFriendsOf(user, ids);
    const now = new Date();
    const conv = await this.db
      .insertInto('lt4ChatConversations')
      .values({ workspaceId: user.workspaceId, kind: 'group', name, createdBy: user.id, lastMessageAt: now })
      .returning(['id'])
      .executeTakeFirstOrThrow();
    await this.db
      .insertInto('lt4ChatMembers')
      .values([
        { conversationId: conv.id, userId: user.id, role: 'owner', lastReadAt: now },
        ...ids.map((id) => ({ conversationId: conv.id, userId: id, role: 'member' })),
      ])
      .execute();
    await this.insertMessage(user, conv.id, user.workspaceId, 'system', '', {
      event: 'created',
      actorName: user.name,
      name,
    });
    return { conversationId: conv.id };
  }

  async accessGroup(user: User, conversationId: string) {
    const conv = await this.access(user, conversationId);
    if (conv.kind !== 'group') throw new BadRequestException('Not a group');
    return conv;
  }

  async assertOwner(user: User, conversationId: string) {
    const conv = await this.accessGroup(user, conversationId);
    if (conv.role !== 'owner') throw new ForbiddenException('Only the group owner can do this');
    return conv;
  }

  async renameGroup(user: User, conversationId: string, rawName: string) {
    await this.assertOwner(user, conversationId);
    const name = cleanLine(rawName, MAX_GROUP_NAME);
    if (!name) throw new BadRequestException('Group needs a name');
    await this.db.updateTable('lt4ChatConversations').set({ name }).where('id', '=', conversationId).execute();
    await this.insertMessage(user, conversationId, user.workspaceId, 'system', '', {
      event: 'renamed',
      actorName: user.name,
      name,
    });
    await this.emit(conversationId, { type: 'conversation' });
    return { ok: true };
  }

  async addMembers(user: User, conversationId: string, memberIds: string[]) {
    await this.assertOwner(user, conversationId);
    const existing = new Set(await this.memberIds(conversationId));
    const ids = [...new Set(memberIds)].filter((id) => !existing.has(id));
    if (!ids.length) return { ok: true };
    if (existing.size + ids.length > MAX_GROUP_MEMBERS) throw new BadRequestException('Too many members');
    await this.assertFriendsOf(user, ids);
    await this.db
      .insertInto('lt4ChatMembers')
      .values(ids.map((id) => ({ conversationId, userId: id, role: 'member' })))
      .onConflict((oc) => oc.columns(['conversationId', 'userId']).doNothing())
      .execute();
    const names = await this.names(ids);
    await this.insertMessage(user, conversationId, user.workspaceId, 'system', '', {
      event: 'added',
      actorName: user.name,
      names: ids.map((id) => names.get(id) ?? '?'),
    });
    await this.emit(conversationId, { type: 'conversation' });
    return { ok: true };
  }

  async removeMember(user: User, conversationId: string, memberId: string) {
    if (memberId === user.id) return this.leave(user, conversationId);
    await this.assertOwner(user, conversationId);
    const res = await this.db
      .deleteFrom('lt4ChatMembers')
      .where('conversationId', '=', conversationId)
      .where('userId', '=', memberId)
      .executeTakeFirst();
    if (!Number(res.numDeletedRows)) throw new NotFoundException();
    this.friends.accessChanged(user.workspaceId);
    await this.notifications.dropConversation(conversationId, [memberId]);
    const names = await this.names([memberId]);
    await this.insertMessage(
      user,
      conversationId,
      user.workspaceId,
      'system',
      '',
      { event: 'removed', actorName: user.name, names: [names.get(memberId) ?? '?'] },
      [memberId],
    );
    await this.emit(conversationId, { type: 'conversation' }, [memberId]);
    return { ok: true };
  }

  async leave(user: User, conversationId: string) {
    const conv = await this.access(user, conversationId);
    if (conv.kind !== 'group') throw new BadRequestException('Not a group');
    await this.db
      .deleteFrom('lt4ChatMembers')
      .where('conversationId', '=', conversationId)
      .where('userId', '=', user.id)
      .execute();
    this.friends.accessChanged(user.workspaceId);
    await this.notifications.dropConversation(conversationId, [user.id]);
    const rest = await this.db
      .selectFrom('lt4ChatMembers')
      .select(['userId', 'role'])
      .where('conversationId', '=', conversationId)
      .orderBy('joinedAt')
      .execute();
    if (!rest.length) {
      await this.deleteConversationFiles(conversationId);
      await this.db.deleteFrom('lt4ChatConversations').where('id', '=', conversationId).execute();
      this.ws.server
        ?.to(`user-${user.id}`)
        .emit(CHAT_WS_EVENT, { conversationId, type: 'conversation' });
      return { ok: true };
    }
    if (conv.role === 'owner' && !rest.some((r) => r.role === 'owner')) {
      // Ältestes Mitglied übernimmt die Gruppe
      await this.db
        .updateTable('lt4ChatMembers')
        .set({ role: 'owner' })
        .where('conversationId', '=', conversationId)
        .where('userId', '=', rest[0].userId)
        .execute();
    }
    await this.insertMessage(
      null,
      conversationId,
      user.workspaceId,
      'system',
      '',
      { event: 'left', actorName: user.name },
      [user.id],
    );
    await this.emit(conversationId, { type: 'conversation' }, [user.id]);
    return { ok: true };
  }

  private async deleteConversationFiles(conversationId: string) {
    const files = await this.db
      .selectFrom('lt4ChatFiles')
      .select(['storagePath'])
      .where('conversationId', '=', conversationId)
      .execute();
    for (const f of files) await this.storage.delete(f.storagePath).catch(() => undefined);
  }

  // ------------------------------------------------------------ Nachrichten

  async history(user: User, conversationId: string, before?: string) {
    const conv = await this.access(user, conversationId);
    const settings = await this.friends.chatSettings(user.workspaceId);
    let q = this.db
      .selectFrom('lt4ChatMessages')
      .select(['id', 'conversationId', 'senderId', 'kind', 'body', 'data', 'createdAt'])
      .where('conversationId', '=', conversationId)
      .where('createdAt', '>=', sql<Date>`now() - make_interval(days => ${settings.retentionDays})`);
    if (before) {
      const ref = await this.db
        .selectFrom('lt4ChatMessages')
        .select(['createdAt'])
        .where('id', '=', before)
        .where('conversationId', '=', conversationId)
        .executeTakeFirst();
      if (ref) q = q.where('createdAt', '<', ref.createdAt as any);
    }
    const rows = await q.orderBy('createdAt', 'desc').limit(PAGE_SIZE + 1).execute();
    const hasMore = rows.length > PAGE_SIZE;
    const items = rows
      .slice(0, PAGE_SIZE)
      .reverse()
      .map((r) => this.toDto(r));
    const polls = await this.pollResults(items.filter((m) => m.kind === 'poll').map((m) => m.id));
    const games = await gameSummaries(this.db, items.filter((m) => m.kind === 'game').map((m) => m.id));
    return {
      items: items.map((m) =>
        m.kind === 'poll'
          ? { ...m, poll: polls.get(m.id) ?? { votes: {} } }
          : m.kind === 'game'
            ? { ...m, game: games.get(m.id) ?? null }
            : m,
      ),
      hasMore,
      members: before ? undefined : await this.memberRows(conversationId),
      conversation: before
        ? undefined
        : { id: conv.id, kind: conv.kind, name: conv.name, isOwner: conv.role === 'owner' },
    };
  }

  async send(
    user: User,
    conversationId: string,
    input: { body?: string; kind?: 'text' | 'gif' | 'sticker' | 'poll'; stickerId?: string; gif?: any; poll?: any },
  ) {
    await this.access(user, conversationId);
    const settings = await this.friends.chatSettings(user.workspaceId);
    const kind = input.kind ?? 'text';
    let body = cleanBody(input.body ?? '');
    if (body.length > MAX_MESSAGE_LENGTH) throw new BadRequestException('Message is too long');
    let data: unknown = null;
    if (kind === 'text') {
      if (!body) throw new BadRequestException('Message is empty');
    } else if (kind === 'gif') {
      if (settings.gifProvider === 'none' || !settings.gifApiKey) {
        throw new ForbiddenException('GIFs are turned off');
      }
      const g = input.gif ?? {};
      const url = String(g.url ?? '');
      if (!isAllowedGifUrl(url)) throw new BadRequestException('Invalid GIF');
      const dim = (v: unknown) => Math.max(1, Math.min(4000, Math.round(Number(v) || 200)));
      data = {
        url,
        width: dim(g.width),
        height: dim(g.height),
        title: cleanLine(g.title, 140),
        provider: settings.gifProvider,
      };
      body = cleanLine(g.title, 140) || 'GIF';
    } else if (kind === 'sticker') {
      if (!settings.stickersEnabled) throw new ForbiddenException('Stickers are turned off');
      if (!input.stickerId) throw new BadRequestException('Sticker not found');
      const sticker = await this.stickers.forMessage(user.workspaceId, input.stickerId);
      data = sticker;
      body = sticker.name;
    } else if (kind === 'poll') {
      if (!settings.pollsEnabled) throw new ForbiddenException('Polls are turned off');
      const poll = validatePoll(input.poll);
      data = poll;
      body = poll.question;
    } else {
      throw new BadRequestException('Unknown message type');
    }
    this.checkRate(user.id);
    return this.insertMessage(user, conversationId, user.workspaceId, kind, body, data);
  }

  /** Nachricht mit Datei oder Sprachnachricht (Datei liegt schon im Storage). */
  async sendFileMessage(
    user: User,
    conversationId: string,
    kind: 'file' | 'voice',
    file: { id: string; name: string; size: number; mime: string },
    caption: string,
    durationMs: number,
  ) {
    const message = await this.insertMessage(
      user,
      conversationId,
      user.workspaceId,
      kind,
      cleanBody(caption).slice(0, MAX_MESSAGE_LENGTH) || (kind === 'voice' ? '🎤' : file.name),
      {
        fileId: file.id,
        name: file.name,
        size: file.size,
        mime: file.mime,
        ...(kind === 'voice' ? { durationMs } : {}),
      },
    );
    await this.db
      .updateTable('lt4ChatFiles')
      .set({ messageId: message.id })
      .where('id', '=', file.id)
      .execute();
    return message;
  }

  rateCheck(userId: string) {
    this.checkRate(userId);
  }

  async markRead(user: User, conversationId: string) {
    await this.access(user, conversationId);
    const now = new Date();
    await this.db
      .updateTable('lt4ChatMembers')
      .set({ lastReadAt: now })
      .where('conversationId', '=', conversationId)
      .where('userId', '=', user.id)
      .execute();
    await this.notifications.markRead(user.id, conversationId);
    await this.emit(conversationId, { type: 'read', userId: user.id, at: now.toISOString() });
    return { ok: true };
  }

  async deleteMessage(user: User, id: string) {
    this.friends.assertCanUse(user);
    const msg = await this.db
      .selectFrom('lt4ChatMessages')
      .select(['id', 'senderId', 'conversationId', 'kind'])
      .where('id', '=', id)
      .where('workspaceId', '=', user.workspaceId)
      .executeTakeFirst();
    if (!msg) throw new NotFoundException();
    if (msg.senderId !== user.id || msg.kind === 'system') {
      throw new ForbiddenException('You can only delete your own messages');
    }
    if (msg.kind === 'game') {
      const game = (await gameSummaries(this.db, [id])).get(id);
      if (game?.status === 'running' && game.seats.some((s) => s.userId && s.userId !== user.id && !s.left)) {
        throw new BadRequestException('Give up the game before deleting it');
      }
    }
    const files = await this.db
      .selectFrom('lt4ChatFiles')
      .select(['id', 'storagePath'])
      .where('messageId', '=', id)
      .execute();
    for (const f of files) await this.storage.delete(f.storagePath).catch(() => undefined);
    if (files.length) {
      await this.db.deleteFrom('lt4ChatFiles').where('messageId', '=', id).execute();
    }
    await this.db.deleteFrom('lt4ChatMessages').where('id', '=', id).execute();
    await this.notifications.recount(msg.conversationId);
    await this.emit(msg.conversationId, { type: 'deleted', id });
    return { ok: true };
  }

  // ---------------------------------------------------------------- Umfragen

  async pollResults(messageIds: string[]) {
    const map = new Map<string, { votes: Record<string, string[]> }>();
    if (!messageIds.length) return map;
    const rows = await this.db
      .selectFrom('lt4ChatPollVotes')
      .select(['messageId', 'userId', 'optionIds'])
      .where('messageId', 'in', messageIds)
      .orderBy('createdAt')
      .execute();
    for (const id of messageIds) map.set(id, { votes: {} });
    for (const r of rows) {
      const entry = map.get(r.messageId)!;
      for (const opt of ((r.optionIds as unknown as string[]) ?? [])) {
        (entry.votes[opt] ??= []).push(r.userId);
      }
    }
    return map;
  }

  private async loadPoll(user: User, messageId: string) {
    const msg = await this.db
      .selectFrom('lt4ChatMessages')
      .select(['id', 'conversationId', 'senderId', 'kind', 'data'])
      .where('id', '=', messageId)
      .where('workspaceId', '=', user.workspaceId)
      .executeTakeFirst();
    if (!msg || msg.kind !== 'poll') throw new NotFoundException('Poll not found');
    await this.access(user, msg.conversationId);
    return { ...msg, poll: msg.data as unknown as PollData };
  }

  async vote(user: User, messageId: string, optionIds: string[]) {
    const msg = await this.loadPoll(user, messageId);
    if (msg.poll.closed) throw new BadRequestException('This poll is closed');
    const valid = new Set(msg.poll.options.map((o) => o.id));
    const chosen = [...new Set(optionIds)].filter((id) => valid.has(id));
    if (!msg.poll.multiple && chosen.length > 1) {
      throw new BadRequestException('Only one answer allowed');
    }
    if (!chosen.length) {
      await this.db
        .deleteFrom('lt4ChatPollVotes')
        .where('messageId', '=', messageId)
        .where('userId', '=', user.id)
        .execute();
    } else {
      const value = sql`${JSON.stringify(chosen)}::text::jsonb` as any;
      await this.db
        .insertInto('lt4ChatPollVotes')
        .values({ messageId, userId: user.id, optionIds: value })
        .onConflict((oc) => oc.columns(['messageId', 'userId']).doUpdateSet({ optionIds: value }))
        .execute();
    }
    const poll = (await this.pollResults([messageId])).get(messageId);
    await this.emit(msg.conversationId, { type: 'poll', id: messageId, poll, data: msg.poll });
    return { poll };
  }

  async closePoll(user: User, messageId: string) {
    const msg = await this.loadPoll(user, messageId);
    if (msg.senderId !== user.id) {
      throw new ForbiddenException('Only the creator can close the poll');
    }
    const data = { ...msg.poll, closed: true };
    await this.db
      .updateTable('lt4ChatMessages')
      .set({ data: sql`${JSON.stringify(data)}::text::jsonb` as any })
      .where('id', '=', messageId)
      .execute();
    const poll = (await this.pollResults([messageId])).get(messageId);
    await this.emit(msg.conversationId, { type: 'poll', id: messageId, poll, data });
    return { ok: true };
  }
}
