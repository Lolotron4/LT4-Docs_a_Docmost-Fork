// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Schrott & Schulden": auf dem Schrottplatz alte Geräte zerlegen und mit dem Geld Rechnungen und Kredit bezahlen.
//
// Eine Schicht läuft mit festen Schritten (SCRAP_HZ). Gespeichert werden nur die Schläge mit Zeitpunkt und Ort,
// Browser und Server rechnen daraus dieselbe Schicht aus. Darum hier nur Grundrechenarten und Math.sqrt,
// kein Math.random, Math.sin oder Math.pow (die runden je nach Browser verschieden).
import { arcadeRandom } from "./blocks";

export const SCRAP_W = 1000;
export const SCRAP_H = 600;
export const SCRAP_HZ = 30;
/** Feierabend, auch wenn noch Kraft übrig ist */
export const SCRAP_MAX_TICKS = 75 * SCRAP_HZ;
/** So viele Zahlen (drei je Schlag) passen in eine Schicht */
export const SCRAP_MAX_HITS = 6_000;
/** Ab so vielen Mahnungen kommt der Gerichtsvollzieher */
export const SCRAP_LATE = 3;

/** Geräte: Widerstand, Wert, Radius, Tempo, ab welcher Schrottqualität */
export const SCRAP_KINDS = [
  { id: "toaster", hp: 3, value: 3, r: 30, speed: 0, tier: 0 },
  { id: "radio", hp: 6, value: 6, r: 32, speed: 0, tier: 0 },
  { id: "monitor", hp: 24, value: 15, r: 40, speed: 0, tier: 1 },
  { id: "printer", hp: 18, value: 16, r: 36, speed: 70, tier: 1 },
  { id: "laptop", hp: 90, value: 40, r: 34, speed: 0, tier: 2 },
  { id: "slot", hp: 400, value: 95, r: 44, speed: 0, tier: 3 },
  { id: "vacuum", hp: 600, value: 150, r: 28, speed: 150, tier: 4 },
  { id: "rack", hp: 5_000, value: 480, r: 48, speed: 0, tier: 5 },
  { id: "safe", hp: 30_000, value: 1_500, r: 44, speed: 0, tier: 6 },
  { id: "atm", hp: 160_000, value: 5_000, r: 48, speed: 40, tier: 7 },
] as const;
export type ScrapKind = (typeof SCRAP_KINDS)[number]["id"];

/** Werkzeuge: Schaden, Schläge pro Sekunde, Reichweite, Kraft je Schlag, Preis, kritische Treffer */
export const SCRAP_TOOLS = [
  { id: "wrench", dmg: 1, rate: 3, reach: 42, energy: 1, price: 0, crit: 0.05 },
  { id: "sledge", dmg: 4, rate: 1.5, reach: 68, energy: 1.8, price: 150, crit: 0.05 },
  { id: "driver", dmg: 1.2, rate: 8, reach: 34, energy: 0.4, price: 1_500, crit: 0.2 },
  { id: "grinder", dmg: 2.6, rate: 7, reach: 52, energy: 0.55, price: 30_000, crit: 0.05 },
  { id: "ball", dmg: 24, rate: 1, reach: 130, energy: 2.6, price: 400_000, crit: 0.1 },
] as const;

/** Fertigkeiten für Geld, gelten bis zur Pleite. need = [Fertigkeit, Stufe], die vorher da sein muss */
export const SCRAP_SKILLS = [
  { id: "power", branch: 0, cost: 12, grow: 1.85, max: 20 },
  { id: "speed", branch: 0, cost: 35, grow: 2.2, max: 10, need: [0, 1] },
  { id: "reach", branch: 0, cost: 45, grow: 2.3, max: 8, need: [0, 2] },
  { id: "crit", branch: 0, cost: 150, grow: 2.3, max: 8, need: [1, 2] },
  { id: "zap", branch: 0, cost: 1500, grow: 3, max: 5, need: [3, 2] },
  { id: "energy", branch: 1, cost: 15, grow: 1.9, max: 14 },
  { id: "rest", branch: 1, cost: 80, grow: 2.5, max: 6, need: [5, 2] },
  { id: "coffee", branch: 1, cost: 250, grow: 3, max: 5, need: [5, 3] },
  { id: "count", branch: 2, cost: 20, grow: 2.1, max: 8 },
  { id: "tier", branch: 2, cost: 70, grow: 5.5, max: 7, need: [8, 1] },
  { id: "value", branch: 2, cost: 45, grow: 1.95, max: 20, need: [8, 1] },
  { id: "luck", branch: 2, cost: 300, grow: 2.6, max: 6, need: [10, 2] },
  { id: "crane", branch: 2, cost: 1500, grow: 3.4, max: 5, need: [9, 2] },
] as const satisfies readonly { id: string; branch: number; cost: number; grow: number; max: number; need?: readonly [number, number] }[];
export type ScrapSkill = (typeof SCRAP_SKILLS)[number]["id"];

