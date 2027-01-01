// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Wasser sortieren": gespielt wird im Browser, der Server spielt die Schritte jeder Stufe nach.
import { newWater, runWater, WATER_COLORS, waterDone, waterExtra, WaterTubes } from '@docmost/editor-ext';
import { fail, GameEngine, log, LogEntry, range } from '../types';
import { withEndless } from '../endless';

const MAX_STEPS = 4000;
/** So viel Zeit kostet ein zusätzliches Glas */
export const WATER_EXTRA_MS = 30_000;
interface Seat {
  /** gelöste Stufen: Züge, übersprungen = -1 */
  solved: number[];
  steps: string;
  penalty: number;
  done: number | null;
}
export interface WaterState {
  levels: WaterTubes[];
  seats: Seat[];
  started: number;
  log: LogEntry[];
}
const count = (p: Seat) => p.solved.filter((n) => n >= 0).length;

const plain: GameEngine<WaterState> = {
  id: 'water',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: { level: ['easy', 'medium', 'hard'], count: [3, 1, 5] },
  setup: (n, o, rng, now) => ({
    levels: range(Number(o.count)).map(() => newWater(rng.int(1_000_000_000), WATER_COLORS[String(o.level)])), started: now, log: [],
    seats: range(n).map(() => ({ solved: [], steps: '', penalty: 0, done: null })),
  }),
  active: (s) => range(s.seats.length).filter((i) => s.seats[i].done === null),
  move(s, seat, m, _rng, now) {
    const me = s.seats[seat];
    const next = (steps: number) => {
      me.solved.push(steps);
      me.steps = '';
      if (me.solved.length === s.levels.length) me.done = now - s.started + me.penalty;
    };
    if (m?.t === 'giveup') {
      while (me.done === null) next(-1);
      log(s, seat, 'gives up');
      return;
    }
    const at = me.solved.length;
    if (m?.at !== at) fail();
    if (m.t === 'skip') {
      log(s, seat, 'skips level {{n}}', { n: at + 1 });
      return next(-1);
    }
    if (m.t !== 'steps' || typeof m.steps !== 'string' || m.steps.length > MAX_STEPS || !/^[0-9a-z+]*$/.test(m.steps)) fail();
    const t = runWater(s.levels[at], m.steps);
    if (!t) fail();
    // Ein zusätzliches Glas kostet Zeit
    const extra = waterExtra(m.steps);
    me.steps = m.steps;
    if (!waterDone(t!)) return;
    if (extra) me.penalty += WATER_EXTRA_MS;
    log(s, seat, 'solves level {{n}} in {{m}} steps', { n: at + 1, m: m.steps.replace('++', '').length / 2 });
    next(m.steps.replace('++', '').length / 2);
  },
  quiet: (m) => m?.t === 'steps' && m.save === true,
  view: (s, seat) => ({
    levels: s.levels, started: s.started, log: s.log, steps: seat === null ? '' : s.seats[seat].steps,
    seats: s.seats.map((p) => ({ solved: p.solved, penalty: p.penalty, done: p.done })),
  }),
  result(s) {
    if (s.seats.some((p) => p.done === null)) return null;
    const scores = s.seats.map(count);
    if (s.seats.length === 1) return { winners: [], scores, reason: 'Game finished' };
    const top = Math.max(...scores);
    if (!top) return { winners: [], scores, reason: 'Nobody solved a level' };
    const time = Math.min(...s.seats.filter((_, i) => scores[i] === top).map((p) => p.done!));
    return { winners: range(scores.length).filter((i) => scores[i] === top && s.seats[i].done === time), scores, reason: 'Most levels, then the fastest time' };
  },
  auto: () => ({ t: 'giveup' }),
};
export const water = withEndless(plain, { key: 'count', solved: (s) => s.seats[0].solved[0] >= 0, skip: 'next' });
