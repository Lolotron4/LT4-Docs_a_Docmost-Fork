// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Datenwerk": Module aufstellen und verkabeln. Dateien laufen vom Download durch Prüfung und Veredelung zu
// Upload, Labor, Mediathek oder KI-Training.
//
// Wie beim Hardware-Klicker trägt jeder Schritt seine Uhrzeit. Zwischen zwei Schritten ändert sich am Aufbau
// nichts, der Durchsatz ist also konstant und die Zeit dazwischen wird ausgerechnet, nicht getaktet.
import { arcadeRandom } from "./blocks";

// ------------------------------------------------------------------- Dateien

/** Größe in MB, Wert in Credits und Wissen je Datei. know = Forschung, die sie freischaltet; parts = daraus baut sie das Studio */
export const DW_FILES: { id: string; size: number; value: number; learn: number; know?: string; parts?: [number, number] }[] = [
  { id: "doc", size: 1, value: 1, learn: 0.5 },
  { id: "image", size: 5, value: 9, learn: 3, know: "image" },
  { id: "music", size: 12, value: 36, learn: 10, know: "music" },
  { id: "video", size: 80, value: 400, learn: 85, know: "video" },
  { id: "app", size: 200, value: 1_800, learn: 280, know: "app" },
  { id: "web", size: 6, value: 36, learn: 8, know: "studio", parts: [0, 1] },
  { id: "film", size: 92, value: 1_700, learn: 190, know: "film", parts: [2, 3] },
  { id: "game", size: 212, value: 8_500, learn: 700, know: "game", parts: [2, 4] },
  { id: "model", size: 98, value: 10_000, learn: 600, know: "model", parts: [5, 6] },
];
/** Merkmale einer Datei */
export const DW_TAG = { virus: 1, checked: 2, plus: 4, packed: 8, locked: 16 } as const;
/** Eine Sorte Datei samt Merkmalen als Zahl */
export const dwKey = (file: number, tags: number) => file * 32 + tags;
export const dwFile = (key: number) => key >> 5;
export const dwTags = (key: number) => key & 31;

// -------------------------------------------------------------------- Module

/** ins/outs = Anschlüsse, cost = Grundpreis, watt = Strom je MB/s, know = nötige Forschung */
export const DW_KINDS = [
  { id: "down", ins: 0, outs: 1, cost: 15, watt: 1, know: "" },
  { id: "up", ins: 1, outs: 0, cost: 15, watt: 1, know: "" },
  { id: "lab", ins: 1, outs: 0, cost: 60, watt: 1.5, know: "" },
  { id: "scan", ins: 1, outs: 2, cost: 120, watt: 1, know: "scan" },
  { id: "pack", ins: 1, outs: 1, cost: 400, watt: 1.5, know: "pack" },
  { id: "clean", ins: 1, outs: 1, cost: 600, watt: 1.5, know: "clean" },
  { id: "plus", ins: 1, outs: 1, cost: 2_500, watt: 2, know: "plus" },
  { id: "studio", ins: 2, outs: 1, cost: 8_000, watt: 2, know: "studio" },
  { id: "media", ins: 1, outs: 0, cost: 20_000, watt: 1.5, know: "media" },
  { id: "lock", ins: 1, outs: 1, cost: 60_000, watt: 2, know: "lock" },
  { id: "train", ins: 1, outs: 0, cost: 250_000, watt: 3, know: "train" },
] as const;
export type DwKind = (typeof DW_KINDS)[number]["id"];
/** Reihenfolge nicht ändern: Spielstände merken sich die Nummern */
const K = Object.fromEntries(DW_KINDS.map((k, i) => [k.id, i])) as Record<DwKind, number>;
/** Durchsatz eines Moduls auf Stufe 1 in MB/s */
const BASE = 2;
const GROWTH = 1.2;
/** Alle zehn Stufen verdoppelt sich der Durchsatz zusätzlich */
export const DW_JUMP = 10;
const MAX_LEVEL = 400;
const MAX_CABLES = 200;
/** So viele Module lassen sich höchstens auf einmal verschieben, mehr als es Stellplätze gibt */
const MAX_GROUP = 100;
/** Baufläche am Anfang und Zuwachs je Ausbau in Punkten, sie wächst nach rechts und unten; Module rasten auf grid ein */
export const DW_AREA = { w: 960, h: 640, moreW: 160, moreH: 120, grid: 20 };
/** Größe eines Moduls in Punkten */
export const DW_NODE = { w: 156, h: 92 };
const MAX_AREA = 16;

// ----------------------------------------------------------------- Forschung

/** Reihenfolge nicht ändern, nur hinten anfügen */
export const DW_LABS: { id: string; cost: number; needs?: string[] }[] = [
  { id: "scan", cost: 15 },
  { id: "image", cost: 40 },
  { id: "pack", cost: 120, needs: ["image"] },
  { id: "clean", cost: 250, needs: ["scan"] },
  { id: "music", cost: 500, needs: ["image"] },
  { id: "fiber", cost: 900 },
  { id: "plus", cost: 1_500, needs: ["scan"] },
  { id: "studio", cost: 3_000, needs: ["image"] },
  { id: "heuristics", cost: 5_000, needs: ["clean"] },
  { id: "media", cost: 9_000, needs: ["music"] },
  { id: "video", cost: 16_000, needs: ["music"] },
  { id: "archive", cost: 30_000, needs: ["pack"] },
  { id: "cooling", cost: 50_000 },
  { id: "lock", cost: 90_000, needs: ["pack"] },
  { id: "film", cost: 160_000, needs: ["studio", "video"] },
  { id: "peers", cost: 3e5 },
  { id: "train", cost: 6e5, needs: ["plus"] },
  { id: "retouch", cost: 1.2e6, needs: ["plus"] },
  { id: "app", cost: 2.5e6, needs: ["video"] },
  { id: "recommend", cost: 5e6, needs: ["media"] },
  { id: "game", cost: 1.2e7, needs: ["studio", "app"] },
  { id: "keys", cost: 3e7, needs: ["lock"] },
  { id: "backbone", cost: 1e8, needs: ["fiber"] },
  { id: "model", cost: 4e8, needs: ["film", "train"] },
  { id: "brand", cost: 2e9 },
  { id: "chips", cost: 2e10, needs: ["backbone", "train"] },
];

