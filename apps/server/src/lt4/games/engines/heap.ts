// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Strippenzieher": Kabelhaufen entwirren und anschließen, alle in einer Halle oder jede Person in ihrer eigenen.
// Der Browser führt Schritte sofort aus, der Server prüft sie mit demselben Code (lib/arcade/heap). Was nicht
// mehr geht, weil jemand anderes schneller war, fällt weg.
import { HP_CLOCKS, HpClock, hpDrop, hpHall, hpLost, hpOver, hpStep, HpStep, hpValid, HpWorld, newHpWorld } from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range } from '../types';

/** Älter dürfen nachgereichte Schritte nicht sein, z. B. nach einer Netzstörung */
const LATE_MS = 10 * 60_000;
/** Spielraum für eine leicht vorgehende Uhr */
const EARLY_MS = 2_000;
const MAX_STEPS = 60;
/** Nach so vielen Kabeln gibt es einen automatischen Spielstand */
const SAVE_CABLES = 25;

export interface HeapState {
  coop: boolean;
  worlds: HpWorld[];
  /** n = verarbeitete Schritte; time = Spielzeit bis zum Ziel in ms */
  seats: { n: number; done: boolean; time: number | null }[];
  log: LogEntry[];
}
const worldOf = (s: HeapState, seat: number) => s.worlds[s.coop ? 0 : seat];
/** Platz innerhalb der Halle */
const at = (s: HeapState, seat: number) => (s.coop ? seat : 0);

export const heap: GameEngine<HeapState> = {
  id: 'heap',
  min: 1,
  max: 6,
  bots: false,
  undo: false,
  options: { mode: ['coop', 'own'], halls: [5, 1, 2, 3], clock: ['calm', 'timer', 'tight'] },
  setup(n, o, rng) {
    const seed = rng.int(100_000_000);
    const coop = o.mode === 'coop';
    const clock = (o.clock as string) in HP_CLOCKS ? (o.clock as HpClock) : undefined;
    return {
      coop, log: [], worlds: range(coop ? 1 : n).map(() => newHpWorld(seed, Number(o.halls), coop ? n : 1, clock)),
      seats: range(n).map(() => ({ n: 0, done: false, time: null })),
    };
  },
  active: (s) => range(s.seats.length).filter((i) => !s.seats[i].done),
  move(s, seat, m, _rng, now) {
    const me = s.seats[seat];
    const w = worldOf(s, seat);
    const place = at(s, seat);
    if (m?.t === 'giveup') {
      me.done = true;
      hpDrop(w, place);
      return log(s, seat, 'puts the cables down');
    }
    if (m?.t !== 'go' || !Number.isInteger(m.from) || !Array.isArray(m.q) || m.q.length > MAX_STEPS || !m.q.every(hpValid)) fail();
    // Doppelt geschickte Schritte überspringen
    const skip = me.n - m.from;
    if (skip < 0) fail();
    for (const step of (m.q as HpStep[]).slice(skip)) {
      me.n++;
      if (step[1] > now + EARLY_MS || step[1] < now - LATE_MS) continue;
      const e = hpStep(w, place, step);
      if (e === 'clear') log(s, seat, 'brings hall {{n}} back online', { n: w.hall + 1 });
      else if (e === 'late' || e === 'lost') log(s, seat, 'runs out of time in hall {{n}}', { n: w.hall + 1 });
    }
    if (m.pos !== undefined && m.hall === w.hall) {
      if (!Array.isArray(m.pos) || m.pos.length !== 3 || !m.pos.every((v: unknown) => typeof v === 'number' && Number.isFinite(v))) fail();
      const h = hpHall(w.seed, w.hall);
      const clamp = (v: number, max: number) => Math.round(Math.max(-max, Math.min(max, v)) * 100) / 100;
      w.players[place].pos = [clamp(m.pos[0], h.hx), clamp(m.pos[1], h.hz), clamp(m.pos[2], 7)];
    }
    if (!hpOver(w)) return;
    for (const x of s.coop ? s.seats : [me]) if (!x.done) Object.assign(x, { done: true, time: hpLost(w) ? null : w.time });
  },
  saves: true,
  checkpoint: (s) => s.worlds.reduce((n, w) => n + Math.floor(w.total / SAVE_CABLES), 0),
  info: (s, seat) => ({ cables: worldOf(s, Math.max(0, seat)).total }),
  reseat(s, keep) {
    s.seats.forEach((x, i) => {
      if (keep[i]) return;
      x.done = true;
      hpDrop(worldOf(s, i), at(s, i));
    });
  },
  /** show = in einer gemeinsamen Halle hat sich etwas getan, sonst reicht ab und zu ein Zwischenstand */
  quiet: (m) => (m?.t === 'go' && m.show !== true ? 'own' : false),
  view: (s, seat) => ({
    coop: s.coop, seats: s.seats, log: s.log,
    stats: s.worlds.map((w) => ({ hall: w.hall, halls: w.halls, total: w.total, time: w.time, ...(w.clock ? { lives: w.lives } : {}) })),
    own: seat === null ? null : worldOf(s, seat),
  }),
  result(s) {
    if (s.seats.some((x) => !x.done)) return null;
    const scores = s.seats.map((_, i) => worldOf(s, i).total);
    const times = s.seats.map((x) => x.time ?? Infinity);
    const top = Math.min(...times);
    const ready = range(times.length).filter((i) => Number.isFinite(times[i]));
    if (!ready.length && s.worlds.every(hpLost)) return { winners: s.coop || scores.length === 1 ? [] : best(scores), scores, reason: 'Time is up' };
    if (s.coop || scores.length === 1) return { winners: ready, scores, reason: ready.length ? 'All cables are connected' : 'Game finished' };
    if (ready.length) return { winners: ready.filter((i) => times[i] === top), scores, reason: 'The shortest playing time to the goal wins' };
    return { winners: best(scores), scores, reason: 'Most connected cables win' };
  },
  /** In einer gemeinsamen Halle stört Abwesenheit nicht */
  replaceable: (s) => !s.coop,
  auto: () => ({ t: 'giveup' }),
};