/** Verbesserungen für Vertrauenspunkte, bleiben auch nach einer Pleite */
export const SCRAP_PERKS = [
  { id: "arm", cost: 3, max: 10 },
  { id: "lungs", cost: 3, max: 10 },
  { id: "nose", cost: 4, max: 10 },
  { id: "purse", cost: 2, max: 8 },
  { id: "advice", cost: 6, max: 5 },
  { id: "patience", cost: 8, max: 2 },
  { id: "course", cost: 6, max: 3 },
  { id: "deal", cost: 12, max: 4 },
] as const;
export type ScrapPerk = (typeof SCRAP_PERKS)[number]["id"];

/** Rechnungen: Anteil am üblichen Betrag. Pünktlich bezahlt gibt jede Art einen eigenen Bonus bis zur Pleite */
export const SCRAP_BILLS = [
  { id: "power", part: 1 },
  { id: "phone", part: 0.7 },
  { id: "rent", part: 1.4 },
  { id: "water", part: 0.8 },
  { id: "internet", part: 0.8 },
  { id: "gym", part: 0.7 },
  { id: "car", part: 1.3 },
  { id: "broadcast", part: 0.6 },
  { id: "dentist", part: 1.2 },
  { id: "streaming", part: 0.6 },
  { id: "insurance", part: 1 },
  { id: "tax", part: 1.8 },
] as const;
export type ScrapBillKind = (typeof SCRAP_BILLS)[number]["id"];

/** Seltene Fundstücke, bleiben für immer */
export const SCRAP_FINDS = ["floppy", "tube", "brick", "walkman", "cartridge", "chip", "punchcard", "modem", "clock", "dial", "calculator", "mouse"] as const;

export interface ScrapBill {
  /** laufende Nummer in diesem Anlauf */
  id: number;
  kind: number;
  amount: number;
  /** letzter Tag, an dem sie pünktlich bezahlt ist */
  due: number;
  late: number;
}
export interface ScrapReport {
  earned: number;
  smashed: number;
  golds: number;
  ticks: number;
  finds: number[];
  /** Mahnungen, vom Gerichtsvollzieher eingezogene Rechnungen, pleite */
  late: number;
  seized: number;
  broke: boolean;
}
export interface ScrapRun {
  /** Schritte bisher */
  n: number;
  /** Tage insgesamt und seit dem letzten Neuanfang, beginnend mit 1 */
  day: number;
  today: number;
  money: number;
  /** Kredit am Anfang und jetzt */
  full: number;
  loan: number;
  /** Zehntel des Kredits, für die es schon Vertrauenspunkte gab (in diesem Anlauf) */
  tenths: number;
  /** Rechnungen mal so viel */
  level: number;
  bills: ScrapBill[];
  /** Nummer und Tag der nächsten Rechnung */
  bill: number;
  billAt: number;
  skills: number[];
  tools: number[];
  tool: number;
  /** pünktlich bezahlte Rechnungen je Art */
  boni: number[];
  points: number;
  perks: number[];
  finds: number[];
  broke: number;
  /** laufende Schicht: Schläge als t, x, y hintereinander */
  shift: number[] | null;
  last: ScrapReport | null;
  /** insgesamt: verdient, bezahlt, zerlegt, beste Schicht */
  earned: number;
  paid: number;
  smashed: number;
  best: number;
}
/**
 * Schritt: s = Schicht beginnen, h = Schläge (t, x, y, t, x, y …), e = Schicht beenden nach t Schritten,
 * p = Rechnung mit Nummer a bezahlen, l = a Euro vom Kredit abzahlen, k = Fertigkeit, w = Werkzeug kaufen oder nehmen,
 * v = Vertrauenspunkte einsetzen, b = Insolvenz anmelden
 */
