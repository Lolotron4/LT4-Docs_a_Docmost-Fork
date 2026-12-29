// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Datenputz": mit dem Schreibkopf durch einen verseuchten Sektor fahren, Viren abschießen, Cluster reparieren.
// Dazwischen Knoten und Module ausbauen.
//
// Der Browser spielt einen Einsatz vor und schickt nur die Eingaben (ein Zeichen je Schritt). Der Server spielt
// sie nach. Darum hier nur Grundrechenarten und Math.sqrt, kein Math.random, Math.sin oder Math.pow.
import { arcadeRandom } from "./blocks";
import {
  SWEEP_CELL, SWEEP_COLS, SWEEP_COMBOS, SWEEP_COS, SWEEP_DIRS, SWEEP_DRIVES, SWEEP_FOES, SWEEP_H, SWEEP_HZ, SWEEP_MAX_TICKS, SWEEP_MOD_COST, SWEEP_MODS, SWEEP_NODES, SWEEP_ROWS, SWEEP_SECTORS,
  SWEEP_SIN, SWEEP_TRIALS, SWEEP_W, SweepFoeKind, SweepMod, SweepNode, sweepPow,
} from "./sweep-data";

/** Was zwischen den Einsätzen bleibt */
export interface SweepSave {
  /** Schritte (Einsätze und Käufe) bisher */
  n: number;
  /** Einsätze und Spielzeit darin */
  runs: number;
  ticks: number;
  bits: number;
  total: number;
  cores: number;
  kills: number;
  /** so viele Sektoren sind sauber */
  best: number;
  /** bestandene Prüfungen je Sektor als Bits */
  trials: number[];
  nodes: Partial<Record<SweepNode, number>>;
  mods: Partial<Record<SweepMod, number>>;
  /** eingesetzte Module */
  slots: SweepMod[];
}
export const newSweepSave = (): SweepSave => ({ n: 0, runs: 0, ticks: 0, bits: 0, total: 0, cores: 0, kills: 0, best: 0, trials: [], nodes: {}, mods: {}, slots: [] });

const nodeOf = (id: string) => SWEEP_NODES.find((x) => x.id === id);
export const sweepLevel = (s: SweepSave, id: SweepNode) => s.nodes[id] ?? 0;
/** Preis der nächsten Stufe, null = fertig ausgebaut */
export function sweepNodeCost(s: SweepSave, id: SweepNode): number | null {
  const n = nodeOf(id)!;
  const lv = sweepLevel(s, id);
  return lv >= n.max ? null : Math.round(n.cost * sweepPow(n.grow, lv));
}
export const sweepOpen = (s: SweepSave, id: SweepNode) => {
  const { from } = nodeOf(id)!;
  return !from.length || (from as readonly SweepNode[]).some((x) => sweepLevel(s, x) > 0);
};
export const sweepModCost = (s: SweepSave, id: SweepMod): number | null => SWEEP_MOD_COST[s.mods[id] ?? 0] ?? null;
export const sweepSlots = (s: SweepSave) => 1 + sweepLevel(s, "slots");
export const sweepCombos = (slots: readonly string[]) => SWEEP_COMBOS.filter((c) => c.mods.every((m) => slots.includes(m))).map((c) => c.id);

/** Käufe: Knoten, Modul, eingesetzte Module. false = geht nicht */
export type SweepBuy = ["node", SweepNode] | ["mod", SweepMod] | ["slots", SweepMod[]];
export function sweepBuy(s: SweepSave, b: SweepBuy): boolean {
  if (!Array.isArray(b)) return false;
  if (b[0] === "node") {
    if (typeof b[1] !== "string" || !nodeOf(b[1]) || !sweepOpen(s, b[1])) return false;
    const cost = sweepNodeCost(s, b[1]);
    if (cost === null || s.bits < cost) return false;
    s.bits -= cost;
    s.nodes[b[1]] = sweepLevel(s, b[1]) + 1;
  } else if (b[0] === "mod") {
    if (!SWEEP_MODS.includes(b[1])) return false;
    const cost = sweepModCost(s, b[1]);
    if (cost === null || s.cores < cost) return false;
    s.cores -= cost;
    s.mods[b[1]] = (s.mods[b[1]] ?? 0) + 1;
    if (s.mods[b[1]] === 1 && s.slots.length < sweepSlots(s)) s.slots.push(b[1]);
  } else if (b[0] === "slots") {
    const list = b[1];
    if (!Array.isArray(list) || list.length > sweepSlots(s) || new Set(list).size !== list.length || list.some((m) => !SWEEP_MODS.includes(m) || !s.mods[m])) return false;
    s.slots = [...list];
  } else return false;
  s.n++;
  return true;
}

