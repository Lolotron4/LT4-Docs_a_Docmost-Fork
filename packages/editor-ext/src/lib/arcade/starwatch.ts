// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Sternenwacht": ein Level in festen Schritten. Der Browser spielt es und merkt sich nur die Eingaben, der
// Server spielt sie nach. Gemeinsam gespielt rechnen alle Browser und der Server dieselben Schritte.
// Darum gibt es hier nur + - * / und Wurzel, Winkel kommen aus der gerundeten Tabelle in angles.ts.
import { runeAngle, runeDir } from "./angles";
import { STAR_FOES, STAR_LEVELS, starBoss, StarStyle } from "./starwatch-data";

export const STAR_HZ = 30;
export const STAR_W = 720;
export const STAR_H = 640;
/** Höhe, auf der die Schiffe fliegen */
export const STAR_SHIP_Y = STAR_H - 46;
const GROUND = STAR_SHIP_Y - 30;
const SHIP_R = 13;
/** Abstand des zurückgeholten Schiffs, das neben dem eigenen fliegt */
export const STAR_TWIN = 30;
const MAX_SHOTS = 170;
const MAX_BADS = 150;
const MAX_FOES = 70;
/** Danach greift der Schwarm heftiger an, und irgendwann trifft er alle ohne Ausweg */
export const STAR_RUSH = 95 * STAR_HZ;
export const STAR_STORM = 170 * STAR_HZ;
const CLEAR_TICKS = 48;
const RATE = [9, 7.8, 6.8, 6, 5.3, 4.7];
const BARREL = [1, 0.7, 0.6, 0.55];
const SHIELD = [0, 600, 420, 300];
export const STAR_MAX_NOVAS = 5;
/** Mauerstücke: 9 × 5 Zellen */
export const STAR_CELL = 8;
export const STAR_WALL_COLS = 9;
export const STAR_WALL_ROWS = 5;
export const STAR_WALL_Y = STAR_H - 142;
export const starWallX = (i: number) => (STAR_W * (2 * i + 1)) / 8 - (STAR_WALL_COLS * STAR_CELL) / 2;
const WALL = "011111110" + "111111111" + "111111111" + "111000111" + "110000011";

const r2 = (v: number) => Math.round(v * 100) / 100;
const len = (x: number, y: number) => Math.sqrt(x * x + y * y);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Zufall aus dem Stand der Welt: überall dieselbe Folge */
function rnd(w: { rnd: number }, n: number): number {
  w.rnd = (w.rnd + 0x6d2b79f5) | 0;
  let t = Math.imul(w.rnd ^ (w.rnd >>> 15), 1 | w.rnd);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
}

export type StarGear = Record<string, number>;
export interface StarShip {
  x: number;
  lives: number;
  max: number;
  novas: number;
  /** Eingabe, die gerade gilt */
  i: number;
  /** Pause bis zum nächsten Schuss */
  wait: number;
  volley: number;
  inv: number;
  /** Schutzfeld bereit ab diesem Schritt */
  shell: number;
  /** eingesammelter Schutz und Schnellfeuer bis */
  guard: boolean;
  rapid: number;
  /** zweites Schiff aus dem Fangstrahl */
  twin: boolean;
  /** Schritte im Fangstrahl */
  pull: number;
  up: StarGear;
  kills: number;
  down: boolean;
  gone: boolean;
}
/** Zustand: 0 fliegt ein, 1 kehrt auf den Platz zurück, 2 auf dem Platz, 3 stürzt, 4 Fangstrahl, 5 fliegt frei (Bote, Boss) */
export interface StarFoe {
  id: number;
  k: string;
  x: number;
  y: number;
  hp: number;
  max: number;
  s: number;
  t: number;
  /** Flugrichtung 0–255 */
  a: number;
  c: number;
  r: number;
  /** Flugbahn beim Einflug, + 8 = gespiegelt */
  p: number;
  /** Ziel (Platz) */
  g: number;
  frost: number;
  /** gefangenes Schiff (Platz), -1 = keins */
  held: number;
}
export interface StarShot { o: number; x: number; y: number; vx: number; vy: number; d: number; p: number; h: number[]; /** Rakete */ m?: boolean }
export interface StarBad { x: number; y: number; vx: number; vy: number; r: number }
/** Senkrechter Strahl: kündigt sich bis at an und trifft bis end */
export interface StarRay { x: number; y: number; at: number; end: number; w: number }
export interface StarDrop { x: number; y: number; k: string }
/** Für die Anzeige: Art, Ort, Zahl, Text */
export type StarEvent = [kind: string, x: number, y: number, n?: number, k?: string];

export interface StarSetup {
  seed: number;
  /** Level ab 1 */
  depth: number;
  style: StarStyle;
  level: string;
  ships: { lives: number; max: number; novas: number; up: StarGear; gone?: boolean }[];
}
export interface StarWorld {
  tick: number;
  rnd: number;
  id: number;
  depth: number;
  style: StarStyle;
  level: string;
  ships: StarShip[];
  foes: StarFoe[];
  shots: StarShot[];
  bads: StarBad[];
  rays: StarRay[];
  drops: StarDrop[];
  walls: number[][];
  /** Formation: linke obere Ecke, Richtung, noch zu sinkende Strecke */
  gx: number;
  gy: number;
  dir: number;
  sink: number;
  cols: number;
  total: number;
  next: number;
  dive: number;
  courier: number;
  clear: number;
  /** 1 = geschafft, 2 = verloren */
  over: number;
  score: number;
  kills: number;
  ev: StarEvent[];
}

