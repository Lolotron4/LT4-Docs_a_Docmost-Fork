// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Sperrstunde": eine Stadt voller Menschen, dann bricht eine Seuche aus. Jede Person in der Stadt wird einzeln
// berechnet: Sie bummelt, flieht, versteckt sich im Haus, wird gebissen und verwandelt sich.
//
// Browser und Server rechnen getrennt dieselbe Stadt aus. Über das Netz gehen nur die Befehle mit der Nummer des
// Schritts, in dem sie gelten. Damit überall dasselbe herauskommt, stehen hier nur Grundrechenarten und Math.sqrt,
// kein Sinus und kein Math.random.
import { City, cityWalkable, CityKind, CITY_SIZES, CitySize, GROUND, makeCity } from "./outbreak-city";

/** Schritte je Sekunde bei einfacher Geschwindigkeit */
export const OUTBREAK_HZ = 10;
/** Nach fünf Minuten kommt die Armee, die freie Simulation läuft länger */
export const OUTBREAK_TICKS = 3000;
export const OUTBREAK_FREE_TICKS = 9000;
/** So viele Prozent müssen überleben, damit die Stadt als gerettet gilt */
export const OUTBREAK_GOAL = 50;
export const OUTBREAK_MAX_ORDERS = 500;
const HISTORY_EVERY = 20;

export type OutbreakLevel = "easy" | "medium" | "hard";
export type OutbreakBreed = "mixed" | "slow" | "fast";
export interface OutbreakSetup {
  seed: number;
  kind: CityKind;
  size: CitySize;
  level: OutbreakLevel;
  breed: OutbreakBreed;
  /** Sekunden vom Biss bis zur Verwandlung */
  sick: number;
  /** Personen, die die Stadt verteidigen (teilen sich das Geld) */
  guards: number;
  /** freie Simulation: alles kostenlos, kein Ausbruch von allein */
  free: boolean;
  /** Platz der Person, die die Zombies lenkt, sonst -1 */
  horde: number;
}

/** Menschen und Zombies */
export const FOLK = { none: 0, civilian: 1, soldier: 2, walker: 3, runner: 4, brute: 5, saved: 6 } as const;
export const isZombie = (k: number) => k >= 3 && k <= 5;

export type BuildKind = "wall" | "gate" | "wire" | "mine" | "tower" | "sniper" | "evac" | "lure";
export type StrikeKind = "bomb" | "cure" | "blast";
export type HordeKind = "swarm" | "howl" | "speed" | "strength" | "virus";
export const BUILD_KINDS: BuildKind[] = ["wall", "gate", "wire", "mine", "tower", "sniper", "evac", "lure"];
export const OUTBREAK_COST: Record<BuildKind | StrikeKind | HordeKind | "squad", number> = {
  wall: 8, gate: 30, wire: 12, mine: 30, tower: 190, sniper: 170, evac: 220, lure: 60, squad: 160, bomb: 180, cure: 110, blast: 70,
  swarm: 60, howl: 25, speed: 120, strength: 120, virus: 100,
};
const BUILD_HP: Record<BuildKind, number> = { wall: 170, gate: 130, wire: 60, mine: 1, tower: 160, sniper: 1, evac: 1, lure: 110 };
/** Reichweite in Feldern */
export const OUTBREAK_RANGE = { tower: 7, sniper: 12, soldier: 5.5, bomb: 3.6, cure: 4.2, mine: 1.9, evac: 4, hospital: 5, howl: 16 };
/** Schritte von der Anforderung bis zur Wirkung */
export const OUTBREAK_DELAY: Record<StrikeKind, number> = { bomb: 25, cure: 12, blast: 25 };
/** Bombe und Gegenmittel brauchen danach eine Pause */
export const OUTBREAK_REST: Record<StrikeKind, number> = { bomb: 120, cure: 80, blast: 0 };
export const EVAC_EVERY = 170;
/** Der erste Hubschrauber braucht eine halbe Minute */
export const EVAC_FIRST = 340;
const EVAC_PADS = 3;
/** So viele passen in einen Hubschrauber: große Städte bekommen größere */
export const evacRoom = (people: number) => Math.round(people * 0.03);
export const SQUAD_MEN = 4;

/** Befehl: Schritt, Platz, Art, Feld(er) und Zusatzwert */
export type OutbreakOrder = { k: number; s: number } & (
  | { t: "build"; b: BuildKind; c: number[] }
  | { t: "remove"; c: number }
  | { t: "squad"; c: number }
  | { t: "send"; id: number; c: number }
  | { t: "strike"; b: StrikeKind; c: number }
  /** 0 = Alltag, 1 = Ausgangssperre, 2 = Evakuieren */
  | { t: "rule"; n: number }
  | { t: "horde"; b: HordeKind; c: number }
  /** nur freie Simulation: Zombies der Art 3–5 aussetzen */
  | { t: "free"; n: number; kind: number; c: number }
);

export interface Building {
  id: number;
  b: BuildKind;
  c: number;
  s: number;
  hp: number;
  /** Schritt des Aufbaus */
  at: number;
  /** nächster Schuss, bei Landeplätzen die nächste Landung */
  cool: number;
  /** Hitze des Geschützes: ab 40 muss es abkühlen */
  heat: number;
  hot: boolean;
}
export interface Squad {
  id: number;
  s: number;
  c: number;
  field: Uint16Array;
}
export interface Strike {
  b: StrikeKind | "outbreak";
  c: number;
  at: number;
  s: number;
  n: number;
}
/** Was gerade passiert ist, nur für Bild und Ton (zählt nicht zum Stand) */
export type OutbreakEvent =
  | { e: "shot"; x: number; y: number; tx: number; ty: number; by: "soldier" | "tower" | "sniper" }
  | { e: "bite" | "turn" | "die" | "cured"; x: number; y: number; z?: boolean }
  | { e: "boom" | "mine" | "cure" | "blast" | "outbreak" | "howl"; c: number }
  | { e: "broken"; house: number }
  | { e: "lost"; b: BuildKind; c: number }
  | { e: "lift"; c: number; n: number }
  | { e: "late" };

export interface OutbreakWorld {
  set: OutbreakSetup;
  city: City;
  t: number;
  /** so viele Befehle sind schon ausgeführt */
  done: number;
  rnd: number;
  people: number;
  /** belegte Plätze in den Listen */
  n: number;
  kind: Uint8Array;
  x: Float64Array;
  y: Float64Array;
  /** Stelle vor einem Schritt, für flüssige Bewegung */
  px: Float64Array;
  py: Float64Array;
  /** nächstes Feld auf dem Weg */
  to: Int32Array;
  hp: Int16Array;
  /** Schritte bis zur Verwandlung, 0 = gesund */
  sick: Int16Array;
  /** Haus oder -1 */
  inside: Int16Array;
  cool: Int16Array;
  squad: Int16Array;
  /** Schritte in Panik */
  fear: Int16Array;
  /** Tür: Haltbarkeit je Haus, 0 = aufgebrochen */
  door: Int16Array;
  healthyIn: Int16Array;
  zombiesIn: Int16Array;
  builds: Building[];
  /** Bauwerk je Feld oder -1 (Nummer in builds) */
  on: Int16Array;
  squads: Squad[];
  strikes: Strike[];
  howls: { c: number; until: number }[];
  rest: Record<StrikeKind, number>;
  rule: number;
  earned: number;
  spent: number[];
  /** Entwicklungsstufen der Zombies: Tempo, Kraft, Virus */
  evo: [number, number, number];
  hordeEarned: number;
  hordeSpent: number;
  nextId: number;
  waves: { at: number; n: number; brutes: number }[];
  bitten: number;
  killed: number;
  saved: number;
  dead: number;
  /** alle zwei Sekunden: gesund, gebissen, Zombies, ausgeflogen, tot */
  history: number[][];
  over: boolean;
  fields: { zombie: Uint16Array; hunger: Uint16Array; home: Uint16Array; evac: Uint16Array };
  events: OutbreakEvent[];
}

