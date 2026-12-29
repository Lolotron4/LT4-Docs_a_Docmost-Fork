// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Karten für "Vormarsch": aus einem Startwert erzeugt oder echte Umrisse (march-shapes). Dazu die Wege über das Wasser.
// Browser und Server müssen dieselbe Karte bekommen: nur Grundrechenarten und Math.sqrt, kein Math.random, Math.sin oder Math.pow.
import { arcadeRandom } from "./blocks";
import { MARCH_EUROPE, MARCH_WORLD, MarchShape } from "./march-shapes";

export const MARCH_KINDS = ["continent", "islands", "inland", "strait", "europe", "world"] as const;
export type MarchKind = (typeof MARCH_KINDS)[number];
export type MarchSize = "small" | "medium" | "large";
const SIZES: Record<MarchSize, [number, number]> = { small: [150, 96], medium: [210, 134], large: [280, 178] };
/** Gelände: Wasser, Ebene, Hügel, Gebirge */
export const TERRAIN = { water: 0, plain: 1, hill: 2, peak: 3 } as const;

export interface MarchMap {
  key: string;
  w: number;
  h: number;
  ground: Uint8Array;
  /** Zahl der Landfelder */
  land: number;
  /** Landfelder an befahrbarem Wasser */
  coast: number[];
  /** Nummer des Gewässers je Wasserfeld ab 1, 0 = Land oder kleiner See */
  sea: Uint8Array;
  /** Zwischenspeicher für Seewege; hängt nur von der Karte ab */
  fields: Map<number, Uint16Array>;
  routes: Map<number, number[]>;
}
const FAR = 65535;
const FIELDS = 32;
const ROUTES = 300;

/** Wertrauschen in mehreren Stufen, etwa 0 … 1 */
function noise(w: number, h: number, seed: number, cell: number, layers: number): Float64Array {
  const out = new Float64Array(w * h);
  let share = 0.5;
  for (let l = 0; l < layers; l++) {
    const step = Math.max(2, Math.round(cell / (1 << l)));
    const gw = Math.ceil(w / step) + 2;
    const rnd = arcadeRandom(seed + l * 977);
    const grid = Array.from({ length: gw * (Math.ceil(h / step) + 2) }, () => rnd(4096) / 4096);
    const soft = (v: number) => v * v * (3 - 2 * v);
    for (let y = 0; y < h; y++) {
      const gy = Math.floor(y / step);
      const fy = soft((y - gy * step) / step);
      for (let x = 0; x < w; x++) {
        const gx = Math.floor(x / step);
        const fx = soft((x - gx * step) / step);
        const i = gy * gw + gx;
        const top = grid[i] + (grid[i + 1] - grid[i]) * fx;
        const low = grid[i + gw] + (grid[i + gw + 1] - grid[i + gw]) * fx;
        out[y * w + x] += share * (top + (low - top) * fy);
      }
    }
    share /= 2;
  }
  return out;
}
/** Wert, über dem der Anteil share aller Zahlen liegt */
function above(list: Float64Array, share: number): number {
  const sorted = Float64Array.from(list).sort();
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * (1 - share)))];
}

