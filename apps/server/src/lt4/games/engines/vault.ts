// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Altgeld": einen Tresor leeren, jede Person ihren eigenen oder alle zusammen einen. Der Browser rechnet vor und
// schickt Griffe und Käufe gebündelt mit Uhrzeit, der Server rechnet sie mit demselben Code nach (lib/arcade/vault).
import { newVtRun, vtGone, VT_PIECES, vtPlay, VtRun, vtShift, VtStep, vtTo, vtValid } from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range } from '../types';

/** Älter dürfen nachgereichte Schritte nicht sein, z. B. nach einer Netzstörung */
const LATE_MS = 10 * 60_000;
/** Spielraum für eine leicht vorgehende Uhr */
const EARLY_MS = 2_000;
const MAX_STEPS = 200;
/** So oft gibt es einen automatischen Spielstand */
const SAVE_MS = 10 * 60_000;

export interface VaultState {
  coop: boolean;
  /** Ziel in erledigten Stück, 0 = keines */
  goal: number;
  /** Spielzeit in ms ab dem ersten Griff, 0 = ohne Ende */
  limit: number;
  runs: VtRun[];
  /** time = Zeit bis zum Ziel */
  seats: { done: boolean; time: number | null }[];
  log: LogEntry[];
}
const runOf = (s: VaultState, seat: number) => s.runs[s.coop ? 0 : seat];
const endOf = (s: VaultState, r: VtRun) => (s.limit && r.start ? r.start + s.limit : Infinity);
const pieces = (r: VtRun) => r.all.vaults * VT_PIECES + vtGone(r);

/** Schließt den Tresor dieser Person, im gemeinsamen den aller */
function finish(s: VaultState, seat: number) {
  const r = runOf(s, seat);
  const won = s.goal > 0 && pieces(r) >= s.goal;
  s.seats.forEach((x, i) => {
    if (x.done || (!s.coop && i !== seat)) return;
    x.done = true;
    if (won) x.time = r.t - r.start;
  });
  log(s, seat, won ? 'reaches the goal' : 'closes the vault');
}
/** Rechnet bis zur Uhrzeit weiter und schließt ab, wenn Zeit oder Ziel erreicht ist */
function settle(s: VaultState, seat: number, at: number): boolean {
  const r = runOf(s, seat);
  const end = endOf(s, r);
  vtTo(r, Math.min(at, end));
  if (at < end && !(s.goal && pieces(r) >= s.goal)) return false;
  finish(s, seat);
  return true;
}