// ---------------------------------------------------------------- Eingaben
/** dir: 0 stehen, 1 links, 2 rechts, 3 zur Spalte to (0–90, je 8 Punkte) */
export interface StarKeys { dir: number; fire: boolean; nova: boolean; to: number }
export const packStar = (k: StarKeys): number => k.dir + (k.fire ? 4 : 0) + (k.nova ? 8 : 0) + (k.dir === 3 ? k.to * 16 : 0);
export const unpackStar = (i: number): StarKeys => ({ dir: i & 3, fire: !!(i & 4), nova: !!(i & 8), to: i >> 4 });
export const validStarInput = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < 91 * 16;

// ---------------------------------------------------------------- Aufbau
/** Wer ausgestiegen ist, zählt für die Stärke der Gegner nicht mehr */
const crew = (w: StarWorld) => Math.max(1, w.ships.filter((s) => !s.gone).length);
const foeHp = (w: StarWorld) => {
  const d = w.depth - 1;
  return STAR_LEVELS[w.level].hp * (1 + 0.13 * d + 0.03 * d * d) * (1 + 0.7 * (crew(w) - 1));
};
export const STAR_GAP_X = 50;
export const STAR_GAP_Y = 40;
const GAP_X = STAR_GAP_X;
const GAP_Y = STAR_GAP_Y;
/** Aufstellungen: Ziffer = Rang (1 vorn und schwach, 3 hinten und stark) */
const SHAPES: string[][] = [
  ["..3333..", ".222222.", "11111111", "11111111"],
  ["333..333", "222..222", "111..111", "111..111"],
  ["...33...", "..2222..", ".112211.", "11111111"],
  ["3.3.3.3.3", ".2.2.2.2.", "1.1.1.1.1", ".1.1.1.1."],
  ["33.....33", "222...222", ".111.111.", "..11111.."],
  ["333333333", "2.......2", "2.11111.2", "1.......1", "111111111"],
  ["3...3...3", "22.222.22", "111111111", "1.1.1.1.1"],
  ["..33333..", "222222222", "11..1..11", "111111111", "1.1.1.1.1"],
];
const RANKS: string[][] = [["scout", "spitter"], ["spitter", "weaver", "splitter", "medic"], ["shell", "lancer", "weaver", "catcher"]];

function addFoe(w: StarWorld, k: string, x: number, y: number, rest: Partial<StarFoe> = {}): StarFoe {
  const hp = Math.max(1, Math.round(STAR_FOES[k].hp * foeHp(w)));
  const f: StarFoe = { id: w.id++, k, x, y, hp, max: hp, s: 5, t: 0, a: 64, c: 0, r: 0, p: 0, g: 0, frost: 0, held: -1, ...rest };
  w.foes.push(f);
  return f;
}
export function newStarLevel(s: StarSetup): StarWorld {
  const w: StarWorld = {
    tick: 0, rnd: (s.seed + s.depth * 7919) | 0, id: 1, depth: s.depth, style: s.style, level: s.level,
    ships: s.ships.map((x, i) => ({
      x: r2((STAR_W * (i + 1)) / (s.ships.length + 1)), lives: x.lives, max: x.max, novas: x.novas, i: 0, wait: 0, volley: 0, inv: 45, shell: 0,
      guard: false, rapid: 0, twin: false, pull: 0, up: { ...x.up }, kills: 0, down: !!x.gone, gone: !!x.gone,
    })),
    foes: [], shots: [], bads: [], rays: [], drops: [], walls: [], gx: 0, gy: 0, dir: 1, sink: 0, cols: 0, total: 1, next: 70, dive: 0, courier: 0, clear: 0, over: 0, score: 0, kills: 0, ev: [],
  };
  if (s.style === "line") {
    const extra = Math.max(0, ...w.ships.map((x) => x.up.barrier ?? 0));
    w.walls = [0, 1, 2, 3].map(() => [...WALL].map((c) => (c === "1" ? 1 + extra : 0)));
  }
  w.courier = 420 + rnd(w, 300);
  const boss = starBoss(s.depth);
  if (boss) {
    addFoe(w, boss, STAR_W / 2, -70);
    w.next = 90;
    return w;
  }
  const shape = SHAPES[s.depth < 3 ? s.depth - 1 : rnd(w, SHAPES.length)];
  const rows = shape.slice(0, s.depth < 2 ? 3 : 5);
  w.cols = rows[0].length;
  w.gx = r2((STAR_W - (w.cols - 1) * GAP_X) / 2);
  w.gy = s.style === "line" ? -rows.length * GAP_Y : 62;
  w.sink = s.style === "line" ? rows.length * GAP_Y + 62 : 0;
  // Jeder Rang bekommt pro Level eine Sorte, der oberste höchstens zwei Fänger oder Heiler
  const kinds = RANKS.map((list) => {
    const can = list.filter((k) => STAR_FOES[k].from <= s.depth && (!STAR_FOES[k].only || STAR_FOES[k].only === s.style));
    return can.length ? can[rnd(w, can.length)] : "spitter";
  });
  if (s.style === "dive" && s.depth === 2) kinds[2] = "catcher";
  const list: { k: string; c: number; r: number }[] = [];
  let few = 0;
  rows.forEach((row, r) => [...row].forEach((x, c) => {
    if (x === ".") return;
    let k = kinds[Number(x) - 1];
    if ((k === "catcher" || k === "medic" || k === "lancer") && ++few > 2 + Math.floor(s.depth / 6)) k = "spitter";
    list.push({ k, c, r });
  }));
  if (s.style === "line") for (const f of list) addFoe(w, f.k, w.gx + f.c * GAP_X, w.gy + f.r * GAP_Y, { c: f.c, r: f.r, s: 2 });
  else {
    // Der Schwarm fliegt in Ketten zu acht ein, die vorderen Reihen zuerst
    list.reverse();
    const first = rnd(w, 4);
    list.forEach((f, i) => {
      const group = Math.floor(i / 8);
      const p = ((first + group) % 4) + (i % 8 >= 4 && group % 2 ? 8 : group % 2 ? 0 : 8);
      const [x, y, a] = entry(p);
      addFoe(w, f.k, x, y, { a, c: f.c, r: f.r, p, s: 0, t: -(20 + group * 64 + (i % 8) * 6) });
    });
  }
  w.total = w.foes.length;
  return w;
}
export const copyStar = (w: StarWorld): StarWorld => ({
  ...w,
  ships: w.ships.map((s) => ({ ...s })), foes: w.foes.map((f) => ({ ...f })), shots: w.shots.map((s) => ({ ...s, h: [...s.h] })), bads: w.bads.map((b) => ({ ...b })),
  rays: w.rays.map((r) => ({ ...r })), drops: w.drops.map((d) => ({ ...d })), walls: w.walls.map((x) => [...x]), ev: [],
});
export function leaveStar(w: StarWorld, seat: number) {
  Object.assign(w.ships[seat], { gone: true, down: true, lives: 0, twin: false });
}

