// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Runenwerkstatt": ein Raum voller Gegner in festen Schritten. Der Browser spielt ihn und merkt sich nur
// die Eingaben, der Server spielt sie nach. Gemeinsam gespielt rechnen alle Browser und der Server
// dieselben Schritte. Darum gibt es hier nur + - * / und Wurzel, Winkel stehen in einer gerundeten Tabelle.
import { BOSSES, FOES, REGION_ROOMS, RuneBook, runeBook, RuneSpec, Wand, WANDS } from "./runes-data";

export const RUNES_HZ = 30;
export const RUNES_W = 960;
export const RUNES_H = 600;
export const RUNE_TILE = 40;
const COLS = RUNES_W / RUNE_TILE;
const ROWS = RUNES_H / RUNE_TILE;
const MAGE_R = 13;
const SPEED = 5.4;
const DASH = { ticks: 7, speed: 15, cool: 40 };
/** Danach zehrt die Dunkelheit an allen, und irgendwann ist Schluss */
export const RUNES_DARK = 150 * RUNES_HZ;
const RUNES_END = 300 * RUNES_HZ;
const CLEAR_TICKS = 34;
const MAX_SHOTS = 220;
const MAX_BADS = 260;
export const RUNE_AUTO = 64;

const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
const r2 = (v: number) => Math.round(v * 100) / 100;
/** Richtungen 0–255, 0 = rechts, im Uhrzeigersinn */
const COS = Array.from({ length: 256 }, (_, i) => r6(Math.cos((i * Math.PI) / 128)));
const SIN = Array.from({ length: 256 }, (_, i) => r6(Math.sin((i * Math.PI) / 128)));
export const runeDir = (i: number): [number, number] => [COS[((Math.round(i) % 256) + 256) % 256], SIN[((Math.round(i) % 256) + 256) % 256]];
/** Nächste der 256 Richtungen zu einem Vektor */
export function runeAngle(x: number, y: number): number {
  let best = 0;
  let top = -Infinity;
  for (let i = 0; i < 256; i += 16) if (COS[i] * x + SIN[i] * y > top) [top, best] = [COS[i] * x + SIN[i] * y, i];
  for (const s of [8, 4, 2, 1]) for (const i of [best - s, best + s]) {
    const j = (i + 256) % 256;
    if (COS[j] * x + SIN[j] * y > top) [top, best] = [COS[j] * x + SIN[j] * y, j];
  }
  return best;
}

export interface RuneWand extends Wand {
  mana: number;
  /** nächster Zauber der Runde und Pause bis dahin */
  at: number;
  wait: number;
}
export interface RuneMage {
  x: number;
  y: number;
  hp: number;
  max: number;
  /** Eingabe, die gerade gilt */
  i: number;
  /** Blickrichtung 0–255 */
  a: number;
  held: number;
  wands: RuneWand[];
  relics: string[];
  inv: number;
  dash: number;
  cool: number;
  dx: number;
  dy: number;
  /** Schutzschild bereit ab diesem Schritt */
  shell: number;
  casts: number;
  down: boolean;
  /** Schritte, die jemand schon beim Aufhelfen steht */
  rise: number;
  feather: boolean;
  gone: boolean;
}
export interface RuneFoe {
  id: number;
  k: string;
  x: number;
  y: number;
  hp: number;
  max: number;
  /** Zustand und Zeit darin */
  s: number;
  t: number;
  ax: number;
  ay: number;
  kx: number;
  ky: number;
  burn: number;
  burnT: number;
  slow: number;
  venom: number;
  venomT: number;
  elite?: boolean;
}
export interface RuneShot {
  o: number;
  /** Stab und Nummer des Geschosses darin */
  w: number;
  i: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  l: number;
  t: number;
  p: number;
  b: number;
  m: number;
  /** 0 = ganz, 1 = Splitter, 2 = vom Wächter verschossen */
  q: number;
  /** schon getroffene Gegner */
  h: number[];
  /** Ladung schon freigesetzt */
  z?: boolean;
  /** kreist um diese Stelle statt um die Person */
  c?: [number, number];
}
export interface RuneBad { x: number; y: number; vx: number; vy: number; l: number; r: number; d: number }
export interface RuneZone { x: number; y: number; r: number; at: number; d: number }
export interface RuneBorn { k: string; x: number; y: number; at: number; elite?: boolean }
/** Für die Anzeige: Art, Ort, Zahl, Text */
export type RuneEvent = [kind: string, x: number, y: number, n?: number, k?: string];

export interface RuneRoomSetup {
  seed: number;
  /** Raum ab 1 */
  depth: number;
  kind: "fight" | "elite" | "boss" | "test";
  level: string;
  mages: { hp: number; max: number; wands: Wand[]; relics: string[]; gone?: boolean }[];
}
export interface RuneWorld {
  tick: number;
  rnd: number;
  id: number;
  depth: number;
  kind: RuneRoomSetup["kind"];
  level: string;
  layout: number;
  mages: RuneMage[];
  foes: RuneFoe[];
  shots: RuneShot[];
  bads: RuneBad[];
  zones: RuneZone[];
  born: RuneBorn[];
  hearts: { x: number; y: number; l: number }[];
  waves: string[][];
  wave: number;
  clear: number;
  /** 1 = geschafft, 2 = verloren */
  over: number;
  gold: number;
  kills: number;
  dealt: number;
  ev: RuneEvent[];
}

/** Eingabe als Zahl: Bewegung 0–16 (0 = stehen, 1 = rechts, im Uhrzeigersinn), Ziel 0–63 oder 64 = selbst zielen */
export interface RuneKeys { move: number; fire: boolean; dash: boolean; wand: number; aim: number }
export const packRunes = (k: RuneKeys): number => k.move + (k.fire ? 32 : 0) + (k.dash ? 64 : 0) + k.wand * 128 + k.aim * 512;
export const unpackRunes = (i: number): RuneKeys => ({ move: i & 31, fire: !!(i & 32), dash: !!(i & 64), wand: (i >> 7) & 3, aim: i >> 9 });
export const validRuneInput = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < 65 * 512 && ((i as number) & 31) <= 16 && (((i as number) >> 7) & 3) < 3;

