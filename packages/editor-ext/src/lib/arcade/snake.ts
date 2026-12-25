// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Schlange": alle auf einem Feld. Browser und Server rechnen dieselben Schritte; über das Netz gehen
// nur Richtungswechsel mit der Nummer des Schritts, in dem sie gelten. Der Server hält den Stand von
// vor einer Sekunde fest und lässt so lange auch verspätete Eingaben noch gelten.
import { arcadeRandom } from "./blocks";

export const SNAKE_W = 30;
export const SNAKE_H = 20;
/** So lange dürfen Eingaben unterwegs sein */
export const SNAKE_LATE_MS = 1000;
export type SnakeDir = 0 | 1 | 2 | 3;
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
/** Tempo in ms je Schritt: Anfang, schnellstes */
const SPEEDS: Record<string, [number, number]> = { slow: [210, 130], normal: [160, 90], fast: [115, 65] };
/** Alle so viele Schritte wird es 2 ms schneller */
const FASTER_EVERY = 25;
const GROW = 2;
export const SNAKE_POINTS = [10, 50, 5];

export interface Snake {
  /** Felder vom Kopf zum Schwanz */
  c: number[];
  d: SnakeDir;
  grow: number;
  alive: boolean;
  score: number;
  /** vom Computer gelenkt */
  bot: boolean;
}
export interface SnakeWorld {
  seed: number;
  tick: number;
  field: string;
  /** Wände am Rand: true = tödlich, false = gegenüber wieder herein */
  walls: boolean;
  speed: string;
  snakes: Snake[];
  /** k: 0 = Apfel, 1 = goldener Apfel, 2 = Rest einer Schlange */
  food: { p: number; k: number }[];
  /** Zähler für den Zufall */
  n: number;
}
export interface SnakeTurn {
  /** Schritt, zu dem abgebogen wird */
  k: number;
  s: number;
  d: SnakeDir;
}

const rect = (x: number, y: number, w: number, h: number) =>
  Array.from({ length: w * h }, (_, i) => (y + Math.floor(i / w)) * SNAKE_W + x + (i % w));
/** Hindernisse je Feld. Die Startreihen bleiben frei. */
export const SNAKE_FIELDS: Record<string, number[]> = {
  empty: [],
  stones: [...rect(7, 4, 2, 2), ...rect(21, 4, 2, 2), ...rect(14, 9, 2, 2), ...rect(7, 14, 2, 2), ...rect(21, 14, 2, 2)],
  rooms: [...rect(14, 0, 2, 6), ...rect(14, 14, 2, 6), ...rect(0, 10, 7, 1), ...rect(23, 10, 7, 1), ...rect(12, 10, 6, 1)],
  maze: [
    ...rect(4, 3, 9, 1), ...rect(17, 3, 9, 1), ...rect(4, 16, 9, 1), ...rect(17, 16, 9, 1), ...rect(4, 7, 1, 6), ...rect(25, 7, 1, 6),
    ...rect(9, 8, 1, 4), ...rect(20, 8, 1, 4),
  ],
};
const blockedOf = new Map(Object.entries(SNAKE_FIELDS).map(([k, v]) => [k, new Set(v)]));

/** Startplätze: Zeile, links oder rechts, Blick nach innen */
const STARTS: [number, number, SnakeDir][] = [[3, 2, 1], [SNAKE_W - 4, 17, 3], [SNAKE_W - 4, 2, 3], [3, 17, 1], [3, 6, 1], [SNAKE_W - 4, 13, 3], [SNAKE_W - 4, 6, 3], [3, 13, 1]];

export function newSnakeWorld(seed: number, players: number, bots: number, field: string, walls: boolean, speed: string): SnakeWorld {
  const w: SnakeWorld = { seed, tick: 0, field, walls, speed, food: [], n: 0, snakes: [] };
  for (let i = 0; i < Math.min(STARTS.length, players + bots); i++) {
    const [x, y, d] = STARTS[i];
    w.snakes.push({ c: [0, 1, 2].map((k) => y * SNAKE_W + x - DX[d] * k), d, grow: 0, alive: true, score: 0, bot: i >= players });
  }
  fill(w);
  return w;
}

/** Feld in Richtung d, -1 = Wand */
function next(w: SnakeWorld, p: number, d: number): number {
  let x = (p % SNAKE_W) + DX[d];
  let y = Math.floor(p / SNAKE_W) + DY[d];
  if (x < 0 || y < 0 || x >= SNAKE_W || y >= SNAKE_H) {
    if (w.walls) return -1;
    x = (x + SNAKE_W) % SNAKE_W;
    y = (y + SNAKE_H) % SNAKE_H;
  }
  const to = y * SNAKE_W + x;
  return blockedOf.get(w.field)?.has(to) ? -1 : to;
}
/** Legt Äpfel nach: immer einer mehr als halb so viele Schlangen, jeder achte ist golden. */
function fill(w: SnakeWorld) {
  const want = 1 + Math.ceil(w.snakes.filter((s) => s.alive).length / 2);
  for (let tries = 0; w.food.filter((f) => f.k < 2).length < want && tries < 40; tries++) {
    const p = arcadeRandom(w.seed + ++w.n * 7907)(SNAKE_W * SNAKE_H);
    if (blockedOf.get(w.field)?.has(p) || w.food.some((f) => f.p === p) || w.snakes.some((s) => s.alive && s.c.includes(p))) continue;
    w.food.push({ p, k: w.n % 8 === 0 ? 1 : 0 });
  }
}
/** Computer-Schlange: nächster Apfel, aber nicht in enge Ecken. Hängt nur vom Stand ab. */
function think(w: SnakeWorld, s: Snake, taken: Set<number>): SnakeDir {
  const head = s.c[0];
  let best = s.d;
  let top = -Infinity;
  for (const d of [s.d, (s.d + 1) % 4, (s.d + 3) % 4] as SnakeDir[]) {
    const p = next(w, head, d);
    if (p < 0 || taken.has(p)) continue;
    // Platz dahinter abschätzen
    const seen = new Set([p]);
    const todo = [p];
    while (todo.length && seen.size < 40) {
      const c = todo.shift()!;
      for (let e = 0; e < 4; e++) {
        const q = next(w, c, e);
        if (q >= 0 && !taken.has(q) && !seen.has(q)) {
          seen.add(q);
          todo.push(q);
        }
      }
    }
    const near = Math.min(99, ...w.food.map((f) => Math.abs((f.p % SNAKE_W) - (p % SNAKE_W)) + Math.abs(Math.floor(f.p / SNAKE_W) - Math.floor(p / SNAKE_W)) - (f.k === 1 ? 6 : 0)));
    // Ab und zu ein Umweg, sonst wären sie zu stark
    const luck = arcadeRandom(w.seed + w.tick * 31 + head * 7 + d)(6);
    const value = Math.min(seen.size, 40) * 4 - near - (luck === 0 ? 5 : 0);
    if (value > top) {
      top = value;
      best = d;
    }
  }
  return best;
}