export type ScrapStep = ["s" | "b"] | ["h", number[]] | ["e" | "p" | "l" | "k" | "w" | "v", number];

const pow = (b: number, n: number) => {
  let x = 1;
  for (let i = 0; i < n; i++) x *= b;
  return x;
};
const skill = (r: ScrapRun, id: ScrapSkill) => r.skills[SCRAP_SKILLS.findIndex((s) => s.id === id)];
const perk = (r: ScrapRun, id: ScrapPerk) => r.perks[SCRAP_PERKS.findIndex((p) => p.id === id)];
const bonus = (r: ScrapRun, id: ScrapBillKind) => r.boni[SCRAP_BILLS.findIndex((b) => b.id === id)];

// --------------------------------------------------------------------- Haushalt

const FIRST_BILL = 30;
const BILL_GROW = 1.7;
const DAYS_TO_PAY = 3;
/** Zinsen und Gebühren je Mahnung */
export const SCRAP_FEE = 0.25;

/** Rechnung Nummer k: Art der Reihe nach gemischt, Betrag wächst */
function makeBill(r: ScrapRun, seed: number, k: number): ScrapBill {
  const rnd = arcadeRandom(seed + 31 + Math.floor(k / SCRAP_BILLS.length) * 977);
  const order = SCRAP_BILLS.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const kind = order[k % order.length];
  const amount = FIRST_BILL * pow(BILL_GROW, k) * SCRAP_BILLS[kind].part * r.level * (1 - 0.05 * perk(r, "advice"));
  return { id: k, kind, amount: Math.max(1, Math.round(amount)), due: r.today + DAYS_TO_PAY + perk(r, "patience"), late: 0 };
}
function billsUntilToday(r: ScrapRun, seed: number) {
  while (r.billAt <= r.today) {
    r.bills.push(makeBill(r, seed, r.bill));
    r.bill++;
    r.billAt += r.bill % 2 ? 1 : 2;
  }
}
/** Neuer Anlauf, am Anfang und nach jeder Pleite */
function begin(r: ScrapRun, seed: number) {
  const course = perk(r, "course");
  Object.assign(r, {
    today: 1, money: [0, 40, 100, 250, 600, 1_500, 4_000, 10_000, 25_000][perk(r, "purse")], loan: Math.round(r.full * (1 - 0.1 * perk(r, "deal"))), tenths: 0, bills: [], bill: 0, billAt: 1,
    skills: SCRAP_SKILLS.map((s) => (["power", "energy", "count"].includes(s.id) ? course : 0)), tools: course > 1 ? [0, 1] : [0], tool: course > 1 ? 1 : 0, boni: SCRAP_BILLS.map(() => 0), shift: null,
  });
  billsUntilToday(r, seed);
}
export function newScrapRun(seed: number, loan: number, level: number): ScrapRun {
  const r: ScrapRun = {
    n: 0, day: 1, today: 1, money: 0, full: loan, loan, tenths: 0, level, bills: [], bill: 0, billAt: 1, skills: [], tools: [], tool: 0, boni: [], points: 0,
    perks: SCRAP_PERKS.map(() => 0), finds: [], broke: 0, shift: null, last: null, earned: 0, paid: 0, smashed: 0, best: 0,
  };
  begin(r, seed);
  return r;
}
/** Preis der nächsten Stufe; null = ausgelernt */
export function scrapSkillCost(r: ScrapRun, i: number): number | null {
  const s = SCRAP_SKILLS[i];
  return r.skills[i] < s.max ? Math.round(s.cost * pow(s.grow, r.skills[i])) : null;
}
/** Fertigkeit, die vorher gelernt werden muss (null = keine mehr) */
export function scrapSkillNeed(r: ScrapRun, i: number): [number, number] | null {
  const s = SCRAP_SKILLS[i];
  return "need" in s && r.skills[s.need[0]] < s.need[1] ? [s.need[0], s.need[1]] : null;
}
export const scrapPerkCost = (r: ScrapRun, i: number): number | null => (r.perks[i] < SCRAP_PERKS[i].max ? SCRAP_PERKS[i].cost * (r.perks[i] + 1) : null);
/** Vertrauenspunkte für eine Rechnung */
export const scrapPoints = (b: ScrapBill) => (b.late ? 0 : (1 + Math.floor(b.id / 5)) * (SCRAP_BILLS[b.kind].id === "tax" ? 2 : 1));

