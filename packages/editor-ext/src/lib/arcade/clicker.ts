// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Hardware-Klicker": Chips herstellen, Geräte kaufen, Fertigung verkleinern, neue Generation starten.
//
// Jeder Schritt trägt seine Uhrzeit. Zwischen zwei Schritten wird die Produktion ausgerechnet, nicht
// getaktet: Browser und Server kommen darum zum selben Stand, egal wie oft und wann gerechnet wird.
import { arcadeRandom } from "./blocks";

/** Geräte: Grundpreis und Chips pro Sekunde */
export const CLICKER_DEVICES = [
  { id: "iron", cost: 12, rate: 0.12 },
  { id: "bench", cost: 130, rate: 0.9 },
  { id: "printer", cost: 1_500, rate: 7 },
  { id: "pc", cost: 17_000, rate: 50 },
  { id: "placer", cost: 190_000, rate: 340 },
  { id: "rack", cost: 2.2e6, rate: 2_300 },
  { id: "cleanroom", cost: 2.8e7, rate: 1.6e4 },
  { id: "fab", cost: 4e8, rate: 1.1e5 },
  { id: "datacenter", cost: 6e9, rate: 7.5e5 },
  { id: "cluster", cost: 9e10, rate: 5e6 },
  { id: "quantum", cost: 1.4e12, rate: 3.6e7 },
  { id: "orbit", cost: 2.2e13, rate: 2.7e8 },
] as const;
const GROWTH = 1.15;
/** Ab so vielen Geräten einer Sorte gibt es den nächsten Ausbau; jeder verdoppelt die Sorte */
export const CLICKER_TIERS = [5, 25, 50, 100, 150, 200, 250, 300];
/** Strukturbreiten in Nanometern; jeder Schritt bringt 30 % mehr */
export const CLICKER_NODES = [10_000, 6_000, 3_000, 1_500, 1_000, 800, 600, 350, 250, 180, 130, 90, 65, 45, 32, 22, 14, 10, 7, 5, 3, 2];
/** Ab so vielen Klicks gibt es den nächsten Ausbau fürs Klicken */
export const CLICKER_CLICKS = [50, 250, 750, 1_500, 3_000, 5_000, 8_000, 12_000];
/** Verbesserungen für Patente, bleiben für immer */
export const CLICKER_PERKS = [
  { id: "night", cost: 1 },
  { id: "start", cost: 3 },
  { id: "gold", cost: 5 },
  { id: "sales", cost: 9 },
  { id: "cheap", cost: 16 },
  { id: "robot", cost: 30 },
  { id: "know", cost: 50 },
  { id: "chiplet", cost: 90 },
  // Reihenfolge nicht ändern: Spielstände merken sich die Nummern
  { id: "hands", cost: 7 },
  { id: "plant", cost: 60 },
  { id: "lab", cost: 150 },
  { id: "parts", cost: 250 },
  { id: "clients", cost: 400 },
  { id: "weekend", cost: 120 },
  { id: "pride", cost: 1_500 },
  { id: "finger", cost: 800 },
  { id: "lawyer", cost: 10_000 },
  { id: "robots", cost: 4_000 },
  { id: "stack", cost: 20_000 },
  { id: "archive", cost: 40_000 },
] as const;
export type ClickerPerk = (typeof CLICKER_PERKS)[number]["id"];

/**
 * Forschungsprojekte, gelten bis zur nächsten Generation. kinds = diese Gerätesorten, all = alles, click = Klicks,
 * jeweils mit x malgenommen; die übrigen wirken an ihrer Stelle. Reihenfolge nicht ändern, nur hinten anfügen.
 */
