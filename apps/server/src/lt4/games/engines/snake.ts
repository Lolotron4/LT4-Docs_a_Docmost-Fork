// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Schlange": alle gleichzeitig auf einem Feld. Schritte rechnet lib/arcade/snake; hier liegen nur der
// gesicherte Stand (eine Sekunde zurück), die Richtungswechsel seitdem und die Runden.
import { copySnakes, newSnakeWorld, runSnakes, SNAKE_LATE_MS, SnakeDir, snakesOver, snakeTicks, snakeTime, SnakeTurn, SnakeWorld } from '@docmost/editor-ext';
import { best, fail, GameEngine, index, log, LogEntry, Pause, pauseEnds, pauseReady, range, Rng, roundPause, roundsOver, waiting } from '../types';

const COUNTDOWN_MS = 3500;
const FIRST_WAIT_MS = 90_000;
/** So viele Schritte schaut der Server voraus, um das Ende einer Runde abzupassen */
const AHEAD = 60;
const SURVIVOR = 30;

export interface SnakeState {
  rounds: number;
  round: number;
  field: string;
  walls: boolean;
  speed: string;
  computers: number;
  /** ausgestiegen */
  gone: boolean[];
  /** Hat in dieser Runde schon jemand gespielt? */
  busy?: boolean;
  pause: Pause | null;
  /** Zeitpunkt des ersten Schritts */
  start: number;
  base: SnakeWorld | null;
  turns: SnakeTurn[];
  score: number[];
  /** Punkte der letzten Runde je Platz */
  prev: number[] | null;
  over: boolean;
  log: LogEntry[];
}

function begin(s: SnakeState, rng: Rng, now: number) {
  s.pause = null;
  s.busy = false;
  s.start = now + COUNTDOWN_MS;
  s.turns = [];
  s.base = newSnakeWorld(rng.int(1_000_000_000), s.score.length, s.computers, s.field, s.walls, s.speed);
  s.gone.forEach((g, i) => g && drop(s, i));
}
function drop(s: SnakeState, seat: number) {
  s.base!.snakes[seat].alive = false;
}
/** Rechnet den gesicherten Stand nach und beendet die Runde, wenn es so weit ist. */
function advance(s: SnakeState, now: number) {
  const w = s.base!;
  runSnakes(w, s.turns, snakeTicks(s.speed, now - s.start - SNAKE_LATE_MS), snakesOver);
  s.turns = s.turns.filter((t) => t.k >= w.tick);
  if (!snakesOver(w)) return;
  const alive = w.snakes.filter((x) => x.alive).length;
  s.prev = s.score.map((_, i) => w.snakes[i].score + (w.snakes.length > 1 && alive === 1 && w.snakes[i].alive ? SURVIVOR : 0));
  s.prev.forEach((p, i) => (s.score[i] += p));
  s.round++;
  log(s, null, 'Round {{n}} is over', { n: s.round });
  if (roundsOver(s)) s.over = true;
  else s.pause = roundPause(s, now);
}

export const snake: GameEngine<SnakeState> = {
  id: 'snake',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: {
    rounds: [3, 1, 5, 0], computers: [0, 1, 2, 3], field: ['empty', 'stones', 'rooms', 'maze'], walls: [true, false], speed: ['normal', 'slow', 'fast'],
  },
  setup: (n, o, _rng, now) => ({
    // Ganz allein gibt es nur eine Runde (so weit wie möglich), außer im Endlos-Modus
    rounds: n === 1 && !o.computers && o.rounds ? 1 : Number(o.rounds), round: 0, field: String(o.field), walls: !!o.walls, speed: String(o.speed),
    computers: Math.min(Number(o.computers), 8 - n), gone: Array(n).fill(false), pause: { ready: Array(n).fill(false), until: now + FIRST_WAIT_MS },
    start: 0, base: null, turns: [], score: Array(n).fill(0), prev: null, over: false, log: [],
  }),
  active(s) {
    if (s.over) return [];
    if (s.pause) return waiting(s.pause);
    return range(s.score.length).filter((i) => !s.gone[i] && s.base!.snakes[i].alive);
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
        drop(s, seat);
        advance(s, now);
      }
      return;
    }
    if (m?.t === 'turn') {
      const d = index(m.d, 4) as SnakeDir;
      if (!Number.isInteger(m.k)) fail();
      // Runde ist inzwischen vorbei
      if (s.pause) return;
      advance(s, now);
      if (s.pause || s.over) return;
      const k = Math.max(s.base!.tick, Math.min(m.k, snakeTicks(s.speed, now - s.start) + 4));
      s.busy = true;
      s.turns = [...s.turns.filter((t) => t.k !== k || t.s !== seat), { k, s: seat, d }];
      return;
    }
    if (!s.pause) fail();
    if (pauseReady(s.pause!, seat, m, now)) begin(s, rng, now);
  },
  deadline(s) {
    if (s.over) return null;
    // Allein wartet das Spiel vor der ersten Runde, bis jemand auf Start drückt
    if (s.pause) return s.score.length === 1 && !s.round ? null : pauseEnds(s.pause);
    const w = copySnakes(s.base!);
    runSnakes(w, s.turns, w.tick + AHEAD, snakesOver);
    return s.start + snakeTime(s.speed, w.tick);
  },
  tick(s, now, rng) {
    if (s.pause) begin(s, rng, now);
    else advance(s, now);
    return true;
  },
  view: (s) => ({
    rounds: s.rounds, round: s.round, field: s.field, walls: s.walls, speed: s.speed, pause: s.pause, start: s.start, base: s.base, turns: s.turns,
    score: s.score, prev: s.prev, gone: s.gone, log: s.log,
  }),
  result: (s) =>
    s.over
      ? { winners: s.score.length > 1 ? best(s.score) : [], scores: s.score, reason: s.score.length > 1 ? 'Most points win' : 'Game finished' }
      : null,
  auto: () => ({ t: 'giveup' }),
};
