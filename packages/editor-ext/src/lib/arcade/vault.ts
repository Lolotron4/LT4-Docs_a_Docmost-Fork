// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Altgeld": ein Tresor mit genau 1.000.000 Münzen und Scheinen, zusammen genau 1.000.000.000 Taler wert.
// Münzen kommen in die Schmelze, Scheine in die Konfettimühle, dafür gibt es Marken für besseres Werkzeug.
//
// Jeder Schritt trägt seine Uhrzeit. Was Drohnen und Maschinen dazwischen schaffen, wird ausgerechnet: Browser
// und Server kommen darum zum selben Stand. Im gemeinsamen Tresor gilt die Reihenfolge des Servers; ein Schritt,
// der dann nicht mehr geht, wird übersprungen.

/** Eine Ebene hat VT_SIDE × VT_SIDE Felder von einem Meter, die Ebenen liegen im Abstand VT_STEP hintereinander */
export const VT_SIDE = 18;
export const VT_STEP = 21;
const AREA = VT_SIDE * VT_SIDE;
/** kind 0 = Münzen (Schmelze), 1 = Scheine (Konfettimühle) */
export type VtKind = 0 | 1;
export interface VtPart {
  kind: VtKind;
  n: number;
  /** Taler pro Stück */
  value: number;
}
/** Ebenen; zwei Teile liegen nebeneinander (links, rechts) */
export const VT_LEVELS: { parts: VtPart[]; gate: number; tube: number }[] = [
  { parts: [{ kind: 0, n: 10_000, value: 1 }], gate: 0, tube: 0 },
  { parts: [{ kind: 1, n: 40_000, value: 20 }], gate: 4_500, tube: 25_000 },
  { parts: [{ kind: 0, n: 120_000, value: 100 }], gate: 600_000, tube: 1.2e6 },
  { parts: [{ kind: 1, n: 280_000, value: 500 }], gate: 1.4e7, tube: 2.5e7 },
  { parts: [{ kind: 0, n: 252_810, value: 1_000 }, { kind: 1, n: 297_190, value: 2_000 }], gate: 2.2e8, tube: 3e8 },
];
export const VT_PIECES = 1_000_000;
export const VT_WORTH = 1_000_000_000;
export const VT_CELLS = VT_LEVELS.length * AREA;

/** Werkzeuge: Stück pro Griff und Umkreis in Feldern */
export const VT_TOOLS = [
  { id: "hands", cost: 0, power: 5, r: 0 },
  { id: "bucket", cost: 60, power: 9, r: 1 },
  { id: "trowel", cost: 1_500, power: 15, r: 1 },
  { id: "shovel", cost: 45_000, power: 25, r: 1 },
  { id: "snow", cost: 900_000, power: 42, r: 2 },
  { id: "vacuum", cost: 1.2e7, power: 68, r: 2 },
  { id: "turbo", cost: 1.8e8, power: 110, r: 3 },
  { id: "storm", cost: 1.5e9, power: 180, r: 3 },
] as const;

/** Ausbau in Stufen. Reihenfolge nicht ändern, nur hinten anfügen: Spielstände merken sich die Nummern */
export const VT_TRACKS = [
  { id: "grip", max: 20, cost: 35, grow: 2.35 },
  { id: "swing", max: 15, cost: 60, grow: 3 },
  { id: "bag", max: 22, cost: 25, grow: 2.15 },
  { id: "boots", max: 14, cost: 80, grow: 3.1 },
  { id: "reach", max: 10, cost: 200, grow: 4.6 },
  { id: "pay", max: 25, cost: 120, grow: 2.05 },
  { id: "machine", max: 24, cost: 45, grow: 2.1 },
  { id: "drones", max: 16, cost: 1_200, grow: 2.6 },
  { id: "rotor", max: 15, cost: 2_500, grow: 2.7 },
  { id: "luck", max: 10, cost: 500, grow: 4.8 },
  { id: "vortex", max: 8, cost: 6_000, grow: 6.2 },
  { id: "overload", max: 6, cost: 40_000, grow: 8 },
  { id: "rally", max: 6, cost: 90_000, grow: 7 },
] as const;
export type VtTrack = (typeof VT_TRACKS)[number]["id"];
const TRACK = Object.fromEntries(VT_TRACKS.map((t, i) => [t.id, i])) as Record<VtTrack, number>;
export const vtTrack = (id: VtTrack) => TRACK[id];

