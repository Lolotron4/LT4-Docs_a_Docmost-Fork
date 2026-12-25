// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Stadt Land Fluss: Alle schreiben gleichzeitig, dann werden die Antworten gemeinsam geprüft.
import { best, fail, GameEngine, GameError, index, log, LogEntry, pick, range, Rng } from '../types';

const MAX_ANSWER = 40;
const STOP_MS = 10_000;
export const DEFAULT_CATEGORIES = 'Stadt, Land, Fluss, Name, Tier, Beruf';
export interface CategoriesState {
  cats: string[];
  rounds: number;
  round: number;
  limit: number;
  letter: string;
  letters: string[];
  phase: 'write' | 'review' | 'done';
  deadline: number | null;
  answers: string[][]; // [Platz][Kategorie]
  sent: boolean[];
  /** Ablehnungen: "Platz:Kategorie" -> Plätze */
  no: Record<string, number[]>;
  ready: boolean[];
  score: number[];
  prev: { letter: string; answers: string[][]; points: number[][] } | null;
  log: LogEntry[];
}
const clean = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_ANSWER);
const fold = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

function startRound(s: CategoriesState, rng: Rng, now: number) {
  const n = s.score.length;
  s.letter = pick(s.letters, rng);
  s.letters = s.letters.filter((l) => l !== s.letter);
  s.phase = 'write';
  s.deadline = s.limit ? now + s.limit * 1000 : null;
  s.answers = range(n).map(() => s.cats.map(() => ''));
  s.sent = Array(n).fill(false);
  s.ready = Array(n).fill(false);
  s.no = {};
  log(s, null, 'Round {{n}}: letter {{letter}}', { n: s.round + 1, letter: s.letter });
}
function store(s: CategoriesState, seat: number, a: unknown) {
  if (!Array.isArray(a)) fail();
  s.answers[seat] = s.cats.map((_, i) => clean((a as unknown[])[i]));
}
function review(s: CategoriesState, rng: Rng, now: number) {
  s.phase = 'review';
  s.deadline = null;
  if (s.answers.every((a) => a.every((x) => !x))) finishReview(s, rng, now);
}
const startsRight = (s: CategoriesState, a: string) => !!a && fold(a).startsWith(s.letter);
export function rejected(s: CategoriesState, seat: number, cat: number): boolean {
  return (s.no[seat + ':' + cat] ?? []).length > (s.score.length - 1) / 2;
}
export function pointsOf(s: CategoriesState): number[][] {
  const n = s.score.length;
  const valid = (p: number, c: number) => startsRight(s, s.answers[p][c]) && !rejected(s, p, c);
  return range(n).map((p) =>
    s.cats.map((_, c) => {
      if (!valid(p, c)) return 0;
      const others = range(n).filter((q) => q !== p && valid(q, c));
      if (!others.length) return 20;
      return others.some((q) => fold(s.answers[q][c]) === fold(s.answers[p][c])) ? 5 : 10;
    }),
  );
}
function finishReview(s: CategoriesState, rng: Rng, now: number) {
  const points = pointsOf(s);
  points.forEach((row, p) => (s.score[p] += row.reduce((a, b) => a + b, 0)));
  s.prev = { letter: s.letter, answers: s.answers, points };
  s.round++;
  if (s.round >= s.rounds) s.phase = 'done';
  else startRound(s, rng, now);
}

export const categories: GameEngine<CategoriesState> = {
  id: 'categories',
  min: 2,
  max: 8,
  bots: false,
  undo: false,
  options: { rounds: [5, 3, 8, 10], limit: [120, 60, 90, 180, 0] },
  textOptions: { categories: 300 },
  setup(n, o, rng, now) {
    const cats = [...new Set(String(o.categories || DEFAULT_CATEGORIES).split(/[,;\n]/).map((c) => clean(c)).filter(Boolean))].slice(0, 10);
    if (cats.length < 2) throw new GameError('Enter at least two categories');
    const s: CategoriesState = {
      cats, rounds: Number(o.rounds), round: 0, limit: Number(o.limit), letter: '',
      letters: [...'ABCDEFGHIJKLMNOPRSTUVWZ'], phase: 'write', deadline: null, answers: [], sent: [],
      no: {}, ready: [], score: Array(n).fill(0), prev: null, log: [],
    };
    startRound(s, rng, now);
    return s;
  },
  active: (s) =>
    s.phase === 'done' ? [] : range(s.score.length).filter((i) => !(s.phase === 'write' ? s.sent : s.ready)[i]),
  move(s, seat, m, rng, now) {
    if (s.phase === 'write') {
      store(s, seat, m?.a);
      if (m?.t === 'draft') return;
      if (m?.t === 'stop') {
        if (s.answers[seat].some((a) => !startsRight(s, a))) fail('Fill in every category first');
        s.deadline = Math.min(s.deadline ?? Infinity, now + STOP_MS);
        log(s, seat, 'calls stop!');
      }
      s.sent[seat] = true;
      if (s.sent.every(Boolean)) review(s, rng, now);
      return;
    }
    if (m?.t === 'reject') {
      const p = index(m.seat, s.score.length);
      const c = index(m.cat, s.cats.length);
      if (p === seat) fail('You cannot judge your own answer');
      const key = p + ':' + c;
      const list = s.no[key] ?? [];
      s.no[key] = list.includes(seat) ? list.filter((x) => x !== seat) : [...list, seat];
      return;
    }
    if (m?.t !== 'ready') fail();
    s.ready[seat] = true;
    if (s.ready.every(Boolean)) finishReview(s, rng, now);
  },
  deadline: (s) => s.deadline,
  /** Zeit abgelaufen: gespeicherte Entwürfe zählen. */
  tick(s, now, rng) {
    if (s.phase !== 'write' || s.deadline === null || now < s.deadline) return false;
    review(s, rng, now);
    return true;
  },
  quiet: (m) => m?.t === 'draft',
  view: (s, seat) => ({
    cats: s.cats, round: s.round, rounds: s.rounds, letter: s.letter, phase: s.phase, deadline: s.deadline,
    sent: s.sent, ready: s.ready, score: s.score, prev: s.prev, log: s.log,
    mine: seat === null || s.phase === 'done' ? null : s.answers[seat],
    answers: s.phase === 'review' ? s.answers : null,
    points: s.phase === 'review' ? pointsOf(s) : null,
    no: s.phase === 'review' ? s.no : {},
  }),
  result: (s) =>
    s.phase === 'done'
      ? { winners: Math.max(...s.score) === Math.min(...s.score) ? [] : best(s.score), scores: s.score, reason: 'All rounds played' }
      : null,
  auto: (s, seat) => (s.phase === 'write' ? { t: 'send', a: s.answers[seat] } : { t: 'ready' }),
};