// ---------------------------------------------------------------- Räume
type Rect = [number, number, number, number];
/** Hindernisse in Feldern (24 × 15). Links in der Mitte kommen die Spielenden herein. */
const LAYOUTS: Rect[][] = [
  [[6, 3, 2, 2], [16, 3, 2, 2], [6, 10, 2, 2], [16, 10, 2, 2], [11, 6, 2, 3]],
  [[8, 0, 1, 5], [8, 10, 1, 5], [15, 0, 1, 5], [15, 10, 1, 5]],
  [[5, 4, 5, 1], [14, 4, 5, 1], [5, 10, 5, 1], [14, 10, 5, 1]],
  [[7, 3, 1, 3], [7, 9, 1, 3], [11, 7, 2, 1], [16, 3, 1, 3], [16, 9, 1, 3]],
  [[10, 3, 4, 1], [10, 11, 4, 1], [6, 6, 1, 3], [17, 6, 1, 3]],
  [[5, 2, 1, 1], [9, 4, 1, 1], [13, 2, 1, 1], [18, 4, 1, 1], [7, 11, 1, 1], [12, 10, 1, 1], [16, 12, 1, 1], [20, 9, 1, 1], [14, 7, 1, 1]],
  [[7, 5, 3, 1], [7, 5, 1, 2], [14, 5, 3, 1], [16, 5, 1, 2], [7, 9, 3, 1], [7, 8, 1, 2], [14, 9, 3, 1], [16, 8, 1, 2]],
  [[9, 2, 1, 7], [14, 6, 1, 7]],
];
const BOSS_LAYOUT: Rect[] = [[5, 3, 1, 2], [18, 3, 1, 2], [5, 10, 1, 2], [18, 10, 1, 2]];
const SPIKES: Rect[][] = [
  [[11, 3, 2, 1], [11, 11, 2, 1]], [[11, 6, 2, 3]], [[11, 6, 2, 3]], [[11, 4, 2, 1], [11, 10, 2, 1]], [[11, 6, 2, 3]], [[10, 7, 2, 1], [17, 7, 2, 1]], [[11, 6, 2, 3]], [[11, 4, 2, 2], [11, 9, 2, 2]],
];
const EMPTY: Rect[] = [];
export const runeRegion = (depth: number) => Math.floor((Math.max(1, depth) - 1) / REGION_ROOMS);
export const runeRects = (layout: number): Rect[] => (layout === -1 ? BOSS_LAYOUT : layout < 0 ? EMPTY : LAYOUTS[layout]);
export const runeSpikes = (w: { layout: number; depth: number }): Rect[] => (w.layout >= 0 && runeRegion(w.depth) % 3 > 0 ? SPIKES[w.layout] : EMPTY);
/** 0 = eingefahren, 1 = kündigt sich an, 2 = ausgefahren */
export const spikeState = (tick: number) => (tick % 130 < 80 ? 0 : tick % 130 < 100 ? 1 : 2);
const grids = new Map<number, Uint8Array>();
function gridOf(layout: number): Uint8Array {
  let g = grids.get(layout);
  if (!g) {
    g = new Uint8Array(COLS * ROWS);
    for (const [x, y, w, h] of runeRects(layout)) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g[j * COLS + i] = 1;
    grids.set(layout, g);
  }
  return g;
}
const solid = (g: Uint8Array, x: number, y: number) =>
  x < 0 || y < 0 || x >= RUNES_W || y >= RUNES_H || g[Math.floor(y / RUNE_TILE) * COLS + Math.floor(x / RUNE_TILE)] === 1;
const blocked = (g: Uint8Array, x: number, y: number, r: number) =>
  solid(g, x - r, y - r) || solid(g, x + r, y - r) || solid(g, x - r, y + r) || solid(g, x + r, y + r) || solid(g, x, y);

// ---------------------------------------------------------------- Zufall und Hilfen
/** Zufall aus dem Stand der Welt: überall dieselbe Folge */
function rnd(w: { rnd: number }, n: number): number {
  w.rnd = (w.rnd + 0x6d2b79f5) | 0;
  let t = Math.imul(w.rnd ^ (w.rnd >>> 15), 1 | w.rnd);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
}
const len = (x: number, y: number) => Math.sqrt(x * x + y * y);
const book = new WeakMap<RuneWand, RuneBook>();
function bookOf(m: RuneMage, k: number): RuneBook {
  const wand = m.wands[k];
  let b = book.get(wand);
  if (!b) book.set(wand, (b = runeBook(wand, m.relics)));
  return b;
}
export const runeBookOf = bookOf;
export const specOfShot = (w: RuneWorld, s: RuneShot): RuneSpec => bookOf(w.mages[s.o], s.w).specs[s.i];
const LEVEL: Record<string, { hp: number; dmg: number; n: number }> = { easy: { hp: 0.55, dmg: 0.4, n: 0.8 }, medium: { hp: 1, dmg: 0.85, n: 1 }, hard: { hp: 1.3, dmg: 1.2, n: 1.2 } };
/** Wer ausgestiegen ist, zählt für die Stärke der Gegner nicht mehr */
const crew = (w: RuneWorld) => Math.max(1, w.mages.filter((m) => !m.gone).length);
const foeHp = (w: RuneWorld) => {
  const d = w.depth - 1;
  return LEVEL[w.level].hp * (1 + 0.1 * d + 0.014 * d * d) * (1 + 0.55 * (crew(w) - 1));
};
const foeDmg = (w: RuneWorld) => LEVEL[w.level].dmg * (1 + 0.035 * (w.depth - 1));

// ---------------------------------------------------------------- Aufbau
function planWaves(w: RuneWorld): string[][] {
  const boss = BOSSES[runeRegion(w.depth) % BOSSES.length];
  if (w.kind === "boss") return [[boss]];
  // Klecks und Motte stehen vorn: Sie füllen auf, wenn für andere kein Platz mehr ist
  const pool = Object.entries(FOES).filter(([, f]) => f.cost && f.from <= w.depth);
  const count = w.depth < 2 ? 2 : w.depth < 8 ? 3 : 4;
  const budget = (8 + 1.3 * Math.min(w.depth, 25)) * LEVEL[w.level].n * (1 + 0.35 * (crew(w) - 1)) * (w.kind === "elite" ? 0.8 : 1);
  return Array.from({ length: count }, (_, i) => {
    const out: string[] = [];
    let left = budget * (0.8 + 0.2 * i);
    // Je Welle nur drei Sorten, damit jede ein Gesicht hat
    const kinds = [0, 1, 2].map(() => pool[rnd(w, pool.length)]);
    const still = { totem: 2, lantern: 1, hexer: 2 } as Record<string, number>;
    while (left >= 2 && out.length < 14) {
      let [k, f] = kinds[rnd(w, 3)];
      if (f.cost > left || out.filter((x) => x === k).length >= (still[k] ?? 14)) [k, f] = pool[rnd(w, 2)];
      out.push(k);
      left -= f.cost;
    }
    if (w.kind === "elite" && i === count - 1) out.unshift("!");
    return out;
  });
}
export function newRuneRoom(s: RuneRoomSetup): RuneWorld {
  const w: RuneWorld = {
    tick: 0, rnd: (s.seed + s.depth * 7919) | 0, id: 1, depth: s.depth, kind: s.kind, level: s.level, layout: s.kind === "boss" ? -1 : s.kind === "test" ? -2 : 0,
    mages: s.mages.map((m, i) => ({
      x: 70 + (i % 2) * 40, y: RUNES_H / 2 + (s.mages.length > 1 ? (i - (s.mages.length - 1) / 2) * 46 : 0), hp: m.hp, max: m.max, i: 0, a: 0, held: 0,
      wands: m.wands.map((x) => ({ ...x, s: [...x.s], mana: runeBook(x, m.relics).mana, at: 0, wait: 0 })), relics: [...m.relics],
      inv: 0, dash: 0, cool: 0, dx: 0, dy: 0, shell: 0, casts: 0, down: !!m.gone, rise: 0, feather: m.relics.includes("feather"), gone: !!m.gone,
    })),
    foes: [], shots: [], bads: [], zones: [], born: [], hearts: [], waves: [], wave: 0, clear: 0, over: 0, gold: 0, kills: 0, dealt: 0, ev: [],
  };
  if (s.kind === "test") {
    w.mages.forEach((m) => (m.x = 260));
    [[620, 300], [710, 230], [710, 370]].forEach(([x, y]) => addFoe(w, "dummy", x, y));
    return w;
  }
  if (s.kind !== "boss") w.layout = rnd(w, LAYOUTS.length);
  w.waves = planWaves(w);
  return w;
}
export const copyRunes = (w: RuneWorld): RuneWorld => ({
  ...w,
  mages: w.mages.map((m) => ({ ...m, wands: m.wands.map((x) => ({ ...x })) })),
  foes: w.foes.map((f) => ({ ...f })), shots: w.shots.map((s) => ({ ...s, h: [...s.h] })), bads: w.bads.map((b) => ({ ...b })),
  zones: w.zones.map((z) => ({ ...z })), born: w.born.map((b) => ({ ...b })), hearts: w.hearts.map((h) => ({ ...h })), ev: [],
});
function addFoe(w: RuneWorld, k: string, x: number, y: number, elite = false): RuneFoe {
  const f = FOES[k];
  const hp = f.ai === "dummy" ? f.hp : Math.round(f.hp * foeHp(w) * (elite ? 4 : 1));
  // Wer in einer Mauer erschiene, rückt an den nächsten freien Platz: dort träfe ihn sonst nichts
  const g = gridOf(w.layout);
  const from = [x, y];
  for (let n = 0; f.ai !== "dummy" && n < 160 && blocked(g, x, y, sizeOf({ k, elite }) * 0.8 + 1); n++) {
    const [c, s] = runeDir(n * 32 + Math.floor(n / 8) * 16);
    [x, y] = [r2(from[0] + c * 8 * (1 + Math.floor(n / 8))), r2(from[1] + s * 8 * (1 + Math.floor(n / 8)))];
  }
  const foe: RuneFoe = { id: w.id++, k, x, y, hp, max: hp, s: 0, t: rnd(w, 20), ax: 0, ay: 0, kx: 0, ky: 0, burn: 0, burnT: 0, slow: 0, venom: 0, venomT: 0, ...(elite ? { elite } : {}) };
  w.foes.push(foe);
  return foe;
}
const sizeOf = (f: { k: string; elite?: boolean }) => FOES[f.k].size * (f.elite ? 1.45 : 1);
export const runeFoeSize = sizeOf;
/** Freier Platz mit Abstand zu allen Spielenden */
function freeSpot(w: RuneWorld, r: number, away = 210): [number, number] {
  const g = gridOf(w.layout);
  let best: [number, number] = [RUNES_W - 100, RUNES_H / 2];
  for (let k = 0; k < 30; k++) {
    const [x, y] = [50 + rnd(w, RUNES_W - 100), 50 + rnd(w, RUNES_H - 100)];
    if (blocked(g, x, y, r + 4)) continue;
    best = [x, y];
    if (w.mages.every((m) => m.down || len(m.x - x, m.y - y) > away)) break;
  }
  return best;
}
function nextWave(w: RuneWorld) {
  const elite = w.waves[w.wave][0] === "!";
  const list = w.waves[w.wave++].slice(elite ? 1 : 0);
  list.forEach((k, i) => {
    const [x, y] = FOES[k].boss ? [RUNES_W * 0.72, RUNES_H / 2] : freeSpot(w, 26);
    w.born.push({ k, x, y, at: w.tick + (FOES[k].boss ? 45 : 26 + i * 3), ...(elite && i === 0 ? { elite: true } : {}) });
  });
  w.ev.push(["wave", 0, 0, w.wave]);
}

