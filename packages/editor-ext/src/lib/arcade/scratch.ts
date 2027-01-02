// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Rubbelkiosk": Lose kaufen, freirubbeln, einlösen, den Kiosk ausbauen und mit Treuepunkten neu eröffnen.
//
// Wie beim Hardware-Klicker trägt jeder Schritt seine Uhrzeit. Was die Roboter dazwischen einnehmen, wird
// ausgerechnet: Browser und Server kommen darum zum selben Stand.
import { scratchAverage, SCRATCH_LINE, SCRATCH_SERIES, SCRATCH_STICKERS, scratchOver, scratchSweep, ScratchTicket, scratchTicket, SCRATCH_TICKETS, scratchValue } from "./scratch-tickets";

/** Werkzeuge: Rubbelradius im Verhältnis zur Feldbreite und Anteil, ab dem ein Feld als offen gilt */
export const SCRATCH_TOOLS = [
  { id: "nail", cost: 0, size: 0.13, need: 0.6 },
  { id: "cap", cost: 60, size: 0.18, need: 0.57 },
  { id: "chip", cost: 1_200, size: 0.24, need: 0.54 },
  { id: "card", cost: 30_000, size: 0.31, need: 0.5 },
  { id: "scraper", cost: 900_000, size: 0.4, need: 0.46 },
  { id: "spatula", cost: 3.5e7, size: 0.52, need: 0.42 },
  { id: "trowel", cost: 1.6e9, size: 0.68, need: 0.38 },
  { id: "shovel", cost: 1e11, size: 0.9, need: 0.34 },
] as const;
/** Von Hand eingelöste Lose einer Sorte bis zum nächsten Stern; jeder bringt für die Sorte 40 % mehr */
export const SCRATCH_SKILL = [10, 25, 50, 100, 175, 275, 400, 600];
export const SCRATCH_LUCK_MAX = 25;
export const SCRATCH_BLOWERS = 5;
/** Plätze für Lose auf dem Tisch je Ausbaustufe, und was die nächste Stufe kostet */
export const SCRATCH_TABLE = [1, 2, 3, 4, 6, 9];
const TABLE_COST = [100, 300, 20_000, 3e6, 1e9];

/** Verbesserungen für Treuepunkte, bleiben für immer. Reihenfolge nicht ändern, nur hinten anfügen */
export const SCRATCH_PERKS = [
  { id: "start", cost: 1 },
  { id: "night", cost: 2 },
  { id: "gold", cost: 4 },
  { id: "clover", cost: 7 },
  { id: "lens", cost: 10 },
  { id: "tool", cost: 14 },
  { id: "arms", cost: 22 },
  { id: "second", cost: 30 },
  { id: "double", cost: 45 },
  { id: "streak", cost: 60 },
  { id: "cheap", cost: 90 },
  { id: "leaf", cost: 130 },
  { id: "foil", cost: 200 },
  { id: "skill", cost: 260 },
  { id: "weekend", cost: 320 },
  { id: "triple", cost: 500 },
] as const;
export type ScratchPerk = (typeof SCRATCH_PERKS)[number]["id"];

export type ScratchGoalKind = "tickets" | "won" | "best" | "gold" | "streak" | "stickers" | "bots" | "kinds" | "stars" | "tool" | "points" | "shops" | "perks" | "vault" | "lines" | "deep";
/** Erfolge: Art und Schwelle; jeder bringt 1 % mehr. Nur hinten anfügen */
export const SCRATCH_GOALS: [ScratchGoalKind, number][] = [
  ["tickets", 10], ["tickets", 100], ["tickets", 500], ["tickets", 2_000],
  ["won", 1e3], ["won", 1e6], ["won", 1e9], ["won", 1e12], ["won", 1e15], ["won", 1e20],
  ["best", 1e4], ["best", 1e8], ["best", 1e12],
  ["gold", 1], ["gold", 10], ["gold", 50],
  ["streak", 5], ["streak", 10], ["streak", 20],
  ["stickers", 1], ["stickers", 12], ["stickers", SCRATCH_STICKERS],
  ["bots", 5], ["bots", 40], ["bots", 150],
  ["kinds", 6], ["kinds", SCRATCH_TICKETS.length],
  ["stars", 10], ["stars", 40], ["tool", SCRATCH_TOOLS.length - 1],
  ["vault", 1], ["lines", 4], ["deep", 6],
  ["shops", 1], ["shops", 10], ["perks", SCRATCH_PERKS.length],
];

