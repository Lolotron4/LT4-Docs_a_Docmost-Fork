// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Kaltgang": Simulation eines begehbaren Rechenzentrums (Strom, Netzwerk, Luft, Aufträge, Störungen).
//
// Fünf Schritte pro Sekunde. Browser und Server rechnen mit demselben Code und denselben Befehlen und kommen zum
// selben Stand; darum nur + - * / und Math.round/floor/min/max, kein Math.random, Math.pow oder Math.sin.
// Der Spielstand (CaSave) ist reines JSON, alles Abgeleitete steht in CaWorld daneben. Geld in Cent.
import {
  CA_AI_GEN_MAX, CA_AI_MODEL, CA_AI_SIZES, CA_AI_TYPES, CA_BOXED, CA_CABLES, CA_CLIENTS, CA_CREW, CA_DAY, CA_DEMAND, CA_DEPOTS, CA_FEED, CA_FEED_PORTS, CA_FEEDS, CA_HZ, CA_KINDS, CA_LEVELS, CA_LINES, CA_LOANS, CA_PLACES,
  CA_REACH, CA_ROUTER, CA_ROUTER_PORTS, CA_STAFF, CA_USES, CA_WAGE_PLACE, CaKind, caKindIndex, caModule, caModuleOk, caRoom, caStockOk,
} from "./coldaisle-data";

/** Richtungen 0 rechts, 1 vorn, 2 links, 3 hinten */
export const CA_DX = [1, 0, -1, 0];
export const CA_DY = [0, 1, 0, -1];

export interface CaDev {
  /** Nummer, Gerät, Feld, Blickrichtung */
  i: number;
  k: number;
  x: number;
  y: number;
  d: number;
  /** defekt / Sicherung herausgesprungen bzw. Notabschaltung; Generator: 1 = läuft */
  f: number;
  o: number;
  /** Schritte mit Überlast; Akku in Watt-Schritten */
  h?: number;
  b?: number;
  /** Rack: Temperatur in 1/100 °C, Staub 0–1000, Module (negativ = defekt), Aufgabe */
  T?: number;
  u?: number;
  m?: number[];
  s?: number;
  /** Rack aus der Zeit vor den Netzanschlüssen je Modul: ein Kabel versorgt alle */
  g?: 1;
  /** Von Hand ausgeschaltet: ganzes Rack oder Klimagerät; einzelne Plätze als Bits (Platz 0 = 1, Platz 1 = 2, …) */
  p?: 1;
  z?: number;
}
/** [Kabelart, von (Ausgang), nach (Eingang)] */
export type CaCable = [number, number, number];
export interface CaOffer {
  i: number;
  /** Art und Name der Kundschaft */
  c: number;
  n: number;
  cpu: number;
  gpu: number;
  /** Laufzeit in Schritten, Cent pro Tag, erlaubter Ausfall in Promille */
  time: number;
  pay: number;
  sla: number;
  rep: number;
  /** Angebot: gültig bis Schritt; Auftrag: verbleibende Schritte */
  left: number;
}
export interface CaJob extends CaOffer {
  /** Schritte Ausfall; Zeit zum Einrichten, bevor der Vertrag beginnt */
  down: number;
  grace: number;
  ok: boolean;
}
export interface CaProduct {
  i: number;
  type: number;
  size: number;
  gen: number;
  units: number;
  q: number;
  age: number;
  /** Andrang in Promille */
  users: number;
}
export interface CaSave {
  /** 1 = jedes Modul braucht einen Netzanschluss */
  v?: number;
  seed: number;
  t: number;
  /** Ende bei so vielen verdienten Cent bzw. Schritten, 0 = ohne */
  goal: number;
  limit: number;
  /** 0 leicht, 1 mittel, 2 schwer */
  hard: number;
  cash: number;
  earned: number;
  loan: number;
  rep: number;
  lvl: number;
  place: number;
  feed: number;
  line: number;
  crew: number;
  /** Lager: Ausbaustufe und Module als [Kennung, Anzahl]; fehlt in älteren Ständen */
  depot?: number;
  stock?: [number, number][];
  next: number;
  dev: CaDev[];
  cab: CaCable[];
  offers: CaOffer[];
  jobs: CaJob[];
  /** Verträge: erfüllt, geplatzt */
  won: number;
  lost: number;
  /** Frostcoin: Kurs in Prozent, Guthaben in 1/100 Cent zum Grundkurs, Verlauf */
  coin: { price: number; mid: number; held: number; auto: boolean; past: number[] };
  ai: { gen: number; project: { type: number; size: number; need: number; done: number } | null; products: CaProduct[]; trend: number[] };
  /** Personal: Rolle, Ziel (Gerät), verbleibende und ganze Dauer, Standort */
  staff: { r: number; to: number; n: number; of: number; x: number; y: number }[];
  /** Stromausfall bis Schritt; nächster Ausfall */
  dark: number;
  nextDark: number;
  /** Heute: Hosting, Coin, KI, Strom, Löhne und Zinsen, Reparaturen; dazu die letzten Tage */
  today: number[];
  days: number[][];
  /** Meldungen [Nummer, Text, Wert] */
  news: [number, string, string | number][];
  nid: number;
}
export type CaCommand = [string, number, ...number[]];

export interface CaInfo {
  /** hat Strom / hat Netz */
  on: boolean;
  net: boolean;
  /** Watt, die durchs Gerät gehen */
  load: number;
  /** Rack: läuft, Recheneinheiten, Wärme und Kühlung in Watt, Anteile */
  run: boolean;
  cpu: number;
  gpu: number;
  /** Module am Netz von allen, die eins brauchen */
  lan: number;
  mods: number;
  watt: number;
  heat: number;
  cool: number;
  /** Was gerade nicht stimmt */
  why: string[];
}
interface Plan {
  /** Stromweg von der Quelle nach außen, je Gerät die Eingänge */
  order: CaDev[];
  feeds: Map<number, number[]>;
  netFrom: Map<number, number>;
  /** Rack -> Gegenstellen seiner Netzkabel, in der Reihenfolge der Kabel */
  lan: Map<number, number[]>;
  netOrder: CaDev[];
  /** Kühlgerät -> [Rack, Anteil in %] */
  air: [CaDev, [CaDev, number][]][];
  hoses: [CaDev, CaDev[]][];
  /** Rack -> Racks, deren Abluft es ansaugt */
  breath: Map<number, CaDev[]>;
}
export interface CaWorld {
  s: CaSave;
  byId: Map<number, CaDev>;
  cell: Map<number, CaDev>;
  plan: Plan | null;
  info: Map<number, CaInfo>;
  /** Summen: Hosting (Prozessor, Grafik), Mining, KI, Last am Hausanschluss, Bandbreite */
  sum: { cpu: number; gpu: number; mine: number; ai: number; load: number; band: number; served: number; usedCpu: number; usedGpu: number; aiServe: number; mains: boolean };
}

export const caKind = (d: Pick<CaDev, "k">): CaKind => CA_KINDS[d.k];
export const caIsRack = (d: Pick<CaDev, "k">) => !!CA_KINDS[d.k].slots;
const key = (x: number, y: number) => y * 100 + x;
export const caAt = (w: CaWorld, x: number, y: number) => w.cell.get(key(x, y));
export const caPlace = (s: Pick<CaSave, "place">) => CA_PLACES[s.place];
export const caInside = (s: Pick<CaSave, "place">, x: number, y: number) => x >= 0 && y >= 0 && x < caPlace(s).w && y < caPlace(s).h;
export const caOver = (s: Pick<CaSave, "goal" | "earned" | "limit" | "t">) => (s.goal > 0 && s.earned >= s.goal) || (s.limit > 0 && s.t >= s.limit);
export const caDay = (s: Pick<CaSave, "t">) => Math.floor(s.t / CA_DAY) + 1;

/** Zufall aus dem Schritt: gleiche Zahl bei gleichem Stand, ohne gespeicherten Zustand */
function rnd(seed: number, t: number, salt: number, n: number) {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(t + 1, 0xc2b2ae35) ^ Math.imul(salt + 1, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) % n;
}