export const CLICKER_LABS: { id: string; cost: number; x?: number; kinds?: number[]; all?: boolean; click?: boolean }[] = [
  { id: "solder", cost: 4e3, x: 2, kinds: [0, 1] },
  { id: "mouse", cost: 4e4, x: 1.5, click: true },
  { id: "cad", cost: 3e5, x: 2, kinds: [2, 3] },
  { id: "gilding", cost: 4e6 },
  { id: "line", cost: 4e7, x: 2, kinds: [4, 5] },
  { id: "ads", cost: 5e8 },
  { id: "air", cost: 8e9, x: 2, kinds: [6, 7] },
  { id: "bulk", cost: 1e11 },
  { id: "cooling", cost: 2e12, x: 2, kinds: [8, 9] },
  { id: "euv", cost: 5e13 },
  { id: "network", cost: 2e15 },
  { id: "qubits", cost: 1e17, x: 2, kinds: [10, 11] },
  { id: "design", cost: 1e19, x: 1.5, all: true },
  { id: "nanotubes", cost: 1e22, x: 2, all: true },
  { id: "photonics", cost: 1e25, x: 2, all: true },
  { id: "fusion", cost: 1e28, x: 3, all: true },
];

/** Erfolge: Art und Schwelle; jeder bringt 1 % mehr */
export const CLICKER_GOALS: [ClickerGoalKind, number][] = [
  ["clicks", 100], ["clicks", 1_000], ["clicks", 5_000], ["clicks", 20_000],
  ["made", 1e3], ["made", 1e6], ["made", 1e9], ["made", 1e12], ["made", 1e15], ["made", 1e18], ["made", 1e24],
  ["devices", 10], ["devices", 50], ["devices", 150], ["devices", 400], ["devices", 1_000],
  ["same", 50], ["same", 100], ["same", 200],
  ["kinds", 6], ["kinds", 12],
  ["node", 5], ["node", 12], ["node", 21],
  ["gold", 10], ["gold", 100],
  ["bonus", 1], ["bonus", 10], ["bonus", 50],
  ["gens", 1], ["gens", 5], ["gens", 20],
  ["labs", 5], ["labs", CLICKER_LABS.length], ["perks", 8], ["perks", CLICKER_PERKS.length],
];
export type ClickerGoalKind = "clicks" | "made" | "devices" | "same" | "kinds" | "node" | "gold" | "bonus" | "gens" | "labs" | "perks";

export interface ClickerRun {
  /** Schritte bisher */
  n: number;
  /** Beginn und Stand der Uhr in ms, 0 = noch nicht angefangen */
  start: number;
  t: number;
  chips: number;
  /** hergestellt in dieser Generation und insgesamt */
  made: number;
  total: number;
  clicks: number;
  gold: number;
  own: number[];
  up: number[];
  click: number;
  node: number;
  /** Patente insgesamt und davon ausgegeben */
  patents: number;
  spent: number;
  perks: number[];
  /** fertige Forschungsprojekte dieser Generation (fehlt = keine) */
  labs?: number[];
  gens: number;
  /** letztes eingesammeltes Angebot und wie viele es waren */
  slot: number;
  bonus: number;
  boost: { k: "rate" | "click"; until: number } | null;
  /** noch erlaubte Klicks, füllt sich mit der Zeit auf */
  energy: number;
  goals: number[];
  /** Schutz vor Auto-Klickern: Klicken macht heiß, bei Überhitzung zählt bis zum Lüften kein Klick (fehlt = aus) */
  guard?: boolean;
  heat?: number;
  hot?: boolean;
  /** so oft gelüftet, bestimmt den nächsten Platz des Lüfters */
  fans?: number;
}
/**
 * Schritt: Art, Uhrzeit, Werte.
 * c = n Klicks, b = Gerät i kaufen (n Stück), u = Gerät i ausbauen, k = Klick ausbauen, p = Fertigung verkleinern,
 * g = neue Generation, x = Patent-Verbesserung i, l = Angebot i einsammeln, h = nur weiterrechnen,
 * s = Schutz vor Auto-Klickern an (1) oder aus (0), o = überhitzt, weil zu gleichmäßig geklickt wurde, f = Lüfter angetippt,
 * r = Forschungsprojekt i
 */
export type ClickerStep = [kind: "c" | "b" | "u" | "k" | "p" | "g" | "x" | "l" | "h" | "s" | "o" | "f" | "r", at: number, a?: number, b?: number];

