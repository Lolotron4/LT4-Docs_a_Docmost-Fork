// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Benachrichtigungen aus "Freunde und Chat" für den Reiter "Chat" in der Glocke
// (und damit auch für Push).
//
// - Pro Person und Unterhaltung höchstens eine ungelesene Benachrichtigung;
//   weitere Nachrichten erhöhen nur den Zähler (eindeutiger Teilindex
//   idx_lt4_chat_notification_unread). Push gibt es dadurch nur einmal, bis der
//   Chat gelesen wurde.
// - Der Text der Nachricht wird bewusst NICHT gespeichert: Chat-Nachrichten
//   laufen ab bzw. lassen sich löschen.
// - Kurze Verzögerung: Wer den Chat gerade offen hat, liest die Nachricht sofort
//   und bekommt dann gar keine Benachrichtigung.
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User } from '@docmost/db/types/entity.types';
import { EventName } from '../../common/events/event.contants';
import { NotificationService } from '../../core/notification/notification.service';
import { WsGateway } from '../../ws/ws.gateway';
import { hasPermission } from '../roles/role-store';
import { isExamChatLocked } from '../exam/exam-gate';

export const CHAT_MESSAGE_TYPE = 'lt4.chat_message';
export const FRIEND_REQUEST_TYPE = 'lt4.friend_request';
export const FRIEND_ACCEPTED_TYPE = 'lt4.friend_accepted';
export const CALL_TYPE = 'lt4.call';
const CONVERSATION_TYPES = [CHAT_MESSAGE_TYPE, CALL_TYPE];

const DELAY_MS = 2500;

type UnreadRow = {
  userId: string;
  role: string | null;
  workspaceId: string;
  n: string;
  lastAt: Date | string;
  senderId: string | null;
  kind: string;
  name: string | null;
};