/** Verbesserungen für Rechenkerne, bleiben für immer. Reihenfolge nicht ändern */
export const DW_PERKS = [
  { id: "night", cost: 2 },
  { id: "seed", cost: 3 },
  { id: "clerk", cost: 5 },
  { id: "solar", cost: 8 },
  { id: "sales", cost: 12 },
  { id: "preset", cost: 20 },
  { id: "tariff", cost: 35 },
  { id: "campus", cost: 60 },
  { id: "memory", cost: 100 },
  { id: "weekend", cost: 160 },
  { id: "fusion", cost: 300 },
  { id: "twin", cost: 600 },
] as const;
export type DwPerk = (typeof DW_PERKS)[number]["id"];

export type DwGoalKind = "total" | "files" | "modules" | "level" | "labs" | "jobs" | "ai" | "moves" | "perks" | "kinds" | "speed";
/** Erfolge: jeder bringt 1 % mehr Credits */
export const DW_GOALS: [DwGoalKind, number][] = [
  ["total", 1e3], ["total", 1e5], ["total", 1e7], ["total", 1e9], ["total", 1e12], ["total", 1e15], ["total", 1e18],
  ["files", 1e3], ["files", 1e5], ["files", 1e7],
  ["modules", 5], ["modules", 12], ["modules", 25], ["modules", 40],
  ["kinds", 6], ["kinds", DW_KINDS.length],
  ["level", 10], ["level", 25], ["level", 50], ["level", 100],
  ["speed", 100], ["speed", 10_000],
  ["labs", 5], ["labs", 15], ["labs", DW_LABS.length],
  ["jobs", 1], ["jobs", 10], ["jobs", 50], ["jobs", 200],
  ["ai", 1], ["ai", 5], ["ai", 12],
  ["moves", 1], ["moves", 5], ["moves", 15],
  ["perks", 6], ["perks", DW_PERKS.length],
];

// --------------------------------------------------------------------- Stand

export interface DwNode {
  id: number;
  /** Nummer in DW_KINDS */
  k: number;
  level: number;
  x: number;
  y: number;
  /** Download: Dateiart, Studio: was gebaut wird */
  set: number;
}
/** von Modul, Ausgang, nach Modul, Eingang */
export type DwCable = [from: number, out: number, to: number, input: number];
export interface DwJob {
  file: number;
  /** nötige Merkmale */
  tags: number;
  need: number;
  got: number;
  pay: "credits" | "know";
  reward: number;
}
/** Module, Kabel und Listen werden immer ersetzt, nie verändert: daran erkennt dwFlow, ob neu zu rechnen ist */
export interface DwRun {
  /** Schritte bisher */
  n: number;
  /** Beginn und Stand der Uhr in ms, 0 = noch nicht angefangen */
  start: number;
  t: number;
  credits: number;
  /** verdient insgesamt */
  total: number;
  know: number;
  /** hochgeladene Dateien insgesamt */
  files: number;
  nodes: DwNode[];
  cables: DwCable[];
  next: number;
  labs: number[];
  power: number;
  space: number;
  /** Ausbauten der Baufläche; fehlt bei Ständen aus der Zeit, als sie fest war */
  area?: number;
  /** Wert in der Mediathek, zahlt sich nach und nach aus */
  media: number;
  /** gesammelte Trainingsdaten und erreichte KI-Stufe */
  data: number;
  ai: number;
  jobs: DwJob[];
  jobNo: number;
  done: number;
  /** ab dann lässt sich wieder ein Auftrag tauschen */
  swap: number;
  cores: number;
  spent: number;
  perks: number[];
  moves: number;
  goals: number[];
}
/**
 * Schritt: Art, Uhrzeit, Werte.
 * a = Modul aufstellen (Art, x, y), m = verschieben (Modul, x, y),
 * v = mehrere zusammen verschieben (Weg x, Weg y, Module …),
 * y = kopieren samt Dateiart und Kabeln dazwischen (1 = auch den Ausbau, Weg x, Weg y, Module …), d = abbauen (Modul), c = Kabel stecken, x = Kabel ziehen
 * (beide: von, Ausgang, nach, Eingang), u = ausbauen (Modul, Stufen), s = Dateiart wählen (Modul, Art), r = forschen (Nummer),
 * p = mehr Strom, w = mehr Stellplätze, f = mehr Baufläche, o = Auftrag abrechnen (Platz), n = Auftrag tauschen (Platz), t = KI-Stufe,
 * g = Umzug, k = Verbesserung für Rechenkerne (Nummer), h = nur weiterrechnen
 */
export type DwStep = [kind: "a" | "m" | "v" | "y" | "d" | "c" | "x" | "u" | "s" | "r" | "p" | "w" | "f" | "o" | "n" | "t" | "g" | "k" | "h", at: number, ...values: number[]];

const MAX = 1e300;
const AWAY_AFTER = 5 * 60_000;
const HOUR = 3_600_000;
export const DW_JOBS = 3;
export const DW_SWAP_MS = 90_000;
/** So lange braucht die Mediathek, bis sie rund 63 % des Dauerertrags bringt, in Sekunden */
const MEDIA_S = 1_200;