// ---------------------------------------------------------------- Treffer
const up = (w: RuneWorld) => w.mages.filter((m) => !m.down && !m.gone);
function hurtMage(w: RuneWorld, m: RuneMage, dmg: number, dark = false) {
  if (m.down || m.gone || w.clear || w.kind === "test" || (!dark && (m.inv > 0 || m.dash > 0))) return;
  if (!dark && m.relics.includes("shell") && w.tick >= m.shell) {
    m.shell = w.tick + 12 * RUNES_HZ;
    m.inv = 18;
    w.ev.push(["shell", m.x, m.y]);
    return;
  }
  const d = Math.max(1, Math.round(dmg * foeDmg(w) * (m.relics.includes("crown") ? 1.15 : 1)));
  m.hp = r2(m.hp - d);
  if (!dark) m.inv = 28;
  w.ev.push(["hurt", m.x, m.y, d]);
  if (m.hp > 0) return;
  if (m.feather) {
    m.feather = false;
    m.hp = Math.round(m.max * 0.4);
    m.inv = 60;
    w.bads = [];
    w.ev.push(["rise", m.x, m.y]);
    return;
  }
  m.hp = 0;
  m.down = true;
  m.rise = 0;
  w.ev.push(["down", m.x, m.y]);
}
export function leaveRunes(w: RuneWorld, seat: number) {
  Object.assign(w.mages[seat], { gone: true, down: true, hp: 0 });
}
function kill(w: RuneWorld, f: RuneFoe) {
  const info = FOES[f.k];
  f.hp = 0;
  w.kills++;
  w.gold += info.boss ? 40 : f.elite ? 14 : info.cost < 99 ? Math.ceil(info.cost / 2) : 0;
  w.ev.push([info.boss ? "bossdead" : "dead", f.x, f.y, sizeOf(f), f.k]);
  if (info.boss) {
    // Mit dem Boss verschwindet sein Gefolge
    w.foes.forEach((o) => (o.hp = 0));
    w.born = [];
    w.bads = [];
    w.zones = [];
  } else if (rnd(w, 100) < (f.elite ? 100 : 7)) w.hearts.push({ x: f.x, y: f.y, l: 420 });
  if (f.k === "blob" && w.depth >= 3) for (const d of [-12, 12]) addFoe(w, "droplet", f.x + d, f.y);
}
function strike(w: RuneWorld, f: RuneFoe, dmg: number, x: number, y: number, crit = false) {
  if (f.hp <= 0) return;
  const d = Math.max(1, Math.round((dmg - (FOES[f.k].armor ?? 0)) * 10) / 10);
  f.hp = r2(f.hp - d);
  w.dealt += d;
  w.ev.push([crit ? "crit" : "hit", x, y, d]);
  if (f.k === "dummy") f.hp = f.max;
  else if (f.hp <= 0) kill(w, f);
}
function hitFoe(w: RuneWorld, f: RuneFoe, s: RuneShot, spec: RuneSpec, dmg: number, dx: number, dy: number) {
  const crit = spec.crit > 0 && rnd(w, 100) < spec.crit;
  const d = dmg * (crit ? 2.5 : 1);
  strike(w, f, d, f.x, f.y - sizeOf(f), crit);
  if (spec.burn) {
    f.burn = Math.max(f.burn, spec.burn);
    f.burnT = 80;
  }
  if (spec.slow) f.slow = Math.max(f.slow, spec.slow);
  if (spec.venom) {
    f.venom = Math.min(12, f.venom + spec.venom);
    f.venomT = 120;
  }
  if (!FOES[f.k].boss && FOES[f.k].speed) {
    f.kx += (dx * spec.knock) / (f.elite ? 3 : 1);
    f.ky += (dy * spec.knock) / (f.elite ? 3 : 1);
  }
  if (spec.leech) {
    const m = w.mages[s.o];
    if (!m.down) m.hp = r2(Math.min(m.max, m.hp + Math.min(1.5, d * 0.006 * spec.leech)));
  }
  if (spec.chain && s.q !== 1) {
    let from = f;
    const seen = [f.id];
    for (let k = 0; k < spec.chain; k++) {
      const next = nearest(w.foes.filter((o) => o.hp > 0 && !seen.includes(o.id)), from.x, from.y, 150);
      if (!next) break;
      seen.push(next.id);
      w.ev.push(["arc", from.x, from.y, runeAngle(next.x - from.x, next.y - from.y) + 1000 * Math.round(len(next.x - from.x, next.y - from.y))]);
      strike(w, next, d * 0.45, next.x, next.y - sizeOf(next));
      from = next;
    }
  }
}
function nearest<T extends { x: number; y: number }>(list: T[], x: number, y: number, far = Infinity): T | null {
  let best: T | null = null;
  let top = far;
  for (const o of list) {
    const d = len(o.x - x, o.y - y);
    if (d < top) [top, best] = [d, o];
  }
  return best;
}
function explode(w: RuneWorld, s: RuneShot, spec: RuneSpec, radius: number, dmg: number) {
  w.ev.push(["boom", s.x, s.y, radius, spec.r]);
  for (const f of w.foes) {
    const d = len(f.x - s.x, f.y - s.y);
    if (f.hp > 0 && d < radius + sizeOf(f)) hitFoe(w, f, s, spec, dmg, d ? (f.x - s.x) / d : 0, d ? (f.y - s.y) / d : 0);
  }
}

