// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Vormarsch": Reiche breiten sich in Echtzeit über eine Karte aus. Browser und Server rechnen aus demselben Stand und
// denselben Befehlen Schritt für Schritt dasselbe aus. Darum nur Grundrechenarten und Math.sqrt, kein Math.random,
// Math.sin oder Math.pow. Alle MARCH_KEEP Schritte lässt sich der Stand als Text weitergeben (packMarch).
import { marchAreas, marchAround, MarchKind, MarchMap, marchMap, MarchSize, seaField, seaReach, seaRoute } from "./march-map";

/** Schritte je Sekunde */
export const MARCH_HZ = 10;
/** Nur bei Vielfachen davon ist ein Stand mit packMarch vollständig */
export const MARCH_KEEP = 10;
export const MARCH_MAX_NATIONS = 8;
export const MARCH_MAX_BOATS = 3;
export const MARCH_MAX_WARSHIPS = 6;
export const MARCH_MAX_LEVEL = 3;
export const MARCH_PACT = 180 * MARCH_HZ;
const ASK_TIME = 20 * MARCH_HZ;
const TRAITOR_TIME = 30 * MARCH_HZ;
const BUILD_TIME = 4 * MARCH_HZ;
const HOME_R = 4;
/** Mindestabstand der Startplätze */
export const MARCH_HOME_GAP = 12;
export const MARCH_HOMES_TRIES = 24;

export const MARCH_BUILDS = ["city", "harbor", "fort", "base", "shield"] as const;
export type MarchBuild = (typeof MARCH_BUILDS)[number];
export const MARCH_ROCKETS = ["rocket", "big"] as const;
export type MarchRocket = (typeof MARCH_ROCKETS)[number];
export const MARCH_COST = { city: 400, harbor: 350, fort: 250, base: 1500, shield: 900, warship: 400, rocket: 700, big: 3500 };
export const MARCH_RANGE = { fort: 11, shield: 18, warship: 10, rocket: 5, big: 11 };
export const MARCH_EMOTES = 8;

export interface MarchSetup {
  seed: number;
  kind: MarchKind;
  size: MarchSize;
  /** Menschen, dann Computer-Reiche, dann Kleinstaaten: in dieser Reihenfolge nummeriert */
  humans: number;
  nations: number;
  tribes: number;
  level: "easy" | "medium" | "hard";
  mode: "ffa" | "coop" | "teams";
  /** Prozent des Landes zum Sieg */
  goal: number;
  minutes: number;
  rockets: boolean;
  /** Startfelder der Menschen */
  homes: number[];
}
export interface MarchPower {
  troops: number;
  gold: number;
  land: number;
  /** -1 = keins */
  team: number;
  dead: boolean;
  /** lenkt der Computer (auch nach dem Aufgeben) */
  auto: boolean;
  /** bis zu diesem Schritt als Verräter schlechter verteidigt */
  traitor: number;
  home: number;
}
export interface MarchFront {
  s: number;
  /** Gegner, -1 = freies Land */
  to: number;
  n: number;
  x: number;
  y: number;
  near: number;
  /** Felder an der Front; werden regelmäßig neu gesucht und darum nicht gespeichert */
  cells: number[];
}
export interface MarchBuilding {
  id: number;
  b: MarchBuild;
  c: number;
  s: number;
  lv: number;
  /** fertig ab */
  at: number;
  /** wieder einsatzbereit ab */
  rest: number;
}
export interface MarchShip {
  id: number;
  b: "boat" | "trade" | "warship";
  s: number;
  /** Weg von Wasserfeld a nach b, i = schon gefahrene Felder */
  a: number;
  z: number;
  i: number;
  /** Truppen oder Gold */
  n: number;
  /** Boot: Landefeld. Handelsschiff: Besitzer des Zielhafens */
  to: number;
  hp: number;
  rest: number;
}
export interface MarchShot {
  id: number;
  b: MarchRocket;
  s: number;
  from: number;
  to: number;
  at: number;
  hit: number;
}
export interface MarchPact {
  a: number;
  b: number;
  until: number;
  /** wer verlängern möchte */
  more: number[];
}
export type MarchEvent =
  | { e: "blast"; b: MarchRocket; c: number; s: number }
  | { e: "stopped"; c: number }
  | { e: "shell"; from: number; to: number; s: number }
  | { e: "sunk"; c: number; s: number; by: number }
  | { e: "caught"; c: number; s: number; by: number }
  | { e: "landed"; c: number; s: number; to: number }
  | { e: "attack"; s: number; to: number }
  | { e: "dead"; s: number; by: number }
  | { e: "enclosed"; s: number; by: number; n: number; c: number }
  | { e: "pact" | "asked" | "refused" | "broken" | "expired"; s: number; to: number }
  | { e: "gift"; s: number; to: number; gold: boolean; n: number }
  | { e: "trade"; s: number; n: number; c: number }
  | { e: "captured"; b: MarchBuild; s: number; by: number };
export interface MarchWorld {
  set: MarchSetup;
  map: MarchMap;
  t: number;
  /** Nummer des zuletzt ausgeführten Befehls */
  done: number;
  rnd: number;
  /** je Feld Besitzer + 1 */
  owner: Uint8Array;
  pl: MarchPower[];
  fronts: MarchFront[];
  builds: MarchBuilding[];
  ships: MarchShip[];
  shots: MarchShot[];
  pacts: MarchPact[];
  asks: { a: number; b: number; t: number }[];
  scars: { c: number; r: number; t: number }[];
  says: { s: number; e: number; t: number }[];
  id: number;
  over: boolean;
  /** Sieger (Plätze), wenn over */
  best: number[];
  events: MarchEvent[];
}
interface Base {
  /** laufende Nummer ab 1 */
  n: number;
  /** Schritt, zu dem der Befehl gilt */
  k: number;
  s: number;
}
export type MarchCommand =
  | { t: "go"; c: number; p: number }
  | { t: "stop"; to: number }
  | { t: "build"; b: MarchBuild | "warship"; c: number }
  | { t: "sail"; id: number; c: number }
  | { t: "fire"; b: MarchRocket; c: number }
  | { t: "ask" | "no" | "leave"; to: number }
  | { t: "give"; to: number; gold: boolean; p: number }
  | { t: "say"; e: number }
  | { t: "quit" };
export type MarchOrder = Base & MarchCommand;

export const marchEnd = (set: MarchSetup) => set.minutes * 60 * MARCH_HZ;
export const marchNations = (w: MarchWorld) => w.set.humans + w.set.nations;

