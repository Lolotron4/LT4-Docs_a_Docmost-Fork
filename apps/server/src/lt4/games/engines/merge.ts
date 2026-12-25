// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "2048": allein oder um die Wette mit denselben Zahlen. Der Browser rechnet vor (lib/arcade/merge) und
// schickt seine Züge gebündelt.
import { MERGE_DIRS, mergeMove, MergeRun, newMergeRun } from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range } from '../types';

export interface MergeState {
  seed: number;
  /** Zweierpotenz, mit der Schluss ist; 0 = weiter, bis nichts mehr geht */
  goal: number;
  seats: { run: MergeRun; done: boolean }[];
  log: LogEntry[];
}
const top = (r: MergeRun) => Math.max(...r.cells);
const end = (s: MergeState, seat: number) => {
  s.seats[seat].done = true;
  log(s, seat, 'finishes with {{n}} points', { n: s.seats[seat].run.score });
};

export const merge: GameEngine<MergeState> = {
  id: 'merge',
  min: 1,
  max: 8,
  bots: false,
  options: { size: [4, 5, 3], goal: [0, 11, 10, 9] },
  setup(n, o, rng) {
    const seed = rng.int(1_000_000_000);
    return { seed, goal: Number(o.goal), log: [], seats: range(n).map(() => ({ run: newMergeRun(seed, Number(o.size)), done: false })) };
  },
  active: (s) => range(s.seats.length).filter((i) => !s.seats[i].done),
  move(s, seat, m) {
    const me = s.seats[seat];
    if (m?.t === 'giveup') return end(s, seat);
    if (m?.t !== 'go' || typeof m.d !== 'string' || !/^[URDL]{1,200}$/.test(m.d) || !Number.isInteger(m.from)) fail();
    // Doppelt geschickte Züge überspringen
    const skip = me.run.n - m.from;
    if (skip < 0) fail();
    const before = top(me.run);
    for (const d of m.d.slice(skip)) {
      if (!mergeMove(me.run, MERGE_DIRS.indexOf(d), s.seed)) fail();
      if (me.run.over || (s.goal && top(me.run) >= s.goal)) break;
    }
    const now = top(me.run);
    if (now > before && now >= 7) log(s, seat, 'reaches {{n}}', { n: 2 ** now });
    if (me.run.over || (s.goal && now >= s.goal)) end(s, seat);
  },
  view: (s) => ({ seed: s.seed, goal: s.goal, seats: s.seats, log: s.log }),
  result(s) {
    if (s.seats.some((x) => !x.done)) return null;
    const scores = s.seats.map((x) => x.run.score);
    return { winners: scores.length > 1 ? best(scores) : [], scores, reason: scores.length > 1 ? 'Most points win' : 'Game finished' };
  },
  auto: () => ({ t: 'giveup' }),
};
