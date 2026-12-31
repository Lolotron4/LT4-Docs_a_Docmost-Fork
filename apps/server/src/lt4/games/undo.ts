// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Züge zurücknehmen, wenn nur eine angemeldete Person spielt: allein, gegen Computer oder mit Gästen am selben Gerät.
//
// Die früheren Stände liegen unter undoLog im Spielstand. view() der Spiele gibt nur einzelne Felder
// heraus, deshalb erfährt der Browser davon nichts. Schlüssel im Spielstand dürfen keinen Unterstrich
// enthalten, weil das CamelCasePlugin von Kysely sie beim Lesen umbenennt.
// Der Zufall hängt hier vom Startwert und der Nummer des Zugs ab: Wer einen Wurf zurücknimmt, würfelt
// wieder dasselbe und kann sich kein Glück erklicken.
import { GameEngine, Rng } from './types';
import { isShared, SharedSeat } from './shared-seats';
import { newSeed, seeded } from './undo-random';

interface UndoLog {
  seed: string;
  /** Nummer des nächsten Zugs, auch der Computer-Züge */
  n: number;
  back: { n: number; state: any }[];
}
export const UNDO_STEPS = 50;
/** Obergrenze für alle gemerkten Stände zusammen (Zeichen als JSON) */
const UNDO_SIZE = 200_000;

export const canUndo = (e: GameEngine, seats: SharedSeat[]) => {
  // Am gemeinsamen Gerät geht es bei offenen Spielen; sonst sähe man dabei die Karten der vorigen Person
  if (isShared(seats) && (e.local === 'hidden' || seats.some((s) => s.left))) return false;
  const people = seats.filter((s) => s.u);
  return e.undo !== false && people.length === 1 && !people[0].left;
};

function logOf(state: any): UndoLog {
  state.undoLog ??= { seed: newSeed(), n: 0, back: [] };
  return state.undoLog;
}

/** Zufall für den nächsten Zug; nach dem Zurücknehmen kommt wieder derselbe. */
export function undoRng(state: any): Rng {
  const log = logOf(state);
  return seeded(`${log.seed}:${log.n++}`);
}

/** Führt den Zug der Person aus und merkt sich den Stand davor. */
export function moveWithUndo(e: GameEngine, state: any, seat: number, m: any, now: number) {
  const log = logOf(state);
  const { undoLog, ...before } = state;
  const old = JSON.stringify(before);
  const n = log.n;
  e.move(state, seat, m, undoRng(state), now);
  // "Weiter" nach einer Runde ist keine Entscheidung; ein Klick ohne Wirkung zählt auch nicht
  const { undoLog: _, ...after } = state;
  if (m?.t === 'next' || JSON.stringify(after) === old) return;
  log.back.push({ n, state: JSON.parse(old) });
  let size = JSON.stringify(log.back).length;
  while (log.back.length > UNDO_STEPS || (size > UNDO_SIZE && log.back.length > 1)) size -= JSON.stringify(log.back.shift()).length;
}

/** Stand vor dem letzten eigenen Zug oder null. */
export function undoMove(state: any): any | null {
  const log: UndoLog | undefined = state?.undoLog;
  const last = log?.back.pop();
  return last ? { ...last.state, undoLog: { ...log, n: last.n } } : null;
}
export const undoCount = (state: any): number => state?.undoLog?.back.length ?? 0;
export const forgetUndo = (state: any) => {
  if (state?.undoLog) state.undoLog.back = [];
};