export interface SweepStats {
  dmg: number;
  /** Schritte zwischen zwei Schüssen */
  wait: number;
  range: number;
  crit: number;
  critX: number;
  barrels: number;
  hp: number;
  armor: number;
  /** Heilung je Schritt */
  regen: number;
  /** Pause der Quarantäne in Schritten, 0 = nicht vorhanden */
  pulse: number;
  lives: number;
  magnet: number;
  bits: number;
  bonus: number;
  speed: number;
  head: number;
  fix: number;
}
export function sweepStats(s: SweepSave): SweepStats {
  const lv = (id: SweepNode) => sweepLevel(s, id);
  const kernel = sweepPow(1.18, lv("kernel"));
  const heavy = s.slots.includes("heavy") ? s.mods.heavy! : 0;
  const rapid = s.slots.includes("rapid") ? s.mods.rapid! : 0;
  const combos = sweepCombos(s.slots);
  return {
    dmg: 5 * sweepPow(1.2, lv("power")) * kernel * (heavy ? 1.85 + heavy * 0.25 : 1) * (rapid ? 0.85 : 1) * (combos.includes("rail") ? 1.3 : 1),
    wait: (13 / sweepPow(1.09, lv("rate"))) * (heavy ? 1.5 : 1) / (rapid ? 1.3 + rapid * 0.15 : 1),
    range: 150 + 18 * lv("range"),
    crit: 5 * lv("crit"),
    critX: 1.8 + 0.3 * lv("critical"),
    barrels: 1 + lv("barrel"),
    hp: Math.round(50 * sweepPow(1.16, lv("hp")) * kernel),
    armor: sweepPow(0.93, lv("armor")),
    regen: (0.004 * lv("regen")) / SWEEP_HZ,
    pulse: lv("pulse") ? (14 - 2 * (lv("pulse") - 1)) * SWEEP_HZ : 0,
    lives: lv("backup"),
    magnet: 38 + 16 * lv("magnet"),
    bits: 1 + 0.2 * lv("bits"),
    bonus: 1 + 0.4 * lv("bonus"),
    speed: 3.6 + 0.3 * lv("speed"),
    head: lv("head"),
    fix: 1.75 + 0.75 * lv("fix"),
  };
}

export interface SweepFoe {
  id: number;
  k: SweepFoeKind;
  x: number;
  y: number;
  /** Ort im Schritt davor, für die Anzeige */
  ox: number;
  oy: number;
  hp: number;
  max: number;
  /** Schritte bis zum nächsten Angriff */
  wait: number;
  /** Anlauf des Trojaners: Richtung und Restschritte */
  dx: number;
  dy: number;
  dash: number;
  cold: number;
  /** ab diesem Schritt verletzen ihn die Satelliten wieder */
  orbit: number;
  /** taucht erst auf: Schritte, in denen er noch nichts tut */
  born: number;
}
export interface SweepShot {
  x: number;
  y: number;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  dmg: number;
  crit: boolean;
  /** verbleibende Strecke in Schritten und Treffer */
  left: number;
  hits: number;
  seen: number[];
}
export interface SweepBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
}
export interface SweepDrop {
  x: number;
  y: number;
  bits: number;
  /** wird gerade angezogen */
  on: boolean;
}
/** Für Klänge und Funken */
export type SweepEvent =
  | { k: "shot" | "hurt" | "take" | "pulse" | "backup" | "boss" | "won" | "dead" }
  | { k: "hit" | "crit"; x: number; y: number }
  | { k: "blast"; x: number; y: number; r: number }
  | { k: "kill"; x: number; y: number; foe: SweepFoeKind }
  | { k: "zap"; x: number; y: number; tx: number; ty: number }
  | { k: "fix"; c: number };
export interface SweepRun {
  sector: number;
  trial: number;
  stats: SweepStats;
  mods: Partial<Record<SweepMod, number>>;
  combos: string[];
  hard: number;
  t: number;
  max: number;
  x: number;
  y: number;
  ox: number;
  oy: number;
  /** Blickrichtung (Einheitsvektor) */
  ax: number;
  ay: number;
  hp: number;
  safe: number;
  lives: number;
  fire: number;
  pulse: number;
  /** 1 = verseucht */
  cells: number[];
  left: number;
  first: number;
  /** angefangener Cluster: Bruchteile der Reparatur zählen beim nächsten Virus mit */
  owed: number;
  foes: SweepFoe[];
  shots: SweepShot[];
  bullets: SweepBullet[];
  drops: SweepDrop[];
  spawn: number;
  boss: "none" | "waiting" | "here" | "gone";
  bits: number;
  kills: number;
  ids: number;
  spin: number;
  over: "" | "won" | "dead" | "time";
  events: SweepEvent[];
  random: (n: number) => number;
}

