// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Datenputz": Viren, Knoten, Module und Preise. Namen und Texte stehen im Client (boards/sweep-names.ts).

export const SWEEP_W = 640;
export const SWEEP_H = 400;
/** Kantenlänge eines Clusters */
export const SWEEP_CELL = 20;
export const SWEEP_COLS = SWEEP_W / SWEEP_CELL;
export const SWEEP_ROWS = SWEEP_H / SWEEP_CELL;
export const SWEEP_HZ = 30;
/** Ein Einsatz dauert höchstens zweieinhalb Minuten */
export const SWEEP_MAX_TICKS = 150 * SWEEP_HZ;
/** Sektoren je Laufwerk; im letzten wartet ein Boss */
export const SWEEP_SECTORS = 5;
/** Laufwerke mit eigenem Aussehen, danach geht es ohne Ende weiter */
export const SWEEP_DRIVES = 5;

/** Potenz nur mit Malnehmen: Math.pow darf je nach Browser anders runden */
export function sweepPow(base: number, n: number): number {
  let r = 1;
  for (let i = 0; i < n; i++) r *= base;
  return r;
}

export type SweepFoeKind = "bug" | "spam" | "spy" | "ring" | "worm" | "trojan" | "boss";
/** r = Radius, bits = Daten beim Besiegen, fix = Anteil der reparierten Cluster, from = ab diesem Sektor, bag = Häufigkeit */
export const SWEEP_FOES: Record<SweepFoeKind, { r: number; hp: number; speed: number; dmg: number; bits: number; fix: number; from: number; bag: number }> = {
  bug: { r: 9, hp: 10, speed: 1.5, dmg: 10, bits: 1, fix: 1, from: 0, bag: 10 },
  spam: { r: 6, hp: 4, speed: 2.5, dmg: 6, bits: 0.4, fix: 0.5, from: 1, bag: 4 },
  spy: { r: 9, hp: 13, speed: 1.5, dmg: 10, bits: 2, fix: 1, from: 2, bag: 4 },
  ring: { r: 12, hp: 26, speed: 0, dmg: 8, bits: 3, fix: 1.5, from: 3, bag: 2 },
  worm: { r: 12, hp: 34, speed: 1.1, dmg: 15, bits: 3, fix: 1.5, from: 5, bag: 3 },
  trojan: { r: 13, hp: 48, speed: 0.95, dmg: 18, bits: 5, fix: 2, from: 8, bag: 3 },
  boss: { r: 30, hp: 390, speed: 1, dmg: 20, bits: 40, fix: 0, from: 0, bag: 0 },
};

/**
 * Knoten im Baum. x/y = Platz auf der Karte, from = Knoten, die diesen freischalten (einer genügt),
 * cost/grow = Preis der ersten Stufe und Faktor je Stufe.
 */
export const SWEEP_NODES = [
  { id: "power", x: 3, y: 2, from: [], max: 30, cost: 8, grow: 1.5 },
  { id: "rate", x: 2, y: 1, from: ["power"], max: 10, cost: 20, grow: 2.05 },
  { id: "range", x: 3, y: 1, from: ["power"], max: 5, cost: 30, grow: 2.6 },
  { id: "crit", x: 1, y: 1, from: ["rate"], max: 8, cost: 90, grow: 2.2 },
  { id: "critical", x: 0, y: 1, from: ["crit"], max: 6, cost: 500, grow: 2.6 },
  { id: "barrel", x: 1, y: 0, from: ["rate", "crit"], max: 3, cost: 2_500, grow: 16 },
  { id: "hp", x: 3, y: 3, from: ["power"], max: 25, cost: 10, grow: 1.5 },
  { id: "armor", x: 2, y: 3, from: ["hp"], max: 6, cost: 60, grow: 2.6 },
  { id: "regen", x: 2, y: 4, from: ["hp", "armor"], max: 5, cost: 110, grow: 2.8 },
  { id: "pulse", x: 1, y: 3, from: ["armor"], max: 5, cost: 160, grow: 3 },
  { id: "backup", x: 0, y: 3, from: ["pulse"], max: 2, cost: 4_000, grow: 25 },
  { id: "magnet", x: 4, y: 2, from: ["power"], max: 6, cost: 12, grow: 2.3 },
  { id: "bits", x: 5, y: 2, from: ["magnet"], max: 15, cost: 30, grow: 1.9 },
  { id: "bonus", x: 6, y: 2, from: ["bits"], max: 8, cost: 120, grow: 2.3 },
  { id: "speed", x: 4, y: 3, from: ["hp", "magnet"], max: 5, cost: 40, grow: 2.6 },
  { id: "head", x: 5, y: 3, from: ["speed"], max: 3, cost: 80, grow: 5 },
  { id: "fix", x: 4, y: 1, from: ["magnet", "range"], max: 6, cost: 70, grow: 3 },
  { id: "slots", x: 5, y: 1, from: ["fix"], max: 3, cost: 300, grow: 16 },
  { id: "kernel", x: 6, y: 1, from: ["slots"], max: 200, cost: 150_000, grow: 1.5 },
] as const satisfies readonly { id: string; x: number; y: number; from: readonly string[]; max: number; cost: number; grow: number }[];
export type SweepNode = (typeof SWEEP_NODES)[number]["id"];

export const SWEEP_MODS = ["split", "pierce", "chain", "homing", "orbit", "blast", "frost", "heavy", "rapid", "leech"] as const;
export type SweepMod = (typeof SWEEP_MODS)[number];
/** Kerne je Stufe */
export const SWEEP_MOD_COST = [1, 2, 4, 7];
/** Zwei Module, die zusammen einen neuen Kampfstil ergeben */
export const SWEEP_COMBOS: { id: string; mods: [SweepMod, SweepMod] }[] = [
  { id: "hail", mods: ["split", "rapid"] },
  { id: "rail", mods: ["pierce", "heavy"] },
  { id: "storm", mods: ["chain", "frost"] },
  { id: "rockets", mods: ["homing", "blast"] },
  { id: "swarm", mods: ["split", "homing"] },
  { id: "shield", mods: ["orbit", "leech"] },
  { id: "saw", mods: ["orbit", "rapid"] },
];

/** Prüfungen für geschaffte Sektoren: 1 = Virenflut, 2 = Kugelsturm, 3 = Notbetrieb */
export const SWEEP_TRIALS = 3;

/** Richtungen als feste Werte (gerundet), damit überall dasselbe herauskommt */
export const SWEEP_DIRS = 64;
export const SWEEP_COS = Array.from({ length: SWEEP_DIRS }, (_, i) => Math.round(Math.cos((i * 2 * Math.PI) / SWEEP_DIRS) * 1e6) / 1e6);
export const SWEEP_SIN = Array.from({ length: SWEEP_DIRS }, (_, i) => Math.round(Math.sin((i * 2 * Math.PI) / SWEEP_DIRS) * 1e6) / 1e6);
