// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Sternenwacht": Level für Level gegen Formationen und Schwärme, dazwischen aufsteigen (lib/arcade/starwatch*).
//   Allein und um die Wette spielt jede Person ihre Level im Browser. Geschickt werden die Eingaben eines Levels,
//   der Server spielt es nach und rechnet Leben und Punkte selbst.
//   Gemeinsam (ab zwei Personen) fliegen alle im selben Level: Der Server hält den Stand von vor einer Sekunde
//   und die Eingaben seitdem, wie bei Runenwerkstatt und Schlange.
import {
  copyStar, finishStar, leaveStar, newStarLevel, newStarRun, pickStar, replayStar, runStar, STAR_HZ, STAR_MAX_INPUT, starSetup, StarRun, StarTurn, StarWorld, validStarInput,
} from '@docmost/editor-ext';
import { best, fail, GameEngine, log, LogEntry, range, Rng } from '../types';
import { LATE_MS } from './rounds';

const COUNTDOWN_MS = 3500;
/** So viele Schritte schaut der Server voraus, um das Ende eines Levels abzupassen */
const AHEAD = 50;
const MAX_TURNS = 80;
/** Gemeinsam: Wer so lange nicht wählt, bekommt eine zufällige Aufrüstung */
const FIRST_PICK_MS = 90_000;
const PICK_MS = 40_000;

export interface StarwatchState {
  /** gemeinsam: ein Lauf für alle, sonst einer je Platz */
  runs: StarRun[];
  gone: boolean[];
  /** gemeinsam: bis dahin wird gewählt */
  until: number | null;
  live: { start: number; base: StarWorld; turns: StarTurn[] } | null;
  log: LogEntry[];
}
type S = StarwatchState;
const ticksAt = (ms: number) => Math.max(0, Math.floor((ms * STAR_HZ) / 1000));
const together = (s: S) => s.runs.length < s.gone.length;
const runOf = (s: S, seat: number) => s.runs[together(s) ? 0 : seat];

function done(s: S, seat: number | null, r: StarRun, w: StarWorld) {
  finishStar(r, w);
  if (r.won) log(s, seat, 'defends the station to the end with {{n}} points', { n: r.score });
  else if (r.over) log(s, seat, 'is shot down in level {{n}}', { n: r.depth + 1 });
  else log(s, seat, 'Level {{n}} cleared', { n: r.depth });
}
function advance(s: S, now: number) {
  const { base, start } = s.live!;
  runStar(base, s.live!.turns, ticksAt(now - start - LATE_MS));
  s.live!.turns = s.live!.turns.filter((t) => t.k >= base.tick);
  if (!base.over) return;
  s.live = null;
  done(s, null, s.runs[0], base);
  if (!s.runs[0].over) s.until = now + PICK_MS;
}
/** Gemeinsam: Haben alle gewählt, beginnt das nächste Level */
function launch(s: S, now: number) {
  const r = s.runs[0];
  if (r.over || r.live || s.gone.every(Boolean) || r.heroes.some((h, i) => h.offer && !s.gone[i])) return;
  r.live = true;
  s.until = null;
  s.live = { start: now + COUNTDOWN_MS, base: newStarLevel(starSetup(r, s.gone)), turns: [] };
}

