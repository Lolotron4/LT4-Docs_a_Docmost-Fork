// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Rotes Telefon": Strategiespiel im Kalten Krieg, USA gegen UdSSR. Eigene Regeln, kein Nachbau.
// Hier steht, was Server und Oberfläche beide brauchen: Weltkarte, Preise, Chancen und die Prüfung der Befehle.
// Der Ablauf der Runden liegt in apps/server/src/lt4/games/engines/redphone.ts.
//
// Seiten: 0 = USA, 1 = UdSSR. Kurs einer Region: +3 (fest bei den USA) bis -3 (fest bei der UdSSR).

export type PhoneContinent = "america" | "europe" | "orient" | "africa" | "asia";
export interface PhoneRegion {
  id: string;
  area: PhoneContinent;
  /** Ansehen, das die Region ihrem Verbündeten pro Runde bringt */
  v: number;
  /** bringt ihrem Verbündeten Geld: Öl oder Industrie */
  res?: "oil" | "industry";
  /** Kurs zu Beginn */
  c: number;
  /** Nachbarn; usa und sov sind die Heimatländer */
  near: string[];
}
const region = (id: string, area: PhoneContinent, v: number, c: number, near: string, res?: PhoneRegion["res"]): PhoneRegion => ({
  id, area, v, c, near: near.split(" "), ...(res ? { res } : {}),
});
export const PHONE_REGIONS: PhoneRegion[] = [
  region("can", "america", 2, 2, "usa", "industry"),
  region("mex", "america", 1, 1, "usa cam"),
  region("cuba", "america", 1, 0, "usa cam"),
  region("cam", "america", 1, 0, "mex cuba ven"),
  region("ven", "america", 1, 0, "cam bra chi", "oil"),
  region("bra", "america", 2, 0, "ven chi arg"),
  region("chi", "america", 1, 0, "ven bra arg"),
  region("arg", "america", 1, 0, "bra chi"),
  region("uk", "europe", 2, 2, "fra nor", "industry"),
  region("fra", "europe", 2, 2, "uk frg ibe ita", "industry"),
  region("frg", "europe", 3, 2, "fra gdr pol nor", "industry"),
  region("gdr", "europe", 2, -3, "frg pol", "industry"),
  region("pol", "europe", 2, -2, "gdr frg bal sov"),
  region("bal", "europe", 1, -2, "pol yug tur sov"),
  region("yug", "europe", 1, -1, "bal ita tur"),
  region("ita", "europe", 1, 1, "fra yug"),
  region("ibe", "europe", 1, 1, "fra alg"),
  region("nor", "europe", 1, 1, "uk frg sov"),
  region("tur", "europe", 1, 1, "bal yug irq irn sov"),
  region("egy", "orient", 1, 0, "alg eth irq"),
  region("irq", "orient", 1, -1, "egy tur irn sau", "oil"),
  region("irn", "orient", 1, 0, "irq tur afg pak sov", "oil"),
  region("sau", "orient", 2, 1, "irq", "oil"),
  region("afg", "orient", 1, 0, "irn pak sov"),
  region("alg", "africa", 1, 0, "egy ibe nig", "oil"),
  region("nig", "africa", 1, 0, "alg con", "oil"),
  region("eth", "africa", 1, -1, "egy con"),
  region("con", "africa", 1, 0, "nig eth ang"),
  region("ang", "africa", 1, 0, "con zaf"),
  region("zaf", "africa", 1, 1, "ang"),
  region("pak", "asia", 1, 0, "irn afg ind"),
  region("ind", "asia", 2, -1, "pak tha"),
  region("chn", "asia", 3, -2, "sov prk vie"),
  region("prk", "asia", 1, -3, "sov chn kor"),
  region("kor", "asia", 1, 1, "prk jpn"),
  region("jpn", "asia", 2, 2, "kor phi", "industry"),
  region("vie", "asia", 1, -1, "chn tha"),
  region("tha", "asia", 1, 0, "vie ind ino"),
  region("ino", "asia", 1, 0, "tha phi aus", "oil"),
  region("phi", "asia", 1, 1, "jpn ino"),
  region("aus", "asia", 1, 1, "ino"),
];
export const PHONE_AREAS: PhoneContinent[] = ["america", "europe", "orient", "africa", "asia"];
const HOME = ["usa", "sov"];
const at = new Map(PHONE_REGIONS.map((r, i) => [r.id, i]));
export const phoneRegion = (id: string): number => at.get(id) ?? -1;
/** Nummern der Nachbarregionen */
export const PHONE_NEAR: number[][] = PHONE_REGIONS.map((r) => r.near.map(phoneRegion).filter((i) => i >= 0));
/** Grenzt Region i an das Heimatland der Seite? */
export const phoneBorders = (i: number, side: number): boolean => PHONE_REGIONS[i].near.includes(HOME[side]);

