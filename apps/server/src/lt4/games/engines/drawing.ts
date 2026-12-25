// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Malen und Raten: Eine Person malt ein Wort, die anderen raten um die Wette. Das Wort sieht bis zum
// Ende der Runde nur, wer malt oder es schon erraten hat.
import { best, fail, GameEngine, index, log, LogEntry, newPause, Pause, pauseReady, range, Rng, shuffle, waiting } from '../types';
import { DRAWING_WORDS } from './drawing-words';

const FIRST_WAIT_MS = 90_000;
const CHOOSE_MS = 15_000;
const SHOW_MS = 10_000;
const MAX_GUESS = 40;
const MAX_GUESSES = 80;
const MAX_STROKES = 1500;
/** alle Striche zusammen, vier Zeichen je Punkt */
const MAX_PICTURE = 120_000;
export const DRAWING_COLORS = 14;
export const DRAWING_WIDTHS = 4;

export interface Stroke {
  c: number;
  w: number;
  p: string;
}
interface Guess {
  s: number;
  x: string;
  k: 'no' | 'near' | 'yes';
}
export interface DrawingState {
  words: string;
  lang: string;
  limit: number;
  turn: number;
  turns: number;
  phase: 'ready' | 'choose' | 'draw' | 'show' | 'done';
  pause: Pause | null;
  until: number;
  drawer: number;
  choice: string[];
  word: string;
  used: string[];
  /** aufgedeckte Buchstaben */
  hints: number[];
  strokes: Stroke[];
  guesses: Guess[];
  /** Zeitpunkt (ms vor Schluss), zu dem jemand es wusste; -1 = ausgestiegen, null = rät noch */
  found: (number | null)[];
  gained: number[];
  score: number[];
  log: LogEntry[];
}

