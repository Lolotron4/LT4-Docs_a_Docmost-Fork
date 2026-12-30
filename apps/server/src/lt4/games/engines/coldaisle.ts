// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Kaltgang": begehbares Rechenzentrum, jede Person für sich oder alle in einem. Der Browser rechnet voraus,
// der Server rechnet die Befehle mit demselben Code nach (lib/arcade/coldaisle).
import { CA_HZ, CaCommand, caLoad, caOver, caRun, CaSave, caSave, caValid, caWorth, newCaSave } from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range } from '../types';

const TICK = 1000 / CA_HZ;
/** So viel Zeit lässt sich höchstens auf einmal nachholen; steht das Fenster länger zu, steht auch das Rechenzentrum */
const CATCH_UP_MS = 60_000;
const EARLY_MS = 2_000;
const MAX_COMMANDS = 100;
/** So oft gibt es einen automatischen Spielstand (Spielzeit) */
const SAVE_TICKS = 10 * 60 * CA_HZ;
/** Ziele: verdientes Geld in Euro */
const GOALS: Record<string, number> = { e5: 100_000, e6: 1_000_000, e8: 100_000_000 };
const LEVELS = ['medium', 'easy', 'hard'];

export interface ColdAisleState {
  coop: boolean;
  /** at = bis zu dieser Uhrzeit ist das Rechenzentrum gerechnet */
  worlds: { at: number; w: CaSave }[];
  /** n = ausgeführte Befehle; time = Spielzeit in ms bis zum Ziel; pos = wo die Figur steht (nur Aussehen) */
  seats: { n: number; done: boolean; time: number | null; pos: number[] | null }[];
  log: LogEntry[];
}
const worldOf = (s: ColdAisleState, seat: number) => s.worlds[s.coop ? 0 : seat];
const validPos = (p: unknown): p is number[] => Array.isArray(p) && p.length === 3 && p.every((n) => Number.isInteger(n) && Math.abs(n) < 10_000);

export const coldaisle: GameEngine<ColdAisleState> = {
  id: 'coldaisle',
  min: 1,
  max: 6,
  bots: false,
  undo: false,
  options: { mode: ['coop', 'own'], level: LEVELS, end: ['never', 'e5', 'e6', 'e8', 'm30', 'm60'] },
  setup(n, o, rng, now) {
    const end = String(o.end);
    const seed = rng.int(1_000_000_000);
    const coop = o.mode === 'coop';
    const hard = [1, 0, 2][LEVELS.indexOf(String(o.level))];
    const limit = end[0] === 'm' ? Number(end.slice(1)) * 60 * CA_HZ : 0;
    return {
      coop, log: [],
      worlds: range(coop ? 1 : n).map(() => ({ at: now, w: newCaSave(seed, (GOALS[end] ?? 0) * 100, limit, hard) })),
      seats: range(n).map(() => ({ n: 0, done: false, time: null, pos: null })),
    };
  },
  active: (s) => range(s.seats.length).filter((i) => !s.seats[i].done),
  move(s, seat, m, _rng, now) {
    const me = s.seats[seat];
    if (m?.t === 'giveup') {
      me.done = true;
      return log(s, seat, 'leaves the data center');
    }
    if (m?.t !== 'go' || !Number.isInteger(m.from) || !Number.isInteger(m.to) || !Array.isArray(m.q) || m.q.length > MAX_COMMANDS || !m.q.every(caValid)) fail();
    // Doppelt geschickte Befehle überspringen
    const skip = me.n - m.from;
    if (skip < 0) fail();
    if (validPos(m.pos)) me.pos = [...m.pos];
    const mine = worldOf(s, seat);
    mine.at = Math.max(mine.at, now - CATCH_UP_MS);
    const w = caLoad(mine.w);
    const { t, lvl, place } = w.s;
    const q = (m.q as CaCommand[]).slice(skip);
    caRun(w, q, Math.max(t, Math.min(m.to, t + Math.floor((now + EARLY_MS - mine.at) / TICK))));
    me.n += q.length;
    mine.at += (w.s.t - t) * TICK;
    mine.w = caSave(w);
    if (w.s.lvl > lvl) log(s, seat, 'reaches reputation level {{n}}', { n: w.s.lvl });
    if (w.s.place > place) log(s, seat, 'expands the data center');
    if (!caOver(w.s)) return;
    for (const x of s.coop ? s.seats : [me]) {
      if (x.done) continue;
      x.done = true;
      if (w.s.goal && w.s.earned >= w.s.goal) x.time = w.s.t * TICK;
    }
  },
  saves: true,
  checkpoint: (s) => s.worlds.reduce((n, x) => n + Math.floor(x.w.t / SAVE_TICKS), 0),
  info: (s, seat) => {
    const w = worldOf(s, Math.max(0, seat)).w;
    return { reputation: w.lvl, value: Math.round(caWorth(w) / 100) };
  },
  /** Rechenzentren von Personen, die nicht mehr dabei sind, stehen still */
  reseat(s, keep) {
    s.seats.forEach((x, i) => {
      x.pos = null;
      if (!keep[i]) x.done = true;
    });
  },
  shift(s, ms) {
    for (const x of s.worlds) x.at += ms;
  },
  /** Die anderen brauchen nicht jeden Schritt; show = Umbau im gemeinsamen Rechenzentrum, Bewegung oder Zwischenstand */
  quiet: (m) => (m?.t === 'go' && m.show !== true ? 'own' : false),
  view(s, seat) {
    return {
      coop: s.coop, seats: s.seats.map((x) => (s.coop ? x : { ...x, pos: null })), log: s.log,
      stats: s.worlds.map(({ w }) => ({ t: w.t, lvl: w.lvl, earned: w.earned, worth: caWorth(w), goal: w.goal, limit: w.limit })),
      own: seat === null ? null : worldOf(s, seat).w,
    };
  },
  result(s) {
    if (s.seats.some((x) => !x.done)) return null;
    const scores = s.seats.map((_, i) => Math.round(worldOf(s, i).w.earned / 100));
    if (scores.length === 1) return { winners: [], scores, reason: 'Game finished' };
    const times = s.seats.map((x) => x.time ?? Infinity);
    const top = Math.min(...times);
    if (s.coop) return { winners: range(times.length).filter((i) => Number.isFinite(times[i])), scores, reason: Number.isFinite(top) ? 'Goal reached together' : 'Game finished' };
    if (Number.isFinite(top)) return { winners: range(times.length).filter((i) => times[i] === top), scores, reason: 'The shortest playing time to the goal wins' };
    return { winners: best(s.seats.map((_, i) => worldOf(s, i).w.earned)), scores, reason: 'Whoever earned the most wins' };
  },
  /** Ohne Ende darf niemand das Rechenzentrum einer anderen Person schließen, in einem gemeinsamen stört Abwesenheit nicht */
  replaceable: (s) => !s.coop && (s.worlds[0].w.goal > 0 || s.worlds[0].w.limit > 0),
  auto: () => ({ t: 'giveup' }),
};