const FAR = 65535;
const clamp = (n: number, a: number, b: number) => (n < a ? a : n > b ? b : n);

/** Nächste Zufallszahl 0 … n-1; der Stand liegt in der Welt, damit eine Kopie gleich weiterläuft */
function roll(w: OutbreakWorld, n: number): number {
  w.rnd = (w.rnd + 0x6d2b79f5) | 0;
  let t = Math.imul(w.rnd ^ (w.rnd >>> 15), 1 | w.rnd);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
}

const LEVELS: Record<OutbreakLevel, { money: number; first: number[]; waves: [number, number, number][] }> = {
  // Geld je 100 Menschen, Ausbrüche zu Beginn, dann [Schritt, Zombies, davon Kolosse] je 700 Menschen
  easy: { money: 240, first: [5], waves: [[1000, 10, 0], [1800, 14, 1]] },
  medium: { money: 205, first: [6, 6], waves: [[900, 14, 1], [1500, 18, 2], [2100, 24, 2]] },
  hard: { money: 175, first: [7, 7, 7], waves: [[700, 16, 1], [1200, 21, 2], [1700, 26, 3], [2200, 32, 4]] },
};

export function newOutbreak(set: OutbreakSetup): OutbreakWorld {
  const city = makeCity(set.seed, set.kind, set.size);
  const cells = city.w * city.h;
  const people = CITY_SIZES[set.size].people;
  const max = people + 500;
  const u16 = () => new Uint16Array(cells).fill(FAR);
  const w: OutbreakWorld = {
    set, city, t: 0, done: 0, rnd: set.seed ^ 0x5bd1e995, people, n: 0,
    kind: new Uint8Array(max), x: new Float64Array(max), y: new Float64Array(max), px: new Float64Array(max), py: new Float64Array(max), to: new Int32Array(max).fill(-1),
    hp: new Int16Array(max), sick: new Int16Array(max), inside: new Int16Array(max).fill(-1), cool: new Int16Array(max), squad: new Int16Array(max).fill(-1), fear: new Int16Array(max),
    door: Int16Array.from(city.houses.map((b) => b.hp)), healthyIn: new Int16Array(city.houses.length), zombiesIn: new Int16Array(city.houses.length),
    builds: [], on: new Int16Array(cells).fill(-1), squads: [], strikes: [], howls: [], rest: { bomb: 0, cure: 0, blast: 0 }, rule: 0, earned: 0, spent: [], evo: [0, 0, 0],
    hordeEarned: 0, hordeSpent: 0, nextId: 1, waves: [], bitten: 0, killed: 0, saved: 0, dead: 0, history: [], over: false,
    fields: { zombie: u16(), hunger: u16(), home: u16(), evac: u16() }, events: [],
  };
  const open: number[] = [];
  for (let c = 0; c < cells; c++) if (cityWalkable(city.ground[c])) open.push(c);
  const streets = open.filter((c) => city.ground[c] !== GROUND.park);
  for (let i = 0; i < people; i++) {
    const list = roll(w, 5) ? streets : open;
    const id = add(w, FOLK.civilian, list[roll(w, list.length)]);
    // Ein Drittel ist gerade zu Hause
    if (i % 3 === 0) {
      const b = roll(w, city.houses.length);
      if (w.healthyIn[b] < city.houses[b].room) enter(w, id, b);
    }
  }
  const police = city.houses.find((b) => b.use === "police");
  if (police && set.horde < 0) addSquad(w, -1, police.door, 6);
  if (!set.free) {
    const { first, waves } = LEVELS[set.level];
    const part = people / 700;
    for (const n of first) strikeOutbreak(w, 40 + w.strikes.length * 50, Math.max(3, Math.round(n * (0.6 + 0.4 * part))));
    // Lenkt eine Person die Zombies, bringt sie den Nachschub selbst
    if (set.horde < 0) w.waves = waves.map(([at, n, brutes]) => ({ at, n: Math.max(4, Math.round(n * part)), brutes }));
  }
  think(w);
  record(w);
  return w;
}
/** Geld einer Person: Anteil am Startgeld und an den Prämien, minus Ausgaben */
export function outbreakMoney(w: OutbreakWorld, seat: number): number {
  if (w.set.free) return 99999;
  if (seat === w.set.horde) return Math.floor(90 + (w.t * w.people) / 7000 + w.hordeEarned) - w.hordeSpent;
  const start = (LEVELS[w.set.level].money * w.people) / 100;
  // Zu mehreren gibt es etwas mehr, damit für jede Person genug übrig ist
  const n = w.set.guards;
  return Math.floor((start * (1 + 0.12 * (n - 1)) + w.earned) / n) - (w.spent[seat] ?? 0);
}
/** Kopie zum Zurückspringen; Stadtplan und Einstellungen bleiben gemeinsam, solange keine Brücke fällt */
export function copyOutbreak(w: OutbreakWorld): OutbreakWorld {
  return {
    ...w, city: { ...w.city, ground: w.city.ground.slice() },
    kind: w.kind.slice(), x: w.x.slice(), y: w.y.slice(), px: w.px.slice(), py: w.py.slice(), to: w.to.slice(), hp: w.hp.slice(), sick: w.sick.slice(), inside: w.inside.slice(),
    cool: w.cool.slice(), squad: w.squad.slice(), fear: w.fear.slice(), door: w.door.slice(), healthyIn: w.healthyIn.slice(), zombiesIn: w.zombiesIn.slice(), on: w.on.slice(),
    builds: w.builds.map((b) => ({ ...b })), squads: w.squads.map((s) => ({ ...s })), strikes: w.strikes.map((s) => ({ ...s })), howls: w.howls.map((s) => ({ ...s })), rest: { ...w.rest },
    spent: [...w.spent], evo: [...w.evo], waves: w.waves.map((x) => ({ ...x })), history: [...w.history], events: [],
    fields: { zombie: w.fields.zombie.slice(), hunger: w.fields.hunger.slice(), home: w.fields.home.slice(), evac: w.fields.evac.slice() },
  };
}

// ---------------------------------------------------------------- Bausteine