export function newDwRun(): DwRun {
  return {
    n: 0, start: 0, t: 0, credits: 60, total: 0, know: 0, files: 0,
    nodes: [{ id: 1, k: K.down, level: 1, x: 80, y: 200, set: 0 }, { id: 2, k: K.up, level: 1, x: 460, y: 200, set: 0 }],
    cables: [], next: 3, labs: [], power: 0, space: 0, area: 0, media: 0, data: 0, ai: 0, jobs: [], jobNo: 0, done: 0, swap: 0,
    cores: 0, spent: 0, perks: [], moves: 0, goals: [],
  };
}
const LAB_NO = Object.fromEntries(DW_LABS.map((l, i) => [l.id, i]));
const PERK_NO = Object.fromEntries(DW_PERKS.map((p, i) => [p.id, i]));
export const dwLab = (r: DwRun, id: string) => !id || r.labs.includes(LAB_NO[id]);
export const dwHas = (r: DwRun, id: DwPerk) => r.perks.includes(PERK_NO[id]);
export const dwNode = (r: DwRun, id: number) => r.nodes.find((n) => n.id === id);
export const dwKnows = (r: DwRun, file: number) => dwLab(r, DW_FILES[file]?.know ?? "");
/** Was sich an einem Modul einstellen lässt: Dateiarten zum Laden oder zum Bauen */
export const dwChoices = (r: DwRun, kind: number): number[] =>
  kind === K.down || kind === K.studio ? DW_FILES.flatMap((f, i) => (!f.parts === (kind === K.down) && dwKnows(r, i) ? [i] : [])) : [];

// ------------------------------------------------------------- Werte und Preise

/** Anteil befallener Dateien beim Download */
export const dwVirusShare = (r: DwRun) => (dwLab(r, "heuristics") ? 0.12 : 0.25);
export const dwPackRatio = (r: DwRun) => (dwLab(r, "archive") ? 0.35 : 0.5);
const PLUS_SIZE = 1.5;
/** Größe einer Datei in MB */
export const dwSize = (r: DwRun, key: number) =>
  DW_FILES[dwFile(key)].size * (key & DW_TAG.plus ? PLUS_SIZE : 1) * (key & DW_TAG.packed ? dwPackRatio(r) : 1);
export const dwTagValue = (r: DwRun, tag: number) =>
  tag === DW_TAG.virus ? 0.1 : tag === DW_TAG.checked ? 1.5 : tag === DW_TAG.plus ? (dwLab(r, "retouch") ? 4 : 2.5) : tag === DW_TAG.locked ? (dwLab(r, "keys") ? 2.5 : 1.6) : 1;
const tagsValue = (r: DwRun, key: number) => Object.values(DW_TAG).reduce((x, tag) => (key & tag ? x * dwTagValue(r, tag) : x), 1);
/** Mal so viele Credits für alles */
export const dwBonus = (r: DwRun) =>
  (1 + 0.1 * r.cores) * (1 + 0.01 * r.goals.length) * 1.25 ** r.ai * (dwLab(r, "brand") ? 2 : 1) * (dwHas(r, "sales") ? 1.5 : 1) * (dwHas(r, "twin") ? 2 : 1);
/** Credits für eine hochgeladene Datei */
export const dwValue = (r: DwRun, key: number) => DW_FILES[dwFile(key)].value * tagsValue(r, key) * dwBonus(r);
const learn = (r: DwRun, key: number) =>
  DW_FILES[dwFile(key)].learn * (key & DW_TAG.virus ? 2 : 1) * (key & DW_TAG.checked ? 1.25 : 1) * (key & DW_TAG.plus ? 2 : 1) * (dwLab(r, "peers") ? 2 : 1) * (dwHas(r, "campus") ? 2 : 1);

const steps = (level: number) => level * 2 ** Math.floor(level / DW_JUMP);
/** Durchsatz in MB/s bei vollem Strom */
export const dwCap = (r: DwRun, k: number, level: number) =>
  BASE * steps(level) * (dwLab(r, "fiber") && (k === K.down || k === K.up) ? 1.5 : 1) * (dwLab(r, "backbone") ? 2 : 1) * (dwLab(r, "chips") ? 3 : 1) * (dwHas(r, "fusion") ? 2 : 1);
/** Strombedarf eines Moduls */
export const dwWatt = (r: DwRun, k: number, level: number) => DW_KINDS[k].watt * BASE * steps(level) * (dwLab(r, "cooling") ? 0.6 : 1);
export const dwSupply = (r: DwRun, power = r.power) => 30 * 1.45 ** power * (dwHas(r, "solar") ? 1.5 : 1);
export const dwPowerCost = (r: DwRun) => Math.ceil(50 * 2.1 ** r.power);
export const dwSpace = (r: DwRun) => 8 + 2 * r.space;
const MAX_SPACE = 26;
/** Ausbaustufe der Baufläche; ältere Stände bekommen so viel, dass alle ihre Module darauf stehen */
export const dwAreaLevel = (r: DwRun): number =>
  r.area ?? Math.min(MAX_AREA, r.nodes.reduce((n, x) => Math.max(n, Math.ceil((x.x + DW_NODE.w - DW_AREA.w) / DW_AREA.moreW), Math.ceil((x.y + DW_NODE.h - DW_AREA.h) / DW_AREA.moreH)), 0));