// ------------------------------------------------------------ Laden, Speichern
export function newCaSave(seed: number, goal = 0, limit = 0, hard = 1): CaSave {
  const s: CaSave = {
    v: 1, seed, t: 0, goal, limit, hard, cash: [800_000, 550_000, 500_000][hard], earned: 0, loan: 0, rep: 0, lvl: 1, place: 0, feed: 0, line: 0, crew: 0, next: 3,
    dev: [{ i: 1, k: CA_FEED, x: 0, y: 0, d: 1, f: 0, o: 0 }, { i: 2, k: CA_ROUTER, x: 2, y: 0, d: 1, f: 0, o: 0 }], cab: [], offers: [], jobs: [], won: 0, lost: 0,
    coin: { price: 100, mid: 100, held: 0, auto: false, past: [100] },
    ai: { gen: 1, project: null, products: [], trend: [100, 120, 90, 110, 100, 130] },
    staff: [], dark: 0, nextDark: 6 * CA_DAY + (seed % CA_DAY), today: [0, 0, 0, 0, 0, 0], days: [], news: [], nid: 0,
  };
  for (let k = 0; k < 3; k++) offer(s, 0, k);
  return s;
}
export function caLoad(save: CaSave): CaWorld {
  const s = JSON.parse(JSON.stringify(save)) as CaSave;
  // Ältere Stände: bestückte Racks behalten ihren einen Anschluss für alles, sonst stünde das Rechenzentrum plötzlich still
  if (!s.v) {
    for (const d of s.dev) if (d.m?.some(Boolean)) d.g = 1;
    s.v = 1;
  }
  const w: CaWorld = { s, byId: new Map(), cell: new Map(), plan: null, info: new Map(), sum: { cpu: 0, gpu: 0, mine: 0, ai: 0, load: 0, band: 1, served: 0, usedCpu: 0, usedGpu: 0, aiServe: 0, mains: true } };
  for (const d of s.dev) {
    w.byId.set(d.i, d);
    w.cell.set(key(d.x, d.y), d);
  }
  flow(w);
  return w;
}
export const caSave = (w: CaWorld): CaSave => JSON.parse(JSON.stringify(w.s));

function say(s: CaSave, text: string, value: string | number = "") {
  s.news.push([++s.nid, text, value]);
  if (s.news.length > 12) s.news.shift();
}

// ------------------------------------------------------------------ Verkabelung
/** Stromanschlüsse eines Racks: je Netzteil einer, Doppelnetzteil zwei; ein defektes behält seine Buchse */
export const caPlugs = (d: Pick<CaDev, "m">) => (d.m ?? []).reduce((n, m) => n + ([0, 0, 0, 0, 1, 2][Math.floor(Math.abs(m) / 10)] ?? 0), 0);
const BIT = Array.from({ length: 10 }, (_, i) => 1 << i);
/** Schalter "n": dieser Platz steht für das ganze Rack */
export const CA_WHOLE = BIT.length;
/** Racks und Klimageräte haben einen Schalter */
export const caHasSwitch = (d: CaDev) => !!d.m || caKind(d).group === "cool";
/** Ist das Modul auf diesem Platz ausgeschaltet? */
export const caOff = (d: Pick<CaDev, "z">, slot: number) => !!((d.z ?? 0) & BIT[slot]);
function turn(d: CaDev, slot: number, on: boolean) {
  const z = on ? (d.z ?? 0) & ~BIT[slot] : (d.z ?? 0) | BIT[slot];
  if (z) d.z = z;
  else delete d.z;
}
const kindOf = (m: number) => Math.floor(Math.abs(m) / 10);
const lanUnits = (m: number) => (kindOf(m) === 6 ? caModule(Math.abs(m)).units : 0);
/** Module, die einen Netzanschluss brauchen: alle außer Netzteilen und Rack-Switches */
const caMods = (d: Pick<CaDev, "m">) => (d.m ?? []).filter((m) => m && kindOf(m) < 4).length;
/** Netzbuchsen eines Racks: eine je Rack-Switch, dazu eine je Modul, das an keinem Rack-Switch mehr Platz hat */
export const caSockets = (d: Pick<CaDev, "m" | "g">) =>
  d.g ? 1 : (d.m ?? []).filter((m) => kindOf(m) === 6).length + Math.max(0, caMods(d) - (d.m ?? []).reduce((n, m) => n + lanUnits(m), 0));
/** So viele Module sind am Netz; live = je eingestecktem Kabel, ob Netz ankommt. Die ersten Kabel gehen an die Rack-Switches */
function lanOf(d: CaDev, on: number[], live: boolean[]) {
  const all = caMods({ m: on });
  if (d.g) return live.some(Boolean) ? all : 0;
  // Ein defekter oder ausgeschalteter Rack-Switch belegt sein Kabel weiter
  const switches = d.m!.flatMap((m, i) => (kindOf(m) === 6 ? [on[i]] : []));
  return Math.min(all, live.reduce((n, on, i) => n + (!on ? 0 : i >= switches.length ? 1 : switches[i] > 0 ? lanUnits(switches[i]) : 0), 0));
}
export const caPorts = (s: Pick<CaSave, "feed" | "line">, d: CaDev, type: number, out: boolean) =>
  out && d.k === CA_FEED && type === 0 ? CA_FEED_PORTS(s.feed) : out && d.k === CA_ROUTER && type === 1 ? CA_ROUTER_PORTS(s.line) : !out && type === 0 && d.m ? caPlugs(d) : !out && type === 1 && d.m ? caSockets(d) : caKind(d)[out ? "out" : "in"][type];
export const caUsed = (s: Pick<CaSave, "cab">, id: number, type: number, out: boolean) => s.cab.reduce((n, c) => n + (c[0] === type && c[out ? 1 : 2] === id ? 1 : 0), 0);
export const caLength = (a: Pick<CaDev, "x" | "y">, b: Pick<CaDev, "x" | "y">) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + 1;
/** Hängt b (auch über Umwege) schon hinter a? */
function reaches(s: CaSave, type: number, from: number, to: number): boolean {
  const open = [from];
  const seen = new Set(open);
  while (open.length) {
    const at = open.pop()!;
    if (at === to) return true;
    for (const c of s.cab) if (c[0] === type && c[1] === at && !seen.has(c[2])) {
      seen.add(c[2]);
      open.push(c[2]);
    }
  }
  return false;
}
/** Prüft eine Verbindung; from/to in der richtigen Reihenfolge oder ein Grund, warum es nicht geht */
export function caLink(w: CaWorld, type: number, a: number, b: number, free = false): { from: CaDev; to: CaDev; price: number } | string {
  const { s } = w;
  const [x, y] = [w.byId.get(a), w.byId.get(b)];
  if (!x || !y || x === y) return "Choose two different devices.";
  if (type === 0 && [x, y].some((d) => d.m && !caPlugs(d))) return "This rack has no power supply unit yet, so there is no socket for the cable.";
  if (type === 1 && [x, y].some((d) => d.m && !caSockets(d))) return "This rack has no module with a network socket yet.";
  const fits = (p: CaDev, q: CaDev) => caPorts(s, p, type, true) > 0 && caPorts(s, q, type, false) > 0;
  const [from, to] = fits(x, y) ? [x, y] : [y, x];
  if (!fits(from, to)) return "This cable does not fit between these two devices.";
  // Der Hausanschluss nimmt nur Strom von einem Generator an
  if (to.k === CA_FEED && !caKind(from).id.endsWith("generator")) return "This cable does not fit between these two devices.";
  if (caKind(from).id.endsWith("generator") && to.k !== CA_FEED) return "Connect the generator to the mains connection.";
  // Mehrere Module eines Racks dürfen an denselben Switch
  if (!(type === 1 && to.m) && s.cab.some((c) => c[0] === type && c[1] === from.i && c[2] === to.i)) return "These two are already connected.";
  if (caUsed(s, from.i, type, true) >= caPorts(s, from, type, true)) return "No free outlet left on this device.";
  if (caUsed(s, to.i, type, false) >= caPorts(s, to, type, false)) return to.m && type === 1 ? "All network sockets of this rack are taken." : to.m && type === 0 ? "All sockets are taken. Another power supply unit or a dual one adds more." : "The input of this device is already in use.";
  if (caLength(from, to) > CA_REACH) return "This cable would be too long.";
  if (reaches(s, type, to.i, from.i)) return "That would be a loop.";
  const price = caLength(from, to) * CA_CABLES[type].price * 100;
  if (!free && s.cash < price) return "Not enough money.";
  return { from, to, price };
}

