// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Datenputz": jede Person säubert ihre eigenen Laufwerke. Ein Einsatz läuft im Browser, danach spielt der
// Server ihn mit denselben Eingaben nach (lib/arcade/sweep) und schreibt Daten und Kerne gut.
import {
  newSweepRun, newSweepSave, replaySweep, sweepAllowed, sweepBossSector, sweepBuy, SweepBuy, sweepDrive, sweepFinish, SWEEP_HZ, SWEEP_MAX_TICKS, SweepSave, SWEEP_SECTORS,
} from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range } from '../types';

/** Nach so vielen Einsätzen gibt es einen automatischen Spielstand */
const SAVE_RUNS = 10;
const MAX_BUYS = 50;
/** Laufwerk und Sektor darin, z. B. 2-3 */
const label = (sector: number) => `${sweepDrive(sector) + 1}-${(sector % SWEEP_SECTORS) + 1}`;

export interface SweepState {
  seed: number;
  level: string;
  /** Ziel: so viele saubere Sektoren, 0 = keines */
  goal: number;
  /** Spielzeit in Schritten, 0 = ohne Ende. Es zählt nur die Zeit im Einsatz */
  limit: number;
  seats: { save: SweepSave; done: boolean }[];
  log: LogEntry[];
}
const finish = (s: SweepState, seat: number) => {
  s.seats[seat].done = true;
  log(s, seat, 'stops with {{n}} clean sectors', { n: s.seats[seat].save.best });
};

export const sweep: GameEngine<SweepState> = {
  id: 'sweep',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: { end: ['never', 'd1', 'd3', 'd5', 'm10', 'm30', 'm60'], level: ['medium', 'easy', 'hard'] },
  setup(n, o, rng) {
    const end = String(o.end);
    const value = Number(end.slice(1)) || 0;
    return {
      seed: rng.int(1_000_000_000), level: String(o.level), goal: end[0] === 'd' ? value * SWEEP_SECTORS : 0, limit: end[0] === 'm' ? value * 60 * SWEEP_HZ : 0, log: [],
      seats: range(n).map(() => ({ save: newSweepSave(), done: false })),
    };
  },
  active: (s) => range(s.seats.length).filter((i) => !s.seats[i].done),
  move(s, seat, m) {
    const me = s.seats[seat];
    const { save } = me;
    if (m?.t === 'giveup') return finish(s, seat);
    if (m?.t === 'buy') {
      if (!Number.isInteger(m.from) || !Array.isArray(m.q) || !m.q.length || m.q.length > MAX_BUYS) fail();
      // Doppelt geschickte Käufe überspringen
      const skip = save.n - m.from;
      if (skip < 0 || !(m.q as SweepBuy[]).slice(skip).every((b) => sweepBuy(save, b))) fail();
      return;
    }
    // Doppelt oder verspätet geschickt: Der Stand passt nicht mehr dazu
    if (m?.n !== save.n) fail('This game has moved on in another window');
    if (m.t !== 'run' || typeof m.keys !== 'string' || !sweepAllowed(save, m.sector, m.trial)) fail();
    const run = newSweepRun(save, s.seed, s.level, m.sector, m.trial, s.limit ? s.limit - save.ticks : SWEEP_MAX_TICKS);
    if (!replaySweep(run, m.keys)) fail();
    const got = sweepFinish(save, run);
    if (got.news && !run.trial) {
      if (sweepBossSector(run.sector)) log(s, seat, 'has cleaned drive {{n}}', { n: sweepDrive(run.sector) + 1 });
      else log(s, seat, 'cleans sector {{n}}', { n: label(run.sector) });
    }
    if (s.goal && save.best >= s.goal) {
      me.done = true;
      log(s, seat, 'reaches the goal');
    } else if (s.limit && save.ticks >= s.limit) finish(s, seat);
  },
  saves: true,
  checkpoint: (s) => s.seats.reduce((n, x) => n + Math.floor(x.save.runs / SAVE_RUNS), 0),
  info: (s, seat) => ({ sectors: s.seats[seat]?.save.best ?? 0 }),
  /** Wer nicht mehr dabei ist, spielt nicht weiter */
  reseat(s, keep) {
    s.seats.forEach((x, i) => keep[i] || (x.done = true));
  },
  /** Käufe gehen die anderen nichts an */
  quiet: (m) => (m?.t === 'buy' ? 'own' : false),
  view: (s, seat) => ({
    seed: s.seed, level: s.level, goal: s.goal, limit: s.limit, log: s.log, save: seat === null ? null : s.seats[seat].save,
    seats: s.seats.map(({ save, done }) => ({ done, best: save.best, ticks: save.ticks, total: save.total })),
  }),
  result(s) {
    if (s.seats.some((x) => !x.done)) return null;
    const scores = s.seats.map((x) => x.save.best);
    if (scores.length === 1) return { winners: [], scores, reason: 'Game finished' };
    const reached = range(scores.length).filter((i) => s.goal && scores[i] >= s.goal);
    if (reached.length) {
      const top = Math.min(...reached.map((i) => s.seats[i].save.ticks));
      return { winners: reached.filter((i) => s.seats[i].save.ticks === top), scores, reason: 'The least playing time to the goal wins' };
    }
    // Bei gleich vielen Sektoren zählen die gesammelten Daten
    const top = best(scores);
    const most = Math.max(...top.map((i) => s.seats[i].save.total));
    return { winners: top.filter((i) => s.seats[i].save.total === most), scores, reason: 'Most clean sectors win' };
  },
  /** Ohne Ende darf niemand das Spiel einer anderen Person schließen */
  replaceable: (s) => s.goal > 0 || s.limit > 0,
  auto: () => ({ t: 'giveup' }),
};
