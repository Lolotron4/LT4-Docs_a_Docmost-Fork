// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Rechenregeln für "Hardware-Tycoon", die Server (Quartalsabrechnung) und Browser (Vorschau im Entwurf) brauchen.
// Zeit t ist ein Jahr mit Bruchteil: 1983.25 = zweites Quartal 1983.
import {
  Curve, TYCOON_BOUGHT, TYCOON_BUILDINGS, TYCOON_CAT_IDS, TYCOON_CATS, TYCOON_EVENTS, TYCOON_FITS, TYCOON_GENRES, TYCOON_LINES, TYCOON_PLATFORMS, TYCOON_RIVALS, TYCOON_SCALE, TYCOON_SEGMENTS, TYCOON_SOFTWARE, TYCOON_SYSTEMS, TycoonBuilding, TycoonCat, TycoonCategory, TycoonLine,
} from "./tycoon-data";
import { firmExtra, levelEffect, regionReach, sizeFactor, staffSkill, TYCOON_JOINT_RATE, TycoonPerson, TycoonReview } from "./tycoon-extra";

export * from "./tycoon-data";
export * from "./tycoon-extra";

/** Bauteil: Stufe der Technik-Reihe oder Kennung einer eigenen oder bei der Konkurrenz gekauften Komponente */
export type TycoonPart = number | string;
export interface TycoonDesign {
  name: string;
  cat: TycoonCat;
  color: string;
  parts: Partial<Record<TycoonLine, TycoonPart>>;
  /** Entwicklungspunkte: Leistung, Design, Qualität, Software */
  focus: number[];
  /** Wie weit eine Komponente ausgereizt ist, bei Chips der Takt: 1 sparsam … 5 am Limit */
  clock: number;
  price: number;
  /** Software und Spiele: Richtung aus TYCOON_GENRES */
  genre?: number;
  /** Geräte und Betriebssysteme: Wer Programme dafür anbieten darf. Fehlt es (ältere Spielstände), gelten Lizenzen */
  platform?: TycoonPlatform;
  /** Programme und Betriebssysteme: Nummern aus TYCOON_SYSTEMS, für die es sie gibt. Fehlt es (ältere Spielstände), laufen sie überall */
  on?: number[];
  /** Fortsetzung (neuer Teil) oder neue Fassung, prev = Kennung des Vorgängers */
  follow?: "sequel" | "version";
  prev?: string;
}
/** 0 geschlossen (nur eigene Programme), 1 Lizenzen (andere zahlen), 2 offen für alle */
export type TycoonPlatform = 0 | 1 | 2;
/** Sonderedition, q = Quartal der Vorstellung */
export interface TycoonSpecial {
  name: string;
  color: string;
  q: number;
}
export interface TycoonProduct extends TycoonDesign {
  id: string;
  /** Technikstand als Jahr */
  tech: number;
  /** Anteil defekter Geräte */
  defect: number;
  /** Werbung zum Start 0–2 */
  launch: number;
  /** Quartal der Veröffentlichung */
  since: number;
  sold: number;
  earned: number;
  units: number;
  /** Komponenten: im letzten Quartal an Gerätehersteller geliefert */
  supplied?: number;
  /** Quartal der letzten Werbekampagne nach dem Start */
  promo?: number;
  /** weitere Farben neben der ersten */
  colors?: string[];
  /** letzte Sonderedition */
  special?: TycoonSpecial;
  /** Vorfreude dank Vorgänger */
  hype?: number;
  /** Geräte im Umlauf, nur bei Plattformen */
  live?: number;
  /** Programme und Betriebssysteme: Zahl der Updates und der Patches seit dem letzten Update */
  ver?: [number, number];
  /** Spiele: Erweiterungen */
  dlcs?: TycoonDlc[];
  /** Testbericht zum Verkaufsstart */
  review?: TycoonReview;
  /** Geräte und Komponenten: feste Menge pro Quartal; fehlt = Fertigung nach Bedarf */
  plan?: number;
  /** auf Lager */
  stock?: number;
  /** letztes Quartal: Nachfrage, die mangels Ware leer ausging */
  missed?: number;
  /** im Archiv: war schon im Handel */
  out?: boolean;
}
/** Erweiterung für ein Spiel; Preis 0 = geschenkt */
export interface TycoonDlc {
  name: string;
  price: number;
  /** Quartal der Veröffentlichung */
  q: number;
  sold: number;
  earned: number;
}
/** Komponente, die in Geräte passt */
export interface TycoonChip {
  id: string;
  cat: TycoonCat;
  tech: number;
  /** fehlt bei gekauften und in älteren Spielständen: Mängel wie bei einem Standardteil */
  defect?: number;
  name?: string;
  ver?: [number, number];
  /** Betriebssysteme: Prozessorfamilien; fehlt = alle */
  on?: number[];
  /** Zukauf: Nummer der Lieferfirma in TYCOON_RIVALS, ab TYCOON_PLAYERS eine gespielte Firma */
  from?: number;
  /** Zukauf: Preis im Vergleich zum Standardteil auf demselben Stand */
  rate?: number;
  /** archiviert: steckt weiter in alten Geräten, steht für neue aber nicht mehr zur Wahl */
  off?: boolean;
}
/** Was für Kosten und Technikstand über die eigene Firma bekannt sein muss */
export interface TycoonOwn {
  brand: number;
  factory: number;
  studio: number;
  service: number;
  ads: number;
  exp: Partial<Record<TycoonCat, number>>;
  /** fertige eigene und zugekaufte Komponenten */
  chips: TycoonChip[];
  /** Menschen, die der Firma treu sind; fehlt in älteren Spielständen */
  fans?: number;
  /** Umsatz der letzten vier Quartale */
  revenues?: number[];
  staff?: TycoonPerson[];
  /** fehlt in älteren Spielständen: überall */
  regions?: number[];
  /** für die Zahl der eigenen Programme */
  products?: { cat: TycoonCat; on?: number[] }[];
  open?: { cat: TycoonCat; on?: number[] }[];
}