// ------------------------------------------------------------------ Bauen
export function caCanBuild(w: CaWorld, x: number, y: number, moving?: CaDev): boolean {
  const there = caAt(w, x, y);
  return caInside(w.s, x, y) && (!there || there === moving);
}
type Depot = Pick<CaSave, "depot" | "stock">;
export const caStored = (s: Depot) => (s.stock ?? []).reduce((n, x) => n + x[1] * caRoom(x[0]), 0);
export const caInStock = (s: Depot, code: number) => s.stock?.find((e) => e[0] === code)?.[1] ?? 0;
/** Erlös eines Moduls oder Geräts in Cent, defekte Module (negativ) bringen nur Schrottwert */
export const caScrap = (code: number) => (code >= CA_BOXED ? CA_KINDS[code - CA_BOXED].price * 75 : code ? caModule(Math.abs(code)).price * (code > 0 ? 60 : 20) : 0);
export interface CaTrade {
  /** zu zahlen in Cent, negativ = Geld zurück */
  price: number;
  /** ins Lager gelegte und verkaufte Module und Geräte, Erlös der verkauften */
  kept: number[];
  sold: number[];
  back: number;
}
/** Tauscht Module oder Geräte [alt, neu]: Neue kommen zuerst aus dem Lager, alte wandern hinein, solange Platz ist, sonst werden sie verkauft */
export function caTrade(s: Depot, swaps: [number, number][], real = false): CaTrade {
  const stock = new Map(s.stock ?? []);
  let free = CA_DEPOTS[s.depot ?? 0].cap - caStored(s);
  const out: CaTrade = { price: 0, kept: [], sold: [], back: 0 };
  for (const [old, code] of swaps) {
    if (old === code) continue;
    const n = stock.get(code) ?? 0;
    if (n > 0) {
      stock.set(code, n - 1);
      free += caRoom(code);
    } else if (code) out.price += (code >= CA_BOXED ? CA_KINDS[code - CA_BOXED] : caModule(code)).price * 100;
    if (old > 0 && free >= caRoom(old)) {
      stock.set(old, (stock.get(old) ?? 0) + 1);
      free -= caRoom(old);
      out.kept.push(old);
    } else if (old) {
      out.back += caScrap(old);
      out.sold.push(old);
    }
  }
  out.price -= out.back;
  if (real && s.depot) s.stock = [...stock].filter((x) => x[1] > 0).sort((a, b) => a[0] - b[0]);
  return out;
}
/** Module einer Kopie (defekte Vorlagen zählen als heile) und eines abgebauten Racks */
const filled = (kindIndex: number, d?: CaDev) => [CA_BOXED + kindIndex, ...(d?.m ?? [])].map((m): [number, number] => [0, Math.abs(m)]);
const emptied = (d: CaDev) => (d.m ?? []).map((m): [number, number] => [m, 0]);
/** Preis eines neuen Geräts oder einer Kopie samt Modulen in Cent, Eingelagertes kostet nichts */
export const caCopyPrice = (s: Depot, kindIndex: number, model?: CaDev) => caTrade(s, filled(kindIndex, model)).price;
/** Abbau: Erlös in Cent und was mit den Modulen passiert */
export function caDrop(s: Depot, d: CaDev) {
  const trade = caTrade(s, emptied(d));
  return { ...trade, back: CA_KINDS[d.k].price * 75 - trade.price };
}
/** Gerät einlagern, erst das Gerät, dann seine Module; Text = Grund, warum es nicht geht */
export function caKeep(s: Depot, d: CaDev): string | CaTrade {
  if (!s.depot) return "With a storage room (Company tab) you keep it.";
  if (!d.m && caTrouble(d) === 1) return "Repair it first.";
  const trade = caTrade(s, packed(d));
  return trade.kept[0] === CA_BOXED + d.k ? trade : "Not enough room in storage.";
}
const packed = (d: CaDev): [number, number][] => [[CA_BOXED + d.k, 0], ...emptied(d)];
export const caFixPrice = (d: CaDev) =>
  (caIsRack(d) ? d.m!.reduce((n, m) => n + (m < 0 ? caModule(-m).price * 25 : 0), 0) : d.f && !caKind(d).id.endsWith("generator") ? CA_KINDS[d.k].price * 8 : 0);
/** Braucht das Gerät jemanden, der es repariert (1) oder zurücksetzt (2)? */
export const caTrouble = (d: CaDev): 0 | 1 | 2 => {
  const id = caKind(d).id;
  if (id.endsWith("generator")) return 0;
  if (d.o) return 2;
  if (caIsRack(d)) return d.m!.some((m) => m < 0) ? 1 : 0;
  return d.f ? (caKind(d).group === "net" ? 2 : 1) : 0;
};
function pay(w: CaWorld, cents: number, slot = -1) {
  w.s.cash -= cents;
  if (slot >= 0) w.s.today[slot] -= cents;
}
function gain(s: CaSave, cents: number, slot: number) {
  s.cash += cents;
  s.earned += cents;
  s.today[slot] += cents;
}
function fix(w: CaWorld, d: CaDev) {
  pay(w, Math.round(caFixPrice(d)), 5);
  d.o = 0;
  d.h = 0;
  if (!caKind(d).id.endsWith("generator")) d.f = 0;
  if (d.m) d.m = d.m.map(Math.abs);
}
/** Kabeltrupp: nächstes passendes Gerät mit freiem Anschluss und Reserve */
function wire(w: CaWorld, d: CaDev, types = [0, 1, 2]) {
  const { s } = w;
  for (const type of types) {
    const used = caUsed(s, d.i, type, false);
    // Racks bekommen für jede Netzbuchse ein Kabel, sonst reicht eins je Art
    let open = type === 1 && d.m ? caSockets(d) - used : caPorts(s, d, type, false) && !used ? 1 : 0;
    if (d.k === CA_FEED) continue;
    const own = caKind(d);
    const list = s.dev
      .filter((x) => x !== d && caPorts(s, x, type, true) && !caKind(x).id.endsWith("generator") && (type !== 0 || own.group !== "power" || x.k === CA_FEED || caKind(x).cap > own.cap))
      .map((x) => ({ x, far: caLength(x, d) + (type === 0 && x.k === CA_FEED && own.group !== "power" ? 30 : 0) + (type === 0 && caKind(x).cap && (w.info.get(x.i)?.load ?? 0) > caKind(x).cap * 0.7 ? 60 : 0) + (type === 1 && x.k === CA_ROUTER && own.group === "rack" ? 30 : 0) }))
      .sort((a, b) => a.far - b.far || a.x.i - b.x.i);
    for (const { x } of list) while (open > 0) {
      const link = caLink(w, type, x.i, d.i);
      if (typeof link === "string") break;
      pay(w, link.price);
      s.cab.push([type, link.from.i, link.to.i]);
      open--;
    }
  }
}
export const caUpgrade = (s: CaSave, what: number): { price: number; level: number; place: number } | null => {
  if (what === 0) return CA_FEEDS[s.feed + 1] ? { price: CA_FEEDS[s.feed + 1].price, level: 1, place: CA_FEEDS[s.feed + 1].place } : null;
  if (what === 1) return CA_LINES[s.line + 1] ? { price: CA_LINES[s.line + 1].price, level: 1, place: CA_LINES[s.line + 1].place } : null;
  if (what === 2) return s.crew ? null : { ...CA_CREW, place: 0 };
  if (what === 4) {
    const next = CA_DEPOTS[(s.depot ?? 0) + 1];
    return next ? { price: next.price, level: next.level, place: 0 } : null;
  }
  return CA_PLACES[s.place + 1] ? { price: CA_PLACES[s.place + 1].price, level: CA_PLACES[s.place + 1].level, place: 0 } : null;
};
const growth = (gen: number) => {
  let x = 100;
  for (let i = 1; i < gen; i++) x = Math.round(x * 1.7);
  return x;
};
/** Bedarf in Grafikeinheiten × Schritten und Größe des fertigen Produkts */
export function caTraining(s: CaSave, type: number, size: number) {
  if (type === CA_AI_MODEL) return { need: Math.round((80 * growth(s.ai.gen) * 1.3) / 100) * CA_DAY, units: 0, level: 4 };
  const units = Math.round((CA_AI_SIZES[size].units * growth(s.ai.gen)) / 100);
  return { need: Math.round(units * 1.4 * CA_DAY), units, level: CA_AI_SIZES[size].level };
}
export const caWage = (s: Pick<CaSave, "place">, role: number) => CA_STAFF[role].wage * CA_WAGE_PLACE[s.place];
export const caJobLimit = (s: Pick<CaSave, "lvl">) => 3 + 2 * s.lvl;
export const caCoins = (s: CaSave) => Math.floor((s.coin.held * s.coin.price) / 10_000);