export interface ScrapStats {
  dmg: number;
  reach: number;
  /** Schritte zwischen zwei Schlägen */
  gap: number;
  cost: number;
  energy: number;
  crit: number;
  value: number;
  count: number;
  tier: number;
  gold: number;
  zap: number;
  coffee: number;
  /** Schritte zwischen zwei Gewichten vom Kran, 0 = kein Kran */
  crane: number;
  find: number;
}
/** Alles zusammen: Werkzeug, Fertigkeiten, Boni, Verbesserungen, Fundstücke */
export function scrapStats(r: ScrapRun): ScrapStats {
  const tool = SCRAP_TOOLS[r.tool];
  const crane = skill(r, "crane");
  return {
    dmg: tool.dmg * pow(1.25, skill(r, "power")) * (1 + 0.05 * (bonus(r, "power") + bonus(r, "car"))) * (1 + 0.2 * perk(r, "arm")),
    reach: tool.reach * (1 + 0.09 * skill(r, "reach")) * (1 + 0.02 * bonus(r, "dentist")),
    gap: SCRAP_HZ / (tool.rate * (1 + 0.08 * skill(r, "speed")) * (1 + 0.02 * bonus(r, "gym"))),
    cost: tool.energy * (1 - 0.07 * skill(r, "rest")),
    energy: 60 + 9 * skill(r, "energy") + 3 * bonus(r, "water") + 6 * perk(r, "lungs"),
    crit: tool.crit + 0.05 * skill(r, "crit") + 0.01 * bonus(r, "phone"),
    value: pow(1.14, skill(r, "value")) * (1 + 0.04 * bonus(r, "internet")) * (1 + 0.15 * perk(r, "nose")) * (1 + 0.04 * r.finds.length),
    count: Math.min(40, 13 + 2 * skill(r, "count") + bonus(r, "rent")),
    tier: skill(r, "tier"),
    gold: 0.015 + 0.01 * skill(r, "luck") + 0.003 * bonus(r, "streaming"),
    zap: 0.08 * skill(r, "zap"),
    coffee: 0.025 * skill(r, "coffee"),
    crane: crane ? Math.round(SCRAP_HZ * (5.5 - 0.8 * crane)) : 0,
    find: 0.0025 * (1 + 0.15 * bonus(r, "insurance")),
  };
}

// --------------------------------------------------------------------- Schicht

export interface ScrapThing {
  id: number;
  kind: number;
  gold: boolean;
  hp: number;
  max: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Schritt des Erscheinens und des letzten Treffers */
  born: number;
  hit: number;
}
/** Für die Anzeige: Treffer, zerlegt, Blitz, Gewicht, Kaffee, Fundstück */
export interface ScrapFx {
  k: "hit" | "crit" | "pop" | "zap" | "drop" | "coffee" | "find" | "blast";
  x: number;
  y: number;
  /** Schaden, Betrag, Gerät oder Fundstück */
  v: number;
  gold?: boolean;
  kind?: number;
  /** Blitz: Ziel */
  to?: [number, number];
}
export interface ScrapWorld {
  t: number;
  stats: ScrapStats;
  energy: number;
  /** frühester Schritt für den nächsten Schlag */
  ready: number;
  over: boolean;
  things: ScrapThing[];
  /** Schritte, zu denen neue Geräte kommen */
  spawns: number[];
  ids: number;
  earned: number;
  smashed: number;
  golds: number;
  finds: number[];
  known: number[];
  rnd: (n: number) => number;
  /** seit dem letzten Leeren passiert */
  fx: ScrapFx[];
}
const chance = (w: ScrapWorld, p: number) => w.rnd(1_000_000) < p * 1_000_000;

