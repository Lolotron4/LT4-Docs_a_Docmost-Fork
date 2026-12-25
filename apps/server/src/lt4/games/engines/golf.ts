// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Minigolf: alle spielen dieselben Bahnen im eigenen Tempo. Den Weg des Balls rechnet lib/arcade/golf.
import { GOLF_HOLES, GOLF_MAX_STROKES, golfShot, GolfShot } from '@docmost/editor-ext';
import { fail, GameEngine, log, LogEntry, range } from '../types';

export interface GolfState {
  holes: number;
  seats: {
    /** Schläge je fertiger Bahn */
    card: number[];
    ball: [number, number];
    strokes: number;
    out: boolean;
  }[];
  log: LogEntry[];
}
const over = (s: GolfState, i: number) => s.seats[i].out || s.seats[i].card.length >= s.holes;
const total = (card: number[]) => card.reduce((a, b) => a + b, 0);

export const golf: GameEngine<GolfState> = {
  id: 'golf',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: { holes: [9, 3, 6] },
  setup: (n, o) => ({ holes: Number(o.holes), log: [], seats: range(n).map(() => ({ card: [], ball: [...GOLF_HOLES[0].tee], strokes: 0, out: false })) }),
  active: (s) => range(s.seats.length).filter((i) => !over(s, i)),
  move(s, seat, m) {
    const me = s.seats[seat];
    if (m?.t === 'giveup') {
      me.out = true;
      log(s, seat, 'gives up');
      return;
    }
    const at = me.card.length;
    const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
    if (m?.t !== 'shot' || m.hole !== at || m.n !== me.strokes) fail();
    if (!int(m.dx, -1000, 1000) || !int(m.dy, -1000, 1000) || (!m.dx && !m.dy) || !int(m.p, 1, 100) || !int(m.k, 0, 1_000_000)) fail();
    const shot: GolfShot = { dx: m.dx, dy: m.dy, p: m.p, t: m.k };
    const r = golfShot(GOLF_HOLES[at], me.ball, shot);
    me.strokes += r.wet ? 2 : 1;
    me.ball = [r.x, r.y];
    if (!r.holed && me.strokes < GOLF_MAX_STROKES) return;
    const n = Math.min(me.strokes, GOLF_MAX_STROKES);
    me.card.push(n);
    me.strokes = 0;
    if (r.holed && n === 1) log(s, seat, 'Hole-in-one on hole {{n}}!', { n: at + 1 });
    else log(s, seat, r.holed ? 'finishes hole {{n}} with {{m}} strokes' : 'stops hole {{n}} after {{m}} strokes', { n: at + 1, m: n });
    if (me.card.length < s.holes) me.ball = [...GOLF_HOLES[me.card.length].tee];
  },
  view: (s) => ({ holes: s.holes, seats: s.seats, log: s.log }),
  result(s) {
    if (s.seats.some((_, i) => !over(s, i))) return null;
    const scores = s.seats.map((p) => total(p.card));
    const done = range(scores.length).filter((i) => s.seats[i].card.length >= s.holes);
    if (scores.length === 1 || !done.length) return { winners: [], scores, reason: 'Game finished' };
    const low = Math.min(...done.map((i) => scores[i]));
    return { winners: done.filter((i) => scores[i] === low), scores, reason: 'Fewest strokes win' };
  },
  auto: () => ({ t: 'giveup' }),
};