const cellOf = (w: OutbreakWorld, i: number) => Math.floor(w.y[i]) * w.city.w + Math.floor(w.x[i]);
const mid = (w: OutbreakWorld, c: number): [number, number] => [(c % w.city.w) + 0.5, Math.floor(c / w.city.w) + 0.5];
const buildOn = (w: OutbreakWorld, c: number): Building | undefined => (w.on[c] < 0 ? undefined : w.builds.find((b) => b.id === w.on[c]));
/** Diese Bauwerke stehen im Weg */
const solid = (b: BuildKind) => b === "wall" || b === "gate" || b === "tower" || b === "lure";

function add(w: OutbreakWorld, kind: number, c: number): number {
  let i = w.n;
  if (i >= w.kind.length) {
    // Liste voll: Platz von Toten wiederverwenden
    for (i = 0; i < w.kind.length && w.kind[i] !== FOLK.none; i++);
    if (i >= w.kind.length) return -1;
  } else w.n++;
  const [x, y] = mid(w, c);
  w.kind[i] = kind;
  w.x[i] = w.px[i] = x + (roll(w, 61) - 30) / 100;
  w.y[i] = w.py[i] = y + (roll(w, 61) - 30) / 100;
  w.to[i] = -1;
  w.sick[i] = 0;
  w.inside[i] = -1;
  w.cool[i] = roll(w, 10);
  w.squad[i] = -1;
  w.fear[i] = 0;
  w.hp[i] = kind === FOLK.brute ? 260 : kind === FOLK.runner ? 30 : kind === FOLK.walker ? 45 : 100;
  if (isZombie(kind)) w.hp[i] = Math.round(w.hp[i] * (1 + 0.3 * w.evo[1]));
  return i;
}
function enter(w: OutbreakWorld, i: number, b: number) {
  w.inside[i] = b;
  w.fear[i] = 0;
  const [x, y] = mid(w, w.city.houses[b].door);
  w.x[i] = w.px[i] = x;
  w.y[i] = w.py[i] = y;
  w.to[i] = -1;
  if (!w.sick[i] && !isZombie(w.kind[i])) w.healthyIn[b]++;
}
function addSquad(w: OutbreakWorld, seat: number, c: number, men: number) {
  const q: Squad = { id: w.nextId++, s: seat, c, field: route(w, c) };
  w.squads.push(q);
  for (let k = 0; k < men; k++) {
    const i = add(w, FOLK.soldier, c);
    if (i >= 0) w.squad[i] = q.id;
  }
}
/** Meldet einen Ausbruch an: am Stadtrand oder mitten in der Stadt */
function strikeOutbreak(w: OutbreakWorld, at: number, n: number, brutes = 0) {
  const { edge, ground } = w.city;
  const free = edge.filter((c) => cityWalkable(ground[c]));
  let c = free[roll(w, free.length)];
  if (!free.length || roll(w, 100) < (w.set.kind === "island" ? 50 : 35)) {
    for (let k = 0; k < 200; k++) {
      c = roll(w, ground.length);
      if (ground[c] === GROUND.road || ground[c] === GROUND.plaza) break;
    }
  }
  w.strikes.push({ b: "outbreak", c, at, s: brutes, n });
}
/** Art eines neuen Zombies */
const breed = (w: OutbreakWorld) => {
  const p = w.set.breed === "slow" ? 0 : w.set.breed === "fast" ? 85 : 18;
  return roll(w, 100) < p ? FOLK.runner : FOLK.walker;
};
function hurt(w: OutbreakWorld, i: number, damage: number) {
  w.hp[i] -= damage;
  if (w.hp[i] > 0) return;
  const zombie = isZombie(w.kind[i]);
  if (w.events.length < 400) w.events.push({ e: "die", x: w.x[i], y: w.y[i], z: zombie });
  if (zombie) {
    w.killed++;
    w.earned += w.kind[i] === FOLK.brute ? 12 : 2;
  } else if (w.kind[i] === FOLK.civilian) w.dead++;
  w.kind[i] = FOLK.none;
  w.inside[i] = -1;
}
const incubation = (w: OutbreakWorld) => Math.max(8, Math.round((w.set.sick * OUTBREAK_HZ * (75 + roll(w, 51))) / 100 / (1 + 0.4 * w.evo[2])));
function bite(w: OutbreakWorld, i: number) {
  w.sick[i] = incubation(w);
  w.bitten++;
  w.hordeEarned += 1;
  if (w.events.length < 400) w.events.push({ e: "bite", x: w.x[i], y: w.y[i] });
}
function turn(w: OutbreakWorld, i: number) {
  w.kind[i] = breed(w);
  w.hp[i] = Math.round((w.kind[i] === FOLK.runner ? 30 : 45) * (1 + 0.3 * w.evo[1]));
  w.sick[i] = 0;
  w.squad[i] = -1;
  w.to[i] = -1;
  w.cool[i] = 8;
  if (w.events.length < 400) w.events.push({ e: "turn", x: w.x[i], y: w.y[i] });
}
function openHouse(w: OutbreakWorld, b: number, broken: boolean) {
  if (broken) {
    w.door[b] = 0;
    w.events.push({ e: "broken", house: b });
  }
  for (let i = 0; i < w.n; i++) {
    if (w.inside[i] !== b) continue;
    w.inside[i] = -1;
    w.fear[i] = 60;
    // Im Gedränge an der Tür erwischt es einige sofort
    if (broken && w.kind[i] === FOLK.civilian && !w.sick[i] && roll(w, 100) < 30) bite(w, i);
  }
  w.healthyIn[b] = 0;
  w.zombiesIn[b] = 0;
}
function lose(w: OutbreakWorld, b: Building, tell = true) {
  w.builds = w.builds.filter((x) => x !== b);
  if (w.on[b.c] === b.id) w.on[b.c] = -1;
  if (tell) w.events.push({ e: "lost", b: b.b, c: b.c });
}

// ------------------------------------------------------------------- Wege

