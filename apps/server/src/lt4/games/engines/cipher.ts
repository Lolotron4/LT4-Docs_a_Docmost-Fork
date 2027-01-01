// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Geheimschrift": Jeder Buchstabe ist durch eine Zahl ersetzt, gleiche Zahl = gleicher Buchstabe. Der
// Server verrät nur, was schon erraten ist.
import { fail, GameEngine, GameOptions, log, LogEntry, range, Rng, shuffle } from '../types';
import { withEndless } from '../endless';
import { CIPHER_TEXTS } from './cipher-texts';

export const CIPHER_WRONG_MS = 10_000;
export const CIPHER_HINT_MS = 30_000;
const SHOWN: Record<string, number> = { easy: 0.45, medium: 0.25, hard: 0.1 };
interface Puzzle {
  /** Großbuchstaben, Leerzeichen und Satzzeichen */
  text: string;
  /** Buchstabe hinter Zahl n (ab 1) */
  letters: string[];
  /** von Anfang an aufgedeckte Zahlen */
  given: number[];
}
interface Seat {
  round: number;
  /** erratene Zahlen im laufenden Text */
  open: number[];
  /** letzter falscher Versuch */
  wrong: { n: number; c: string } | null;
  errors: number;
  start: number | null;
  penalty: number;
  /** je Text: gelöst? */
  solved: boolean[];
  /** benötigte Zeit */
  done: number | null;
  out: boolean;
}
export interface CipherState {
  max: number;
  puzzles: Puzzle[];
  seats: Seat[];
  log: LogEntry[];
}
function textsOf(o: GameOptions): string[] {
  const all = CIPHER_TEXTS[o.lang as 'de' | 'en'];
  return o.topic === 'mixed' ? [...all.sayings, ...all.it] : all[o.topic as 'sayings' | 'it'];
}
const LETTER = /[A-ZÄÖÜß]/;
function puzzle(text: string, level: string, rng: Rng): Puzzle {
  // ß hat keinen eigenen Großbuchstaben auf der Tastatur
  const up = text.replace(/ß/g, 'ss').toUpperCase();
  const letters = shuffle([...new Set([...up].filter((c) => LETTER.test(c)))], rng);
  const given = shuffle(range(letters.length).map((i) => i + 1), rng).slice(0, Math.max(1, Math.round(letters.length * SHOWN[level])));
  return { text: up, letters, given };
}
const over = (s: CipherState, i: number) => s.seats[i].out || s.seats[i].round >= s.puzzles.length;
const count = (p: Seat) => p.solved.filter(Boolean).length;

const plain: GameEngine<CipherState> = {
  id: 'cipher',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: { topic: ['mixed', 'sayings', 'it'], level: ['easy', 'medium', 'hard'], errors: [3, 5, 0], rounds: [1, 3, 5], lang: ['de', 'en'] },
  setup(n, o, rng) {
    return {
      max: Number(o.errors), puzzles: shuffle(textsOf(o), rng).slice(0, Number(o.rounds)).map((x) => puzzle(x, String(o.level), rng)), log: [],
      seats: range(n).map(() => ({ round: 0, open: [], wrong: null, errors: 0, start: null, penalty: 0, solved: [], done: null, out: false })),
    };
  },
  active: (s) => range(s.seats.length).filter((i) => !over(s, i)),
  move(s, seat, m, _rng, now) {
    const me = s.seats[seat];
    if (m?.t === 'giveup') {
      me.out = true;
      log(s, seat, 'gives up');
      return;
    }
    if (m?.t === 'start') {
      if (me.start !== null) fail();
      me.start = now;
      return;
    }
    if (me.start === null || m?.at !== me.round) fail();
    const p = s.puzzles[me.round];
    const next = (solved: boolean) => {
      log(s, seat, solved ? 'solves text {{n}}' : 'fails at text {{n}}', { n: me.round + 1 });
      Object.assign(me, { round: me.round + 1, open: [], wrong: null, errors: 0 });
      me.solved.push(solved);
      if (me.round >= s.puzzles.length) me.done = now - me.start! + me.penalty;
    };
    if (m.t === 'skip') return next(false);
    if (!Number.isInteger(m.n) || m.n < 1 || m.n > p.letters.length || p.given.includes(m.n) || me.open.includes(m.n)) fail();
    if (m.t === 'hint') me.penalty += CIPHER_HINT_MS;
    else if (m.t !== 'guess' || typeof m.c !== 'string' || !/^[A-ZÄÖÜ]$/.test(m.c)) fail();
    else if (p.letters[m.n - 1] !== m.c) {
      me.errors++;
      me.wrong = { n: m.n, c: m.c };
      if (!s.max) me.penalty += CIPHER_WRONG_MS;
      else if (me.errors >= s.max) next(false);
      return;
    }
    me.wrong = null;
    me.open.push(m.n);
    if (me.open.length + p.given.length === p.letters.length) next(true);
  },
  view(s, seat) {
    const me = seat === null ? null : s.seats[seat];
    const p = me && me.start !== null && !over(s, seat!) ? s.puzzles[me.round] : null;
    const seen = p ? [...p.given, ...me!.open] : [];
    return {
      max: s.max, count: s.puzzles.length, log: s.log, costs: { wrong: CIPHER_WRONG_MS / 1000, hint: CIPHER_HINT_MS / 1000 },
      // Zahl je Buchstabe, sonst das Zeichen selbst
      cells: p ? [...p.text].map((c) => { const i = p.letters.indexOf(c); return i < 0 ? c : i + 1; }) : [],
      known: Object.fromEntries(seen.map((n) => [n, p!.letters[n - 1]])), given: p?.given ?? [],
      // Texte, die man selbst hinter sich hat
      texts: me ? s.puzzles.slice(0, me.out ? undefined : me.round).map((x) => x.text) : [],
      seats: s.seats.map((x, i) => ({
        round: x.round, solved: x.solved, errors: x.errors, start: x.start, penalty: x.penalty, done: x.done, out: x.out, wrong: i === seat ? x.wrong : null,
        part: over(s, i) || x.start === null ? 0 : Math.round(((x.open.length + s.puzzles[x.round].given.length) / s.puzzles[x.round].letters.length) * 100),
      })),
    };
  },
  result(s) {
    if (s.seats.some((_, i) => !over(s, i))) return null;
    const scores = s.seats.map(count);
    if (s.seats.length === 1) return { winners: [], scores, reason: 'Game finished' };
    const top = Math.max(...scores);
    if (!top) return { winners: [], scores, reason: 'Nobody solved a text' };
    const time = (p: Seat) => p.done ?? Infinity;
    const low = Math.min(...s.seats.filter((_, i) => scores[i] === top).map(time));
    return { winners: range(scores.length).filter((i) => scores[i] === top && time(s.seats[i]) === low), scores, reason: 'Most texts, then the fastest time' };
  },
  auto: () => ({ t: 'giveup' }),
};
export const cipher = withEndless(plain, {
  key: 'rounds',
  solved: (s) => s.seats[0].solved[0] === true,
  same: { of: (s) => s.puzzles[0].text, gap: (o) => Math.floor(textsOf(o).length * 0.7) },
  start: true,
  skip: 'show',
});