export const dwArea = (r: DwRun, level = dwAreaLevel(r)) => ({ w: DW_AREA.w + level * DW_AREA.moreW, h: DW_AREA.h + level * DW_AREA.moreH });
/** null = größer geht es nicht */
export const dwAreaCost = (r: DwRun): number | null => (dwAreaLevel(r) < MAX_AREA ? Math.ceil(200 * 3 ** dwAreaLevel(r)) : null);
/** Weg, den alle diese Module zusammen gehen können, ohne dass eines über den Rand ragt */
export function dwShift(r: DwRun, ids: number[], dx: number, dy: number): [number, number] {
  const nodes = r.nodes.filter((n) => ids.includes(n.id));
  const end = dwPlace(r, Infinity, Infinity);
  const way = (d: number, at: number[], max: number) => Math.max(-Math.min(...at), Math.min(max - Math.max(...at), Math.round(d / DW_AREA.grid) * DW_AREA.grid));
  return [way(dx, nodes.map((n) => n.x), end.x), way(dy, nodes.map((n) => n.y), end.y)];
}
/** Halten die Module hier Abstand zu allen anderen? */
export const dwRoom = (r: DwRun, x: number, y: number) => !r.nodes.some((n) => Math.abs(n.x - x) < DW_NODE.w + 20 && Math.abs(n.y - y) < DW_NODE.h + 10);
/** Kürzester Weg, auf dem eine Kopie dieser Module auf freiem Platz steht; null = kein Platz */
export function dwFreeShift(r: DwRun, ids: number[]): [number, number] | null {
  const nodes = r.nodes.filter((n) => ids.includes(n.id));
  const [x0, y0] = dwShift(r, ids, -Infinity, -Infinity);
  const [x1, y1] = dwShift(r, ids, Infinity, Infinity);
  let best: [number, number] | null = null;
  let way = Infinity;
  for (let dy = y0; dy <= y1; dy += DW_AREA.grid) {
    for (let dx = x0; dx <= x1; dx += DW_AREA.grid) {
      const d = Math.abs(dx) + Math.abs(dy);
      if (d >= way || !nodes.every((n) => dwRoom(r, n.x + dx, n.y + dy))) continue;
      best = [dx, dy];
      way = d;
    }
  }
  return best;
}
/** Nächster Rasterpunkt, auf dem ein ganzes Modul Platz hat */
export function dwPlace(r: DwRun, x: number, y: number): { x: number; y: number } {
  const { w, h } = dwArea(r);
  const snap = (v: number, max: number) => Math.min(Math.floor(max / DW_AREA.grid), Math.max(0, Math.round(v / DW_AREA.grid))) * DW_AREA.grid;
  return { x: snap(x, w - DW_NODE.w), y: snap(y, h - DW_NODE.h) };
}
export const dwSpaceCost = (r: DwRun): number | null => (r.space < MAX_SPACE ? Math.ceil(150 * 2.4 ** r.space) : null);
/** Preis für ein weiteres Modul dieser Art */
export const dwPrice = (r: DwRun, k: number) => Math.ceil(DW_KINDS[k].cost * 1.5 ** r.nodes.filter((n) => n.k === k).length);
/** Preis für n weitere Stufen */
export const dwUpgradeCost = (r: DwRun, node: DwNode, n = 1) =>
  Math.ceil((DW_KINDS[node.k].cost * 0.8 * (dwHas(r, "tariff") ? 0.7 : 1) * GROWTH ** (node.level - 1) * (GROWTH ** n - 1)) / (GROWTH - 1));
export function dwUpgradeMax(r: DwRun, node: DwNode): number {
  let n = 0;
  while (node.level + n < MAX_LEVEL && dwUpgradeCost(r, node, n + 1) <= r.credits) n++;
  return n;
}
const firstLevel = (r: DwRun) => (dwHas(r, "preset") ? 10 : 1);
const copyLevel = (r: DwRun, n: DwNode, full: boolean) => (full ? Math.max(n.level, firstLevel(r)) : firstLevel(r));
/** Kopien kosten so viel, wie dieselben Module einzeln aufzustellen und (full) auszubauen */
export function dwCopyCost(r: DwRun, ids: number[], full: boolean): number {
  const count: Record<number, number> = {};
  return r.nodes.filter((n) => ids.includes(n.id)).reduce((sum, n) => {
    const more = count[n.k] ?? 0;
    count[n.k] = more + 1;
    return sum + Math.ceil(dwPrice(r, n.k) * 1.5 ** more) + dwUpgradeCost(r, { ...n, level: firstLevel(r) }, copyLevel(r, n, full) - firstLevel(r));
  }, 0);
}
/** So viel gibt es beim Abbauen zurück: die Hälfte des Ausbaus, geschenkte Stufen zählen nicht */
export const dwRefund = (r: DwRun, node: DwNode) =>
  Math.floor((DW_KINDS[node.k].cost + dwUpgradeCost(r, { ...node, level: firstLevel(r) }, Math.max(0, node.level - firstLevel(r)))) / 2);
export const dwLabCost = (r: DwRun, i: number) => DW_LABS[i].cost;
export const dwLabOpen = (r: DwRun, i: number) => (DW_LABS[i].needs ?? []).every((id) => dwLab(r, id));
/** Trainingsdaten für die nächste KI-Stufe */
export const dwAiNeed = (r: DwRun) => 20_000 * 5 ** r.ai;
const CORE = 2e5;
/** Rechenkerne, die ein Umzug jetzt brächte */
export const dwCores = (r: DwRun) => Math.max(0, Math.floor((r.total / CORE) ** 0.3) - r.cores);
export const dwNextCore = (r: DwRun) => CORE * (r.cores + 1) ** (1 / 0.3);

// ------------------------------------------------------------------ Durchsatz

export interface DwNodeFlow {
  /** Durchsatz höchstens und gerade, in MB/s */
  cap: number;
  use: number;
  /** none = nichts angeschlossen oder es kommt nichts an, wrong = falsche Dateien, full = ausgelastet, wait = wartet auf das nächste Modul */
  state: "ok" | "none" | "wrong" | "full" | "wait";
}
export interface DwCableFlow {
  mb: number;
  files: number;
  /** häufigste Sorte, -1 = leer */
  key: number;
  /** Dateiarten mit ihrem Anteil an den MB, größter zuerst */
  mix: [file: number, share: number][];
  /** alles, was ankommt, passt nicht */
  wrong: boolean;
}
export interface DwFlow {
  nodes: Record<number, DwNodeFlow>;
  cables: DwCableFlow[];
  /** hochgeladene Dateien pro Sekunde je Sorte */
  sold: [key: number, files: number][];
  /** pro Sekunde: Credits aus Uploads, Wissen, Wert für die Mediathek, Trainingsdaten */
  credits: number;
  know: number;
  media: number;
  data: number;
  used: number;
  supply: number;
  /** 1 = genug Strom, darunter läuft alles entsprechend langsamer */
  speed: number;
}
type Stream = Map<number, number>;
const add = (s: Stream, key: number, n: number) => void (n > 0 && s.set(key, (s.get(key) ?? 0) + n));