/** Ein Los auf dem Tisch */
export interface ScratchNow {
  i: number;
  no: number;
  luck: number;
  golden: number;
  /** bezahlter Preis */
  price: number;
  open: number[];
}
export interface ScratchRun {
  /** Schritte bisher */
  n: number;
  /** Beginn und Stand der Uhr in ms, 0 = noch nicht angefangen */
  start: number;
  t: number;
  caps: number;
  /** gewonnen seit der Eröffnung und insgesamt */
  won: number;
  total: number;
  /** höchste vergebene Losnummer + 1, und Nummern unberührt zurückgelegter Lose: die kommen zuerst wieder dran */
  no: number;
  back: number[];
  /** eingelöst: insgesamt und je Sorte in diesem Kiosk */
  done: number;
  hand: number[];
  /** freigeschaltete Sorten: 0 bis open */
  open: number;
  bots: number[];
  tool: number;
  luck: number;
  plan: number;
  motor: number;
  /** Laubbläser: Stufe und Ladung */
  blower: number;
  air: number;
  /** Ausbaustufe des Tisches, das Los auf jedem Platz, und wann dort zuletzt eines hingelegt wurde */
  table: number;
  desk: (ScratchNow | null)[];
  last: number[];
  streak: number;
  points: number;
  spent: number;
  perks: number[];
  shops: number;
  gold: number;
  best: number;
  /** Bestwerte für Erfolge */
  top: { streak: number; lines: number; deep: number; vault: number };
  stickers: number[];
  goals: number[];
}
/**
 * Schritt: Art, Uhrzeit, Werte.
 * b = Los i auf Platz n legen (ein unberührtes dort geht zurück), o = Feld i auf Platz n öffnen, e = Platz n einlösen oder unberührt zurücklegen, w = Laubbläser auf Platz n,
 * f = nächste Sorte freischalten, a = n Roboter für Sorte i, d = größerer Tisch, t = Werkzeug, l = Glück, p = Gewinnplan, m = Motoren, v = Laubbläser ausbauen, g = neu eröffnen, x = Verbesserung i, h = nur weiterrechnen
 */
export type ScratchStep = [kind: "b" | "o" | "e" | "w" | "f" | "a" | "d" | "t" | "l" | "p" | "m" | "v" | "g" | "x" | "h", at: number, a?: number, b?: number];

const MAX = 1e300;
/** Schneller hintereinander gibt es auf demselben Platz keine Lose */
export const SCRATCH_GAP = 250;
/** Ein Roboter rubbelt ohne Ausbau so lange an einem Los */
export const SCRATCH_BOT_MS = 12_000;
const AWAY_AFTER = 5 * 60_000;
const HOUR = 3_600_000;
const BOT_GROWTH = 1.22;

export function newScratchRun(): ScratchRun {
  const none = SCRATCH_TICKETS.map(() => 0);
  return {
    n: 0, start: 0, t: 0, caps: 0, won: 0, total: 0, no: 0, back: [], done: 0, hand: [...none], open: 0, bots: [...none], tool: 0, luck: 0, plan: 0, motor: 0,
    blower: 0, air: 0, table: 0, desk: [null], last: [0], streak: 0, points: 0, spent: 0, perks: [], shops: 0, gold: 0, best: 0, top: { streak: 0, lines: 0, deep: 0, vault: 0 }, stickers: [], goals: [],
  };
}
/** Stände der ersten Fassung kannten nur ein Los. In der zweiten begann der Tisch mit zwei Plätzen: Die Stufe richtet sich nach den Plätzen. */
export function scratchFix(r: ScratchRun) {
  if (r.desk) {
    r.table = Math.max(0, SCRATCH_TABLE.indexOf(r.desk.length));
    return;
  }
  const old = r as unknown as { now?: ScratchNow | null; last?: number };
  const [now, last] = [old.now ?? null, old.last ?? 0];
  delete old.now;
  Object.assign(r, { back: [], table: 0, desk: [now], last: [last] });
}
export const scratchHas = (r: ScratchRun, id: ScratchPerk) => r.perks.includes(SCRATCH_PERKS.findIndex((p) => p.id === id));