/** Führt den Befehl aus, soweit er gerade möglich ist */
export function caApply(w: CaWorld, c: CaCommand) {
  const { s } = w;
  const [type, , a, b, x, y, z] = c;
  const d = w.byId.get(a);
  const again = () => {
    w.plan = null;
    flow(w);
  };
  if (type === "b") {
    // [Gerät, x, y, Richtung, Vorlage]
    const k = CA_KINDS[a];
    const model = z ? w.byId.get(z) : undefined;
    const same = model && model.k === a ? model : undefined;
    const price = caCopyPrice(s, a, same);
    if (k.group === "fixed" || k.level > s.lvl || s.cash < price || !caCanBuild(w, b, x)) return;
    pay(w, price);
    caTrade(s, filled(a, same), true);
    const n: CaDev = { i: s.next++, k: a, x: b, y: x, d: y, f: 0, o: 0 };
    if (k.slots) Object.assign(n, { T: 2200, u: 0, m: same ? same.m!.map(Math.abs) : Array(k.slots).fill(0), s: same?.s ?? 0 });
    if (k.secs) n.b = k.cap * k.secs * CA_HZ;
    s.dev.push(n);
    w.byId.set(n.i, n);
    w.cell.set(key(b, x), n);
    if (s.crew) wire(w, n);
    return again();
  }
  if (type === "v") {
    if (!d || !caCanBuild(w, b, x, d)) return;
    w.cell.delete(key(d.x, d.y));
    Object.assign(d, { x: b, y: x, d: y });
    w.cell.set(key(b, x), d);
    // Zu kurz gewordene Kabel fallen ab
    s.cab = s.cab.filter((e) => (e[1] !== d.i && e[2] !== d.i) || caLength(w.byId.get(e[1])!, w.byId.get(e[2])!) <= CA_REACH);
    return again();
  }
  if (type === "d" || type === "i") {
    // Verkaufen oder einlagern
    if (!d || caKind(d).group === "fixed") return;
    if (type === "i") {
      const kept = caKeep(s, d);
      if (typeof kept === "string") return;
      s.cash += kept.back;
      caTrade(s, packed(d), true);
    } else {
      s.cash += caDrop(s, d).back;
      caTrade(s, emptied(d), true);
    }
    s.dev.splice(s.dev.indexOf(d), 1);
    s.cab = s.cab.filter((e) => e[1] !== d.i && e[2] !== d.i);
    w.byId.delete(d.i);
    w.cell.delete(key(d.x, d.y));
    w.info.delete(d.i);
    return again();
  }
  if (type === "c") {
    const link = caLink(w, a, b, x);
    if (typeof link === "string") return;
    pay(w, link.price);
    s.cab.push([a, link.from.i, link.to.i]);
    return again();
  }
  if (type === "x") {
    const i = s.cab.findIndex((e) => e[0] === a && e[1] === b && e[2] === x);
    if (i < 0) return;
    s.cab.splice(i, 1);
    return again();
  }
  if (type === "m") {
    if (!d?.m || b >= d.m.length) return;
    const old = d.m[b];
    const { price } = caTrade(s, [[old, x]]);
    if ((x && caModule(x).level > s.lvl) || old === x || (price > 0 && s.cash < price)) return;
    s.cash -= price;
    caTrade(s, [[old, x]], true);
    const [plugs, sockets] = [caPlugs(d), caSockets(d)];
    d.m[b] = x;
    turn(d, b, true);
    if (plugs === caPlugs(d) && sockets === caSockets(d)) return flow(w);
    if (s.crew) wire(w, d, [0, 1]);
    return again();
  }
  if (type === "p") {
    // [Rack, Modul je Platz]: ganze Belegung
    const plan = c.slice(3) as number[];
    if (!d?.m || plan.length !== d.m.length || plan.some((m) => m && caModule(m).level > s.lvl)) return;
    const { price } = caRefit(s, d.m, plan);
    if (price > 0 && s.cash < price) return;
    s.cash -= price;
    caRefit(s, d.m, plan, true);
    plan.forEach((m, i) => m !== d.m![i] && turn(d, i, true));
    d.m = plan;
    if (s.crew) wire(w, d, [0, 1]);
    return again();
  }
  if (type === "g") {
    // [Kennung, Anzahl] aus dem Lager verkaufen
    const have = s.stock?.find((e) => e[0] === a);
    if (!have) return;
    const n = Math.min(b, have[1]);
    have[1] -= n;
    s.cash += caScrap(a) * n;
    s.stock = s.stock!.filter((e) => e[1] > 0);
    return;
  }
  if (type === "w") {
    // Zwei Plätze im Rack tauschen, ein leerer Platz zählt mit
    if (!d?.m || b === x || Math.max(b, x) >= d.m.length) return;
    [d.m[b], d.m[x]] = [d.m[x], d.m[b]];
    const [p, q] = [caOff(d, b), caOff(d, x)];
    turn(d, b, !q);
    turn(d, x, !p);
    return flow(w);
  }
  if (type === "n") {
    // [Rack oder Klimagerät, Platz oder CA_WHOLE, 1 = an]
    if (!d || (b === CA_WHOLE ? !caHasSwitch(d) : !d.m?.[b])) return;
    if (b !== CA_WHOLE) turn(d, b, !!x);
    else if (x) delete d.p;
    else d.p = 1;
    return flow(w);
  }
  if (type === "e") {
    // Aufrüsten am selben Platz: Kabel und Module bleiben, Defekt und Sicherung sind mit dem alten Gerät weg
    const up = d && caBigger(s, d);
    if (!up || CA_KINDS[up.k].level > s.lvl || s.cash < up.price) return;
    pay(w, up.price);
    caTrade(s, filled(up.k), true);
    d.k = up.k;
    if (d.m) d.m = [...d.m, ...Array(CA_KINDS[up.k].slots! - d.m.length).fill(0)];
    else if (!caKind(d).id.endsWith("generator")) Object.assign(d, { f: 0, o: 0, h: 0 });
    return again();
  }
  if (type === "s") {
    if (!d?.m || CA_USES[b].level > s.lvl) return;
    d.s = b;
    return flow(w);
  }
  if (type === "r") {
    if (!d) return;
    if (caKind(d).id.endsWith("generator")) d.o = d.o ? 0 : 1;
    else if (s.cash >= caFixPrice(d) || !caFixPrice(d)) fix(w, d);
    return flow(w);
  }
  if (type === "k") {
    if (d?.m) d.u = 0;
    return;
  }
  if (type === "a") {
    const i = s.offers.findIndex((o) => o.i === a);
    if (i < 0 || s.jobs.length >= caJobLimit(s)) return;
    const [o] = s.offers.splice(i, 1);
    s.jobs.push({ ...o, left: o.time, down: 0, grace: CA_DAY, ok: false });
    return flow(w);
  }
  if (type === "q") {
    const i = s.jobs.findIndex((o) => o.i === a);
    if (i < 0) return;
    s.rep = Math.max(0, s.rep - Math.round(s.jobs[i].rep / 2));
    s.lost++;
    s.jobs.splice(i, 1);
    return flow(w);
  }
  if (type === "y") {
    gain(s, caCoins(s), 1);
    s.coin.held = 0;
    return;
  }
  if (type === "z") return void (s.coin.auto = a === 1);
  if (type === "t") {
    const job = caTraining(s, a, b);
    if (s.ai.project || job.level > s.lvl || (a === CA_AI_MODEL && s.ai.gen >= CA_AI_GEN_MAX)) return;
    s.ai.project = { type: a, size: b, need: job.need, done: 0 };
    return;
  }
  if (type === "u") {
    const up = caUpgrade(s, a);
    if (!up || up.level > s.lvl || up.place > s.place || s.cash < up.price * 100) return;
    pay(w, up.price * 100);
    if (a === 0) s.feed++;
    else if (a === 1) s.line++;
    else if (a === 2) s.crew = 1;
    else if (a === 4) s.depot = (s.depot ?? 0) + 1;
    else s.place++;
    return again();
  }
  if (type === "h") {
    const role = CA_STAFF[a];
    const i = s.staff.findIndex((p) => p.r === a);
    if (!b) i >= 0 && s.staff.splice(i, 1);
    else if (role.level <= s.lvl && s.staff.filter((p) => p.r === a).length < role.max) s.staff.push({ r: a, to: 0, n: 0, of: 0, x: 1, y: caPlace(s).h - 1 });
    return;
  }
  if (type === "l") {
    const most = CA_LOANS[s.place] * 100 - s.loan;
    const n = b ? Math.min(most, a * 100) : -Math.min(s.loan, a * 100, Math.max(0, s.cash));
    s.loan += n;
    s.cash += n;
  }
}
const NEXT: Record<string, string> = { rack: "bigrack", cooler: "bigcooler", pdu: "bigpdu", bigpdu: "busbar", switch: "bigswitch", ups: "bigups", generator: "biggenerator" };
/** Nächstgrößeres Gerät und Aufpreis in Cent: Das alte wird zum üblichen Preis in Zahlung genommen, ein eingelagertes neues kostet nichts */
export function caBigger(s: Depot, d: CaDev) {
  const k = caKindIndex(NEXT[caKind(d).id]);
  return k < 0 ? null : { k, price: caCopyPrice(s, k) - caScrap(CA_BOXED + d.k) };
}
/** Verkaufswert in Cent samt Modulen */
export const caSell = (d: CaDev) => CA_KINDS[d.k].price * 75 + (d.m ?? []).reduce((n, m) => n + caScrap(m), 0);

