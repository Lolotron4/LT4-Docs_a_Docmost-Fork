// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Flipper: Jede Person spielt ihre Kugeln im Browser. Geschickt werden nur die Tastendrücke; der
// Server spielt die Kugel damit nach und zählt die Punkte selbst.
import { newPinballTable, PINBALL_MAX_INPUT, PINBALL_TABLES, PinballTable, pinballTableOf, replayPinball } from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range } from '../types';

interface Seat {
  table: PinballTable;
  balls: number[]; // Punkte je gespielter Kugel
  done: boolean;
}
export interface PinballState {
  /** 0 = endlos */
  balls: number;
  seats: Seat[];
  log: LogEntry[];
}

export const pinball: GameEngine<PinballState> = {
  id: 'pinball',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: { table: Object.keys(PINBALL_TABLES), balls: [3, 5, 1, 0] },
  setup: (n, o) => ({
    balls: Number(o.balls), log: [], seats: range(n).map(() => ({ table: newPinballTable(String(o.table)), balls: [], done: false })),
  }),
  active: (s) => range(s.seats.length).filter((i) => !s.seats[i].done),
  move(s, seat, m) {
    const me = s.seats[seat];
    if (m?.t === 'giveup') {
      me.done = true;
      log(s, seat, 'finishes with {{n}} points', { n: me.table.score });
      return;
    }
    if (m?.t !== 'ball' || typeof m.keys !== 'string' || m.keys.length > PINBALL_MAX_INPUT || m.ball !== me.balls.length) fail();
    const b = replayPinball(me.table, m.keys);
    if (!b?.over) fail();
    me.balls.push(b!.score - me.table.score);
    me.table = pinballTableOf(b!);
    log(s, seat, 'Ball {{n}}: {{p}} points', { n: me.balls.length, p: me.balls[me.balls.length - 1] });
    if (s.balls && me.balls.length >= s.balls) me.done = true;
  },
  view: (s) => ({ balls: s.balls, seats: s.seats, log: s.log }),
  result(s) {
    if (s.seats.some((x) => !x.done)) return null;
    const scores = s.seats.map((x) => x.table.score);
    return { winners: s.seats.length > 1 ? best(scores) : [], scores, reason: s.seats.length > 1 ? 'Most points win' : 'Game finished' };
  },
  auto: () => ({ t: 'giveup' }),
};
