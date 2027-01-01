// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Seifenblasen": Der Browser rechnet vor (lib/arcade/bubbles), der Server spielt die Schüsse nach.
import { BubblesRun, bubbleStep, newBubblesRun } from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range } from '../types';
import { withEndless } from '../endless';

export interface BubblesState {
  seed: number;
  level: string;
  fields: number;
  seats: { run: BubblesRun; done: boolean }[];
  log: LogEntry[];
}
const end = (s: BubblesState, seat: number) => {
  s.seats[seat].done = true;
  log(s, seat, 'finishes with {{n}} points', { n: s.seats[seat].run.score });
};
const int = (v: unknown) => Number.isInteger(v) && Math.abs(v as number) <= 1000;
const plain: GameEngine<BubblesState> = {
  id: 'bubbles',
  min: 1,
  max: 8,
  bots: false,
  options: { level: ['medium', 'easy', 'hard'], fields: [2, 1, 4] },
  setup(n, o, rng) {
    const seed = rng.int(1_000_000_000);
    return { seed, level: String(o.level), fields: Number(o.fields), log: [], seats: range(n).map(() => ({ run: newBubblesRun(seed, String(o.level)), done: false })) };
  },
  active: (s) => range(s.seats.length).filter((i) => !s.seats[i].done),
  move(s, seat, m) {
    const { run } = s.seats[seat];
    if (m?.t === 'giveup') return end(s, seat);
    if (m?.t !== 'go' || !Number.isInteger(m.from) || !Array.isArray(m.q) || !m.q.length || m.q.length > 50) fail();
    const skip = run.n - m.from;
    if (skip < 0) fail();
    const { field } = run;
    for (const x of m.q.slice(skip)) {
      if (x !== null && !(Array.isArray(x) && int(x[0]) && int(x[1]))) fail();
      if (!bubbleStep(run, s.seed, s.level, s.fields, x)) fail();
      if (run.over) break;
    }
    if (run.field > field) log(s, seat, 'clears field {{n}}', { n: run.field });
    if (run.over) end(s, seat);
  },
  view: (s) => ({ seed: s.seed, level: s.level, fields: s.fields, seats: s.seats, log: s.log }),
  result(s) {
    if (s.seats.some((x) => !x.done)) return null;
    const scores = s.seats.map((x) => x.run.score);
    return { winners: scores.length > 1 ? best(scores) : [], scores, reason: scores.length > 1 ? 'Most points win' : 'Game finished' };
  },
  auto: () => ({ t: 'giveup' }),
};
export const bubbles = withEndless(plain, {
  key: 'fields',
  solved: (s) => s.seats[0].run.field > 0,
  points: (s) => s.seats[0].run.score,
});