export type PhoneOrderKind = "talk" | "aid" | "coup" | "base" | "war" | "arms" | "space" | "spy" | "phone";
/** Preis in Millionen und Wirkung auf die Spannung; r = braucht eine Region */
export const PHONE_ORDERS: Record<PhoneOrderKind, { cost: number; ten: number; r: boolean }> = {
  talk: { cost: 3, ten: 0, r: true },
  aid: { cost: 5, ten: 0, r: true },
  coup: { cost: 3, ten: 7, r: true },
  base: { cost: 3, ten: 5, r: true },
  war: { cost: 5, ten: 13, r: true },
  arms: { cost: 3, ten: 5, r: false },
  space: { cost: 3, ten: 0, r: false },
  spy: { cost: 2, ten: 0, r: false },
  phone: { cost: 1, ten: -6, r: false },
};
export const PHONE_KINDS = Object.keys(PHONE_ORDERS) as PhoneOrderKind[];
export const PHONE_MAX_ORDERS = 4;
export const PHONE_MAX_BASES = 3;
/** Ein Stützpunkt direkt vor der Haustür des Gegners macht ihn besonders nervös */
export const PHONE_BORDER_TENSION = 12;
/** Ab dieser Spannung kommt es zur Krise */
export const PHONE_CRISIS = 70;
/** So viel steigt die Spannung von allein pro Runde; kurze Partien heizen sich schneller auf */
export const phoneDrift = (rounds: number): number => Math.round(55 / rounds);
/** So viel Geld lässt sich höchstens in die nächste Runde mitnehmen */
export const PHONE_SPARE = 6;

export interface PhoneOrder {
  t: PhoneOrderKind;
  /** Nummer der Region */
  r?: number;
}
/** Öffentlicher Teil des Spielstands, den die Regeln unten brauchen. Paare sind immer [USA, UdSSR]. */
export interface PhoneWorld {
  c: number[];
  /** Stützpunkte je Region */
  b: [number, number][];
  money: [number, number];
  ars: [number, number];
  space: [number, number];
  ten: number;
  /** Brennpunkte: zählen in dieser Runde dreifach */
  hot: number[];
  year: number;
  ev: string | null;
}

/** Schritte im Weltraumprogramm: Ansehen für die erste und die zweite Seite, need = Aufträge bis dahin (zusammengezählt) */
export const PHONE_SPACE = [
  { id: "satellite", first: 8, second: 3, need: 1 },
  { id: "animal", first: 6, second: 2, need: 2 },
  { id: "orbit", first: 12, second: 5, need: 4 },
  { id: "walk", first: 8, second: 3, need: 5 },
  { id: "moon", first: 24, second: 8, need: 8 },
  { id: "station", first: 14, second: 6, need: 10 },
  { id: "shuttle", first: 14, second: 6, need: 12 },
];
export const phoneSpaceStep = (n: number) => PHONE_SPACE.filter((x) => x.need <= n).length;

const sgn = (side: number) => (side === 0 ? 1 : -1);
/** Kurs aus Sicht einer Seite: +3 = fest bei ihr, -3 = fest beim Gegner */
export const phoneLean = (w: Pick<PhoneWorld, "c">, i: number, side: number): number => w.c[i] * sgn(side) || 0;
/** Verbündet ab Kurs 2 */
export const phoneAlly = (w: Pick<PhoneWorld, "c">, i: number, side: number): boolean => phoneLean(w, i, side) >= 2;

/** Raketen, die im Ernstfall zählen: Arsenal und Stützpunkte vor der Haustür des Gegners */
export const phoneStrike = (w: Pick<PhoneWorld, "ars" | "b">, side: number): number =>
  w.ars[side] + PHONE_REGIONS.filter((_, i) => w.b[i][side] > 0 && phoneBorders(i, 1 - side)).length;