function spawn(w: ScrapWorld) {
  const { tier } = w.stats;
  // Je besser der Schrott, desto seltener der alte Kram
  const weights = SCRAP_KINDS.map((k) => (k.tier > tier ? 0 : k.tier === tier ? 6 : k.tier === tier - 1 ? 5 : k.tier === tier - 2 ? 2 : 1));
  let pick = w.rnd(weights.reduce((a, b) => a + b, 0));
  const kind = weights.findIndex((x) => (pick -= x) < 0);
  const k = SCRAP_KINDS[kind];
  // Platz suchen, möglichst ohne Überschneidung
  let [x, y] = [0, 0];
  for (let i = 0; i < 12; i++) {
    x = 50 + w.rnd(SCRAP_W - 100);
    y = 105 + w.rnd(SCRAP_H - 160);
    if (!w.things.some((o) => near(o, x, y, (SCRAP_KINDS[o.kind].r + k.r) * 0.9))) break;
  }
  const gold = chance(w, w.stats.gold);
  w.things.push({ id: w.ids++, kind, gold, hp: k.hp, max: k.hp, x, y, vx: k.speed ? (w.rnd(2) ? k.speed : -k.speed) / SCRAP_HZ / 2 : 0, vy: 0, born: w.t, hit: -99 });
}
const near = (o: { x: number; y: number }, x: number, y: number, d: number) => (o.x - x) * (o.x - x) + (o.y - y) * (o.y - y) <= d * d;

/** Schicht des heutigen Tages; mit denselben Fertigkeiten bekommen alle Mitspielenden denselben Schrottplatz */
export function newScrapWorld(r: ScrapRun, seed: number): ScrapWorld {
  const stats = scrapStats(r);
  const w: ScrapWorld = {
    t: 0, stats, energy: stats.energy, ready: 0, over: false, things: [], spawns: [], ids: 0, earned: 0, smashed: 0, golds: 0, finds: [], known: r.finds, rnd: arcadeRandom(seed + r.day * 7919), fx: [],
  };
  for (let i = 0; i < stats.count; i++) spawn(w);
  return w;
}