const int = (n: unknown, max: number, min = 0) => Number.isInteger(n) && (n as number) >= min && (n as number) < max;
const ID = 1_000_000;
const SIZES = CA_KINDS.flatMap((k) => (k.slots ? [k.slots + 3] : []));
/** Prüft Befehle aus dem Netz auf ihre Form */
export function caValid(c: unknown): c is CaCommand {
  if (!Array.isArray(c) || typeof c[0] !== "string" || !int(c[1], 2 ** 40)) return false;
  const [type, , a, b, x, y, z] = c;
  const size = { b: [6, 7], v: [6], d: [3], i: [3], c: [5], x: [5], m: [5], p: SIZES, w: [5], n: [5], g: [4], s: [4], r: [3], e: [3], k: [3], a: [3], q: [3], y: [2], z: [3], t: [4], u: [3], h: [4], l: [4] }[type as string];
  if (!Array.isArray(size) || !size.includes(c.length)) return false;
  if (type === "b") return int(a, CA_KINDS.length) && int(b, 100) && int(x, 100) && int(y, 4) && (z === undefined || int(z, ID));
  if (type === "v") return int(a, ID) && int(b, 100) && int(x, 100) && int(y, 4);
  if (type === "c" || type === "x") return int(a, 3) && int(b, ID) && int(x, ID);
  if (type === "m") return int(a, ID) && int(b, 10) && (x === 0 || caModuleOk(x));
  if (type === "p") return int(a, ID) && c.slice(3).every((m) => m === 0 || caModuleOk(m));
  if (type === "g") return caStockOk(a) && int(b, 1_000, 1);
  if (type === "w") return int(a, ID) && int(b, 10) && int(x, 10);
  if (type === "n") return int(a, ID) && int(b, CA_WHOLE + 1) && int(x, 2);
  if (type === "s") return int(a, ID) && int(b, CA_USES.length);
  if (type === "y") return true;
  if (type === "z") return int(a, 2);
  if (type === "t") return int(a, CA_AI_MODEL + 1) && int(b, CA_AI_SIZES.length);
  if (type === "u") return int(a, 5);
  if (type === "h") return int(a, CA_STAFF.length) && int(b, 2);
  if (type === "l") return int(a, 10_000_000, 1) && int(b, 2);
  return int(a, ID);
}

// ------------------------------------------------------- Strom, Netz und Luft
/** Felder, die ein Kühlgerät anbläst */
export function caZone(k: CaKind, x: number, y: number, d: number): [number, number][] {
  if (!k.zone) return [];
  const [len, wide] = k.zone;
  const side = (wide - 1) / 2;
  const out: [number, number][] = [];
  for (let n = 1; n <= len; n++) for (let q = -side; q <= side; q++) out.push([x + CA_DX[d] * n - CA_DY[d] * q, y + CA_DY[d] * n + CA_DX[d] * q]);
  return out;
}
/** Kabel, die wirklich stecken: Ohne Buchse hängt ein Kabel lose am Rack, bis wieder eine da ist */
export function caPlugged(w: CaWorld): CaCable[] {
  const used = new Map<number, number>();
  return w.s.cab.filter(([type, , to]) => {
    const d = w.byId.get(to)!;
    if (type > 1 || !d.m) return true;
    const n = (used.get(to * 2 + type) ?? 0) + 1;
    used.set(to * 2 + type, n);
    return n <= (type ? caSockets(d) : caPlugs(d));
  });
}
/** Was sich nur beim Umbauen ändert */
function planOf(w: CaWorld): Plan {
  const { s } = w;
  const feeds = new Map<number, number[]>();
  const kids = new Map<number, number[]>();
  const wait = new Map<number, number>();
  const netFrom = new Map<number, number>();
  const netKids = new Map<number, number[]>();
  const lan = new Map<number, number[]>();
  const add = (m: Map<number, number[]>, at: number, v: number) => m.set(at, [...(m.get(at) ?? []), v]);
  for (const [type, from, to] of caPlugged(w)) {
    if (type === 0) {
      add(feeds, to, from);
      add(kids, from, to);
      wait.set(to, (wait.get(to) ?? 0) + 1);
    } else if (type === 1) {
      if (w.byId.get(to)!.m) add(lan, to, from);
      else {
        netFrom.set(to, from);
        add(netKids, from, to);
      }
    }
  }
  const order: CaDev[] = [];
  const open = s.dev.filter((d) => !wait.get(d.i));
  while (open.length) {
    const d = open.shift()!;
    order.push(d);
    for (const id of kids.get(d.i) ?? []) {
      wait.set(id, wait.get(id)! - 1);
      if (!wait.get(id)) open.push(w.byId.get(id)!);
    }
  }
  const netOrder: CaDev[] = [];
  const net = s.dev.filter((d) => d.k === CA_ROUTER);
  while (net.length) {
    const d = net.shift()!;
    netOrder.push(d);
    for (const id of netKids.get(d.i) ?? []) net.push(w.byId.get(id)!);
  }
  const racks = s.dev.filter(caIsRack);
  const air = s.dev.filter((d) => caKind(d).zone).map((c): Plan["air"][number] => {
    const zone = new Set(caZone(caKind(c), c.x, c.y, c.d).map(([x, y]) => key(x, y)));
    const list: [CaDev, number][] = [];
    for (const r of racks) {
      const [fx, fy] = [r.x + CA_DX[r.d], r.y + CA_DY[r.d]];
      const front = zone.has(key(fx, fy));
      if (!front && !zone.has(key(r.x, r.y))) continue;
      // Die Front braucht ein freies Feld, sonst kommt nur die Hälfte an
      const free = caInside(s, fx, fy) && !caAt(w, fx, fy);
      list.push([r, (front ? 100 : 40) / (free ? 1 : 2)]);
    }
    return [c, list];
  });
  const breath = new Map<number, CaDev[]>();
  for (const r of racks) {
    const [fx, fy] = [r.x + CA_DX[r.d], r.y + CA_DY[r.d]];
    const hot = racks.filter((o) => o !== r && ((o.x - CA_DX[o.d] === fx && o.y - CA_DY[o.d] === fy) || (o.x === fx && o.y === fy && o.x - CA_DX[o.d] === r.x && o.y - CA_DY[o.d] === r.y)));
    if (hot.length) breath.set(r.i, hot);
  }
  const hoses = s.dev.filter((d) => caKind(d).out[2]).map((c): Plan["hoses"][number] => [c, s.cab.filter((e) => e[0] === 2 && e[1] === c.i).map((e) => w.byId.get(e[2])!)]);
  return { order, feeds, netFrom, lan, netOrder, air, hoses, breath };
}