// ----------------------------------------------------------------------- Werte

export const scratchLuck = (r: ScratchRun) => r.luck + (scratchHas(r, "clover") ? 4 : 0) + (scratchHas(r, "leaf") ? 6 : 0);
/** Sterne einer Sorte: so oft wurde sie schon von Hand eingelöst */
export const scratchStars = (r: ScratchRun, i: number) => SCRATCH_SKILL.filter((n) => r.hand[i] >= n).length;
/** Fertige Sticker-Serien */
export const scratchSeries = (r: ScratchRun) =>
  Array.from({ length: SCRATCH_STICKERS / SCRATCH_SERIES }, (_, s) => s).filter((s) => r.stickers.filter((x) => Math.floor(x / SCRATCH_SERIES) === s).length === SCRATCH_SERIES);
/** Was alle Gewinne vervielfacht */
export const scratchFactor = (r: ScratchRun) =>
  1.2 ** r.plan * (1 + 0.06 * r.points) * (1 + 0.01 * r.goals.length) * (1 + 0.02 * r.stickers.length + 0.1 * scratchSeries(r).length) * (scratchHas(r, "double") ? 2 : 1) * (scratchHas(r, "triple") ? 3 : 1);
const kindFactor = (r: ScratchRun, i: number) => scratchFactor(r) * 1.4 ** scratchStars(r, i);
export const scratchPrice = (r: ScratchRun, i: number) => SCRATCH_TICKETS[i].price * (scratchHas(r, "cheap") ? 0.8 : 1);
/** So viele Kronkorken ist ein Gewinn in Höhe des Lospreises wert */
export const scratchUnit = (r: ScratchRun, i: number) => (SCRATCH_TICKETS[i].price || 1) * kindFactor(r, i);
export const scratchGold = (r: ScratchRun) => (scratchHas(r, "foil") ? 10 : 5);
/** Eine Serie von Gewinnen hintereinander bringt je 5 % mehr */
export const scratchStreak = (r: ScratchRun) => 1 + Math.min(scratchHas(r, "streak") ? 1.5 : 0.5, 0.05 * r.streak);

export const scratchBotSpeed = (r: ScratchRun) => (1000 / SCRATCH_BOT_MS) * 1.2 ** r.motor * (scratchHas(r, "arms") ? 2 : 1);
/** Gewinn und Reingewinn eines Roboters dieser Sorte pro Sekunde. Wer nichts übrig hätte, steht still. */
export function scratchBotRate(r: ScratchRun, i: number): { won: number; net: number } {
  const won = scratchAverage(i, scratchLuck(r), scratchHas(r, "lens")) * scratchUnit(r, i);
  const net = won - scratchPrice(r, i);
  const speed = scratchBotSpeed(r);
  return net > 0 ? { won: won * speed, net: net * speed } : { won: 0, net: 0 };
}
/** Alle Roboter zusammen pro Sekunde */
export function scratchRate(r: ScratchRun): { won: number; net: number } {
  const sum = { won: 0, net: 0 };
  r.bots.forEach((n, i) => {
    if (!n) return;
    const x = scratchBotRate(r, i);
    sum.won += n * x.won;
    sum.net += n * x.net;
  });
  return sum;
}
/** Volle Sekunden Arbeit in ms; nach fünf Minuten ohne Lebenszeichen nur noch halbe Kraft oder die Nachtschicht */
export function scratchAway(r: ScratchRun, ms: number): number {
  const night = scratchHas(r, "night");
  const away = Math.min(Math.max(0, ms - AWAY_AFTER), (scratchHas(r, "weekend") ? 72 : night ? 24 : 8) * HOUR);
  return (Math.min(ms, AWAY_AFTER) + away * (night ? 1 : 0.5)) / 1000;
}
/** Ladungen des Laubbläsers: höchstens so viele, und so lange dauert eine */
export const scratchAirMax = (r: ScratchRun) => (r.blower ? 1 + r.blower : 0);
export const scratchAirMs = (r: ScratchRun) => 60_000 / Math.max(1, r.blower);

