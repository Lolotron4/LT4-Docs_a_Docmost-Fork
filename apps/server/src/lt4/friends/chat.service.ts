// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Chat zwischen Freunden. Nachrichten sind "temporär": sie werden nach der
// Speicherdauer (LT4_CHAT_RETENTION_DAYS, Standard 30 Tage) automatisch
// gelöscht. Eigene Nachrichten kann man vorher selbst löschen.
//
// Nur reiner Text (wird im Browser nie als HTML ausgegeben). Neue Nachrichten
// gehen per WebSocket an beide Seiten (Ereignis "lt4:chat").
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
import { defaultRetentionDays, FriendsService } from './friends.service';

export const CHAT_WS_EVENT = 'lt4:chat';
export const MAX_MESSAGE_LENGTH = 2000;
const PAGE_SIZE = 50;
/** Höchstens so viele Nachrichten pro Person in RATE_WINDOW_MS. */
const RATE_LIMIT = 15;
const RATE_WINDOW_MS = 10_000;
const CLEANUP_INTERVAL_MS = 60 * 60_000;

export function cleanBody(body: string): string {
  // Steuerzeichen außer Zeilenumbruch/Tab entfernen, Ränder kürzen
  // eslint-disable-next-line no-control-regex
  return String(body ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n?/g, '\n').trim();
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
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.cleanup(), CLEANUP_INTERVAL_MS);
    this.timer.unref?.();
    setTimeout(() => void this.cleanup(), 60_000).unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /**
   * Löscht Nachrichten, die älter als die Speicherdauer ihres Arbeitsbereichs
   * sind (Einstellung lt4Chat.retentionDays, sonst Standard).
   */
  async cleanup(workspaceId?: string): Promise<number> {
    try {
      const fallback = defaultRetentionDays();
      const res = await sql`
        DELETE FROM lt4_chat_messages m
        USING workspaces w
        WHERE m.workspace_id = w.id
          ${workspaceId ? sql`AND w.id = ${workspaceId}` : sql``}
          AND m.created_at < now() - make_interval(days => LEAST(1095, GREATEST(1,
            COALESCE(NULLIF(w.settings->'lt4Chat'->>'retentionDays', '')::int, ${fallback}))))
      `.execute(this.db);
      const n = Number(res.numAffectedRows ?? 0);
      if (n) this.logger.log(`Deleted ${n} expired chat messages`);
      return n;
    } catch (err) {
      this.logger.warn(`Chat cleanup failed: ${(err as Error).message}`);
      return 0;
    }
  }

  private async assertFriend(user: User, otherId: string) {
    this.friends.assertCanUse(user);
    if (!(await this.friends.areFriends(user.id, otherId, user.workspaceId))) {
      throw new ForbiddenException('You can only chat with friends');
    }
  }

  private pairFilter(a: string, b: string) {
    return sql<boolean>`LEAST(sender_id, recipient_id) = LEAST(${a}::uuid, ${b}::uuid)
      AND GREATEST(sender_id, recipient_id) = GREATEST(${a}::uuid, ${b}::uuid)`;
  }

  async history(user: User, otherId: string, before?: string) {
    await this.assertFriend(user, otherId);
    const days = await this.friends.retentionDays(user.workspaceId);
    let q = this.db
      .selectFrom('lt4ChatMessages')
      .select(['id', 'senderId', 'recipientId', 'body', 'createdAt', 'readAt'])
      .where('workspaceId', '=', user.workspaceId)
      .where(this.pairFilter(user.id, otherId))
      .where('createdAt', '>=', sql<Date>`now() - make_interval(days => ${days})`);
    if (before) {
      const ref = await this.db
        .selectFrom('lt4ChatMessages')
        .select(['createdAt'])
        .where('id', '=', before)
        .executeTakeFirst();
      if (ref) q = q.where('createdAt', '<', ref.createdAt as any);
    }
    const rows = await q.orderBy('createdAt', 'desc').limit(PAGE_SIZE + 1).execute();
    const hasMore = rows.length > PAGE_SIZE;
    return { items: rows.slice(0, PAGE_SIZE).reverse(), hasMore };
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

  async send(user: User, otherId: string, rawBody: string) {
    const body = cleanBody(rawBody);
    if (!body) throw new BadRequestException('Message is empty');
    if (body.length > MAX_MESSAGE_LENGTH) throw new BadRequestException('Message is too long');
    await this.assertFriend(user, otherId);
    this.checkRate(user.id);
    const message = await this.db
      .insertInto('lt4ChatMessages')
      .values({
        workspaceId: user.workspaceId,
        senderId: user.id,
        recipientId: otherId,
        body,
      })
      .returning(['id', 'senderId', 'recipientId', 'body', 'createdAt', 'readAt'])
      .executeTakeFirstOrThrow();
    this.ws.server
      ?.to([`user-${otherId}`, `user-${user.id}`])
      .emit(CHAT_WS_EVENT, {
        type: 'message',
        message,
        senderName: user.name,
        senderAvatarUrl: user.avatarUrl,
      });
    return message;
  }

  async markRead(user: User, otherId: string) {
    this.friends.assertCanUse(user);
    const res = await this.db
      .updateTable('lt4ChatMessages')
      .set({ readAt: new Date() })
      .where('recipientId', '=', user.id)
      .where('senderId', '=', otherId)
      .where('readAt', 'is', null)
      .executeTakeFirst();
    if (Number(res.numUpdatedRows)) {
      this.ws.server
        ?.to([`user-${otherId}`, `user-${user.id}`])
        .emit(CHAT_WS_EVENT, { type: 'read', readerId: user.id, otherId });
    }
    return { ok: true };
  }

  async deleteMessage(user: User, id: string) {
    this.friends.assertCanUse(user);
    const msg = await this.db
      .selectFrom('lt4ChatMessages')
      .select(['id', 'senderId', 'recipientId'])
      .where('id', '=', id)
      .where('workspaceId', '=', user.workspaceId)
      .executeTakeFirst();
    if (!msg) throw new NotFoundException();
    if (msg.senderId !== user.id) throw new ForbiddenException('You can only delete your own messages');
    await this.db.deleteFrom('lt4ChatMessages').where('id', '=', id).execute();
    this.ws.server
      ?.to([`user-${msg.recipientId}`, `user-${user.id}`])
      .emit(CHAT_WS_EVENT, {
        type: 'deleted',
        id,
        senderId: msg.senderId,
        recipientId: msg.recipientId,
      });
    return { ok: true };
  }
}