function rnd(w: MarchWorld, n: number): number {
  w.rnd = (w.rnd + 0x6d2b79f5) | 0;
  let t = Math.imul(w.rnd ^ (w.rnd >>> 15), 1 | w.rnd);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
}
/** Quadrat des Abstands zweier Felder */
export const marchDist = (m: { w: number }, a: number, b: number) => {
  const dx = (a % m.w) - (b % m.w);
  const dy = Math.floor(a / m.w) - Math.floor(b / m.w);
  return dx * dx + dy * dy;
};
const near = (m: MarchMap, a: number, b: number, r: number) => marchDist(m, a, b) <= r * r;
function disc(m: MarchMap, c: number, r: number, fn: (n: number) => void) {
  const [cx, cy] = [c % m.w, Math.floor(c / m.w)];
  for (let y = Math.max(0, cy - r); y <= Math.min(m.h - 1, cy + r); y++) {
    for (let x = Math.max(0, cx - r); x <= Math.min(m.w - 1, cx + r); x++) if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r + 1) fn(y * m.w + x);
  }
}

// ---------------------------------------------------------------- Startplätze
/** Ist hier genug Land für einen Start? */
export function marchHomeOk(m: MarchMap, c: number): boolean {
  if (!m.ground[c]) return false;
  let land = 0;
  let all = 0;
  disc(m, c, 6, (n) => {
    all++;
    if (m.ground[n]) land++;
  });
  return land * 2 > all;
}
/** Von mehreren zufälligen Plätzen der, der am weitesten von den anderen weg liegt; -1 = nichts frei */
export function marchHome(m: MarchMap, taken: number[], rand: (n: number) => number, tries: number, gap: number): number {
  let best = -1;
  let far = gap * gap - 1;
  for (let i = 0, found = 0; i < tries * 30 && found < tries; i++) {
    const c = rand(m.ground.length);
    if (!marchHomeOk(m, c)) continue;
    found++;
    // Rand der Karte zählt mit, damit nicht alle Reiche außen kleben
    let d = Infinity;
    for (const o of taken) d = Math.min(d, marchDist(m, c, o));
    if (d === Infinity) return c;
    if (d > far) [best, far] = [c, d];
  }
  return best;
}

export function newMarch(set: MarchSetup): MarchWorld {
  const map = marchMap(set.seed, set.kind, set.size);
  const w: MarchWorld = {
    set, map, t: 0, done: 0, rnd: set.seed ^ 0x5f3759df, owner: new Uint8Array(map.ground.length), pl: [], fronts: [], builds: [], ships: [], shots: [], pacts: [], asks: [], scars: [], says: [], id: 1,
    over: false, best: [], events: [],
  };
  const homes: number[] = [];
  const add = (home: number, troops: number, team: number, auto: boolean) => {
    const s = w.pl.length;
    w.pl.push({ troops, gold: 200, land: 0, team, dead: home < 0, auto, traitor: 0, home });
    if (home < 0) return;
    homes.push(home);
    disc(map, home, HOME_R, (c) => {
      if (!map.ground[c] || w.owner[c]) return;
      w.owner[c] = s + 1;
      w.pl[s].land++;
    });
  };
  const team = (i: number) => (set.mode === "teams" ? i % 2 : set.mode === "coop" && i < set.humans ? 0 : -1);
  for (let i = 0; i < set.humans; i++) add(set.homes[i], 2500, team(i), false);
  for (let i = 0; i < set.nations; i++) add(marchHome(map, homes, (n) => rnd(w, n), MARCH_HOMES_TRIES, MARCH_HOME_GAP), 2500, team(set.humans + i), true);
  for (let i = 0; i < set.tribes; i++) add(marchHome(map, homes, (n) => rnd(w, n), 5, 10), 500 + rnd(w, 500), -1, true);
  return w;
}
export const copyMarch = (w: MarchWorld): MarchWorld => ({
  ...w, owner: w.owner.slice(), pl: w.pl.map((p) => ({ ...p })), fronts: w.fronts.map((f) => ({ ...f })), builds: w.builds.map((b) => ({ ...b })), ships: w.ships.map((s) => ({ ...s })), shots: [...w.shots],
  pacts: w.pacts.map((p) => ({ ...p, more: [...p.more] })), asks: [...w.asks], scars: [...w.scars], says: [...w.says], best: [...w.best], events: [],
});

// Besitzer als Zeichen, die nicht in Zahlen zur Basis 36 vorkommen
const MARKS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ!#$%()*+,-./:;<=>?@[]^`{|}~";
/** Ganzer Stand als Text. Nur bei w.t % MARCH_KEEP === 0, denn die Frontfelder fehlen darin. */
export function packMarch(w: MarchWorld): string {
  let grid = "";
  for (let i = 0; i < w.owner.length; ) {
    let n = 1;
    while (i + n < w.owner.length && w.owner[i + n] === w.owner[i]) n++;
    grid += (n > 1 ? n.toString(36) : "") + MARKS[w.owner[i]];
    i += n;
  }
  const { t, done, rnd: r, pl, builds, ships, shots, pacts, asks, scars, says, id, over, best } = w;
  return JSON.stringify({ t, done, rnd: r, grid, pl, fronts: w.fronts.map((f) => [f.s, f.to, f.n, f.x, f.y]), builds, ships, shots, pacts, asks, scars, says, id, over, best });
}
export function unpackMarch(set: MarchSetup, text: string): MarchWorld {
  const { grid, fronts, ...rest } = JSON.parse(text);
  const map = marchMap(set.seed, set.kind, set.size);
  const owner = new Uint8Array(map.ground.length);
  let at = 0;
  let count = "";
  for (const ch of grid as string) {
    const mark = MARKS.indexOf(ch);
    if (mark < 0) {
      count += ch;
      continue;
    }
    const n = count ? parseInt(count, 36) : 1;
    owner.fill(mark, at, at + n);
    at += n;
    count = "";
  }
  return { set, map, owner, ...rest, fronts: (fronts as number[][]).map(([s, to, n, x, y]) => ({ s, to, n, x, y, near: Infinity, cells: [] })), events: [] };
}