/** Was ein Modul mit einer Datei macht; null = kommt nicht heraus */
function treat(kind: number, key: number): number {
  const tags = dwTags(key);
  const hidden = tags & (DW_TAG.packed | DW_TAG.locked);
  switch (kind) {
    // In gepackte und verschlüsselte Dateien kann niemand hineinsehen
    case K.scan: return hidden || tags & DW_TAG.virus ? key : key | DW_TAG.checked;
    case K.clean: return hidden || !(tags & DW_TAG.virus) ? key : (key & ~DW_TAG.virus) | DW_TAG.checked;
    case K.plus: return hidden ? key : key | DW_TAG.plus;
    // Verschlüsseltes sieht aus wie Zufall und lässt sich nicht mehr packen
    case K.pack: return tags & DW_TAG.locked ? key : key | DW_TAG.packed;
    case K.lock: return key | DW_TAG.locked;
    default: return key;
  }
}
/** Passt die Datei in diesen Anschluss? Nur das Studio ist wählerisch: richtige Dateiart, nicht gepackt, nicht verschlüsselt */
const accepts = (node: DwNode, input: number, key: number) =>
  node.k !== K.studio || (DW_FILES[node.set].parts?.[input] === dwFile(key) && !(key & (DW_TAG.packed | DW_TAG.locked)));

/** Module so sortiert, dass jedes nach seinen Zulieferern kommt */
function ordered(nodes: DwNode[], cables: DwCable[]): DwNode[] {
  const waits = new Map(nodes.map((n) => [n.id, 0]));
  for (const c of cables) waits.set(c[2], waits.get(c[2])! + 1);
  const out = nodes.filter((n) => !waits.get(n.id));
  for (let i = 0; i < out.length; i++) {
    for (const c of cables) {
      if (c[0] !== out[i].id) continue;
      const left = waits.get(c[2])! - 1;
      waits.set(c[2], left);
      if (!left) out.push(nodes.find((n) => n.id === c[2])!);
    }
  }
  return out;
}

/** Teilt room gerecht auf: Wer weniger braucht, bekommt alles, der Rest teilt sich gleichmäßig auf die anderen auf */
function fair(room: number, offers: [cable: number, mb: number][]): [cable: number, mb: number][] {
  let left = room;
  return [...offers].sort((a, b) => a[1] - b[1] || a[0] - b[0]).map(([i, mb], j) => {
    const part = Math.min(mb, left / (offers.length - j));
    left -= part;
    return [i, part];
  });
}

