// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Blocksturz": fallende Steine stapeln, allein oder um die Wette mit derselben Steinfolge.
// Der Browser spielt in Echtzeit und schickt die Ablageplätze gebündelt; hier wird jeder geprüft.
import { BLOCKS_H, BLOCKS_W, BlocksField, lockBlock, newBlocksField } from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range } from '../types';

interface Seat extends BlocksField {
  started: number | null;
  done: boolean;
}
export interface BlocksState {
  seed: number;
  /** Spielzeit in ms je Person, 0 = bis das Feld voll ist */
  limit: number;
  seats: Seat[];
  log: LogEntry[];
}
/** Der Browser hört genau zum Zeitlimit auf; die letzten Steine sind dann noch unterwegs */
const LATE_MS = 1500;
const end = (s: BlocksState, seat: number) => {
  s.seats[seat].done = true;
  log(s, seat, 'finishes with {{n}} points', { n: s.seats[seat].score });
};

export const blocks: GameEngine<BlocksState> = {
  id: 'blocks',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: { minutes: [0, 3, 5] },
  setup: (n, o, rng) => ({
    seed: rng.int(1_000_000_000), limit: Number(o.minutes) * 60_000, log: [],
    seats: range(n).map(() => ({ ...newBlocksField(), started: null, done: false })),
  }),
  active: (s) => range(s.seats.length).filter((i) => !s.seats[i].done),
  move(s, seat, m, _rng, now) {
    const me = s.seats[seat];
    if (m?.t === 'giveup') return end(s, seat);
    if (m?.t === 'start') {
      if (me.started !== null) fail();
      me.started = now;
      return;
    }
    if (m?.t !== 'put' || !Array.isArray(m.p) || m.p.length > 200 || me.started === null) fail();
    if (s.limit && now > me.started! + s.limit + LATE_MS) return end(s, seat);
    // from = Nummer des ersten Steins; doppelt geschickte Steine überspringen
    const from = Number(m.from);
    if (!Number.isInteger(from) || from > me.n) fail();
    for (const p of m.p.slice(me.n - from)) {
      const ok = Array.isArray(p) && p.length === 3 && p.every(Number.isInteger) && p[0] >= 0 && p[0] < 4;
      if (!ok || !lockBlock(me, s.seed, p[0], p[1], p[2])) fail();
      if (me.over) break;
    }
    if (me.over) end(s, seat);
  },
  deadline(s) {
    if (!s.limit) return null;
    const ends = s.seats.filter((x) => !x.done && x.started !== null).map((x) => x.started! + s.limit);
    return ends.length ? Math.min(...ends) : null;
  },
  tick(s, now) {
    const due = range(s.seats.length).filter((i) => !s.seats[i].done && s.seats[i].started !== null && now >= s.seats[i].started! + s.limit);
    due.forEach((i) => end(s, i));
    return due.length > 0;
  },
  view: (s) => ({
    seed: s.seed, limit: s.limit, w: BLOCKS_W, h: BLOCKS_H, log: s.log,
    seats: s.seats.map((x) => ({ ...x, cells: undefined, field: x.cells.join('') })),
  }),
  result(s) {
    if (s.seats.some((x) => !x.done)) return null;
    const scores = s.seats.map((x) => x.score);
    return { winners: s.seats.length > 1 ? best(scores) : [], scores, reason: s.seats.length > 1 ? 'Most points win' : 'Game finished' };
  },
  auto: () => ({ t: 'giveup' }),
};
