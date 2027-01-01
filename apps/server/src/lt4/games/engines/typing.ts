// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Tipp-Rennen": alle tippen gleichzeitig denselben Text ab. Der Browser schickt den getippten Text
// stückweise, der Server vergleicht ihn und misst die Zeit.
import { best, fail, GameEngine, log, LogEntry, Pause, pauseEnds, pauseReady, range, Rng, roundPause, roundsOver, shuffle, waiting } from '../types';
import { TYPING_TEXTS } from './typing-texts';

const COUNTDOWN_MS = 3500;
const FIRST_WAIT_MS = 90_000;
/** Schneller tippt niemand (Zeichen je Sekunde) */
const MAX_SPEED = 25;
/** So viel darf die Uhr des Browsers wegen der Übertragung vorgehen */
const LATE_MS = 1500;
const SENTENCES: Record<string, number> = { short: 2, medium: 4, long: 7 };
interface Run {
  /** richtig getippte Zeichen */
  n: number;
  errors: number;
  /** Zeit bis zum Ende des Textes */
  ms: number | null;
}
export interface TypingState {
  lang: string;
  topic: string;
  length: string;
  rounds: number;
  round: number;
  /** Hat in dieser Runde schon jemand gespielt? */
  busy?: boolean;
  pause: Pause | null;
  start: number;
  text: string;
  runs: Run[];
  gone: boolean[];
  /** Punkte und Werte der letzten Runde */
  prev: { wpm: number; acc: number; points: number }[] | null;
  score: number[];
  over: boolean;
  log: LogEntry[];
}
const limit = (s: TypingState) => 60_000 + s.text.length * 600;
function begin(s: TypingState, rng: Rng, now: number) {
  s.pause = null;
  s.busy = false;
  s.start = now + COUNTDOWN_MS;
  s.text = shuffle(TYPING_TEXTS[s.lang][s.topic], rng).slice(0, SENTENCES[s.length]).join(' ');
  s.runs = s.score.map(() => ({ n: 0, errors: 0, ms: null }));
}
/** Wörter pro Minute (fünf Zeichen je Wort) und Genauigkeit in Prozent */
export function typingStats(r: Run, limitMs: number) {
  const wpm = Math.round(r.n / 5 / ((r.ms ?? limitMs) / 60_000));
  const acc = r.n ? Math.round((r.n / (r.n + r.errors)) * 100) : 0;
  return { wpm, acc, points: Math.round((wpm * acc) / 100) };
}
function finish(s: TypingState, now: number) {
  s.prev = s.runs.map((r) => typingStats(r, limit(s)));
  s.prev.forEach((p, i) => (s.score[i] += p.points));
  s.round++;
  log(s, null, 'Round {{n}} is over', { n: s.round });
  if (roundsOver(s)) s.over = true;
  else s.pause = roundPause(s, now);
}
const stillTyping = (s: TypingState) => range(s.runs.length).filter((i) => !s.gone[i] && s.runs[i].ms === null);

export const typing: GameEngine<TypingState> = {
  id: 'typing',
  min: 1,
  max: 8,
  bots: false,
  undo: false,
  options: { lang: ['de', 'en'], topic: ['mixed', 'it'], length: ['medium', 'short', 'long'], rounds: [3, 1, 5, 0] },
  setup: (n, o, _rng, now) => ({
    lang: String(o.lang), topic: String(o.topic), length: String(o.length), rounds: Number(o.rounds), round: 0,
    pause: { ready: Array(n).fill(false), until: now + FIRST_WAIT_MS }, start: 0, text: '', runs: [], gone: Array(n).fill(false),
    prev: null, score: Array(n).fill(0), over: false, log: [],
  }),
  active: (s) => (s.over ? [] : s.pause ? waiting(s.pause) : stillTyping(s)),
  move(s, seat, m, rng, now) {
    if (m?.t === 'giveup') {
      s.gone[seat] = true;
      log(s, seat, 'gives up');
      if (s.pause) {
        s.pause.ready[seat] = true;
        if (s.gone.every(Boolean)) s.over = true;
        else if (s.pause.ready.every(Boolean)) begin(s, rng, now);
      } else if (!stillTyping(s).length) finish(s, now);
      return;
    }
    if (m?.t === 'type') {
      // Runde ist inzwischen vorbei
      if (s.pause) return;
      const r = s.runs[seat];
      const { from, text } = m;
      if (!Number.isInteger(from) || from < 0 || from > r.n || typeof text !== 'string' || !Number.isInteger(m.errors) || m.errors < 0) fail();
      const n = from + text.length;
      const ms = Math.max(now - s.start - LATE_MS, Math.min(now - s.start, Number(m.ms) || 0));
      if (s.text.slice(from, n) !== text || ms <= 0 || n > (ms / 1000) * MAX_SPEED + 10) fail();
      if (n <= r.n) return;
      s.busy = true;
      r.n = n;
      r.errors = Math.min(9999, Math.max(r.errors, m.errors));
      if (n < s.text.length) return;
      r.ms = ms;
      log(s, seat, 'types {{n}} words per minute', { n: typingStats(r, limit(s)).wpm });
      if (!stillTyping(s).length) finish(s, now);
      return;
    }
    if (!s.pause) fail();
    if (pauseReady(s.pause!, seat, m, now)) begin(s, rng, now);
  },
  deadline(s) {
    if (s.over) return null;
    // Allein wartet das Spiel vor der ersten Runde, bis jemand auf Start drückt
    if (s.pause) return s.score.length === 1 && !s.round ? null : pauseEnds(s.pause);
    return s.start + limit(s);
  },
  tick(s, now, rng) {
    if (s.pause) begin(s, rng, now);
    else finish(s, now);
    return true;
  },
  view: (s) => ({
    rounds: s.rounds, round: s.round, pause: s.pause, start: s.start, until: s.start + limit(s), text: s.pause || s.over ? '' : s.text, length: s.text.length,
    runs: s.runs, prev: s.prev, score: s.score, gone: s.gone, log: s.log,
  }),
  result: (s) =>
    s.over
      ? { winners: s.score.length > 1 ? best(s.score) : [], scores: s.score, reason: s.score.length > 1 ? 'Most points win' : 'Game finished' }
      : null,
  auto: () => ({ t: 'giveup' }),
};