/** Gebirge der echten Karten: Linien aus Längen- und Breitengraden, dann Breite in Grad */
const RANGES: [number, number, number, number, number][] = [
  [-128, 55, -115, 45, 4], [-115, 45, -106, 34, 4], [-106, 34, -98, 18, 3], [-79, 2, -76, -12, 3], [-76, -12, -68, -22, 4], [-68, -22, -71, -45, 3], [-82, 36, -74, 42, 2],
  [6.5, 45, 14, 47, 1.3], [-1.5, 43, 2.5, 42.5, 0.7], [18, 49, 25, 48, 0.8], [25, 48, 25.5, 45.5, 0.9], [15.5, 45, 21, 41, 0.9], [9.5, 44.3, 15.5, 40.5, 0.6], [6, 60, 9, 62, 1.2], [9, 62, 17, 68, 1.2],
  [-7, 32, 3, 36, 1.6], [38, 43.6, 48, 41, 1.2], [30, 37, 43, 38.5, 1.3], [59, 52, 60, 66, 1.6], [46, 36, 53, 29, 2], [70, 36, 78, 34, 4], [78, 32, 96, 28, 3.5], [80, 42, 96, 47, 3], [100, 52, 120, 56, 3], [130, 62, 145, 66, 4], [36, 12, 40, 7, 3],
  [27, -30, 30, -28, 2], [146, -37, 150, -30, 1.5], [137, 35, 139, 37, 1], [-5, 57, -4, 57.5, 0.8], [22.5, 42, 25, 42.5, 0.6],
];
/** Mercator-Höhe über eine Reihe statt Math.log(Math.tan()), damit überall dasselbe herauskommt */
const RAD = 0.017453292519943295;
function mercator(lat: number): number {
  // Integral von 1/cos in 200 Schritten, cos als Taylorreihe
  const steps = 200;
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    const a = ((i + 0.5) / steps) * lat * RAD;
    const q = a * a;
    sum += 1 / (1 - (q / 2) * (1 - (q / 12) * (1 - (q / 30) * (1 - (q / 56) * (1 - q / 90)))));
  }
  return (sum * lat * RAD) / steps;
}
function realMap(shape: MarchShape): Uint8Array {
  const { w, h, box, runs } = shape;
  const ground = new Uint8Array(w * h);
  let at = 0;
  let land = false;
  for (let i = 0; i < runs.length; land = !land) {
    const n = runs[i] === "-" ? parseInt(runs.slice(i + 1, i + 4), 36) : parseInt(runs[i], 36);
    i += runs[i] === "-" ? 4 : 1;
    if (land) ground.fill(TERRAIN.plain, at, at + n);
    at += n;
  }
  const k = w / (box[2] - box[0]);
  const [low, high] = [mercator(box[1]), mercator(box[3])];
  const spot = (lon: number, lat: number): [number, number] => [(lon - box[0]) * k, ((high - mercator(lat)) / (high - low)) * h];
  const rough = noise(w, h, 4711, 14, 3);
  const lines = RANGES.map(([a, b, c, d, wide]) => [...spot(a, b), ...spot(c, d), wide * k] as const);
  for (let i = 0; i < ground.length; i++) {
    if (!ground[i]) continue;
    const [x, y] = [i % w, Math.floor(i / w)];
    let best = 99;
    for (const [ax, ay, bx, by, wide] of lines) {
      const [dx, dy] = [bx - ax, by - ay];
      const f = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      const [px, py] = [x - ax - f * dx, y - ay - f * dy];
      best = Math.min(best, Math.sqrt(px * px + py * py) / wide);
    }
    const v = best * (0.5 + rough[i]);
    if (v < 0.7) ground[i] = TERRAIN.peak;
    else if (v < 1.5 || rough[i] > 0.6) ground[i] = TERRAIN.hill;
  }
  return ground;
}

const SHARE: Record<string, number> = { continent: 0.62, islands: 0.42, inland: 0.6, strait: 0.56 };
function drawnMap(seed: number, kind: MarchKind, w: number, h: number): Uint8Array {
  const ground = new Uint8Array(w * h);
  const shape = noise(w, h, seed, kind === "islands" ? 30 : 48, 5);
  const bend = noise(w, h, seed + 5000, 60, 2);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const [dx, dy] = [(2 * x) / w - 1, (2 * y) / h - 1];
      const far = Math.sqrt(dx * dx + dy * dy);
      // Am Kartenrand ist immer Meer
      const rim = Math.min(x, y, w - 1 - x, h - 1 - y);
      const edge = Math.max(0, 16 - rim) / 16;
      let v = shape[i] - edge * edge * 0.55;
      if (kind === "continent") v -= far * far * 0.28;
      if (kind === "inland") v += far < 0.5 ? (far - 0.5) * 1.1 : (0.5 - far) * 0.25;
      if (kind === "strait") {
        const gap = Math.abs(dx + (bend[i] - 0.4) * 1.1);
        v -= (gap < 0.22 ? (0.22 - gap) * 2.6 : 0) + far * far * 0.18;
      }
      shape[i] = v;
    }
  }
  const sea = above(shape, SHARE[kind]);
  const ridge = noise(w, h, seed + 9000, 26, 4);
  for (let i = 0; i < ridge.length; i++) ridge[i] = 1 - Math.abs(ridge[i] - 0.47) * 4 + (shape[i] - sea) * 0.8;
  const [peak, hill] = [above(ridge, 0.09), above(ridge, 0.27)];
  for (let i = 0; i < ground.length; i++) ground[i] = shape[i] <= sea ? 0 : ridge[i] > peak ? TERRAIN.peak : ridge[i] > hill ? TERRAIN.hill : TERRAIN.plain;
  return ground;
}

/** Ruft fn für die bis zu vier Nachbarfelder auf */
export function marchAround(m: { w: number; h: number }, c: number, fn: (n: number) => void) {
  const x = c % m.w;
  if (x + 1 < m.w) fn(c + 1);
  if (x) fn(c - 1);
  if (c + m.w < m.w * m.h) fn(c + m.w);
  if (c >= m.w) fn(c - m.w);
}
/** Zusammenhängende Felder, für die same gilt */
export function marchAreas(m: { w: number; h: number }, same: (a: number, b: number) => boolean, use: (c: number) => boolean): number[][] {
  const seen = new Uint8Array(m.w * m.h);
  const out: number[][] = [];
  for (let c = 0; c < seen.length; c++) {
    if (seen[c] || !use(c)) continue;
    const list = [c];
    seen[c] = 1;
    for (let i = 0; i < list.length; i++) {
      const at = list[i];
      marchAround(m, at, (n) => {
        if (!seen[n] && use(n) && same(at, n)) {
          seen[n] = 1;
          list.push(n);
        }
      });
    }
    out.push(list);
  }
  return out;
}

