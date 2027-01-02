// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Kistenschieber": Kisten auf die Ziele schieben. Gespielt wird im Browser, der Server spielt die
// Schritte jeder Stufe nach.
import { crateLevel, CRATE_LEVELS, crateSolved, CRATE_TURN, runCrates } from '@docmost/editor-ext';
import { fail, GameEngine, log, LogEntry, range, shuffle } from '../types';
import { withEndless } from '../endless';

const MAX_STEPS = 5000;
interface Seat {
  /** gelöste Stufen: Schritte */
  solved: number[];
  /** Schritte der laufenden Stufe, zum Weiterspielen nach dem Schließen */
  steps: string;
  skipped: number;
  done: number | null;
}
export interface CratesState {
  levels: number[];
  pack: string;
  seats: Seat[];
  started: number;
  log: LogEntry[];
}
const at = (p: Seat) => p.solved.length;
/** Summe aus gelösten Stufen (übersprungene stehen mit -1 in der Liste) */
const count = (p: Seat) => p.solved.filter((n) => n >= 0).length;

const plain: GameEngine<CratesState> = {
  id: 'crates',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: { pack: Object.keys(CRATE_LEVELS), count: [3, 1, 5] },
  setup(n, o, rng, now, endless) {
    const pack = String(o.pack);
    const all = range(CRATE_LEVELS[pack].length);
    return {
      pack, levels: shuffle(all, rng).slice(0, Number(o.count)).sort((a, b) => a - b).map((i) => i + (endless ? CRATE_TURN * rng.int(8) : 0)), started: now, log: [],
      seats: range(n).map(() => ({ solved: [], steps: '', skipped: 0, done: null })),
    };
  },
  active: (s) => range(s.seats.length).filter((i) => s.seats[i].done === null),
  move(s, seat, m, _rng, now) {
    const me = s.seats[seat];
    const next = (steps: number) => {
      me.solved.push(steps);
      me.steps = '';
      if (at(me) === s.levels.length) me.done = now - s.started;
    };
    if (m?.t === 'giveup') {
      while (me.done === null) next(-1);
      log(s, seat, 'gives up');
      return;
    }
    if (m?.at !== at(me)) fail();
    if (m.t === 'skip') {
      me.skipped++;
      log(s, seat, 'skips level {{n}}', { n: at(me) + 1 });
      return next(-1);
    }
    if (m.t !== 'steps' || typeof m.steps !== 'string' || m.steps.length > MAX_STEPS || !/^[urdl]*$/.test(m.steps)) fail();
    const field = runCrates(crateLevel(s.pack, s.levels[at(me)]), m.steps);
    if (!field) fail();
    me.steps = m.steps;
    if (!crateSolved(field!)) return;
    log(s, seat, 'solves level {{n}} in {{m}} steps', { n: at(me) + 1, m: m.steps.length });
    next(m.steps.length);
  },
  quiet: (m) => m?.t === 'steps' && m.save === true,
  view: (s, seat) => ({
    pack: s.pack, levels: s.levels, started: s.started, log: s.log, steps: seat === null ? '' : s.seats[seat].steps,
    seats: s.seats.map((p) => ({ solved: p.solved, done: p.done })),
  }),
  result(s) {
    if (s.seats.some((p) => p.done === null)) return null;
    const scores = s.seats.map(count);
    if (s.seats.length === 1) return { winners: [], scores, reason: 'Game finished' };
    // Erst die Zahl der Stufen, dann die Zeit
    const top = Math.max(...scores);
    if (!top) return { winners: [], scores, reason: 'Nobody solved a level' };
    const time = Math.min(...s.seats.filter((_, i) => scores[i] === top).map((p) => p.done!));
    return { winners: range(scores.length).filter((i) => scores[i] === top && s.seats[i].done === time), scores, reason: 'Most levels, then the fastest time' };
  },
  auto: () => ({ t: 'giveup' }),
};
export const crates = withEndless(plain, {
  key: 'count',
  solved: (s) => s.seats[0].solved[0] >= 0,
  // Je Schwierigkeit gibt es nur zehn bis zwölf Stufen: erst nach einigen anderen kommt eine gedreht oder gespiegelt wieder
  same: { of: (s) => String(s.levels[0] % CRATE_TURN), gap: () => 7 },
  skip: 'next',
});