// Arbeitsspeicher für die Suche, wird bei jedem Aufruf neu gefüllt
let queue = new Int32Array(0);
/** Entfernung zu den Startfeldern in Schritten. pass: 0 = gesperrt, 1 = frei */
function spread(w: OutbreakWorld, out: Uint16Array, from: number[], pass: (c: number) => boolean, limit: number) {
  const { w: cw } = w.city;
  const n = out.length;
  if (queue.length < n) queue = new Int32Array(n);
  out.fill(FAR);
  let end = 0;
  for (const c of from) {
    if (out[c] === 0) continue;
    out[c] = 0;
    queue[end++] = c;
  }
  for (let k = 0; k < end; k++) {
    const c = queue[k];
    const d = out[c] + 1;
    if (d > limit) break;
    const x = c % cw;
    if (x + 1 < cw && out[c + 1] === FAR && pass(c + 1)) { out[c + 1] = d; queue[end++] = c + 1; }
    if (x > 0 && out[c - 1] === FAR && pass(c - 1)) { out[c - 1] = d; queue[end++] = c - 1; }
    if (c + cw < n && out[c + cw] === FAR && pass(c + cw)) { out[c + cw] = d; queue[end++] = c + cw; }
    if (c >= cw && out[c - cw] === FAR && pass(c - cw)) { out[c - cw] = d; queue[end++] = c - cw; }
  }
}
const kindOn = (w: OutbreakWorld, c: number) => (w.on[c] < 0 ? undefined : buildOn(w, c)?.b);
/** Menschen kommen durch Schleusen, aber nicht durch Sperren; Draht und Minen meiden sie */
const humanPass = (w: OutbreakWorld) => {
  const block = new Uint8Array(w.on.length);
  for (const b of w.builds) if (b.b === "wall" || b.b === "tower" || b.b === "lure" || b.b === "wire" || b.b === "mine") block[b.c] = 1;
  return (c: number) => !block[c] && cityWalkable(w.city.ground[c]);
};
function route(w: OutbreakWorld, c: number): Uint16Array {
  const f = new Uint16Array(w.on.length);
  spread(w, f, [c], humanPass(w), 60000);
  return f;
}
/** Eimer für die Suche der Zombies: Sperren zählen als Umweg, weil sie erst eingerissen werden müssen */
const LURE = 0;
const PREY = 6;
const SMELL = 11;
const NOISE = 9;
const WALL = 14;
const REACH = 40;
/** Hubschrauber und Menschenmengen beim Evakuieren sind in der ganzen Stadt zu hören */
const LOUD = 400;
function hunger(w: OutbreakWorld) {
  const { w: cw, ground, houses } = w.city;
  const out = w.fields.hunger;
  const n = out.length;
  out.fill(FAR);
  const reach = w.rule === 2 && w.builds.some((b) => b.b === "evac") ? LOUD : REACH;
  const buckets: number[][] = Array.from({ length: reach + WALL + 2 }, () => []);
  const put = (c: number, d: number) => {
    if (d < out[c]) {
      out[c] = d;
      if (d < buckets.length) buckets[d].push(c);
    }
  };
  for (let i = 0; i < w.n; i++) if ((w.kind[i] === FOLK.civilian || w.kind[i] === FOLK.soldier) && w.inside[i] < 0 && !w.sick[i]) put(cellOf(w, i), PREY);
  for (let b = 0; b < houses.length; b++) if (w.healthyIn[b] > 0 && w.door[b] > 0) put(houses[b].door, SMELL);
  const extra = new Uint8Array(n);
  for (const b of w.builds) {
    if (b.b === "lure") put(b.c, LURE);
    else if (b.b === "tower") put(b.c, NOISE);
    if (solid(b.b)) extra[b.c] = WALL;
  }
  for (const h of w.howls) put(h.c, LURE);
  for (let d = 0; d <= reach; d++) {
    const list = buckets[d];
    for (let k = 0; k < list.length; k++) {
      const c = list[k];
      if (out[c] !== d) continue;
      const x = c % cw;
      for (const to of [x + 1 < cw ? c + 1 : -1, x > 0 ? c - 1 : -1, c + cw < n ? c + cw : -1, c - cw]) {
        if (to < 0 || !cityWalkable(ground[to])) continue;
        // Wer von to nach c will, muss das Bauwerk auf c einreißen
        put(to, d + 1 + extra[c]);
      }
    }
  }
}
/** Alle halbe Sekunde: Wege neu ausrechnen */
function think(w: OutbreakWorld) {
  const { houses } = w.city;
  const pass = humanPass(w);
  const zombies: number[] = [];
  w.healthyIn.fill(0);
  w.zombiesIn.fill(0);
  for (let i = 0; i < w.n; i++) {
    const k = w.kind[i];
    const b = w.inside[i];
    if (isZombie(k)) {
      if (b < 0) zombies.push(cellOf(w, i));
      else w.zombiesIn[b]++;
    } else if (k === FOLK.civilian && b >= 0 && !w.sick[i]) w.healthyIn[b]++;
  }
  // Angst geht nicht durch Sperren und Schleusen
  spread(w, w.fields.zombie, zombies, (c) => pass(c) && kindOn(w, c) !== "gate", 12);
  hunger(w);
  spread(w, w.fields.home, houses.flatMap((b, i) => (w.door[i] > 0 && w.healthyIn[i] < b.room && w.fields.zombie[b.door] > 2 ? [b.door] : [])), pass, 60000);
  spread(w, w.fields.evac, w.builds.filter((b) => b.b === "evac").map((b) => b.c), pass, 60000);
}

// --------------------------------------------------------------- Befehle

