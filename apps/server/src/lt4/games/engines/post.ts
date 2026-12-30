// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Paketpost": Datenpakete nach IP und Port sortieren (Lernfelder 3, 5 und 9). Alle bekommen dieselben
// Pakete. Der Browser spielt vor, alle paar Sekunden kommen die Handgriffe, der Server spielt sie nach.
import { newPostRun, PostFocus, PostLevel, PostRun, replayPost } from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range } from '../types';

export interface PostState {
  seats: { run: PostRun; done: boolean }[];
  log: LogEntry[];
}
const end = (s: PostState, seat: number) => {
  s.seats[seat].done = true;
  log(s, seat, 'finishes with {{n}} points', { n: s.seats[seat].run.score });
};

export const post: GameEngine<PostState> = {
  id: 'post',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: { focus: ['mixed', 'ip', 'port'], level: ['easy', 'medium', 'hard'], shifts: [10, 5, 0] },
  setup(n, o, rng) {
    const run = newPostRun({ seed: rng.int(1_000_000_000), level: o.level as PostLevel, focus: o.focus as PostFocus, shifts: Number(o.shifts) });
    return { log: [], seats: range(n).map(() => ({ run: structuredClone(run), done: false })) };
  },
  active: (s) => range(s.seats.length).filter((i) => !s.seats[i].done),
  move(s, seat, m) {
    const me = s.seats[seat];
    if (m?.t === 'giveup') return end(s, seat);
    if (m?.t !== 'run' || !Array.isArray(m.acts) || m.acts.length > 1000 || !Number.isInteger(m.from) || !Number.isInteger(m.to)) fail();
    // Doppelt geschickte Handgriffe überspringen
    const skip = me.run.acts - m.from;
    if (skip < 0 || skip > m.acts.length) fail('This game continues in another window');
    const { shift } = me.run;
    const next = structuredClone(me.run);
    if (!replayPost(next, m.acts.slice(skip), m.to)) fail('This game continues in another window');
    me.run = next;
    if (next.won) log(s, seat, 'has finished all shifts');
    else if (next.shift > shift && next.phase !== 'over') log(s, seat, 'reaches shift {{n}}', { n: next.shift + 1 });
    if (next.phase === 'over') end(s, seat);
  },
  view: (s, seat) => ({
    log: s.log, run: seat === null ? null : s.seats[seat].run,
    seats: s.seats.map(({ run, done }) => ({ done, score: run.score, shift: run.shift, lives: run.lives, won: run.won })),
  }),
  result(s) {
    if (s.seats.some((x) => !x.done)) return null;
    const scores = s.seats.map((x) => x.run.score);
    return { winners: scores.length > 1 ? best(scores) : [], scores, reason: scores.length > 1 ? 'Most points win' : 'Game finished' };
  },
  auto: () => ({ t: 'giveup' }),
};
