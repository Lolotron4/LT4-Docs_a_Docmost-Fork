// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Runenwerkstatt": Raum für Raum kämpfen, dazwischen Stäbe mit Runen bestücken (lib/arcade/runes*).
//   Allein und um die Wette spielt jede Person ihren Durchlauf im Browser. Geschickt werden die Eingaben eines
//   Raums, der Server spielt ihn nach und rechnet Leben, Gold und Punkte selbst.
//   Gemeinsam (ab zwei Personen) stehen alle im selben Raum: Der Server hält den Stand von vor einer Sekunde
//   und die Eingaben seitdem, wie bei Schlange und Grenzgänger.
import {
  canLeave, copyRunes, enterDoor, finishRoom, forge, isFight, leaveRunes, newRuneRoom, newRuneRun, replayRunes, runeSetup, RuneRun, RuneTurn, RuneWorld, RUNES_HZ, RUNES_MAX_INPUT, runRunes, validRuneInput,
} from '@docmost/editor-ext';
import { best, fail, GameEngine, index, log, LogEntry, range } from '../types';
import { LATE_MS } from './rounds';

const COUNTDOWN_MS = 3500;
/** So viele Schritte schaut der Server voraus, um das Ende eines Raums abzupassen */
const AHEAD = 50;
const MAX_TURNS = 80;
/** Wer einen angefangenen Raum verlässt, beginnt ihn von vorn und verliert so viele Leben */
const AGAIN = 10;

export interface RunesState {
  mode: string;
  /** gemeinsam: ein Durchlauf für alle, sonst einer je Platz */
  runs: RuneRun[];
  gone: boolean[];
  /** gemeinsam: gewählte Tür je Platz, null = noch in der Werkstatt */
  vote: (number | null)[];
  live: { start: number; base: RuneWorld; turns: RuneTurn[] } | null;
  log: LogEntry[];
}
const ticksAt = (ms: number) => Math.max(0, Math.floor((ms * RUNES_HZ) / 1000));
const together = (s: RunesState) => s.runs.length < s.gone.length;
const runOf = (s: RunesState, seat: number) => s.runs[together(s) ? 0 : seat];

function done(s: RunesState, seat: number | null, r: RuneRun, w: RuneWorld | null) {
  finishRoom(r, w);
  if (r.won) log(s, seat, 'finishes the last room with {{n}} points', { n: r.score });
  else if (r.over) log(s, seat, 'falls in room {{n}}', { n: r.depth + 1 });
  else log(s, seat, 'Room {{n}} done', { n: r.depth });
}
function advance(s: RunesState, now: number) {
  const { base, start } = s.live!;
  runRunes(base, s.live!.turns, ticksAt(now - start - LATE_MS));
  s.live!.turns = s.live!.turns.filter((t) => t.k >= base.tick);
  if (!base.over) return;
  s.live = null;
  done(s, null, s.runs[0], base);
}
/** Gemeinsam: Haben alle gewählt, geht es durch die Tür mit den meisten Stimmen */
function leaveForge(s: RunesState, now: number) {
  const votes = s.vote.filter((_, i) => !s.gone[i]);
  if (!votes.length || votes.includes(null)) return;
  const r = s.runs[0];
  const count = r.doors.map((_, i) => votes.filter((v) => v === i).length);
  s.vote = s.vote.map(() => null);
  enterDoor(r, count.indexOf(Math.max(...count)));
  if (r.room) s.live = { start: now + COUNTDOWN_MS, base: newRuneRoom(runeSetup(r, s.gone)), turns: [] };
}

