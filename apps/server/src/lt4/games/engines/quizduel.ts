// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Quizduell: Alle beantworten gleichzeitig dieselbe Frage, schnelle richtige Antworten zählen mehr.
// Die Fragen sind eingebaut oder kommen aus Auswahlfragen, Lernkarten und Vokabeln eigener Seiten.
// Die Lösung verlässt den Server erst, wenn alle geantwortet haben oder die Zeit um ist.
import { best, fail, GameEngine, GameError, index, LogEntry, newPause, Pause, pauseReady, range, Rng, shuffle, waiting } from '../types';
import { builtInQuestions, QuizItem } from './quiz-questions';

const FIRST_WAIT_MS = 90_000;
const SHOW_MS = 15_000;
export interface QuizduelState {
  items: QuizItem[];
  at: number;
  limit: number;
  phase: 'ready' | 'ask' | 'show' | 'done';
  pause: Pause | null;
  start: number;
  /** Antworten zur laufenden Frage */
  picks: (number[] | null)[];
  /** gebrauchte Zeit in ms */
  took: number[];
  gained: number[];
  score: number[];
  right: number[];
  log: LogEntry[];
}

const same = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x));
function ask(s: QuizduelState, now: number) {
  s.phase = 'ask';
  s.pause = null;
  s.start = now;
  s.picks = s.score.map(() => null);
  s.took = s.score.map(() => 0);
  s.gained = s.score.map(() => 0);
}
function show(s: QuizduelState, now: number) {
  const { c } = s.items[s.at];
  s.picks.forEach((p, i) => {
    if (!p || !same(p, c)) return;
    s.right[i]++;
    s.gained[i] = 100 + (s.limit ? Math.round(100 * Math.max(0, 1 - s.took[i] / (s.limit * 1000))) : 0);
    s.score[i] += s.gained[i];
  });
  s.phase = 'show';
  s.pause = newPause(s.score.map(() => false), now);
  s.pause.until = now + SHOW_MS;
}
function go(s: QuizduelState, now: number) {
  if (s.phase === 'show') s.at++;
  if (s.at < s.items.length) return ask(s, now);
  s.at = s.items.length - 1;
  s.phase = 'done';
  s.pause = null;
}
const prepare = (item: QuizItem, rng: Rng): QuizItem => {
  // Lernkarten bringen bis zu neun falsche Antworten mit, gezeigt werden vier Antworten
  const wrong = shuffle(range(item.o.length).filter((i) => !item.c.includes(i)), rng);
  const order = shuffle([...item.c, ...(item.o.length > 6 ? wrong.slice(0, 3) : wrong)], rng);
  return { ...item, o: order.map((i) => item.o[i]), c: order.flatMap((i, k) => (item.c.includes(i) ? [k] : [])) };
};

export const quizduel: GameEngine<QuizduelState> = {
  id: 'quizduel',
  min: 1,
  max: 8,
  bots: true,
  undo: false,
  options: { topic: ['mixed', 'it', 'general', 'science', 'pages'], count: [10, 5, 15, 20], limit: [20, 10, 30, 60], lang: ['de', 'en'] },
  textOptions: { pages: 200 },
  setup(n, o, rng, now, extra?: QuizItem[]) {
    const own = o.topic === 'pages';
    if (own && !extra?.length) throw new GameError('No suitable questions were found on these pages');
    const pool = own ? extra! : builtInQuestions(String(o.topic), String(o.lang));
    const items = shuffle(pool, rng).slice(0, Number(o.count)).map((q) => prepare(q, rng));
    const s: QuizduelState = {
      items, at: 0, limit: Number(o.limit), phase: 'ready', pause: { ready: Array(n).fill(false), until: now + FIRST_WAIT_MS }, start: 0,
      picks: Array(n).fill(null), took: Array(n).fill(0), gained: Array(n).fill(0), score: Array(n).fill(0), right: Array(n).fill(0), log: [],
    };
    return s;
  },
  active: (s) => (s.phase === 'done' ? [] : s.pause ? waiting(s.pause) : range(s.score.length).filter((i) => !s.picks[i])),
  move(s, seat, m, _rng, now) {
    if (s.pause) {
      // Antwort kam gerade zu spät
      if (m?.t === 'pick') return;
      if (pauseReady(s.pause, seat, m)) go(s, now);
      return;
    }
    if (m?.t !== 'pick' || m.at !== s.at || !Array.isArray(m.a) || !m.a.length) fail();
    const item = s.items[s.at];
    const a = [...new Set((m.a as unknown[]).map((x) => index(x, item.o.length)))];
    if (item.c.length === 1 && a.length > 1) fail();
    s.picks[seat] = a;
    s.took[seat] = now - s.start;
    if (s.picks.every(Boolean)) show(s, now);
  },
  deadline: (s) => (s.phase === 'done' ? null : s.pause ? s.pause.until : s.start + s.limit * 1000),
  tick(s, now) {
    if (s.pause) go(s, now);
    else show(s, now);
    return true;
  },
  /** Computer denken je nach Frage unterschiedlich lange nach */
  botDelay: (s) => (s.phase === 'ask' ? Math.min(s.limit * 700, 3000 + ((s.at * 1777) % 3500)) : 600),
  view(s, seat) {
    const open = s.phase === 'show' || s.phase === 'done';
    const item = s.items[s.at];
    return {
      phase: s.phase, pause: s.pause, at: s.at, count: s.items.length, limit: s.limit, start: s.start, score: s.score, right: s.right, log: s.log,
      answered: s.picks.map(Boolean), mine: seat === null ? null : s.picks[seat], picks: open ? s.picks : null, gained: open ? s.gained : null,
      item: s.phase === 'ready' ? null : { q: item.q, o: item.o, multi: item.c.length > 1, ...(open ? { c: item.c, e: item.e ?? '' } : {}) },
    };
  },
  result(s) {
    if (s.phase !== 'done') return null;
    const n = s.score.length;
    return { winners: n < 2 || Math.max(...s.score) === Math.min(...s.score) ? [] : best(s.score), scores: s.score, reason: 'All questions answered' };
  },
  auto(s, _seat, rng) {
    if (s.pause) return { t: 'next' };
    const { o, c } = s.items[s.at];
    return { t: 'pick', at: s.at, a: rng.int(100) < 62 ? c : [rng.int(o.length)] };
  },
};