export const vault: GameEngine<VaultState> = {
  id: 'vault',
  min: 1,
  max: 6,
  bots: false,
  undo: false,
  options: { mode: ['own', 'coop'], end: ['never', 'm15', 'm30', 'm60', 'p50', 'p170', 'p1000'] },
  setup(n, o, rng) {
    const end = String(o.end);
    const value = Number(end.slice(1)) || 0;
    const seed = rng.int(1_000_000_000);
    const coop = o.mode === 'coop';
    return {
      coop, goal: end[0] === 'p' ? value * 1000 : 0, limit: end[0] === 'm' ? value * 60_000 : 0, log: [],
      runs: range(coop ? 1 : n).map(() => newVtRun(seed, coop ? n : 1)),
      seats: range(n).map(() => ({ done: false, time: null })),
    };
  },
  active: (s) => range(s.seats.length).filter((i) => !s.seats[i].done),
  move(s, seat, m, _rng, now) {
    const r = runOf(s, seat);
    const me = s.coop ? seat : 0;
    if (m?.t === 'giveup') {
      // Aus dem gemeinsamen Tresor geht nur diese Person, der Inhalt ihres Beutels bleibt den anderen
      if (!s.coop || s.seats.filter((x) => !x.done).length === 1) {
        vtTo(r, Math.min(now, endOf(s, r)));
        return finish(s, seat);
      }
      drop(r, me);
      s.seats[seat].done = true;
      return log(s, seat, 'leaves the vault');
    }
    if (m?.t !== 'go' || !Number.isInteger(m.from) || !Array.isArray(m.q) || !m.q.length || m.q.length > MAX_STEPS || !m.q.every(vtValid)) fail();
    // Doppelt geschickte Schritte überspringen
    const skip = r.people[me].n - m.from;
    if (skip < 0) fail();
    for (const step of (m.q as VtStep[]).slice(skip)) {
      if (step[1] > now + EARLY_MS || step[1] < now - LATE_MS) fail();
      if (r.start && step[1] >= endOf(s, r)) {
        settle(s, seat, step[1]);
        return;
      }
      const done = vtPlay(r, me, step);
      if (!done) continue;
      if (done.relic >= 0) log(s, seat, 'finds a lost item ({{n}} in the album)', { n: r.relics.length });
      if (step[0] === 'g') log(s, seat, 'opens vault level {{n}}', { n: r.open + 1 });
      if (step[0] === 'n') log(s, seat, 'opens vault no. {{n}}', { n: r.no + 1 });
      if (settle(s, seat, step[1])) return;
    }
  },
  saves: true,
  checkpoint: (s) => s.runs.reduce((n, r) => n + Math.floor(r.t / SAVE_MS), 0),
  info(s, seat) {
    const r = structuredClone(runOf(s, Math.max(0, seat)));
    if (s.seats.some((x) => !x.done)) vtTo(r, Math.min(Date.now(), endOf(s, r)));
    return { pieces: pieces(r), vault: r.no + 1, coop: s.coop };
  },
  /** Tresore von Personen, die nicht mehr dabei sind, bleiben zu; im gemeinsamen bleibt ihr Beutel den anderen */
  reseat(s, keep) {
    s.seats.forEach((x, i) => {
      if (keep[i] || x.done) return;
      if (s.coop) drop(s.runs[0], i);
      x.done = true;
    });
  },
  shift: (s, ms) => s.runs.forEach((r) => vtShift(r, ms)),
  /** show = Kauf oder Zwischenstand, den die anderen sehen sollen */
  quiet: (m) => (m?.t === 'go' && m.show !== true ? 'own' : false),
  view: (s, seat) => ({
    coop: s.coop, goal: s.goal, limit: s.limit, seats: s.seats, log: s.log,
    stats: s.runs.map((r) => ({ pieces: pieces(r), start: r.start })),
    own: seat === null ? null : runOf(s, seat),
  }),
  deadline(s) {
    const ends = s.seats.flatMap((x, i) => (x.done ? [] : [endOf(s, runOf(s, i))])).filter(Number.isFinite);
    return ends.length ? Math.min(...ends) : null;
  },
  tick(s, now) {
    let any = false;
    for (const i of range(s.seats.length)) {
      if (s.seats[i].done || endOf(s, runOf(s, i)) > now) continue;
      settle(s, i, now);
      any = true;
    }
    return any;
  },
  result(s) {
    if (s.seats.some((x) => !x.done)) return null;
    const scores = s.seats.map((_, i) => pieces(runOf(s, i)));
    if (scores.length === 1) return { winners: [], scores, reason: 'Game finished' };
    const times = s.seats.map((x) => x.time ?? Infinity);
    const top = Math.min(...times);
    if (s.coop) return { winners: range(times.length).filter((i) => Number.isFinite(times[i])), scores, reason: Number.isFinite(top) ? 'You reached the goal together' : 'Game finished' };
    if (Number.isFinite(top)) return { winners: range(times.length).filter((i) => times[i] === top), scores, reason: 'The fastest time to the goal wins' };
    return { winners: best(scores), scores, reason: 'The most cleared coins and banknotes win' };
  },
  /** Ohne Ende darf niemand den Tresor einer anderen Person schließen, im gemeinsamen stört Abwesenheit nicht */
  replaceable: (s) => !s.coop && (s.goal > 0 || s.limit > 0),
  auto: () => ({ t: 'giveup' }),
};

/** Beutel in die Maschinen leeren, damit der Tresor noch ganz leer werden kann */
function drop(r: VtRun, i: number) {
  const p = r.people[i];
  for (const k of [0, 1] as const) {
    r.hop[k] += p.bag[k];
    r.hopVal[k] += p.val[k];
  }
  p.bag = [0, 0];
  p.val = [0, 0];
}
