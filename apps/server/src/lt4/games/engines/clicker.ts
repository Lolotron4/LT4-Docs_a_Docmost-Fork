// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Hardware-Klicker": jede Person baut ihre eigene Chipfabrik auf. Der Browser rechnet vor und schickt
// Klicks und Käufe gebündelt mit Uhrzeit, der Server rechnet sie mit demselben Code nach (lib/arcade/clicker).
import { clickerGuard, clickerStep, ClickerRun, ClickerStep, clickerTo, newClickerRun } from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range } from '../types';

/** Älter dürfen nachgereichte Schritte nicht sein, z. B. nach einer Netzstörung */
const LATE_MS = 10 * 60_000;
/** Spielraum für eine leicht vorgehende Uhr */
const EARLY_MS = 2_000;
const MAX_STEPS = 200;
/** So oft gibt es einen automatischen Spielstand */
const SAVE_MS = 10 * 60_000;

export interface ClickerState {
  seed: number;
  /** Ziel in Chips, 0 = keines */
  goal: number;
  /** Spielzeit in ms ab dem ersten Klick, 0 = ohne Ende */
  limit: number;
  /** time = Zeit bis zum Ziel, null = nicht erreicht */
  seats: { run: ClickerRun; done: boolean; time: number | null }[];
  log: LogEntry[];
}
const endOf = (s: ClickerState, r: ClickerRun) => (s.limit && r.start ? r.start + s.limit : Infinity);

/** Wer eingeladen hat; ist diese Person fertig oder nicht dabei, die nächste */
const host = (s: ClickerState) => s.seats.findIndex((x) => !x.done);

function finish(s: ClickerState, seat: number, at: number) {
  const me = s.seats[seat];
  clickerTo(me.run, Math.min(at, endOf(s, me.run)));
  me.done = true;
  if (s.goal && me.run.total >= s.goal) {
    me.time = me.run.t - me.run.start;
    log(s, seat, 'reaches the goal');
  } else log(s, seat, 'closes the factory');
}

export const clicker: GameEngine<ClickerState> = {
  id: 'clicker',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: { end: ['never', 'm10', 'm30', 'm60', 'm1440', 'c6', 'c9', 'c12'], guard: ['on', 'off'] },
  setup(n, o, rng) {
    const end = String(o.end);
    const value = Number(end.slice(1)) || 0;
    return {
      seed: rng.int(1_000_000_000), goal: end[0] === 'c' ? 10 ** value : 0, limit: end[0] === 'm' ? value * 60_000 : 0, log: [],
      seats: range(n).map(() => ({ run: { ...newClickerRun(), guard: o.guard === 'on' }, done: false, time: null })),
    };
  },
  active: (s) => range(s.seats.length).filter((i) => !s.seats[i].done),
  move(s, seat, m, _rng, now) {
    const me = s.seats[seat];
    if (m?.t === 'giveup') return finish(s, seat, now);
    if (m?.t !== 'go' || !Number.isInteger(m.from) || !Array.isArray(m.q) || !m.q.length || m.q.length > MAX_STEPS) fail();
    // Doppelt geschickte Schritte überspringen
    const skip = me.run.n - m.from;
    if (skip < 0) fail();
    for (const step of (m.q as ClickerStep[]).slice(skip)) {
      if (!Array.isArray(step) || !Number.isInteger(step[1]) || step[1] > now + EARLY_MS || step[1] < now - LATE_MS) fail();
      if (step[1] >= endOf(s, me.run)) return finish(s, seat, step[1]);
      // Den Schutz vor Auto-Klickern schaltet nur die einladende Person, und zwar für alle
      if (step[0] === 's' && seat !== host(s)) fail();
      if (!clickerStep(me.run, s.seed, step)) fail();
      if (step[0] === 's') {
        for (const x of s.seats) if (x !== me && !x.done) clickerGuard(x.run, !!me.run.guard);
        log(s, seat, me.run.guard ? 'turns the auto-clicker protection on' : 'turns the auto-clicker protection off');
      }
      if (step[0] === 'g') log(s, seat, 'starts generation {{n}} (patents: {{m}})', { n: me.run.gens + 1, m: me.run.patents });
      if (s.goal && me.run.total >= s.goal) return finish(s, seat, step[1]);
    }
  },
  saves: true,
  checkpoint: (s) => s.seats.reduce((n, x) => n + Math.floor(x.run.t / SAVE_MS), 0),
  info(s, seat) {
    const run = { ...(s.seats[seat]?.run ?? newClickerRun()) };
    if (!s.seats[seat]?.done) clickerTo(run, Math.min(Date.now(), endOf(s, run)));
    return { chips: run.total, generation: run.gens + 1 };
  },
  /** Fabriken von Personen, die nicht mehr dabei sind, stehen still */
  reseat(s, keep) {
    s.seats.forEach((x, i) => keep[i] || (x.done = true));
  },
  shift(s, ms) {
    for (const { run } of s.seats) {
      if (!run.start) continue;
      run.start += ms;
      run.t += ms;
      if (run.boost) run.boost.until += ms;
    }
  },
  /** Die anderen brauchen nicht jeden Klick, ihr Browser rechnet die Produktion selbst weiter */
  quiet: (m) => (m?.t === 'go' && m.show !== true && !(Array.isArray(m.q) && m.q.some((x: unknown) => Array.isArray(x) && x[0] === 's')) ? 'own' : false),
  view: (s) => ({ seed: s.seed, goal: s.goal, limit: s.limit, seats: s.seats, log: s.log }),
  deadline(s) {
    const ends = s.seats.filter((x) => !x.done).map((x) => endOf(s, x.run)).filter(Number.isFinite);
    return ends.length ? Math.min(...ends) : null;
  },
  tick(s, now) {
    const due = range(s.seats.length).filter((i) => !s.seats[i].done && endOf(s, s.seats[i].run) <= now);
    for (const i of due) finish(s, i, now);
    return due.length > 0;
  },
  result(s) {
    if (s.seats.some((x) => !x.done)) return null;
    const scores = s.seats.map((x) => Math.floor(x.run.total));
    if (scores.length === 1) return { winners: [], scores, reason: 'Game finished' };
    const times = s.seats.map((x) => x.time ?? Infinity);
    const top = Math.min(...times);
    if (Number.isFinite(top)) return { winners: range(times.length).filter((i) => times[i] === top), scores, reason: 'The fastest time to the goal wins' };
    return { winners: best(scores), scores, reason: 'Most chips win' };
  },
  /** Ohne Ende darf niemand die Fabrik einer anderen Person schließen */
  replaceable: (s) => s.goal > 0 || s.limit > 0,
  auto: () => ({ t: 'giveup' }),
};
