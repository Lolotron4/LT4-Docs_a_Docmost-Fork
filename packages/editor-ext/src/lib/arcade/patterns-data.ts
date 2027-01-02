// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Musterwerk": Muster, Farben, Gebäude, Aufträge und Ausbau.
//
// Ein Muster ist eine Fliese aus 3 × 3 Steinen, je Stein drei Bit (0 = leer, 1 = roh, 2–7 = Farbe). Damit passt es
// in eine kleine ganze Zahl. Farbtropfen sind Zahlen ab PW_PAINT.
import { arcadeRandom } from "./blocks";

export const PW_COLORS = ["", "raw", "red", "yellow", "blue", "orange", "green", "violet"] as const;
export const PW_PAINT = 1 << 27;
export const pwIsPaint = (item: number) => item > PW_PAINT;

/** "020/232/020" -> Zahl, Reihe für Reihe von links oben */
export const pwPattern = (text: string) => [...text.replace(/\//g, "")].reduce((n, x, i) => n + Number(x) * 8 ** i, 0);
export const pwCell = (pattern: number, i: number) => (pattern >> (3 * i)) & 7;
/** Fliese neu zusammensetzen: Stein i kommt von Stelle from(i), -1 = leer */
const build = (pattern: number, from: number[]) => from.reduce((n, at, i) => (at < 0 ? n : n | (pwCell(pattern, at) << (3 * i))), 0);
/** Die acht äußeren Steine im Uhrzeigersinn; eine Achteldrehung schiebt sie um eine Stelle weiter */
const RING = [0, 1, 2, 5, 8, 7, 6, 3];
const MIRROR = [2, 1, 0, 5, 4, 3, 8, 7, 6];
/** Dreht im Uhrzeigersinn um eighths × 45 Grad */
export function pwRotate(p: number, eighths = 2) {
  const from = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  RING.forEach((at, k) => (from[at] = RING[(k + 8 - eighths) % 8]));
  return build(p, from);
}
export const pwMirror = (p: number) => build(p, MIRROR);
/** Sägemuster sind neun Bit, eins je Stein: Was gesetzt ist, kommt links heraus. Ohne Einstellung die linke Spalte */
export const PW_CUT = 0b001001001;
/** Säge: das Ausgesägte und der Rest, jeweils an ihrem Platz */
export function pwSaw(p: number, cut = PW_CUT): [number, number] {
  const part = (on: number) => build(p, Array.from({ length: 9 }, (_, i) => (((cut >> i) & 1) === on ? i : -1)));
  return [part(1), part(0)];
}
/** Presse: top liegt über base */
export function pwPress(base: number, top: number) {
  let n = 0;
  for (let i = 0; i < 9; i++) n |= (pwCell(top, i) || pwCell(base, i)) << (3 * i);
  return n;
}
export function pwDye(p: number, color: number) {
  let n = 0;
  for (let i = 0; i < 9; i++) if (pwCell(p, i)) n |= color << (3 * i);
  return n;
}
/** Rot + Gelb = Orange, Gelb + Blau = Grün, Rot + Blau = Violett; alles andere behält die erste Farbe */
export function pwMix(a: number, b: number) {
  const key = Math.min(a, b) * 10 + Math.max(a, b);
  return key === 23 ? 5 : key === 34 ? 6 : key === 24 ? 7 : a;
}

// ---------------------------------------------------------------- Gebäude
export const PW = { belt: 1, miner: 2, saw: 3, turner: 4, press: 5, painter: 6, mixer: 7, cross: 8, splitter: 9, trash: 10, sorter: 11, mirror: 12, tunnel: 13, exit: 14 } as const;
export type PwKind = keyof typeof PW;
export const PW_KINDS = Object.keys(PW) as PwKind[];
/** Dauer eines Arbeitsgangs in Zehntelsekunden, Stufe 0 */
export const PW_WORK: Record<number, number> = { [PW.miner]: 20, [PW.saw]: 10, [PW.turner]: 8, [PW.mirror]: 8, [PW.press]: 14, [PW.painter]: 12, [PW.mixer]: 12 };
/** Höchstens so viele Gebäude pro Fabrik */
export const PW_MAX = 3000;

/** Ausbau: 0 Bänder, 1 Förderer, 2 Werkstatt, 3 Farbe, dann die Technik. Reihenfolge nicht ändern: Spielstände merken sich die Nummer */
export const PW_UPGRADES = ["belts", "miners", "workshop", "paint", "hall", "row", "saw", "turner", "tunnel"] as const;
/** Nummern der Technik in PW_UPGRADES */
export const PW_TECH = { hall: 4, row: 5, saw: 6, turner: 7, tunnel: 8 } as const;
/** Hundertstel Feld pro Zehntelsekunde */
export const PW_BELT_SPEED = [20, 28, 36, 46, 58, 72, 86, 100];
/** Prozent */
export const PW_SPEED = [100, 150, 210, 290, 400, 540, 720, 1000];
const PRICES = [60, 220, 750, 2_400, 7_500, 22_000, 60_000];
const TECH_PRICES = [
  [40, 100, 220, 450, 900, 1_700, 3_200, 6_000, 11_000, 20_000, 35_000, 60_000],
  [40, 150, 600, 2_000],
  [150, 500, 1_500, 4_000, 10_000],
  [80, 300, 1_200],
  [150, 1_000, 5_000],
];
/** Preis der nächsten Stufe, null = voll ausgebaut */
export const pwUpgradeCost = (kind: number, level: number): number | null =>
  (kind < 4 ? (level >= PRICES.length ? null : Math.round(PRICES[level] * [1, 0.8, 1.2, 1.5][kind])) : (TECH_PRICES[kind - 4][level] ?? null));
/** So viele Aufträge müssen vorher fertig sein: Säge, Drehtisch und Kreuzung gibt es erst dann */
export const pwUpgradeFrom = (kind: number): number => [0, 0, 0, 0, 0, 0, 1, 2, 4][kind];
/** Ausbau in Spielständen von vor der Technik: Halle 4 × 4, Förderer schoben ohne Grenze durch */
export const PW_OLD_TECH = [1, 4, 0, 0, 0];
/** Preis für jedes Verschieben der Halle */
export const PW_MOVE_PRICE = 150;
/** Kantenlänge der Halle */
export const pwHallSize = (level: number) => 3 + level;
/** So viele Förderer schieben höchstens hintereinander durch */
export const pwRowMax = (level: number) => 1 + level;
/** So viele Felder darf ein Tunnel höchstens unterqueren */
export const pwTunnelMax = (level: number) => [0, 3, 5, 7][level];
/** Sägemuster, die mit der jeweiligen Stufe dazukommen: Spalten, Zeilen, Mitte und Ecken, Diagonalen und Schachbrett; zuletzt jedes eigene */
export const PW_CUTS = [[PW_CUT], [0b010010010, 0b100100100], [0b000000111, 0b000111000, 0b111000000], [0b000010000, 0b101000101], [0b100010001, 0b001010100, 0b101010101]];
/** Drehungen in Achteln im Uhrzeigersinn, je Stufe: 90° rechts; 90° links; 180°; 45° und 135° in beide Richtungen */
export const PW_TURNS = [[2], [6], [4], [1, 7, 3, 5]];
/** Gebäude mit Einstellung: Muster des Sortierers, Sägemuster, Drehung. 0 = Grundeinstellung */
export const pwHasSetting = (kind: number) => kind === PW.sorter || kind === PW.saw || kind === PW.turner;
export function pwSettingOk(lvl: number[], kind: number, value: number): boolean {
  if (!value || kind === PW.sorter) return pwHasSetting(kind);
  if (kind === PW.turner) return PW_TURNS.slice(0, lvl[PW_TECH.turner] + 1).some((list) => list.includes(value));
  if (kind !== PW.saw || value >= 511) return false;
  return lvl[PW_TECH.saw] >= PW_CUTS.length || PW_CUTS.slice(0, lvl[PW_TECH.saw] + 1).some((list) => list.includes(value));
}

// ---------------------------------------------------------------- Rohstoffe
/** Vorkommen im Boden, Nummer = Wert auf der Karte (ab 1) */
export const PW_GROUND = [0, pwPattern("111/111/111"), pwPattern("010/111/010"), pwPattern("111/101/111"), PW_PAINT + 2, PW_PAINT + 3, PW_PAINT + 4];

// ---------------------------------------------------------------- Aufträge
export interface PwOrder {
  /** Kennung für den Namen; Zufallsaufträge heißen "free" */
  id: string;
  pattern: number;
  need: number;
  price: number;
  unlock: PwKind[];
}
const O = (id: string, pattern: string, need: number, price: number, ...unlock: PwKind[]): PwOrder => ({ id, pattern: pwPattern(pattern), need, price, unlock });
/** Reihenfolge nicht ändern: Spielstände merken sich die Nummer */
export const PW_ORDERS: PwOrder[] = [
  O("plate", "111/111/111", 20, 1, "saw", "trash"),
  O("strip", "100/100/100", 25, 2, "turner"),
  O("row", "111/000/000", 30, 2, "splitter"),
  O("bar", "010/010/010", 30, 3, "cross"),
  O("crumb", "100/000/000", 40, 3, "press"),
  O("angle", "111/100/100", 40, 5, "painter"),
  O("red", "222/222/222", 50, 4, "mirror"),
  O("stairs", "100/110/111", 50, 9, "mixer"),
  O("flag", "444/111/222", 60, 10, "sorter"),
  O("clover", "060/666/060", 70, 8),
  O("flower", "020/232/020", 80, 11),
  O("lights", "020/030/060", 80, 12),
  O("window", "555/545/555", 90, 12),
  O("chess", "141/414/141", 100, 14),
  O("tree", "060/666/050", 100, 15),
  O("mushroom", "222/222/010", 110, 14),
  O("heart", "202/222/020", 120, 17),
  O("butterfly", "707/737/707", 120, 18),
  O("rainbow", "222/333/444", 140, 18),
  O("house", "020/222/353", 140, 21),
  O("crown", "303/333/232", 160, 21),
  O("rocket", "020/141/505", 160, 23),
  O("robot", "111/414/101", 180, 22),
  O("master", "253/616/747", 200, 32),
];
/** Auftrag Nummer i; nach den festen Mustern kommen zufällige ohne Ende, für alle mit derselben Startzahl gleich */
export function pwOrder(seed: number, i: number): PwOrder {
  if (i < PW_ORDERS.length) return PW_ORDERS[i];
  const pick = arcadeRandom(seed * 31 + i * 7919);
  const n = i - PW_ORDERS.length;
  // Zwei oder drei Farben, spiegelbildlich: Das sieht nach einem Muster aus und nicht nach Rauschen
  let pattern = 0;
  while (!pattern) {
    const colors = [1 + pick(7), 1 + pick(7), 1 + pick(7)];
    for (let y = 0; y < 3; y++) {
      const side = pick(5) ? colors[pick(3)] : 0;
      const mid = pick(5) ? colors[pick(3)] : 0;
      pattern += side * 8 ** (3 * y) + mid * 8 ** (3 * y + 1) + side * 8 ** (3 * y + 2);
    }
    const seen = new Set(Array.from({ length: 9 }, (_, k) => pwCell(pattern, k)).filter(Boolean));
    if (seen.size < 2) pattern = 0;
  }
  return { id: "free", pattern, need: Math.min(1000, 200 + n * 10), price: Math.min(80, 26 + n), unlock: [] };
}
/** Gebäude, die nach so vielen Aufträgen zur Verfügung stehen */
export const pwUnlocked = (orders: number): PwKind[] => ["belt", "miner", ...PW_ORDERS.slice(0, orders).flatMap((o) => o.unlock)];