const MAX = 1e300;
/** Mehr Klicks pro Sekunde schafft kein Mensch; darüber zählen sie nicht */
export const CLICKER_CPS = 16;
const ENERGY = 48;
/** Mit Schutz: So viele Klicks ohne Pause überhitzen den Prozessor, so viele kühlen pro Sekunde wieder ab */
export const CLICKER_HEAT = 500;
const COOLING = 2;
/** So lange läuft die Fabrik ohne Lebenszeichen mit voller Kraft weiter */
const AWAY_AFTER = 5 * 60_000;
const HOUR = 3_600_000;
const SLOT_MS = 100_000;
const SLOT_SHOW = 14_000;

export function newClickerRun(): ClickerRun {
  return {
    n: 0, start: 0, t: 0, chips: 0, made: 0, total: 0, clicks: 0, gold: 0, own: CLICKER_DEVICES.map(() => 0), up: CLICKER_DEVICES.map(() => 0),
    click: 0, node: 0, patents: 0, spent: 0, perks: [], gens: 0, slot: -1, bonus: 0, boost: null, energy: ENERGY, goals: [],
  };
}
export const clickerHas = (r: ClickerRun, id: ClickerPerk) => r.perks.includes(CLICKER_PERKS.findIndex((p) => p.id === id));

// ------------------------------------------------------------------- Produktion

export const clickerLab = (r: ClickerRun, id: string) => !!r.labs?.some((i) => CLICKER_LABS[i].id === id);
/** Alle Forschungsprojekte zusammen, auf die pick zutrifft */
const labs = (r: ClickerRun, pick: (l: (typeof CLICKER_LABS)[number]) => unknown) => (r.labs ?? []).reduce((x, i) => (pick(CLICKER_LABS[i]) ? x * CLICKER_LABS[i].x! : x), 1);
const devices = (r: ClickerRun) => r.own.reduce((a, b) => a + b, 0);
const factor = (r: ClickerRun) =>
  1.3 ** r.node * (1 + 0.08 * r.patents) * (1 + (clickerHas(r, "pride") ? 0.02 : 0.01) * r.goals.length) * (clickerHas(r, "chiplet") ? 2 : 1) * (clickerHas(r, "stack") ? 1.5 : 1) *
  labs(r, (l) => l.all) * (clickerLab(r, "euv") ? 1 + 0.02 * r.node : 1) * (clickerLab(r, "network") ? 1 + 0.0005 * devices(r) : 1);
const unit = (r: ClickerRun, i: number) => CLICKER_DEVICES[i].rate * 2 ** r.up[i] * labs(r, (l) => l.kinds?.includes(i));
/** Chips pro Sekunde eines Geräts und einer ganzen Sorte, ohne Angebote */
export const clickerUnitRate = (r: ClickerRun, i: number) => unit(r, i) * factor(r);
export const clickerDeviceRate = (r: ClickerRun, i: number) => r.own[i] * clickerUnitRate(r, i);
const machines = (r: ClickerRun) => CLICKER_DEVICES.reduce((sum, _, i) => (r.own[i] ? sum + r.own[i] * unit(r, i) : sum), 0) * factor(r);
const perClick = (r: ClickerRun) => (2 ** r.click * factor(r) + machines(r) * 0.01 * r.click) * labs(r, (l) => l.click) * (clickerHas(r, "hands") ? 2 : 1);
/** Klicks pro Sekunde der Lötroboter */
const robots = (r: ClickerRun) => (clickerHas(r, "robot") ? 5 : 0) + (clickerHas(r, "robots") ? 5 : 0);
const boosted = (r: ClickerRun, k: "rate" | "click", at: number) => r.boost?.k === k && at < r.boost.until;
/** Chips pro Sekunde zur Zeit at */
export const clickerRate = (r: ClickerRun, at = r.t) => (machines(r) + robots(r) * perClick(r)) * (boosted(r, "rate", at) ? 5 : 1);
/** Chips pro Klick zur Zeit at */
export const clickerPower = (r: ClickerRun, at = r.t) => perClick(r) * (boosted(r, "click", at) ? 15 : 1);