export const phoneBases = (w: Pick<PhoneWorld, "b">, side: number): number => w.b.reduce((n, x) => n + x[side], 0);
export function phoneIncome(w: Pick<PhoneWorld, "c" | "b" | "ev" | "year">, side: number) {
  // Die Planwirtschaft startet stark und kommt später ins Stocken
  const home = side === 0 ? 6 : w.year < 1960 ? 12 : w.year < 1970 ? 10 : w.year < 1980 ? 8 : 7;
  let allies = 0;
  PHONE_REGIONS.forEach((r, i) => {
    if (r.res && phoneAlly(w, i, side)) allies += w.ev === "oil" && r.res === "oil" ? 3 : 1;
  });
  const upkeep = Math.floor(phoneBases(w, side) / 3);
  return { home, allies, upkeep, total: home + allies - upkeep };
}

/** Ansehen, das eine Seite in dieser Runde aus der Weltkarte bekommt */
export function phoneScore(w: Pick<PhoneWorld, "c" | "hot">, side: number) {
  let regions = 0;
  let hot = 0;
  PHONE_REGIONS.forEach((r, i) => {
    if (!phoneAlly(w, i, side)) return;
    regions += r.v;
    if (w.hot.includes(i)) hot += r.v * 2;
  });
  const areas = PHONE_AREAS.filter((a) => {
    const n = [0, 1].map((s) => PHONE_REGIONS.filter((r, i) => r.area === a && phoneAlly(w, i, s)).length);
    return n[side] > n[1 - side] && n[side] * 2 >= PHONE_REGIONS.filter((r) => r.area === a).length;
  });
  return { regions, hot, areas, total: regions + hot + areas.length * 4 };
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** Aussicht einer Geheimoperation in Prozent. Spionageabwehr des Gegners sieht man vorher nicht. */
export function phoneCoupChance(w: PhoneWorld, i: number, side: number): number {
  const friends = PHONE_NEAR[i].filter((n) => phoneAlly(w, n, side)).length + (phoneBorders(i, side) ? 1 : 0);
  const firm = Math.max(0, -phoneLean(w, i, side));
  return clamp(55 + friends * 8 - firm * 7 - w.b[i][1 - side] * 12, 10, 85);
}
/** Kann die Seite in dieser Region einen Stellvertreterkrieg führen? Es braucht eine Grenze zum eigenen Lager. */
export const phoneReach = (w: PhoneWorld, i: number, side: number): boolean =>
  w.b[i][side] > 0 || phoneBorders(i, side) || PHONE_NEAR[i].some((n) => w.b[n][side] > 0);
export function phoneWarChance(w: PhoneWorld, i: number, side: number): number {
  const own = w.b[i][side] * 2 + PHONE_NEAR[i].reduce((n, x) => n + w.b[x][side], 0) + (phoneBorders(i, side) ? 2 : 0);
  const other = w.b[i][1 - side] * 2 + PHONE_NEAR[i].reduce((n, x) => n + w.b[x][1 - side], 0) + (phoneBorders(i, 1 - side) ? 2 : 0);
  return clamp(50 + own * 9 - other * 9 - Math.max(0, -phoneLean(w, i, side)) * 5, 5, 90);
}

/** Warum ein Befehl nicht geht (Übersetzungsschlüssel) oder null. Geld und Anzahl prüft phonePlanProblem. */
export function phoneOrderProblem(w: PhoneWorld, side: number, o: PhoneOrder): string | null {
  const def = PHONE_KINDS.includes(o?.t) ? PHONE_ORDERS[o.t] : undefined;
  if (!def) return "This move is not allowed";
  if (!def.r) {
    if (o.r !== undefined) return "This move is not allowed";
    if (o.t === "space" && w.space[side] >= PHONE_SPACE[PHONE_SPACE.length - 1].need) return "The space program is complete";
    return null;
  }
  const i = o.r;
  if (typeof i !== "number" || !Number.isInteger(i) || i < 0 || i >= PHONE_REGIONS.length) return "Choose a region";
  const lean = phoneLean(w, i, side);
  const guarded = w.b[i][1 - side] > 0;
  if (o.t === "talk" || o.t === "aid") {
    if (lean >= 3) return "This region is already firmly on your side";
    if (guarded) return "An enemy base blocks talks and aid here";
    if (o.t === "talk" && lean <= -2) return "Allies of the enemy refuse talks";
    if (o.t === "aid" && lean < 0) return "Regions leaning towards the enemy do not accept aid";
  }
  if (o.t === "coup" && lean > 0) return "This region is already leaning towards you";
  if (o.t === "base") {
    if (lean < 1) return "Bases need a region that leans towards you";
    if (w.b[i][side] >= PHONE_MAX_BASES) return "No more bases fit here";
  }
  if (o.t === "war") {
    if (lean >= 2) return "This region is already your ally";
    if (!phoneReach(w, i, side)) return "You need a base next to it or a common border";
  }
  return null;
}
export const phoneCost = (w: Pick<PhoneWorld, "ev">, o: PhoneOrder): number => PHONE_ORDERS[o.t].cost + (o.t === "arms" && w.ev === "peace" ? 2 : 0) - (o.t === "space" && w.ev === "race" ? 1 : 0);
export function phonePlanProblem(w: PhoneWorld, side: number, plan: PhoneOrder[]): string | null {
  if (!Array.isArray(plan) || plan.length > PHONE_MAX_ORDERS) return "Too many orders";
  const seen = new Set<string>();
  for (const o of plan) {
    const bad = phoneOrderProblem(w, side, o);
    if (bad) return bad;
    const key = `${o.t}:${o.r}`;
    if (seen.has(key)) return "Each order only once per round";
    seen.add(key);
  }
  if (plan.reduce((n, o) => n + phoneCost(w, o), 0) > w.money[side]) return "Not enough money";
  return null;
}
/** Zusätzliche Spannung durch einen Befehl */
export const phoneTension = (o: PhoneOrder, side: number): number =>
  o.t === "base" && phoneBorders(o.r!, 1 - side) ? PHONE_BORDER_TENSION : PHONE_ORDERS[o.t].ten;

// ------------------------------------------------------------- Krise

export type PhoneStance = "yield" | "firm" | "push";
export const PHONE_STANCES: PhoneStance[] = ["yield", "firm", "push"];
export const PHONE_STAGES = 3;
/** Ansehen, das in Stufe 1–3 auf dem Spiel steht */
export const phoneStake = (stage: number, push: boolean): { win: number; lose: number } => ({ win: (push ? 14 : 9) + stage * 3, lose: 4 + stage * 3 });
/** Kriegsgefahr in Prozent, wenn niemand nachgibt */
export const phoneWarRisk = (stage: number, pushes: number): number => (pushes === 2 ? 100 : pushes === 1 ? 20 + stage * 10 : 3 + stage * 4);

// ------------------------------------------------------------- Ernstfall

export interface PhoneSite {
  id: string;
  /** Lage auf der Karte (1000 × 484) */
  x: number;
  y: number;
  /** Einwohner in Millionen, 0 = Raketenbasis */
  pop: number;
}
const site = (id: string, x: number, y: number, pop = 0): PhoneSite => ({ id, x, y, pop });
/** Je Seite acht Städte (zusammen 40 Millionen) und vier Raketenbasen */
export const PHONE_SITES: [PhoneSite[], PhoneSite[]] = [
  [
    site("newyork", 263.9, 206.4, 10), site("losangeles", 141.1, 227.1, 7), site("chicago", 226.1, 202.5, 6), site("washington", 255.6, 212.2, 5),
    site("houston", 204.4, 239.1, 4), site("sanfrancisco", 129.4, 215.6, 3), site("miami", 246.7, 250.2, 3), site("seattle", 129.7, 182.9, 2),
    site("silo1", 188.9, 183.2), site("silo2", 161.1, 190.3), site("silo3", 180.6, 203.8), site("silo4", 211.1, 218),
  ],
  [
    site("moscow", 573.9, 150.9, 10), site("leningrad", 553.6, 131.6, 7), site("kiev", 554.2, 172.4, 6), site("tashkent", 661.7, 204.5, 5),
    site("sverdlovsk", 637.8, 146, 4), site("novosibirsk", 699.7, 153.9, 3), site("minsk", 545.8, 158.5, 3), site("vladivostok", 835.8, 198.5, 2),
    site("silo1", 590, 122), site("silo2", 636.1, 170.1), site("silo3", 727.8, 135), site("silo4", 783.3, 166.2),
  ],
];
export const PHONE_WAVES = 4;
/** Abfangraketen je Welle und ihre Trefferquote in Prozent */
export const PHONE_SHIELDS = 5;
export const PHONE_SHIELD_HIT = 70;
/** Raketen je Welle: zwei pro Basis, dazu U-Boote und der Vorsprung aus dem Kalten Krieg */
export const phoneLaunches = (silos: boolean[], extra: number): number => silos.filter(Boolean).length * 2 + 2 + extra;