// ------------------------------------------------------------------ Auskünfte
export const marchPact = (w: MarchWorld, a: number, b: number) => w.pacts.find((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a));
/** Verbündet oder im selben Team */
export const marchAllied = (w: MarchWorld, a: number, b: number) => a >= 0 && b >= 0 && a !== b && ((w.pl[a].team >= 0 && w.pl[a].team === w.pl[b].team) || !!marchPact(w, a, b));
const ready = (w: MarchWorld, b: MarchBuilding) => w.t >= b.at;
const levels = (w: MarchWorld, s: number, b: MarchBuild) => w.builds.reduce((n, x) => n + (x.s === s && x.b === b && ready(w, x) ? x.lv : 0), 0);
/** So viele Truppen passen in ein Reich */
export function marchLimit(w: MarchWorld, s: number): number {
  const { land } = w.pl[s];
  const all = 3000 + 150 * Math.sqrt(land) * Math.sqrt(Math.sqrt(land)) + levels(w, s, "city") * 6000;
  return s < marchNations(w) ? all : all * 0.35;
}
export function marchCost(w: MarchWorld, s: number, b: MarchBuild | "warship" | MarchRocket): number {
  const base = MARCH_COST[b];
  if (b === "rocket" || b === "big") return base;
  if (b === "warship") return base * (1 + w.ships.filter((x) => x.s === s && x.b === "warship").length);
  const have = w.builds.reduce((n, x) => n + (x.s === s && x.b === b ? x.lv : 0), 0);
  return base * Math.min(8, 1 + have);
}
/** Wasserfeld, an dem ein Hafen liegt */
export function harborWater(m: MarchMap, c: number): number {
  let out = -1;
  marchAround(m, c, (n) => {
    if (out < 0 && m.sea[n]) out = n;
  });
  return out;
}
export const shipCell = (w: MarchWorld, x: MarchShip) => {
  const way = seaRoute(w.map, x.a, x.z);
  return way[Math.min(x.i, way.length - 1)] ?? x.a;
};
/** Wo das Gebäude hinkäme: ein Feld zum Bauen oder ein eigenes Gebäude zum Ausbauen. null = geht hier nicht */
export function marchSite(w: MarchWorld, s: number, b: MarchBuild, c: number): { c: number; up?: MarchBuilding } | null {
  const { map: m } = w;
  let own: MarchBuilding | undefined;
  for (const x of w.builds) if (x.s === s && x.b === b && near(m, x.c, c, 4) && (!own || marchDist(m, x.c, c) < marchDist(m, own.c, c))) own = x;
  if (own) return own.lv < MARCH_MAX_LEVEL && ready(w, own) && b !== "fort" ? { c: own.c, up: own } : null;
  let at = w.owner[c] === s + 1 ? c : -1;
  if (b === "harbor") {
    at = -1;
    let best = 26;
    disc(m, c, 5, (n) => {
      if (w.owner[n] !== s + 1 || marchDist(m, n, c) >= best || harborWater(m, n) < 0) return;
      at = n;
      best = marchDist(m, n, c);
    });
  }
  return at < 0 || w.builds.some((x) => near(m, x.c, at, 4)) ? null : { c: at };
}
/** Felder eines Gebiets, die an das Reich s grenzen: Wohin führt ein Angriff auf Feld c? "land", "sea" oder null */
export function marchWay(w: MarchWorld, s: number, c: number): "land" | "sea" | null {
  const { map: m, owner } = w;
  const to = owner[c];
  if (!m.ground[c] || to === s + 1 || w.pl[s].dead || marchAllied(w, s, to - 1)) return null;
  const seen = scratch(m.ground.length);
  const list = [c];
  seen[c] = mark;
  let hit = false;
  for (let i = 0; i < list.length && !hit; i++) {
    marchAround(m, list[i], (n) => {
      if (owner[n] === s + 1) hit = true;
      else if (owner[n] === to && m.ground[n] && seen[n] !== mark) {
        seen[n] = mark;
        list.push(n);
      }
    });
  }
  return hit ? "land" : landing(w, s, c) ? "sea" : null;
}
/** Landefeld möglichst nah an c und der kürzeste Weg dorthin */
export function landing(w: MarchWorld, s: number, c: number): { c: number; a: number; z: number } | null {
  const { map: m, owner } = w;
  const seas = new Set<number>();
  for (const x of m.coast) if (owner[x] === s + 1) marchAround(m, x, (n) => m.sea[n] && seas.add(m.sea[n]));
  if (!seas.size) return null;
  let best = -1;
  let far = Infinity;
  let z = -1;
  for (const x of m.coast) {
    if (owner[x] !== owner[c]) continue;
    const d = marchDist(m, x, c);
    if (d >= far) continue;
    marchAround(m, x, (n) => {
      if (m.sea[n] && seas.has(m.sea[n])) [best, far, z] = [x, d, n];
    });
  }
  if (best < 0) return null;
  const field = seaField(m, z);
  let a = -1;
  for (const x of m.coast) if (owner[x] === s + 1) marchAround(m, x, (n) => {
    if (m.sea[n] && seaReach(field, n) && (a < 0 || field[n] < field[a])) a = n;
  });
  return a < 0 ? null : { c: best, a, z };
}
/** Anteile am Land in Prozent */
export const marchShare = (w: MarchWorld, s: number) => (100 * w.pl[s].land) / w.map.land;

// Merkfeld für einen Durchlauf; mark zählt hoch statt zu löschen
let pad = new Uint32Array(0);
let mark = 0;
function scratch(size: number): Uint32Array {
  if (pad.length < size) {
    pad = new Uint32Array(size);
    mark = 0;
  }
  mark++;
  return pad;
}