export const starwatch: GameEngine<S> = {
  id: 'starwatch',
  min: 1,
  max: 4,
  bots: false,
  undo: false,
  options: { style: ['line', 'dive', 'mixed'], mode: ['coop', 'versus'], level: ['medium', 'easy', 'hard'], goal: [10, 20, 5, 0] },
  setup(n, o, rng, now) {
    const coop = o.mode === 'coop' && n > 1;
    const seed = rng.int(1_000_000_000);
    return {
      runs: range(coop ? 1 : n).map(() => newStarRun(seed, coop ? n : 1, String(o.style), String(o.level), Number(o.goal))),
      gone: Array(n).fill(false), until: coop ? now + FIRST_PICK_MS : null, live: null, log: [],
    };
  },
  active: (s) => range(s.gone.length).filter((i) => !s.gone[i] && !runOf(s, i).over),
  move(s, seat, m, _rng, now) {
    const coop = together(s);
    const r = runOf(s, seat);
    const at = coop ? seat : 0;
    switch (m?.t) {
      case 'giveup':
        s.gone[seat] = true;
        log(s, seat, 'gives up');
        if (!coop || s.gone.every(Boolean)) {
          r.over = true;
          s.live = null;
          s.until = null;
        } else if (s.live) {
          advance(s, now);
          if (s.live) leaveStar(s.live.base, seat);
        }
        if (coop) launch(s, now);
        return;
      case 'pick':
        // Doppelt geschickt oder schon von der Uhr gewählt
        if (m.depth !== r.depth && Number.isInteger(m.depth)) return;
        if (r.live || !r.heroes[at].offer) return;
        if (!pickStar(r, at, m.i)) fail();
        if (coop) launch(s, now);
        else r.live = true;
        return;
      case 'level': {
        // Doppelt geschickt, weil die Antwort ausblieb
        if (m.depth !== r.depth && Number.isInteger(m.depth)) return;
        if (coop || !r.live || typeof m.keys !== 'string' || m.keys.length > STAR_MAX_INPUT) fail();
        const w = replayStar(starSetup(r), m.keys);
        if (!w) fail();
        return done(s, seat, r, w);
      }
      case 'again': {
        // Ein angefangenes Level beginnt von vorn und kostet ein Leben
        if (coop || !r.live) fail();
        const h = r.heroes[0];
        h.lives = Math.max(1, h.lives - 1);
        return;
      }
      case 'turn': {
        if (!coop || !Number.isInteger(m.k) || !validStarInput(m.i)) fail();
        // Das Level ist inzwischen vorbei
        if (!s.live) return;
        advance(s, now);
        if (!s.live) return;
        const k = Math.max(s.live.base.tick, Math.min(m.k, ticksAt(now - s.live.start) + 4));
        if (s.live.turns.filter((t) => t.s === seat).length > MAX_TURNS) fail();
        s.live.turns = [...s.live.turns.filter((t) => t.k !== k || t.s !== seat), { k, s: seat, i: m.i }];
        return;
      }
    }
    fail();
  },
  view(s, seat) {
    const coop = together(s);
    const run = runOf(s, seat ?? 0);
    return {
      coop, run, hero: coop ? (seat ?? 0) : 0, gone: s.gone, until: s.until, live: s.live, log: s.log,
      others: s.gone.map((_, i) => {
        const { depth, score, over, won } = runOf(s, i);
        return { depth, score, over, won };
      }),
    };
  },
  deadline(s) {
    if (!s.live) return s.until;
    const w = copyStar(s.live.base);
    runStar(w, s.live.turns, w.tick + AHEAD);
    return s.live.start + (w.tick * 1000) / STAR_HZ;
  },
  tick(s, now, rng: Rng) {
    if (s.live) {
      advance(s, now);
      return true;
    }
    if (s.until === null || now < s.until) return false;
    const r = s.runs[0];
    r.heroes.forEach((h, i) => h.offer && !s.gone[i] && pickStar(r, i, rng.int(h.offer.length)));
    launch(s, now);
    return true;
  },
  result(s) {
    if (s.runs.some((r) => !r.over)) return null;
    const seats = range(s.gone.length);
    const scores = seats.map((i) => runOf(s, i).score);
    if (seats.length > 1 && !together(s)) return { winners: best(scores), scores, reason: 'Most points win' };
    const { won, depth } = s.runs[0];
    return { winners: won ? seats.filter((i) => !s.gone[i]) : [], scores, reason: won ? 'The station is safe' : depth ? 'The swarm was stronger this time' : 'Game finished' };
  },
  auto: () => ({ t: 'giveup' }),
};