// ---------------------------------------------------------------- Zaubern
function release(w: RuneWorld, o: number, k: number, i: number, x: number, y: number, dir: number, mult: number, own: boolean) {
  const m = w.mages[o];
  const spec = bookOf(m, k).specs[i];
  if (!spec) return;
  const g = gridOf(w.layout);
  const shot = (sx: number, sy: number, vx: number, vy: number, extra: Partial<RuneShot> = {}) => {
    if (w.shots.length < MAX_SHOTS) w.shots.push({ o, w: k, i, x: r2(sx), y: r2(sy), vx: r2(vx), vy: r2(vy), l: spec.life, t: 0, p: spec.pierce, b: spec.bounce, m: mult, q: 0, h: [], ...extra });
  };
  for (let n = 0; n < spec.count; n++) {
    const off = spec.r === "blades" ? (256 * n) / spec.count : spec.fan * (n - (spec.count - 1) / 2);
    const a = dir + off;
    const [c, s] = runeDir(a);
    switch (spec.r) {
      case "blades":
        shot(x, y, (a + 512) % 256, 0, own ? {} : { c: [r2(x), r2(y)] });
        break;
      case "trap":
      case "sentry": {
        const d = own ? 34 + n * 12 : n * 20;
        const [px, py] = solid(g, x + c * d, y + s * d) ? [x, y] : [x + c * d, y + s * d];
        shot(px, py, c, s);
        break;
      }
      case "star": {
        // Dorthin, wo ungefähr in Zielrichtung der nächste Gegner steht
        const t = own ? nearest(w.foes.filter((f) => f.hp > 0 && (f.x - x) * c + (f.y - y) * s > 0.8 * len(f.x - x, f.y - y)), x, y, 560) : null;
        const [px, py] = t ? [t.x + n * 34 * c, t.y + n * 34 * s] : own ? [x + c * 260, y + s * 260] : [x + n * 40 * c, y + n * 40 * s];
        shot(Math.max(20, Math.min(RUNES_W - 20, px)), Math.max(20, Math.min(RUNES_H - 20, py)), c, s);
        break;
      }
      case "beam":
        ray(w, o, k, i, x, y, c, s, mult);
        break;
      default:
        shot(x + (own ? c * 16 : 0), y + (own ? s * 16 : 0), c * spec.speed, s * spec.speed);
    }
  }
}
/** Lichtstrahl: trifft sofort alles auf der Linie, Abpraller knicken ihn */
function ray(w: RuneWorld, o: number, k: number, i: number, x: number, y: number, c: number, s: number, mult: number) {
  const spec = bookOf(w.mages[o], k).specs[i];
  const g = gridOf(w.layout);
  const hit: number[] = [];
  for (let b = spec.bounce; b >= 0; b--) {
    const [x0, y0] = [x, y];
    let end = 0;
    while (end < 70 && !solid(g, x + c * 10, y + s * 10)) {
      x += c * 10;
      y += s * 10;
      end++;
    }
    const seg: RuneShot = { o, w: k, i, x: r2(x), y: r2(y), vx: r2(x0), vy: r2(y0), l: spec.life, t: 0, p: 0, b: 0, m: mult, q: 0, h: [], z: true };
    const l = len(x - x0, y - y0);
    for (const f of w.foes) {
      if (f.hp <= 0 || hit.includes(f.id)) continue;
      const at = Math.max(0, Math.min(l, (f.x - x0) * c + (f.y - y0) * s));
      if (len(f.x - x0 - c * at, f.y - y0 - s * at) > sizeOf(f) + spec.size) continue;
      hit.push(f.id);
      hitFoe(w, f, seg, spec, spec.dmg * mult, c, s);
    }
    if (w.shots.length < MAX_SHOTS) w.shots.push(seg);
    if (b === 0 || end >= 70) {
      const dir = runeAngle(c, s);
      for (const j of spec.load) release(w, o, k, j, x, y, dir + 128, mult, false);
      if (spec.split) splinter(w, seg, spec);
      return;
    }
    if (solid(g, x + c * 10, y)) c = -c;
    if (solid(g, x, y + s * 10)) s = -s;
  }
}
function splinter(w: RuneWorld, s: RuneShot, spec: RuneSpec) {
  const n = spec.split + 1;
  const turn = rnd(w, 256);
  for (let j = 0; j < n && w.shots.length < MAX_SHOTS; j++) {
    const [c, d] = runeDir(turn + (256 * j) / n);
    w.shots.push({ ...s, vx: r2(c * 11), vy: r2(d * 11), l: 16, t: 0, p: 0, b: 0, q: 1, h: [...s.h], z: true, c: undefined });
  }
}
/** Ladung und Splitter freisetzen, höchstens einmal je Geschoss */
function burst(w: RuneWorld, s: RuneShot, spec: RuneSpec) {
  if (s.z) return;
  s.z = true;
  const dir = s.c || spec.r === "blades" ? rnd(w, 256) : runeAngle(s.vx, s.vy);
  for (const j of spec.load) release(w, s.o, s.w, j, s.x, s.y, dir, s.m, false);
  if (spec.split) splinter(w, s, spec);
}
function castWand(w: RuneWorld, o: number) {
  const m = w.mages[o];
  const wand = m.wands[m.held];
  if (!wand || wand.wait > 0) return;
  const b = bookOf(m, m.held);
  const cast = b.casts[wand.at] ?? b.casts[0];
  if (!cast) return;
  const free = m.relics.includes("bell") && (m.casts + 1) % 5 === 0;
  if (!free && wand.mana < Math.min(cast.mana, b.mana)) {
    if (w.tick % 15 === 0) w.ev.push(["dry", m.x, m.y]);
    return;
  }
  const { aim } = unpackRunes(m.i);
  if (aim === RUNE_AUTO) {
    const target = autoTarget(w, m);
    if (!target) return;
    m.a = runeAngle(target.x - m.x, target.y - m.y);
  } else m.a = aim * 4;
  m.casts++;
  if (!free) wand.mana = r2(Math.max(0, wand.mana - cast.mana));
  const { spread, delay, reload } = WANDS[wand.k];
  for (const i of cast.shots) release(w, o, m.held, i, m.x, m.y, m.a + (spread ? rnd(w, spread * 2 + 1) - spread : 0), free ? 1.5 : 1, true);
  w.ev.push(["cast", m.x, m.y, o, b.specs[cast.shots[0]].r]);
  wand.at++;
  wand.wait = delay + cast.wait;
  if (wand.at >= b.casts.length) {
    wand.at = 0;
    wand.wait += reload;
  }
}
/** Nächster Gegner, bevorzugt einer ohne Wand dazwischen */
function autoTarget(w: RuneWorld, m: RuneMage): RuneFoe | null {
  const live = w.foes.filter((f) => f.hp > 0 && !(f.k === "hexer" && f.s === 1));
  return nearest(live.filter((f) => sees(gridOf(w.layout), m.x, m.y, f.x, f.y)), m.x, m.y) ?? nearest(live, m.x, m.y, 300);
}
function sees(g: Uint8Array, x0: number, y0: number, x1: number, y1: number): boolean {
  const n = Math.ceil(len(x1 - x0, y1 - y0) / 14);
  for (let i = 1; i < n; i++) if (solid(g, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n)) return false;
  return true;
}