// --------------------------------------------------------------------- Kampf
function take(w: MarchWorld, c: number, s: number) {
  const old = w.owner[c] - 1;
  w.owner[c] = s + 1;
  if (s >= 0) w.pl[s].land++;
  if (old < 0) return;
  const p = w.pl[old];
  p.land--;
  for (const b of w.builds) {
    if (b.c !== c) continue;
    if (s >= 0 && (b.b === "city" || b.b === "harbor")) {
      w.events.push({ e: "captured", b: b.b, s: old, by: s });
      b.s = s;
      b.lv = Math.max(1, b.lv - 1);
    } else b.s = -1;
  }
  w.builds = w.builds.some((b) => b.s < 0) ? w.builds.filter((b) => b.s >= 0) : w.builds;
  if (p.land > 0 || p.dead) return;
  p.dead = true;
  if (s >= 0) w.pl[s].gold += p.gold / 2;
  p.gold = 0;
  p.troops = 0;
  w.pacts = w.pacts.filter((x) => x.a !== old && x.b !== old);
  w.asks = w.asks.filter((x) => x.a !== old && x.b !== old);
  w.ships = w.ships.filter((x) => x.s !== old);
  w.fronts = w.fronts.filter((f) => f.s !== old);
  w.events.push({ e: "dead", s: old, by: s });
}
const crowd = (p: MarchPower) => (p.land ? p.troops / p.land : 0);
/** Frontfelder neu suchen: alle Fronten in einem Durchgang */
function scan(w: MarchWorld, only?: MarchFront) {
  const { map: m, owner } = w;
  const list = only ? [only] : w.fronts;
  if (!list.length) return;
  const size = w.pl.length + 1;
  const find: (MarchFront | undefined)[] = Array(size * size);
  for (const f of list) {
    f.cells = [];
    f.near = Infinity;
    find[f.s * size + f.to + 1] = f;
  }
  for (let c = 0; c < owner.length; c++) {
    if (!m.ground[c]) continue;
    const o = owner[c];
    const x = c % m.w;
    const touch = (n: number) => {
      const a = owner[n];
      if (a === o || !a) return;
      const f = find[(a - 1) * size + o];
      if (f && f.cells[f.cells.length - 1] !== c) f.cells.push(c);
    };
    if (x + 1 < m.w) touch(c + 1);
    if (x) touch(c - 1);
    if (c + m.w < owner.length) touch(c + m.w);
    if (c >= m.w) touch(c - m.w);
  }
}
function launch(w: MarchWorld, s: number, to: number, n: number, c: number) {
  // Greifen sich zwei gegenseitig an, heben sich die Truppen auf
  const back = to >= 0 ? w.fronts.find((f) => f.s === to && f.to === s) : undefined;
  if (back) {
    const both = Math.min(back.n, n);
    back.n -= both;
    n -= both;
    if (n < 1) return;
  }
  const [x, y] = [c % w.map.w, Math.floor(c / w.map.w)];
  let f = w.fronts.find((q) => q.s === s && q.to === to);
  if (f) Object.assign(f, { n: f.n + n, x, y });
  else {
    f = { s, to, n, x, y, near: Infinity, cells: [] };
    w.fronts.push(f);
    if (to >= 0) w.events.push({ e: "attack", s, to });
  }
  scan(w, f);
}
const COST_FREE = [0, 3, 5, 8];
const COST_FOE = [0, 1, 1.4, 2];
const PACE = [0, 1, 0.62, 0.36];
function fight(w: MarchWorld) {
  const { map: m, owner } = w;
  const { ground } = m;
  for (const f of [...w.fronts]) {
    const me = w.pl[f.s];
    // Ein früherer Durchgang kann das Reich ausgelöscht haben
    if (!w.fronts.includes(f)) continue;
    const foe = f.to >= 0 ? w.pl[f.to] : null;
    const forts = foe ? w.builds.filter((b) => b.b === "fort" && b.s === f.to && ready(w, b)) : [];
    const pace = foe ? 0.036 + 0.075 * Math.min(2, f.n / (foe.troops + 1)) : 0.26;
    const seen = scratch(owner.length);
    const stamp = mark;
    const next: number[] = [];
    let closest = Infinity;
    for (const c of f.cells) {
      if (seen[c] === stamp || owner[c] !== f.to + 1) continue;
      seen[c] = stamp;
      let own = 0;
      marchAround(m, c, (n) => {
        if (owner[n] === f.s + 1) own++;
      });
      if (!own) continue;
      const dx = Math.abs((c % m.w) - f.x);
      const dy = Math.abs(Math.floor(c / m.w) - f.y);
      const d = Math.max(dx, dy) + Math.min(dx, dy) / 2;
      closest = Math.min(closest, d);
      const g = ground[c];
      const held = forts.some((b) => near(m, b.c, c, MARCH_RANGE.fort));
      const lead = f.near === Infinity ? 1 : Math.max(0.25, Math.min(1.5, 1.5 - (d - f.near) / 30));
      const chance = own > 3 ? 1 : pace * PACE[g] * (0.6 + 0.4 * own) * lead * (held ? 0.5 : 1);
      const many = foe ? crowd(foe) : 0;
      const cost = foe
        ? COST_FOE[g] * (held ? 2.2 : 1) * (w.t < foe.traitor ? 0.7 : 1) * (2 + 0.95 * many * Math.max(0.6, Math.min(1.5, Math.sqrt(foe.troops / (f.n + 1)))))
        : COST_FREE[g];
      if (rnd(w, 4096) >= chance * 4096 || f.n < cost) {
        next.push(c);
        continue;
      }
      f.n -= cost;
      if (foe) foe.troops = Math.max(0, foe.troops - many);
      take(w, c, f.s);
      marchAround(m, c, (n) => {
        if (ground[n] && owner[n] === f.to + 1 && seen[n] !== stamp) {
          seen[n] = stamp;
          next.push(n);
        }
      });
    }
    f.cells = next;
    f.near = closest;
    // Nichts mehr zu erobern: Der Rest kehrt heim. Zu wenige, um weiterzukommen: Der Angriff versandet
    const least = foe ? 2 + 0.6 * crowd(foe) : 3;
    if (!next.length || foe?.dead) {
      me.troops += f.n;
      f.n = 0;
    } else if (f.n < least) f.n = 0;
  }
  if (w.fronts.some((f) => f.n <= 0)) w.fronts = w.fronts.filter((f) => f.n > 0);
}
/** Eingekesselte Gebiete fallen an das Reich, das sie umschließt */
function enclose(w: MarchWorld) {
  const { map: m, owner } = w;
  const areas = marchAreas(m, (a, b) => owner[a] === owner[b], (c) => m.ground[c] > 0);
  const most: number[] = Array(w.pl.length + 1).fill(0);
  for (const a of areas) most[owner[a[0]]] = Math.max(most[owner[a[0]]], a.length);
  for (const area of areas) {
    const o = owner[area[0]];
    if (o ? area.length === most[o] && area.length > 60 : area.length > 80) continue;
    let by = 0;
    let open = false;
    for (const c of area) {
      marchAround(m, c, (n) => {
        if (m.sea[n]) open = true;
        const q = owner[n];
        if (!m.ground[n] || q === o) return;
        if (!q || (by && by !== q)) open = true;
        by = q;
      });
      if (open) break;
    }
    if (open || !by || w.pl[by - 1].dead || marchAllied(w, o - 1, by - 1)) continue;
    if (o) {
      w.events.push({ e: "enclosed", s: o - 1, by: by - 1, n: area.length, c: area[0] });
      w.pl[o - 1].troops = Math.max(0, w.pl[o - 1].troops - crowd(w.pl[o - 1]) * area.length);
    }
    for (const c of area) take(w, c, by - 1);
  }
}