export const tycoonTime = (q: number) => q / 4;
export function curveAt(c: Curve, t: number, log = false): number {
  if (t <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) {
    if (t > c[i][0]) continue;
    const [[x0, y0], [x1, y1]] = [c[i - 1], c[i]];
    const k = (t - x0) / (x1 - x0);
    return log ? y0 * Math.pow(y1 / y0, k) : y0 + (y1 - y0) * k;
  }
  return c[c.length - 1][1];
}
export const tycoonCat = (cat: TycoonCat): TycoonCategory => TYCOON_CATS[cat];
export const tycoonScale = (t: number) => curveAt(TYCOON_SCALE, t, true);
export const tycoonPrice = (cat: TycoonCat, t: number) => curveAt(tycoonCat(cat).price, t);
export const tycoonParts = (cat: TycoonCat) => Object.entries(tycoonCat(cat).parts) as [TycoonLine, number][];

/** Zwei bis drei zählende Stellen, damit keine krummen Beträge entstehen */
export function niceMoney(n: number): number {
  if (n < 100) return Math.round(n);
  const k = Math.pow(10, Math.floor(Math.log10(n)) - 2);
  return Math.round(n / k) * k;
}

// ---------------------------------------------------------------- Technik

/** Neueste Stufe, die zum Zeitpunkt t üblich ist */
export function usualLevel(line: TycoonLine, t: number): number {
  const l = TYCOON_LINES[line];
  let k = 0;
  while (k + 1 < l.length && l[k + 1][0] <= t) k++;
  return k;
}
/** So viele Jahre nach dem Üblichen gibt es eine Technik als Standardteil ohne eigene Forschung */
export const TYCOON_FREE_AFTER = 3;
/** Höchste nutzbare Stufe */
export function bestLevel(line: TycoonLine, t: number, tech: Partial<Record<TycoonLine, number>>): number {
  if (TYCOON_BOUGHT.includes(line)) return usualLevel(line, t);
  return Math.max(tech[line] ?? 0, usualLevel(line, t - TYCOON_FREE_AFTER));
}
export const isSoftware = (cat: TycoonCat) => TYCOON_SOFTWARE.includes(cat);
export const isPlatform = (cat: TycoonCat) => TYCOON_PLATFORMS[cat] !== undefined;
/** Was sich als Quelltext verschenken lässt */
export const canOpenSource = (cat: TycoonCat) => isSoftware(cat) || cat === "os";
/** Worauf die Kundschaft achtet, bei Software je nach Richtung */
export const wantsOf = (d: { cat: TycoonCat; genre?: number }) => TYCOON_GENRES[d.cat]?.[d.genre ?? 0]?.wants ?? tycoonCat(d.cat).wants;
/** Alles, was kein fertiges Gerät ist: Komponenten, Software und Spiele */
export const isComponent = (cat: TycoonCat) => !!tycoonCat(cat).component;
/** Eigene Komponenten passen anstelle der Standardteile, aber nur in Geräte und nicht ineinander */
export const chipFor = (line: TycoonLine, cat: TycoonCat): TycoonCat | null => (isComponent(cat) ? null : (TYCOON_FITS[line] ?? null));
/** Einzelverkauf: Der Markt muss da sein und die eigene Forschung weit genug */
export function sellable(cat: TycoonCat, t: number, tech: Partial<Record<TycoonLine, number>>): boolean {
  const c = tycoonCat(cat);
  return t >= c.from && (!c.sell || (tech[c.sell.line] ?? 0) >= c.sell.level);
}
/** Eine eigene Komponente kostet so viel vom Preis eines Standardteils auf demselben Stand */
const OWN_RATE = 0.6;
/** Zukauf bei einer gespielten Firma: Nummer der Firma + TYCOON_PLAYERS */
export const TYCOON_PLAYERS = 1000;
interface Maker {
  i: number;
  products: { id?: string; name: string; cat: TycoonCat; tech?: number; price?: number; defect?: number; on?: number[] }[];
}
/** Gespielte Firmen als Lieferanten für die Firma mine */
export const playerMakers = (firms: { bust?: boolean; products: Maker["products"] }[], mine: number): Maker[] => firms.flatMap((f, i) => (i === mine || f.bust ? [] : [{ i: TYCOON_PLAYERS + i, products: f.products }]));
/** Preis im Vergleich zum Standardteil: Teure Marken nehmen mehr, bei gespielten Firmen zählt ihr Verkaufspreis */
const makerRate = (i: number, p: Maker["products"][number], t: number) =>
  Math.round(90 * (i < TYCOON_PLAYERS ? Math.pow(TYCOON_RIVALS[i].price, 0.4) : Math.max(0.6, Math.min(2.5, Math.pow((p.price ?? 1) / (tycoonPrice(p.cat, t) * Math.exp(0.16 * (p.tech! - usualTech(p.cat, t)))), 0.8))))) / 100;