function win(r: ScratchRun, won: number, net: number) {
  r.caps = Math.min(MAX, Math.max(0, r.caps + net));
  r.won = Math.min(MAX, r.won + won);
  r.total = Math.min(MAX, r.total + won);
}
/** Rechnet die Roboter bis zur Zeit at aus */
export function scratchTo(r: ScratchRun, at: number) {
  if (!r.start || at <= r.t) return;
  const s = scratchAway(r, at - r.t);
  const { won, net } = scratchRate(r);
  win(r, won * s, net * s);
  r.air = Math.min(scratchAirMax(r), r.air + (at - r.t) / scratchAirMs(r));
  r.t = at;
}

// ---------------------------------------------------------------------- Preise

/** Freischalten der nächsten Sorte oder null */
export const scratchOpenCost = (r: ScratchRun): number | null => (r.open + 1 < SCRATCH_TICKETS.length ? SCRATCH_TICKETS[r.open + 1].price * 4 * 4.2 ** r.open : null);
export const scratchToolCost = (r: ScratchRun): number | null => SCRATCH_TOOLS[r.tool + 1]?.cost ?? null;
export const scratchLuckCost = (r: ScratchRun): number | null => (r.luck < SCRATCH_LUCK_MAX ? Math.ceil(120 * 4.5 ** r.luck) : null);
export const scratchPlanCost = (r: ScratchRun) => Math.ceil(50 * 3.2 ** r.plan);
export const scratchMotorCost = (r: ScratchRun): number | null => (r.motor < 15 ? 20_000 * 12 ** r.motor : null);
export const scratchBlowerCost = (r: ScratchRun): number | null => (r.blower < SCRATCH_BLOWERS ? 5_000 * 60 ** r.blower : null);
export const scratchTableCost = (r: ScratchRun): number | null => TABLE_COST[r.table] ?? null;
/** Preis für n weitere Roboter der Sorte i; für Probelose gibt es keine */
export function scratchBotCost(r: ScratchRun, i: number, n = 1): number {
  return Math.ceil((SCRATCH_TICKETS[i].price * 110 * 1.7 ** i * BOT_GROWTH ** r.bots[i] * (BOT_GROWTH ** n - 1)) / (BOT_GROWTH - 1));
}
/** So viele Roboter der Sorte i sind gerade bezahlbar */
export function scratchBotMax(r: ScratchRun, i: number): number {
  let n = 0;
  while (n < 1000 && scratchBotCost(r, i, n + 1) <= r.caps) n++;
  return n;
}
/** So viele Treuepunkte brächte eine Neueröffnung jetzt, und ab welchem Gesamtgewinn gibt es den nächsten */
const POINT = 3e7;
export const scratchPoints = (r: ScratchRun) => Math.max(0, Math.floor((r.total / POINT) ** 0.17) - r.points);
export const scratchNextPoint = (r: ScratchRun) => POINT * (r.points + scratchPoints(r) + 1) ** (1 / 0.17);

// --------------------------------------------------------------------- Schritte

const tickets = new Map<string, ScratchTicket>();
/** Was auf einem Los steht */
export function scratchCurrent(seed: number, now: ScratchNow): ScratchTicket {
  const key = `${seed}/${now.i}/${now.no}/${now.luck}/${now.golden}`;
  let t = tickets.get(key);
  if (!t) {
    if (tickets.size > 200) tickets.clear();
    tickets.set(key, (t = scratchTicket(seed, now.i, now.no, now.luck, now.golden)));
  }
  return t;
}
/** Was das Los auf Platz p gerade brächte, in Kronkorken */
export function scratchWorth(r: ScratchRun, seed: number, p = 0): number {
  const now = r.desk[p];
  if (!now) return 0;
  const t = scratchCurrent(seed, now);
  const v = scratchValue(now.i, t.cells, now.open) * scratchUnit(r, now.i);
  // Abzüge werden nie vervielfacht
  return v > 0 ? v * (t.gold ? scratchGold(r) : 1) * scratchStreak(r) : v;
}

