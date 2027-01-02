// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Musterwerk": Fabrik für Mosaikmuster, jede Person für sich oder alle an einer. Der Browser rechnet voraus,
// der Server rechnet die Befehle mit demselben Code nach (lib/arcade/patterns).
import { newPwSave, PW_HZ, PW_ORDERS, PwCommand, pwLoad, pwOver, pwRun, PwSave, pwSave, pwValid } from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range } from '../types';

const TICK = 1000 / PW_HZ;
/** So viel Zeit lässt sich höchstens auf einmal nachholen; steht das Fenster länger zu, steht auch die Fabrik */
const CATCH_UP_MS = 60_000;
const EARLY_MS = 2_000;
const MAX_COMMANDS = 100;
/** So oft gibt es einen automatischen Spielstand (Spielzeit) */
const SAVE_TICKS = 10 * 60 * PW_HZ;

export interface PatternsState {
  coop: boolean;
  /** at = bis zu dieser Uhrzeit ist die Fabrik gerechnet */
  worlds: { at: number; w: PwSave }[];
  /** n = ausgeführte Befehle; time = Spielzeit in ms bis zum Ziel */
  seats: { n: number; done: boolean; time: number | null }[];
  log: LogEntry[];
}
const worldOf = (s: PatternsState, seat: number) => s.worlds[s.coop ? 0 : seat];

export const patterns: GameEngine<PatternsState> = {
  id: 'patterns',
  min: 1,
  max: 6,
  bots: false,
  undo: false,
  options: { mode: ['own', 'coop'], end: ['never', 'o9', 'o24', 'm30', 'm60'] },
  setup(n, o, rng, now) {
    const end = String(o.end);
    const value = Number(end.slice(1)) || 0;
    const seed = rng.int(1_000_000_000);
    const coop = o.mode === 'coop';
    return {
      coop, log: [],
      worlds: range(coop ? 1 : n).map(() => ({ at: now, w: newPwSave(seed, end[0] === 'o' ? value : 0, end[0] === 'm' ? value * 60 * PW_HZ : 0) })),
      seats: range(n).map(() => ({ n: 0, done: false, time: null })),
    };
  },
  active: (s) => range(s.seats.length).filter((i) => !s.seats[i].done),
  move(s, seat, m, _rng, now) {
    const me = s.seats[seat];
    if (m?.t === 'giveup') {
      me.done = true;
      return log(s, seat, 'closes the factory');
    }
    if (m?.t !== 'go' || !Number.isInteger(m.from) || !Number.isInteger(m.to) || !Array.isArray(m.q) || m.q.length > MAX_COMMANDS || !m.q.every(pwValid)) fail();
    // Doppelt geschickte Befehle überspringen
    const skip = me.n - m.from;
    if (skip < 0) fail();
    const mine = worldOf(s, seat);
    mine.at = Math.max(mine.at, now - CATCH_UP_MS);
    const w = pwLoad(mine.w);
    const [t, order] = [w.t, w.order];
    const q = (m.q as PwCommand[]).slice(skip);
    pwRun(w, q, Math.max(t, Math.min(m.to, t + Math.floor((now + EARLY_MS - mine.at) / TICK))));
    me.n += q.length;
    mine.at += (w.t - t) * TICK;
    mine.w = pwSave(w);
    if (w.order > order) log(s, seat, 'completes order {{n}}', { n: w.order });
    if (!pwOver(w)) return;
    for (const x of s.coop ? s.seats : [me]) {
      if (x.done) continue;
      x.done = true;
      if (w.goal && w.order >= w.goal) x.time = w.t * TICK;
    }
  },
  saves: true,
  checkpoint: (s) => s.worlds.reduce((n, x) => n + Math.floor(x.w.t / SAVE_TICKS), 0),
  info: (s, seat) => ({ orders: worldOf(s, Math.max(0, seat)).w.order }),
  /** Fabriken von Personen, die nicht mehr dabei sind, stehen still */
  reseat(s, keep) {
    s.seats.forEach((x, i) => keep[i] || (x.done = true));
  },
  /** Die anderen brauchen nicht jeden Schritt; show = Umbau an der gemeinsamen Fabrik oder Zwischenstand */
  quiet: (m) => (m?.t === 'go' && m.show !== true ? 'own' : false),
  view(s, seat) {
    return {
      coop: s.coop, seats: s.seats, log: s.log, orders: PW_ORDERS.length,
      stats: s.worlds.map(({ w }) => ({ t: w.t, order: w.order, have: w.have, earned: w.earned, goal: w.goal, limit: w.limit })),
      own: seat === null ? null : worldOf(s, seat).w,
    };
  },
  result(s) {
    if (s.seats.some((x) => !x.done)) return null;
    const scores = s.seats.map((_, i) => worldOf(s, i).w.order);
    if (scores.length === 1) return { winners: [], scores, reason: 'Game finished' };
    const times = s.seats.map((x) => x.time ?? Infinity);
    const top = Math.min(...times);
    if (s.coop) return { winners: range(times.length).filter((i) => Number.isFinite(times[i])), scores, reason: Number.isFinite(top) ? 'All orders completed together' : 'Game finished' };
    if (Number.isFinite(top)) return { winners: range(times.length).filter((i) => times[i] === top), scores, reason: 'The shortest playing time to the goal wins' };
    // Gleich viele Aufträge: Der angefangene entscheidet
    return { winners: best(s.seats.map((_, i) => worldOf(s, i).w.order * 10_000 + worldOf(s, i).w.have)), scores, reason: 'Most completed orders win' };
  },
  /** Ohne Ende darf niemand die Fabrik einer anderen Person schließen, an einer gemeinsamen stört Abwesenheit nicht */
  replaceable: (s) => !s.coop && (s.worlds[0].w.goal > 0 || s.worlds[0].w.limit > 0),
  auto: () => ({ t: 'giveup' }),
};