export const runes: GameEngine<RunesState> = {
  id: 'runes',
  min: 1,
  max: 4,
  bots: false,
  undo: false,
  options: { mode: ['coop', 'versus'], level: ['medium', 'easy', 'hard'], rooms: [15, 10, 5, 0] },
  setup(n, o, rng) {
    const coop = o.mode === 'coop' && n > 1;
    const seed = rng.int(1_000_000_000);
    return {
      mode: String(o.mode), runs: range(coop ? 1 : n).map(() => newRuneRun(seed, coop ? n : 1, String(o.level), Number(o.rooms))),
      gone: Array(n).fill(false), vote: Array(n).fill(null), live: null, log: [],
    };
  },
  active: (s) => range(s.gone.length).filter((i) => !s.gone[i] && !runOf(s, i).over),
  move(s, seat, m, _rng, now) {
    const coop = together(s);
    const r = runOf(s, seat);
    if (m?.t === 'giveup') {
      s.gone[seat] = true;
      log(s, seat, 'gives up');
      if (!coop || s.gone.every(Boolean)) {
        r.over = true;
        s.live = null;
      } else if (s.live) {
        advance(s, now);
        if (s.live) leaveRunes(s.live.base, seat);
      } else leaveForge(s, now);
      return;
    }
    switch (m?.t) {
      case 'hands': {
        // Handgriffe in der Werkstatt, gesammelt. from = Zahl der Handgriffe davor; was schon ankam, zählt nicht noch einmal
        const at = coop ? seat : 0;
        const known = r.heroes[at].n - m.from;
        if (!Array.isArray(m.steps) || m.steps.length > 50 || !(known >= 0)) fail();
        for (const step of m.steps.slice(known)) if (!forge(r, at, step)) fail();
        s.vote[seat] = null;
        return;
      }
      case 'door': {
        // null = doch noch nicht weiter
        const i = coop && m.i === null ? null : index(m.i, r.doors.length);
        if (r.room || (i !== null && !canLeave(r.heroes[coop ? seat : 0]))) fail();
        if (coop) {
          s.vote[seat] = i;
          return leaveForge(s, now);
        }
        enterDoor(r, i!);
        return;
      }
      case 'fight': {
        // Doppelt geschickt, weil die Antwort ausblieb
        if (m.depth !== r.depth && Number.isInteger(m.depth)) return;
        if (coop || !isFight(r.room) || typeof m.keys !== 'string' || m.keys.length > RUNES_MAX_INPUT) fail();
        const w = replayRunes(runeSetup(r), m.keys);
        if (!w) fail();
        return done(s, seat, r, w);
      }
      case 'again':
        if (coop || !r.room) fail();
        r.heroes[0].hp = Math.max(1, r.heroes[0].hp - AGAIN);
        return;
      case 'turn': {
        if (!Number.isInteger(m.k) || !validRuneInput(m.i)) fail();
        // Der Raum ist inzwischen vorbei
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
  // Handgriffe in der Werkstatt gehen die anderen nichts an
  quiet: (m) => (m?.t === 'hands' ? 'own' : false),
  view: (s, seat) => ({
    mode: s.mode, coop: together(s), run: runOf(s, seat ?? 0), hero: together(s) ? (seat ?? 0) : 0, gone: s.gone, vote: s.vote, live: s.live, log: s.log,
    others: s.gone.map((_, i) => {
      const { depth, score, over, won } = runOf(s, i);
      return { depth, score, over, won };
    }),
  }),
  deadline(s) {
    if (!s.live) return null;
    const w = copyRunes(s.live.base);
    runRunes(w, s.live.turns, w.tick + AHEAD);
    return s.live.start + (w.tick * 1000) / RUNES_HZ;
  },
  tick(s, now) {
    if (!s.live) return false;
    advance(s, now);
    return true;
  },
  result(s) {
    if (s.runs.some((r) => !r.over)) return null;
    const seats = range(s.gone.length);
    const scores = seats.map((i) => runOf(s, i).score);
    if (seats.length > 1 && !together(s)) return { winners: best(scores), scores, reason: 'Most points win' };
    const { won, depth } = s.runs[0];
    return { winners: won ? seats.filter((i) => !s.gone[i]) : [], scores, reason: won ? 'All rooms cleared' : depth ? 'The dungeon was stronger this time' : 'Game finished' };
  },
  auto: () => ({ t: 'giveup' }),
};