/** Was andere an Komponenten verkaufen, passt auch in eigene Geräte */
export const supplierOffers = (makers: Maker[], t: number): TycoonChip[] =>
  makers.flatMap((r) =>
    r.products.flatMap((p) =>
      isComponent(p.cat) && !isSoftware(p.cat) && p.tech !== undefined
        ? [{ id: r.i < TYCOON_PLAYERS ? `r${r.i}-${p.name}` : `f${r.i - TYCOON_PLAYERS}-${p.id}`, cat: p.cat, tech: Math.round(p.tech * 100) / 100, name: p.name, from: r.i, rate: makerRate(r.i, p, t), ...(p.defect === undefined ? {} : { defect: p.defect }), ...(p.on ? { on: p.on } : {}) }]
        : [],
    ),
  );
/** Eigene Firma samt allem, was gerade zugekauft werden kann */
export function withSuppliers<T extends TycoonOwn>(own: T, makers: Maker[], t: number): T {
  return { ...own, chips: [...own.chips, ...supplierOffers(makers, t).filter((x) => !own.chips.some((c) => c.id === x.id))] };
}
/** Geräte, Komponenten und Software haben getrennte Entwicklungsplätze */
export type TycoonTeam = "device" | "component" | "software";
export const teamOf = (cat: TycoonCat): TycoonTeam => (isSoftware(cat) ? "software" : isComponent(cat) ? "component" : "device");
export const placesOf = (team: TycoonTeam, studio: number) => studio + (team === "component" ? 1 : 0);
/** Laufende Portierung. Ohne Art (ältere Spielstände) ist es ein Programm */
export interface TycoonPort {
  id: string;
  cat?: TycoonCat;
  to: number;
  left: number;
  total: number;
}
/** Laufende Arbeit an etwas Fertigem */
export interface TycoonWork {
  id: string;
  cat: TycoonCat;
  kind: "patch" | "update" | "dlc";
  left: number;
  total: number;
  /** Erweiterung */
  name?: string;
  price?: number;
}
/** Belegte Plätze: Entwicklungen, Portierungen, Updates und Erweiterungen */
export const busyPlaces = (f: { dev: { cat: TycoonCat }[]; ports?: TycoonPort[]; works?: TycoonWork[] }, team: TycoonTeam) =>
  [...f.dev.map((d) => d.cat), ...(f.ports ?? []).map((p) => p.cat ?? "software"), ...(f.works ?? []).map((w) => w.cat)].filter((c) => teamOf(c) === team).length;
export const TYCOON_AHEAD = 4;
/** Forschung an der Stufe: Kosten und Dauer, null = zu weit in der Zukunft */
export function researchOf(line: TycoonLine, level: number, t: number, lab: number, own: TycoonOwn): { cost: number; time: number } | null {
  const l = TYCOON_LINES[line][level];
  if (!l || l[0] - t > TYCOON_AHEAD) return null;
  const ahead = Math.max(0, l[0] - t);
  const late = Math.max(0, t - l[0]);
  return {
    cost: niceMoney(14_000 * tycoonScale(t) * (1 + 0.45 * ahead) * Math.max(0.4, 1 - 0.2 * late) * sizeFactor(own, t) * (1 - 0.07 * staffSkill(own, 3))),
    time: Math.max(1, Math.round((3 + ahead * 1.2 - Math.min(1, late)) * (1.1 - 0.1 * Math.min(8, levelEffect(lab))))),
  };
}
/** Was der Abbruch einer Forschung zurückbringt: die Hälfte vom Geld für den noch offenen Teil. Ältere Spielstände kennen die Kosten nicht, dort zählt der heutige Preis. */
export function researchRefund(j: { line: TycoonLine; level: number; left: number; total: number; joint?: number; cost?: number }, t: number, lab: number, own: TycoonOwn): number {
  const cost = j.cost ?? (researchOf(j.line, j.level, t, lab, own)?.cost ?? 0) * (j.joint === undefined ? 1 : TYCOON_JOINT_RATE);
  return Math.round(0.5 * cost * Math.min(1, j.left / j.total));
}
/** Üblicher Technikstand einer Geräteart als Jahr */
export const usualTech = (cat: TycoonCat, t: number) => tycoonParts(cat).reduce((a, [l, w]) => a + w * TYCOON_LINES[l][usualLevel(l, t)][0], 0);