@Injectable()
export class ChatNotificationService implements OnModuleDestroy {
  private readonly logger = new Logger(ChatNotificationService.name);
  private timers = new Map<string, NodeJS.Timeout>();

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly ws: WsGateway,
    private readonly events: EventEmitter2,
    private readonly notifications: NotificationService,
  ) {}

  onModuleDestroy() {
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
  }

  private refreshBell(userIds: string[], type: string) {
    if (!userIds.length) return;
    this.ws.server?.to(userIds.map((id) => `user-${id}`)).emit('notification', { type });
  }

  // ---------------------------------------------------------- Nachrichten

  /** Neue Nachricht: kurz warten, dann alle benachrichtigen, die sie noch nicht gelesen haben. */
  schedule(conversationId: string) {
    if (this.timers.has(conversationId)) return;
    const timer = setTimeout(() => {
      this.timers.delete(conversationId);
      this.notifyUnread(conversationId).catch((err) =>
        this.logger.warn(`Chat notification failed: ${(err as Error).message}`),
      );
    }, DELAY_MS);
    timer.unref?.();
    this.timers.set(conversationId, timer);
  }

  /** Mitglieder mit ungelesenen Nachrichten: Anzahl, letzte Nachricht, letzter Absender. */
  private async unread(conversationId: string): Promise<UnreadRow[]> {
    const res = await sql<UnreadRow>`
      SELECT mem.user_id AS "userId", u.role, u.workspace_id AS "workspaceId",
        count(*) AS n, max(m.created_at) AS "lastAt",
        (array_agg(m.sender_id ORDER BY m.created_at DESC))[1] AS "senderId",
        c.kind, c.name
      FROM lt4_chat_members mem
      JOIN lt4_chat_conversations c ON c.id = mem.conversation_id
      JOIN users u ON u.id = mem.user_id AND u.deleted_at IS NULL AND u.deactivated_at IS NULL
      JOIN lt4_chat_messages m ON m.conversation_id = mem.conversation_id
      WHERE mem.conversation_id = ${conversationId}
        AND m.sender_id IS DISTINCT FROM mem.user_id
        AND m.kind != 'system'
        AND m.created_at > coalesce(mem.last_read_at, mem.joined_at)
      GROUP BY mem.user_id, u.role, u.workspace_id, c.kind, c.name
    `.execute(this.db);
    return res.rows;
  }

  private dataOf(conversationId: string, r: UnreadRow) {
    return JSON.stringify({
      conversationId,
      conversationKind: r.kind,
      conversationName: r.kind === 'group' ? r.name : null,
      count: Number(r.n),
      lastAt: new Date(r.lastAt).toISOString(),
    });
  }

  private async notifyUnread(conversationId: string) {
    const rows = await this.unread(conversationId);
    const updated: string[] = [];
    for (const r of rows) {
      if (!hasPermission({ id: r.userId, role: r.role, workspaceId: r.workspaceId } as any, 'friends')) {
        continue;
      }
      // In der Prüfung keine Meldung; der Zähler im Freunde-Menü stimmt danach trotzdem
      if (await isExamChatLocked(r.userId)) continue;
      // Neue ID beim Aktualisieren: die Glocke sortiert nach ID (uuid v7 = Zeit),
      // created_at bleibt, damit gekoppelte Apps nicht mehrfach melden.
      const res = await sql<{ id: string; inserted: boolean }>`
        INSERT INTO notifications (user_id, workspace_id, type, actor_id, data)
        VALUES (${r.userId}, ${r.workspaceId}, ${CHAT_MESSAGE_TYPE}, ${r.senderId},
          ${this.dataOf(conversationId, r)}::text::jsonb)
        ON CONFLICT (user_id, (data->>'conversationId'))
          WHERE type = 'lt4.chat_message' AND read_at IS NULL
        DO UPDATE SET id = gen_uuid_v7(), data = excluded.data, actor_id = excluded.actor_id
        RETURNING id, (xmax = 0) AS inserted
      `.execute(this.db);
      const row = res.rows[0];
      if (!row) continue;
      if (row.inserted) {
        this.events.emit(EventName.NOTIFICATION_CREATED, { id: row.id, userId: r.userId });
      }
      updated.push(r.userId);
    }
    this.refreshBell(updated, CHAT_MESSAGE_TYPE);
  }

  /** Nach dem Löschen einer Nachricht: Zähler anpassen oder Benachrichtigung entfernen. */
  async recount(conversationId: string) {
    const rows = new Map((await this.unread(conversationId)).map((r) => [r.userId, r]));
    const existing = await this.db
      .selectFrom('notifications')
      .select(['id', 'userId'])
      .where('type', '=', CHAT_MESSAGE_TYPE)
      .where('readAt', 'is', null)
      .where(sql<string>`data->>'conversationId'`, '=', conversationId)
      .execute();
    for (const n of existing) {
      const r = rows.get(n.userId);
      if (r) {
        await this.db
          .updateTable('notifications')
          .set({
            data: sql`${this.dataOf(conversationId, r)}::text::jsonb` as any,
            actorId: r.senderId,
          })
          .where('id', '=', n.id)
          .execute();
      } else {
        await this.db.deleteFrom('notifications').where('id', '=', n.id).execute();
      }
    }
    this.refreshBell(existing.map((n) => n.userId), CHAT_MESSAGE_TYPE);
  }

  /** Chat gelesen: zugehörige Benachrichtigung ist damit auch gelesen. */
  async markRead(userId: string, conversationId: string) {
    const res = await this.db
      .updateTable('notifications')
      .set({ readAt: new Date() })
      .where('userId', '=', userId)
      .where('type', 'in', CONVERSATION_TYPES)
      .where('readAt', 'is', null)
      .where(sql<string>`data->>'conversationId'`, '=', conversationId)
      .executeTakeFirst();
    if (Number(res.numUpdatedRows)) this.refreshBell([userId], CHAT_MESSAGE_TYPE);
  }

  /** Kein Zugriff mehr (Gruppe verlassen, blockiert …): Benachrichtigungen entfernen. */
  async dropConversation(conversationId: string, userIds: string[]) {
    if (!userIds.length) return;
    const res = await this.db
      .deleteFrom('notifications')
      .where('userId', 'in', userIds)
      .where('type', 'in', CONVERSATION_TYPES)
      .where(sql<string>`data->>'conversationId'`, '=', conversationId)
      .executeTakeFirst();
    if (Number(res.numDeletedRows)) this.refreshBell(userIds, CHAT_MESSAGE_TYPE);
  }

  /** Benachrichtigungen verschwinden spätestens mit den Nachrichten (Speicherdauer). */
  async cleanup(workspaceId: string, retentionDays: number) {
    await this.db
      .deleteFrom('notifications')
      .where('workspaceId', '=', workspaceId)
      .where('type', 'in', CONVERSATION_TYPES)
      .where(
        sql<boolean>`(data->>'lastAt')::timestamptz < now() - make_interval(days => ${retentionDays})`,
      )
      .execute();
  }

  // ------------------------------------------------------------- Anrufe

  /** Einzelanruf: Eintrag in der Glocke und Push. Ein offener älterer Eintrag wird ersetzt. */
  async incomingCall(from: User, toId: string, conversationId: string) {
    try {
      await this.deleteUnreadCalls(conversationId);
      await this.notifications.create({
        userId: toId,
        workspaceId: from.workspaceId,
        type: CALL_TYPE,
        actorId: from.id,
        data: { conversationId, lastAt: new Date().toISOString() },
      });
    } catch (err) {
      this.logger.warn(`Call notification failed: ${(err as Error).message}`);
    }
  }

  private async deleteUnreadCalls(conversationId: string) {
    const rows = await this.db
      .deleteFrom('notifications')
      .where('type', '=', CALL_TYPE)
      .where('readAt', 'is', null)
      .where(sql<string>`data->>'conversationId'`, '=', conversationId)
      .returning('userId')
      .execute();
    return rows.map((r) => r.userId);
  }

  /** Anruf vorbei: verpasst bleibt der Eintrag stehen, sonst (angenommen, abgelehnt) verschwindet er. */
  async settleCall(conversationId: string, missed: boolean) {
    try {
      if (!missed) {
        this.refreshBell(await this.deleteUnreadCalls(conversationId), CALL_TYPE);
        return;
      }
      const rows = await this.db
        .updateTable('notifications')
        .set({ data: sql`data || '{"missed":true}'::jsonb` as any })
        .where('type', '=', CALL_TYPE)
        .where('readAt', 'is', null)
        .where(sql<string>`data->>'conversationId'`, '=', conversationId)
        .returning('userId')
        .execute();
      this.refreshBell(rows.map((r) => r.userId), CALL_TYPE);
    } catch (err) {
      this.logger.warn(`Call notification failed: ${(err as Error).message}`);
    }
  }

  // --------------------------------------------------------- Freundschaft

  async friendRequest(from: User, toId: string) {
    await this.create(FRIEND_REQUEST_TYPE, from, toId);
  }

  async friendAccepted(by: User, toId: string) {
    await this.create(FRIEND_ACCEPTED_TYPE, by, toId);
  }

  private async create(type: string, actor: User, userId: string) {
    try {
      await this.notifications.create({
        userId,
        workspaceId: actor.workspaceId,
        type,
        actorId: actor.id,
      });
    } catch (err) {
      this.logger.warn(`Friend notification failed: ${(err as Error).message}`);
    }
  }

  /** Anfrage angenommen: gelesen. Zurückgezogen, abgelehnt oder blockiert: entfernen. */
  async settleRequest(a: string, b: string, accepted: boolean) {
    const pair = (eb: any) =>
      eb.or([
        eb.and([eb('userId', '=', a), eb('actorId', '=', b)]),
        eb.and([eb('userId', '=', b), eb('actorId', '=', a)]),
      ]);
    if (accepted) {
      await this.db
        .updateTable('notifications')
        .set({ readAt: new Date() })
        .where('type', '=', FRIEND_REQUEST_TYPE)
        .where('readAt', 'is', null)
        .where(pair)
        .execute();
    } else {
      await this.db
        .deleteFrom('notifications')
        .where('type', '=', FRIEND_REQUEST_TYPE)
        .where(pair)
        .execute();
    }
    this.refreshBell([a, b], FRIEND_REQUEST_TYPE);
  }
}