// ------------------------------------------------------------------- Befehle
function sendBoat(w: MarchWorld, s: number, c: number, n: number): boolean {
  if (w.ships.filter((x) => x.s === s && x.b === "boat").length >= MARCH_MAX_BOATS) return false;
  const way = landing(w, s, c);
  if (!way || n < 20) return false;
  w.pl[s].troops -= n;
  w.ships.push({ id: w.id++, b: "boat", s, a: way.a, z: way.z, i: 0, n, to: way.c, hp: 2, rest: 0 });
  return true;
}
function go(w: MarchWorld, s: number, c: number, p: number) {
  const way = marchWay(w, s, c);
  if (!way) return;
  const n = Math.floor((w.pl[s].troops * p) / 100);
  if (n < 10) return;
  if (way === "sea") return void sendBoat(w, s, c, n);
  w.pl[s].troops -= n;
  launch(w, s, w.owner[c] - 1, n, c);
}
export function marchHarborFor(w: MarchWorld, s: number, c: number): MarchBuilding | null {
  if (!w.map.sea[c]) return null;
  const field = seaField(w.map, c);
  let best: MarchBuilding | null = null;
  let far = Infinity;
  for (const b of w.builds) {
    if (b.s !== s || b.b !== "harbor" || !ready(w, b)) continue;
    const at = harborWater(w.map, b.c);
    if (at >= 0 && seaReach(field, at) && field[at] < far) [best, far] = [b, field[at]];
  }
  return best;
}
function build(w: MarchWorld, s: number, b: MarchBuild | "warship", c: number): boolean {
  const me = w.pl[s];
  const cost = marchCost(w, s, b);
  if (me.gold < cost) return false;
  if (b === "warship") {
    const from = marchHarborFor(w, s, c);
    if (!from || w.ships.filter((x) => x.s === s && x.b === "warship").length >= MARCH_MAX_WARSHIPS) return false;
    w.ships.push({ id: w.id++, b, s, a: harborWater(w.map, from.c), z: c, i: 0, n: 0, to: -1, hp: 10, rest: 0 });
  } else {
    if (!w.set.rockets && (b === "base" || b === "shield")) return false;
    const site = marchSite(w, s, b, c);
    if (!site) return false;
    if (site.up) Object.assign(site.up, { lv: site.up.lv + 1, at: w.t + BUILD_TIME });
    else w.builds.push({ id: w.id++, b, c: site.c, s, lv: 1, at: w.t + BUILD_TIME, rest: 0 });
  }
  me.gold -= cost;
  return true;
}
export const marchBase = (w: MarchWorld, s: number, c: number): MarchBuilding | null =>
  w.builds.filter((b) => b.s === s && b.b === "base" && ready(w, b) && w.t >= b.rest).sort((x, y) => marchDist(w.map, x.c, c) - marchDist(w.map, y.c, c) || x.id - y.id)[0] ?? null;
function fire(w: MarchWorld, s: number, b: MarchRocket, c: number) {
  const from = marchBase(w, s, c);
  const cost = MARCH_COST[b];
  if (!from || w.pl[s].gold < cost || !w.map.ground[c] || marchAllied(w, s, w.owner[c] - 1)) return;
  w.pl[s].gold -= cost;
  from.rest = w.t + Math.round((b === "big" ? 450 : 250) / from.lv);
  w.shots.push({ id: w.id++, b, s, from: from.c, to: c, at: w.t, hit: w.t + 12 + Math.ceil(Math.sqrt(marchDist(w.map, from.c, c)) / 3) });
}
function unite(w: MarchWorld, a: number, b: number) {
  w.pacts.push({ a, b, until: w.t + MARCH_PACT, more: [] });
  w.asks = w.asks.filter((x) => !((x.a === a && x.b === b) || (x.a === b && x.b === a)));
  for (const f of w.fronts) {
    if (!((f.s === a && f.to === b) || (f.s === b && f.to === a))) continue;
    w.pl[f.s].troops += f.n;
    f.n = 0;
  }
  w.fronts = w.fronts.filter((f) => f.n > 0);
  w.events.push({ e: "pact", s: a, to: b });
}
/** Können a und b überhaupt ein Bündnis schließen? */
export const marchCanAsk = (w: MarchWorld, a: number, b: number) =>
  a !== b && b >= 0 && b < marchNations(w) && w.set.mode !== "teams" && !w.pl[a].dead && !w.pl[b].dead && !(w.pl[a].team >= 0 && w.pl[a].team === w.pl[b].team);
function ask(w: MarchWorld, a: number, b: number) {
  if (!marchCanAsk(w, a, b)) return;
  const pact = marchPact(w, a, b);
  if (pact) {
    if (!pact.more.includes(a)) pact.more.push(a);
    if (pact.more.length > 1) {
      pact.until = w.t + MARCH_PACT;
      pact.more = [];
      w.events.push({ e: "pact", s: a, to: b });
    } else w.events.push({ e: "asked", s: a, to: b });
    return;
  }
  if (w.asks.some((x) => x.a === b && x.b === a)) return unite(w, a, b);
  if (w.asks.some((x) => x.a === a && x.b === b)) return;
  w.asks.push({ a, b, t: w.t });
  w.events.push({ e: "asked", s: a, to: b });
}
function apply(w: MarchWorld, o: MarchOrder) {
  const me = w.pl[o.s];
  if (o.t === "quit") {
    me.auto = true;
    return;
  }
  if (me.dead) return;
  switch (o.t) {
    case "go":
      return go(w, o.s, o.c, o.p);
    case "stop": {
      const f = w.fronts.find((x) => x.s === o.s && x.to === o.to);
      if (!f) return;
      // Der Rückzug kostet ein Zehntel
      me.troops += f.n * 0.9;
      w.fronts = w.fronts.filter((x) => x !== f);
      return;
    }
    case "build":
      return void build(w, o.s, o.b, o.c);
    case "sail": {
      const x = w.ships.find((q) => q.id === o.id && q.s === o.s && q.b === "warship");
      if (!x || !w.map.sea[o.c]) return;
      const at = shipCell(w, x);
      if (seaRoute(w.map, at, o.c).length) Object.assign(x, { a: at, z: o.c, i: 0 });
      return;
    }
    case "fire":
      return w.set.rockets ? fire(w, o.s, o.b, o.c) : undefined;
    case "ask":
      return ask(w, o.s, o.to);
    case "no":
      if (!w.asks.some((x) => x.a === o.to && x.b === o.s)) return;
      w.asks = w.asks.filter((x) => x.a !== o.to || x.b !== o.s);
      w.events.push({ e: "refused", s: o.s, to: o.to });
      return;
    case "leave": {
      const pact = marchPact(w, o.s, o.to);
      if (!pact) return;
      w.pacts = w.pacts.filter((x) => x !== pact);
      me.traitor = w.t + TRAITOR_TIME;
      w.events.push({ e: "broken", s: o.s, to: o.to });
      return;
    }
    case "give": {
      const you = w.pl[o.to];
      if (!you || you.dead || !marchAllied(w, o.s, o.to)) return;
      const key = o.gold ? "gold" : "troops";
      let n = Math.floor((me[key] * o.p) / 100);
      if (!o.gold) n = Math.min(n, Math.max(0, Math.floor(marchLimit(w, o.to) - you.troops)));
      if (n < 1) return;
      me[key] -= n;
      you[key] += n;
      w.events.push({ e: "gift", s: o.s, to: o.to, gold: o.gold, n });
      return;
    }
    case "say":
      w.says = [...w.says.filter((x) => x.s !== o.s), { s: o.s, e: o.e, t: w.t }];
      return;
  }
}

