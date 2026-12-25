// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Bit-Battle": Binärzahlen und IPv4-Aufgaben gegen die Zeit (Lernfeld 5). Alle bekommen dieselben Aufgaben.
import { advanceBits, BIT_ROWS, BitLevel, BitMode, BitRun, bitsEnd, newBitRun, solveBits } from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range } from '../types';

export interface BitBattleState {
  seed: number;
  mode: BitMode;
  level: BitLevel;
  help: boolean;
  runs: (BitRun | null)[];
  done: boolean[];
  log: LogEntry[];
}
const end = (s: BitBattleState, seat: number) => {
  s.done[seat] = true;
  log(s, seat, 'finishes with {{n}} points', { n: s.runs[seat]?.score ?? 0 });
};

export const bitbattle: GameEngine<BitBattleState> = {
  id: 'bitbattle',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: { mode: ['ipv4', 'binary'], level: ['easy', 'medium', 'hard'], help: [true, false] },
  setup: (n, o, rng) => ({
    seed: rng.int(1_000_000_000), mode: o.mode as BitMode, level: o.level as BitLevel, help: o.help === true,
    runs: Array(n).fill(null), done: Array(n).fill(false), log: [],
  }),
  active: (s) => range(s.done.length).filter((i) => !s.done[i]),
  move(s, seat, m, _rng, now) {
    const run = s.runs[seat];
    if (m?.t === 'giveup') return end(s, seat);
    if (m?.t === 'start') {
      if (run) fail();
      s.runs[seat] = newBitRun(now, s.mode, s.level);
      return;
    }
    if (!run || m?.t !== 'solve') fail();
    // Kam die Antwort zu spät oder doppelt, ändert sie nichts
    solveBits(run!, Number(m.id), Number(m.a), now, s.seed, s.mode, s.level);
    if (run!.end !== null) end(s, seat);
  },
  deadline(s) {
    const ends = s.runs.flatMap((r, i) => (r && !s.done[i] ? [bitsEnd(r, s.mode, s.level)] : []));
    return ends.length ? Math.min(...ends) : null;
  },
  tick(s, now) {
    let changed = false;
    s.runs.forEach((r, i) => {
      if (!r || s.done[i]) return;
      advanceBits(r, now, s.mode, s.level);
      if (r.end === null) return;
      end(s, i);
      changed = true;
    });
    return changed;
  },
  view: (s) => ({ seed: s.seed, mode: s.mode, level: s.level, help: s.help, max: BIT_ROWS, runs: s.runs, done: s.done, log: s.log }),
  result(s) {
    if (s.done.some((d) => !d)) return null;
    const scores = s.runs.map((r) => r?.score ?? 0);
    return { winners: s.done.length > 1 ? best(scores) : [], scores, reason: s.done.length > 1 ? 'Most points win' : 'Game finished' };
  },
  auto: () => ({ t: 'giveup' }),
};