export const SWEEP_HARD: Record<string, number> = { easy: 0.7, medium: 1, hard: 1.4 };
const MAX_FOES = 46;
const MAX_BULLETS = 200;
const MAX_SHOTS = 90;
const START = { x: SWEEP_W / 2, y: SWEEP_H / 2 };
export const sweepBossSector = (sector: number) => sector % SWEEP_SECTORS === SWEEP_SECTORS - 1;
export const sweepDrive = (sector: number) => Math.floor(sector / SWEEP_SECTORS);
const foeHp = (r: SweepRun, k: SweepFoeKind) => SWEEP_FOES[k].hp * sweepPow(1.42, r.sector) * r.hard;
const foeDmg = (r: SweepRun, k: SweepFoeKind) => SWEEP_FOES[k].dmg * sweepPow(1.17, r.sector) * r.hard;
const foeBits = (r: SweepRun, k: SweepFoeKind) => SWEEP_FOES[k].bits * sweepPow(1.27, r.sector);

/** Darf dieser Einsatz sein? trial = 0 ohne Prüfung, sonst 1–3 (nur in sauberen Sektoren) */
export const sweepAllowed = (s: SweepSave, sector: number, trial: number) =>
  Number.isInteger(sector) && Number.isInteger(trial) && sector >= 0 && sector <= s.best && trial >= 0 && trial <= SWEEP_TRIALS && (trial === 0 || sector < s.best);

/** Neuer Einsatz. limit = so viele Schritte sind noch übrig (Spiele auf Zeit) */
export function newSweepRun(s: SweepSave, seed: number, level: string, sector: number, trial = 0, limit = SWEEP_MAX_TICKS): SweepRun {
  const random = arcadeRandom(seed + s.runs * 7_919 + sector * 104_729);
  const stats = sweepStats(s);
  if (trial === 3) {
    stats.hp = Math.max(1, Math.round(stats.hp / 3));
    stats.regen = 0;
    stats.lives = 0;
  }
  const mods: SweepRun["mods"] = {};
  for (const m of s.slots) mods[m] = s.mods[m];
  const r: SweepRun = {
    sector, trial, stats, mods, combos: sweepCombos(s.slots), hard: SWEEP_HARD[level] ?? 1, t: 0, max: Math.min(limit, SWEEP_MAX_TICKS), ...START, ox: START.x, oy: START.y, ax: 0, ay: -1, hp: stats.hp, safe: 0, lives: stats.lives,
    fire: 0, pulse: 0, cells: Array(SWEEP_COLS * SWEEP_ROWS).fill(0), left: 0, first: 0, owed: 0, foes: [], shots: [], bullets: [], drops: [], spawn: 20, boss: sweepBossSector(sector) ? "waiting" : "none", bits: 0, kills: 0, ids: 0,
    spin: 0, over: "", events: [], random,
  };
  // Verseuchte Flecken wachsen aus einigen Keimen, nie direkt am Start
  const want = Math.min(380, 44 + sector * 14);
  const near = (c: number) => Math.abs((c % SWEEP_COLS) - SWEEP_COLS / 2 + 0.5) < 4 && Math.abs(Math.floor(c / SWEEP_COLS) - SWEEP_ROWS / 2 + 0.5) < 4;
  const edge: number[] = [];
  const add = (c: number) => {
    if (r.cells[c] || near(c)) return;
    r.cells[c] = 1;
    r.left++;
    edge.push(c);
  };
  const seeds = 4 + random(4);
  for (let i = 0; i < seeds; i++) add(random(r.cells.length));
  while (r.left < want) {
    if (!edge.length) add(random(r.cells.length));
    else {
      const c = edge[random(edge.length)];
      const x = (c % SWEEP_COLS) + [1, -1, 0, 0][random(4)];
      const y = Math.floor(c / SWEEP_COLS) + [0, 0, 1, -1][random(4)];
      if (x >= 0 && y >= 0 && x < SWEEP_COLS && y < SWEEP_ROWS) add(y * SWEEP_COLS + x);
      if (random(12) === 0) add(random(r.cells.length));
    }
  }
  r.first = r.left;
  return r;
}

