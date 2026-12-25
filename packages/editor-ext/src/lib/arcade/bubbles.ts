// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Seifenblasen": Kugeln nach oben schießen, ab drei gleichen platzen sie. Ein Schuss ist eine ganzzahlige
// Richtung; Bahn und neue Farben rechnen Browser und Server gleich.
import { arcadeRandom } from "./blocks";

export const BUBBLES_W = 11;
/** In dieser Reihe (von 0) darf nichts mehr liegen bleiben */
export const BUBBLES_ROWS = 13;
export const BUBBLE_R = 20;
export const BUBBLE_ROW_H = 34.64;
export const BUBBLES_PX = BUBBLES_W * BUBBLE_R * 2;
export const BUBBLES_PY = BUBBLE_R * 2 + BUBBLE_ROW_H * BUBBLES_ROWS + 24;
export const BUBBLE_START: [number, number] = [BUBBLES_PX / 2, BUBBLES_PY - BUBBLE_R];
/** Nach so vielen Schüssen ohne Treffer rutscht eine Reihe nach */
export const BUBBLE_MISSES = 5;
const LEVELS: Record<string, { rows: number; colors: number }> = { easy: { rows: 5, colors: 4 }, medium: { rows: 7, colors: 5 }, hard: { rows: 7, colors: 6 } };

export interface BubblesRun {
  /** Reihen von oben, je BUBBLES_W Felder; 0 = leer. In versetzten Reihen fehlt das letzte Feld. */
  rows: number[][];
  /** true = die oberste Reihe ist nach rechts versetzt */
  shift: boolean;
  now: number;
  next: number;
  misses: number;
  /** Züge (Schüsse und Tauschen) */
  n: number;
  shots: number;
  field: number;
  score: number;
  over: boolean;
}
/** [Richtung x, Richtung y] oder null = Kugeln tauschen */
export type BubbleStep = [number, number] | null;

const odd = (r: BubblesRun, y: number) => (y % 2 === 1) !== r.shift;
export const bubbleXY = (r: BubblesRun, x: number, y: number): [number, number] => [BUBBLE_R + x * BUBBLE_R * 2 + (odd(r, y) ? BUBBLE_R : 0), BUBBLE_R + y * BUBBLE_ROW_H];
const width = (r: BubblesRun, y: number) => BUBBLES_W - (odd(r, y) ? 1 : 0);
const present = (r: BubblesRun) => [...new Set(r.rows.flat().filter(Boolean))].sort((a, b) => a - b);