export function scratchGoalValue(r: ScratchRun, kind: ScratchGoalKind): number {
  switch (kind) {
    case "tickets": return r.done;
    case "won": return r.total;
    case "best": return r.best;
    case "gold": return r.gold;
    case "streak": return r.top.streak;
    case "lines": return r.top.lines;
    case "deep": return r.top.deep;
    case "vault": return r.top.vault;
    case "stickers": return r.stickers.length;
    case "bots": return r.bots.reduce((a, b) => a + b, 0);
    case "kinds": return r.open + 1;
    case "stars": return r.hand.reduce((a, _, i) => a + scratchStars(r, i), 0);
    case "tool": return r.tool;
    case "points": return r.points;
    case "shops": return r.shops;
    case "perks": return r.perks.length;
  }
}
/** Rundungsreste zwischen verschiedenen Browsern sollen keinen Kauf verhindern */
function pay(r: ScratchRun, cost: number | null): boolean {
  if (cost === null || r.caps < cost * (1 - 1e-9)) return false;
  r.caps = Math.max(0, r.caps - cost);
  return true;
}
/** Unberührtes Los zurück ins Regal: Geld zurück, und das nächste Los bekommt wieder diese Nummer */
function putBack(r: ScratchRun, p: number) {
  const { price, no } = r.desk[p]!;
  r.caps += price;
  r.back = [...r.back, no].sort((a, b) => a - b);
  while (r.back.at(-1) === r.no - 1) r.no = r.back.pop()!;
  r.desk[p] = null;
}
const int = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