/** Prämien für goldene Schlüssel, bleiben für immer. Nur hinten anfügen */
export const VT_PERKS = [
  { id: "start", cost: 1 },
  { id: "bag", cost: 1 },
  { id: "boots", cost: 1 },
  { id: "drones", cost: 2 },
  { id: "pay", cost: 2 },
  { id: "night", cost: 2 },
  { id: "machine", cost: 2 },
  { id: "grip", cost: 2 },
  { id: "gold", cost: 2 },
  { id: "tubes", cost: 3 },
  { id: "abilities", cost: 3 },
  { id: "triple", cost: 4 },
] as const;
export type VtPerk = (typeof VT_PERKS)[number]["id"];
/** Goldene Schlüssel je geleertem Tresor */
export const VT_KEYS = 5;

/** Fundstücke im Album; jeder Tresor versteckt 15, abwechselnd die erste und die zweite Hälfte */
export const VT_RELICS = 30;
const PER_LEVEL = 3;

export type VtGoalKind = "pieces" | "melted" | "shredded" | "worth" | "levels" | "relics" | "golden" | "drones" | "tool" | "vaults" | "perks" | "haul" | "fast" | "moves";
/** Erfolge: Art und Schwelle, jeder bringt 1 % mehr. Nur hinten anfügen */
export const VT_GOALS: [VtGoalKind, number][] = [
  ["pieces", 100], ["pieces", 10_000], ["pieces", 100_000], ["pieces", VT_PIECES], ["pieces", 5 * VT_PIECES],
  ["melted", 5_000], ["melted", 250_000], ["shredded", 5_000], ["shredded", 500_000],
  ["worth", 1e6], ["worth", VT_WORTH], ["levels", 1], ["levels", 3], ["levels", 5],
  ["relics", 1], ["relics", 15], ["relics", VT_RELICS], ["golden", 1], ["golden", 25], ["golden", 100],
  ["drones", 4], ["drones", 16], ["tool", 3], ["tool", VT_TOOLS.length - 1],
  ["haul", 1_000], ["haul", 25_000], ["moves", 10], ["moves", 100],
  ["vaults", 1], ["vaults", 5], ["fast", 60], ["perks", VT_PERKS.length],
];

/** Eine Person im Tresor */
export interface VtPerson {
  /** Schritte bisher */
  n: number;
  /** Ort in Zentimetern und wann zuletzt dort */
  x: number;
  z: number;
  at: number;
  /** letzter Griff */
  hit: number;
  /** im Beutel, je Art: Stück und Taler */
  bag: [number, number];
  val: [number, number];
  /** Wirbel wieder bereit ab */
  vortex: number;
}
export interface VtRun {
  /** Nummer des Tresors und Startzahl */
  no: number;
  seed: number;
  /** Beginn, Stand der Uhr in ms; 0 = noch nicht angefangen. since = Beginn dieses Tresors */
  start: number;
  t: number;
  since: number;
  /** Stück auf jedem Feld */
  heap: number[];
  left: number;
  people: VtPerson[];
  /** warten in Schmelze und Konfettimühle: Stück und Taler */
  hop: [number, number];
  hopVal: [number, number];
  /** erledigt in diesem Tresor: Stück je Art und Taler */
  done: [number, number];
  worth: number;
  /** angefangenes Stück der Drohnen */
  part: number;
  money: number;
  /** offene Ebenen 0..open, Lieferschacht je Ebene, Einsatzort der Drohnen */
  open: number;
  tubes: number[];
  site: number;
  tool: number;
  up: number[];
  /** Überlast und Ansporn: läuft bis, wieder bereit ab */
  over: number;
  overAt: number;
  rally: number;
  rallyAt: number;
  /** versteckte Fundstücke: Nummer, Feld, sichtbar ab höchstens so vielen Stück */
  hidden: [number, number, number][];
  relics: number[];
  keys: number;
  spent: number;
  perks: number[];
  goals: number[];
  /** über alle Tresore: Stück je Art, Taler, goldene Griffe, volle Ladung, Sonderfähigkeiten, geleerte Tresore, Bestzeit in ms */
  all: { done: [number, number]; worth: number; golden: number; haul: number; moves: number; vaults: number; best: number };
}
/**
 * Schritt: Art, Uhrzeit, Werte.
 * s = Griff in Feld a, w = Wirbel um Feld a, d = an Annahme der Ebene a abladen, f = Fundstück Nummer a aufheben, m = gegangen nach a/b (cm),
 * t = Werkzeug, u = Ausbau a, g = nächste Ebene öffnen, r = Lieferschacht in Ebene a bauen, o = Drohnen in Ebene a schicken, b = Überlast, y = Ansporn,
 * x = Prämie a, n = nächster Tresor, h = nur weiterrechnen
 */