// ---------------------------------------------------------------- Flugbahnen
/** Schritte und Drehung je Schritt */
const PATHS: { x: number; y: number; a: number; turns: [number, number][] }[] = [
  { x: 210, y: -24, a: 64, turns: [[26, 0], [42, 6.1], [12, 0]] },
  { x: -24, y: 400, a: 0, turns: [[26, 0], [36, -4.6], [8, 0]] },
  { x: 330, y: -24, a: 64, turns: [[10, 0], [18, 3], [36, -3], [18, 3]] },
  { x: -24, y: 90, a: 0, turns: [[24, 1.6], [22, 0], [44, -4.4], [8, 0]] },
];
function entry(p: number): [number, number, number] {
  const { x, y, a } = PATHS[p & 7];
  return p & 8 ? [STAR_W - x, y, (128 - a + 256) % 256] : [x, y, a];
}
/** Drehung im Schritt t der Bahn; null = Bahn zu Ende */
function turnAt(p: number, t: number): number | null {
  for (const [n, turn] of PATHS[p & 7].turns) {
    if (t < n) return p & 8 ? -turn : turn;
    t -= n;
  }
  return null;
}
const slot = (w: StarWorld, f: StarFoe): [number, number] => {
  // Der Schwarm wiegt sich langsam hin und her und atmet dabei
  const beat = w.tick % 240;
  const sway = w.style === "dive" ? (beat < 120 ? beat - 60 : 180 - beat) / 60 : 0;
  const mid = (w.cols - 1) / 2;
  return [r2(w.gx + f.c * GAP_X + (w.style === "dive" ? sway * 26 + (f.c - mid) * sway * 3 : 0)), r2(w.gy + f.r * GAP_Y)];
};
const turnTo = (a: number, want: number, most: number) => {
  const d = ((want - a + 384) % 256) - 128;
  return (a + clamp(d, -most, most) + 256) % 256;
};

// ---------------------------------------------------------------- Treffer
const alive = (w: StarWorld) => w.ships.filter((s) => !s.down && !s.gone);
const counted = (f: StarFoe) => f.hp > 0 && f.k !== "courier";
function hurt(w: StarWorld, s: StarShip, x: number, always = false) {
  if (s.down || s.gone || w.clear || (s.inv > 0 && !always)) return;
  s.inv = 50;
  s.pull = 0;
  if (s.twin && !always) {
    s.twin = false;
    w.ev.push(["twinlost", x, STAR_SHIP_Y]);
    return;
  }
  if (!always && s.guard) {
    s.guard = false;
    w.ev.push(["shield", s.x, STAR_SHIP_Y]);
    return;
  }
  if (!always && s.up.shield && w.tick >= s.shell) {
    s.shell = w.tick + SHIELD[s.up.shield];
    w.ev.push(["shield", s.x, STAR_SHIP_Y]);
    return;
  }
  s.lives--;
  w.ev.push(["hurt", s.x, STAR_SHIP_Y, s.lives]);
  if (s.lives > 0) return;
  s.lives = 0;
  s.down = true;
  s.twin = false;
  w.ev.push(["down", s.x, STAR_SHIP_Y]);
}
/** Trifft etwas bei x (halbe Breite r) das Schiff oder seinen Begleiter? */
const reach = (s: StarShip, x: number, r: number) => Math.abs(x - s.x) < SHIP_R + r || (s.twin && Math.abs(x - s.x - STAR_TWIN) < SHIP_R + r);