// ---------------------------------------------------------------- Schritt
function slide(g: Uint8Array, o: { x: number; y: number }, dx: number, dy: number, r: number) {
  const q = r * 0.8;
  const x = Math.max(r, Math.min(RUNES_W - r, o.x + dx));
  if (!blocked(g, x, o.y, q)) o.x = r2(x);
  const y = Math.max(r, Math.min(RUNES_H - r, o.y + dy));
  if (!blocked(g, o.x, y, q)) o.y = r2(y);
}
function moveMage(w: RuneWorld, o: number, g: Uint8Array) {
  const m = w.mages[o];
  if (m.gone) return;
  for (const [k, wand] of m.wands.entries()) {
    const b = bookOf(m, k);
    wand.mana = r2(Math.min(b.mana, wand.mana + b.regen / RUNES_HZ));
    // Kurz nach dem Ausweichen gehen die Pausen mit dem Stundenglas doppelt so schnell vorbei
    wand.wait = Math.max(0, wand.wait - (m.relics.includes("hourglass") && m.cool > 10 && !m.dash ? 2 : 1));
  }
  if (m.down) {
    if (w.kind === "test") return;
    const helper = up(w).some((x) => len(x.x - m.x, x.y - m.y) < 52);
    m.rise = helper ? m.rise + 1 : Math.max(0, m.rise - 1);
    if (m.rise >= 80) {
      Object.assign(m, { down: false, rise: 0, hp: Math.round(m.max * 0.35), inv: 45 });
      w.ev.push(["rise", m.x, m.y]);
    }
    return;
  }
  const k = unpackRunes(m.i);
  if (k.wand < m.wands.length) m.held = k.wand;
  if (m.inv > 0) m.inv--;
  if (m.cool > 0) m.cool--;
  const [dx, dy] = k.move ? runeDir((k.move - 1) * 16) : [0, 0];
  if (k.dash && !m.cool && k.move) {
    m.dash = DASH.ticks;
    m.cool = Math.round(DASH.cool * (m.relics.includes("cloak") ? 0.55 : 1)) + DASH.ticks;
    m.dx = dx;
    m.dy = dy;
    w.ev.push(["dash", m.x, m.y]);
  }
  const speed = SPEED * (m.relics.includes("boots") ? 1.14 : 1);
  if (m.dash > 0) {
    m.dash--;
    slide(g, m, m.dx * DASH.speed, m.dy * DASH.speed, MAGE_R);
  } else if (k.move) slide(g, m, dx * speed, dy * speed, MAGE_R);
  if (k.aim !== RUNE_AUTO) m.a = k.aim * 4;
  if (k.fire && !w.clear && !m.dash) castWand(w, o);
}
function moveShots(w: RuneWorld, g: Uint8Array) {
  const list = w.shots;
  w.shots = [];
  const keep: RuneShot[] = [];
  for (const s of list) {
    const m = w.mages[s.o];
    const spec = specOfShot(w, s);
    if (!spec) continue;
    s.t++;
    s.l--;
    const small = s.q > 0;
    const r = small ? 5 : spec.size;
    const dmg = spec.dmg * s.m * (s.q === 1 ? 0.4 : 1);
    if (!small && spec.r === "beam") {
      if (s.l > 0) keep.push(s);
      continue;
    }
    if (!small && (spec.r === "trap" || spec.r === "star")) {
      const near = spec.r === "trap" && s.t > 12 && w.foes.some((f) => f.hp > 0 && len(f.x - s.x, f.y - s.y) < spec.boom * 0.55 + sizeOf(f));
      if (!near && s.l > 0) keep.push(s);
      else {
        explode(w, s, spec, spec.boom, dmg);
        burst(w, s, spec);
      }
      continue;
    }
    if (!small && spec.r === "sentry") {
      if (s.t % 14 === 0) {
        const f = nearest(w.foes.filter((x) => x.hp > 0 && sees(g, s.x, s.y, x.x, x.y)), s.x, s.y, 460);
        if (f && keep.length + w.shots.length < MAX_SHOTS) {
          for (let n = 0; n < spec.count; n++) {
            const [c, d] = runeDir(runeAngle(f.x - s.x, f.y - s.y) + 10 * (n - (spec.count - 1) / 2));
            w.shots.push({ ...s, vx: r2(c * 14), vy: r2(d * 14), l: 36, t: 0, q: 2, h: [], z: true });
          }
          w.ev.push(["pew", s.x, s.y]);
        }
      }
      if (s.l > 0) keep.push(s);
      else burst(w, s, spec);
      continue;
    }
    if (!small && spec.r === "blades") {
      const [cx, cy] = s.c ?? [m.x, m.y];
      s.vx = (s.vx + 7) % 256;
      const [c, d] = runeDir(s.vx);
      s.x = r2(cx + c * 66);
      s.y = r2(cy + d * 66);
      if (s.t % 12 === 0) s.h = [];
    } else {
      const home = spec.home && s.q !== 1;
      if (home) {
        const f = nearest(w.foes.filter((x) => x.hp > 0 && !s.h.includes(x.id)), s.x, s.y, 260);
        const v = len(s.vx, s.vy);
        if (f && v) {
          const d = len(f.x - s.x, f.y - s.y) || 1;
          const pull = Math.min(0.42, 0.055 * spec.home);
          const nx = s.vx + ((f.x - s.x) / d) * v * pull;
          const ny = s.vy + ((f.y - s.y) / d) * v * pull;
          const n = len(nx, ny) || 1;
          s.vx = r2((nx / n) * v);
          s.vy = r2((ny / n) * v);
        }
      }
      if (!small && spec.r === "leaf" && s.t > spec.life * 0.4) {
        // Kehrt zur werfenden Person zurück und trifft unterwegs noch einmal
        if (s.t === Math.floor(spec.life * 0.4) + 1) s.h = [];
        const d = len(m.x - s.x, m.y - s.y) || 1;
        if (d < 24) continue;
        s.vx = r2(s.vx * 0.86 + ((m.x - s.x) / d) * spec.speed * 0.2);
        s.vy = r2(s.vy * 0.86 + ((m.y - s.y) / d) * spec.speed * 0.2);
      }
      if (!small && spec.r === "vortex") {
        for (const f of w.foes) {
          const d = len(f.x - s.x, f.y - s.y);
          if (f.hp <= 0 || d > 150 || d < 8 || FOES[f.k].boss || f.k === "dummy") continue;
          slide(g, f, ((s.x - f.x) / d) * 3.4, ((s.y - f.y) / d) * 3.4, sizeOf(f));
        }
        if (s.t % 6 === 0) s.h = [];
      }
      // Schnelle Geschosse in Teilschritten, damit sie nichts überspringen
      const parts = Math.ceil(Math.max(Math.abs(s.vx), Math.abs(s.vy)) / 12) || 1;
      let ended = false;
      for (let n = 0; n < parts && !ended; n++) {
        const [nx, ny] = [s.x + s.vx / parts, s.y + s.vy / parts];
        const ghost = !small && (spec.r === "leaf" || spec.r === "vortex");
        if (solid(g, nx, ny) && !(ghost && nx > 0 && ny > 0 && nx < RUNES_W && ny < RUNES_H)) {
          if (s.b > 0 || ghost) {
            s.b--;
            const flipX = solid(g, nx, s.y);
            const flipY = solid(g, s.x, ny);
            if (flipX || !flipY) s.vx = r2(-s.vx);
            if (flipY || !flipX) s.vy = r2(-s.vy);
            s.h = [];
            continue;
          }
          ended = true;
          break;
        }
        s.x = r2(nx);
        s.y = r2(ny);
        ended = touch(w, s, spec, r, dmg, small);
      }
      if (spec.r === "bubble" && !small) w.bads = w.bads.filter((b) => len(b.x - s.x, b.y - s.y) > r + b.r);
      if (spec.clock && !s.z && s.t >= 14) burst(w, s, spec);
      if (ended || s.l <= 0) {
        if (spec.boom && !small) explode(w, s, spec, spec.boom, dmg);
        else if (s.l > 0) w.ev.push(["fizz", s.x, s.y, 0, spec.r]);
        burst(w, s, spec);
      } else keep.push(s);
      continue;
    }
    touch(w, s, spec, r, dmg, small);
    if (s.l > 0) keep.push(s);
    else burst(w, s, spec);
  }
  w.shots = [...keep, ...w.shots].slice(0, MAX_SHOTS);
}
/** Gegner berührt? true = das Geschoss ist verbraucht */
function touch(w: RuneWorld, s: RuneShot, spec: RuneSpec, r: number, dmg: number, small: boolean): boolean {
  for (const f of w.foes) {
    if (f.hp <= 0 || s.h.includes(f.id) || (f.k === "hexer" && f.s === 1)) continue;
    const z = sizeOf(f) + r;
    if (Math.abs(f.x - s.x) > z || Math.abs(f.y - s.y) > z || len(f.x - s.x, f.y - s.y) > z) continue;
    s.h.push(f.id);
    if (s.h.length > 12) s.h.shift();
    const v = spec.r === "blades" ? 0 : len(s.vx, s.vy);
    // Explosive Geschosse wirken nur durch die Explosion
    if (!spec.boom || small) hitFoe(w, f, s, spec, dmg, v ? s.vx / v : 0, v ? s.vy / v : 0);
    if (!spec.clock) burst(w, s, spec);
    if (s.p-- <= 0) return true;
    if (spec.boom && !small) explode(w, s, spec, spec.boom, dmg);
  }
  return false;
}

