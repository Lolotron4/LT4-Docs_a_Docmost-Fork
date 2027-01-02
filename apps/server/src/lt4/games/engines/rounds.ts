// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Gerüst für Echtzeitspiele mit mehreren Runden (Grenzgänger, Planetenschwarm): Der Server hält den Stand
// von vor einer Sekunde und die Eingaben seitdem, damit verspätete Eingaben noch gelten.
import { fail, GameEngine, GameOptions, log, LogEntry, Pause, pauseEnds, pauseReady, range, Rng, roundPause, roundsOver, waiting } from '../types';

export const LATE_MS = 1000;
const COUNTDOWN_MS = 3500;
const FIRST_WAIT_MS = 90_000;
const AHEAD = 50;

export interface RoundInput {
  k: number;
  s: number;
}
export interface RoundsState<W, I> {
  rounds: number;
  round: number;
  computers: number;
  options: GameOptions;
  gone: boolean[];
  /** Hat in dieser Runde schon jemand gespielt? */
  busy?: boolean;
  pause: Pause | null;
  start: number;
  base: W | null;
  turns: I[];
  score: number[];
  prev: number[] | null;
  over: boolean;
  log: LogEntry[];
}
export interface RoundsGame<W, I> {
  id: string;
  /** höchstens so viele Mitspielende samt Computern */
  max: number;
  options: GameEngine['options'];
  /** rng nur für den Startwert */
  world(seed: number, players: number, computers: number, o: GameOptions): W;
  copy(w: W): W;
  run(w: W, inputs: I[], tick: number): void;
  over(w: W): boolean;
  ticks(w: W | null, ms: number, o: GameOptions): number;
  time(w: W, tick: number): number;
  leave(w: W, seat: number): void;
  can(w: W, seat: number): boolean;
  /** prüft eine Eingabe, ohne k und s */
  input(m: any, w: W): Omit<I, 'k' | 's'>;
  /** true = ersetzt eine frühere Eingabe desselben Schritts */
  single: boolean;
  /** Punkte der Runde je Platz (nur Menschen) */
  points(w: W, players: number): number[];
}

export function roundsEngine<W extends { tick: number }, I extends RoundInput>(g: RoundsGame<W, I>): GameEngine<RoundsState<W, I>> {
  type S = RoundsState<W, I>;
  function begin(s: S, rng: Rng, now: number) {
    s.pause = null;
    s.busy = false;
    s.start = now + COUNTDOWN_MS;
    s.turns = [];
    s.base = g.world(rng.int(1_000_000_000), s.score.length, s.computers, s.options);
    s.gone.forEach((x, i) => x && g.leave(s.base!, i));
  }
  function advance(s: S, now: number) {
    const w = s.base!;
    g.run(w, s.turns, g.ticks(w, now - s.start - LATE_MS, s.options));
    s.turns = s.turns.filter((t) => t.k >= w.tick);
    if (!g.over(w)) return;
    s.prev = g.points(w, s.score.length);
    s.prev.forEach((p, i) => (s.score[i] = Math.round((s.score[i] + p) * 10) / 10));
    s.round++;
    log(s, null, 'Round {{n}} is over', { n: s.round });
    if (roundsOver(s)) s.over = true;
    else s.pause = roundPause(s, now);
  }
  return {
    id: g.id,
    min: 1,
    max: g.max,
    bots: false,
    undo: false,
    options: g.options,
    setup: (n, o, _rng, now) => ({
      rounds: Number(o.rounds), round: 0, computers: Math.min(Number(o.computers), g.max - n), options: o,
      gone: Array(n).fill(false), pause: { ready: Array(n).fill(false), until: now + FIRST_WAIT_MS },
      start: 0, base: null, turns: [], score: Array(n).fill(0), prev: null, over: false, log: [],
    }),
    active(s) {
      if (s.over) return [];
      if (s.pause) return waiting(s.pause);
      return range(s.score.length).filter((i) => !s.gone[i] && g.can(s.base!, i));
    },
    move(s, seat, m, rng, now) {
      if (m?.t === 'giveup') {
        s.gone[seat] = true;
        log(s, seat, 'gives up');
        if (s.pause) {
          s.pause.ready[seat] = true;
          if (s.gone.every(Boolean)) s.over = true;
          else if (s.pause.ready.every(Boolean)) begin(s, rng, now);
        } else {
          advance(s, now);
          if (s.pause || s.over) {
            if (s.pause) s.pause.ready[seat] = true;
            if (s.gone.every(Boolean)) s.over = true;
            return;
          }
          g.leave(s.base!, seat);
          advance(s, now);
        }
        return;
      }
      if (m?.t === 'turn') {
        if (!Number.isInteger(m.k)) fail();
        // Runde ist inzwischen vorbei
        if (s.pause) return;
        const extra = g.input(m, s.base!);
        advance(s, now);
        if (s.pause || s.over) return;
        const k = Math.max(s.base!.tick, Math.min(m.k, g.ticks(s.base, now - s.start, s.options) + 4));
        if (s.turns.filter((t) => t.s === seat).length > 60) fail();
        s.busy = true;
        s.turns = [...(g.single ? s.turns.filter((t) => t.k !== k || t.s !== seat) : s.turns), { ...extra, k, s: seat } as I];
        return;
      }
      if (!s.pause) fail();
      if (pauseReady(s.pause!, seat, m, now)) begin(s, rng, now);
    },
    deadline(s) {
      if (s.over) return null;
      if (s.pause) return s.score.length === 1 && !s.round ? null : pauseEnds(s.pause);
      const w = g.copy(s.base!);
      g.run(w, s.turns, w.tick + AHEAD);
      return s.start + g.time(w, w.tick);
    },
    tick(s, now, rng) {
      if (s.pause) begin(s, rng, now);
      else advance(s, now);
      return true;
    },
    view: (s) => ({
      rounds: s.rounds, round: s.round, computers: s.computers, pause: s.pause, start: s.start, base: s.base, turns: s.turns,
      score: s.score, prev: s.prev, gone: s.gone, log: s.log,
    }),
    result(s) {
      if (!s.over) return null;
      const top = Math.max(...s.score);
      const solo = s.score.length === 1;
      return { winners: solo || !top ? [] : range(s.score.length).filter((i) => s.score[i] === top), scores: s.score, reason: solo ? 'Game finished' : 'Most points win' };
    },
    auto: () => ({ t: 'giveup' }),
  };
}
