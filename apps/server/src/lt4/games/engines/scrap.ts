// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Schrott & Schulden": jede Person hat ihren eigenen Schrottplatz. Der Browser spielt die Schicht vor und schickt
// die Schläge, der Server rechnet die Schicht mit demselben Code nach (lib/arcade/scrap).
import { newScrapRun, ScrapRun, ScrapStep, scrapStep } from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range } from '../types';

const LOANS: Record<string, number> = { medium: 500_000, short: 20_000, long: 20_000_000 };
const LEVELS: Record<string, number> = { medium: 1, easy: 0.7, hard: 1.4 };
const MAX_STEPS = 50;
/** So viele Tage liegen zwischen zwei automatischen Spielständen */
const SAVE_DAYS = 5;

export interface ScrapState {
  seed: number;
  /** Ende nach so vielen Tagen, 0 = erst wenn der Kredit weg ist */
  days: number;
  seats: { run: ScrapRun; done: boolean }[];
  log: LogEntry[];
}

export const scrap: GameEngine<ScrapState> = {
  id: 'scrap',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: { loan: Object.keys(LOANS), level: Object.keys(LEVELS), days: [0, 15, 30] },
  setup(n, o, rng) {
    const seed = rng.int(1_000_000_000);
    return { seed, days: Number(o.days), log: [], seats: range(n).map(() => ({ run: newScrapRun(seed, LOANS[String(o.loan)], LEVELS[String(o.level)]), done: false })) };
  },
  active: (s) => range(s.seats.length).filter((i) => !s.seats[i].done),
  move(s, seat, m) {
    const me = s.seats[seat];
    const { run } = me;
    if (m?.t === 'giveup') {
      me.done = true;
      return log(s, seat, 'closes the scrapyard');
    }
    if (m?.t !== 'go' || !Number.isInteger(m.from) || !Array.isArray(m.q) || !m.q.length || m.q.length > MAX_STEPS) fail();
    // Doppelt geschickte Schritte überspringen
    const skip = run.n - m.from;
    if (skip < 0) fail();
    for (const step of (m.q as ScrapStep[]).slice(skip)) {
      const { broke } = run;
      if (!scrapStep(run, s.seed, step)) fail();
      if (run.broke > broke) log(s, seat, 'is bankrupt on day {{n}} and starts over', { n: run.day - 1 });
      if (run.loan <= 0) {
        me.done = true;
        return log(s, seat, 'is free of debt on day {{n}}', { n: run.day });
      }
      if (s.days && run.day > s.days) {
        me.done = true;
        return log(s, seat, 'finishes after {{n}} days', { n: s.days });
      }
    }
  },
  /** Die anderen erfahren nur, wenn ein Tag vorbei oder der Kredit bezahlt ist */
  quiet: (m) => (m?.t === 'go' && !(Array.isArray(m.q) && m.q.some((x: unknown) => Array.isArray(x) && ['e', 'l', 'b'].includes(x[0]))) ? 'own' : false),
  view: (s, seat) => ({ seed: s.seed, days: s.days, log: s.log, seats: s.seats.map((x, i) => (i === seat || !x.run.shift ? x : { ...x, run: { ...x.run, shift: [] } })) }),
  saves: true,
  checkpoint: (s) => s.seats.reduce((n, x) => n + Math.floor(x.run.day / SAVE_DAYS), 0),
  info(s, seat) {
    const run = s.seats[seat]?.run;
    return run ? { day: run.day, debt: run.loan } : {};
  },
  /** Schrottplätze von Personen, die nicht mehr dabei sind, schließen */
  reseat(s, keep) {
    s.seats.forEach((x, i) => keep[i] || (x.done = true));
  },
  result(s) {
    if (s.seats.some((x) => !x.done)) return null;
    const scores = s.seats.map((x) => x.run.paid);
    const free = s.seats.map((x) => (x.run.loan <= 0 ? x.run.day : Infinity));
    const first = Math.min(...free);
    if (scores.length === 1) return { winners: Number.isFinite(first) ? [0] : [], scores, reason: Number.isFinite(first) ? 'All debts are paid' : 'Game finished' };
    if (Number.isFinite(first)) return { winners: range(free.length).filter((i) => free[i] === first), scores, reason: 'Free of debt in the fewest days' };
    return { winners: best(scores), scores, reason: 'Whoever paid the most wins' };
  },
  auto: () => ({ t: 'giveup' }),
};
