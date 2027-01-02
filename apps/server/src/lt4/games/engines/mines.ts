// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Minensuche: allein, um die Wette auf demselben Feld oder gemeinsam. Ein sicherer Anfang ist
// aufgedeckt, und das Feld lässt sich möglichst ohne Raten lösen.
import { fail, GameEngine, index, log, LogEntry, range, Rng, shuffle } from '../types';
import { withEndless } from '../endless';

const SIZES: Record<string, [number, number, number]> = { small: [9, 9, 10], medium: [16, 14, 36], large: [24, 16, 75] };
const HIDDEN = -1;
const FLAG = -2;
export const MINE = 9;

export function around(w: number, h: number, i: number): number[] {
  const x = i % w;
  const y = Math.floor(i / w);
  const out: number[] = [];
  for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++)
    for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) if (a !== x || b !== y) out.push(b * w + a);
  return out;
}
/** Deckt i auf, bei 0 auch die Umgebung. shown: HIDDEN, FLAG oder die Zahl */
function open(numbers: number[], shown: number[], w: number, h: number, i: number) {
  const todo = [i];
  while (todo.length) {
    const c = todo.pop()!;
    if (shown[c] >= 0) continue;
    shown[c] = numbers[c];
    if (!numbers[c]) todo.push(...around(w, h, c).filter((n) => shown[n] < 0));
  }
}
/** Kommt man vom Start mit Logik (einzelne Zahlen und je zwei benachbarte) bis zum Ende? */
export function solvable(numbers: number[], w: number, h: number, start: number): boolean {
  const near = numbers.map((_, i) => around(w, h, i));
  const shown = numbers.map(() => HIDDEN);
  const mine = numbers.map(() => false);
  const safe = (i: number) => open(numbers, shown, w, h, i);
  safe(start);
  for (let go = true; go; ) {
    go = false;
    const facts = new Map<number, { cells: number[]; n: number }>();
    shown.forEach((v, i) => {
      if (v <= 0) return;
      const cells = near[i].filter((c) => shown[c] < 0 && !mine[c]);
      if (cells.length) facts.set(i, { cells, n: v - near[i].filter((c) => mine[c]).length });
    });
    const learn = (cells: number[], n: number) => {
      if (n === 0) cells.forEach(safe);
      else if (n === cells.length) cells.forEach((c) => (mine[c] = true));
      else return;
      go = true;
    };
    for (const f of facts.values()) learn(f.cells.filter((c) => shown[c] < 0 && !mine[c]), f.n - f.cells.filter((c) => mine[c]).length);
    if (go) continue;
    for (const [i, f] of facts) {
      for (const j of new Set(near[i].flatMap((c) => near[c]))) {
        const o = facts.get(j);
        if (!o || j === i || o.cells.length >= f.cells.length || !o.cells.every((c) => f.cells.includes(c))) continue;
        learn(f.cells.filter((c) => !o.cells.includes(c)), f.n - o.n);
        if (go) break;
      }
      if (go) break;
    }
  }
  return numbers.every((v, i) => v === MINE || shown[i] >= 0);
}
/** Ohne Zeitgrenze, damit derselbe Startwert bei allen dasselbe Feld ergibt */
const SERIES_TRIES = 60;
/** tries = feste Zahl an Versuchen statt der Zeitgrenze */
export function layMines(w: number, h: number, count: number, start: number, rng: Rng, tries?: number): number[] {
  const keep = new Set([start, ...around(w, h, start)]);
  let numbers: number[] = [];
  const until = Date.now() + 400;
  for (let k = 0; (tries ? k < tries : k < 300 && (k === 0 || Date.now() < until)); k++) {
    const mines = new Set(shuffle(range(w * h).filter((i) => !keep.has(i)), rng).slice(0, count));
    numbers = range(w * h).map((i) => (mines.has(i) ? MINE : around(w, h, i).filter((c) => mines.has(c)).length));
    if (solvable(numbers, w, h, start)) break;
  }
  return numbers;
}

export interface MinesState {
  w: number;
  h: number;
  mines: number;
  numbers: number[];
  coop: boolean;
  /** erlaubte Treffer, bis Schluss ist */
  lives: number;
  /** je Feld (gemeinsam: eines) */
  fields: { shown: number[]; hits: number[] }[];
  started: number;
  /** Zeit in ms, -1 = ausgeschieden, null = spielt noch */
  done: (number | null)[];
  log: LogEntry[];
}
const fieldOf = (s: MinesState, seat: number) => s.fields[s.coop ? 0 : seat];
const cleared = (s: MinesState, shown: number[]) => shown.filter((v, i) => v >= 0 && s.numbers[i] !== MINE).length;