const near = (w: OutbreakWorld, a: number, b: number) => {
  const dx = (a % w.city.w) - (b % w.city.w);
  const dy = Math.floor(a / w.city.w) - Math.floor(b / w.city.w);
  return Math.sqrt(dx * dx + dy * dy);
};
/** Passt das Bauwerk auf dieses Feld? */
export function canBuild(w: OutbreakWorld, b: BuildKind, c: number): boolean {
  const g = w.city.ground[c];
  if (b === "sniper") return g === GROUND.house && !w.builds.some((x) => x.b === "sniper" && w.city.house[x.c] === w.city.house[c]);
  if (!cityWalkable(g) || w.on[c] >= 0) return false;
  // Haustüren bleiben frei, sonst kommt niemand mehr hinein
  if (solid(b) && w.city.houses.some((h) => h.door === c)) return false;
  if (b === "evac") return w.builds.filter((x) => x.b === "evac").length < EVAC_PADS;
  return true;
}
/** Alle Felder einer Brücke, die an diesem Feld hängen */
export function bridgeCells(w: OutbreakWorld, c: number): number[] {
  const { ground, w: cw } = w.city;
  if (ground[c] !== GROUND.bridge) return [];
  const list = [c];
  for (let k = 0; k < list.length; k++) for (const d of [1, -1, cw, -cw]) {
    const to = list[k] + d;
    if (ground[to] === GROUND.bridge && !list.includes(to) && ((d !== 1 && d !== -1) || Math.floor(to / cw) === Math.floor(list[k] / cw))) list.push(to);
  }
  return list;
}
/** Zombies aussetzen geht nur am Stadtrand und nicht direkt neben Menschen mit Waffen */
export const canSwarm = (w: OutbreakWorld, c: number) => {
  const x = c % w.city.w;
  const y = Math.floor(c / w.city.w);
  return cityWalkable(w.city.ground[c]) && (x < 7 || y < 7 || x >= w.city.w - 7 || y >= w.city.h - 7) && !w.builds.some((b) => near(w, b.c, c) < 4);
};
/** Führt einen Befehl aus. false = geht gerade nicht (dann passiert nirgends etwas) */
export function applyOrder(w: OutbreakWorld, o: OutbreakOrder): boolean {
  if (w.over) return false;
  const horde = o.s === w.set.horde;
  const pay = (n: number) => {
    if (w.set.free) return true;
    if (outbreakMoney(w, o.s) < n) return false;
    if (horde) w.hordeSpent += n;
    else w.spent[o.s] = (w.spent[o.s] ?? 0) + n;
    return true;
  };
  if (horde !== (o.t === "horde") && !w.set.free) return false;
  switch (o.t) {
    case "build": {
      let any = false;
      for (const c of o.c) {
        if (!canBuild(w, o.b, c) || !pay(OUTBREAK_COST[o.b])) continue;
        any = true;
        const b: Building = { id: w.nextId++, b: o.b, c, s: o.s, hp: BUILD_HP[o.b], at: w.t, cool: o.b === "evac" ? Math.max(EVAC_FIRST, w.t + EVAC_EVERY) : w.t + 5, heat: 0, hot: false };
        w.builds.push(b);
        // Der Scharfschütze sitzt auf dem Dach und steht niemandem im Weg
        if (o.b !== "sniper") w.on[c] = b.id;
      }
      if (any) think(w);
      return any;
    }
    case "remove": {
      const b = w.builds.find((x) => x.c === o.c) ?? w.builds.find((x) => x.b === "sniper" && w.city.house[o.c] >= 0 && w.city.house[x.c] === w.city.house[o.c]);
      if (!b || (b.s !== o.s && !w.set.free)) return false;
      // Vor dem Start alles zurück, danach die Hälfte je nach Zustand
      const part = w.t === 0 ? 1 : (0.5 * b.hp) / BUILD_HP[b.b];
      w.spent[o.s] = (w.spent[o.s] ?? 0) - Math.floor(OUTBREAK_COST[b.b] * part);
      lose(w, b, false);
      think(w);
      return true;
    }
    case "squad":
      if (!cityWalkable(w.city.ground[o.c]) || w.squads.length >= 24 || w.fields.zombie[o.c] < 3 || !pay(OUTBREAK_COST.squad)) return false;
      addSquad(w, o.s, o.c, SQUAD_MEN);
      return true;
    case "send": {
      const q = w.squads.find((x) => x.id === o.id);
      if (!q || (q.s !== o.s && q.s >= 0 && !w.set.free) || !cityWalkable(w.city.ground[o.c])) return false;
      q.c = o.c;
      q.field = route(w, o.c);
      return true;
    }
    case "strike": {
      if (w.t < w.rest[o.b] && !w.set.free) return false;
      if (o.b === "blast" && (w.city.ground[o.c] !== GROUND.bridge || w.strikes.some((s) => s.b === "blast" && bridgeCells(w, s.c).includes(o.c)))) return false;
      if (!pay(OUTBREAK_COST[o.b])) return false;
      w.rest[o.b] = w.t + OUTBREAK_REST[o.b];
      w.strikes.push({ b: o.b, c: o.c, at: w.t + OUTBREAK_DELAY[o.b], s: o.s, n: 0 });
      return true;
    }
    case "rule":
      if (w.rule === o.n) return false;
      w.rule = o.n;
      return true;
    case "horde": {
      const k = ["speed", "strength", "virus"].indexOf(o.b);
      if (k >= 0) {
        if (w.evo[k] >= 3 || !pay(OUTBREAK_COST[o.b] * (w.evo[k] + 1))) return false;
        w.evo[k]++;
        return true;
      }
      if (o.b === "howl") {
        if (!cityWalkable(w.city.ground[o.c]) || !pay(OUTBREAK_COST.howl)) return false;
        w.howls = [{ c: o.c, until: w.t + 120 }];
        w.events.push({ e: "howl", c: o.c });
        return true;
      }
      if (!canSwarm(w, o.c) || !pay(OUTBREAK_COST.swarm)) return false;
      w.strikes.push({ b: "outbreak", c: o.c, at: w.t + 30, s: w.evo[1] > 1 ? 1 : 0, n: 5 });
      return true;
    }
    case "free": {
      if (!w.set.free || !cityWalkable(w.city.ground[o.c])) return false;
      for (let i = 0; i < o.n; i++) add(w, o.kind, o.c);
      return true;
    }
  }
}

// ---------------------------------------------------------------- Schritt

/** Ist zwischen zwei Punkten freie Sicht? Häuser und Felsen verdecken */
function sees(w: OutbreakWorld, x: number, y: number, tx: number, ty: number): boolean {
  const dx = tx - x;
  const dy = ty - y;
  const n = Math.ceil(Math.sqrt(dx * dx + dy * dy) * 2);
  for (let k = 1; k < n; k++) {
    const g = w.city.ground[Math.floor(y + (dy * k) / n) * w.city.w + Math.floor(x + (dx * k) / n)];
    if (g === GROUND.house || g === GROUND.rock) return false;
  }
  return true;
}
// Wer steht auf welchem Feld: verkettete Listen, werden in jedem Schritt neu gebaut
let head = new Int32Array(0);
let next = new Int32Array(0);
function index(w: OutbreakWorld) {
  if (head.length !== w.on.length) head = new Int32Array(w.on.length);
  if (next.length < w.kind.length) next = new Int32Array(w.kind.length);
  head.fill(-1);
  for (let i = w.n - 1; i >= 0; i--) {
    if (!w.kind[i] || w.kind[i] === FOLK.saved || w.inside[i] >= 0) continue;
    const c = cellOf(w, i);
    next[i] = head[c];
    head[c] = i;
  }
}
/** Nächster Zombie in Reichweite oder -1 */
function target(w: OutbreakWorld, x: number, y: number, range: number, look: boolean): number {
  const { w: cw, h } = w.city;
  let found = -1;
  let top = range * range;
  const [x0, x1] = [Math.max(0, Math.floor(x - range)), Math.min(cw - 1, Math.floor(x + range))];
  const [y0, y1] = [Math.max(0, Math.floor(y - range)), Math.min(h - 1, Math.floor(y + range))];
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    for (let i = head[cy * cw + cx]; i >= 0; i = next[i]) {
      if (!isZombie(w.kind[i])) continue;
      const d = (w.x[i] - x) * (w.x[i] - x) + (w.y[i] - y) * (w.y[i] - y);
      if (d < top && (!look || sees(w, x, y, w.x[i], w.y[i]))) {
        top = d;
        found = i;
      }
    }
  }
  return found;
}
/** Alle im Umkreis eines Felds */
function around(w: OutbreakWorld, x: number, y: number, range: number): number[] {
  const { w: cw, h } = w.city;
  const out: number[] = [];
  for (let cy = Math.max(0, Math.floor(y - range)); cy <= Math.min(h - 1, Math.floor(y + range)); cy++) {
    for (let cx = Math.max(0, Math.floor(x - range)); cx <= Math.min(cw - 1, Math.floor(x + range)); cx++) {
      for (let i = head[cy * cw + cx]; i >= 0; i = next[i]) if ((w.x[i] - x) * (w.x[i] - x) + (w.y[i] - y) * (w.y[i] - y) <= range * range) out.push(i);
    }
  }
  return out;
}

