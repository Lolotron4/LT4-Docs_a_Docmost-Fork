// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Port-Alarm": jedem Paket den richtigen Port geben, bevor es durchkommt (Lernfelder 5 und 9). Alle
// bekommen dieselben Pakete.
import { advancePorts, answerPort, newPortRun, PORT_LIVES, PortLevel, PortMode, PortRun, portsEnd, portTask } from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range } from '../types';

export interface PortsState {
  seed: number;
  mode: PortMode;
  level: PortLevel;
  runs: (PortRun | null)[];
  /** falsch beantwortete Pakete, für die Lösung am Ende */
  missed: number[][];
  done: boolean[];
  log: LogEntry[];
}
const end = (s: PortsState, seat: number) => {
  s.done[seat] = true;
  log(s, seat, 'finishes with {{n}} points', { n: s.runs[seat]?.score ?? 0 });
};
/** Rechnet die Zeit nach und merkt sich durchgekommene Pakete */
function advance(s: PortsState, seat: number, now: number) {
  const r = s.runs[seat]!;
  const { base, gone } = r;
  advancePorts(r, now, s.mode, s.level);
  s.missed[seat].push(...range(r.base - base).map((k) => base + k).filter((n) => !gone.includes(n)));
}

export const ports: GameEngine<PortsState> = {
  id: 'ports',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: { mode: ['pick', 'type'], level: ['easy', 'medium', 'hard'] },
  setup: (n, o, rng) => ({
    seed: rng.int(1_000_000_000), mode: o.mode as PortMode, level: o.level as PortLevel, runs: Array(n).fill(null),
    missed: range(n).map(() => []), done: Array(n).fill(false), log: [],
  }),
  active: (s) => range(s.done.length).filter((i) => !s.done[i]),
  move(s, seat, m, _rng, now) {
    const run = s.runs[seat];
    if (m?.t === 'giveup') return end(s, seat);
    if (m?.t === 'start') {
      if (run) fail();
      s.runs[seat] = newPortRun(now);
      return;
    }
    if (!run || m?.t !== 'answer' || !Number.isInteger(m.n) || !Number.isInteger(m.port)) fail();
    advance(s, seat, now);
    const before = run!.gone.length;
    // Kam die Antwort zu spät oder doppelt, ändert sie nichts
    const right = answerPort(run!, m.n, m.port, now, s.seed, s.mode, s.level);
    if (!right && run!.gone.length > before) s.missed[seat].push(m.n);
    if (run!.end !== null) end(s, seat);
  },
  deadline(s) {
    const ends = s.runs.flatMap((r, i) => (r && !s.done[i] ? [portsEnd(r, s.mode, s.level)] : []));
    return ends.length ? Math.min(...ends) : null;
  },
  tick(s, now) {
    let changed = false;
    s.runs.forEach((r, i) => {
      if (!r || s.done[i]) return;
      advance(s, i, now);
      if (r.end === null) return;
      end(s, i);
      changed = true;
    });
    return changed;
  },
  view: (s, seat) => ({
    seed: s.seed, mode: s.mode, level: s.level, lives: PORT_LIVES, runs: s.runs, done: s.done, log: s.log,
    missed: seat === null || !s.done[seat] ? [] : s.missed[seat].map((n) => portTask(s.seed, n, s.level)).map(({ name, port }) => ({ name, port })),
  }),
  result(s) {
    if (s.done.some((d) => !d)) return null;
    const scores = s.runs.map((r) => r?.score ?? 0);
    return { winners: s.done.length > 1 ? best(scores) : [], scores, reason: s.done.length > 1 ? 'Most points win' : 'Game finished' };
  },
  auto: () => ({ t: 'giveup' }),
};