export type VtStep = [kind: "s" | "w" | "d" | "f" | "m" | "t" | "u" | "g" | "r" | "o" | "b" | "y" | "x" | "n" | "h", at: number, a?: number, b?: number];

// ----------------------------------------------------------------------- Karte

export const vtLevelOf = (cell: number) => Math.floor(cell / AREA);
export const vtPartOf = (cell: number): VtPart => {
  const { parts } = VT_LEVELS[vtLevelOf(cell)];
  return parts[parts.length > 1 && cell % VT_SIDE >= VT_SIDE / 2 ? 1 : 0];
};
/** Mitte eines Feldes in Metern; x läuft von -9 bis 9, z in den Tresor hinein */
export const vtCellPos = (cell: number): [number, number] => [(cell % VT_SIDE) - VT_SIDE / 2 + 0.5, vtLevelOf(cell) * VT_STEP + Math.floor((cell % AREA) / VT_SIDE) + 0.5];
/** Feld unter einem Punkt oder -1 */
export function vtCellAt(x: number, z: number): number {
  const level = Math.floor(z / VT_STEP);
  const [cx, cz] = [Math.floor(x + VT_SIDE / 2), Math.floor(z - level * VT_STEP)];
  return level < 0 || level >= VT_LEVELS.length || cx < 0 || cx >= VT_SIDE || cz < 0 || cz >= VT_SIDE ? -1 : level * AREA + cz * VT_SIDE + cx;
}
/** Annahme einer Ebene: vorn in Ebene 1 der Trichter zu Schmelze und Konfettimühle, sonst der Lieferschacht links am Tor */
export const vtIntake = (level: number): [number, number] => (level ? [-5, level * VT_STEP + 1.4] : [0, 1]);