// ----------------------------------------------------------- Schiffe, Raketen
function trade(w: MarchWorld) {
  const harbors = w.builds.filter((b) => b.b === "harbor" && ready(w, b));
  for (const b of harbors) {
    if (w.t < b.rest) continue;
    b.rest = w.t + Math.floor(180 / b.lv) + rnd(w, 60);
    if (w.ships.length > 90) continue;
    const at = harborWater(w.map, b.c);
    const war = (q: number) => w.fronts.some((f) => (f.s === q && f.to === b.s) || (f.s === b.s && f.to === q));
    const goals = harbors.filter((x) => x.s !== b.s && !war(x.s) && w.map.sea[harborWater(w.map, x.c)] === w.map.sea[at]);
    if (!goals.length) continue;
    const x = goals[rnd(w, goals.length)];
    const z = harborWater(w.map, x.c);
    const way = seaRoute(w.map, at, z).length;
    if (!way) continue;
    w.ships.push({ id: w.id++, b: "trade", s: b.s, a: at, z, i: 0, n: Math.round((50 + way * 1.6) * (marchAllied(w, b.s, x.s) ? 1.3 : 1)), to: x.c, hp: 1, rest: 0 });
  }
}
function sail(w: MarchWorld) {
  const { map: m } = w;
  const gone = new Set<number>();
  const spots = new Map(w.ships.map((x) => [x.id, shipCell(w, x)]));
  for (const x of w.ships) {
    if (x.b !== "warship") continue;
    const at = spots.get(x.id)!;
    if (x.hp < 10 && w.t % 20 === 0 && w.builds.some((b) => b.s === x.s && b.b === "harbor" && near(m, b.c, at, 12))) x.hp++;
    if (w.t < x.rest) continue;
    const value = { boat: 3, warship: 2, trade: 1 };
    let best: MarchShip | null = null;
    for (const y of w.ships) {
      if (y.s === x.s || gone.has(y.id) || marchAllied(w, x.s, y.s) || !near(m, at, spots.get(y.id)!, MARCH_RANGE.warship)) continue;
      // Handel mit den eigenen oder verbündeten Häfen bleibt unbehelligt
      if (y.b === "trade" && (w.owner[y.to] === x.s + 1 || marchAllied(w, x.s, w.owner[y.to] - 1))) continue;
      if (!best || value[y.b] > value[best.b]) best = y;
    }
    if (!best) continue;
    const c = spots.get(best.id)!;
    x.rest = w.t + 12;
    if (best.b === "trade") {
      const home = marchHarborFor(w, x.s, c);
      w.events.push({ e: "caught", c, s: best.s, by: x.s });
      best.s = x.s;
      if (home) Object.assign(best, { a: c, z: harborWater(m, home.c), i: 0, to: home.c });
      else {
        w.pl[x.s].gold += best.n;
        gone.add(best.id);
      }
      continue;
    }
    w.events.push({ e: "shell", from: at, to: c, s: x.s });
    if (--best.hp > 0) continue;
    gone.add(best.id);
    w.events.push({ e: "sunk", c, s: best.s, by: x.s });
  }
  for (const x of w.ships) {
    if (gone.has(x.id)) continue;
    const way = seaRoute(m, x.a, x.z);
    if (x.i < way.length - 1) {
      x.i++;
      continue;
    }
    if (x.b === "warship") continue;
    gone.add(x.id);
    if (x.b === "trade") {
      const o = w.owner[x.to] - 1;
      if (o < 0 || !w.builds.some((b) => b.c === x.to && b.b === "harbor")) continue;
      w.pl[x.s].gold += x.n;
      if (o !== x.s) w.pl[o].gold += x.n;
      w.events.push({ e: "trade", s: x.s, n: x.n, c: x.to });
      if (o !== x.s) w.events.push({ e: "trade", s: o, n: x.n, c: x.to });
      continue;
    }
    const o = w.owner[x.to] - 1;
    if (o === x.s || marchAllied(w, x.s, o)) w.pl[x.s].troops += x.n;
    else {
      w.events.push({ e: "landed", c: x.to, s: x.s, to: o });
      if (!w.pl[x.s].dead) {
        take(w, x.to, x.s);
        launch(w, x.s, o, x.n, x.to);
      }
    }
  }
  // take() kann die Liste schon ersetzt haben
  if (gone.size) w.ships = w.ships.filter((x) => !gone.has(x.id));
}
function shots(w: MarchWorld) {
  const { map: m } = w;
  let done = false;
  for (const x of w.shots) {
    if (w.t === x.hit - 4) {
      const guard = w.builds.find((b) => b.b === "shield" && b.s !== x.s && !marchAllied(w, b.s, x.s) && ready(w, b) && w.t >= b.rest && near(m, b.c, x.to, MARCH_RANGE.shield));
      if (guard) {
        guard.rest = w.t + Math.floor(300 / guard.lv);
        w.events.push({ e: "stopped", c: x.to });
        x.hit = -1;
        done = true;
      }
    }
    if (x.hit !== w.t) continue;
    done = true;
    const r = MARCH_RANGE[x.b];
    w.events.push({ e: "blast", b: x.b, c: x.to, s: x.s });
    w.scars.push({ c: x.to, r, t: w.t });
    w.ships = w.ships.filter((q) => !near(m, shipCell(w, q), x.to, r));
    disc(m, x.to, r, (c) => {
      const o = w.owner[c] - 1;
      if (o < 0) return;
      w.pl[o].troops = Math.max(0, w.pl[o].troops - crowd(w.pl[o]) * 1.5);
      take(w, c, -1);
    });
  }
  if (done) w.shots = w.shots.filter((x) => x.hit > w.t);
}

