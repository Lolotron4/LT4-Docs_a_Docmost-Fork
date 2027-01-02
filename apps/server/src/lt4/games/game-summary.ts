// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Kurzfassung eines Spiels für die Chat-Nachricht und die Liste "Meine Spiele".
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { engineOf, GAME_IDS, hasEngine } from './registry';
import { PageKey, parsePageKey } from './page-games';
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
  /** Gast einer geteilten Seite: angegebener Name. u ist dann die Kennung aus dem Cookie, kein Konto. */
  guest?: string;
  /** nur auf Seiten: letzte eigene Handlung (ms) */
  at?: number;
  /** Platz am gemeinsamen Gerät (shared-seats.ts): eingegebener Name. Gäste haben kein Konto, u ist dort null. */
  local?: string;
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
  seats: { userId: string | null; name: string | null; avatarUrl: string | null; bot: boolean; left: boolean; away: boolean; look: string | null; local: string | null; guest: boolean }[];
  /** Plätze, die am Zug sind */
  active: number[];
  seq: number;
  turnAt: string;
  turnMinutes: number;
  result: GameResult | null;
  createdBy: string | null;
  /** aus dem Freunde-Menü gestartet, ohne Chat */
  round: boolean;
  /** nur ohne Chat: Eingeladene, die (noch) keinen Platz haben */
  invited: { userId: string; name: string | null }[];
  /** gemeinsames Spiel eines Blocks auf dieser Seite */
  page: PageKey | null;
}

/** Spiele im Chat hängen an ihrer Nachricht, Spielrunden aus dem Freunde-Menü haben keine. */
export const isRound = (g: Pick<GameRow, 'messageId'>) => g.messageId === null;

export async function summarize(db: KyselyDB, rows: GameRow[]): Promise<GameSummary[]> {
  const ids = [...new Set(rows.flatMap((r) => r.seats.map((s) => (s.guest === undefined ? s.u : null))).filter(Boolean))] as string[];
  const users = ids.length
    ? await db.selectFrom('users').select(['id', 'name', 'avatarUrl']).where('id', 'in', ids).execute()
    : [];
  const byId = new Map(users.map((u) => [u.id, u]));
  const rounds = [...new Set(rows.filter(isRound).map((r) => r.conversationId))];
  const members = rounds.length
    ? await db
        .selectFrom('lt4ChatMembers as m')
        .innerJoin('users as u', 'u.id', 'm.userId')
        .select(['m.conversationId', 'm.userId', 'u.name'])
        .where('m.conversationId', 'in', rounds)
        .orderBy('u.name')
        .execute()
    : [];
  const keys = rounds.length
    ? await db.selectFrom('lt4ChatConversations').select(['id', 'pairKey']).where('id', 'in', rounds).where('pairKey', 'is not', null).execute()
    : [];
  const pages = new Map(keys.map((c) => [c.id, parsePageKey(c.pairKey)]));
  return rows.filter((r) => hasEngine(r.game)).map((r) => {
    const e = engineOf(r.game);
    return {
      id: r.id, conversationId: r.conversationId, messageId: r.messageId, game: r.game, options: r.options,
      status: r.status, min: e.min, max: e.max,
      seats: r.seats.map((s) => ({
        userId: s.u,
        name: s.guest ?? (s.u && byId.get(s.u)?.name) ?? null,
        avatarUrl: (s.u && byId.get(s.u)?.avatarUrl) ?? null,
        bot: !!s.bot, left: !!s.left, away: !!s.away, look: s.look ?? null, local: s.local ?? null, guest: s.guest !== undefined,
      })),
      active: r.status === 'running' ? e.active(r.state) : [],
      seq: r.seq, turnAt: new Date(r.turnAt).toISOString(), turnMinutes: r.turnMinutes, result: r.result, createdBy: r.createdBy,
      round: isRound(r),
      page: pages.get(r.conversationId) ?? null,
      invited: members
        .filter((m) => !pages.get(r.conversationId) && m.conversationId === r.conversationId && !r.seats.some((s) => s.u === m.userId))
        .map(({ userId, name }) => ({ userId, name })),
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
    .where('game', 'in', GAME_IDS)
    .limit(50)
    .execute()) as unknown as GameRow[];
}

/** Offene Einladungen aus dem Freunde-Menü: Runden, in denen die Person Mitglied ist, aber noch keinen Platz hat. */
export async function gameInvitesOf(db: KyselyDB, userId: string, workspaceId: string, disabledGames: string[]): Promise<GameRow[]> {
  const rows = (await db
    .selectFrom('lt4ChatGames as g')
    .innerJoin('lt4ChatMembers as m', 'm.conversationId', 'g.conversationId')
    .innerJoin('lt4ChatConversations as c', 'c.id', 'g.conversationId')
    .selectAll('g')
    .where('g.workspaceId', '=', workspaceId)
    .where('g.status', '=', 'open')
    .where('g.messageId', 'is', null)
    .where('c.pairKey', 'is', null)
    .where('m.userId', '=', userId)
    .where('g.game', 'in', GAME_IDS)
    .orderBy('g.createdAt', 'desc')
    .limit(50)
    .execute()) as unknown as GameRow[];
  return rows.filter((g) => !disabledGames.includes(g.game) && !g.seats.some((s) => s.u === userId) && g.seats.length < engineOf(g.game).max);
}