function kill(w: StarWorld, f: StarFoe, o: number) {
  const info = STAR_FOES[f.k];
  f.hp = 0;
  const pts = Math.round(info.pts * (1 + 0.1 * (w.depth - 1)) * (f.s === 3 || f.s === 4 ? 2 : 1));
  w.score += pts;
  w.kills++;
  const s = w.ships[o];
  s.kills++;
  w.ev.push([info.boss ? "bossdead" : "dead", f.x, f.y, pts, f.k]);
  if (f.held >= 0) {
    // Das gefangene Schiff kommt zurück und fliegt neben dem eigenen mit
    const back = w.ships[f.held];
    if (!back.down && !back.gone) back.twin = true;
    w.ev.push(["twin", f.x, f.y]);
  }
  if (info.boss) {
    for (const x of w.foes) x.hp = 0;
    w.bads = [];
    w.rays = [];
    return;
  }
  if (f.k === "splitter") for (const side of [-1, 1]) if (w.foes.length < MAX_FOES) addFoe(w, "mite", r2(f.x + side * 10), f.y, { s: 3, a: 64 + side * -20, g: target(w), t: 22 });
  const lucky = Math.max(...w.ships.map((x) => (x.gone ? 0 : x.up.salvage ?? 0)));
  if (f.k === "courier" || rnd(w, 1000) < 22 * (1 + 0.8 * lucky)) {
    const roll = rnd(w, 100);
    w.drops.push({ x: f.x, y: f.y, k: roll < 36 ? "rapid" : roll < 66 ? "guard" : roll < 88 ? "nova" : "life" });
  }
}
function strike(w: StarWorld, f: StarFoe, dmg: number, o: number, x: number, y: number, crit = false) {
  if (f.hp <= 0) return;
  f.hp = r2(f.hp - dmg);
  w.ev.push([crit ? "crit" : "hit", x, y, Math.round(dmg)]);
  if (f.hp <= 0) kill(w, f, o);
}
const basePower = (s: StarShip) => 10 * (1 + 0.35 * (s.up.power ?? 0));
function blast(w: StarWorld, o: number, x: number, y: number, r: number, dmg: number, not = -1) {
  w.ev.push(["boom", x, y, r]);
  // Liste vorher festhalten: Aus Teilern entstehen dabei neue Gegner
  for (const f of [...w.foes]) if (f.id !== not && f.hp > 0 && f.y > -10 && len(f.x - x, f.y - y) < r + STAR_FOES[f.k].size) strike(w, f, dmg, o, f.x, f.y);
}
function hitFoe(w: StarWorld, f: StarFoe, b: StarShot) {
  const s = w.ships[b.o];
  const crit = !!s.up.crit && rnd(w, 100) < 8 * s.up.crit;
  const dmg = b.d * (crit ? 3 : 1) * (s.up.hunter && (f.s === 3 || f.s === 4 || f.s === 0) ? 1 + 0.35 * s.up.hunter : 1);
  if (s.up.frost && !STAR_FOES[f.k].boss && rnd(w, 100) < 20 * s.up.frost) f.frost = 75;
  const before = f.hp;
  strike(w, f, dmg, b.o, b.x, b.y, crit);
  if (before > 0 && f.hp <= 0 && s.up.burst) blast(w, b.o, f.x, f.y, 44 + 8 * s.up.burst, r2(basePower(s) * (0.3 + 0.2 * s.up.burst)), f.id);
}
const target = (w: StarWorld) => {
  const list = w.ships.map((_, i) => i).filter((i) => !w.ships[i].down && !w.ships[i].gone);
  return list.length ? list[rnd(w, list.length)] : 0;
};

// ---------------------------------------------------------------- Schiffe
function moveShip(w: StarWorld, o: number, fresh: boolean) {
  const s = w.ships[o];
  if (s.gone || s.down) return;
  const k = unpackStar(s.i);
  if (s.inv > 0) s.inv--;
  const most = 6.4 * (1 + 0.16 * (s.up.engine ?? 0)) * (s.pull ? 0.45 : 1);
  const step = k.dir === 1 ? -most : k.dir === 2 ? most : k.dir === 3 ? clamp(k.to * 8 - s.x, -most, most) : 0;
  s.x = r2(clamp(s.x + step, 18, STAR_W - 18 - (s.twin ? STAR_TWIN : 0)));
  s.pull = 0;
  if (fresh && k.nova && s.novas > 0 && !w.clear) {
    s.novas--;
    w.bads = [];
    w.ev.push(["nova", s.x, STAR_SHIP_Y]);
    const dmg = r2(11 * foeHp(w) * (1 + 0.25 * (s.up.nova ?? 0)));
    for (const f of [...w.foes]) if (f.hp > 0 && f.y > -10) strike(w, f, STAR_FOES[f.k].boss ? dmg * 5 : dmg, o, f.x, f.y);
  }
  s.wait = r2(s.wait - (w.tick < s.rapid ? 1.8 : 1));
  if (s.wait > 0 || !k.fire || w.clear) return;
  s.wait = r2(Math.max(0, s.wait) + RATE[s.up.rate ?? 0]);
  s.volley++;
  const barrels = 1 + (s.up.cannon ?? 0);
  const dmg = r2(basePower(s) * BARREL[barrels - 1]);
  const pierce = s.up.pierce ?? 0;
  const shot = (x: number, dir: number, d: number, p = pierce) => {
    if (w.shots.length >= MAX_SHOTS) return;
    const [c, v] = runeDir(192 + dir);
    w.shots.push({ o, x: r2(x), y: STAR_SHIP_Y - 16, vx: r2(c * 18), vy: r2(v * 18), d: r2(d), p, h: [] });
  };
  for (const at of s.twin ? [s.x, s.x + STAR_TWIN] : [s.x]) {
    for (let i = 0; i < barrels; i++) shot(at + (i - (barrels - 1) / 2) * 8, 0, dmg);
    const wide = s.up.spread ?? 0;
    for (let i = 0; i < (wide > 2 ? 2 : wide ? 1 : 0); i++) for (const side of [-1, 1]) shot(at + side * 6, side * (9 + i * 9), basePower(s) * (wide > 1 ? 0.5 : 0.35));
  }
  if (s.volley % 2 === 0) for (let i = 0; i < (s.up.drone ?? 0); i++) shot(s.x + (i ? 1 : -1) * 42 + (s.twin && i ? STAR_TWIN : 0), 0, basePower(s) * 0.55, 0);
  if (s.up.rocket && s.volley % 8 === 0) for (let i = 0; i < s.up.rocket; i++) {
    if (w.shots.length < MAX_SHOTS) w.shots.push({ o, x: r2(s.x + (i - (s.up.rocket - 1) / 2) * 14), y: STAR_SHIP_Y - 8, vx: r2((i - (s.up.rocket - 1) / 2) * 3), vy: -7, d: r2(basePower(s) * 2), p: 0, h: [], m: true });
  }
  w.ev.push(["shot", s.x, STAR_SHIP_Y, o]);
}
function moveShots(w: StarWorld) {
  const keep: StarShot[] = [];
  for (const b of w.shots) {
    if (b.m) {
      // Raketen suchen den nächsten Gegner
      let near: StarFoe | null = null;
      let top = 520;
      for (const f of w.foes) {
        const d = len(f.x - b.x, f.y - b.y);
        if (f.hp > 0 && f.y > 0 && d < top) [top, near] = [d, f];
      }
      if (near) {
        const v = Math.min(12, len(b.vx, b.vy) + 0.3);
        const nx = b.vx + ((near.x - b.x) / (top || 1)) * 2.2;
        const ny = b.vy + ((near.y - b.y) / (top || 1)) * 2.2;
        const n = len(nx, ny) || 1;
        b.vx = r2((nx / n) * v);
        b.vy = r2((ny / n) * v);
      }
    }
    // In zwei Teilschritten, damit schnelle Schüsse nichts überspringen
    let ended = false;
    for (let n = 0; n < 2 && !ended; n++) {
      b.x = r2(b.x + b.vx / 2);
      b.y = r2(b.y + b.vy / 2);
      for (const f of w.foes) {
        const size = STAR_FOES[f.k].size + 3;
        if (f.hp <= 0 || Math.abs(f.x - b.x) > size || Math.abs(f.y - b.y) > size || b.h.includes(f.id)) continue;
        if (b.m) blast(w, b.o, b.x, b.y, 34, b.d);
        else hitFoe(w, f, b);
        b.h.push(f.id);
        if (b.p-- > 0 && !b.m) continue;
        ended = true;
        break;
      }
    }
    if (!ended && b.y > -20 && b.y < STAR_H + 20 && b.x > -20 && b.x < STAR_W + 20) keep.push(b);
  }
  w.shots = keep;
}

