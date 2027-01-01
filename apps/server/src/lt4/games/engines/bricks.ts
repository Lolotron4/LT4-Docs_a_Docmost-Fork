// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Steinbrecher": Jede Person spielt im Browser. Alle paar Sekunden kommen die Eingaben als Paket, der
// Server spielt sie nach. So geht beim Schließen des Fensters nichts verloren.
import { BRICKS_LEVELS, BRICKS_MAX_TICKS, BricksRun, newBricksRun, replayBricks } from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range } from '../types';

export interface BricksState {
  seats: { run: BricksRun; done: boolean }[];
  log: LogEntry[];
}
const end = (s: BricksState, seat: number) => {
  s.seats[seat].done = true;
  log(s, seat, 'finishes with {{n}} points', { n: s.seats[seat].run.score });
};

export const bricks: GameEngine<BricksState> = {
  id: 'bricks',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: { lives: [3, 5, 1, 0], speed: ['normal', 'slow', 'fast'] },
  setup(n, o, rng) {
    const run = newBricksRun(rng.int(1_000_000_000), Number(o.lives), String(o.speed));
    return { log: [], seats: range(n).map(() => ({ run: structuredClone(run), done: false })) };
  },
  active: (s) => range(s.seats.length).filter((i) => !s.seats[i].done),
  move(s, seat, m) {
    const me = s.seats[seat];
    if (m?.t === 'giveup') return end(s, seat);
    if (m?.t !== 'run' || typeof m.keys !== 'string' || m.keys.length > BRICKS_MAX_TICKS * 2 || !Number.isInteger(m.from)) fail();
    // Doppelt geschickte Schritte überspringen
    const skip = me.run.tick - m.from;
    if (skip < 0) fail();
    const level = me.run.level;
    if (!replayBricks(me.run, m.keys.slice(skip * 2))) fail();
    if (me.run.won) log(s, seat, 'has cleared all levels');
    else if (me.run.level > level) log(s, seat, 'reaches level {{n}}', { n: me.run.level + 1 });
    if (me.run.over) end(s, seat);
  },
  view: (s, seat) => ({
    levels: BRICKS_LEVELS.length, log: s.log, run: seat === null ? null : s.seats[seat].run,
    seats: s.seats.map(({ run, done }) => ({ done, score: run.score, level: run.level, lives: run.lives, endless: !!run.endless, cells: run.cells.join('') })),
  }),
  result(s) {
    if (s.seats.some((x) => !x.done)) return null;
    const scores = s.seats.map((x) => x.run.score);
    return { winners: scores.length > 1 ? best(scores) : [], scores, reason: scores.length > 1 ? 'Most points win' : 'Game finished' };
  },
  auto: () => ({ t: 'giveup' }),
};