/** Bauteile, die zu einem Technikstand passen. Von Geräten der Konkurrenz ist nur der Stand bekannt, nicht der Entwurf. */
export function partsAt(cat: TycoonCat, tech: number): [TycoonLine, number][] {
  let t = 1970;
  while (t < 2040 && usualTech(cat, t + 0.25) <= tech + 0.05) t += 0.25;
  return tycoonParts(cat).map(([l]) => [l, usualLevel(l, t)]);
}

/** Womit sich eine Komponente vergleichen lässt: das beste Standardteil, das sie erreicht. In Handys zählt die mobile Reihe. */
export function specOf(cat: TycoonCat, tech: number, line?: TycoonLine): string {
  const l = line ?? (Object.keys(TYCOON_FITS) as TycoonLine[]).find((x) => TYCOON_FITS[x] === cat)!;
  const levels = TYCOON_LINES[l] as [number, string][];
  return (levels.filter(([year]) => year <= tech + 0.01).pop() ?? levels[0])[1];
}

/** Bauteil in einem Gerät der Konkurrenz, das eine andere Firma liefert */
export interface TycoonSupply {
  cat: TycoonCat;
  name: string;
  /** Lieferfirma wie in der Rangliste: f0… gespielt, r0… Konkurrenz */
  by: string;
  /** Produkt der gespielten Firma */
  id?: string;
  /** Stückpreis im Einkauf; bei gespielten Firmen zählt ihr aktueller Preis */
  price: number;
  /** so viel höher ist der Technikstand des Geräts dadurch */
  gain: number;
}
/** Großkunden zahlen weniger als der Laden */
export const TYCOON_BULK = 0.7;
/** Mehr als das 1,6-Fache des Üblichen zahlt niemand, für bessere Technik etwas mehr */
export const supplyLimit = (cat: TycoonCat, lead: number, t: number) => tycoonPrice(cat, t) * (1.6 + 0.15 * Math.max(0, Math.min(4, lead)));
/** Lohnt sich das Teil? Vorsprung in Jahren gegenüber dem eigenen, Mängel und Preis abgezogen; null = nein */
export function supplyScore(chip: { cat: TycoonCat; tech: number; price: number; defect?: number }, base: number, t: number): number | null {
  if (chip.tech < base + 0.3 || chip.price > supplyLimit(chip.cat, chip.tech - usualTech(chip.cat, t), t)) return null;
  const score = Math.min(4, chip.tech - base) - 1.2 * Math.log(chip.price / tycoonPrice(chip.cat, t)) - 15 * Math.max(0, (chip.defect ?? 0.03) - 0.03);
  return score > 0 ? score : null;
}

/** Fehlt ein Teil (Geräte aus älteren Spielständen), zählt das Übliche */
const partYear = (line: TycoonLine, p: TycoonPart | undefined, own: TycoonOwn, t: number): number =>
  (typeof p === "string" ? own.chips.find((c) => c.id === p)?.tech : p === undefined ? undefined : TYCOON_LINES[line][p][0]) ?? TYCOON_LINES[line][usualLevel(line, t)][0];
/** Mängel eigener Komponenten übertragen sich auf das Gerät: 1 = wie ein Standardteil */
export const partFaults = (d: Pick<TycoonDesign, "cat" | "parts">, own: TycoonOwn) =>
  tycoonParts(d.cat).reduce((a, [l, w]) => {
    const p = d.parts[l];
    const defect = typeof p === "string" ? own.chips.find((c) => c.id === p)?.defect : undefined;
    return defect === undefined ? a : a + 0.6 * w * Math.min(4, defect / 0.03 - 1);
  }, 1);

export interface TycoonRating {
  tech: number;
  defect: number;
  /** Jahr je Bauteil, zum Beispiel für Hinweise auf Engpässe */
  years: Partial<Record<TycoonLine, number>>;
  dev: number;
  time: number;
}
/** Systeme, für die sich ein Programm zum Zeitpunkt t machen lässt */
export const systemsFor = (cat: TycoonCat, t: number): number[] => TYCOON_SYSTEMS.flatMap((x, i) => (x.share[cat] && t >= x.from && t < (x.to ?? Infinity) ? [i] : []));
/** Programme laufen auf Gerätearten, Betriebssysteme auf Prozessorfamilien */
export const hasSystems = (cat: TycoonCat) => isSoftware(cat) || cat === "os";
/** Womit ein Entwurf anfängt: Programme auf Computern, Betriebssysteme auf der verbreitetsten Prozessorfamilie */
export const firstSystem = (cat: TycoonCat, t: number): number =>
  isSoftware(cat) ? 0 : systemsFor(cat, t).sort((a, b) => curveAt(TYCOON_SYSTEMS[b].share[cat]!, t) - curveAt(TYCOON_SYSTEMS[a].share[cat]!, t))[0];