function makeMap(key: string, seed: number, kind: MarchKind, size: MarchSize): MarchMap {
  const real = kind === "europe" ? MARCH_EUROPE : kind === "world" ? MARCH_WORLD : null;
  const [w, h] = real ? [real.w, real.h] : SIZES[size];
  const ground = real ? realMap(real) : drawnMap(seed, kind, w, h);
  const m: MarchMap = { key, w, h, ground, land: 0, coast: [], sea: new Uint8Array(w * h), fields: new Map(), routes: new Map() };
  const all = () => true;
  // Winzige Inseln und Pfützen stören nur
  for (const area of marchAreas(m, (a, b) => !ground[a] === !ground[b], all)) {
    if (ground[area[0]] ? area.length < (real ? 5 : 30) : area.length < 14) for (const c of area) ground[c] = ground[c] ? TERRAIN.water : TERRAIN.plain;
  }
  let number = 0;
  for (const area of marchAreas(m, all, (c) => !ground[c])) {
    if (area.length < 120 || number >= 250) continue;
    number++;
    for (const c of area) m.sea[c] = number;
  }
  for (let c = 0; c < ground.length; c++) {
    if (!ground[c]) continue;
    m.land++;
    let wet = false;
    marchAround(m, c, (n) => (wet ||= m.sea[n] > 0));
    if (wet) m.coast.push(c);
  }
  return m;
}
const made = new Map<string, MarchMap>();
export function marchMap(seed: number, kind: MarchKind, size: MarchSize): MarchMap {
  const key = kind === "europe" || kind === "world" ? kind : `${kind}-${size}-${seed}`;
  let m = made.get(key);
  if (!m) {
    m = makeMap(key, seed, kind, size);
    if (made.size >= 8) made.delete(made.keys().next().value!);
    made.set(key, m);
  }
  return m;
}

/** Entfernung über das Wasser bis zum Feld goal, 65535 = nicht erreichbar. Schräg geht es nicht über Ecken von Land. */
export function seaField(m: MarchMap, goal: number): Uint16Array {
  const old = m.fields.get(goal);
  if (old) return old;
  const { w, h, sea } = m;
  const out = new Uint16Array(w * h).fill(FAR);
  const list = new Int32Array(w * h);
  let end = 0;
  if (sea[goal]) {
    out[goal] = 0;
    list[end++] = goal;
  }
  for (let i = 0; i < end; i++) {
    const c = list[i];
    const x = c % w;
    const next = out[c] + 1;
    const go = (n: number) => {
      if (sea[n] && out[n] === FAR) {
        out[n] = next;
        list[end++] = n;
      }
    };
    const [r, l, d, u] = [x + 1 < w, x > 0, c + w < sea.length, c >= w];
    if (r) go(c + 1);
    if (l) go(c - 1);
    if (d) go(c + w);
    if (u) go(c - w);
    if (r && d && sea[c + 1] && sea[c + w]) go(c + w + 1);
    if (l && d && sea[c - 1] && sea[c + w]) go(c + w - 1);
    if (r && u && sea[c + 1] && sea[c - w]) go(c - w + 1);
    if (l && u && sea[c - 1] && sea[c - w]) go(c - w - 1);
  }
  if (m.fields.size >= FIELDS) m.fields.delete(m.fields.keys().next().value!);
  m.fields.set(goal, out);
  return out;
}
export const seaReach = (field: Uint16Array, c: number) => field[c] < FAR;
/** Weg über das Wasser von a nach b samt beider Felder, leer = kein Weg */
export function seaRoute(m: MarchMap, a: number, b: number): number[] {
  const key = a * m.w * m.h + b;
  const old = m.routes.get(key);
  if (old) return old;
  const field = seaField(m, b);
  const { w } = m;
  const out: number[] = [];
  if (m.sea[a] && field[a] < FAR) {
    const [bx, by] = [b % w, Math.floor(b / w)];
    let at = a;
    out.push(at);
    while (at !== b) {
      const x = at % w;
      const y = Math.floor(at / w);
      let best = -1;
      let near = Infinity;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dy) || x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= m.h) continue;
          const n = at + dy * w + dx;
          if (field[n] !== field[at] - 1 || (dx && dy && (!m.sea[at + dx] || !m.sea[at + dy * w]))) continue;
          // Von gleich langen Wegen den, der am geradesten aufs Ziel zuläuft
          const far = (x + dx - bx) * (x + dx - bx) + (y + dy - by) * (y + dy - by);
          if (far < near) [best, near] = [n, far];
        }
      }
      if (best < 0) return [];
      at = best;
      out.push(at);
    }
  }
  if (m.routes.size >= ROUTES) m.routes.delete(m.routes.keys().next().value!);
  m.routes.set(key, out);
  return out;
}