const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
/** Bestes Nachbarfeld: kleinster Wert von cost. Schräg nur, wenn beide Seiten frei sind */
function best(w: OutbreakWorld, i: number, c: number, open: (c: number) => boolean, cost: (c: number) => number, stay: boolean): number {
  const { w: cw, h } = w.city;
  const x = c % cw;
  const y = Math.floor(c / cw);
  let to = -1;
  let low = stay ? cost(c) : Infinity;
  const turnBy = (i + w.t) & 3;
  for (let k = 0; k < 8; k++) {
    // Reihenfolge je Person verschieden, sonst gehen alle dieselbe Seite entlang
    const [dx, dy] = k < 4 ? DIRS[(k + turnBy) & 3] : DIRS[4 + ((k + turnBy) & 3)];
    const [nx, ny] = [x + dx, y + dy];
    if (nx < 0 || ny < 0 || nx >= cw || ny >= h) continue;
    const at = ny * cw + nx;
    if (!open(at) || (dx && dy && (!open(y * cw + nx) || !open(ny * cw + x)))) continue;
    const v = cost(at) + (dx && dy ? 0.4 : 0);
    if (v < low) {
      low = v;
      to = at;
    }
  }
  return to;
}
/** Einen Schritt auf das Zielfeld zu; jede Person hält ihren eigenen Abstand zur Mitte */
function walk(w: OutbreakWorld, i: number, speed: number) {
  const { w: cw, h, ground } = w.city;
  const to = w.to[i];
  if (to < 0) return;
  const tx = (to % cw) + 0.5 + (((i * 7) % 11) - 5) * 0.07;
  const ty = Math.floor(to / cw) + 0.5 + (((i * 5) % 11) - 5) * 0.07;
  const dx = tx - w.x[i];
  const dy = ty - w.y[i];
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d <= speed) {
    w.x[i] = tx;
    w.y[i] = ty;
    w.to[i] = -1;
    return;
  }
  const x = clamp(w.x[i] + (dx / d) * speed, 0.05, cw - 0.05);
  const y = clamp(w.y[i] + (dy / d) * speed, 0.05, h - 0.05);
  if (cityWalkable(ground[Math.floor(y) * cw + Math.floor(x)])) {
    w.x[i] = x;
    w.y[i] = y;
  } else w.to[i] = -1;
}
/** Nicht aufeinander stehen: Wer im selben Feld zu nah ist, rückt etwas ab */
function shove(w: OutbreakWorld, i: number, c: number) {
  const { w: cw, ground } = w.city;
  for (let j = next[i], k = 0; j >= 0 && k < 3; j = next[j], k++) {
    const dx = w.x[i] - w.x[j];
    const dy = w.y[i] - w.y[j];
    const d = dx * dx + dy * dy;
    if (d > 0.09 || d === 0) continue;
    const f = 0.03 / Math.sqrt(d);
    const x = w.x[i] + dx * f;
    const y = w.y[i] + dy * f;
    if (Math.floor(y) * cw + Math.floor(x) === c && cityWalkable(ground[c])) {
      w.x[i] = x;
      w.y[i] = y;
    }
  }
}

function civilian(w: OutbreakWorld, i: number, c: number, block: Uint8Array) {
  const { zombie, home, evac } = w.fields;
  const { ground, houses, house: _h } = w.city;
  const danger = zombie[c];
  if (danger <= 6) w.fear[i] = 40;
  else if (w.fear[i] > 0) w.fear[i]--;
  const scared = w.fear[i] > 0;
  const open = (to: number) => cityWalkable(ground[to]) && !block[to];
  // Bis zum Abflug am Landeplatz bleiben
  const goEvac = w.rule === 2 && evac[c] < FAR;
  const goHome = !goEvac && home[c] < FAR && (w.rule === 1 || (scared && w.sick[i] === 0 && home[c] < 14));
  if (goHome && home[c] === 0 && !w.sick[i]) {
    for (let b = 0; b < houses.length; b++) if (houses[b].door === c && w.door[b] > 0 && w.healthyIn[b] < houses[b].room) return enter(w, i, b);
  }
  if (w.to[i] < 0 || ((w.t + i) & 3) === 0) {
    const risk = (to: number) => (zombie[to] < 6 ? (6 - zombie[to]) * 3.5 : 0);
    if (goEvac || goHome) {
      const f = goEvac ? evac : home;
      // Am Landeplatz verteilen sich die Wartenden
      if (goEvac && evac[c] <= 1 + (i % 3) && danger > 4) w.to[i] = -1;
      else w.to[i] = best(w, i, c, open, (to) => (f[to] === FAR ? 9999 : f[to]) + risk(to), true);
    } else if (danger < 9) w.to[i] = best(w, i, c, open, (to) => -Math.min(12, zombie[to]), true);
    else if (w.to[i] < 0 && roll(w, scared ? 2 : 9) === 0) {
      // Bummeln: ein zufälliges freies Nachbarfeld
      const [dx, dy] = DIRS[roll(w, 4)];
      const x = (c % w.city.w) + dx;
      const y = Math.floor(c / w.city.w) + dy;
      const to = y * w.city.w + x;
      if (x >= 0 && y >= 0 && x < w.city.w && y < w.city.h && open(to)) w.to[i] = to;
    }
  }
  walk(w, i, scared ? 0.17 + (i % 5) * 0.01 : goEvac || goHome ? 0.13 : 0.07);
}
function soldier(w: OutbreakWorld, i: number, c: number, block: Uint8Array) {
  const q = w.squads.find((x) => x.id === w.squad[i]);
  const open = (to: number) => cityWalkable(w.city.ground[to]) && !block[to];
  if (w.cool[i] > 0) w.cool[i]--;
  else {
    const z = target(w, w.x[i], w.y[i], OUTBREAK_RANGE.soldier, true);
    if (z >= 0) {
      w.cool[i] = 7;
      if (w.events.length < 400) w.events.push({ e: "shot", x: w.x[i], y: w.y[i], tx: w.x[z], ty: w.y[z], by: "soldier" });
      hurt(w, z, 13);
    } else w.cool[i] = 2;
  }
  if (!q) return;
  if ((w.to[i] < 0 || ((w.t + i) & 3) === 0) && q.field[c] > (i % 4 === 0 ? 0 : 1)) w.to[i] = best(w, i, c, open, (to) => q.field[to], true);
  walk(w, i, 0.15);
}
function zombie(w: OutbreakWorld, i: number, c: number, howl: boolean) {
  const { hunger: f } = w.fields;
  const { ground, houses, w: cw } = w.city;
  const kind = w.kind[i];
  if (w.cool[i] > 0) w.cool[i]--;
  const strong = 1 + 0.35 * w.evo[1];
  if (w.cool[i] === 0) {
    // Beißen, wer in Reichweite ist
    for (const j of around(w, w.x[i], w.y[i], 0.75)) {
      const k = w.kind[j];
      if ((k !== FOLK.civilian && k !== FOLK.soldier) || w.sick[j]) continue;
      w.cool[i] = kind === FOLK.runner ? 9 : 13;
      if (k === FOLK.civilian) bite(w, j);
      else {
        w.hp[j] -= Math.round((kind === FOLK.brute ? 60 : 22) * strong);
        if (w.hp[j] <= 0) bite(w, j);
      }
      return;
    }
  }
  // Tür einschlagen, wenn dahinter jemand ist
  if (f[c] === SMELL && !howl) {
    for (let b = 0; b < houses.length; b++) {
      if (houses[b].door !== c || w.door[b] <= 0 || !w.healthyIn[b]) continue;
      if (w.cool[i] === 0) {
        w.cool[i] = 10;
        w.door[b] = Math.max(0, w.door[b] - Math.round((kind === FOLK.brute ? 30 : 5) * strong));
        if (!w.door[b]) openHouse(w, b, true);
      }
      return;
    }
  }
  if (w.to[i] < 0 || ((w.t + i) & 3) === 0) {
    const open = (to: number) => cityWalkable(ground[to]);
    if (f[c] < FAR) w.to[i] = best(w, i, c, open, (to) => f[to] + (w.on[to] >= 0 && solid(buildOn(w, to)!.b) ? WALL : 0), false);
    else if (w.to[i] < 0) {
      // Nichts in der Nähe: geradeaus schlurfen, manchmal abbiegen
      const [dx, dy] = DIRS[(Math.floor((w.t + i * 37) / 60) * 3 + i + roll(w, 5 + (i % 3) ? 2 : 4)) & 3];
      const x = (c % cw) + dx;
      const y = Math.floor(c / cw) + dy;
      const to = y * cw + x;
      if (x >= 0 && y >= 0 && x < cw && y < w.city.h && open(to)) w.to[i] = to;
    }
  }
  const to = w.to[i];
  let slow = 1;
  const here = w.on[c] >= 0 ? buildOn(w, c) : undefined;
  if (here?.b === "wire") {
    slow = 0.35;
    if ((w.t + i) % 5 === 0) {
      here.hp--;
      hurt(w, i, 4);
      if (here.hp <= 0) lose(w, here);
      if (!w.kind[i]) return;
    }
  }
  if (to >= 0 && to !== c && w.on[to] >= 0) {
    const b = buildOn(w, to)!;
    if (solid(b.b)) {
      if (w.cool[i] === 0) {
        w.cool[i] = 10;
        b.hp -= Math.round((kind === FOLK.brute ? 34 : 5) * strong);
        if (b.hp <= 0) lose(w, b);
      }
      return;
    }
  }
  const speed = (kind === FOLK.runner ? 0.2 : kind === FOLK.brute ? 0.085 : 0.1 + (i % 6) * 0.006) * (1 + 0.14 * w.evo[0]);
  walk(w, i, (f[c] < FAR ? speed : speed * 0.6) * slow);
}