function earn(r: ClickerRun, n: number) {
  r.chips = Math.min(MAX, r.chips + n);
  r.made = Math.min(MAX, r.made + n);
  r.total = Math.min(MAX, r.total + n);
}
/** Volle Sekunden Produktion zwischen from und to; nach fünf Minuten ohne Lebenszeichen läuft nur noch die Nacht- oder Wochenendschicht */
export function clickerAway(r: ClickerRun, ms: number): number {
  const night = clickerHas(r, "night");
  const away = Math.min(Math.max(0, ms - AWAY_AFTER), (clickerHas(r, "weekend") ? 72 : night ? 24 : 8) * HOUR);
  return (Math.min(ms, AWAY_AFTER) + away * (night ? 1 : 0.5)) / 1000;
}
/** Rechnet die Produktion bis zur Zeit at aus */
export function clickerTo(r: ClickerRun, at: number) {
  if (!r.start || at <= r.t) return;
  const ms = at - r.t;
  const plain = clickerRate(r, Infinity);
  let sum = plain * clickerAway(r, ms);
  if (boosted(r, "rate", r.t)) sum += plain * 4 * (Math.min(ms, r.boost!.until - r.t, AWAY_AFTER) / 1000);
  earn(r, sum);
  r.energy = Math.min(ENERGY, r.energy + (ms / 1000) * CLICKER_CPS);
  if (r.heat) r.heat = Math.max(0, r.heat - (ms / 1000) * COOLING);
  r.t = at;
  if (r.boost && at >= r.boost.until) r.boost = null;
}

// --------------------------------------------------------------------- Preise

/** Preis für n weitere Geräte der Sorte i */
export function clickerCost(r: ClickerRun, i: number, n = 1): number {
  const first = CLICKER_DEVICES[i].cost * (clickerHas(r, "cheap") ? 0.9 : 1) * (clickerLab(r, "bulk") ? 0.9 : 1) * GROWTH ** r.own[i];
  return Math.ceil((first * (GROWTH ** n - 1)) / (GROWTH - 1));
}
/** So viele Geräte der Sorte i sind gerade bezahlbar */
export function clickerMax(r: ClickerRun, i: number): number {
  const first = clickerCost(r, i);
  let n = Math.max(0, Math.floor(Math.log((r.chips * (GROWTH - 1)) / first + 1) / Math.log(GROWTH)) + 1);
  while (n > 0 && clickerCost(r, i, n) > r.chips) n--;
  return Math.min(n, 1000);
}
/** Preis des nächsten Ausbaus oder null (zu wenige Geräte oder alles ausgebaut) */
export function clickerUpgrade(r: ClickerRun, i: number): { need: number; cost: number } | null {
  const need = CLICKER_TIERS[r.up[i]];
  return need ? { need, cost: Math.ceil(CLICKER_DEVICES[i].cost * GROWTH ** need * 6 * (clickerHas(r, "parts") ? 0.5 : 1)) } : null;
}
export function clickerClickUpgrade(r: ClickerRun): { need: number; cost: number } | null {
  const need = CLICKER_CLICKS[r.click];
  return need ? { need, cost: 120 * 14 ** r.click } : null;
}
export const clickerNodeCost = (r: ClickerRun): number | null => (r.node + 1 < CLICKER_NODES.length ? 2_500 * 9 ** r.node : null);
export const clickerLabCost = (r: ClickerRun, i: number) => CLICKER_LABS[i].cost * (clickerHas(r, "lab") ? 0.5 : 1);
const lawyer = (r: ClickerRun) => (clickerHas(r, "lawyer") ? 1.1 : 1);
/** So viele Patente brächte eine neue Generation jetzt */
export const clickerPatents = (r: ClickerRun) => Math.max(0, Math.floor((r.total / 2e7) ** 0.25 * lawyer(r)) - r.patents);
/** Ab so vielen insgesamt hergestellten Chips gibt es das nächste Patent */
export const clickerNextPatent = (r: ClickerRun) => 2e7 * ((r.patents + 1) / lawyer(r)) ** 4;

// ------------------------------------------------------------------- Angebote