export interface ScratchResult {
  /** eingelöst: Kronkorken, bei Abzügen unter null */
  got: number;
  /** Los war golden */
  gold: boolean;
  /** Trostpreis: Lospreis zurück */
  back: boolean;
  /** neuer Sticker oder -1 */
  sticker: number;
  /** neue Erfolge */
  goals: number[];
  /** Los unberührt zurückgelegt */
  idle?: boolean;
}
/** Führt einen Schritt aus; null = geht nicht. Danach kann nur die Uhr weitergelaufen sein. */
export function scratchStep(r: ScratchRun, seed: number, step: ScratchStep): ScratchResult | null {
  const [kind, at, a, b] = step;
  scratchFix(r);
  if (!Number.isSafeInteger(at) || at < r.t) return null;
  if (!r.start) r.start = r.t = at;
  scratchTo(r, at);
  const out: ScratchResult = { got: 0, gold: false, back: false, sticker: -1, goals: [] };
  switch (kind) {
    case "h":
      break;
    case "b": {
      const p = b ?? 0;
      if (!int(a, 0, r.open) || !int(p, 0, r.desk.length - 1) || r.desk[p]?.open.length || (r.last[p] && at < r.last[p] + SCRATCH_GAP)) return null;
      if (r.desk[p]) putBack(r, p);
      if (!pay(r, scratchPrice(r, a))) return null;
      r.desk[p] = { i: a, no: r.back.shift() ?? r.no++, luck: scratchLuck(r), golden: scratchHas(r, "gold") ? 8 : 4, price: scratchPrice(r, a), open: [] };
      r.last[p] = at;
      break;
    }
    case "o": {
      const now = r.desk[b ?? 0];
      if (!now) return null;
      const { cells } = scratchCurrent(seed, now);
      if (!int(a, 0, cells.length - 1) || now.open.includes(a) || scratchOver(now.i, cells, now.open)) return null;
      now.open.push(a);
      break;
    }
    case "w": {
      const now = r.desk[a ?? 0];
      if (!now || r.air < 1 - 1e-9) return null;
      const more = scratchSweep(now.i, scratchCurrent(seed, now).cells, now.open);
      if (!more.length) return null;
      r.air = Math.max(0, r.air - 1);
      now.open.push(...more);
      break;
    }
    case "e": {
      const p = a ?? 0;
      const now = r.desk[p];
      if (!now) return null;
      const { i, open } = now;
      if (!open.length) {
        putBack(r, p);
        out.idle = true;
        break;
      }
      const t = scratchCurrent(seed, now);
      const got = scratchWorth(r, seed, p);
      const price = scratchPrice(r, i);
      out.got = got;
      out.gold = t.gold;
      if (got > 0) {
        r.streak++;
        r.best = Math.max(r.best, got);
        if (t.gold) r.gold++;
      } else {
        r.streak = 0;
        out.back = price > 0 && scratchHas(r, "second") && t.second < 30;
      }
      // Ein Abzug kostet höchstens, was da ist
      win(r, Math.max(0, got), got + (out.back ? price : 0));
      const { rule } = SCRATCH_TICKETS[i];
      const value = scratchValue(i, t.cells, open);
      r.top.streak = Math.max(r.top.streak, r.streak);
      if (rule === "vault" && value) r.top.vault++;
      if (rule === "bingo") r.top.lines = Math.max(r.top.lines, Math.round(value / SCRATCH_LINE));
      if (rule === "cave" && value) r.top.deep = Math.max(r.top.deep, open.length);
      r.done++;
      r.hand[i]++;
      if (t.sticker >= 0 && !r.stickers.includes(t.sticker)) r.stickers.push((out.sticker = t.sticker));
      r.desk[p] = null;
      break;
    }
    case "f":
      if (!pay(r, scratchOpenCost(r))) return null;
      r.open++;
      break;
    case "a":
      if (!int(a, 1, r.open) || !int(b, 1, 1000) || r.bots[a] + b > 2000 || !pay(r, scratchBotCost(r, a, b))) return null;
      r.bots[a] += b;
      break;
    case "t":
      if (!pay(r, scratchToolCost(r))) return null;
      r.tool++;
      break;
    case "d":
      if (!pay(r, scratchTableCost(r))) return null;
      r.table++;
      while (r.desk.length < SCRATCH_TABLE[r.table]) {
        r.desk.push(null);
        r.last.push(0);
      }
      break;
    case "l":
      if (!pay(r, scratchLuckCost(r))) return null;
      r.luck++;
      break;
    case "p":
      if (r.plan >= 400 || !pay(r, scratchPlanCost(r))) return null;
      r.plan++;
      break;
    case "m":
      if (!pay(r, scratchMotorCost(r))) return null;
      r.motor++;
      break;
    case "v":
      if (!pay(r, scratchBlowerCost(r))) return null;
      r.blower++;
      r.air = scratchAirMax(r);
      break;
    case "g": {
      const more = scratchPoints(r);
      if (!more) return null;
      const early = scratchHas(r, "start");
      Object.assign(r, {
        points: r.points + more, shops: r.shops + 1, caps: early ? 1_000 : 0, won: 0, open: early ? 2 : 0, bots: r.bots.map(() => 0), tool: scratchHas(r, "tool") ? 3 : 0,
        luck: 0, plan: 0, motor: 0, blower: 0, air: 0, table: 0, desk: [null], last: [0], streak: 0, hand: scratchHas(r, "skill") ? r.hand : r.hand.map(() => 0),
      });
      break;
    }
    case "x":
      if (!int(a, 0, SCRATCH_PERKS.length - 1) || r.perks.includes(a) || r.points - r.spent < SCRATCH_PERKS[a].cost) return null;
      r.spent += SCRATCH_PERKS[a].cost;
      r.perks.push(a);
      break;
    default:
      return null;
  }
  out.goals = SCRATCH_GOALS.flatMap(([k, n], i) => (!r.goals.includes(i) && scratchGoalValue(r, k) >= n ? [i] : []));
  r.goals.push(...out.goals);
  r.n++;
  return out;
}