/** Passt die Komponente in diese Geräteart? Nur Betriebssysteme hängen vom Prozessor ab. */
export const fitsInto = (chip: { on?: number[] }, cat: TycoonCat) => !chip.on || chip.on.some((i) => TYCOON_SYSTEMS[i].cats.includes(cat));
/** Was davon neben den gewählten Systemen noch geht. Server und Computer schließen sich aus. */
export const moreSystems = (cat: TycoonCat, on: number[], t: number): number[] => systemsFor(cat, t).filter((i) => !on.includes(i) && !on.some((x) => TYCOON_SYSTEMS[x].not === i));
/** Anteil der Kundschaft, den ein Programm auf seinen Systemen erreicht, 0–1 */
export function reachOf(p: { cat: TycoonCat; on?: number[] }, t: number): number {
  if (!hasSystems(p.cat) || !p.on) return 1;
  const weight = (i: number) => curveAt(TYCOON_SYSTEMS[i].share[p.cat]!, t);
  const all = systemsFor(p.cat, t);
  return all.reduce((a, i) => a + (p.on!.includes(i) ? weight(i) : 0), 0) / all.reduce((a, i) => a + weight(i), 0);
}
/** Portierung: ein weiteres System für ein fertiges Programm */
export const TYCOON_PORT_TIME = 2;
export const portCost = (cat: TycoonCat, t: number, own: TycoonOwn) => niceMoney(0.35 * usualDev(cat, t, own));
/** Gleich mitentwickelt ist jedes weitere System billiger als später portiert */
const systemCost = (d: TycoonDesign) => (reuses(d) ? 1 : 1 + 0.25 * Math.max(0, (d.on?.length ?? 1) - 1));

/** Quartale und Anteil an den üblichen Entwicklungskosten */
export const TYCOON_WORK = { patch: { time: 1, cost: 0.06 }, update: { time: 2, cost: 0.25 }, dlc: { time: 2, cost: 0.3 } } as const;
export const workCost = (kind: TycoonWork["kind"], cat: TycoonCat, t: number, own: TycoonOwn) => niceMoney(TYCOON_WORK[kind].cost * usualDev(cat, t, own));
export const versionOf = ([updates, patches]: [number, number] = [0, 0]) => `1.${updates}${patches ? `.${patches}` : ""}`;
/** Ein Patch behebt gut die Hälfte der Mängel, ganz fehlerfrei wird nichts */
export const patchedDefect = (defect: number) => Math.max(0.004, 0.45 * defect);
export const canPatch = (defect: number) => defect > 0.012;
/** So viele Jahre holt ein Update auf. Es reicht nie über die eigene Forschung hinaus und bringt jedes Mal etwas weniger; irgendwann braucht es eine neue Fassung. */
export function updateGain(d: TycoonDesign & { tech: number; ver?: [number, number] }, t: number, tech: Partial<Record<TycoonLine, number>>, own: TycoonOwn): number {
  const newest = rateDesign(fitDesign(d, t, tech, own, true), t, own).tech;
  const gain = Math.min(newest - d.tech, 1.5 * Math.pow(0.8, d.ver?.[0] ?? 0));
  return gain < 0.2 ? 0 : Math.round(gain * 100) / 100;
}
export const TYCOON_MAX_DLCS = 4;
export const dlcPrice = (t: number) => niceMoney(0.35 * tycoonPrice("game", t));
/** Wie viele aus der Spielerschaft die n-te Erweiterung insgesamt haben wollen, 0–1 */
export const dlcShare = (tech: number, price: number, n: number, t: number) =>
  Math.min(0.6, 0.3 * Math.pow(0.85, n) * Math.exp(0.12 * Math.max(-6, Math.min(3, tech - usualTech("game", t))) + 1 - price / dlcPrice(t)));
/** Eine neue Erweiterung macht auch das Spiel wieder interessant */
export const dlcExtra = (p: { dlcs?: TycoonDlc[] }, q: number) => 0.15 * Math.max(0, ...(p.dlcs ?? []).map((d) => 1 - (q - d.q) / 4));

/** Farben gibt es für alles, was man sieht; Sondereditionen auch von Programmen */
export const hasColors = (cat: TycoonCat) => !isComponent(cat) || ["case", "periphery", "gpu", "display"].includes(cat);
export const hasSpecial = (cat: TycoonCat) => hasColors(cat) || isSoftware(cat);
export const TYCOON_MAX_COLORS = 6;
/** Eine Sonderedition wirkt vier Quartale, danach ist die nächste möglich */
export const TYCOON_SPECIAL_PAUSE = 4;
export const colorCost = (cat: TycoonCat, t: number, own: TycoonOwn) => niceMoney(0.06 * usualDev(cat, t, own));
export const specialCost = (cat: TycoonCat, t: number, own: TycoonOwn) => niceMoney(0.2 * usualDev(cat, t, own));
/** Anziehung durch Farbauswahl und Sonderedition */
export const editionExtra = (p: { colors?: string[]; special?: { q: number } }, q: number) => 0.03 * (p.colors?.length ?? 0) + (p.special ? 0.2 * Math.max(0, 1 - (q - p.special.q) / TYCOON_SPECIAL_PAUSE) : 0);