function defend(w: OutbreakWorld) {
  for (const b of [...w.builds]) {
    if (b.b === "tower" || b.b === "sniper") {
      if (b.b === "tower") {
        if (b.hot && b.heat <= 0) b.hot = false;
        if (b.hot || w.t < b.cool) {
          if (b.heat > 0 && (b.hot || w.t > b.cool + 4)) b.heat--;
          continue;
        }
      } else if (w.t < b.cool) continue;
      const [x, y] = mid(w, b.c);
      const z = target(w, x, y, OUTBREAK_RANGE[b.b], b.b === "tower");
      if (z < 0) {
        b.cool = w.t + 3;
        if (b.heat > 0) b.heat -= 3;
        continue;
      }
      if (w.events.length < 400) w.events.push({ e: "shot", x, y, tx: w.x[z], ty: w.y[z], by: b.b });
      if (b.b === "tower") {
        b.cool = w.t + 2;
        b.heat += 2;
        if (b.heat >= 50) b.hot = true;
        hurt(w, z, 10);
      } else {
        b.cool = w.t + 13;
        hurt(w, z, 70);
      }
    } else if (b.b === "mine") {
      let z = false;
      for (let i = head[b.c]; i >= 0; i = next[i]) if (isZombie(w.kind[i])) z = true;
      if (!z) continue;
      const [x, y] = mid(w, b.c);
      for (const i of around(w, x, y, OUTBREAK_RANGE.mine)) if (isZombie(w.kind[i])) hurt(w, i, 130);
      else if (roll(w, 2)) hurt(w, i, 200);
      lose(w, b, false);
      w.events.push({ e: "mine", c: b.c });
    } else if (b.b === "evac" && w.t >= b.cool) {
      const [x, y] = mid(w, b.c);
      const list = around(w, x, y, OUTBREAK_RANGE.evac);
      // Bei Zombies am Landeplatz dreht der Hubschrauber ab, wer krank aussieht, darf nicht mit
      const safe = !list.some((i) => isZombie(w.kind[i]) && (w.x[i] - x) * (w.x[i] - x) + (w.y[i] - y) * (w.y[i] - y) < 6.3);
      let n = 0;
      if (safe && w.rule === 2) for (const i of list) {
        if (n >= evacRoom(w.people) || w.kind[i] !== FOLK.civilian || w.sick[i]) continue;
        w.kind[i] = FOLK.saved;
        w.saved++;
        w.earned += 1;
        n++;
      }
      b.cool = w.t + (safe ? EVAC_EVERY : 40);
      if (n) w.events.push({ e: "lift", c: b.c, n });
    }
  }
}
function land(w: OutbreakWorld, s: Strike) {
  const [x, y] = mid(w, s.c);
  if (s.b === "outbreak") {
    for (let k = 0; k < s.n; k++) add(w, k < s.s ? FOLK.brute : breed(w), s.c);
    w.events.push({ e: "outbreak", c: s.c });
  } else if (s.b === "bomb") {
    w.events.push({ e: "boom", c: s.c });
    for (const i of around(w, x, y, OUTBREAK_RANGE.bomb)) hurt(w, i, 400);
    for (const b of w.builds.filter((q) => near(w, q.c, s.c) <= OUTBREAK_RANGE.bomb)) lose(w, b);
    w.city.houses.forEach((b, i) => {
      if (w.door[i] > 0 && near(w, b.door, s.c) <= OUTBREAK_RANGE.bomb) {
        w.door[i] -= 90;
        if (w.door[i] <= 0) openHouse(w, i, true);
      }
    });
  } else if (s.b === "cure") {
    w.events.push({ e: "cure", c: s.c });
    for (const i of around(w, x, y, OUTBREAK_RANGE.cure)) if (w.sick[i]) {
      w.sick[i] = 0;
      w.hp[i] = 100;
      w.events.push({ e: "cured", x: w.x[i], y: w.y[i] });
    }
    // Wirkt auch in den Häusern ringsum
    for (let i = 0; i < w.n; i++) if (w.sick[i] && w.inside[i] >= 0 && near(w, w.city.houses[w.inside[i]].door, s.c) <= OUTBREAK_RANGE.cure) w.sick[i] = 0;
  } else {
    const cells = bridgeCells(w, s.c);
    if (!cells.length) return;
    w.events.push({ e: "blast", c: s.c });
    for (const c of cells) {
      for (let i = head[c]; i >= 0; i = next[i]) hurt(w, i, 400);
      const b = buildOn(w, c);
      if (b) lose(w, b);
      w.city.ground[c] = GROUND.water;
    }
    for (const q of w.squads) {
      if (!cityWalkable(w.city.ground[q.c])) continue;
      q.field = route(w, q.c);
    }
  }
}
/** gesund, gebissen, Zombies, ausgeflogen, tot */
export function outbreakCount(w: OutbreakWorld): [number, number, number, number, number] {
  let [ok, sick, zombies] = [0, 0, 0];
  for (let i = 0; i < w.n; i++) {
    const k = w.kind[i];
    if (isZombie(k)) zombies++;
    else if (k === FOLK.civilian) w.sick[i] ? sick++ : ok++;
    else if (k === FOLK.soldier && w.sick[i]) sick++;
  }
  return [ok, sick, zombies, w.saved, w.dead];
}
/** Überlebende: ausgeflogen oder gesund in der Stadt */
export const outbreakAlive = (w: OutbreakWorld) => {
  const [ok, , , saved] = outbreakCount(w);
  return ok + saved;
};
const record = (w: OutbreakWorld) => w.history.push(outbreakCount(w));
export const outbreakEnd = (set: OutbreakSetup) => (set.free ? OUTBREAK_FREE_TICKS : OUTBREAK_TICKS);