// ---------------------------------------------------------------- Gegner
const field = new Int16Array(COLS * ROWS);
const queue = new Int16Array(COLS * ROWS);
/** Entfernung jedes Feldes zur nächsten stehenden Person */
function flow(w: RuneWorld, g: Uint8Array) {
  field.fill(-1);
  let n = 0;
  for (const m of up(w)) {
    const p = Math.floor(m.y / RUNE_TILE) * COLS + Math.floor(m.x / RUNE_TILE);
    if (field[p] < 0) {
      field[p] = 0;
      queue[n++] = p;
    }
  }
  for (let i = 0; i < n; i++) {
    const p = queue[i];
    const x = p % COLS;
    for (const q of [x > 0 ? p - 1 : -1, x < COLS - 1 ? p + 1 : -1, p - COLS, p + COLS]) {
      if (q < 0 || q >= field.length || field[q] >= 0 || g[q]) continue;
      field[q] = field[p] + 1;
      queue[n++] = q;
    }
  }
}
function towards(w: RuneWorld, g: Uint8Array, f: RuneFoe, tx: number, ty: number, v: number) {
  const d = len(tx - f.x, ty - f.y) || 1;
  const size = sizeOf(f);
  if (FOES[f.k].fly || d < 50 || sees(g, f.x, f.y, tx, ty)) return walk(g, f, ((tx - f.x) / d) * v, ((ty - f.y) / d) * v, size);
  const [cx, cy] = [Math.floor(f.x / RUNE_TILE), Math.floor(f.y / RUNE_TILE)];
  let best = -1;
  let top = field[cy * COLS + cx] < 0 ? 999 : field[cy * COLS + cx];
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const [x, y] = [cx + i, cy + j];
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
    const p = y * COLS + x;
    // Nicht schräg um Ecken schneiden
    if (field[p] < 0 || field[p] >= top || (i && j && (g[cy * COLS + x] || g[y * COLS + cx]))) continue;
    top = field[p];
    best = p;
  }
  if (best < 0) return;
  const [bx, by] = [((best % COLS) + 0.5) * RUNE_TILE, (Math.floor(best / COLS) + 0.5) * RUNE_TILE];
  const e = len(bx - f.x, by - f.y) || 1;
  walk(g, f, ((bx - f.x) / e) * v, ((by - f.y) / e) * v, size);
}
function walk(g: Uint8Array, f: RuneFoe, dx: number, dy: number, size: number) {
  if (FOES[f.k].fly || FOES[f.k].boss) {
    f.x = r2(Math.max(size, Math.min(RUNES_W - size, f.x + dx)));
    f.y = r2(Math.max(size, Math.min(RUNES_H - size, f.y + dy)));
  } else slide(g, f, dx, dy, Math.min(size, 17));
}
function shootBad(w: RuneWorld, x: number, y: number, dir: number, v: number, d: number, r = 7) {
  const [c, s] = runeDir(dir);
  if (w.bads.length < MAX_BADS) w.bads.push({ x: r2(x), y: r2(y), vx: r2(c * v), vy: r2(s * v), l: 170, r, d });
}
function moveFoe(w: RuneWorld, f: RuneFoe, g: Uint8Array) {
  const info = FOES[f.k];
  f.t++;
  if (f.burnT > 0 && f.burnT-- % 10 === 0) strike(w, f, f.burn * 1.3 + (info.armor ?? 0), f.x, f.y - sizeOf(f));
  if (f.venomT > 0) {
    if (f.venomT % 10 === 5) strike(w, f, f.venom * 0.9 + (info.armor ?? 0), f.x, f.y - sizeOf(f));
    if (--f.venomT === 0) f.venom = 0;
  }
  if (f.hp <= 0) return;
  const cold = f.slow > 0;
  if (cold) f.slow--;
  const v = info.speed * (cold ? (info.boss ? 0.8 : 0.5) : 1) * (f.elite ? 1.15 : 1);
  if (cold && w.tick % 3 === 0 && !info.boss) f.t--;
  if (Math.abs(f.kx) + Math.abs(f.ky) > 0.3) {
    walk(g, f, f.kx, f.ky, sizeOf(f));
    f.kx = r2(f.kx * 0.7);
    f.ky = r2(f.ky * 0.7);
  } else f.kx = f.ky = 0;
  const m = nearest(up(w), f.x, f.y);
  if (!m) return;
  const dx = m.x - f.x;
  const dy = m.y - f.y;
  const d = len(dx, dy) || 1;
  switch (info.ai) {
    case "walk":
      towards(w, g, f, m.x, m.y, v);
      if (f.elite && f.t % 80 === 0) for (let i = 0; i < 10; i++) shootBad(w, f.x, f.y, i * 25.6 + f.t, 4.4, 8);
      break;
    case "flit": {
      // Taumelt in Bögen heran
      const [c, s] = runeDir(runeAngle(dx, dy) + (Math.floor((f.t + f.id * 7) / 14) % 2 ? 38 : -38));
      walk(g, f, c * v, s * v, sizeOf(f));
      if (f.elite && f.t % 45 === 0) shootBad(w, f.x, f.y, runeAngle(dx, dy), 7, 8);
      break;
    }
    case "shoot":
      if (d > 330 || !sees(g, f.x, f.y, m.x, m.y)) towards(w, g, f, m.x, m.y, v);
      else if (d < 190) walk(g, f, (-dx / d) * v, (-dy / d) * v, sizeOf(f));
      if (f.t >= 62 && d < 520) {
        f.t = 0;
        for (const a of f.elite ? [-14, -7, 0, 7, 14] : [0]) shootBad(w, f.x, f.y, runeAngle(dx, dy) + a, 6.4, 9);
        w.ev.push(["spit", f.x, f.y]);
      }
      break;
    case "charge":
      if (f.s === 0) {
        towards(w, g, f, m.x, m.y, v);
        if (f.t > 40 && d < 300 && sees(g, f.x, f.y, m.x, m.y)) Object.assign(f, { s: 1, t: 0, ax: r2(dx / d), ay: r2(dy / d) });
      } else if (f.s === 1) {
        if (f.t > (f.elite ? 12 : 18)) Object.assign(f, { s: 2, t: 0 });
      } else {
        walk(g, f, f.ax * 12, f.ay * 12, sizeOf(f));
        if (f.t > 24) Object.assign(f, { s: 0, t: 0 });
      }
      break;
    case "burst":
      if (f.s === 0) {
        towards(w, g, f, m.x, m.y, v);
        if (d < 60) Object.assign(f, { s: 1, t: 0 });
      } else if (f.t > 20) {
        w.zones.push({ x: f.x, y: f.y, r: f.elite ? 130 : 78, at: w.tick, d: 17 });
        kill(w, f);
      }
      break;
    case "ring":
      if (f.t >= (f.elite ? 40 : 66)) {
        f.t = 0;
        f.s++;
        for (let i = 0; i < 10; i++) shootBad(w, f.x, f.y, i * 25.6 + (f.s % 2) * 12.8, 4.2, 9);
        w.ev.push(["spit", f.x, f.y]);
      }
      break;
    case "heal": {
      const hurt = nearest(w.foes.filter((o) => o !== f && o.hp > 0 && o.hp < o.max), f.x, f.y);
      if (d < 200) walk(g, f, (-dx / d) * v, (-dy / d) * v, sizeOf(f));
      else if (hurt && len(hurt.x - f.x, hurt.y - f.y) > 90) towards(w, g, f, hurt.x, hurt.y, v);
      if (f.t >= 45) {
        f.t = 0;
        for (const o of w.foes) if (o !== f && o.hp > 0 && len(o.x - f.x, o.y - f.y) < 130) o.hp = r2(Math.min(o.max, o.hp + o.max * 0.12));
        w.ev.push(["mend", f.x, f.y, 130]);
      }
      break;
    }
    case "blink":
      // s 0 = da, 1 = unsichtbar unterwegs
      if (f.s === 0 && f.t === 22) {
        for (const a of f.elite ? [-24, -12, 0, 12, 24] : [-12, 0, 12]) shootBad(w, f.x, f.y, runeAngle(dx, dy) + a, 6, 9);
        w.ev.push(["spit", f.x, f.y]);
      }
      if (f.s === 0 && f.t > 55) {
        const [x, y] = freeSpot(w, 20, 170);
        w.ev.push(["blink", f.x, f.y]);
        Object.assign(f, { s: 1, t: 0, x, y });
      } else if (f.s === 1 && f.t > 24) Object.assign(f, { s: 0, t: 0 });
      break;
    case "toad": toad(w, f, m); break;
    case "spider": spider(w, f, m, d, g, v); break;
    case "warden": warden(w, f, m, d, g, v); break;
  }
}
function toad(w: RuneWorld, f: RuneFoe, m: RuneMage) {
  const angry = f.hp < f.max / 2;
  if (f.s % 4 === 0 && f.t > (angry ? 24 : 38)) {
    // Sprung dorthin, wo die Person gerade steht
    Object.assign(f, { s: f.s + 1, t: 0, ax: r2(Math.max(50, Math.min(RUNES_W - 50, m.x))), ay: r2(Math.max(50, Math.min(RUNES_H - 50, m.y))) });
    w.zones.push({ x: f.ax, y: f.ay, r: 92, at: w.tick + 30, d: 20 });
  } else if (f.s % 4 === 1) {
    f.x = r2(f.x + (f.ax - f.x) / Math.max(1, 31 - f.t));
    f.y = r2(f.y + (f.ay - f.y) / Math.max(1, 31 - f.t));
    if (f.t >= 30) {
      for (let i = 0; i < 14; i++) shootBad(w, f.x, f.y, i * 18.3 + f.s * 5, 4.6, 10);
      Object.assign(f, { s: f.s + 1, t: 0 });
      w.ev.push(["slam", f.x, f.y]);
    }
  } else if (f.s % 4 === 2) {
    const every = angry ? 9 : 13;
    if (f.t % every === 0 && f.t <= every * 3) {
      for (const a of [-20, -10, 0, 10, 20]) shootBad(w, f.x, f.y, runeAngle(m.x - f.x, m.y - f.y) + a, 6.6, 9);
      w.ev.push(["spit", f.x, f.y]);
    }
    if (f.t > every * 3 + 8) Object.assign(f, { s: f.s + 1, t: 0 });
  } else if (f.s % 4 === 3) {
    if (w.foes.length < 6) for (const a of [40, 216]) {
      const [c, s] = runeDir(a);
      w.born.push({ k: "blob", x: r2(Math.max(40, Math.min(RUNES_W - 40, f.x + c * 90))), y: r2(Math.max(40, Math.min(RUNES_H - 40, f.y + s * 90))), at: w.tick + 24 });
    }
    Object.assign(f, { s: f.s + 1, t: 0 });
  }
}
function spider(w: RuneWorld, f: RuneFoe, m: RuneMage, d: number, g: Uint8Array, v: number) {
  const angry = f.hp < f.max / 2;
  const phase = f.s % 6;
  const next = () => Object.assign(f, { s: f.s + 1, t: 0 });
  if (phase === 0 || phase === 3) {
    if (d > 150) towards(w, g, f, m.x, m.y, v);
    if (f.t > 36) {
      next();
      Object.assign(f, { ax: r2((m.x - f.x) / d), ay: r2((m.y - f.y) / d) });
    }
  } else if (phase === 1) {
    // Drehende Spiralen
    if (f.t % (angry ? 4 : 5) === 0) for (let i = 0; i < 3; i++) shootBad(w, f.x, f.y, i * 85.3 + f.t * (f.s % 12 === 1 ? 2.1 : -2.1), 5, 9);
    if (f.t > 100) next();
  } else if (phase === 2) {
    // Fallen legen
    if (f.t % 12 === 0) w.zones.push({ x: r2(m.x + rnd(w, 160) - 80), y: r2(m.y + rnd(w, 160) - 80), r: 62, at: w.tick + 28, d: 15 });
    if (f.t > (angry ? 64 : 42)) next();
  } else if (phase === 4) {
    // Ansturm: kurz ankündigen, dann quer durch den Raum
    if (f.t > 18) walk(g, f, f.ax * 15, f.ay * 15, 40);
    if (f.t > 46) next();
  } else {
    if (angry && f.s % 12 === 5) for (const y of [120, 480]) w.born.push({ k: "burr", x: 820, y, at: w.tick + 24 });
    next();
  }
}
function warden(w: RuneWorld, f: RuneFoe, m: RuneMage, d: number, g: Uint8Array, v: number) {
  const angry = f.hp < f.max * 0.45;
  const phase = f.s % 5;
  const next = () => Object.assign(f, { s: f.s + 1, t: 0 });
  if (d < 200) walk(g, f, (-(m.x - f.x) / d) * v, (-(m.y - f.y) / d) * v, 32);
  if (phase === 0) {
    // Fächer mit Lücke
    if (f.t % 16 === 0) for (let i = -4; i <= 4; i++) if (i !== (f.t / 16) % 5 - 2) shootBad(w, f.x, f.y, runeAngle(m.x - f.x, m.y - f.y) + i * 9, 6, 10);
    if (f.t > 64) next();
  } else if (phase === 1) {
    if (f.t % 9 === 0) for (const x of up(w)) w.zones.push({ x: x.x, y: x.y, r: 66, at: w.tick + 26, d: 17 });
    if (f.t > (angry ? 90 : 60)) next();
  } else if (phase === 2) {
    if (f.t === 14) {
      const [x, y] = freeSpot(w, 34, 230);
      w.ev.push(["blink", f.x, f.y]);
      f.x = x;
      f.y = y;
      for (let i = 0; i < 20; i++) shootBad(w, x, y, i * 12.8, 4.4, 10);
    }
    if (f.t > 34) next();
  } else if (phase === 3) {
    // Zwei gegenläufige Spiralen
    if (f.t % 5 === 0) for (const a of [0, 128]) {
      shootBad(w, f.x, f.y, a + f.t * 2.4, 5, 10);
      shootBad(w, f.x, f.y, a - f.t * 2.4, 5, 10);
    }
    if (f.t > (angry ? 110 : 75)) next();
  } else {
    if (w.foes.length < 5) for (const k of angry ? ["imp", "fizzle", "moth"] : ["imp", "moth"]) {
      const [x, y] = freeSpot(w, 20);
      w.born.push({ k, x, y, at: w.tick + 24 });
    }
    next();
  }
}