const cellAt = (x: number, y: number) => Math.min(SWEEP_ROWS - 1, Math.max(0, Math.floor(y / SWEEP_CELL))) * SWEEP_COLS + Math.min(SWEEP_COLS - 1, Math.max(0, Math.floor(x / SWEEP_CELL)));
function mend(r: SweepRun, c: number) {
  if (!r.cells[c]) return;
  r.cells[c] = 0;
  r.left--;
  r.events.push({ k: "fix", c });
}
/** Repariert die n nächsten verseuchten Cluster */
function mendNear(r: SweepRun, x: number, y: number, n: number) {
  for (let i = 0; i < n && r.left; i++) {
    let best = -1;
    let far = Infinity;
    for (let c = 0; c < r.cells.length; c++) {
      if (!r.cells[c]) continue;
      const dx = ((c % SWEEP_COLS) + 0.5) * SWEEP_CELL - x;
      const dy = (Math.floor(c / SWEEP_COLS) + 0.5) * SWEEP_CELL - y;
      const d = dx * dx + dy * dy;
      if (d < far) {
        far = d;
        best = c;
      }
    }
    mend(r, best);
  }
}
function addFoe(r: SweepRun, k: SweepFoeKind, x: number, y: number, born = 22) {
  const hp = foeHp(r, k);
  const R = SWEEP_FOES[k].r;
  const px = Math.max(R, Math.min(SWEEP_W - R, x));
  const py = Math.max(R, Math.min(SWEEP_H - R, y));
  r.foes.push({ id: ++r.ids, k, x: px, y: py, ox: px, oy: py, hp, max: hp, wait: 40 + r.random(40), dx: 0, dy: 0, dash: 0, cold: 0, orbit: 0, born });
}
/** Viren kommen aus einem verseuchten Cluster, möglichst nicht direkt neben dem Schreibkopf */
function spawn(r: SweepRun) {
  if (r.foes.length >= MAX_FOES) return;
  const list: number[] = [];
  for (let c = 0; c < r.cells.length; c++) if (r.cells[c]) list.push(c);
  if (!list.length) return;
  let c = list[r.random(list.length)];
  for (let i = 0; i < 4; i++) {
    const dx = ((c % SWEEP_COLS) + 0.5) * SWEEP_CELL - r.x;
    const dy = (Math.floor(c / SWEEP_COLS) + 0.5) * SWEEP_CELL - r.y;
    if (dx * dx + dy * dy > 90 * 90) break;
    c = list[r.random(list.length)];
  }
  const x = ((c % SWEEP_COLS) + 0.5) * SWEEP_CELL;
  const y = (Math.floor(c / SWEEP_COLS) + 0.5) * SWEEP_CELL;
  const kinds = (Object.keys(SWEEP_FOES) as SweepFoeKind[]).filter((k) => SWEEP_FOES[k].bag && SWEEP_FOES[k].from <= r.sector);
  let pick = r.random(kinds.reduce((n, k) => n + SWEEP_FOES[k].bag, 0));
  const kind = kinds.find((k) => (pick -= SWEEP_FOES[k].bag) < 0)!;
  if (kind === "spam") for (let i = 0; i < 4; i++) addFoe(r, "spam", x + (i % 2) * 14 - 7, y + (i > 1 ? 14 : 0) - 7);
  else addFoe(r, kind, x, y);
}
function bullet(r: SweepRun, x: number, y: number, dx: number, dy: number, speed: number) {
  if (r.bullets.length >= MAX_BULLETS) return;
  const v = speed * (r.trial === 2 ? 1.35 : 1);
  r.bullets.push({ x, y, vx: dx * v, vy: dy * v });
}
/** Gleichmäßiger Kranz aus n Geschossen */
function ring(r: SweepRun, f: SweepFoe, n: number, speed: number, turn: number) {
  const count = r.trial === 2 ? Math.round(n * 1.5) : n;
  for (let i = 0; i < count; i++) {
    const a = (Math.floor((i * SWEEP_DIRS) / count) + turn) % SWEEP_DIRS;
    bullet(r, f.x, f.y, SWEEP_COS[a], SWEEP_SIN[a], speed);
  }
}
/** Fächer in Richtung des Schreibkopfs */
function fan(r: SweepRun, f: SweepFoe, n: number, speed: number) {
  const dx = r.x - f.x;
  const dy = r.y - f.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  const count = r.trial === 2 ? n + 2 : n;
  for (let i = 0; i < count; i++) {
    // seitlich verschoben statt gedreht, das kommt ohne Winkel aus
    const s = (i - (count - 1) / 2) * 0.24;
    const vx = dx / d - (dy / d) * s;
    const vy = dy / d + (dx / d) * s;
    const l = Math.sqrt(vx * vx + vy * vy);
    bullet(r, f.x, f.y, vx / l, vy / l, speed);
  }
}
function kill(r: SweepRun, f: SweepFoe) {
  f.hp = 0;
  r.kills++;
  r.events.push({ k: "kill", x: f.x, y: f.y, foe: f.k });
  const bits = foeBits(r, f.k);
  if (r.drops.length < 120) r.drops.push({ x: f.x, y: f.y, bits, on: false });
  else r.drops[r.drops.length - 1].bits += bits;
  const part = SWEEP_FOES[f.k].fix;
  r.owed += r.stats.fix * part;
  const whole = Math.floor(r.owed);
  r.owed -= whole;
  mendNear(r, f.x, f.y, whole);
  if (r.mods.leech && r.trial !== 3) r.hp = Math.min(r.stats.hp, r.hp + r.stats.hp * 0.004 * r.mods.leech);
  if (f.k === "worm") for (let i = 0; i < 3; i++) addFoe(r, "spam", f.x + (i - 1) * 12, f.y + (i % 2) * 10, 6);
  if (f.k === "boss") {
    r.boss = "gone";
    r.bullets = [];
  }
}
function wound(r: SweepRun, f: SweepFoe, dmg: number) {
  if (f.hp <= 0) return;
  f.hp -= dmg * (f.cold && r.combos.includes("storm") ? 1.5 : 1);
  if (f.hp <= 0) kill(r, f);
}
function hit(r: SweepRun, s: SweepShot, f: SweepFoe) {
  const { mods } = r;
  r.events.push({ k: s.crit ? "crit" : "hit", x: s.x, y: s.y });
  if (mods.frost) f.cold = 30 + 15 * mods.frost;
  wound(r, f, s.dmg);
  if (mods.blast) {
    const R = (30 + 7 * mods.blast) * (r.combos.includes("rockets") ? 1.6 : 1);
    r.events.push({ k: "blast", x: s.x, y: s.y, r: R });
    for (const o of [...r.foes]) {
      const dx = o.x - s.x;
      const dy = o.y - s.y;
      if (o !== f && dx * dx + dy * dy < (R + SWEEP_FOES[o.k].r) * (R + SWEEP_FOES[o.k].r)) wound(r, o, s.dmg * 0.5);
    }
  }
  if (mods.chain) {
    const jumps = (1 + mods.chain) * (r.combos.includes("storm") ? 2 : 1);
    const done = new Set([f.id]);
    let at: { x: number; y: number } = f;
    for (let i = 0; i < jumps; i++) {
      const next = nearest(r, at.x, at.y, 90, done);
      if (!next) break;
      done.add(next.id);
      r.events.push({ k: "zap", x: at.x, y: at.y, tx: next.x, ty: next.y });
      if (mods.frost) next.cold = 30 + 15 * mods.frost;
      at = next;
      wound(r, next, s.dmg * 0.4);
    }
  }
}
function nearest(r: SweepRun, x: number, y: number, range: number, skip?: Set<number>): SweepFoe | null {
  let best: SweepFoe | null = null;
  let far = range * range;
  for (const f of r.foes) {
    if (f.hp <= 0 || skip?.has(f.id)) continue;
    const dx = f.x - x;
    const dy = f.y - y;
    const d = dx * dx + dy * dy;
    if (d < far) {
      far = d;
      best = f;
    }
  }
  return best;
}
const SHOT_SPEED = 11;
/** [cos, sin] für die Seitenschüsse: 14 und 28 Grad */
const SIDE = [[0.970296, 0.241922], [0.882948, 0.469472]];
function shoot(r: SweepRun, f: SweepFoe) {
  const dx = f.x - r.x;
  const dy = f.y - r.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  r.ax = dx / d;
  r.ay = dy / d;
  const { stats, mods, combos } = r;
  const push = (ax: number, ay: number, dmg: number, side = 0) => {
    if (r.shots.length >= MAX_SHOTS) return;
    const crit = r.random(100) < stats.crit;
    const x = r.x - r.ay * side + ax * 8;
    const y = r.y + r.ax * side + ay * 8;
    r.shots.push({
      x, y, ox: x, oy: y, vx: ax * SHOT_SPEED, vy: ay * SHOT_SPEED, dmg: dmg * (crit ? stats.critX : 1), crit, left: Math.ceil((stats.range * 1.25) / SHOT_SPEED),
      hits: combos.includes("rail") ? 999 : 1 + (mods.pierce ? 1 + mods.pierce : 0), seen: [],
    });
  };
  for (let i = 0; i < stats.barrels; i++) push(r.ax, r.ay, stats.dmg, (i - (stats.barrels - 1) / 2) * 9);
  if (mods.split) {
    const dmg = stats.dmg * (combos.includes("swarm") ? 1 : 0.35 + 0.1 * mods.split);
    for (const [c, s] of combos.includes("hail") ? SIDE : SIDE.slice(0, 1)) {
      push(r.ax * c - r.ay * s, r.ay * c + r.ax * s, dmg);
      push(r.ax * c + r.ay * s, r.ay * c - r.ax * s, dmg);
    }
  }
  r.events.push({ k: "shot" });
}
function hurt(r: SweepRun, dmg: number) {
  if (r.safe > 0 || r.over) return;
  r.hp -= dmg * r.stats.armor;
  r.safe = 16;
  r.events.push({ k: "hurt" });
  if (r.hp > 0) return;
  if (r.lives > 0) {
    r.lives--;
    r.hp = r.stats.hp / 2;
    r.safe = 60;
    r.bullets = [];
    r.events.push({ k: "backup" });
    return;
  }
  r.hp = 0;
  r.over = "dead";
  r.events.push({ k: "dead" });
}
/** Radius der Satelliten und ihre Orte */
export function sweepOrbit(r: SweepRun): { x: number; y: number }[] {
  if (!r.mods.orbit) return [];
  const n = 1 + r.mods.orbit;
  return Array.from({ length: n }, (_, i) => {
    const a = (r.spin + Math.floor((i * SWEEP_DIRS) / n)) % SWEEP_DIRS;
    return { x: r.x + SWEEP_COS[a] * 46, y: r.y + SWEEP_SIN[a] * 46 };
  });
}
export const SWEEP_PULSE_R = 135;