// ------------------------------------------------------------------ Computer
const THINK: Record<string, number> = { easy: 5, medium: 3, hard: 2 };
const EAGER: Record<string, number> = { easy: 0.8, medium: 0.65, hard: 0.5 };
const GROW: Record<string, number> = { easy: 0.62, medium: 0.85, hard: 1.1 };
/** So lange lassen Computer-Reiche Menschen in Ruhe, solange die sie nicht selbst angreifen */
const CALM: Record<string, number> = { easy: 3000, medium: 1800, hard: 600 };
/** So viel schwerer wiegt danach die Stärke eines Menschen bei der Wahl des Ziels */
const WARY: Record<string, number> = { easy: 1.6, medium: 1.25, hard: 1 };
/** Längen der Grenzen: Reich * (Zahl + 1) + Nachbar + 1; Nachbar 0 = freies Land */
function borders(w: MarchWorld): Int32Array {
  const { map: m, owner } = w;
  const size = w.pl.length + 1;
  const out = new Int32Array(size * size);
  const pair = (a: number, b: number) => {
    if (a === b) return;
    out[a * size + b]++;
    out[b * size + a]++;
  };
  for (let c = 0; c < owner.length; c++) {
    if (!m.ground[c]) continue;
    if ((c + 1) % m.w && m.ground[c + 1]) pair(owner[c], owner[c + 1]);
    if (c + m.w < owner.length && m.ground[c + m.w]) pair(owner[c], owner[c + m.w]);
  }
  return out;
}
function sampleCell(w: MarchWorld, s: number, tries: number, list?: number[]): number {
  for (let i = 0; i < tries; i++) {
    const c = list ? list[rnd(w, list.length)] : rnd(w, w.owner.length);
    if (c !== undefined && w.map.ground[c] && w.owner[c] === s + 1) return c;
  }
  return -1;
}
function think(w: MarchWorld, s: number, wall: Int32Array) {
  const { map: m, pl, set } = w;
  const me = pl[s];
  const size = pl.length + 1;
  const limit = marchLimit(w, s);
  const full = me.troops / limit;
  const touch = (o: number) => wall[(s + 1) * size + o + 1];
  const small = s >= marchNations(w);
  if (small) {
    // Kleinstaaten dehnen sich gemächlich aus und greifen selten an
    if (full < 0.5) return;
    if (touch(-1) && me.land < 220) return goTo(w, s, -1, 30);
    if (rnd(w, 6)) return;
    const o = pl.findIndex((p, i) => i !== s && touch(i) && p.troops < me.troops * 0.7);
    if (o >= 0) goTo(w, s, o, 35);
    return;
  }
  for (const a of w.asks.filter((x) => x.b === s)) {
    const you = pl[a.a];
    const attacked = w.fronts.some((f) => f.s === a.a && f.to === s);
    const many = w.pacts.filter((p) => p.a === s || p.b === s).length;
    if (!attacked && w.t >= you.traitor && many < 2 && you.land < me.land * 3 + 300 && rnd(w, 100) < 65) unite(w, a.a, s);
    else {
      w.asks = w.asks.filter((x) => x !== a);
      w.events.push({ e: "refused", s, to: a.a });
    }
  }
  const pact = w.pacts.find((p) => (p.a === s || p.b === s) && p.more.length && !p.more.includes(s));
  if (pact && pl[pact.more[0]].land < me.land * 2 + 300) ask(w, s, pact.more[0]);
  shop(w, s, touch);
  if (touch(-1) > 0 && full > 0.12) {
    if (!w.fronts.some((f) => f.s === s && f.to < 0)) goTo(w, s, -1, 35);
    return;
  }
  const attacker = w.fronts.filter((f) => f.to === s).sort((x, y) => y.n - x.n || x.s - y.s)[0];
  if (attacker && attacker.n > me.troops * 0.25) {
    if (full > 0.3) goTo(w, s, attacker.s, 30);
    return;
  }
  let foe = -1;
  let worst = Infinity;
  let strong = -1;
  for (let o = 0; o < pl.length; o++) {
    if (o === s || pl[o].dead || !touch(o) || marchAllied(w, s, o)) continue;
    const human = o < set.humans && !pl[o].auto;
    if (human && w.t < CALM[set.level] && !w.fronts.some((f) => f.s === o && f.to === s)) continue;
    const rate = (pl[o].troops / (me.troops + 1)) * (human ? WARY[set.level] : 1) * (w.t < pl[o].traitor ? 0.6 : 1) * (0.85 + rnd(w, 30) / 100);
    if (rate < worst) [foe, worst] = [o, rate];
    if (o < marchNations(w) && (strong < 0 || pl[o].troops > pl[strong].troops)) strong = o;
  }
  if (strong >= 0 && pl[strong].troops > me.troops * 1.2 && !rnd(w, 25)) ask(w, s, strong);
  if (foe >= 0 && full > EAGER[set.level] && (worst < 0.85 || full > 0.9)) {
    const need = ((pl[foe].troops * 1.25 + pl[foe].land * 3) / (me.troops + 1)) * 100;
    goTo(w, s, foe, Math.round(Math.max(25, Math.min(65, need))));
    return;
  }
  if (full > 0.5 && (foe < 0 || !rnd(w, 5))) {
    // Über das Wasser: freies Land zuerst, sonst das am schwächsten besetzte
    let goal = -1;
    let least = Infinity;
    for (let i = 0; i < 14 && m.coast.length; i++) {
      const c = m.coast[rnd(w, m.coast.length)];
      const o = w.owner[c] - 1;
      if (o === s || marchAllied(w, s, o) || (w.t < CALM[set.level] && o >= 0 && o < set.humans && !pl[o].auto)) continue;
      const v = (o < 0 ? 0 : crowd(pl[o]) + 8) + Math.sqrt(marchDist(m, c, me.home)) / 8;
      if (v < least) [goal, least] = [c, v];
    }
    if (goal >= 0) sendBoat(w, s, goal, Math.floor(me.troops * 0.25));
  }
}
function goTo(w: MarchWorld, s: number, o: number, p: number) {
  // Ziel: irgendwo beim Gegner, lieber nah an der eigenen Heimat
  let c = -1;
  for (let i = 0; i < 6; i++) {
    const q = sampleCell(w, o, 25);
    if (q >= 0 && (c < 0 || marchDist(w.map, q, w.pl[s].home) < marchDist(w.map, c, w.pl[s].home))) c = q;
  }
  const n = Math.floor((w.pl[s].troops * p) / 100);
  if (c < 0 || n < 10) return;
  w.pl[s].troops -= n;
  launch(w, s, o, n, c);
}
/** Computer kauft ein */
function shop(w: MarchWorld, s: number, touch: (o: number) => number) {
  const { pl, map: m } = w;
  const me = pl[s];
  const have = (b: MarchBuild) => w.builds.filter((x) => x.s === s && x.b === b).reduce((n, x) => n + x.lv, 0);
  const foes = pl.map((_, o) => o).filter((o) => o !== s && o < marchNations(w) && !pl[o].dead && !marchAllied(w, s, o));
  const want: (MarchBuild | "warship")[] = [];
  if (have("harbor") < 1 + me.land / 1500) want.push("harbor");
  if (have("city") < 1 + me.land / 600) want.push("city");
  if (have("fort") < me.land / 900 && foes.some((o) => touch(o) && pl[o].troops > me.troops * 0.8)) want.push("fort");
  if (w.set.rockets && foes.some((o) => w.builds.some((b) => b.s === o && b.b === "base")) && have("shield") < 1 + me.land / 2500) want.push("shield");
  if (w.set.rockets && w.set.level !== "easy" && w.t > 2400 && me.land > 900 && have("base") < 1 + me.land / 6000) want.push("base");
  if (have("harbor") && w.ships.filter((x) => x.s === s && x.b === "warship").length < 1 + me.land / 2500) want.push("warship");
  if (want.length) {
    const b = want[rnd(w, want.length)];
    if (b === "warship") {
      const h = w.builds.find((x) => x.s === s && x.b === "harbor");
      if (h && me.gold >= marchCost(w, s, b)) {
        const field = seaField(m, harborWater(m, h.c));
        for (let i = 0; i < 12; i++) {
          const c = rnd(w, m.sea.length);
          if (m.sea[c] && seaReach(field, c) && field[c] > 5 && field[c] < 45) {
            build(w, s, b, c);
            break;
          }
        }
      }
    } else if (me.gold >= marchCost(w, s, b)) {
      for (let i = 0; i < 5; i++) {
        const c = sampleCell(w, s, 60, b === "harbor" ? m.coast : undefined);
        if (c < 0 || build(w, s, b, c)) break;
      }
    }
  }
  const attacker = w.fronts.find((f) => f.to === s && f.s < marchNations(w))?.s;
  const base = w.builds.find((b) => b.s === s && b.b === "base" && ready(w, b) && w.t >= b.rest);
  if (!base || !foes.length || rnd(w, 4)) return;
  const goal = attacker ?? foes.reduce((a, o) => (pl[o].land > pl[a].land ? o : a));
  const kind: MarchRocket = me.gold > MARCH_COST.big + 800 ? "big" : "rocket";
  if (me.gold < MARCH_COST[kind] + 300) return;
  const list = w.builds.filter((b) => b.s === goal);
  const c = list.length ? list[rnd(w, list.length)].c : sampleCell(w, goal, 60);
  // Nicht das eigene Land treffen
  let own = 0;
  if (c >= 0) disc(m, c, MARCH_RANGE[kind], (n) => {
    if (w.owner[n] === s + 1) own++;
  });
  if (c >= 0 && own < 12) fire(w, s, kind, c);
}

