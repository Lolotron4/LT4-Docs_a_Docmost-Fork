// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Neonläufer": jede Person läuft für sich. Ein Lauf rechnet im Browser, danach spielt der Server ihn mit
// denselben Eingaben nach (lib/arcade/dash) und schreibt Punkte und Münzen gut. Der wievielte Lauf es ist,
// bestimmt die Strecke: So haben alle dieselbe, und wer später läuft, sieht die anderen als Geister.
import { dashBuy, DashBuy, dashFinish, DashGear, dashSeed, DashSave, DashSkin, newDashRun, newDashSave, replayDash } from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range } from '../types';

/** Nach so vielen Läufen gibt es einen automatischen Spielstand */
const SAVE_RUNS = 10;
const MAX_BUYS = 50;
/** Längere Aufzeichnungen gibt es nicht als Geist, sonst wird der Spielstand zu groß */
const GHOST_KEYS = 6_000;

interface Ghost {
  seat: number;
  run: number;
  gear: DashGear;
  skin: DashSkin;
  keys: string;
}
export interface DashState {
  seed: number;
  level: string;
  /** Läufe pro Person, 0 = ohne Ende */
  runs: number;
  seats: { save: DashSave; done: boolean }[];
  ghosts: Ghost[];
  log: LogEntry[];
}
const finish = (s: DashState, seat: number) => {
  s.seats[seat].done = true;
  log(s, seat, 'finishes with {{n}} points', { n: s.seats[seat].save.best });
};

export const dash: GameEngine<DashState> = {
  id: 'dash',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: { end: ['never', 'r1', 'r3', 'r5', 'r10'], level: ['medium', 'easy', 'hard'] },
  setup: (n, o, rng) => ({
    seed: rng.int(1_000_000_000), level: String(o.level), runs: Number(String(o.end).slice(1)) || 0, log: [], ghosts: [],
    seats: range(n).map(() => ({ save: newDashSave(), done: false })),
  }),
  active: (s) => range(s.seats.length).filter((i) => !s.seats[i].done),
  move(s, seat, m) {
    const { save } = s.seats[seat];
    if (m?.t === 'giveup') return finish(s, seat);
    if (m?.t === 'buy') {
      if (!Number.isInteger(m.from) || !Array.isArray(m.q) || !m.q.length || m.q.length > MAX_BUYS) fail();
      // Doppelt geschickte Käufe überspringen
      const skip = save.n - m.from;
      if (skip < 0 || !(m.q as DashBuy[]).slice(skip).every((b) => dashBuy(save, b))) fail();
      return;
    }
    // Doppelt oder verspätet geschickt: Der Stand passt nicht mehr dazu
    if (m?.n !== save.n) fail('This game has moved on in another window');
    if (m.t !== 'run' || typeof m.keys !== 'string') fail();
    const gear: DashGear = { up: { ...save.up }, shields: save.shields, set: save.set };
    const nr = save.runs;
    const run = newDashRun(gear, dashSeed(s.seed, nr), s.level);
    if (!replayDash(run, m.keys)) fail();
    const got = dashFinish(save, run);
    if (got.record || nr === 0 || s.runs) log(s, seat, got.record ? 'sets a new record: {{n}} points' : 'runs {{m}} m and gets {{n}} points', { n: got.score, m: got.dist });
    if (s.runs) {
      if (s.seats.length > 1 && m.keys.length <= GHOST_KEYS) s.ghosts.push({ seat, run: nr, gear, skin: save.skin, keys: m.keys });
      if (save.runs >= s.runs) finish(s, seat);
      // Geister, die niemand mehr treffen kann
      s.ghosts = s.ghosts.filter((g) => s.seats.some((x, i) => i !== g.seat && !x.done && x.save.runs <= g.run));
    }
  },
  saves: true,
  checkpoint: (s) => s.seats.reduce((n, x) => n + Math.floor(x.save.runs / SAVE_RUNS), 0),
  info: (s, seat) => ({ points: s.seats[seat]?.save.best ?? 0 }),
  /** Wer nicht mehr dabei ist, spielt nicht weiter */
  reseat(s, keep) {
    s.seats.forEach((x, i) => keep[i] || (x.done = true));
  },
  /** Käufe gehen die anderen nichts an */
  quiet: (m) => (m?.t === 'buy' ? 'own' : false),
  view(s, seat) {
    const save = seat === null ? null : s.seats[seat].save;
    return {
      seed: s.seed, level: s.level, runs: s.runs, log: s.log, save,
      ghosts: save && !s.seats[seat!].done ? s.ghosts.filter((g) => g.seat !== seat && g.run === save.runs) : [],
      seats: s.seats.map(({ save: x, done }) => ({ done, best: x.best, far: x.far, runs: x.runs })),
    };
  },
  result(s) {
    if (s.seats.some((x) => !x.done)) return null;
    const scores = s.seats.map((x) => x.save.best);
    if (scores.length === 1) return { winners: [], scores, reason: 'Game finished' };
    return { winners: Math.max(...scores) ? best(scores) : [], scores, reason: 'The best run wins' };
  },
  /** Ohne Ende darf niemand das Spiel einer anderen Person schließen */
  replaceable: (s) => s.runs > 0,
  auto: () => ({ t: 'giveup' }),
};