const plain = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').toLowerCase().replace(/[^a-z0-9]/g, '');
/** Umlaute dürfen auch als ae, oe, ue getippt werden */
const spelled = (v: string) => plain(v.normalize('NFC').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue'));
export function sameWord(a: string, b: string): boolean {
  return !!plain(a) && (plain(a) === plain(b) || spelled(a) === spelled(b));
}
/** Höchstens ein Zeichen falsch, zu viel oder zu wenig? */
export function nearWord(a: string, b: string): boolean {
  const [x, y] = [plain(a), plain(b)].sort((p, q) => p.length - q.length);
  if (x.length < 3 || y.length - x.length > 1) return false;
  let i = 0;
  while (i < x.length && x[i] === y[i]) i++;
  return x.slice(x.length === y.length ? i + 1 : i) === y.slice(i + 1);
}

function offer(s: DrawingState, rng: Rng, now: number) {
  const all = DRAWING_WORDS[s.words][s.lang];
  const fresh = all.filter((w) => !s.used.includes(w));
  s.choice = shuffle(fresh.length < 3 ? all : fresh, rng).slice(0, 3);
  s.used = [...s.used, ...s.choice].slice(-60);
  s.drawer = s.turn % s.score.length;
  s.phase = 'choose';
  s.pause = null;
  s.until = now + CHOOSE_MS;
  s.word = '';
  s.hints = [];
  s.strokes = [];
  s.guesses = [];
  s.found = s.score.map(() => null);
  s.gained = s.score.map(() => 0);
}
function paint(s: DrawingState, word: string, now: number) {
  s.word = word;
  s.phase = 'draw';
  s.until = now + s.limit * 1000;
}
const guessers = (s: DrawingState) => range(s.score.length).filter((i) => i !== s.drawer);
function show(s: DrawingState, now: number) {
  const right = guessers(s).filter((i) => (s.found[i] ?? -1) >= 0).length;
  s.gained[s.drawer] = Math.round((80 * right) / (s.score.length - 1));
  s.gained.forEach((g, i) => (s.score[i] += g));
  log(s, null, 'The word was {{word}}', { word: s.word });
  s.phase = 'show';
  s.pause = newPause(s.score.map(() => false), now);
  s.pause.until = now + SHOW_MS;
}
function go(s: DrawingState, rng: Rng, now: number) {
  if (s.phase === 'show') s.turn++;
  if (s.turn < s.turns) return offer(s, rng, now);
  s.phase = 'done';
  s.pause = null;
}
/** Zeit für den nächsten Buchstaben: nach der Hälfte und nach drei Vierteln */
const hintAt = (s: DrawingState) =>
  s.hints.length < 2 && s.hints.length < Math.floor(plain(s.word).length / 3) ? s.until - s.limit * 1000 * (s.hints.length ? 0.25 : 0.5) : null;

export const drawing: GameEngine<DrawingState> = {
  id: 'drawing',
  min: 2,
  max: 8,
  bots: false,
  undo: false,
  options: { words: ['mixed', 'it'], lang: ['de', 'en'], rounds: [2, 1, 3], limit: [80, 60, 120] },
  setup: (n, o, _rng, now) => ({
    words: String(o.words), lang: String(o.lang), limit: Number(o.limit), turn: 0, turns: n * Number(o.rounds), phase: 'ready',
    pause: { ready: Array(n).fill(false), until: now + FIRST_WAIT_MS }, until: 0, drawer: 0, choice: [], word: '', used: [], hints: [], strokes: [],
    guesses: [], found: Array(n).fill(null), gained: Array(n).fill(0), score: Array(n).fill(0), log: [],
  }),
  active(s) {
    if (s.phase === 'done') return [];
    if (s.pause) return waiting(s.pause);
    if (s.phase === 'choose') return [s.drawer];
    return range(s.score.length).filter((i) => i === s.drawer || s.found[i] === null);
  },
  move(s, seat, m, rng, now) {
    if (s.pause) {
      // Letzte Striche oder Wörter, die noch unterwegs waren
      if (['line', 'back', 'clear', 'guess'].includes(m?.t)) return;
      if (pauseReady(s.pause, seat, m)) go(s, rng, now);
      return;
    }
    if (s.phase === 'choose') {
      if (m?.t === 'skip') return paintNobody(s, rng, now);
      if (m?.t !== 'word') fail();
      return paint(s, s.choice[index(m.i, s.choice.length)], now);
    }
    if (seat !== s.drawer) {
      if (m?.t === 'pass') s.found[seat] = -1;
      else if (m?.t === 'guess') guess(s, seat, String(m.x ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_GUESS), now);
      else fail();
      if (guessers(s).every((i) => s.found[i] !== null)) show(s, now);
      return;
    }
    if (m?.t === 'line') {
      const i = index(m.i, Math.min(s.strokes.length + 1, MAX_STROKES));
      if (typeof m.p !== 'string' || m.p.length % 4 || !/^[A-Za-z0-9.-]*$/.test(m.p)) fail();
      if (s.strokes.reduce((a, x) => a + x.p.length, 0) + m.p.length > MAX_PICTURE) fail('The picture is full');
      const old = s.strokes[i];
      if (!old) s.strokes.push({ c: index(m.c, DRAWING_COLORS), w: index(m.w, DRAWING_WIDTHS), p: m.p });
      else {
        // Fortsetzung ab der angegebenen Stelle, doppelt Geschicktes überschreibt sich selbst
        if (!Number.isInteger(m.at) || m.at < 0 || m.at > old.p.length || m.at % 4) fail();
        old.p = old.p.slice(0, m.at) + m.p;
      }
    } else if (m?.t === 'back') {
      if (m.n === s.strokes.length) s.strokes.pop();
    } else if (m?.t === 'clear') s.strokes = [];
    else if (m?.t === 'skip') show(s, now);
    else fail();
  },
  deadline: (s) => (s.phase === 'done' ? null : s.pause ? s.pause.until : s.phase === 'draw' ? (hintAt(s) ?? s.until) : s.until),
  tick(s, now, rng) {
    if (s.pause) go(s, rng, now);
    else if (s.phase === 'choose') paint(s, s.choice[0], now);
    else if (now >= s.until) show(s, now);
    else {
      const free = range(s.word.length).filter((i) => plain(s.word[i]) && !s.hints.includes(i));
      s.hints.push(free[rng.int(free.length)]);
    }
    return true;
  },
  view(s, seat) {
    const open = s.phase === 'show' || s.phase === 'done';
    const knows = open || (seat !== null && (seat === s.drawer || (s.found[seat] ?? -1) >= 0));
    return {
      phase: s.phase, pause: s.pause, until: s.until, limit: s.limit, turn: s.turn, turns: s.turns, drawer: s.drawer, strokes: s.strokes,
      choice: s.phase === 'choose' && seat === s.drawer ? s.choice : null, found: s.found.map((f) => f !== null && f >= 0), gained: open ? s.gained : null,
      score: s.score, log: s.log,
      word: s.word && knows ? s.word : null,
      mask: s.word ? [...s.word].map((c, i) => (!plain(c) || knows || s.hints.includes(i) ? c : null)) : null,
      // „Fast richtig“ verrät viel, das sieht nur, wer geraten hat
      guesses: s.guesses.map((g) => (g.k === 'yes' ? { s: g.s, k: 'yes', x: '' } : g.k === 'near' && g.s !== seat && !knows ? { ...g, k: 'no' } : g)),
    };
  },
  result: (s) =>
    s.phase === 'done' ? { winners: Math.max(...s.score) === Math.min(...s.score) ? [] : best(s.score), scores: s.score, reason: 'All rounds played' } : null,
  auto: (s, seat) => (s.pause ? { t: 'next' } : seat === s.drawer ? { t: 'skip' } : { t: 'pass' }),
};
/** Wer malen soll, ist nicht da: nächste Person. */
function paintNobody(s: DrawingState, rng: Rng, now: number) {
  log(s, s.drawer, 'does not draw this time');
  s.turn++;
  s.phase = 'choose';
  go(s, rng, now);
}
function guess(s: DrawingState, seat: number, x: string, now: number) {
  if (!x) fail();
  const k = sameWord(x, s.word) ? 'yes' : nearWord(x, s.word) ? 'near' : 'no';
  s.guesses.push({ s: seat, x, k });
  if (s.guesses.length > MAX_GUESSES) s.guesses.shift();
  if (k !== 'yes') return;
  s.found[seat] = Math.max(0, s.until - now);
  s.gained[seat] = 40 + Math.round((60 * s.found[seat]!) / (s.limit * 1000));
  log(s, seat, 'has guessed the word');
}