function compute(r: DwRun): DwFlow {
  const order = ordered(r.nodes, r.cables);
  const used = r.nodes.reduce((sum, n) => sum + dwWatt(r, n.k, n.level), 0);
  const supply = dwSupply(r);
  const speed = Math.min(1, supply / used || 1);
  const caps = new Map(r.nodes.map((n) => [n.id, dwCap(r, n.k, n.level) * speed]));
  const from = new Map<string, number[]>();
  r.cables.forEach((c, i) => from.set(`${c[0]}.${c[1]}`, [...(from.get(`${c[0]}.${c[1]}`) ?? []), i]));
  /** Grenzen der Studio-Eingänge aus dem vorigen Durchgang: Was keinen Partner findet, bleibt für andere übrig */
  let limits = new Map<string, number>();
  let flow!: DwFlow;
  const studios = r.nodes.some((n) => n.k === K.studio);
  const into = new Map<string, number[]>();
  r.cables.forEach((c, i) => into.set(`${c[2]}.${c[3]}`, [...(into.get(`${c[2]}.${c[3]}`) ?? []), i]));
  const shared = [...into.values()].some((l) => l.length > 1);
  /** Platz, der für Kabel an einem gemeinsamen Eingang freigehalten wird, aus dem vorigen Durchgang */
  let kept = new Map<number, number>();

  for (let round = 0; round < (studios ? 6 : shared ? 4 : 1); round++) {
    // Rückwärts: Wie viel MB/s nimmt jeder Eingang höchstens ab?
    const want = new Map<number, number>();
    const room = new Map<string, number>();
    const asked = (id: number, out: number) => (from.get(`${id}.${out}`) ?? []).reduce((sum, i) => sum + (room.get(`${r.cables[i][2]}.${r.cables[i][3]}`) ?? 0), 0);
    for (const n of [...order].reverse()) {
      const cap = caps.get(n.id)!;
      const kind = DW_KINDS[n.k];
      let take = cap;
      if (kind.outs) {
        const share = dwVirusShare(r);
        const main = asked(n.id, 0);
        if (n.k === K.scan) take = from.has(`${n.id}.0`) ? main / (1 - share) : asked(n.id, 1) / share;
        else take = main / (n.k === K.plus ? PLUS_SIZE : n.k === K.pack ? dwPackRatio(r) : 1);
      }
      take = Math.min(cap, take);
      want.set(n.id, take);
      if (n.k === K.studio) {
        const [a, b] = DW_FILES[n.set].parts!.map((f) => DW_FILES[f].size);
        room.set(`${n.id}.0`, Math.min((take * a) / (a + b), limits.get(`${n.id}.0`) ?? Infinity));
        room.set(`${n.id}.1`, Math.min((take * b) / (a + b), limits.get(`${n.id}.1`) ?? Infinity));
      } else room.set(`${n.id}.0`, take);
    }

    const full = new Map(room);
    /** So viel könnte jedes Kabel liefern, wenn am Ende genug Platz wäre */
    const offer = new Map<number, number>();
    const sent = new Set<number>();
    // Vorwärts: Dateien verteilen
    flow = { nodes: {}, cables: r.cables.map(() => ({ mb: 0, files: 0, key: -1, mix: [], wrong: false })), sold: [], credits: 0, know: 0, media: 0, data: 0, used, supply, speed };
    const inbox = new Map<string, Stream>();
    const mbOf = (s: Stream) => [...s].reduce((sum, [key, f]) => sum + f * dwSize(r, key), 0);
    const send = (id: number, out: number, stream: Stream) => {
      const mb = mbOf(stream);
      if (!mb) return;
      const list = (from.get(`${id}.${out}`) ?? []).map((i) => {
        const to = `${r.cables[i][2]}.${r.cables[i][3]}`;
        const others = into.get(to)!.reduce((sum, j) => sum + (j === i || sent.has(j) ? 0 : (kept.get(j) ?? 0)), 0);
        return { i, to, most: Math.max(0, room.get(to)! - others) };
      }).sort((a, b) => a.most - b.most || a.i - b.i);
      let left = mb;
      list.forEach(({ i, to, most }, j) => {
        const [, , target, input] = r.cables[i];
        const share = Math.min(most, left / (list.length - j));
        const node = dwNode(r, target)!;
        const box = inbox.get(to) ?? new Map();
        const cable = flow.cables[i];
        const files = new Map<number, number>();
        let top = 0;
        for (const [key, f] of stream) {
          if (!accepts(node, input, key)) continue;
          const part = (f * share) / mb;
          add(box, key, part);
          cable.files += part;
          cable.mb += part * dwSize(r, key);
          add(files, dwFile(key), part * dwSize(r, key));
          if (part > top) [top, cable.key] = [part, key];
        }
        if (cable.mb) cable.mix = [...files].map(([file, n]): [number, number] => [file, n / cable.mb]).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
        cable.wrong = ![...stream.keys()].some((key) => accepts(node, input, key));
        inbox.set(to, box);
        room.set(to, Math.max(0, room.get(to)! - share));
        sent.add(i);
        offer.set(i, left / (list.length - j));
        left -= share;
      });
    };
    const next = new Map<string, number>();
    for (const n of order) {
      const cap = caps.get(n.id)!;
      const box = inbox.get(`${n.id}.0`) ?? new Map<number, number>();
      let use = mbOf(box);
      const out: Stream = new Map();
      if (n.k === K.down) {
        use = want.get(n.id)!;
        const files = use / DW_FILES[n.set].size;
        const share = dwVirusShare(r);
        add(out, dwKey(n.set, 0), files * (1 - share));
        add(out, dwKey(n.set, DW_TAG.virus), files * share);
        send(n.id, 0, out);
      } else if (n.k === K.studio) {
        const other = inbox.get(`${n.id}.1`) ?? new Map<number, number>();
        const count = (s: Stream) => [...s.values()].reduce((a, b) => a + b, 0);
        const [a, b] = [count(box), count(other)];
        const files = Math.min(a, b);
        next.set(`${n.id}.0`, a ? (use * files) / a : 0);
        next.set(`${n.id}.1`, b ? (mbOf(other) * files) / b : 0);
        use = files ? next.get(`${n.id}.0`)! + next.get(`${n.id}.1`)! : 0;
        // Befallen, sobald ein Teil befallen ist; geprüft und veredelt nur, wenn beide es sind
        for (const [x, f] of box) for (const [y, g] of other) add(out, dwKey(n.set, ((x | y) & DW_TAG.virus) | (x & y & (DW_TAG.checked | DW_TAG.plus))), (files * f * g) / (a * b));
        send(n.id, 0, out);
      } else if (n.k === K.scan) {
        const bad: Stream = new Map();
        for (const [key, f] of box) {
          const seen = treat(n.k, key);
          add(seen & DW_TAG.virus && !(seen & (DW_TAG.packed | DW_TAG.locked)) ? bad : out, seen, f);
        }
        send(n.id, 0, out);
        send(n.id, 1, bad);
      } else if (DW_KINDS[n.k].outs) {
        for (const [key, f] of box) add(out, treat(n.k, key), f);
        send(n.id, 0, out);
      } else {
        for (const [key, f] of box) {
          if (n.k === K.up) {
            flow.credits += f * dwValue(r, key);
            flow.sold.push([key, f]);
          } else if (n.k === K.lab) flow.know += f * learn(r, key);
          else if (n.k === K.media) flow.media += f * dwValue(r, key);
          else flow.data += f * DW_FILES[dwFile(key)].value ** 0.7 * tagsValue(r, key);
        }
      }
      const cables = r.cables.map((c, i) => [c, flow.cables[i]] as const).filter(([c]) => c[2] === n.id);
      const open = DW_KINDS[n.k].outs > 0 && !from.has(`${n.id}.0`) && !from.has(`${n.id}.1`);
      flow.nodes[n.id] = {
        cap, use,
        state: cables.some(([, f]) => f.wrong) ? "wrong" : open || use <= cap * 1e-9 ? "none" : use >= cap * 0.995 ? "full" : want.get(n.id)! < cap * 0.995 && use >= want.get(n.id)! * 0.995 ? "wait" : "ok",
      };
    }
    limits = next;
    kept = new Map([...into].flatMap(([to, l]) => (l.length > 1 ? fair(full.get(to)!, l.map((i) => [i, offer.get(i) ?? 0])) : [])));
  }
  return flow;
}

const memo = new WeakMap<DwNode[], { r: DwRun; flow: DwFlow }>();
/** Durchsatz des ganzen Aufbaus. Wird nur neu ausgerechnet, wenn sich etwas geändert hat, das dafür zählt. */
export function dwFlow(r: DwRun): DwFlow {
  const old = memo.get(r.nodes);
  if (old && (["cables", "labs", "perks", "power", "ai", "cores", "goals"] as const).every((k) => old.r[k] === r[k])) return old.flow;
  const flow = compute(r);
  memo.set(r.nodes, { r: { ...r }, flow });
  return flow;
}

const mediaGain = (r: DwRun) => (dwLab(r, "recommend") ? 3 : 1.8);
/** Credits pro Sekunde: Uploads und Mediathek */
export const dwMediaRate = (r: DwRun) => (r.media / MEDIA_S) * mediaGain(r);
export const dwRate = (r: DwRun) => dwFlow(r).credits + dwMediaRate(r);

const matches = (job: DwJob, key: number) => dwFile(key) === job.file && (dwTags(key) & job.tags) === job.tags && !(key & DW_TAG.virus);