function damage(w: ScrapWorld, o: ScrapThing, dmg: number, crit: boolean) {
  if (o.hp <= 0) return;
  o.hp -= dmg;
  o.hit = w.t;
  if (o.hp > 0) {
    w.fx.push({ k: crit ? "crit" : "hit", x: o.x, y: o.y, v: dmg });
    return;
  }
  const kind = SCRAP_KINDS[o.kind];
  // Der Spielautomat zahlt aus, was er will
  const luck = kind.id === "slot" ? [0.1, 0.5, 0.5, 1, 1, 4][w.rnd(6)] : 1;
  const got = kind.value * w.stats.value * (o.gold ? 8 : 1) * luck;
  w.earned += got;
  w.smashed++;
  if (o.gold) w.golds++;
  w.fx.push({ k: "pop", x: o.x, y: o.y, v: got, gold: o.gold, kind: o.kind });
  w.spawns.push(w.t + 20 + w.rnd(30));
  if (chance(w, w.stats.coffee)) {
    w.energy = Math.min(w.stats.energy, w.energy + 5);
    w.fx.push({ k: "coffee", x: o.x, y: o.y, v: 5 });
  }
  if (chance(w, w.stats.find)) {
    const open = SCRAP_FINDS.map((_, i) => i).filter((i) => !w.known.includes(i) && !w.finds.includes(i));
    if (open.length) {
      const i = open[w.rnd(open.length)];
      w.finds.push(i);
      w.fx.push({ k: "find", x: o.x, y: o.y, v: i });
    }
  }
  // Röhrenmonitore implodieren und beschädigen, was daneben steht
  if (kind.id === "monitor") {
    w.fx.push({ k: "blast", x: o.x, y: o.y, v: 115 });
    for (const p of w.things) if (p.hp > 0 && near(p, o.x, o.y, 115)) damage(w, p, w.stats.dmg * 1.5, false);
  }
}
/** Schlag jetzt an dieser Stelle; false = Werkzeug noch nicht wieder bereit */
export function scrapHit(w: ScrapWorld, x: number, y: number): boolean {
  if (w.over || w.t < w.ready) return false;
  const { stats } = w;
  w.ready = Math.max(w.ready, w.t - 1) + stats.gap;
  w.energy -= stats.cost;
  const hit = w.things.filter((o) => o.hp > 0 && near(o, x, y, stats.reach + SCRAP_KINDS[o.kind].r * 0.6));
  const crit = hit.length > 0 && chance(w, stats.crit);
  for (const o of hit) damage(w, o, stats.dmg * (crit ? 3 : 1), crit);
  if (hit.length && chance(w, stats.zap)) {
    let from: { x: number; y: number } = hit[0];
    const targets = w.things.filter((o) => o.hp > 0 && !hit.includes(o));
    for (let i = 0; i < 4 && targets.length; i++) {
      const [o] = targets.splice(w.rnd(targets.length), 1);
      w.fx.push({ k: "zap", x: from.x, y: from.y, v: 0, to: [o.x, o.y] });
      damage(w, o, stats.dmg * 2, false);
      from = o;
    }
  }
  // Drucker, Saugroboter und Geldautomaten laufen vor dem Schlag weg
  for (const o of w.things) {
    const { speed } = SCRAP_KINDS[o.kind];
    if (!speed || o.hp <= 0 || !near(o, x, y, 230)) continue;
    const [dx, dy] = [o.x - x, o.y - y];
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    o.vx = ((d < 1 ? 1 : dx / d) * speed) / SCRAP_HZ;
    o.vy = ((dy / d) * speed) / SCRAP_HZ;
  }
  if (w.energy <= 0) finish(w);
  return true;
}
function finish(w: ScrapWorld) {
  w.over = true;
  w.energy = Math.max(0, w.energy);
}
/** Ein Schritt der Uhr */
export function scrapTick(w: ScrapWorld) {
  if (w.over) return;
  w.t++;
  w.energy -= 1 / SCRAP_HZ;
  w.things = w.things.filter((o) => o.hp > 0);
  for (const o of w.things) {
    if (!o.vx && !o.vy) continue;
    const { r } = SCRAP_KINDS[o.kind];
    o.x += o.vx;
    o.y += o.vy;
    if (o.x < r || o.x > SCRAP_W - r) [o.x, o.vx] = [Math.min(SCRAP_W - r, Math.max(r, o.x)), -o.vx];
    if (o.y < r + 50 || o.y > SCRAP_H - r) [o.y, o.vy] = [Math.min(SCRAP_H - r, Math.max(r + 50, o.y)), -o.vy];
  }
  for (const due of w.spawns.filter((x) => x <= w.t)) {
    w.spawns.splice(w.spawns.indexOf(due), 1);
    spawn(w);
  }
  if (w.stats.crane && w.t % w.stats.crane === 0 && w.things.length) {
    const o = w.things[w.rnd(w.things.length)];
    const { x, y } = o;
    w.fx.push({ k: "drop", x, y, v: 100 });
    for (const p of w.things) if (near(p, x, y, 100)) damage(w, p, w.stats.dmg * 8, false);
  }
  if (w.energy <= 0 || w.t >= SCRAP_MAX_TICKS) finish(w);
}
/** Rechnet eine Schicht aus ihren Schlägen nach, höchstens bis zum Schritt until */
export function playScrap(r: ScrapRun, seed: number, hits: number[], until = SCRAP_MAX_TICKS): ScrapWorld {
  const w = newScrapWorld(r, seed);
  let i = 0;
  while (!w.over && w.t < until) {
    for (; i < hits.length && hits[i] <= w.t; i += 3) scrapHit(w, hits[i + 1], hits[i + 2]);
    w.fx.length = 0;
    if (!w.over) scrapTick(w);
  }
  // Schläge im letzten Schritt
  for (; !w.over && i < hits.length && hits[i] <= w.t; i += 3) scrapHit(w, hits[i + 1], hits[i + 2]);
  w.fx.length = 0;
  return w;
}

// -------------------------------------------------------------------- Schritte