/** Rechnet aus, wo gerade Strom, Netz und kalte Luft ankommen und was die Racks leisten */
function flow(w: CaWorld) {
  const { s } = w;
  const plan = (w.plan ??= planOf(w));
  const info = (d: CaDev) => {
    let x = w.info.get(d.i);
    if (!x) w.info.set(d.i, (x = { on: false, net: false, load: 0, run: false, cpu: 0, gpu: 0, lan: 0, mods: 0, watt: 0, heat: 0, cool: 0, why: [] }));
    return x;
  };
  const sum = w.sum;
  sum.mains = s.t >= s.dark;
  // Strom von der Quelle nach außen
  const from = new Map<number, number>();
  for (const d of plan.order) {
    const x = info(d);
    const id = caKind(d).id;
    x.load = 0;
    x.why = [];
    const input = (plan.feeds.get(d.i) ?? []).find((i) => w.info.get(i)?.on);
    if (input !== undefined) from.set(d.i, input);
    if (id.endsWith("generator")) x.on = !!d.o && !sum.mains;
    else if (d.k === CA_FEED) x.on = !d.o && (sum.mains || input !== undefined);
    else if (d.k === CA_ROUTER) x.on = true;
    else if (caKind(d).secs) x.on = !d.o && (input !== undefined || (d.b ?? 0) > 0);
    else x.on = !d.o && !d.p && input !== undefined;
    if (d.p) x.why.push("Switched off");
    else if (d.k !== CA_ROUTER && !x.on) x.why.push(d.m && !caPlugs(d) ? "No power supply unit" : d.o && !id.endsWith("generator") && !d.m ? "Fuse tripped" : "No power");
  }
  for (const d of s.dev) info(d).net = false;
  for (const d of plan.netOrder) {
    const x = info(d);
    const up = plan.netFrom.get(d.i);
    x.net = d.k === CA_ROUTER || (!!w.info.get(up!)?.net && x.on && !d.f);
  }
  for (const d of s.dev) {
    const x = info(d);
    if (!d.m) {
      x.watt = x.on && !(d.f && caKind(d).group === "cool") ? caKind(d).watt : 0;
      if (d.f) x.why.push(caKind(d).group === "net" ? "Has hung up" : caKind(d).out[2] ? "Hose leaks" : "Defective");
      else if (caKind(d).group === "net" && d.k !== CA_ROUTER && !x.net) x.why.push("No network");
      continue;
    }
    const live = (plan.lan.get(d.i) ?? []).map((i) => !!w.info.get(i)?.net);
    x.net = live.some(Boolean);
    // Ausgeschaltete Module zählen wie leere Plätze, ihre Anschlüsse am Rack bleiben
    const on = d.m.map((m, i) => (caOff(d, i) ? 0 : m));
    x.mods = caMods({ m: on });
    x.lan = lanOf(d, on, live);
    if (d.p) {
      Object.assign(x, { watt: 0, run: false, cpu: 0, gpu: 0 });
      continue;
    }
    let [cpu, gpu, ram, psu, watt] = [0, 0, 0, 0, 0];
    // Was nicht am Netz ist, zieht Strom, rechnet aber nicht; von oben nach unten versorgt
    const off = [0, 0, 0];
    let n = 0;
    for (const code of on) {
      const cut = !!code && kindOf(code) < 4 && ++n > x.lan;
      if (code <= 0) continue;
      const m = caModule(code);
      watt += m.watt;
      if (cut) off[kindOf(code) - 1] += m.units;
      if (m.id === "cpu") cpu += m.units;
      else if (m.id === "gpu") gpu += m.units;
      else if (m.id === "ram") ram += m.units;
      else if (m.id !== "lan") psu += m.units;
    }
    if (d.m.some((m) => m < 0)) x.why.push("Module defective");
    if (d.o) x.why.push("Emergency shutdown, too hot");
    if (!cpu && !gpu) x.why.push("No processor or graphics module");
    else if (!ram) x.why.push("No memory");
    else if (!psu && caPlugs(d)) x.why.push("No power supply unit");
    else if (psu && psu < watt) x.why.push("Power supply units too weak");
    const ready = x.on && !d.o && psu > 0 && psu >= watt && cpu + gpu > 0 && ram > 0;
    [cpu, gpu, ram] = [cpu - off[0], gpu - off[1], ram - off[2]];
    if (d.z && !ready) x.why.push("Modules switched off");
    if (ready && !x.lan) x.why.push("No network");
    else if (ready && x.lan < x.mods) x.why.push("Some modules have no network");
    if (ready && x.lan && ram < cpu + gpu) x.why.push("Memory slows it down");
    if (x.on && !d.o && d.T! > 3500) x.why.push("Too hot, runs slower");
    x.watt = ready ? watt : 0;
    x.run = ready && x.lan > 0 && cpu + gpu > 0 && ram > 0;
    let part = Math.min(1, ram / Math.max(1, cpu + gpu));
    if (d.T! > 3500) part *= Math.max(0.3, 1 - (d.T! - 3500) / 2500);
    x.cpu = x.run ? Math.floor(cpu * part) : 0;
    x.gpu = x.run ? Math.floor(gpu * part) : 0;
  }
  // Last zurück zur Quelle
  sum.load = 0;
  for (let i = plan.order.length - 1; i >= 0; i--) {
    const d = plan.order[i];
    const x = w.info.get(d.i)!;
    x.load += x.watt;
    const up = from.get(d.i);
    if (up !== undefined && x.on) w.info.get(up)!.load += x.load;
    if (d.k === CA_FEED) sum.load = x.load;
  }
  // Wärme: eigene, angesaugte Abluft, dann Schläuche, dann kalte Luft
  for (const d of s.dev) if (d.m) {
    const x = w.info.get(d.i)!;
    x.heat = x.watt;
    x.cool = Math.min(250, x.heat);
  }
  for (const [id, list] of plan.breath) {
    const x = w.info.get(id)!;
    if (!x.watt) continue;
    for (const o of list) x.heat += Math.round(w.info.get(o.i)!.watt * 0.3);
    if (x.heat > x.watt) x.why.push("Draws in hot exhaust air");
  }
  const chill = (c: CaDev, list: [CaDev, number][]) => {
    if (!w.info.get(c.i)!.on || c.f) return void (w.info.get(c.i)!.cool = 0);
    let total = 0;
    const wants = list.map(([r, part]) => {
      const x = w.info.get(r.i)!;
      const n = Math.max(0, x.heat - x.cool) * (part / 100) * (1 - r.u! / 2500);
      total += n;
      return n;
    });
    const cap = caKind(c).cap;
    const ratio = total > cap ? cap / total : 1;
    list.forEach(([r], i) => (w.info.get(r.i)!.cool += Math.round(wants[i] * ratio)));
    w.info.get(c.i)!.cool = Math.round(total);
  };
  for (const [c, list] of plan.hoses) chill(c, list.map((r) => [r, 100]));
  for (const [c, list] of plan.air) chill(c, list);
  // Bandbreite und Aufteilung auf die drei Aufgaben
  const use = [0, 0, 0, 0];
  for (const d of s.dev) if (d.m) {
    const x = w.info.get(d.i)!;
    if (d.s === 0) {
      use[0] += x.cpu;
      use[3] += x.gpu;
    } else use[d.s!] += x.gpu;
  }
  const band = use[0] + use[3] + use[2] * 0.5 + use[1] * 0.05;
  sum.band = Math.min(1, CA_LINES[s.line].cap / Math.max(1, band));
  [sum.cpu, sum.gpu, sum.mine, sum.ai] = [use[0], use[3], use[1], use[2]].map((n) => Math.floor(n * sum.band));
  let [cpu, gpu] = [sum.cpu, sum.gpu];
  for (const j of s.jobs) {
    j.ok = j.cpu <= cpu && j.gpu <= gpu;
    if (!j.ok) continue;
    cpu -= j.cpu;
    gpu -= j.gpu;
  }
  sum.usedCpu = sum.cpu - cpu;
  sum.usedGpu = sum.gpu - gpu;
}