/** Volle Sekunden zwischen zwei Schritten: nach fünf Minuten ohne Lebenszeichen läuft es mit halber Kraft weiter, höchstens acht Stunden */
export function dwAway(r: DwRun, ms: number): number {
  const night = dwHas(r, "night");
  const away = Math.min(Math.max(0, ms - AWAY_AFTER), (dwHas(r, "weekend") ? 72 : night ? 24 : 8) * HOUR);
  return (Math.min(ms, AWAY_AFTER) + away * (night ? 1 : 0.5)) / 1000;
}
function earn(r: DwRun, n: number) {
  r.credits = Math.min(MAX, r.credits + n);
  r.total = Math.min(MAX, r.total + n);
}
/** Rechnet bis zur Zeit at weiter */
export function dwTo(r: DwRun, at: number) {
  if (!r.start || at <= r.t) return;
  const s = dwAway(r, at - r.t);
  const f = dwFlow(r);
  // Mediathek: Zufluss f.media, Abfluss media / MEDIA_S, der Abfluss wird ausgezahlt
  const level = f.media * MEDIA_S;
  const fade = 1 - Math.exp(-s / MEDIA_S);
  const paid = level * (s / MEDIA_S) + (r.media - level) * fade;
  r.media += (level - r.media) * fade;
  earn(r, f.credits * s + paid * mediaGain(r));
  r.know = Math.min(MAX, r.know + f.know * s);
  r.data = Math.min(MAX, r.data + f.data * s);
  r.files += f.sold.reduce((sum, [, n]) => sum + n, 0) * s;
  r.jobs = r.jobs.map((j) => ({ ...j, got: Math.min(j.need, j.got + f.sold.reduce((sum, [key, n]) => (matches(j, key) ? sum + n * s : sum), 0)) }));
  r.t = at;
}

// ------------------------------------------------------------------ Aufträge

/** Auf zwei Stellen gerundet, damit Mengen und Preise glatt aussehen */
function smooth(n: number): number {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  return Math.max(1, Math.round(n / step) * step);
}
function newJob(r: DwRun, seed: number): DwJob {
  const rnd = arcadeRandom(seed + ++r.jobNo * 6113);
  const known = DW_FILES.map((_, i) => i).filter((i) => dwKnows(r, i));
  // Die neuesten Dateiarten kommen öfter dran
  const file = known[Math.max(rnd(known.length), rnd(known.length))];
  let tags = 0;
  for (const [id, tag] of [["scan", DW_TAG.checked], ["plus", DW_TAG.plus], ["pack", DW_TAG.packed], ["lock", DW_TAG.locked]] as const) if (dwLab(r, id) && rnd(5) < 2) tags |= tag;
  const worth = Math.max(40, dwRate(r) * (150 + rnd(180)));
  const pay = r.jobNo > 1 && rnd(3) === 0 ? "know" : "credits";
  const extra = 2 + 0.4 * Object.values(DW_TAG).filter((tag) => tags & tag).length;
  return {
    file, tags, need: Math.max(5, smooth(worth / dwValue(r, dwKey(file, tags)))), got: 0, pay,
    reward: smooth(pay === "know" ? Math.max(15, dwFlow(r).know * 400) * extra : worth * extra),
  };
}
const collect = (r: DwRun, seed: number, i: number) => {
  const job = r.jobs[i];
  const reward = job.reward * (dwHas(r, "clerk") ? 1.5 : 1);
  if (job.pay === "know") r.know += reward;
  else earn(r, reward);
  r.done++;
  r.jobs = r.jobs.map((j, k) => (k === i ? newJob(r, seed) : j));
};

// -------------------------------------------------------------------- Schritte

export function dwGoalValue(r: DwRun, kind: DwGoalKind): number {
  switch (kind) {
    case "total": return r.total;
    case "files": return r.files;
    case "modules": return r.nodes.length;
    case "kinds": return new Set(r.nodes.map((n) => n.k)).size;
    case "level": return r.nodes.reduce((top, n) => Math.max(top, n.level), 0);
    case "speed": return Object.entries(dwFlow(r).nodes).reduce((sum, [id, f]) => (dwNode(r, Number(id))!.k === K.up ? sum + f.use : sum), 0);
    case "labs": return r.labs.length;
    case "jobs": return r.done;
    case "ai": return r.ai;
    case "moves": return r.moves;
    case "perks": return r.perks.length;
  }
}
/** Führt ein Kabel im Kreis, wenn von to schon ein Weg nach from führt */
function circle(cables: DwCable[], from: number, to: number): boolean {
  const seen = [to];
  for (const id of seen) {
    if (id === from) return true;
    for (const c of cables) if (c[0] === id && !seen.includes(c[2])) seen.push(c[2]);
  }
  return false;
}
/** Warum sich ein Kabel nicht stecken lässt; null = geht */
export function dwCableError(r: DwRun, [from, out, to, input]: DwCable): "port" | "double" | "circle" | "many" | null {
  const [a, b] = [dwNode(r, from), dwNode(r, to)];
  if (!a || !b || !(out >= 0 && out < DW_KINDS[a.k].outs) || !(input >= 0 && input < DW_KINDS[b.k].ins)) return "port";
  if (r.cables.some((c) => c[0] === from && c[1] === out && c[2] === to && c[3] === input)) return "double";
  if (r.cables.length >= MAX_CABLES) return "many";
  return circle(r.cables, from, to) ? "circle" : null;
}
function pay(r: DwRun, cost: number): boolean {
  // Rundungsreste zwischen verschiedenen Browsern sollen keinen Kauf verhindern
  if (r.credits < cost * (1 - 1e-9)) return false;
  r.credits = Math.max(0, r.credits - cost);
  return true;
}