const int = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** Feierabend: Geld einstecken, Tag vorbei, Mahnungen und neue Rechnungen */
function endShift(r: ScrapRun, seed: number, until: number) {
  const w = playScrap(r, seed, r.shift!, until);
  const report: ScrapReport = { earned: Math.round(w.earned), smashed: w.smashed, golds: w.golds, ticks: w.t, finds: w.finds, late: 0, seized: 0, broke: false };
  r.shift = null;
  r.money += report.earned;
  r.earned += report.earned;
  r.smashed += w.smashed;
  r.best = Math.max(r.best, report.earned);
  r.finds.push(...w.finds);
  r.day++;
  r.today++;
  for (const b of [...r.bills]) {
    if (r.today <= b.due) continue;
    b.late++;
    b.amount = Math.round(b.amount * (1 + SCRAP_FEE));
    report.late++;
    if (b.late < SCRAP_LATE) continue;
    if (r.money >= b.amount) {
      r.money -= b.amount;
      r.paid += b.amount;
      r.bills = r.bills.filter((x) => x !== b);
      report.seized++;
    } else report.broke = true;
  }
  if (report.broke) {
    r.broke++;
    begin(r, seed);
  } else billsUntilToday(r, seed);
  r.last = report;
}

/** Führt einen Schritt aus; false = geht nicht, dann hat sich nichts geändert */
export function scrapStep(r: ScrapRun, seed: number, step: ScrapStep): boolean {
  if (!Array.isArray(step) || r.loan <= 0) return false;
  const [kind, a] = step;
  // Während der Schicht geht nichts anderes
  if ((kind === "h" || kind === "e") !== !!r.shift) return false;
  switch (kind) {
    case "s":
      r.shift = [];
      break;
    case "h": {
      const hits = r.shift!;
      if (!Array.isArray(a) || !a.length || a.length % 3 || a.length > 900 || hits.length + a.length > SCRAP_MAX_HITS) return false;
      let t = hits.length ? hits[hits.length - 3] : 0;
      for (let i = 0; i < a.length; i += 3) {
        if (!int(a[i], t, SCRAP_MAX_TICKS) || !int(a[i + 1], 0, SCRAP_W) || !int(a[i + 2], 0, SCRAP_H)) return false;
        t = a[i];
      }
      r.shift = [...hits, ...a];
      break;
    }
    case "e":
      if (!int(a, 0, SCRAP_MAX_TICKS)) return false;
      endShift(r, seed, a);
      break;
    case "p": {
      const b = r.bills.find((x) => x.id === a);
      if (!b || r.money < b.amount) return false;
      r.money -= b.amount;
      r.paid += b.amount;
      r.points += scrapPoints(b);
      if (!b.late) r.boni[b.kind]++;
      r.bills = r.bills.filter((x) => x !== b);
      break;
    }
    case "l": {
      if (!int(a, 1, Math.min(r.money, r.loan))) return false;
      r.money -= a;
      r.loan -= a;
      r.paid += a;
      const tenths = Math.floor(((r.full - r.loan) * 10) / r.full) - Math.round(perk(r, "deal"));
      if (tenths > r.tenths) {
        r.points += 3 * (tenths - r.tenths);
        r.tenths = tenths;
      }
      break;
    }
    case "k": {
      if (!int(a, 0, SCRAP_SKILLS.length - 1) || scrapSkillNeed(r, a)) return false;
      const cost = scrapSkillCost(r, a);
      if (cost === null || r.money < cost) return false;
      r.money -= cost;
      r.skills[a]++;
      break;
    }
    case "w":
      if (!int(a, 0, SCRAP_TOOLS.length - 1)) return false;
      if (!r.tools.includes(a)) {
        if (r.money < SCRAP_TOOLS[a].price) return false;
        r.money -= SCRAP_TOOLS[a].price;
        r.tools.push(a);
      }
      r.tool = a;
      break;
    case "v": {
      const cost = int(a, 0, SCRAP_PERKS.length - 1) ? scrapPerkCost(r, a) : null;
      if (cost === null || r.points < cost) return false;
      r.points -= cost;
      r.perks[a as number]++;
      break;
    }
    case "b":
      r.broke++;
      r.day++;
      begin(r, seed);
      r.last = null;
      break;
    default:
      return false;
  }
  r.n++;
  return true;
}