// -------------------------------------------------------------- Ablauf
function offer(s: CaSave, t: number, salt: number) {
  const r = (n: number, k: number) => rnd(s.seed, t, salt * 20 + k, n);
  const gpu = s.lvl >= 2 && r(100, 1) < 35;
  const kinds = CA_CLIENTS.map((c, i) => ({ c, i })).filter((x) => x.c.gpu === gpu);
  const who = kinds[r(kinds.length, 2)];
  const units = Math.max(CA_DEMAND[s.lvl - 1], Math.round(s.dev.length > 12 ? units0(s) * 0.3 : 0));
  // Schwankt zwischen der halben und der anderthalbfachen Größe
  const size = Math.max(6, Math.round((units * (50 + r(101, 3))) / 100));
  const days = 3 + r(4, 4);
  const sla = [250, 150, 80][r(3, 5)];
  const price = (gpu ? 3600 : 3000) * (100 + (r(41, 6) - 20) + (sla < 100 ? 25 : sla < 200 ? 8 : 0) - days * 2) / 100;
  s.offers.push({
    i: s.next++, c: who.i, n: r(who.c.names.length, 7), cpu: gpu ? Math.max(2, Math.round(size * 0.2)) : size, gpu: gpu ? Math.round(size * 0.7) : 0, time: days * CA_DAY,
    pay: Math.round(size * price), sla, rep: Math.round(((3 + 2.2 * s.lvl) * days * (sla < 100 ? 1.4 : 1)) / 4), left: t + CA_DAY + r(CA_DAY, 8),
  });
}
/** Vermietbare Einheiten aller Racks, unabhängig von Störungen */
const units0 = (s: CaSave) => s.dev.reduce((n, d) => n + (d.m && d.s === 0 ? d.m.reduce((q, m) => q + (m && Math.abs(m) < 30 ? caModule(Math.abs(m)).units : 0), 0) : 0), 0);
function renown(s: CaSave, n: number) {
  s.rep += n;
  while (s.lvl < CA_LEVELS.length && s.rep >= CA_LEVELS[s.lvl]) say(s, "Reputation level {{n}} reached. New things are unlocked.", ++s.lvl);
}
function contracts(w: CaWorld) {
  const { s } = w;
  for (const j of [...s.jobs]) {
    if (j.ok) gain(s, Math.round(j.pay / CA_DAY), 0);
    if (j.ok) j.grace = 0;
    else if (j.grace > 0) {
      j.grace--;
      continue;
    } else j.down++;
    if (--j.left > 0) continue;
    s.jobs.splice(s.jobs.indexOf(j), 1);
    const name = CA_CLIENTS[j.c].names[j.n];
    if (j.down * 1000 <= j.sla * j.time) {
      s.won++;
      say(s, "{{n}} is happy with the contract.", name);
      renown(s, j.rep);
    } else {
      s.lost++;
      s.rep = Math.max(0, s.rep - Math.round(j.rep / 2));
      say(s, "{{n}} is angry: too many outages.", name);
    }
  }
  if (s.t % 100 === 0) {
    s.offers = s.offers.filter((o) => o.left > s.t);
    if (s.offers.length < 5) offer(s, s.t, 1);
  }
}
function coins(w: CaWorld) {
  const { s } = w;
  const c = s.coin;
  c.held += w.sum.mine * 540;
  if (s.t % 25) return;
  // Der Mittelwert wandert langsam, der Kurs zappelt darum herum
  if (s.t % CA_DAY === 0) c.mid = Math.max(50, Math.min(170, c.mid + rnd(s.seed, s.t, 31, 61) - 30));
  c.price = Math.max(25, Math.min(260, c.price + Math.round((c.mid - c.price) / 14) + rnd(s.seed, s.t, 32, 19) - 9));
  c.past.push(c.price);
  if (c.past.length > 60) c.past.shift();
  if (c.auto && c.held) caApply(w, ["y", s.t]);
}
function brains(w: CaWorld) {
  const { s } = w;
  const ai = s.ai;
  let left = w.sum.ai;
  for (const p of [...ai.products]) {
    const need = Math.round((p.units * p.users) / 1000);
    const served = Math.min(left, need);
    left -= served;
    const twins = ai.products.filter((x) => x.type === p.type && x.i > p.i).length;
    gain(s, Math.round(served * 12.5 * (p.q / 100) * (twins ? 0.7 : 1)), 2);
    p.age++;
    if (s.t % 10) continue;
    const fresh = Math.max(0, 1000 - Math.floor((p.age * 1000) / (18 * CA_DAY)));
    const goal = Math.floor((Math.min(1000, Math.floor((fresh * ai.trend[p.type]) / 90))) / (twins ? 2 : 1));
    // Wer nicht durchkommt, geht wieder
    p.users += served < need ? -Math.ceil(p.users / 60) : Math.sign(goal - p.users) * Math.min(Math.abs(goal - p.users), 6);
    if (p.age > 3 * CA_DAY && p.users < 40) {
      ai.products.splice(ai.products.indexOf(p), 1);
      say(s, "An AI product has run its course and was switched off.");
    }
  }
  w.sum.aiServe = w.sum.ai - left;
  if (s.t % (3 * CA_DAY) === 0) ai.trend = ai.trend.map((_, i) => 60 + rnd(s.seed, s.t, 40 + i, 81));
  const job = ai.project;
  if (!job) return;
  job.done += left;
  if (job.done < job.need) return;
  ai.project = null;
  if (job.type === CA_AI_MODEL) {
    ai.gen++;
    say(s, "Model generation {{n}} is ready.", ai.gen);
  } else {
    ai.products.push({ i: s.next++, type: job.type, size: job.size, gen: ai.gen, units: caTraining(s, job.type, job.size).units, q: 80 + rnd(s.seed, s.t, 51, 51), age: 0, users: 80 });
    say(s, "An AI product has been launched.");
  }
  renown(s, 6 + 4 * s.lvl);
}
function trouble(w: CaWorld) {
  const { s } = w;
  const r = (n: number, k: number) => rnd(s.seed, s.t, 60 + k, n);
  // Überlast wirft die Sicherung, Hitze beschädigt Module
  for (const d of s.dev) {
    const x = w.info.get(d.i)!;
    const cap = d.k === CA_FEED ? (w.sum.mains ? CA_FEEDS[s.feed].cap : genCap(w)) : caKind(d).group === "power" && !caKind(d).id.endsWith("generator") ? caKind(d).cap : 0;
    if (cap && x.on && x.load > cap) {
      d.h = (d.h ?? 0) + 1;
      if (d.h > 3 * CA_HZ) {
        Object.assign(d, { o: 1, h: 0 });
        say(s, "Overload: a fuse has tripped.");
      }
    } else if (d.h) d.h--;
    if (caKind(d).secs && x.on) {
      const full = caKind(d).cap * caKind(d).secs! * CA_HZ;
      const fed = (w.plan!.feeds.get(d.i) ?? []).some((i) => w.info.get(i)?.on);
      d.b = fed ? Math.min(full, d.b! + Math.round(caKind(d).cap / 3)) : Math.max(0, d.b! - x.load);
    }
    if (!d.m) continue;
    const goal = 2200 + (x.heat ? Math.round((6000 * Math.max(0, x.heat - x.cool)) / x.heat) : 0);
    d.T = d.T! + Math.trunc((goal - d.T!) / 40) + Math.sign(goal - d.T!);
    if (d.o && d.T! < 3000) d.o = 0;
    if (!d.o && d.T! > 6200) {
      d.o = 1;
      say(s, "A rack has shut itself down because of the heat.");
    }
    if (d.T! > 5000 && !d.o && r(200, d.i) === 0) breakModule(w, d, r(100, 1));
    if (x.watt && s.t % 6 === 0 && d.u! < 1000) d.u!++;
  }
  // Stromausfall
  // Vor Stufe 3 gibt es noch keinen Akku, also auch keinen Ausfall
  if (s.t >= s.nextDark && s.lvl < 3) s.nextDark = s.t + 2 * CA_DAY;
  if (s.t >= s.nextDark) {
    s.dark = s.t + (20 + r(25, 2)) * CA_HZ;
    s.nextDark = s.t + Math.round(((6 + r(6, 3)) * CA_DAY * [150, 100, 65][s.hard]) / 100);
    say(s, "Power outage! The whole neighborhood is dark.");
  }
  if (s.t === s.dark) {
    for (const d of s.dev) if (caKind(d).id.endsWith("generator")) d.o = 0;
    say(s, "The power is back.");
  }
  // Zufällige Störungen
  if (s.t % 25 || s.t < 2 * CA_DAY || r(10_000, 4) > Math.min(3_000, 150 + s.dev.length * 16) * [0.5, 1, 1.6][s.hard]) return;
  const d = s.dev[r(s.dev.length, 5)];
  if (caTrouble(d) || d.k === CA_FEED || d.k === CA_ROUTER || !w.info.get(d.i)!.on) return;
  if (d.m) return breakModule(w, d, r(100, 6));
  const { id, group, out } = caKind(d);
  if (group === "power") {
    if (caKind(d).secs || id.endsWith("generator")) return;
    d.o = 1;
    say(s, "A fuse has tripped.");
  } else {
    d.f = 1;
    say(s, group === "net" ? "A switch has hung up." : out[2] ? "A coolant hose leaks." : "An air conditioner has failed.");
  }
}
const genCap = (w: CaWorld) => (w.plan!.feeds.get(w.s.dev.find((d) => d.k === CA_FEED)!.i) ?? []).reduce((n, i) => n + (w.info.get(i)?.on ? caKind(w.byId.get(i)!).cap : 0), 0);
function breakModule(w: CaWorld, d: CaDev, pick: number) {
  const good = d.m!.map((m, i) => (m > 0 && !caOff(d, i) ? i : -1)).filter((i) => i >= 0);
  if (!good.length) return;
  const i = good[pick % good.length];
  d.m![i] = -d.m![i];
  say(w.s, "A module in a rack is defective.");
}
function workers(w: CaWorld) {
  const { s } = w;
  for (const p of s.staff) {
    const role = CA_STAFF[p.r].id;
    if (role === "sales") {
      if (s.t % 50 || s.jobs.length >= caJobLimit(s)) continue;
      const planned = s.jobs.reduce((n, j) => [n[0] + j.cpu, n[1] + j.gpu], [0, 0]);
      const best = s.offers.filter((o) => o.left > s.t && o.cpu <= w.sum.cpu - planned[0] && o.gpu <= w.sum.gpu - planned[1]).sort((a, b) => b.pay - a.pay || a.i - b.i)[0];
      if (best) caApply(w, ["a", s.t, best.i]);
      continue;
    }
    const wants = (d: CaDev) => {
      const q = caTrouble(d);
      if (role === "technician") return q === 1;
      if (role === "cleaner") return !!d.m && d.u! > 300;
      return q === 2 || (caKind(d).id.endsWith("generator") && !d.o && s.t < s.dark);
    };
    if (!p.to) {
      if (s.t % 5) continue;
      const taken = new Set(s.staff.filter((x) => x !== p && x.r === p.r).map((x) => x.to));
      let best: CaDev | null = null;
      for (const d of s.dev) if (!taken.has(d.i) && wants(d) && (!best || caLength(d, p) < caLength(best, p))) best = d;
      if (!best) continue;
      p.to = best.i;
      p.n = p.of = 3 * caLength(best, p) + (role === "technician" ? 40 : 20);
      continue;
    }
    if (--p.n > 0) continue;
    const d = w.byId.get(p.to);
    p.to = 0;
    if (!d) continue;
    [p.x, p.y] = [d.x, d.y];
    if (!wants(d)) continue;
    if (role === "cleaner") d.u = 0;
    else if (caKind(d).id.endsWith("generator")) d.o = 1;
    else fix(w, d);
  }
}
export function caStep(w: CaWorld) {
  const { s } = w;
  s.t++;
  flow(w);
  contracts(w);
  coins(w);
  brains(w);
  trouble(w);
  workers(w);
  // 150 € pro Kilowatt und Tag, mit Diesel das Vierfache; Löhne und 1,5 % Zinsen am Tag
  pay(w, Math.round((w.sum.load / 30) * (w.sum.mains ? 1 : 4)), 3);
  pay(w, Math.round((s.staff.reduce((n, p) => n + caWage(s, p.r), 0) * 100 + s.loan * 0.015) / CA_DAY), 4);
  if (s.t % CA_DAY === 0) {
    s.days.push(s.today);
    if (s.days.length > 14) s.days.shift();
    s.today = [0, 0, 0, 0, 0, 0];
  }
}
/** Rechnet bis Schritt to und führt dabei die Befehle zu ihrer Zeit aus; verspätete gelten sofort */
export function caRun(w: CaWorld, commands: CaCommand[], to: number) {
  const until = (t: number) => {
    while (w.s.t < t && !caOver(w.s)) caStep(w);
  };
  for (const c of commands) {
    until(Math.min(c[1], to));
    if (!caOver(w.s)) caApply(w, c);
  }
  until(to);
}
/** Firmenwert in Cent: Geld, Geräte zum Verkaufspreis, Coins, minus Kredit */
export const caWorth = (s: CaSave) => s.cash - s.loan + caCoins(s) + s.dev.reduce((n, d) => n + caSell(d), 0) + (s.stock ?? []).reduce((n, [m, x]) => n + caScrap(m) * x, 0);
export const caBuildable = (s: Pick<CaSave, "lvl">) => CA_KINDS.filter((k) => k.group !== "fixed").map((k) => ({ k, index: caKindIndex(k.id), open: k.level <= s.lvl }));
export const CA_AI_COUNT = CA_AI_TYPES.length;