/** Rechnet einen Schritt weiter (verändert w). inputs = neue Eingaben je Platz */
export function stepRunes(w: RuneWorld, inputs: Record<number, number> = {}): void {
  w.ev = [];
  if (w.over) return;
  w.tick++;
  const g = gridOf(w.layout);
  for (const s of Object.keys(inputs)) if (w.mages[Number(s)]) w.mages[Number(s)].i = inputs[Number(s)];
  if (w.kind !== "test" && !w.clear && w.wave < w.waves.length && w.tick > 12 && !w.born.length && w.foes.length <= (w.wave ? 1 : 0)) nextWave(w);
  if (w.born.length) {
    for (const b of w.born) if (b.at <= w.tick) {
      addFoe(w, b.k, b.x, b.y, b.elite);
      w.ev.push(["born", b.x, b.y, 0, b.k]);
    }
    w.born = w.born.filter((b) => b.at > w.tick);
  }
  w.mages.forEach((_, i) => moveMage(w, i, g));
  moveShots(w, g);
  if (w.foes.length) flow(w, g);
  for (const f of [...w.foes]) if (f.hp > 0) moveFoe(w, f, g);
  w.foes = w.foes.filter((f) => f.hp > 0);
  // Gegner stehen nicht ineinander
  for (let i = 0; i < w.foes.length; i++) for (let j = i + 1; j < w.foes.length; j++) {
    const [a, b] = [w.foes[i], w.foes[j]];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const need = (sizeOf(a) + sizeOf(b)) * 0.85;
    if (Math.abs(dx) > need || Math.abs(dy) > need || a.k === "dummy") continue;
    const d = len(dx, dy) || 1;
    if (d >= need) continue;
    const push = (need - d) / 4 / d;
    if (FOES[a.k].speed && !FOES[a.k].boss) walk(g, a, -dx * push, -dy * push, sizeOf(a));
    if (FOES[b.k].speed && !FOES[b.k].boss) walk(g, b, dx * push, dy * push, sizeOf(b));
  }
  for (const f of w.foes) {
    const { touch: dmg, ai } = FOES[f.k];
    // Der Krötenkönig ist im Sprung in der Luft
    if (!dmg || (ai === "blink" && f.s === 1) || (ai === "toad" && f.s % 4 === 1)) continue;
    for (const m of up(w)) {
      if (len(m.x - f.x, m.y - f.y) > sizeOf(f) + MAGE_R - 3) continue;
      const hp = m.hp;
      hurtMage(w, m, dmg);
      if (m.hp < hp && m.relics.includes("thorns")) strike(w, f, 25 + w.depth * 4, f.x, f.y);
    }
  }
  w.foes = w.foes.filter((f) => f.hp > 0);
  w.bads = w.bads.filter((b) => {
    b.x = r2(b.x + b.vx);
    b.y = r2(b.y + b.vy);
    if (--b.l <= 0 || solid(g, b.x, b.y)) return false;
    for (const m of up(w)) if (m.dash <= 0 && len(m.x - b.x, m.y - b.y) < b.r + MAGE_R - 4) {
      hurtMage(w, m, b.d);
      return false;
    }
    return true;
  });
  w.zones = w.zones.filter((z) => {
    if (z.at > w.tick) return true;
    w.ev.push(["blast", z.x, z.y, z.r]);
    for (const m of up(w)) if (len(m.x - z.x, m.y - z.y) < z.r + 4) hurtMage(w, m, z.d);
    return false;
  });
  if (spikeState(w.tick) === 2) for (const [x, y, a, b] of runeSpikes(w)) for (const m of up(w))
    if (m.x > x * RUNE_TILE && m.y > y * RUNE_TILE && m.x < (x + a) * RUNE_TILE && m.y < (y + b) * RUNE_TILE) hurtMage(w, m, 8);
  w.hearts = w.hearts.filter((h) => {
    const m = nearest(up(w), h.x, h.y);
    if (!m) return true;
    const magnet = m.relics.includes("magnet");
    const d = len(m.x - h.x, m.y - h.y);
    if ((magnet && d < 260) || w.clear) {
      h.x = r2(h.x + ((m.x - h.x) / (d || 1)) * Math.min(d, 13));
      h.y = r2(h.y + ((m.y - h.y) / (d || 1)) * Math.min(d, 13));
    }
    if (d < 26) {
      const n = magnet ? 14 : 9;
      m.hp = r2(Math.min(m.max, m.hp + n));
      w.ev.push(["heal", m.x, m.y, n]);
      return false;
    }
    return --h.l > 0 || w.clear > 0;
  });
  if (w.kind === "test") return;
  if (w.tick > RUNES_DARK && w.tick % 30 === 0) for (const m of up(w)) hurtMage(w, m, 4, true);
  if (!up(w).length || w.tick >= RUNES_END) {
    // Ein Atemzug, damit man sieht, was passiert ist
    if (++w.clear > CLEAR_TICKS || w.tick >= RUNES_END) w.over = 2;
  } else if (!w.foes.length && !w.born.length && w.wave >= w.waves.length) {
    if (!w.clear) {
      w.bads = [];
      w.zones = [];
      w.ev.push(["clear", 0, 0]);
    }
    if (++w.clear > CLEAR_TICKS) w.over = 1;
  }
}