/** Eine neue Fassung baut auf dem alten Quelltext auf; ein Gerät entsteht auch als Nachfolger neu */
const reuses = (d: TycoonDesign) => d.follow === "version" && isSoftware(d.cat);
/** Bewertet einen Entwurf */
export function rateDesign(d: TycoonDesign, t: number, own: TycoonOwn): TycoonRating {
  const c = tycoonCat(d.cat);
  const years: TycoonRating["years"] = {};
  let tech = 0;
  for (const [l, w] of tycoonParts(d.cat)) tech += w * (years[l] = partYear(l, d.parts[l], own, t));
  // Ein lahmes Bauteil bremst den Rest
  const spread = tycoonParts(d.cat).reduce((a, [l, w]) => a + w * Math.max(0, tech - years[l]! - 2), 0);
  const chip = isComponent(d.cat);
  const clock = chip ? d.clock - 3 : 0;
  const exp = own.exp[d.cat] ?? 0;
  const ahead = Math.max(0, tech - usualTech(d.cat, t));
  return {
    years,
    tech: tech - 0.3 * spread + 0.12 * d.focus[0] + 0.5 * clock + 0.15 * staffSkill(own, 0),
    defect: Math.min(0.3, 0.075 * Math.exp(-0.22 * d.focus[2]) * Math.pow(1.45, clock) * (1 + 0.12 * ahead) * (1 - 0.06 * exp) * (1 - 0.05 * levelEffect(own.service)) * (1 - 0.08 * staffSkill(own, 1)) * partFaults(d, own) + 0.004),
    dev: niceMoney(c.dev * tycoonScale(t) * sizeFactor(own, t) * (1 + 0.15 * ahead) * (1 - 0.06 * exp) * (reuses(d) ? 0.6 : 1) * systemCost(d)),
    time: Math.max(1, Math.round((c.time + ahead * 0.4) * (1.12 - 0.08 * levelEffect(own.studio)) * (reuses(d) ? 0.7 : 1))),
  };
}
/** Herstellungskosten pro Stück, aufgeteilt auf die Bauteile */
export function partCosts(d: TycoonDesign, t: number, own: TycoonOwn): [TycoonLine, number][] {
  const chip = isComponent(d.cat);
  const extra = 1 + 0.012 * (d.focus[1] + d.focus[2]) + (chip ? 0.07 * (d.clock - 3) : 0);
  const part = tycoonCat(d.cat).making ?? (tycoonCat(d.cat).eco > 0.03 ? 0.62 : 0.5);
  const all = tycoonPrice(d.cat, t) * part * extra * (1 - 0.04 * levelEffect(own.factory)) * costFactor(t);
  return tycoonParts(d.cat).map(([l, w]) => {
    const p = d.parts[l];
    const gap = partYear(l, p, own, t) - TYCOON_LINES[l][usualLevel(l, t)][0];
    const rate = typeof p === "string" ? (own.chips.find((c) => c.id === p)?.rate ?? OWN_RATE) : 1;
    return [l, all * w * Math.exp(0.16 * Math.max(-9, gap)) * rate];
  });
}
export const unitCost = (d: TycoonDesign, t: number, own: TycoonOwn): number => Math.max(1, partCosts(d, t, own).reduce((a, [, n]) => a + n, 0));
/** Was die Lieferfirmen an einem verkauften Gerät verdienen */
export const supplierShares = (d: TycoonDesign, t: number, own: TycoonOwn): { chip: TycoonChip; cost: number }[] =>
  partCosts(d, t, own).flatMap(([l, cost]) => {
    const chip = own.chips.find((c) => c.id === d.parts[l]);
    return chip?.from === undefined ? [] : [{ chip, cost }];
  });

// ------------------------------------------------------------------ Markt

const running = (t: number) => TYCOON_EVENTS.filter((e) => t >= e.at && t < e.until);
export const costFactor = (t: number) => running(t).reduce((a, e) => a * (e.cost ?? 1), 1);
const SEASON = [0.9, 0.92, 0.98, 1.2];
/** Verkaufte Geräte aller Firmen im Quartal, wenn alle Wünsche erfüllt würden */
export function marketSize(cat: TycoonCat, t: number): number {
  if (t < tycoonCat(cat).from) return 0;
  const news = running(t).reduce((a, e) => a * (!e.cats || e.cats.includes(cat) ? (e.demand ?? 1) : 1), 1);
  return curveAt(tycoonCat(cat).size, t, true) * 1000 * news * SEASON[Math.round((t % 1) * 4) % 4];
}
/** Wie gut die Entwicklungspunkte zur Käufergruppe passen, 0–1 */
export function focusMatch(d: { cat: TycoonCat; genre?: number; focus: number[] }, segment: number): number {
  const { focus } = d;
  const seg = TYCOON_SEGMENTS[segment];
  const want = wantsOf(d).map((w, i) => Math.max(0, w + seg.wants[i]));
  const sum = want.reduce((a, b) => a + b, 0);
  return want.reduce((a, w, i) => a + Math.min(w / sum, focus[i] / 10), 0);
}
/** Anziehungskraft für eine Käufergruppe. Daraus werden die Marktanteile. */
export function appeal(o: { cat: TycoonCat; tech: number; price: number; brand: number; match: number; extra: number }, segment: number, t: number): number {
  const s = TYCOON_SEGMENTS[segment];
  const lead = Math.max(-9, Math.min(4, o.tech - usualTech(o.cat, t)));
  // Mehr als fünf Jahre zurück will das Gerät kaum noch jemand, auch nicht billig
  const old = Math.max(0, usualTech(o.cat, t) - o.tech - 5);
  return Math.exp(s.tech * lead - 0.4 * old - s.cost * (o.price / (tycoonPrice(o.cat, t) * s.price)) + (s.brand * o.brand) / 100 + 0.9 * o.match + o.extra);
}
/** So viele eigene Programme zählen höchstens */
export const TYCOON_MAX_TITLES = 5;
/** Eigene Software und Spiele, die gerade zu haben sind und auf diesem Gerät laufen */
export const titlesOf = (own: TycoonOwn, cat: TycoonCat) =>
  Math.min(TYCOON_MAX_TITLES, [...(own.products ?? []), ...(own.open ?? [])].filter((p) => isSoftware(p.cat) && (!p.on || p.on.some((i) => TYCOON_SYSTEMS[i].cats.includes(cat)))).length);
