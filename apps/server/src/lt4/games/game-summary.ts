// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Kurzfassung eines Spiels für die Chat-Nachricht und die Liste "Meine Spiele".
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { engineOf } from './registry';
import { GameOptions, GameResult } from './types';

export interface Seat {
  u: string | null;
  /** von Anfang an ein Computer */
  bot?: boolean;
  /** aufgegeben, der Computer spielt weiter */
  left?: boolean;
  /** abwesend, der Computer vertritt bis zur Rückkehr */
  away?: boolean;
  /** gewähltes Design der eigenen Figuren */
  look?: string;
}
export type GameStatus = 'open' | 'running' | 'finished' | 'cancelled';

export interface GameRow {
  id: string;
  workspaceId: string;
  conversationId: string;
  messageId: string | null;
  game: string;
  options: GameOptions;
  status: GameStatus;
  seats: Seat[];
  state: any;
  seq: number;
  turnMinutes: number;
  result: GameResult | null;
  createdBy: string | null;
  turnAt: Date | string;
}

export interface GameSummary {
  id: string;
  conversationId: string;
  messageId: string | null;
  game: string;
  options: GameOptions;
  status: GameStatus;
  min: number;
  max: number;
  seats: { userId: string | null; name: string | null; avatarUrl: string | null; bot: boolean; left: boolean; away: boolean; look: string | null }[];
  /** Plätze, die am Zug sind */
  active: number[];
  seq: number;
  turnAt: string;
  turnMinutes: number;
  result: GameResult | null;
  createdBy: string | null;
}

export async function summarize(db: KyselyDB, rows: GameRow[]): Promise<GameSummary[]> {
  const ids = [...new Set(rows.flatMap((r) => r.seats.map((s) => s.u)).filter(Boolean))] as string[];
  const users = ids.length
    ? await db.selectFrom('users').select(['id', 'name', 'avatarUrl']).where('id', 'in', ids).execute()
    : [];
  const byId = new Map(users.map((u) => [u.id, u]));
  return rows.map((r) => {
    const e = engineOf(r.game);
    return {
      id: r.id, conversationId: r.conversationId, messageId: r.messageId, game: r.game, options: r.options,
      status: r.status, min: e.min, max: e.max,
      seats: r.seats.map((s) => ({
        userId: s.u,
        name: (s.u && byId.get(s.u)?.name) ?? null,
        avatarUrl: (s.u && byId.get(s.u)?.avatarUrl) ?? null,
        bot: !!s.bot, left: !!s.left, away: !!s.away, look: s.look ?? null,
      })),
      active: r.status === 'running' ? e.active(r.state) : [],
      seq: r.seq, turnAt: new Date(r.turnAt).toISOString(), turnMinutes: r.turnMinutes, result: r.result, createdBy: r.createdBy,
    };
  });
}

/** Spiele zu Chat-Nachrichten (Nachrichten-ID -> Kurzfassung). */
export async function gameSummaries(db: KyselyDB, messageIds: string[]): Promise<Map<string, GameSummary>> {
  if (!messageIds.length) return new Map();
  const rows = await db.selectFrom('lt4ChatGames').selectAll().where('messageId', 'in', messageIds).execute();
  return new Map((await summarize(db, rows as unknown as GameRow[])).map((g) => [g.messageId!, g]));
}

/** Laufende und offene Spiele, in denen die Person einen Platz hat. */
export async function gamesOf(db: KyselyDB, userId: string, workspaceId: string): Promise<GameRow[]> {
  return (await db
    .selectFrom('lt4ChatGames')
    .selectAll()
    .where('workspaceId', '=', workspaceId)
    .where('status', 'in', ['open', 'running'])
    .where(sql<boolean>`seats @> ${JSON.stringify([{ u: userId }])}::text::jsonb`)
    .orderBy('turnAt', 'desc')
    .limit(50)
    .execute()) as unknown as GameRow[];
}
