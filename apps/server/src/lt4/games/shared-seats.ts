// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Mehrere Personen an einem Gerät: Eine Person ist angemeldet, die anderen sitzen als Gäste daneben und reichen das
// Gerät weiter. Gäste haben kein Konto (u = null), alle Züge kommen über die angemeldete Person. Diese Datei sagt,
// für welchen Platz sie gerade handelt. Auch die Client-App nutzt sie, darum keine Server-Module importieren.
import { fail, GameEngine } from './types';

export interface SharedSeat {
  u: string | null;
  bot?: boolean;
  left?: boolean;
  /** Platz am gemeinsamen Gerät: eingegebener Name, leer = Standardname. Fehlt bei allen anderen Spielen. */
  local?: string;
}

const NAME_MAX = 30;
/** Plätze für ein Spiel am gemeinsamen Gerät, der erste gehört der angemeldeten Person. */
export function sharedSeats(e: GameEngine, userId: string, names: unknown): SharedSeat[] {
  if (!e.local || !Array.isArray(names) || names.length < Math.max(2, e.min) || names.length > e.max) fail('This is not possible right now');
  return (names as unknown[]).map((name, i) => ({
    u: i ? null : userId,
    local: (typeof name === 'string' ? name : '').replace(/\p{Cc}/gu, ' ').trim().slice(0, NAME_MAX),
  }));
}

export const isShared = (seats: SharedSeat[]) => seats.some((s) => s.local !== undefined);

/** Plätze, für die diese Person ziehen darf und die noch mitspielen. */
export function ownSeats(seats: SharedSeat[], userId: string): number[] {
  const mine = seats.findIndex((s) => s.u === userId);
  if (mine < 0) return [];
  return seats.flatMap((s, i) => (!s.left && (i === mine || (s.local !== undefined && isShared([seats[mine]]))) ? [i] : []));
}

/**
 * Platz, aus dessen Sicht die Person das Spiel gerade sieht, null = nur zuschauen. Am gemeinsamen Gerät ist es der
 * Platz am Zug. Zieht dort gerade nur ein Computer, sind bei verdeckten Karten alle Hände zu.
 */
export function viewSeat(e: GameEngine, state: any, running: boolean, seats: SharedSeat[], userId: string): number | null {
  const mine = seats.findIndex((s) => s.u === userId);
  if (mine < 0) return null;
  if (!running || !isShared(seats)) return mine;
  const own = ownSeats(seats, userId);
  const turn = e.active(state).find((i) => own.includes(i));
  if (turn !== undefined) return turn;
  return e.local === 'hidden' ? null : (own[0] ?? mine);
}

/** Platz, für den der nächste Zug zählt, oder Fehler. */
export function moveSeat(e: GameEngine, state: any, seats: SharedSeat[], userId: string): number {
  const own = ownSeats(seats, userId);
  if (!own.length) fail('You are not playing in this game');
  const seat = e.active(state).find((i) => own.includes(i));
  if (seat === undefined) fail('It is not your turn');
  return seat!;
}

/** „Weiter“ nach einer Runde gilt am gemeinsamen Gerät für alle: die übrigen Plätze, die noch bestätigen müssten. */
export function alsoReady(e: GameEngine, state: any, seats: SharedSeat[], userId: string, seat: number, m: any): number[] {
  if (m?.t !== 'next' || !isShared(seats)) return [];
  const own = ownSeats(seats, userId);
  return e.active(state).filter((i) => i !== seat && own.includes(i));
}