export function stepOutbreak(w: OutbreakWorld) {
  if (w.over) return;
  w.px.set(w.x);
  w.py.set(w.y);
  index(w);
  for (const s of w.strikes) if (s.at === w.t) land(w, s);
  w.strikes = w.strikes.filter((s) => s.at > w.t);
  w.howls = w.howls.filter((h) => h.until > w.t);
  // Neue Ausbrüche melden sich zwölf Sekunden vorher
  for (const x of w.waves) if (x.at - 120 === w.t) strikeOutbreak(w, x.at, x.n, x.brutes);
  if (w.t % 5 === 0) think(w);
  const block = new Uint8Array(w.on.length);
  for (const b of w.builds) if (b.b === "wall" || b.b === "tower" || b.b === "lure" || b.b === "wire" || b.b === "mine") block[b.c] = 1;
  index(w);
  defend(w);

  const hospitals = w.t % 10 === 0 ? w.city.houses.filter((b, i) => b.use === "hospital" && w.door[i] > 0) : [];
  const howl = w.howls.length > 0;
  for (let i = 0; i < w.n; i++) {
    const k = w.kind[i];
    if (!k || k === FOLK.saved) continue;
    const b = w.inside[i];
    if (w.sick[i] > 0) {
      const c = b >= 0 ? w.city.houses[b].door : cellOf(w, i);
      if (hospitals.some((q) => near(w, q.door, c) <= OUTBREAK_RANGE.hospital) && roll(w, 100) < 30) {
        w.sick[i] = 0;
        w.hp[i] = 100;
        w.events.push({ e: "cured", x: w.x[i], y: w.y[i] });
      } else if (--w.sick[i] === 0) {
        turn(w, i);
        if (b >= 0) w.zombiesIn[b]++;
        continue;
      }
    }
    if (b >= 0) {
      if (isZombie(k)) {
        // Im Haus greift die Seuche um sich, bis niemand mehr übrig ist. Dann geht die Tür auf
        if (w.healthyIn[b] <= 0) openHouse(w, b, true);
        else if (w.cool[i] > 0) w.cool[i]--;
        else {
          w.cool[i] = 25;
          for (let j = 0; j < w.n; j++) if (w.inside[j] === b && w.kind[j] === FOLK.civilian && !w.sick[j]) {
            bite(w, j);
            w.healthyIn[b]--;
            break;
          }
        }
      } else if (w.rule === 2 && w.fields.evac[w.city.houses[b].door] < FAR && w.fields.zombie[w.city.houses[b].door] > 5 && roll(w, 60) === 0) leaveHouse(w, i, b);
      else if (w.rule === 0 && w.t > 100 && w.fields.zombie[w.city.houses[b].door] > 11 && roll(w, 900) === 0) leaveHouse(w, i, b);
      continue;
    }
    const c = cellOf(w, i);
    if (isZombie(k)) zombie(w, i, c, howl);
    else if (k === FOLK.soldier) soldier(w, i, c, block);
    else civilian(w, i, c, block);
    if (w.kind[i] && w.inside[i] < 0) shove(w, i, cellOf(w, i));
  }
  // Trupps ohne Leute auflösen
  if (w.t % 10 === 0) w.squads = w.squads.filter((q) => { for (let i = 0; i < w.n; i++) if (w.squad[i] === q.id && w.kind[i] === FOLK.soldier) return true; return false; });
  w.t++;
  if (w.t % HISTORY_EVERY === 0) {
    record(w);
    const [ok, sick, zombies] = w.history[w.history.length - 1];
    const calm = !sick && !zombies && !w.waves.some((x) => x.at >= w.t) && !w.strikes.some((s) => s.b === "outbreak");
    if (!w.set.free && ((calm && w.set.horde < 0) || ok === 0)) w.over = true;
  }
  if (w.t >= outbreakEnd(w.set)) {
    if (!w.set.free && !w.over) w.events.push({ e: "late" });
    w.over = true;
  }
}
function leaveHouse(w: OutbreakWorld, i: number, b: number) {
  w.inside[i] = -1;
  if (!w.sick[i]) w.healthyIn[b]--;
}
/** Führt fällige Befehle aus und rechnet bis Schritt t. orders ist nach k sortiert und wächst nur am Ende */
export function runOutbreak(w: OutbreakWorld, orders: OutbreakOrder[], t: number) {
  for (;;) {
    while (w.done < orders.length && orders[w.done].k <= w.t) applyOrder(w, orders[w.done++]);
    if (w.t >= t || w.over) return;
    stepOutbreak(w);
  }
}

// -------------------------------------------------------------- Bauhilfen

/** Tippen auf eine Straße: alle Felder quer darüber, damit die Sperre keine Lücke lässt */
export function acrossRoad(w: OutbreakWorld, c: number): number[] {
  const { w: cw, h, ground } = w.city;
  if (!cityWalkable(ground[c])) return [];
  const x = c % cw;
  const y = Math.floor(c / cw);
  const line = (dx: number, dy: number) => {
    const out = [c];
    for (const dir of [1, -1]) for (let k = 1; k < 40; k++) {
      const [nx, ny] = [x + dx * k * dir, y + dy * k * dir];
      if (nx < 0 || ny < 0 || nx >= cw || ny >= h || !cityWalkable(ground[ny * cw + nx])) break;
      out.push(ny * cw + nx);
    }
    return out;
  };
  const [a, b] = [line(1, 0), line(0, 1)];
  const short = a.length <= b.length ? a : b;
  // Auf Plätzen und in Parks gibt es keine Straßenbreite
  return short.length <= 8 ? short.sort((p, q) => p - q) : [c];
}
/** Gezogene Linie ohne diagonale Lücken */
export function lineCells(w: OutbreakWorld, from: number, to: number): number[] {
  const { w: cw } = w.city;
  let [x, y] = [from % cw, Math.floor(from / cw)];
  const [tx, ty] = [to % cw, Math.floor(to / cw)];
  const out = [from];
  const [nx, ny] = [Math.abs(tx - x), Math.abs(ty - y)];
  for (let i = 0, j = 0; (i < nx || j < ny) && out.length < 40; ) {
    if ((i + 0.5) * ny < (j + 0.5) * nx) {
      x += tx > x ? 1 : -1;
      i++;
    } else {
      y += ty > y ? 1 : -1;
      j++;
    }
    out.push(y * cw + x);
  }
  return out;
}