// ---------------------------------------------------------------- Gegner
const pace = (w: StarWorld) => STAR_LEVELS[w.level].speed;
/** Schüsse von oben werden mit den Leveln schneller, aber nicht beliebig */
const badSpeed = (w: StarWorld) => (4.1 + 0.11 * Math.min(w.depth, 18)) * (0.85 + 0.15 * pace(w));
function bad(w: StarWorld, x: number, y: number, dir: number, v = badSpeed(w), r = 5) {
  if (w.bads.length >= MAX_BADS) return;
  const [c, s] = runeDir(dir);
  w.bads.push({ x: r2(x), y: r2(y), vx: r2(c * v), vy: r2(s * v), r });
}
function aim(w: StarWorld, x: number, y: number): number {
  const list = alive(w);
  if (!list.length) return 64;
  const s = list[rnd(w, list.length)];
  // Nie flacher als etwa 30 Grad: Sonst kämen Schüsse fast waagerecht
  return clamp(runeAngle(s.x - x, STAR_SHIP_Y - y), 22, 106);
}
function ray(w: StarWorld, x: number, y: number, lead = 32, wide = 14) {
  if (w.rays.length < 12) w.rays.push({ x: r2(x), y: r2(y), at: w.tick + lead, end: w.tick + lead + 14, w: wide });
  w.ev.push(["warn", x, y]);
}
function shoot(w: StarWorld, f: StarFoe) {
  const y = f.y + STAR_FOES[f.k].size;
  if (f.frost > 0 && rnd(w, 2)) return;
  switch (f.k) {
    case "spitter":
      bad(w, f.x, y, aim(w, f.x, y));
      break;
    case "weaver":
      for (const d of [54, 74]) bad(w, f.x, y, d, badSpeed(w) * 0.85);
      break;
    case "lancer":
      ray(w, f.x, y);
      break;
    case "shell":
      bad(w, f.x, y, 64, badSpeed(w) * 0.7, 8);
      break;
    default:
      bad(w, f.x, y, 64);
  }
  w.ev.push(["spit", f.x, y]);
}
function moveFormation(w: StarWorld) {
  if (w.style !== "line" || !w.cols) return;
  const list = w.foes.filter((f) => f.s === 2 && f.hp > 0);
  if (!list.length) return;
  if (w.sink > 0) {
    // Zu Beginn zügig herein, später Stück für Stück
    const d = Math.min(w.sink, w.tick < 90 ? 5 : 2);
    w.sink = r2(w.sink - d);
    w.gy = r2(w.gy + d);
  }
  if (w.sink > 0 && w.tick < 90) return;
  const left = 1 - list.length / Math.max(1, w.total);
  const cold = list.filter((f) => f.frost > 0).length / list.length;
  const v = (0.75 + 0.05 * Math.min(w.depth, 20)) * pace(w) * (1 + 2.4 * left * left) * (1 - 0.5 * cold) * (w.tick > STAR_RUSH ? 1.5 : 1);
  w.gx = r2(w.gx + w.dir * v);
  const xs = list.map((f) => w.gx + f.c * GAP_X);
  if ((w.dir > 0 && Math.max(...xs) > STAR_W - 24) || (w.dir < 0 && Math.min(...xs) < 24)) {
    w.dir = -w.dir;
    w.sink = r2(w.sink + 13);
  }
  if (Math.max(...list.map((f) => w.gy + f.r * GAP_Y)) < GROUND) return;
  // Durchgebrochen: Das kostet alle ein Leben, dann drängt die Station die Formation zurück
  w.gy = r2(w.gy - 190);
  w.sink = 0;
  w.bads = [];
  w.ev.push(["breach", STAR_W / 2, GROUND]);
  for (const s of w.ships) hurt(w, s, s.x, true);
}
function startDive(w: StarWorld, f: StarFoe) {
  f.s = 3;
  f.t = 0;
  f.g = target(w);
  f.a = 192;
  // Dreht zur freien Seite ab
  f.p = f.x > STAR_W / 2 ? 8 : 0;
  w.ev.push(["dive", f.x, f.y]);
}
function moveFoe(w: StarWorld, f: StarFoe) {
  const cold = f.frost > 0 ? 0.6 : 1;
  if (f.frost > 0) f.frost--;
  const go = (v: number) => {
    const [c, s] = runeDir(f.a);
    f.x = r2(f.x + c * v);
    f.y = r2(f.y + s * v);
  };
  f.t++;
  const cruise = (7.2 + 0.1 * Math.min(w.depth, 15)) * pace(w);
  if (f.s === 0) {
    if (f.t < 0) return;
    const turn = turnAt(f.p, f.t);
    if (turn === null) f.s = 1;
    else {
      f.a = (f.a + turn + 256) % 256;
      go(7.4);
      if (w.depth > 2 && f.t === 30 && f.id % 4 === 0) shoot(w, f);
    }
    return;
  }
  if (f.s === 1) {
    const [x, y] = slot(w, f);
    const d = len(x - f.x, y - f.y);
    if (d < 9) f.s = 2;
    else {
      f.a = runeAngle(x - f.x, y - f.y);
      f.x = r2(f.x + ((x - f.x) / d) * 8.5);
      f.y = r2(f.y + ((y - f.y) / d) * 8.5);
      return;
    }
  }
  if (f.s === 2) {
    [f.x, f.y] = slot(w, f);
    f.a = 64;
    if (f.k === "medic" && f.t % 80 === 0) {
      let worst: StarFoe | null = null;
      for (const o of w.foes) if (o !== f && o.hp > 0 && o.hp < o.max && len(o.x - f.x, o.y - f.y) < 130 && (!worst || o.hp / o.max < worst.hp / worst.max)) worst = o;
      if (worst) {
        worst.hp = r2(Math.min(worst.max, worst.hp + worst.max * 0.35));
        w.ev.push(["mend", worst.x, worst.y]);
      }
    }
    return;
  }
  if (f.s === 3) {
    const s = w.ships[f.g];
    if (f.t < 20) f.a = (f.a + (f.p & 8 ? -6.4 : 6.4) + 256) % 256;
    else if (f.y < STAR_SHIP_Y - 70) {
      f.a = turnTo(f.a, clamp(runeAngle(s.x - f.x, STAR_SHIP_Y - f.y), 16, 112), f.k === "mite" ? 1.6 : 2.6);
      if (f.k === "weaver") f.a = (f.a + (f.t % 32 < 16 ? 5 : -5) + 256) % 256;
    }
    go((f.t < 20 ? 6 : cruise) * cold * (f.k === "mite" ? 0.8 : 1));
    if (f.k === "catcher" && f.held < 0 && f.p < 16 && f.y > 270 && f.y < 330) {
      f.s = 4;
      f.t = 0;
      return;
    }
    if (f.k !== "mite" && (f.t === 26 || (f.t === 38 && w.depth > 6)) && f.y < STAR_SHIP_Y - 140) shoot(w, f);
    if (f.y > STAR_H + 26 || f.x < -60 || f.x > STAR_W + 60) {
      if (f.k === "mite") {
        // Splitter ohne Platz in der Formation kommen oben wieder herein
        Object.assign(f, { x: 40 + rnd(w, STAR_W - 80), y: -20, a: 64, g: target(w), t: 22 });
        return;
      }
      f.y = -26;
      f.x = slot(w, f)[0];
      f.s = 1;
    }
    return;
  }
  if (f.s === 4) {
    // Fangstrahl: Wer zu lange darin steht, verliert ein Leben und sein Schiff an den Fänger
    if (f.t > 18 && f.t < 84) for (const [i, s] of w.ships.entries()) {
      if (s.down || s.gone || s.inv > 0 || s.twin || s.lives < 2 || f.held >= 0 || w.clear) continue;
      if (Math.abs(s.x - f.x) > 40) continue;
      s.pull = 1;
      f.g = i;
      f.p += 16;
      if (f.p >> 4 < 14) continue;
      f.held = i;
      s.lives--;
      s.inv = 60;
      s.pull = 0;
      w.ev.push(["caught", s.x, STAR_SHIP_Y, s.lives]);
      f.t = 84;
    }
    if (f.t >= 100) {
      f.s = 1;
      f.p &= 15;
    }
    return;
  }
  if (f.k === "courier") {
    f.x = r2(f.x + f.c * 3.4);
    if (f.x < -40 || f.x > STAR_W + 40) f.hp = -1;
    return;
  }
  if (STAR_FOES[f.k].boss) moveBoss(w, f);
}
function moveBoss(w: StarWorld, f: StarFoe) {
  // Unter halber Kraft wird jeder Boss schneller
  const angry = f.hp < f.max / 2;
  const every = (n: number) => f.t % Math.max(2, Math.round((n * (angry ? 0.72 : 1)) / STAR_LEVELS[w.level].fire)) === 0;
  if (f.y < 120 && f.r === 0) {
    f.y = r2(f.y + 3);
    return;
  }
  if (f.r === 0) f.r = 1;
  if (f.r === 1) {
    const v = (f.k === "core" ? 1.1 : 1.7) * pace(w) * (angry ? 1.35 : 1);
    if (!f.c) f.c = rnd(w, 2) ? 1 : -1;
    f.x = r2(f.x + f.c * v);
    if (f.x > STAR_W - 90 || f.x < 90) f.c = f.x > STAR_W / 2 ? -1 : 1;
  }
  const y = f.y + 30;
  switch (f.k) {
    case "queen":
      if (every(58)) {
        const a = aim(w, f.x, y);
        for (const d of angry || w.depth > 5 ? [-24, -12, 0, 12, 24] : [-14, 0, 14]) bad(w, f.x, y, a + d);
        w.ev.push(["spit", f.x, y]);
      }
      if (every(150) && w.foes.length < 5 + 2 * crew(w)) for (const side of angry ? [-1, 0, 1] : [-1, 1]) addFoe(w, "mite", r2(f.x + side * 34), y, { s: 3, a: 64 - side * 30, g: target(w), t: 22 });
      break;
    case "prism":
      if (every(84)) {
        const s = w.ships[target(w)];
        for (const x of [s.x, 60 + rnd(w, STAR_W - 120), ...(angry ? [60 + rnd(w, STAR_W - 120)] : [])]) ray(w, x, y, 34, 16);
      }
      if (every(120)) for (let i = 0; i < 11; i++) bad(w, f.x, y, 9 + i * 11, badSpeed(w) * 0.6, 6);
      break;
    case "ram":
      // Rammt nach Ankündigung senkrecht herab und steigt langsam wieder auf
      if (f.r === 1 && every(130)) {
        f.r = 2;
        f.g = w.tick;
        ray(w, f.x, y, 30, 0);
      } else if (f.r === 2 && w.tick > f.g + 30) {
        f.y = r2(f.y + 17);
        if (f.y > STAR_SHIP_Y - 18) {
          f.r = 3;
          w.ev.push(["slam", f.x, STAR_SHIP_Y]);
          for (const d of [-1, 1]) for (const n of [0, 1, 2]) bad(w, f.x, STAR_SHIP_Y - 40, 192 + d * (18 + n * 14), 5);
        }
      } else if (f.r === 3) {
        f.y = r2(f.y - 5);
        if (f.y <= 120) f.r = 1;
      }
      if (f.r === 1 && every(34)) for (const d of [-26, 26]) bad(w, f.x + d, y, 64, badSpeed(w), 7);
      break;
    case "core": {
      const beat = f.t % 150;
      if (beat < 90 && f.t % (angry ? 5 : 7) === 0) for (const arm of [0, 128]) {
        const a = (f.t * 5 + arm) % 256;
        bad(w, f.x, f.y, a, badSpeed(w) * 0.62, 6);
      }
      if (every(140)) ray(w, w.ships[target(w)].x, y, 34, 18);
      if (every(190) && w.foes.length < 6 + 2 * crew(w)) for (const side of [-1, 1]) addFoe(w, "mite", r2(f.x + side * 50), y, { s: 3, a: 64 - side * 30, g: target(w), t: 22 });
    }
  }
}
function attack(w: StarWorld) {
  const { fire } = STAR_LEVELS[w.level];
  const rush = w.tick > STAR_RUSH;
  const list = w.foes.filter((f) => f.s === 2 && f.hp > 0);
  if (w.tick >= w.next && list.length && (w.style === "line" ? w.tick > 60 : true)) {
    const base = w.style === "line" ? 40 : 58;
    w.next = w.tick + Math.max(5, Math.round((base - 1.5 * Math.min(w.depth, 18) + rnd(w, 14)) / fire / (1 + 0.3 * (crew(w) - 1)) / (rush ? 1.6 : 1)));
    let f = list[rnd(w, list.length)];
    // In der Formation schießt immer, wer in seiner Spalte ganz unten steht
    if (w.style === "line") for (const o of list) if (o.c === f.c && o.r > f.r) f = o;
    shoot(w, f);
  }
  if (w.style !== "dive" || !w.cols) return;
  const coming = w.foes.some((f) => f.s === 0 && f.hp > 0);
  if (w.dive === 0) w.dive = 150;
  if (w.tick < w.dive || !list.length || (coming && w.depth < 4)) return;
  const few = list.length <= 4;
  w.dive = w.tick + Math.max(16, Math.round((104 - 3.4 * Math.min(w.depth, 16) + rnd(w, 24)) / fire / (1 + 0.25 * (crew(w) - 1)) / (rush || few ? 1.8 : 1)));
  const n = Math.min(list.length, 1 + rnd(w, w.depth > 5 ? 3 : 2));
  for (let i = 0; i < n; i++) {
    const f = list[rnd(w, list.length)];
    if (f.s === 2) startDive(w, f);
  }
}