// ------------------------------------------------------------------- Schritte
function economy(w: MarchWorld) {
  const nations = marchNations(w);
  const cities: number[] = Array(w.pl.length).fill(0);
  for (const b of w.builds) if (b.b === "city" && ready(w, b)) cities[b.s] += b.lv;
  w.pl.forEach((p, s) => {
    if (p.dead) return;
    const limit = marchLimit(w, s);
    const rate = s >= nations ? 0.5 : p.auto ? GROW[w.set.level] : 1;
    if (p.troops > limit) p.troops -= (p.troops - limit) * 0.01;
    else p.troops += (3 + p.troops * 0.0048) * (1 - p.troops / limit) * rate;
    if (s < nations) p.gold += (0.5 + p.land * 0.0011 + cities[s] * 0.18) * rate;
  });
}
function finish(w: MarchWorld) {
  const { set } = w;
  const nations = marchNations(w);
  // Ein Team zählt zusammen
  const sum = (s: number) => (w.pl[s].team < 0 ? w.pl[s].land : w.pl.reduce((n, p) => n + (p.team === w.pl[s].team ? p.land : 0), 0));
  const lands = Array.from({ length: nations }, (_, s) => sum(s));
  const top = Math.max(...lands);
  const humans = w.pl.slice(0, set.humans).some((p) => !p.dead && !p.auto);
  if (top * 100 < set.goal * w.map.land && w.t < marchEnd(set) && humans) return;
  w.over = true;
  w.best = lands.flatMap((n, s) => (n === top ? [s] : []));
}
/** Fällige Befehle der Reihe nach ausführen; der Server vergibt aufsteigende Nummern und Schritte */
function obey(w: MarchWorld, orders: MarchOrder[]) {
  for (const o of orders) {
    if (o.n <= w.done) continue;
    if (o.k > w.t) return;
    apply(w, o);
    w.done = o.n;
  }
}
export function stepMarch(w: MarchWorld, orders: MarchOrder[]) {
  obey(w, orders);
  if (w.t % MARCH_KEEP === 0) {
    scan(w);
    const wall = borders(w);
    const beat = w.t / MARCH_KEEP;
    for (let s = 0; s < w.pl.length; s++) if (w.pl[s].auto && !w.pl[s].dead && w.t > 10 && (beat + s * 3) % (s < marchNations(w) ? THINK[w.set.level] : 9) === 0) think(w, s, wall);
    if (w.t % 30 === 0) enclose(w);
    if (w.asks.some((a) => w.t - a.t > ASK_TIME)) w.asks = w.asks.filter((a) => w.t - a.t <= ASK_TIME);
    for (const p of w.pacts) if (w.t >= p.until) w.events.push({ e: "expired", s: p.a, to: p.b });
    if (w.pacts.some((p) => w.t >= p.until)) w.pacts = w.pacts.filter((p) => w.t < p.until);
    if (w.scars.some((x) => w.t - x.t > 600)) w.scars = w.scars.filter((x) => w.t - x.t <= 600);
    if (w.says.some((x) => w.t - x.t > 40)) w.says = w.says.filter((x) => w.t - x.t <= 40);
  }
  economy(w);
  fight(w);
  trade(w);
  if (w.t % 2 === 0) sail(w);
  shots(w);
  w.t++;
  if (w.t % MARCH_KEEP === 0) finish(w);
}
/** Rechnet bis zum Schritt tick, höchstens bis zum Ende. Befehle für tick selbst gelten schon, damit sie auch in der Pause wirken. */
export function runMarch(w: MarchWorld, orders: MarchOrder[], tick: number) {
  while (w.t < tick && !w.over) stepMarch(w, orders);
  if (!w.over) obey(w, orders);
}