function bossAct(r: SweepRun, f: SweepFoe) {
  const kind = sweepDrive(r.sector) % SWEEP_DRIVES;
  const angry = f.hp < f.max / 2;
  const every = (n: number) => r.t % (angry ? Math.round(n * 0.7) : n) === 0;
  if (kind === 0 && every(44)) fan(r, f, 3, 3.4);
  if (kind === 1 && every(56)) ring(r, f, 14, 3, r.t % 5);
  // Doppelspirale
  if ((kind === 2 || kind === 4) && r.t % 3 === 0 && r.t % 150 < 96) {
    const a = (Math.floor(r.t / 3) * 5) % SWEEP_DIRS;
    for (const o of angry ? [0, 21, 42] : [0, 32]) bullet(r, f.x, f.y, SWEEP_COS[(a + o) % SWEEP_DIRS], SWEEP_SIN[(a + o) % SWEEP_DIRS], 3);
  }
  if (kind === 3) {
    if (every(90)) for (let i = 0; i < 4 && r.foes.length < MAX_FOES; i++) addFoe(r, "spam", f.x + (i - 1.5) * 18, f.y + 26, 10);
    if (every(70)) ring(r, f, 10, 3.2, r.t % 6);
  }
  if (kind === 4 && every(80)) fan(r, f, 5, 3.8);
}
function moveFoe(r: SweepRun, f: SweepFoe) {
  f.ox = f.x;
  f.oy = f.y;
  if (f.born > 0) {
    f.born--;
    return;
  }
  const def = SWEEP_FOES[f.k];
  const dx = r.x - f.x;
  const dy = r.y - f.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  let speed = def.speed * Math.min(1.5, 1 + r.sector * 0.025) * (f.cold ? (f.k === "boss" ? 0.8 : 0.55) : 1);
  if (f.cold) f.cold--;
  let mx = dx / d;
  let my = dy / d;
  if (f.k === "spy") {
    // hält Abstand und kreist
    if (d < 130) [mx, my] = [-mx, -my];
    else if (d < 175) [mx, my] = f.id % 2 ? [-my, mx] : [my, -mx];
    if (--f.wait <= 0 && d < 260) {
      f.wait = 62;
      fan(r, f, 1, 3.6);
    }
  } else if (f.k === "ring") {
    if (--f.wait <= 0) {
      f.wait = 95;
      ring(r, f, 9, 2.7, f.id % 7);
    }
  } else if (f.k === "trojan") {
    if (f.dash > 0) {
      f.dash--;
      // erst kurz stehen, dann losstürmen
      speed = f.dash > 14 ? 0 : 6;
      [mx, my] = [f.dx, f.dy];
    } else if (--f.wait <= 0 && d < 190) {
      Object.assign(f, { dash: 34, wait: 80, dx: mx, dy: my });
      speed = 0;
    }
  } else if (f.k === "boss") bossAct(r, f);
  f.x = Math.max(def.r, Math.min(SWEEP_W - def.r, f.x + mx * speed));
  f.y = Math.max(def.r, Math.min(SWEEP_H - def.r, f.y + my * speed));
  if (d < def.r + 7) hurt(r, foeDmg(r, f.k));
}