/** Geschlossen lohnt sich erst mit eigenen Programmen, offen zieht immer Kundschaft an */
const platformExtra = (platform: TycoonPlatform, titles: number) => [-0.15 + 0.07 * titles, 0.02 * titles, 0.17 + 0.02 * titles][platform];
/** Einnahmen aus fremden und eigenen Programmen je Gerät: Ohne fremde Programme zählen nur eigene, offen zahlt kaum jemand */
export const platformRate = (platform: TycoonPlatform | undefined, titles: number) => [0.1 + 0.2 * titles, 1, 0.1][platform ?? 1];
/** Anteil am Gerätepreis, den ein Gerät im Umlauf pro Quartal einbringt */
export const ecoRate = (cat: TycoonCat) => tycoonCat(cat).eco || (TYCOON_PLATFORMS[cat] ?? 0);
/** Zusatz durch Werbung, Kundendienst, Neuheit, Mängel, Fans, Vorgänger und Plattform. adAge = Quartale seit der letzten Kampagne */
export function appealExtra(own: TycoonOwn, p: { cat: TycoonCat; launch: number; defect: number; hype?: number; platform?: TycoonPlatform }, age: number, t: number, adAge = age): number {
  return (
    0.1 * own.ads + 0.05 * levelEffect(own.service) + [0, 0.25, 0.5][p.launch] * Math.max(0, 1 - adAge / 5) + 0.12 * Math.max(0, 1 - age / 3) - 4 * p.defect +
    0.3 * popularity(own, t) + (p.hype ?? 0) * Math.max(0, 1 - age / 8) + (isPlatform(p.cat) ? platformExtra(p.platform ?? 1, titlesOf(own, p.cat)) : 0) -
    // Spiele sind schnell durchgespielt
    (p.cat === "game" ? 0.08 * Math.max(0, age - 3) : 0)
  );
}
/** Kundschaft, die nichts oder bei einer der vielen kleinen Firmen ohne Namen kauft */
export const tycoonOthers = (t: number) => curveAt([[1975, 1.4], [1980, 3.2], [1990, 4.6], [2000, 5.5], [2028, 7]], t);

/** Geschätzter Absatz im nächsten Quartal. sums = Anziehungskraft aller Angebote je Käufergruppe im letzten Quartal */
export function forecast(d: TycoonDesign, r: { tech: number; defect: number }, launch: number, t: number, own: TycoonOwn, sums: number[], hype = 0): { units: number; segments: number[] } {
  const size = marketSize(d.cat, t) * reachOf(d, t) * regionReach(own, d.cat, t);
  const segments = TYCOON_SEGMENTS.map((s, i) => {
    const a = appeal({ cat: d.cat, tech: r.tech, price: d.price, brand: own.brand, match: focusMatch(d, i), extra: appealExtra(own, { cat: d.cat, platform: d.platform, hype, launch, defect: r.defect }, 0, t) + firmExtra(own, d, 0, t) }, i, t);
    return (size * s.part * a) / (tycoonOthers(t) + (sums[i] ?? 0) + a);
  });
  return { units: Math.round(segments.reduce((a, b) => a + b, 0)), segments };
}

// ------------------------------------------------------------------- Fans

/** So viele Fans sind die Hälfte der möglichen Beliebtheit; wächst mit allen Märkten zusammen */
export const fanScale = (t: number) => 200 + 0.3 * TYCOON_CAT_IDS.reduce((a, c) => a + (t < tycoonCat(c).from ? 0 : curveAt(tycoonCat(c).size, t, true) * 1000), 0);
/** Beliebtheit 0–1. Ältere Spielstände kennen keine Fans, dort zählt das Ansehen. */
export const popularity = (own: { fans?: number; brand: number }, t: number) => (own.fans === undefined ? own.brand / 200 : own.fans / (own.fans + fanScale(t)));
export const fansFor = (popular: number, t: number) => Math.round((fanScale(t) * popular) / (1 - popular));
/** Wie bekannt ein Produkt geworden ist, 0–1 */
const fame = (p: { cat: TycoonCat; sold: number }, t: number) => Math.min(1, p.sold / Math.max(1, 0.4 * curveAt(tycoonCat(p.cat).size, t, true) * 1000));
/** Vorfreude auf einen Nachfolger. Eine Fortsetzung lebt vom Erfolg, zu schnell hintereinander nutzt sie sich ab. */
export const followHype = (follow: "sequel" | "version", prev: { cat: TycoonCat; sold: number; since: number }, q: number) =>
  Math.round(100 * (follow === "sequel" ? 0.45 * fame(prev, q / 4) - (q - prev.since < 4 ? 0.15 : 0) : (isSoftware(prev.cat) ? 0.1 : 0.03) + 0.12 * fame(prev, q / 4))) / 100;