export interface ClickerOffer {
  slot: number;
  kind: "order" | "rate" | "click";
  from: number;
  until: number;
  /** Platz auf dem Feld in Prozent */
  x: number;
  y: number;
}
/** Angebot, das zur Zeit at zu sehen ist. Wann eines kommt, hängt nur von Startwert und Uhrzeit ab. */
export function clickerOffer(r: ClickerRun, seed: number, at: number): ClickerOffer | null {
  if (!r.start || r.total < 100) return null;
  const slot = Math.floor((at - r.start) / SLOT_MS);
  if (slot <= r.slot) return null;
  const rnd = arcadeRandom(seed + slot * 4099);
  const from = r.start + slot * SLOT_MS + 10_000 + rnd(SLOT_MS - 10_000 - 2 * SLOT_SHOW);
  const until = from + SLOT_SHOW * (clickerHas(r, "sales") ? 2 : 1);
  const kind = (["order", "rate", "order", "click"] as const)[rnd(4)];
  return at >= from && at < until ? { slot, kind, from, until, x: 8 + rnd(80), y: 8 + rnd(70) } : null;
}
/** Platz des Lüfters in Prozent, immer neben dem Prozessor: Wer nur auf derselben Stelle klickt, trifft ihn nicht */
export function clickerFan(r: ClickerRun, seed: number): { x: number; y: number } {
  const rnd = arcadeRandom(seed + (r.fans ?? 0) * 7919 + 13);
  return { x: rnd(2) ? 88 : 10, y: 24 + rnd(40) };
}
/** Schaltet den Schutz vor Auto-Klickern um */
export function clickerGuard(r: ClickerRun, on: boolean) {
  Object.assign(r, { guard: on, heat: 0, hot: false });
}
/**
 * Erkennt Auto-Klicker an den letzten Abständen zwischen Klicks (in ms): fast genau gleich lang oder schneller, als
 * ein Mensch klickt. Einzelne Ausreißer, etwa durch einen langsamen Browser, stören nicht.
 */
export function clickerRobotic(gaps: number[]): boolean {
  if (gaps.length < CLICKER_GAPS) return false;
  const g = gaps.slice(-CLICKER_GAPS).sort((a, b) => a - b);
  const mid = g[CLICKER_GAPS / 2];
  return mid < 1000 / CLICKER_CPS || g[Math.floor(CLICKER_GAPS * 0.9)] - g[Math.floor(CLICKER_GAPS * 0.1)] < mid * 0.12;
}
export const CLICKER_GAPS = 40;

/** Wert eines Großauftrags: zehn Minuten Produktion, höchstens ein Fünftel des Bestands plus etwas */
export const clickerOrder = (r: ClickerRun) =>
  (Math.min(clickerRate(r, Infinity) * 600, r.chips * 0.2 + clickerRate(r, Infinity) * 60) + clickerPower(r, Infinity) * 20) * (clickerLab(r, "ads") ? 2 : 1) * (clickerHas(r, "clients") ? 2 : 1);

// -------------------------------------------------------------------- Schritte

/** Der wievielte Klick golden ist, steht vorher fest */
const golden = (r: ClickerRun, seed: number, n: number) => arcadeRandom(seed + n * 911)(clickerHas(r, "gold") ? 30 : 60) === 0;
/** So viel zählt ein goldener Klick */
export const clickerGold = (r: ClickerRun) => 25 * (clickerLab(r, "gilding") ? 2 : 1) * (clickerHas(r, "finger") ? 2 : 1);

export function clickerGoalValue(r: ClickerRun, kind: ClickerGoalKind): number {
  switch (kind) {
    case "clicks": return r.clicks;
    case "made": return r.total;
    case "devices": return devices(r);
    case "same": return Math.max(...r.own);
    case "kinds": return r.own.filter(Boolean).length;
    case "node": return r.node;
    case "gold": return r.gold;
    case "bonus": return r.bonus;
    case "gens": return r.gens;
    case "labs": return r.labs?.length ?? 0;
    case "perks": return r.perks.length;
  }
}
/** Rundungsreste zwischen verschiedenen Browsern sollen keinen Kauf verhindern */
function pay(r: ClickerRun, cost: number): boolean {
  if (r.chips < cost * (1 - 1e-9)) return false;
  r.chips = Math.max(0, r.chips - cost);
  return true;
}
const int = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