/** Ein Schritt. turns: Platz -> neue Richtung */
export function stepSnakes(w: SnakeWorld, turns: Record<number, SnakeDir> = {}) {
  const taken = new Set(w.snakes.flatMap((s) => (s.alive ? s.c.slice(0, s.grow > 0 ? undefined : -1) : [])));
  const heads = w.snakes.map((s, i) => {
    if (!s.alive) return -1;
    const d = s.bot ? think(w, s, taken) : turns[i];
    if (d !== undefined && (d + 2) % 4 !== s.d) s.d = d;
    return next(w, s.c[0], s.d);
  });
  const dead = w.snakes.map((s, i) => s.alive && (heads[i] < 0 || taken.has(heads[i]) || heads.some((h, j) => j !== i && w.snakes[j].alive && h === heads[i])));
  w.tick++;
  w.snakes.forEach((s, i) => {
    if (!s.alive || dead[i]) return;
    s.c.unshift(heads[i]);
    const f = w.food.findIndex((x) => x.p === heads[i]);
    if (f >= 0) {
      const { k } = w.food[f];
      w.food.splice(f, 1);
      s.score += SNAKE_POINTS[k];
      s.grow += k === 2 ? 1 : GROW;
    }
    if (s.grow > 0) s.grow--;
    else s.c.pop();
  });
  w.snakes.forEach((s, i) => {
    if (!dead[i]) return;
    s.alive = false;
    // Jedes zweite Feld bleibt als Futter liegen, allein bliebe es sinnlos
    if (w.snakes.length > 1) for (let j = 1; j < s.c.length; j += 2) if (!w.food.some((f) => f.p === s.c[j])) w.food.push({ p: s.c[j], k: 2 });
  });
  fill(w);
}

/** Rechnet w bis zum Schritt „tick“ weiter. */
export function runSnakes(w: SnakeWorld, turns: SnakeTurn[], tick: number, stop?: (w: SnakeWorld) => boolean) {
  while (w.tick < tick && !stop?.(w)) {
    const now: Record<number, SnakeDir> = {};
    for (const t of turns) if (t.k === w.tick) now[t.s] = t.d;
    stepSnakes(w, now);
  }
}
export const copySnakes = (w: SnakeWorld): SnakeWorld => ({
  ...w, food: w.food.map((f) => ({ ...f })), snakes: w.snakes.map((s) => ({ ...s, c: [...s.c] })),
});

const wait = (speed: string, tick: number) => {
  const [first, fastest] = SPEEDS[speed] ?? SPEEDS.normal;
  return Math.max(fastest, first - 2 * Math.floor(tick / FASTER_EVERY));
};
/** Zeit in ms vom Start bis zum Schritt „tick“ */
export function snakeTime(speed: string, tick: number): number {
  let ms = 0;
  let k = 0;
  while (k < tick) {
    const step = wait(speed, k);
    const [, fastest] = SPEEDS[speed] ?? SPEEDS.normal;
    const n = step === fastest ? tick - k : Math.min(FASTER_EVERY, tick - k);
    ms += step * n;
    k += n;
  }
  return ms;
}
/** Wie viele Schritte sind nach ms vorbei? */
export function snakeTicks(speed: string, ms: number): number {
  let k = 0;
  let left = ms;
  for (;;) {
    const step = wait(speed, k);
    const [, fastest] = SPEEDS[speed] ?? SPEEDS.normal;
    if (step === fastest) return k + Math.max(0, Math.floor(left / step));
    if (left < step * FASTER_EVERY) return k + Math.max(0, Math.floor(left / step));
    left -= step * FASTER_EVERY;
    k += FASTER_EVERY;
  }
}
/** Runde zu Ende? Zu mehreren, sobald höchstens eine Schlange übrig ist, allein erst beim Unfall. */
export function snakesOver(w: SnakeWorld): boolean {
  const alive = w.snakes.filter((s) => s.alive);
  return !alive.some((s) => !s.bot) || (w.snakes.length > 1 && alive.length < 2) || w.tick >= SNAKE_MAX_TICKS;
}
/** Spätestens dann ist Schluss (gut fünf bis zehn Minuten) */
export const SNAKE_MAX_TICKS = 5000;