/** Ein Schritt. dir = 0–63 Richtung, -1 = stehen; pulse = Quarantäne auslösen */
export function stepSweep(r: SweepRun, dir: number, pulse: boolean) {
  if (r.over) return;
  r.t++;
  r.spin = (r.spin + (r.combos.includes("saw") ? 3 : 2)) % SWEEP_DIRS;
  const { stats, mods } = r;
  if (r.safe > 0) r.safe--;
  if (r.pulse > 0) r.pulse--;
  if (stats.regen) r.hp = Math.min(stats.hp, r.hp + stats.hp * stats.regen);
  // Schreibkopf
  r.ox = r.x;
  r.oy = r.y;
  const under = cellAt(r.x, r.y);
  if (dir >= 0) {
    const v = stats.speed * (r.cells[under] && !stats.head ? 0.65 : 1);
    r.x = Math.max(8, Math.min(SWEEP_W - 8, r.x + SWEEP_COS[dir] * v));
    r.y = Math.max(8, Math.min(SWEEP_H - 8, r.y + SWEEP_SIN[dir] * v));
  }
  if (stats.head > 1 && r.cells[under] && r.t % (stats.head > 2 ? 6 : 14) === 0) mend(r, under);
  if (pulse && stats.pulse && !r.pulse) {
    r.pulse = stats.pulse;
    r.events.push({ k: "pulse" });
    const inside = (o: { x: number; y: number }) => (o.x - r.x) * (o.x - r.x) + (o.y - r.y) * (o.y - r.y) < SWEEP_PULSE_R * SWEEP_PULSE_R;
    r.bullets = r.bullets.filter((b) => !inside(b));
    for (const f of [...r.foes]) if (inside(f)) wound(r, f, stats.dmg * 4);
  }
  // Nachschub
  if (r.left && --r.spawn <= 0) {
    r.spawn = Math.max(8, 24 - r.sector * 0.8) * (r.trial === 1 ? 0.55 : 1);
    spawn(r);
  }
  if (!r.left && r.boss === "waiting") {
    r.boss = "here";
    r.events.push({ k: "boss" });
    addFoe(r, "boss", SWEEP_W / 2, r.y > SWEEP_H / 2 ? 60 : SWEEP_H - 60, 40);
  }
  for (const f of [...r.foes]) if (f.hp > 0) moveFoe(r, f);
  // Schießen
  r.fire -= 1;
  if (r.fire <= 0) {
    const f = nearest(r, r.x, r.y, stats.range);
    if (f) {
      r.fire = Math.max(r.fire, -1) + stats.wait;
      shoot(r, f);
    } else r.fire = 0;
  }
  for (const s of r.shots) {
    s.ox = s.x;
    s.oy = s.y;
    if (mods.homing) {
      const f = nearest(r, s.x, s.y, 70 + 20 * mods.homing, new Set(s.seen));
      if (f) {
        const dx = f.x - s.x;
        const dy = f.y - s.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        const vx = s.vx + (dx / d) * 4;
        const vy = s.vy + (dy / d) * 4;
        const l = Math.sqrt(vx * vx + vy * vy) || 1;
        s.vx = (vx / l) * SHOT_SPEED;
        s.vy = (vy / l) * SHOT_SPEED;
      }
    }
    s.x += s.vx;
    s.y += s.vy;
    s.left--;
    const big = mods.heavy ? 4 : 1;
    for (const f of r.foes) {
      if (s.hits <= 0) break;
      if (f.hp <= 0 || s.seen.includes(f.id)) continue;
      const R = SWEEP_FOES[f.k].r + 3 + big;
      const dx = f.x - s.x;
      const dy = f.y - s.y;
      if (dx * dx + dy * dy > R * R) continue;
      s.hits--;
      s.seen.push(f.id);
      hit(r, s, f);
    }
  }
  r.shots = r.shots.filter((s) => s.hits > 0 && s.left > 0 && s.x > -10 && s.y > -10 && s.x < SWEEP_W + 10 && s.y < SWEEP_H + 10);
  if (mods.orbit) {
    const spots = sweepOrbit(r);
    const saw = r.combos.includes("saw");
    for (const f of [...r.foes]) {
      if (f.hp <= 0 || f.orbit > r.t) continue;
      const R = SWEEP_FOES[f.k].r + 8;
      if (!spots.some((p) => (p.x - f.x) * (p.x - f.x) + (p.y - f.y) * (p.y - f.y) < R * R)) continue;
      f.orbit = r.t + (saw ? 5 : 9);
      r.events.push({ k: "hit", x: f.x, y: f.y });
      if (mods.frost) f.cold = 30 + 15 * mods.frost;
      wound(r, f, stats.dmg * (0.7 + 0.15 * mods.orbit));
    }
    if (r.combos.includes("shield")) r.bullets = r.bullets.filter((b) => !spots.some((p) => (p.x - b.x) * (p.x - b.x) + (p.y - b.y) * (p.y - b.y) < 13 * 13));
  }
  r.foes = r.foes.filter((f) => f.hp > 0);
  // Geschosse der Viren
  const dmg = foeDmg(r, "spy");
  for (const b of r.bullets) {
    b.x += b.vx;
    b.y += b.vy;
    if ((b.x - r.x) * (b.x - r.x) + (b.y - r.y) * (b.y - r.y) < 10 * 10 && !r.safe && !r.over) {
      hurt(r, dmg);
      b.x = -99;
    }
  }
  r.bullets = r.bullets.filter((b) => b.x > -8 && b.y > -8 && b.x < SWEEP_W + 8 && b.y < SWEEP_H + 8);
  // Daten einsammeln
  let taken = false;
  for (const p of r.drops) {
    const dx = r.x - p.x;
    const dy = r.y - p.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < stats.magnet) p.on = true;
    if (p.on && d > 9) {
      p.x += (dx / d) * 8;
      p.y += (dy / d) * 8;
    } else if (d <= 9) {
      r.bits += p.bits;
      p.bits = 0;
      taken = true;
    }
  }
  if (taken) {
    r.drops = r.drops.filter((p) => p.bits > 0);
    r.events.push({ k: "take" });
  }
  if (r.over) return;
  if (!r.left && r.boss !== "waiting" && r.boss !== "here") {
    // Sauber: die restlichen Viren verschwinden, liegen gebliebene Daten zählen noch
    for (const p of r.drops) r.bits += p.bits;
    r.drops = [];
    r.over = "won";
    r.events.push({ k: "won" });
  } else if (r.t >= r.max) r.over = "time";
}