export interface ClickerResult {
  /** Chips aus Klicks oder Großauftrag */
  got: number;
  golden: number;
  /** neue Erfolge */
  goals: number[];
}
/** Führt einen Schritt aus; null = geht nicht. Danach kann nur die Uhr weitergelaufen sein. */
export function clickerStep(r: ClickerRun, seed: number, step: ClickerStep): ClickerResult | null {
  const [kind, at, a, b] = step;
  if (!Number.isSafeInteger(at) || at < r.t) return null;
  if (!r.start) r.start = r.t = at;
  clickerTo(r, at);
  const out: ClickerResult = { got: 0, golden: 0, goals: [] };
  switch (kind) {
    case "h":
      break;
    case "c": {
      if (!int(a, 1, 100)) return null;
      const power = clickerPower(r, at);
      const gold = clickerGold(r);
      for (let i = 0; i < a && r.energy >= 1 && !r.hot; i++) {
        r.energy--;
        if (r.guard) {
          r.heat = (r.heat ?? 0) + 1;
          r.hot = r.heat >= CLICKER_HEAT;
        }
        r.clicks++;
        const lucky = golden(r, seed, r.clicks);
        if (lucky) {
          r.gold++;
          out.golden++;
        }
        out.got += power * (lucky ? gold : 1);
      }
      earn(r, out.got);
      break;
    }
    case "b":
      if (!int(a, 0, CLICKER_DEVICES.length - 1) || !int(b, 1, 1000) || r.own[a] + b > 4000 || !pay(r, clickerCost(r, a, b))) return null;
      r.own[a] += b;
      break;
    case "u": {
      const up = int(a, 0, CLICKER_DEVICES.length - 1) ? clickerUpgrade(r, a) : null;
      if (!up || r.own[a!] < up.need || !pay(r, up.cost)) return null;
      r.up[a!]++;
      break;
    }
    case "k": {
      const up = clickerClickUpgrade(r);
      if (!up || r.clicks < up.need || !pay(r, up.cost)) return null;
      r.click++;
      break;
    }
    case "p": {
      const cost = clickerNodeCost(r);
      if (cost === null || !pay(r, cost)) return null;
      r.node++;
      break;
    }
    case "g": {
      const more = clickerPatents(r);
      if (!more) return null;
      Object.assign(r, {
        patents: r.patents + more, gens: r.gens + 1, chips: 0, made: 0, click: 0, boost: null, own: r.own.map(() => 0), up: r.up.map(() => 0),
        node: clickerHas(r, "know") ? Math.floor(r.node / 2) : 0, labs: clickerHas(r, "archive") ? r.labs : [],
      });
      if (clickerHas(r, "start")) [r.own[0], r.own[1], r.own[2]] = [10, 10, 5];
      if (clickerHas(r, "plant")) [r.own[3], r.own[4], r.own[5]] = [10, 10, 5];
      break;
    }
    case "r": {
      if (!int(a, 0, CLICKER_LABS.length - 1) || r.labs?.includes(a) || !pay(r, clickerLabCost(r, a))) return null;
      r.labs = [...(r.labs ?? []), a];
      break;
    }
    case "x":
      if (!int(a, 0, CLICKER_PERKS.length - 1) || r.perks.includes(a) || r.patents - r.spent < CLICKER_PERKS[a].cost) return null;
      r.spent += CLICKER_PERKS[a].cost;
      r.perks.push(a);
      break;
    case "l": {
      const offer = clickerOffer(r, seed, at);
      if (!offer || offer.slot !== a) return null;
      r.slot = offer.slot;
      r.bonus++;
      if (offer.kind === "order") earn(r, (out.got = clickerOrder(r)));
      else r.boost = { k: offer.kind, until: at + (offer.kind === "rate" ? 30_000 : 15_000) * (clickerHas(r, "sales") ? 2 : 1) };
      break;
    }
    case "s":
      if (!int(a, 0, 1)) return null;
      clickerGuard(r, a === 1);
      break;
    case "o":
      if (r.guard) r.hot = true;
      break;
    case "f":
      if (r.hot) Object.assign(r, { hot: false, heat: 0, fans: (r.fans ?? 0) + 1 });
      break;
    default:
      return null;
  }
  out.goals = CLICKER_GOALS.flatMap(([k, n], i) => (!r.goals.includes(i) && clickerGoalValue(r, k) >= n ? [i] : []));
  r.goals.push(...out.goals);
  r.n++;
  return out;
}