export interface RuneTurn { k: number; s: number; i: number }
/** Rechnet bis zum Schritt tick mit den Eingaben, die zu ihrem Schritt gelten */
export function runRunes(w: RuneWorld, turns: RuneTurn[], tick: number) {
  while (w.tick < tick && !w.over) {
    const now: Record<number, number> = {};
    for (const t of turns) if (t.k === w.tick) now[t.s] = t.i;
    stepRunes(w, now);
  }
}

// ---------------------------------------------------------------- Aufzeichnung
export const RUNES_MAX_INPUT = 90_000;
/** Eingaben als Text: Schritte seit der letzten Änderung und die neue Eingabe, beides zur Basis 36 */
export class RuneRecorder {
  private out: string[] = [];
  private last = 0;
  private now = 0;
  private size = 0;
  push(tick: number, input: number): number {
    if (input !== this.now && this.size < RUNES_MAX_INPUT - 12) {
      const item = (tick - this.last).toString(36) + "." + input.toString(36);
      this.out.push(item);
      this.size += item.length + 1;
      this.last = tick;
      this.now = input;
    }
    return this.now;
  }
  toString() {
    return this.out.join(",");
  }
}
/** Spielt einen Raum allein nach. null = Eingaben ungültig oder nicht zu Ende gespielt */
export function replayRunes(setup: RuneRoomSetup, input: string): RuneWorld | null {
  if (input.length > RUNES_MAX_INPUT) return null;
  const turns: [number, number][] = [];
  let at = 0;
  for (const part of input ? input.split(",") : []) {
    const m = /^([0-9a-z]{1,4})\.([0-9a-z]{1,4})$/.exec(part);
    const i = m ? parseInt(m[2], 36) : -1;
    if (!m || !validRuneInput(i)) return null;
    at += parseInt(m[1], 36);
    turns.push([at, i]);
  }
  const w = newRuneRoom(setup);
  let n = 0;
  while (!w.over) {
    let now: Record<number, number> = {};
    while (n < turns.length && turns[n][0] <= w.tick) now = { 0: turns[n++][1] };
    stepRunes(w, now);
  }
  return w;
}
/** Schaden je Sekunde an den Übungspuppen, gemessen über zwölf Sekunden */
export function runeDps(wand: Wand, relics: string[]): number {
  const w = newRuneRoom({ seed: 5, depth: 1, kind: "test", level: "medium", mages: [{ hp: 100, max: 100, wands: [wand], relics }] });
  // Nah heran, sonst zählten Fallen, Klingen und das Bumerang-Blatt nicht
  Object.assign(w.mages[0], { x: 560, y: 300 });
  const i = packRunes({ move: 0, fire: true, dash: false, wand: 0, aim: RUNE_AUTO });
  for (let k = 0; k < 12 * RUNES_HZ; k++) stepRunes(w, { 0: i });
  return Math.round(w.dealt / 12);
}