/** Neue Fans, wenn ein Programm Open Source wird. Viele Geschenke kurz hintereinander wirken schwächer. */
export const openSourceFans = (own: { fans?: number; brand: number; open?: { q: number }[] }, p: { cat: TycoonCat; sold: number }, q: number) =>
  Math.round(((0.02 + 0.08 * fame(p, q / 4)) * ((own.fans ?? fansFor(popularity(own, q / 4), q / 4)) + 0.15 * fanScale(q / 4))) / (1 + (own.open ?? []).filter((x) => q - x.q < 8).length));

/** Eine Kampagne wirkt fünf Quartale lang nach, vorher lohnt keine neue */
export const TYCOON_PROMO_PAUSE = 4;
/** Letztes Quartal mit Kampagne, null = es gab keine */
export const lastPromo = (p: { launch: number; promo?: number; since: number }) => (p.launch ? (p.promo ?? p.since) : null);

// ------------------------------------------------------------------ Firma

export const buildCost = (b: TycoonBuilding, level: number, t: number) => niceMoney(TYCOON_BUILDINGS[b].cost * Math.pow(1.8, level) * tycoonScale(t));
/** Laufende Kosten eines Gebäudes pro Quartal */
export const upkeep = (b: TycoonBuilding, level: number, t: number) => (level ? niceMoney(TYCOON_BUILDINGS[b].cost * 0.05 * (Math.pow(1.7, Math.min(level, 6)) * Math.pow(1.25, Math.max(0, level - 6)) - 0.7) * tycoonScale(t)) : 0);
/** Dauerwerbung pro Quartal, Stufe 0–4 */
export const adCost = (level: number, t: number, revenue: number) => (level ? niceMoney(level * (3500 * tycoonScale(t) + 0.012 * revenue)) : 0);
/** Übliche Entwicklungskosten, Grundlage für spätere Werbekampagnen */
export const usualDev = (cat: TycoonCat, t: number, own: TycoonOwn) => niceMoney(tycoonCat(cat).dev * tycoonScale(t) * sizeFactor(own, t));
export const launchCost = (launch: number, dev: number) => niceMoney([0, 0.25, 0.7][launch] * dev);
export const TYCOON_INTEREST = 0.02;
export const TYCOON_MAX_PRODUCTS = 20;

/** Entwurf auf das bringen, was zum Zeitpunkt t nutzbar ist (für gespeicherte Konzepte und Nachfolger) */
export function fitDesign(d: TycoonDesign, t: number, tech: Partial<Record<TycoonLine, number>>, own: TycoonOwn, newest: boolean): TycoonDesign {
  const parts: TycoonDesign["parts"] = {};
  for (const [l] of tycoonParts(d.cat)) {
    const best = bestLevel(l, t, tech);
    const p = d.parts[l];
    const kind = chipFor(l, d.cat);
    // Eine eigene Komponente ist billiger, darum geht sie bei gleichem Stand vor
    const mine = newest ? own.chips.filter((c) => c.from === undefined && !c.off && c.cat === kind && fitsInto(c, d.cat) && c.tech >= TYCOON_LINES[l][best][0] - 0.5).sort((a, b) => b.tech - a.tech)[0] : undefined;
    if (mine) parts[l] = mine.id;
    else if (!newest && typeof p === "string" && own.chips.some((c) => c.id === p && !c.off && c.cat === kind && fitsInto(c, d.cat))) parts[l] = p;
    else parts[l] = newest || typeof p !== "number" ? best : Math.min(best, p);
  }
  if (!hasSystems(d.cat)) return { ...d, parts };
  // Ein Konzept oder Vorgänger kann aus einer anderen Zeit stammen
  const on = systemsFor(d.cat, t).filter((i) => d.on?.includes(i));
  return { ...d, parts, on: on.length ? on : [firstSystem(d.cat, t)] };
}
export const emptyDesign = (cat: TycoonCat, t: number, tech: Partial<Record<TycoonLine, number>>, own: TycoonOwn): TycoonDesign => {
  const d = fitDesign({ name: "", cat, color: "#adb5bd", parts: {}, focus: [...wantsOf({ cat })], clock: 3, price: 0, ...(isSoftware(cat) ? { genre: 0 } : {}), ...(isPlatform(cat) ? { platform: 1 as const } : {}) }, t, tech, own, true);
  return { ...d, price: suggestPrice(d, t, own) };
};
/** Preis mit üblichem Gewinn. Programme kosten fast nur in der Entwicklung, darum ist er dort höher. */
export const suggestPrice = (d: TycoonDesign, t: number, own: TycoonOwn) => niceMoney(unitCost(d, t, own) + (isSoftware(d.cat) ? 0.55 : 0.42) * tycoonPrice(d.cat, t));