/** Startwerte aus Zahlen mischen; nur ganze Zahlen, damit jeder Browser dasselbe bekommt */
function dice(...parts: number[]) {
  let h = 2166136261;
  for (const p of parts) for (let i = 0; i < 32; i += 8) h = Math.imul(h ^ ((p >>> i) & 255), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let x = Math.imul(h ^ (h >>> 15), 1 | h);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Füllt den Tresor: Haufen aus mehreren Kegeln, vorn bleibt der Eingang frei. Die Summen stimmen genau. */
export function vtFill(seed: number, no: number): { heap: number[]; hidden: VtRun["hidden"] } {
  const heap = new Array<number>(VT_CELLS).fill(0);
  const hidden: VtRun["hidden"] = [];
  VT_LEVELS.forEach(({ parts }, level) => {
    const rnd = dice(seed, no, level);
    const cones = Array.from({ length: 6 }, () => ({ x: 2 + rnd() * 14, z: 5.5 + rnd() * 11, r: 4 + rnd() * 5, h: 0.5 + rnd() }));
    const weight = Array.from({ length: AREA }, (_, c) => {
      const [x, z] = [(c % VT_SIDE) + 0.5, Math.floor(c / VT_SIDE) + 0.5];
      if (z < 4) return 0;
      let w = 0.12 + rnd() * 0.05;
      for (const k of cones) {
        const d = Math.sqrt((x - k.x) * (x - k.x) + (z - k.z) * (z - k.z));
        w += k.h * Math.max(0, 1 - d / k.r);
      }
      return w * Math.min(1, (z - 3.5) / 3);
    });
    for (const part of parts) {
      const cells = weight.flatMap((w, c) => (w > 0 && vtPartOf(level * AREA + c) === part ? [c] : []));
      const sum = cells.reduce((a, c) => a + weight[c], 0);
      let rest = part.n;
      for (const c of cells) rest -= heap[level * AREA + c] = Math.floor((part.n * weight[c]) / sum);
      for (let i = 0; rest > 0; i = (i + 1) % cells.length, rest--) heap[level * AREA + cells[i]]++;
    }
    const used = new Set<number>();
    for (let k = 0; k < PER_LEVEL; k++) {
      let c = 0;
      // Nicht direkt am Rand und nicht nebeneinander
      do c = (5 + Math.floor(rnd() * 12)) * VT_SIDE + 1 + Math.floor(rnd() * 16);
      while ([...used].some((u) => Math.abs((u % VT_SIDE) - (c % VT_SIDE)) < 3 && Math.abs(Math.floor(u / VT_SIDE) - Math.floor(c / VT_SIDE)) < 3));
      used.add(c);
      const cell = level * AREA + c;
      hidden.push([(no % 2) * (VT_RELICS / 2) + level * PER_LEVEL + k, cell, Math.floor(heap[cell] * 0.3)]);
    }
  });
  return { heap, hidden };
}

const newPerson = (i: number, n = 0): VtPerson => ({ n, x: ((i % 4) - 1.5) * 80, z: 260, at: 0, hit: 0, bag: [0, 0], val: [0, 0], vortex: 0 });
export function newVtRun(seed: number, people = 1): VtRun {
  return {
    no: 0, seed, start: 0, t: 0, since: 0, ...vtFill(seed, 0), left: VT_PIECES, people: Array.from({ length: people }, (_, i) => newPerson(i)),
    hop: [0, 0], hopVal: [0, 0], done: [0, 0], worth: 0, part: 0, money: 0, open: 0, tubes: [], site: 0, tool: 0, up: VT_TRACKS.map(() => 0),
    over: 0, overAt: 0, rally: 0, rallyAt: 0, relics: [], keys: 0, spent: 0, perks: [], goals: [],
    all: { done: [0, 0], worth: 0, golden: 0, haul: 0, moves: 0, vaults: 0, best: 0 },
  };
}

// ----------------------------------------------------------------------- Werte

/** Potenz durch Malnehmen: anders als ** in jedem Browser bis zur letzten Stelle gleich */
function pow(base: number, n: number) {
  let x = 1;
  for (let i = 0; i < n; i++) x *= base;
  return x;
}
export const vtHas = (r: VtRun, id: VtPerk) => r.perks.includes(VT_PERKS.findIndex((p) => p.id === id));
export const vtUp = (r: VtRun, id: VtTrack) => r.up[TRACK[id]];
/** Was alle Einnahmen vervielfacht */
export const vtFactor = (r: VtRun) =>
  pow(1.07, vtUp(r, "pay")) * (1 + 0.03 * r.relics.length) * (1 + 0.01 * r.goals.length) * (vtHas(r, "pay") ? 2 : 1) * (vtHas(r, "triple") ? 3 : 1);
export const vtPower = (r: VtRun) => Math.floor(VT_TOOLS[r.tool].power * pow(1.05, vtUp(r, "grip")) * (vtHas(r, "grip") ? 2 : 1));
export const vtSwing = (r: VtRun) => Math.round(850 * pow(0.96, vtUp(r, "swing")));
export const vtBag = (r: VtRun) => Math.floor(30 * pow(1.23, vtUp(r, "bag")) * (vtHas(r, "bag") ? 2 : 1));
/** Meter pro Sekunde */
export const vtSpeed = (r: VtRun) => 3.6 + 0.35 * vtUp(r, "boots") + (vtHas(r, "boots") ? 1.5 : 0);
/** Greifweite in Metern; so weit fliegt auch die Ladung in die Annahme */
export const vtReach = (r: VtRun) => 2.8 + 0.25 * vtUp(r, "reach");
/** Stück pro Sekunde je Maschine und je Drohne */
export const vtMachine = (r: VtRun) => 8 * pow(1.23, vtUp(r, "machine")) * (vtHas(r, "machine") ? 4 : 1);
export const vtDrones = (r: VtRun) => vtUp(r, "drones") + (vtHas(r, "drones") ? 4 : 0);
export const vtDrone = (r: VtRun) => 0.4 * pow(1.16, vtUp(r, "rotor"));
/** Goldener Griff: Chance und wie viele Griffe er wert ist */
export const vtLuck = (r: VtRun) => 0.01 + 0.004 * vtUp(r, "luck");
export const vtGolden = (r: VtRun) => (vtHas(r, "gold") ? 16 : 8);
const cool = (r: VtRun) => (vtHas(r, "abilities") ? 0.5 : 1);
export const vtVortex = (r: VtRun) => ({ n: vtPower(r) * (4 + 2 * vtUp(r, "vortex")), r: 3 + Math.floor(vtUp(r, "vortex") / 3), ms: Math.round((32_000 - 2_000 * vtUp(r, "vortex")) * cool(r)) });
export const vtOverload = (r: VtRun) => ({ x: 2 + 0.5 * Math.max(0, vtUp(r, "overload") - 1), last: 15_000, ms: Math.round(90_000 * cool(r)) });
export const vtRally = (r: VtRun) => ({ x: 3 + Math.max(0, vtUp(r, "rally") - 1), last: 20_000, ms: Math.round(90_000 * cool(r)) });
/** Ebene, in der die Drohnen gerade arbeiten: die gewünschte, sonst die hinterste offene mit Geld; -1 = nichts zu tun */
export function vtSite(r: VtRun, sums = vtSums(r)): number {
  if (sums[r.site] && r.site <= r.open) return r.site;
  for (let i = r.open; i >= 0; i--) if (sums[i]) return i;
  return -1;
}
/** Stück je Ebene */
export function vtSums(r: VtRun): number[] {
  return VT_LEVELS.map((_, l) => {
    let n = 0;
    for (let c = l * AREA; c < (l + 1) * AREA; c++) n += r.heap[c];
    return n;
  });
}

const HOUR = 3_600_000;
const AWAY_AFTER = 5 * 60_000;
/** Arbeitszeit in ms; nach fünf Minuten ohne Lebenszeichen nur halbe Kraft für acht Stunden oder die Nachtschicht */
export function vtAway(r: VtRun, ms: number): number {
  const night = vtHas(r, "night");
  return Math.min(ms, AWAY_AFTER) + Math.min(Math.max(0, ms - AWAY_AFTER), (night ? 24 : 8) * HOUR) * (night ? 1 : 0.5);
}

/** Nimmt n Stück von oben weg: Die höchsten Felder der Ebene werden zuerst abgetragen */
function skim(r: VtRun, level: number, n: number): [number, number, number, number] {
  const got: [number, number, number, number] = [0, 0, 0, 0];
  const [from, to] = [level * AREA, (level + 1) * AREA];
  const above = (h: number) => {
    let sum = 0;
    for (let c = from; c < to; c++) if (r.heap[c] > h) sum += r.heap[c] - h;
    return sum;
  };
  let [low, high] = [0, 0];
  for (let c = from; c < to; c++) high = Math.max(high, r.heap[c]);
  // Kleinste Höhe, über der höchstens n Stück liegen
  while (low < high) {
    const mid = (low + high) >> 1;
    if (above(mid) <= n) high = mid;
    else low = mid + 1;
  }
  let rest = n;
  const take = (c: number, k: number) => {
    const { kind, value } = vtPartOf(c);
    r.heap[c] -= k;
    rest -= k;
    got[kind] += k;
    got[2 + kind] += k * value;
  };
  for (let c = from; c < to; c++) if (r.heap[c] > low) take(c, r.heap[c] - low);
  if (low) for (let c = from; c < to && rest > 0; c++) if (r.heap[c] === low) take(c, 1);
  r.left -= n - rest;
  return got;
}

/** Rechnet Drohnen und Maschinen bis zur Zeit at aus */
export function vtTo(r: VtRun, at: number) {
  if (!r.start || at <= r.t) return;
  const from = r.t;
  const ms = at - from;
  r.t = at;
  const work = vtAway(r, ms);
  const drones = vtDrones(r);
  if (drones && r.left) {
    r.part += (drones * vtDrone(r) * (work + (vtRally(r).x - 1) * Math.max(0, Math.min(at, r.rally) - from))) / 1000;
    let n = Math.floor(r.part);
    r.part -= n;
    // Ist eine Ebene leer, geht es in der nächsten weiter
    while (n > 0 && r.left) {
      const sums = vtSums(r);
      const site = vtSite(r, sums);
      if (site < 0) break;
      const k = Math.min(n, sums[site]);
      const got = skim(r, site, k);
      for (const i of [0, 1] as const) {
        r.hop[i] += got[i];
        r.hopVal[i] += got[2 + i];
      }
      n -= k;
    }
  }
  const over = vtOverload(r);
  const boost = 1 + ((over.x - 1) * Math.max(0, Math.min(at, r.over) - from)) / ms;
  const pay = vtFactor(r) * boost;
  const speed = (vtMachine(r) * work) / 1000;
  for (const i of [0, 1] as const) {
    if (!r.hop[i]) continue;
    const n = Math.min(r.hop[i], speed);
    // Der letzte Rest geht glatt auf
    const v = n >= r.hop[i] - 1e-6 ? r.hopVal[i] : (r.hopVal[i] * n) / r.hop[i];
    const all = v === r.hopVal[i];
    r.hop[i] = all ? 0 : r.hop[i] - n;
    r.hopVal[i] = all ? 0 : r.hopVal[i] - v;
    r.done[i] += n;
    r.all.done[i] += n;
    r.worth += v;
    r.all.worth += v;
    r.money += v * pay;
  }
  // Ist alles erledigt, stehen wieder ganze Zahlen da
  if (!r.left && !r.hop[0] && !r.hop[1]) {
    r.done = [Math.round(r.done[0]), Math.round(r.done[1])];
    r.worth = Math.round(r.worth);
  }
}

/** Erledigte Stück in diesem Tresor */
export const vtGone = (r: VtRun) => Math.min(VT_PIECES, Math.floor(r.done[0] + r.done[1] + 1e-6));
/** Alles weg: weder im Tresor noch in Beuteln oder Maschinen */
export const vtEmpty = (r: VtRun) => !r.left && r.hop[0] + r.hop[1] === 0 && r.people.every((p) => !p.bag[0] && !p.bag[1]);

// ---------------------------------------------------------------------- Preise

export const vtToolCost = (r: VtRun): number | null => VT_TOOLS[r.tool + 1]?.cost ?? null;
export const vtUpCost = (r: VtRun, i: number): number | null => (r.up[i] < VT_TRACKS[i].max ? Math.ceil(VT_TRACKS[i].cost * pow(VT_TRACKS[i].grow, r.up[i])) : null);
/** Nächste Ebene. Ist in den offenen nichts mehr zu holen, geht sie umsonst auf: So bleibt niemand stecken. */
export function vtGateCost(r: VtRun): number | null {
  const gate = VT_LEVELS[r.open + 1]?.gate ?? null;
  if (gate === null || r.money >= gate || r.hop[0] + r.hop[1] || r.people.some((p) => p.bag[0] + p.bag[1])) return gate;
  return vtSums(r).some((n, l) => n && l <= r.open) ? gate : 0;
}
export const vtTube = (r: VtRun, level: number) => level === 0 || r.tubes.includes(level) || (level <= r.open && vtHas(r, "tubes"));

function pay(r: VtRun, cost: number | null): boolean {
  if (cost === null || r.money < cost * (1 - 1e-9)) return false;
  r.money = Math.max(0, r.money - cost);
  return true;
}

// --------------------------------------------------------------------- Schritte

const RINGS = [0, 1, 2, 3, 4, 5].map((r) => {
  const list: [number, number, number][] = [];
  for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) if (x * x + z * z <= r * r + r * 0.5) list.push([x, z, x * x + z * z]);
  return list.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
});
function around(cell: number, radius: number): number[] {
  const level = vtLevelOf(cell);
  const [x, z] = [cell % VT_SIDE, Math.floor((cell % AREA) / VT_SIDE)];
  return RINGS[Math.min(radius, RINGS.length - 1)].flatMap(([dx, dz]) =>
    x + dx < 0 || x + dx >= VT_SIDE || z + dz < 0 || z + dz >= VT_SIDE ? [] : [level * AREA + (z + dz) * VT_SIDE + x + dx]);
}
/** Haufen rutschen nach, wenn es zu steil wird */
function slide(r: VtRun, cells: number[]) {
  const todo = [...cells];
  for (let i = 0; i < todo.length && i < 160; i++) {
    const c = todo[i];
    const part = vtPartOf(c);
    for (const near of around(c, 1)) {
      if (near === c || vtPartOf(near) !== part) continue;
      const more = r.heap[near] - 2 * r.heap[c] - 60;
      if (more <= 0) continue;
      const k = Math.floor(more / 3);
      if (!k) continue;
      r.heap[near] -= k;
      r.heap[c] += k;
      todo.push(near);
    }
  }
}
/** Holt bis zu n Stück rund um ein Feld in den Beutel */
function grab(r: VtRun, p: VtPerson, cell: number, n: number, radius: number): [number, number] {
  const cells = around(cell, radius).filter((c) => r.heap[c] > 0);
  let rest = Math.min(n, vtBag(r) - p.bag[0] - p.bag[1]);
  const want = rest;
  let worth = 0;
  const take = (c: number, k: number) => {
    const { kind, value } = vtPartOf(c);
    r.heap[c] -= k;
    p.bag[kind] += k;
    p.val[kind] += k * value;
    worth += k * value;
    rest -= k;
  };
  // In der Mitte am tiefsten, was fehlt, kommt noch einmal reihum dazu
  cells.forEach((c, i) => take(c, Math.min(r.heap[c], Math.ceil((rest * 2) / (cells.length - i + 1)), rest)));
  for (const c of cells) take(c, Math.min(r.heap[c], rest));
  r.left -= want - rest;
  slide(r, cells);
  return [want - rest, worth];
}

export function vtGoalValue(r: VtRun, kind: VtGoalKind): number {
  switch (kind) {
    case "pieces": return Math.floor(r.all.done[0] + r.all.done[1] + 1e-6);
    case "melted": return Math.floor(r.all.done[0] + 1e-6);
    case "shredded": return Math.floor(r.all.done[1] + 1e-6);
    case "worth": return r.all.worth;
    case "levels": return r.all.vaults ? VT_LEVELS.length : vtSums(r).filter((n) => !n).length;
    case "relics": return r.relics.length;
    case "golden": return r.all.golden;
    case "drones": return vtDrones(r);
    case "tool": return r.tool;
    case "haul": return r.all.haul;
    case "moves": return r.all.moves;
    case "vaults": return r.all.vaults;
    case "perks": return r.perks.length;
    // Erreicht, wenn die Bestzeit in Minuten darunter liegt
    case "fast": return r.all.best ? Math.floor((60 * 60 * 60_000) / r.all.best) : 0;
  }
}

const int = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
/** Grundform eines Schrittes; alles andere prüft vtStep */
export const vtValid = (s: unknown): s is VtStep =>
  Array.isArray(s) && s.length >= 2 && s.length <= 4 && typeof s[0] === "string" && "swdfmturgobyxnh".includes(s[0]) && s[0].length === 1 && Number.isSafeInteger(s[1]) && s.slice(2).every((v) => Number.isSafeInteger(v));

/** Spielraum für Wege: Bilder pro Sekunde, Rundung, Greifen im Laufen */
const SLACK = 1.5;
/** Kommt die Person seit ihrem letzten Ort rechtzeitig dorthin? free = so nah genügt */
function walk(r: VtRun, p: VtPerson, x: number, z: number, at: number, free: number): boolean {
  const [dx, dz] = [x - p.x / 100, z - p.z / 100];
  const d = Math.sqrt(dx * dx + dz * dz);
  const can = (vtSpeed(r) * 1.15 * Math.max(0, at - p.at)) / 1000 + SLACK;
  if (d - free > can && p.at) return false;
  // Nur so weit gehen wie nötig
  const go = d > 0 ? Math.max(0, d - free) / d : 0;
  p.x = Math.round(p.x + dx * go * 100);
  p.z = Math.round(p.z + dz * go * 100);
  p.at = at;
  return true;
}

export interface VtResult {
  /** gegriffene Stück und ihr Wert in Talern */
  got: number;
  worth: number;
  /** goldener Griff: Marken */
  gold: number;
  /** abgeladen, je Art */
  drop: [number, number] | null;
  /** neues Fundstück fürs Album oder -1, prize = Marken dafür */
  relic: number;
  prize: number;
  goals: number[];
}
/** Führt einen Schritt der Person i aus; null = geht nicht. Danach kann nur die Uhr weitergelaufen sein. */
export function vtStep(r: VtRun, i: number, step: VtStep): VtResult | null {
  const [kind, when, a] = step;
  const p = r.people[i];
  if (!p || when < p.at) return null;
  if (!r.start) r.start = r.since = r.t = when;
  // Im gemeinsamen Tresor kann die Uhr schon weiter sein
  vtTo(r, when);
  const out: VtResult = { got: 0, worth: 0, gold: 0, drop: null, relic: -1, prize: 0, goals: [] };
  const open = (cell: unknown): cell is number => int(cell, 0, (r.open + 1) * AREA - 1);
  switch (kind) {
    case "h":
      break;
    case "m": {
      const b = step[3];
      if (!int(a, -VT_SIDE * 50, VT_SIDE * 50) || !int(b, 0, (r.open * VT_STEP + VT_SIDE) * 100) || !walk(r, p, a / 100, b / 100, when, 0)) return null;
      break;
    }
    case "s": {
      if (!open(a) || when < p.hit + vtSwing(r) || !r.heap[a] || p.bag[0] + p.bag[1] >= vtBag(r)) return null;
      const [x, z] = vtCellPos(a);
      if (!walk(r, p, x, z, when, vtReach(r) + 1)) return null;
      p.hit = when;
      [out.got, out.worth] = grab(r, p, a, vtPower(r), VT_TOOLS[r.tool].r);
      if (dice(r.seed, r.no, i, p.n)() < vtLuck(r)) {
        out.gold = Math.ceil(vtPower(r) * vtPartOf(a).value * vtFactor(r) * vtGolden(r));
        r.money += out.gold;
        r.all.golden++;
      }
      break;
    }
    case "w": {
      if (!open(a) || !vtUp(r, "vortex") || when < p.vortex) return null;
      const [x, z] = vtCellPos(a);
      if (p.bag[0] + p.bag[1] >= vtBag(r) || !walk(r, p, x, z, when, vtReach(r) + 1)) return null;
      const v = vtVortex(r);
      const got = grab(r, p, a, v.n, v.r);
      if (!got[0]) return null;
      [out.got, out.worth] = got;
      p.vortex = when + v.ms;
      r.all.moves++;
      break;
    }
    case "d": {
      if (!int(a, 0, r.open) || !vtTube(r, a) || p.bag[0] + p.bag[1] === 0) return null;
      const [x, z] = vtIntake(a);
      if (!walk(r, p, x, z, when, vtReach(r) + 1)) return null;
      out.drop = [...p.bag];
      r.all.haul = Math.max(r.all.haul, p.bag[0] + p.bag[1]);
      for (const k of [0, 1] as const) {
        r.hop[k] += p.bag[k];
        r.hopVal[k] += p.val[k];
      }
      p.bag = [0, 0];
      p.val = [0, 0];
      break;
    }
    case "f": {
      const at = r.hidden.findIndex(([id, cell, max]) => id === a && r.heap[cell] <= max && vtLevelOf(cell) <= r.open);
      if (at < 0) return null;
      const [id, cell] = r.hidden[at];
      const [x, z] = vtCellPos(cell);
      if (!walk(r, p, x, z, when, vtReach(r) + 1)) return null;
      r.hidden.splice(at, 1);
      out.prize = Math.ceil(vtPartOf(cell).value * 1_500 * vtFactor(r));
      r.money += out.prize;
      if (!r.relics.includes(id)) r.relics.push((out.relic = id));
      break;
    }
    case "t":
      if (!pay(r, vtToolCost(r))) return null;
      r.tool++;
      break;
    case "u":
      if (!int(a, 0, VT_TRACKS.length - 1) || !pay(r, vtUpCost(r, a))) return null;
      r.up[a]++;
      break;
    case "g":
      if (!pay(r, vtGateCost(r))) return null;
      r.open++;
      r.site = r.open;
      break;
    case "r":
      if (!int(a, 1, r.open) || vtTube(r, a) || !pay(r, VT_LEVELS[a].tube)) return null;
      r.tubes.push(a);
      break;
    case "o":
      if (!int(a, 0, r.open)) return null;
      r.site = a;
      break;
    case "b": {
      const v = vtOverload(r);
      if (!vtUp(r, "overload") || r.t < r.overAt) return null;
      Object.assign(r, { over: r.t + v.last, overAt: r.t + v.ms });
      r.all.moves++;
      break;
    }
    case "y": {
      const v = vtRally(r);
      if (!vtUp(r, "rally") || !vtDrones(r) || r.t < r.rallyAt) return null;
      Object.assign(r, { rally: r.t + v.last, rallyAt: r.t + v.ms });
      r.all.moves++;
      break;
    }
    case "x":
      if (!int(a, 0, VT_PERKS.length - 1) || r.perks.includes(a) || r.keys - r.spent < VT_PERKS[a].cost) return null;
      r.spent += VT_PERKS[a].cost;
      r.perks.push(a);
      break;
    case "n": {
      if (!vtEmpty(r)) return null;
      const time = r.t - r.since;
      const no = r.no + 1;
      const early = vtHas(r, "start");
      Object.assign(r, vtFill(r.seed, no), {
        no, since: r.t, left: VT_PIECES, hop: [0, 0], hopVal: [0, 0], done: [0, 0], worth: 0, part: 0, money: early ? 2_000 : 0, open: 0, tubes: [], site: 0, tool: early ? 2 : 0, up: r.up.map(() => 0),
        over: 0, overAt: 0, rally: 0, rallyAt: 0, keys: r.keys + VT_KEYS, people: r.people.map((q, k) => newPerson(k, q.n)),
      });
      r.all.vaults++;
      r.all.best = Math.min(r.all.best || Infinity, Math.max(1, time));
      break;
    }
    default:
      return null;
  }
  VT_GOALS.forEach(([k, n], g) => {
    if (!r.goals.includes(g) && vtGoalValue(r, k) >= n) out.goals.push(g);
  });
  r.goals.push(...out.goals);
  return out;
}
/** Wie vtStep, zählt den Schritt aber immer mit: So wissen Browser und Server, was schon angekommen ist */
export function vtPlay(r: VtRun, i: number, step: VtStep): VtResult | null {
  const out = vtStep(r, i, step);
  r.people[i].n++;
  return out;
}
/** Uhrzeiten verschieben, z. B. nach dem Laden */
export function vtShift(r: VtRun, ms: number) {
  if (!r.start) return;
  for (const k of ["start", "t", "since", "over", "overAt", "rally", "rallyAt"] as const) if (r[k]) r[k] += ms;
  for (const p of r.people) for (const k of ["at", "hit", "vortex"] as const) if (p[k]) p[k] += ms;
}
