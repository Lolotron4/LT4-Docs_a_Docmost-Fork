// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Rubbelkiosk": jede Person rubbelt an ihrem eigenen Tisch. Der Browser rechnet vor und schickt Käufe und
// freigerubbelte Felder gebündelt mit Uhrzeit, der Server rechnet sie mit demselben Code nach (lib/arcade/scratch).
import { newScratchRun, scratchFix, ScratchRun, scratchStep, ScratchStep, scratchTo } from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range } from '../types';

/** Älter dürfen nachgereichte Schritte nicht sein, z. B. nach einer Netzstörung */
const LATE_MS = 10 * 60_000;
/** Spielraum für eine leicht vorgehende Uhr */
const EARLY_MS = 2_000;
const MAX_STEPS = 200;
/** So oft gibt es einen automatischen Spielstand */
const SAVE_MS = 10 * 60_000;

export interface ScratchState {
  seed: number;
  /** Ziel in Kronkorken, 0 = keines */
  goal: number;
  /** Spielzeit in ms ab dem ersten Los, 0 = ohne Ende */
  limit: number;
  /** time = Zeit bis zum Ziel, null = nicht erreicht */
  seats: { run: ScratchRun; done: boolean; time: number | null }[];
  log: LogEntry[];
}
const endOf = (s: ScratchState, r: ScratchRun) => (s.limit && r.start ? r.start + s.limit : Infinity);

function finish(s: ScratchState, seat: number, at: number) {
  const me = s.seats[seat];
  scratchTo(me.run, Math.min(at, endOf(s, me.run)));
  me.done = true;
  if (s.goal && me.run.total >= s.goal) {
    me.time = me.run.t - me.run.start;
    log(s, seat, 'reaches the goal');
  } else log(s, seat, 'closes the kiosk');
}

export const scratch: GameEngine<ScratchState> = {
  id: 'scratch',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: { end: ['never', 'm10', 'm30', 'm60', 'm1440', 'c6', 'c9', 'c12'] },
  setup(n, o, rng) {
    const end = String(o.end);
    const value = Number(end.slice(1)) || 0;
    return {
      seed: rng.int(1_000_000_000), goal: end[0] === 'c' ? 10 ** value : 0, limit: end[0] === 'm' ? value * 60_000 : 0, log: [],
      seats: range(n).map(() => ({ run: newScratchRun(), done: false, time: null })),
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
    for (const step of (m.q as ScratchStep[]).slice(skip)) {
      if (!Array.isArray(step) || !Number.isInteger(step[1]) || step[1] > now + EARLY_MS || step[1] < now - LATE_MS) fail();
      if (step[1] >= endOf(s, me.run)) return finish(s, seat, step[1]);
      const done = scratchStep(me.run, s.seed, step);
      if (!done) fail();
      if (done!.sticker >= 0 && me.run.stickers.length % 6 === 0) log(s, seat, 'has collected {{n}} stickers', { n: me.run.stickers.length });
      if (step[0] === 'g') log(s, seat, 'opens kiosk no. {{n}} (loyalty points: {{m}})', { n: me.run.shops + 1, m: me.run.points });
      if (s.goal && me.run.total >= s.goal) return finish(s, seat, step[1]);
    }
  },
  saves: true,
  checkpoint: (s) => s.seats.reduce((n, x) => n + Math.floor(x.run.t / SAVE_MS), 0),
  info(s, seat) {
    const run = { ...(s.seats[seat]?.run ?? newScratchRun()) };
    if (!s.seats[seat]?.done) scratchTo(run, Math.min(Date.now(), endOf(s, run)));
    return { caps: run.total, kiosk: run.shops + 1 };
  },
  /** Kioske von Personen, die nicht mehr dabei sind, bleiben zu */
  reseat(s, keep) {
    s.seats.forEach((x, i) => keep[i] || (x.done = true));
  },
  shift(s, ms) {
    for (const { run } of s.seats) {
      scratchFix(run);
      if (!run.start) continue;
      run.start += ms;
      run.t += ms;
      run.last = run.last.map((x) => x && x + ms);
    }
  },
  /** Die anderen brauchen nicht jedes Feld, ihr Browser rechnet die Roboter selbst weiter */
  quiet: (m) => (m?.t === 'go' && m.show !== true ? 'own' : false),
  view(s) {
    for (const { run } of s.seats) scratchFix(run);
    return { seed: s.seed, goal: s.goal, limit: s.limit, seats: s.seats, log: s.log };
  },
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
    return { winners: best(scores), scores, reason: 'The most bottle caps won win' };
  },
  /** Ohne Ende darf niemand den Kiosk einer anderen Person schließen */
  replaceable: (s) => s.goal > 0 || s.limit > 0,
  auto: () => ({ t: 'giveup' }),
};