// ---------------------------------------------------------------- Schritt
function moveBads(w: StarWorld) {
  const wall = (x: number, y: number, power: number): boolean => {
    if (y < STAR_WALL_Y || y >= STAR_WALL_Y + STAR_WALL_ROWS * STAR_CELL) return false;
    for (let i = 0; i < w.walls.length; i++) {
      const c = Math.floor((x - starWallX(i)) / STAR_CELL);
      if (c < 0 || c >= STAR_WALL_COLS) continue;
      const at = Math.floor((y - STAR_WALL_Y) / STAR_CELL) * STAR_WALL_COLS + c;
      if (!w.walls[i][at]) return false;
      w.walls[i][at] = Math.max(0, w.walls[i][at] - power);
      w.ev.push(["chip", x, y]);
      return true;
    }
    return false;
  };
  w.bads = w.bads.filter((b) => {
    b.x = r2(b.x + b.vx);
    b.y = r2(b.y + b.vy);
    if (b.y > STAR_H + 10 || b.y < -30 || b.x < -10 || b.x > STAR_W + 10) return false;
    if (w.walls.length && wall(b.x, b.y, b.r > 6 ? 2 : 1)) return false;
    if (Math.abs(b.y - STAR_SHIP_Y) > 12 + b.r) return true;
    for (const s of w.ships) if (!s.down && !s.gone && reach(s, b.x, b.r - 4)) {
      hurt(w, s, b.x);
      return false;
    }
    return true;
  });
  for (const r of w.rays) if (r.w && w.tick >= r.at) {
    if (w.tick === r.at) w.ev.push(["ray", r.x, r.y]);
    for (const s of w.ships) if (reach(s, r.x, r.w / 2 - 6)) hurt(w, s, r.x);
  }
  w.rays = w.rays.filter((r) => w.tick < r.end);
  // Gegner rammen Schiffe und fressen sich durch die Mauern
  for (const f of w.foes) {
    const size = STAR_FOES[f.k].size;
    if (f.hp <= 0 || f.y + size < STAR_WALL_Y) continue;
    if (w.walls.length && f.s === 2) for (const dx of [-8, 0, 8]) for (const dy of [0, 8]) wall(f.x + dx, f.y + dy, 9);
    if (Math.abs(f.y - STAR_SHIP_Y) > size + 9) continue;
    for (const [o, s] of w.ships.entries()) if (!s.down && !s.gone && !s.inv && reach(s, f.x, size - 6)) {
      hurt(w, s, f.x);
      if (!STAR_FOES[f.k].boss) strike(w, f, r2(30 * foeHp(w)), o, f.x, f.y);
    }
  }
}
function moveDrops(w: StarWorld) {
  w.drops = w.drops.filter((d) => {
    d.y = r2(d.y + 3);
    const lucky = alive(w).filter((s) => s.up.salvage);
    if (lucky.length && d.y > 200) {
      const s = lucky.reduce((a, b) => (Math.abs(a.x - d.x) <= Math.abs(b.x - d.x) ? a : b));
      d.x = r2(d.x + clamp(s.x - d.x, -2.4 * s.up.salvage, 2.4 * s.up.salvage));
    }
    if (d.y > STAR_H + 14) return false;
    if (Math.abs(d.y - STAR_SHIP_Y) > 22) return true;
    const s = alive(w).find((x) => reach(x, d.x, 14));
    if (!s) return true;
    if (d.k === "rapid") s.rapid = w.tick + 9 * STAR_HZ;
    else if (d.k === "guard") s.guard = true;
    else if (d.k === "nova") s.novas = Math.min(STAR_MAX_NOVAS, s.novas + 1);
    else if (s.lives < s.max) s.lives++;
    else w.score += 100;
    w.ev.push(["drop", d.x, d.y, 0, d.k]);
    return false;
  });
}
/** Ein Schritt. inputs: neue Eingaben je Platz, sonst gilt die letzte weiter */
export function stepStar(w: StarWorld, inputs: Record<number, number> = {}) {
  w.ev = [];
  if (w.over) return;
  w.tick++;
  for (const [o, s] of w.ships.entries()) {
    if (inputs[o] !== undefined) s.i = inputs[o];
    moveShip(w, o, inputs[o] !== undefined);
  }
  moveFormation(w);
  if (!w.clear) {
    if (w.tick === w.courier) {
      const right = rnd(w, 2) === 1;
      addFoe(w, "courier", right ? STAR_W + 30 : -30, 28, { c: right ? -1 : 1 });
      w.ev.push(["courier", 0, 0]);
    }
    attack(w);
    if (w.tick >= STAR_STORM && (w.tick - STAR_STORM) % 150 === 0) {
      w.ev.push(["breach", STAR_W / 2, GROUND]);
      for (const s of w.ships) hurt(w, s, s.x, true);
    }
  }
  for (const f of [...w.foes]) if (f.hp > 0) moveFoe(w, f);
  moveShots(w);
  moveBads(w);
  moveDrops(w);
  w.foes = w.foes.filter((f) => f.hp > 0);
  if (w.clear) {
    // Kurz ausklingen lassen, damit noch Kapseln ankommen
    if (--w.clear === 0) w.over = 1;
  } else if (!w.foes.some(counted)) {
    w.clear = CLEAR_TICKS;
    w.bads = [];
    w.rays = [];
    w.ev.push(["clear", 0, 0]);
  } else if (!alive(w).length) {
    w.over = 2;
  }
}
export interface StarTurn { k: number; s: number; i: number }
/** Rechnet bis zum Schritt tick mit den Eingaben, die zu ihrem Schritt gelten */
export function runStar(w: StarWorld, turns: StarTurn[], tick: number) {
  while (w.tick < tick && !w.over) {
    const now: Record<number, number> = {};
    for (const t of turns) if (t.k === w.tick) now[t.s] = t.i;
    stepStar(w, now);
  }
}