const plain: GameEngine<MinesState> = {
  id: 'mines',
  min: 1,
  max: 8,
  bots: false,
  options: { size: ['small', 'medium', 'large'], mode: ['race', 'coop'], lives: [1, 3] },
  setup(n, o, rng, now, endless) {
    const [w, h, count] = SIZES[String(o.size)];
    const start = Math.floor(h / 2) * w + Math.floor(w / 2);
    const numbers = layMines(w, h, count, start, rng, endless ? SERIES_TRIES : undefined);
    const shown = numbers.map(() => HIDDEN);
    open(numbers, shown, w, h, start);
    const coop = o.mode === 'coop';
    return {
      w, h, mines: count, numbers, coop, lives: Number(o.lives), started: now, done: Array(n).fill(null), log: [],
      fields: range(coop ? 1 : n).map(() => ({ shown: [...shown], hits: [] })),
    };
  },
  active: (s) => range(s.done.length).filter((i) => s.done[i] === null),
  move(s, seat, m, _rng, now) {
    const f = fieldOf(s, seat);
    const finish = (time: number) => {
      if (s.coop) s.done = s.done.map((d) => d ?? time);
      else s.done[seat] = time;
    };
    if (m?.t === 'giveup') {
      s.done[seat] = -1;
      log(s, seat, 'gives up');
      return;
    }
    const i = index(m?.i, s.numbers.length);
    if (m.t === 'flag') {
      if (f.shown[i] >= 0) fail();
      f.shown[i] = f.shown[i] === FLAG ? HIDDEN : FLAG;
      return;
    }
    if (m.t !== 'open') fail();
    let cells = [i];
    if (f.shown[i] >= 0) {
      // Auf eine Zahl klicken: Stimmt die Zahl der Fahnen, werden die übrigen Nachbarn aufgedeckt
      const near = around(s.w, s.h, i);
      const marked = near.filter((c) => f.shown[c] === FLAG || (f.shown[c] === MINE && f.hits.includes(c))).length;
      cells = f.shown[i] > 0 && f.shown[i] !== MINE && marked === f.shown[i] ? near.filter((c) => f.shown[c] === HIDDEN) : [];
      if (!cells.length) return;
    } else if (f.shown[i] === FLAG) fail('Remove the flag first');
    for (const c of cells) {
      open(s.numbers, f.shown, s.w, s.h, c);
      if (s.numbers[c] === MINE) {
        f.hits.push(c);
        log(s, seat, 'hits a mine');
      }
    }
    if (f.hits.length >= s.lives) finish(-1);
    else if (cleared(s, f.shown) === s.numbers.length - s.mines) {
      finish(now - s.started);
      log(s, s.coop ? null : seat, s.coop ? 'Solved together!' : 'has cleared the field');
    }
  },
  view(s, seat) {
    const f = s.coop ? s.fields[0] : seat === null ? null : s.fields[seat];
    const over = s.done.every((d) => d !== null);
    const reveal = over || (seat !== null && s.done[seat] !== null);
    return {
      w: s.w, h: s.h, mines: s.mines, coop: s.coop, lives: s.lives, started: s.started, done: s.done, log: s.log,
      shown: f?.shown ?? s.numbers.map(() => HIDDEN), hits: f?.hits ?? [],
      answer: reveal ? s.numbers.flatMap((v, i) => (v === MINE ? [i] : [])) : null,
      open: s.numbers.length - s.mines, progress: s.done.map((_, p) => cleared(s, fieldOf(s, p).shown)),
      lost: s.done.map((_, p) => fieldOf(s, p).hits.length),
    };
  },
  result(s) {
    if (s.done.some((d) => d === null)) return null;
    const times = s.done.filter((d) => d! >= 0) as number[];
    if (!times.length) return { winners: [], reason: 'Nobody cleared the field' };
    const top = Math.min(...times);
    return { winners: range(s.done.length).filter((i) => s.done[i] === top), reason: 'Field cleared' };
  },
  auto: () => ({ t: 'giveup' }),
};
export const mines = withEndless(plain, { key: 'series', solved: (s) => s.done.some((d) => d !== null && d >= 0) });