function draw(r: BubblesRun, seed: number): number {
  const c = present(r);
  return c.length ? c[arcadeRandom(seed + r.shots * 9973 + r.field * 131)(c.length)] : 1;
}
function fill(r: BubblesRun, seed: number, level: string) {
  const { rows, colors } = LEVELS[level] ?? LEVELS.medium;
  const rnd = arcadeRandom(seed + r.field * 65_537);
  r.shift = false;
  r.misses = 0;
  r.rows = [];
  for (let y = 0; y < rows; y++) {
    r.rows.push(Array(BUBBLES_W).fill(0));
    // Oft dieselbe Farbe wie links, damit Gruppen entstehen
    for (let x = 0; x < width(r, y); x++) r.rows[y][x] = x && rnd(5) < 2 ? r.rows[y][x - 1] : rnd(colors) + 1;
  }
}
export function newBubblesRun(seed: number, level: string): BubblesRun {
  const r: BubblesRun = { rows: [], shift: false, now: 0, next: 0, misses: 0, n: 0, shots: 0, field: 0, score: 0, over: false };
  fill(r, seed, level);
  r.now = draw(r, seed);
  r.next = draw(r, seed + 77);
  return r;
}
function around(r: BubblesRun, x: number, y: number): [number, number][] {
  const o = odd(r, y) ? 0 : -1;
  return ([[x - 1, y], [x + 1, y], [x + o, y - 1], [x + o + 1, y - 1], [x + o, y + 1], [x + o + 1, y + 1]] as [number, number][]).filter(
    ([a, b]) => b >= 0 && b < r.rows.length && a >= 0 && a < width(r, b),
  );
}
export interface BubblePath {
  path: [number, number][];
  /** Feld, in dem die Kugel liegen bleibt */
  x: number;
  y: number;
}
/** Bahn der Kugel; null = Richtung zeigt nicht nach oben */
export function bubblePath(r: BubblesRun, dx: number, dy: number): BubblePath | null {
  const len = Math.sqrt(dx * dx + dy * dy);
  if (!len || dy / len > -0.12) return null;
  let [x, y] = BUBBLE_START;
  let vx = (dx / len) * 6;
  const vy = (dy / len) * 6;
  const path: [number, number][] = [[x, y]];
  const near = (BUBBLE_R * 1.72) ** 2;
  for (;;) {
    x += vx;
    y += vy;
    if (x < BUBBLE_R) {
      x = 2 * BUBBLE_R - x;
      vx = -vx;
    } else if (x > BUBBLES_PX - BUBBLE_R) {
      x = 2 * (BUBBLES_PX - BUBBLE_R) - x;
      vx = -vx;
    }
    path.push([x, y]);
    const hit = y <= BUBBLE_R || r.rows.some((row, b) => row.some((c, a) => {
      if (!c) return false;
      const [px, py] = bubbleXY(r, a, b);
      return (px - x) ** 2 + (py - y) ** 2 < near;
    }));
    if (hit) break;
  }
  // Nächstes freies Feld, das oben hängt oder eine Nachbarin hat
  let best: BubblePath | null = null;
  let dist = Infinity;
  for (let b = 0; b <= r.rows.length; b++) {
    for (let a = 0; a < width(r, b); a++) {
      if (r.rows[b]?.[a]) continue;
      const [px, py] = bubbleXY(r, a, b);
      const d = (px - x) ** 2 + (py - y) ** 2;
      if (d >= dist) continue;
      const o = odd(r, b) ? 0 : -1;
      if (b && !r.rows[b - 1][a + o] && !r.rows[b - 1][a + o + 1] && !r.rows[b]?.[a - 1] && !r.rows[b]?.[a + 1]) continue;
      dist = d;
      best = { path, x: a, y: b };
    }
  }
  return best;
}
export interface BubbleResult {
  path: [number, number][];
  at: [number, number];
  color: number;
  /** geplatzt / heruntergefallen: x, y in Pixeln und Farbe */
  popped: [number, number, number][];
  dropped: [number, number, number][];
  /** neues Feld oder neue Reihe */
  pushed: boolean;
  cleared: boolean;
}
const flood = (r: BubblesRun, from: [number, number][], ok: (c: number) => boolean) => {
  const seen = new Set(from.map(([x, y]) => y * BUBBLES_W + x));
  const todo = [...from];
  while (todo.length) {
    const [x, y] = todo.pop()!;
    for (const [a, b] of around(r, x, y)) {
      const k = b * BUBBLES_W + a;
      if (seen.has(k) || !r.rows[b][a] || !ok(r.rows[b][a])) continue;
      seen.add(k);
      todo.push([a, b]);
    }
  }
  return seen;
};
/** Führt einen Zug aus; null = nicht erlaubt */
export function bubbleStep(r: BubblesRun, seed: number, level: string, fields: number, step: BubbleStep): BubbleResult | null {
  if (r.over) return null;
  const none = { path: [], at: [0, 0] as [number, number], color: 0, popped: [], dropped: [], pushed: false, cleared: false };
  if (!step) {
    if (r.now === r.next) return null;
    [r.now, r.next] = [r.next, r.now];
    r.n++;
    return none;
  }
  const p = bubblePath(r, step[0], step[1]);
  if (!p) return null;
  r.n++;
  r.shots++;
  const color = r.now;
  const at = bubbleXY(r, p.x, p.y);
  if (p.y === r.rows.length) r.rows.push(Array(BUBBLES_W).fill(0));
  r.rows[p.y][p.x] = color;
  const out: BubbleResult = { ...none, path: p.path, at, color, popped: [], dropped: [] };
  const take = (list: Iterable<number>, to: [number, number, number][]) => {
    for (const k of list) {
      const [x, y] = [k % BUBBLES_W, Math.floor(k / BUBBLES_W)];
      to.push([...bubbleXY(r, x, y), r.rows[y][x]]);
      r.rows[y][x] = 0;
    }
  };
  const same = flood(r, [[p.x, p.y]], (c) => c === color);
  if (same.size >= 3) {
    take(same, out.popped);
    const hold = flood(r, r.rows[0].flatMap((c, x): [number, number][] => (c ? [[x, 0]] : [])), () => true);
    take(r.rows.flatMap((row, y) => row.flatMap((c, x) => (c && !hold.has(y * BUBBLES_W + x) ? [y * BUBBLES_W + x] : []))), out.dropped);
    r.score += same.size * 10 + (same.size - 3) * 5 + out.dropped.length * 20;
  } else r.misses++;
  while (r.rows.length && r.rows[r.rows.length - 1].every((c) => !c)) r.rows.pop();
  if (!r.rows.length) {
    out.cleared = true;
    r.score += 250;
    r.field++;
    if (r.field >= fields) r.over = true;
    else fill(r, seed, level);
  } else if (r.misses >= BUBBLE_MISSES) {
    r.misses = 0;
    r.shift = !r.shift;
    const rnd = arcadeRandom(seed + r.shots * 40_503 + 5);
    const colors = present(r);
    r.rows.unshift(Array(BUBBLES_W).fill(0));
    for (let x = 0; x < width(r, 0); x++) r.rows[0][x] = colors[rnd(colors.length)];
    out.pushed = true;
  }
  if (r.rows.length > BUBBLES_ROWS - 1) r.over = true;
  if (!r.over) {
    const left = present(r);
    r.now = left.includes(r.next) ? r.next : draw(r, seed + 31);
    r.next = draw(r, seed);
  }
  return out;
}