export interface SweepReward {
  bits: number;
  cores: number;
  /** erstmals geschafft */
  news: boolean;
}
/** Was ein Einsatz einbringt; ohne ihn schon gutzuschreiben */
export function sweepReward(s: SweepSave, r: SweepRun): SweepReward {
  const won = r.over === "won";
  const extra = won ? 12 * sweepPow(1.27, r.sector) * r.stats.bonus : 0;
  const bits = Math.floor((r.bits * r.stats.bits + extra) * (r.trial && won ? 1.5 : 1));
  const news = won && (r.trial ? !((s.trials[r.sector] ?? 0) & (1 << (r.trial - 1))) : r.sector === s.best);
  return { bits, cores: news ? (r.trial ? 1 : sweepBossSector(r.sector) ? 3 : 1) : 0, news };
}
export function sweepFinish(s: SweepSave, r: SweepRun): SweepReward {
  const got = sweepReward(s, r);
  s.n++;
  s.runs++;
  s.ticks += r.t;
  s.kills += r.kills;
  s.bits += got.bits;
  s.total += got.bits;
  s.cores += got.cores;
  if (got.news) {
    if (r.trial) {
      while (s.trials.length <= r.sector) s.trials.push(0);
      s.trials[r.sector] |= 1 << (r.trial - 1);
    } else s.best = r.sector + 1;
  }
  return got;
}

// Eingaben: ein Zeichen je Schritt. 0 = stehen, 1–64 = Richtung, dazu 65 für die Quarantäne
const BASE = 48;
export const sweepKey = (dir: number, pulse: boolean) => String.fromCharCode(BASE + dir + 1 + (pulse ? SWEEP_DIRS + 1 : 0));
export function readSweepKey(keys: string, i: number): { dir: number; pulse: boolean } | null {
  const v = keys.charCodeAt(i) - BASE;
  if (!(v >= 0 && v < 2 * (SWEEP_DIRS + 1))) return null;
  return { dir: (v % (SWEEP_DIRS + 1)) - 1, pulse: v > SWEEP_DIRS };
}
/** Spielt die Eingaben nach. false = ungültig (falsche Zeichen oder Schritte nach dem Ende) */
export function replaySweep(r: SweepRun, keys: string): boolean {
  if (!keys.length || keys.length > r.max) return false;
  for (let i = 0; i < keys.length; i++) {
    const m = readSweepKey(keys, i);
    if (!m || r.over) return false;
    stepSweep(r, m.dir, m.pulse);
    r.events.length = 0;
  }
  return true;
}
