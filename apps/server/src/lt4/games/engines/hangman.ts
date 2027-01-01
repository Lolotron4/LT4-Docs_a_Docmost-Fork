// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Galgenmännchen: Wort raten. Das Wort kommt reihum von einer Person oder aus der Wortliste.
import { best, fail, GameEngine, GameError, log, LogEntry, pick, range, Rng } from '../types';
import { WORDS } from './words';

export const MAX_WRONG = 10;
const LETTER = /^[A-ZÄÖÜ]$/;
export interface HangmanState {
  byPlayers: boolean;
  lang: string;
  /** 0 = endlos */
  rounds: number;
  round: number;
  /** wer das Wort ausgedacht hat (null = Liste) */
  setter: number | null;
  word: string | null;
  guessed: string[];
  wrong: number;
  turn: number;
  score: number[];
  prev: { word: string; solver: number | null } | null;
  used: string[];
  over: boolean;
  log: LogEntry[];
}
export function normalizeWord(raw: unknown): string {
  return String(raw ?? '')
    .normalize('NFC')
    .replace(/ß/g, 'ss')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}
const solved = (s: HangmanState) => [...s.word!].every((c) => !LETTER.test(c) || s.guessed.includes(c));

function listWord(s: HangmanState, rng: Rng) {
  const all = WORDS[s.lang].map(normalizeWord);
  // Im Endlos-Modus kommen die ältesten Wörter irgendwann wieder
  if (all.every((w) => s.used.includes(w))) s.used = s.used.slice(-Math.floor(all.length / 2));
  const w = pick(all.filter((x) => !s.used.includes(x)), rng);
  s.used.push(w);
  return w;
}
function startRound(s: HangmanState, rng: Rng) {
  const n = s.score.length;
  s.guessed = [];
  s.wrong = 0;
  if (s.byPlayers) {
    s.setter = s.round % n;
    s.word = null;
    s.turn = (s.setter + 1) % n;
  } else {
    s.word = listWord(s, rng);
    s.turn = s.round % n;
  }
}
const nextGuesser = (s: HangmanState) => {
  do s.turn = (s.turn + 1) % s.score.length;
  while (s.turn === s.setter);
};
function endRound(s: HangmanState, solver: number | null, rng: Rng) {
  s.prev = { word: s.word!, solver };
  if (solver === null) {
    log(s, null, 'Nobody found the word {{word}}', { word: s.word! });
    if (s.setter !== null) s.score[s.setter] += 5;
  } else log(s, solver, 'solves the word {{word}}', { word: s.word! });
  s.round++;
  if (s.rounds && s.round >= s.rounds) s.over = true;
  else startRound(s, rng);
}

export const hangman: GameEngine<HangmanState> = {
  id: 'hangman',
  min: 1,
  max: 8,
  bots: true,
  options: { source: ['players', 'list'], lang: ['de', 'en'], rounds: [1, 2, 3, 0] },
  setup(n, o, rng) {
    const byPlayers = o.source !== 'list';
    if (byPlayers && n < 2) throw new GameError('To play alone, choose words from the list');
    const s: HangmanState = {
      byPlayers, lang: String(o.lang), rounds: Number(o.rounds) * Math.max(n, byPlayers ? 1 : 3), round: 0,
      setter: null, word: null, guessed: [], wrong: 0, turn: 0, score: Array(n).fill(0), prev: null,
      used: [], over: false, log: [],
    };
    startRound(s, rng);
    return s;
  },
  active: (s) => (s.over ? [] : [s.word === null ? s.setter! : s.turn]),
  move(s, seat, m, rng) {
    if (s.word === null) {
      const word = normalizeWord(m?.word);
      if (!/^[A-ZÄÖÜ][A-ZÄÖÜ -]{1,28}[A-ZÄÖÜ]$/.test(word)) {
        fail('Use 3 to 30 letters (spaces and hyphens allowed)');
      }
      s.word = word;
      log(s, seat, 'has chosen a word');
      return;
    }
    if (m?.word !== undefined) {
      // Ganzes Wort raten
      const guess = normalizeWord(m.word);
      if (guess === s.word) {
        const hidden = new Set([...s.word].filter((c) => LETTER.test(c) && !s.guessed.includes(c)));
        s.score[seat] += 5 + hidden.size;
        endRound(s, seat, rng);
        return;
      }
      s.wrong++;
      log(s, seat, 'guesses “{{word}}”: wrong', { word: guess.slice(0, 30) });
    } else {
      const c = normalizeWord(m?.letter);
      if (!LETTER.test(c)) fail('Choose a letter');
      if (s.guessed.includes(c)) fail('This letter was already guessed');
      s.guessed.push(c);
      const hits = [...s.word].filter((x) => x === c).length;
      if (hits) {
        s.score[seat] += hits;
        log(s, seat, 'guesses {{letter}}: correct', { letter: c });
        if (solved(s)) {
          s.score[seat] += 5;
          endRound(s, seat, rng);
        }
        return;
      }
      s.wrong++;
      log(s, seat, 'guesses {{letter}}: wrong', { letter: c });
    }
    if (s.wrong >= MAX_WRONG) endRound(s, null, rng);
    else nextGuesser(s);
  },
  view: (s, seat) => ({
    setter: s.setter, choosing: s.word === null, turn: s.turn, round: s.round, rounds: s.rounds,
    mask: s.word === null ? null : [...s.word].map((c) => (!LETTER.test(c) || s.guessed.includes(c) || (seat !== null && seat === s.setter) ? c : null)),
    guessed: s.guessed, bad: s.word === null ? [] : s.guessed.filter((c) => !s.word!.includes(c)),
    wrong: s.wrong, maxWrong: MAX_WRONG, score: s.score, prev: s.prev, log: s.log,
  }),
  result: (s) =>
    s.over ? { winners: s.score.length > 1 && Math.max(...s.score) === Math.min(...s.score) ? [] : best(s.score), scores: s.score, reason: s.rounds ? 'All rounds played' : 'Endless mode ended' } : null,
  leave(s, seat, rest) {
    if (s.rounds) return false;
    log(s, seat, 'gives up');
    if (!rest) s.over = true;
  },
  auto(s, _seat, rng) {
    if (s.word === null) return { word: listWord(s, rng) };
    // Passende Wörter aus der Liste, sonst häufige Buchstaben
    const fits = WORDS[s.lang].map(normalizeWord).filter(
      (w) => w.length === s.word!.length && range(w.length).every((i) => (s.guessed.includes(s.word![i]) || s.guessed.includes(w[i]) ? w[i] === s.word![i] : true)),
    );
    if (fits.length && fits.length <= 2 && !s.log.some((l) => l.v?.word === fits[0])) return { word: fits[0] };
    const order = (s.lang === 'de' ? 'ENISRATDHULCGMOBWFKZPVÜÄÖJYXQ' : 'ETAOINSHRDLCUMWFGYPBVKJXQZ') + 'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ';
    const free = [...new Set(order)].filter((c) => !s.guessed.includes(c));
    if (!free.length) return { word: 'XXX' };
    return { letter: free[rng.int(Math.min(3, free.length))] };
  },
};