export interface DwResult {
  /** neue Erfolge */
  goals: number[];
}
/** Führt einen Schritt aus; null = geht nicht. Danach kann nur die Uhr weitergelaufen sein. */
export function dwStep(r: DwRun, seed: number, step: DwStep): DwResult | null {
  const [kind, at, a = -1, b = -1, c = -1, d = -1] = step;
  if (!Number.isSafeInteger(at) || at < r.t || step.length > (kind === "v" ? 4 + MAX_GROUP : kind === "y" ? 5 + MAX_GROUP : 6) || !step.slice(2).every(Number.isSafeInteger)) return null;
  if (!r.start) {
    r.start = r.t = at;
    for (let i = 0; i < DW_JOBS; i++) r.jobs = [...r.jobs, newJob(r, seed)];
  }
  dwTo(r, at);
  r.area = dwAreaLevel(r);
  const node = dwNode(r, a);
  const change = (id: number, v: Partial<DwNode>) => (r.nodes = r.nodes.map((n) => (n.id === id ? { ...n, ...v } : n)));
  switch (kind) {
    case "h":
      break;
    case "a": {
      const k = DW_KINDS[a];
      if (!k || !dwLab(r, k.know) || r.nodes.length >= dwSpace(r) || !pay(r, dwPrice(r, a))) return null;
      r.nodes = [...r.nodes, { id: r.next++, k: a, level: firstLevel(r), ...dwPlace(r, b, c), set: dwChoices(r, a).at(-1) ?? 0 }];
      break;
    }
    case "m":
      if (!node) return null;
      change(a, dwPlace(r, b, c));
      break;
    case "v": {
      const ids = step.slice(4) as number[];
      if (!ids.length || !ids.every((id) => dwNode(r, id))) return null;
      const [dx, dy] = dwShift(r, ids, a, b);
      r.nodes = r.nodes.map((n) => (ids.includes(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n));
      break;
    }
    case "y": {
      const ids = step.slice(5) as number[];
      const from = r.nodes.filter((n) => ids.includes(n.id));
      const wires = r.cables.filter((x) => ids.includes(x[0]) && ids.includes(x[2]));
      if (!ids.length || from.length !== ids.length || (a !== 0 && a !== 1)) return null;
      const [dx, dy] = dwShift(r, ids, b, c);
      if (dx !== b || dy !== c || r.nodes.length + ids.length > dwSpace(r) || r.cables.length + wires.length > MAX_CABLES) return null;
      if (!pay(r, dwCopyCost(r, ids, a === 1))) return null;
      const twin = new Map(from.map((n) => [n.id, r.next++]));
      r.nodes = [...r.nodes, ...from.map((n) => ({ ...n, id: twin.get(n.id)!, level: copyLevel(r, n, a === 1), x: n.x + dx, y: n.y + dy }))];
      r.cables = [...r.cables, ...wires.map(([p, out, q, input]): DwCable => [twin.get(p)!, out, twin.get(q)!, input])];
      break;
    }
    case "d":
      if (!node) return null;
      r.credits += dwRefund(r, node);
      r.nodes = r.nodes.filter((n) => n.id !== a);
      r.cables = r.cables.filter((x) => x[0] !== a && x[2] !== a);
      break;
    case "c":
      if (dwCableError(r, [a, b, c, d])) return null;
      r.cables = [...r.cables, [a, b, c, d]];
      break;
    case "x": {
      const rest = r.cables.filter((x) => !(x[0] === a && x[1] === b && x[2] === c && x[3] === d));
      if (rest.length === r.cables.length) return null;
      r.cables = rest;
      break;
    }
    case "u":
      if (!node || b < 1 || node.level + b > MAX_LEVEL || !pay(r, dwUpgradeCost(r, node, b))) return null;
      change(a, { level: node.level + b });
      break;
    case "s":
      if (!node || !dwChoices(r, node.k).includes(b)) return null;
      change(a, { set: b });
      break;
    case "r":
      if (!DW_LABS[a] || r.labs.includes(a) || !dwLabOpen(r, a) || r.know < dwLabCost(r, a) * (1 - 1e-9)) return null;
      r.know = Math.max(0, r.know - dwLabCost(r, a));
      r.labs = [...r.labs, a];
      break;
    case "p":
      if (!pay(r, dwPowerCost(r))) return null;
      r.power++;
      break;
    case "w": {
      const cost = dwSpaceCost(r);
      if (cost === null || !pay(r, cost)) return null;
      r.space++;
      break;
    }
    case "f": {
      const cost = dwAreaCost(r);
      if (cost === null || !pay(r, cost)) return null;
      r.area++;
      break;
    }
    case "o":
      // Rundungsreste: sichtbar fertig heißt fertig
      if (!r.jobs[a] || r.jobs[a].got < r.jobs[a].need * (1 - 1e-9)) return null;
      collect(r, seed, a);
      break;
    case "n":
      if (!r.jobs[a] || at < r.swap) return null;
      r.jobs = r.jobs.map((j, i) => (i === a ? newJob(r, seed) : j));
      r.swap = at + DW_SWAP_MS;
      break;
    case "t":
      if (r.data < dwAiNeed(r) * (1 - 1e-9)) return null;
      r.data = Math.max(0, r.data - dwAiNeed(r));
      r.ai++;
      break;
    case "g": {
      const more = dwCores(r);
      if (!more) return null;
      const level = firstLevel(r);
      Object.assign(r, {
        cores: r.cores + more, moves: r.moves + 1, credits: dwHas(r, "seed") ? 5_000 * (r.moves + 1) : 60, know: 0, media: 0, data: 0,
        ai: dwHas(r, "memory") ? Math.floor(r.ai / 2) : 0, power: Math.floor(r.power / 2), nodes: r.nodes.map((n) => ({ ...n, level })),
      });
      // Aufträge passen zum alten Umsatz
      for (let i = 0; i < DW_JOBS; i++) r.jobs = r.jobs.map((j, k) => (k === i ? newJob(r, seed) : j));
      break;
    }
    case "k":
      if (!DW_PERKS[a] || r.perks.includes(a) || r.cores - r.spent < DW_PERKS[a].cost) return null;
      r.spent += DW_PERKS[a].cost;
      r.perks = [...r.perks, a];
      break;
    default:
      return null;
  }
  if (dwHas(r, "clerk")) r.jobs.forEach((j, i) => j.got >= j.need && collect(r, seed, i));
  const goals = DW_GOALS.flatMap(([k, n], i) => (!r.goals.includes(i) && dwGoalValue(r, k) >= n ? [i] : []));
  if (goals.length) r.goals = [...r.goals, ...goals];
  r.n++;
  return { goals };
}