// ---------------------------------------------------------------- Aufzeichnung
export const STAR_MAX_INPUT = 90_000;
/** Eingaben als Text: Schritte seit der letzten Änderung und die neue Eingabe, beides zur Basis 36 */
export class StarRecorder {
  private out: string[] = [];
  private last = 0;
  private now = 0;
  private size = 0;
  /** Eingabe für diesen Schritt; undefined = unverändert */
  push(tick: number, input: number): number | undefined {
    if (input === this.now || this.size >= STAR_MAX_INPUT - 12) return undefined;
    const item = (tick - this.last).toString(36) + "." + input.toString(36);
    this.out.push(item);
    this.size += item.length + 1;
    this.last = tick;
    this.now = input;
    return input;
  }
  toString() {
    return this.out.join(",");
  }
}
/** Spielt ein Level allein nach. null = Eingaben ungültig */
export function replayStar(setup: StarSetup, input: string): StarWorld | null {
  if (input.length > STAR_MAX_INPUT) return null;
  const turns: [number, number][] = [];
  let at = 0;
  for (const part of input ? input.split(",") : []) {
    const m = /^([0-9a-z]{1,4})\.([0-9a-z]{1,3})$/.exec(part);
    const i = m ? parseInt(m[2], 36) : -1;
    if (!m || !validStarInput(i)) return null;
    at += parseInt(m[1], 36);
    turns.push([at, i]);
  }
  const w = newStarLevel(setup);
  let n = 0;
  while (!w.over) {
    let now: Record<number, number> = {};
    while (n < turns.length && turns[n][0] <= w.tick) now = { 0: turns[n++][1] };
    stepStar(w, now);
  }
  return w;
}