/** Kopierte Belegung auf ein Rack übertragen: Platz für Platz, was über die Vorlage hinausgeht, bleibt */
export const caLayout = (m: number[], layout: number[]) => m.map((c, i) => (i < layout.length ? layout[i] : c));
/** Ganze Belegung auf einmal ändern: Heile Module, die weiter gebraucht werden, ziehen nur um */
export function caRefit(s: Depot, m: number[], plan: number[], real = false): CaTrade {
  const fresh = plan.filter(Boolean);
  const old = m.filter((c) => {
    const i = c > 0 ? fresh.indexOf(c) : -1;
    if (i >= 0) fresh.splice(i, 1);
    return c && i < 0;
  });
  return caTrade(s, Array.from({ length: Math.max(old.length, fresh.length) }, (_, i) => [old[i] ?? 0, fresh[i] ?? 0]), real);
}
/** Verteilt eine Bestückung so auf die Plätze, dass passende Module stecken bleiben */
export function caFit(m: number[], mix: number[]): number[] {
  // Doppelnetzteile bleiben Doppelnetzteile
  let duals = m.filter((c) => Math.floor(Math.abs(c) / 10) === 5).length;
  const rest = mix.map((c) => (Math.floor(c / 10) === 4 && duals-- > 0 ? c + 10 : c));
  const out = m.map((c) => {
    const i = c > 0 ? rest.indexOf(c) : -1;
    return i < 0 ? null : rest.splice(i, 1)[0];
  });
  return out.map((c) => c ?? rest.shift() ?? 0);
}
/** Beste Bestückung mit einer Generation: möglichst viele Einheiten, die Speicher und Netzteile auch tragen, sonst die billigere */
export function caMix(slots: number, type: 1 | 2, gen: number, lan = true): number[] {
  const [main, ram, psu] = [type * 10 + gen, 30 + gen, 40 + gen];
  const [a, b, c] = [caModule(main), caModule(ram), caModule(psu)];
  // Ein Platz für den Rack-Switch, der alle Module ans Netz bringt
  const hub = 60 + gen;
  const room = lan ? slots - 1 : slots;
  let best = [0, 0, 0, 0, 0];
  for (let n = 1; n < room; n++) for (let r = 1; n + r < room; r++) {
    const p = Math.ceil((n * a.watt + r * b.watt + (lan ? caModule(hub).watt : 0)) / c.units);
    if (n + r + p > room || (lan && n + r > caModule(hub).units)) continue;
    const units = Math.min(n * a.units, r * b.units);
    const price = n * a.price + r * b.price + p * c.price;
    if (units > best[3] || (units === best[3] && price < best[4])) best = [n, r, p, units, price];
  }
  const [n, r, p] = best;
  return [...Array(n).fill(main), ...Array(r).fill(ram), ...Array(p).fill(psu), ...(lan ? [hub] : []), ...Array(room - n - r - p).fill(0)];
}
