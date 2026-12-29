// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Rubbelkiosk": die Lose. Was unter der Schicht liegt, hängt nur von Startwert, Losnummer und Glück ab.
import { arcadeRandom } from "./blocks";

/**
 * Spielregel eines Loses:
 * sum = Felder zählen zusammen, three = drei gleiche, match = eigene Zahl ist Glückszahl, storm = Blitze ziehen ab,
 * duel = eigener Würfel höher, cave = aufhören, bevor der Stein fällt, pick = nur drei Felder öffnen,
 * oven = Summe mal Ofen, bingo = volle Reihen, comet = Kometen halbieren, Sterne verdoppeln, vault = alle drei Schlüssel
 */
export type ScratchRule = "sum" | "three" | "match" | "storm" | "duel" | "cave" | "pick" | "oven" | "bingo" | "comet" | "vault";
/** Lose nach Preis. Reihenfolge nicht ändern, nur hinten anfügen: Spielstände merken sich die Nummern */
export const SCRATCH_TICKETS: { id: string; rule: ScratchRule; price: number; cells: number; cols: number }[] = [
  { id: "trial", rule: "sum", price: 0, cells: 3, cols: 3 },
  { id: "clover", rule: "sum", price: 5, cells: 6, cols: 3 },
  { id: "fruit", rule: "three", price: 40, cells: 9, cols: 3 },
  { id: "numbers", rule: "match", price: 350, cells: 8, cols: 4 },
  { id: "weather", rule: "storm", price: 3_000, cells: 9, cols: 3 },
  { id: "dice", rule: "duel", price: 28_000, cells: 6, cols: 3 },
  { id: "cave", rule: "cave", price: 260_000, cells: 12, cols: 4 },
  { id: "wishes", rule: "pick", price: 2.6e6, cells: 9, cols: 3 },
  { id: "bakery", rule: "oven", price: 2.8e7, cells: 7, cols: 4 },
  { id: "aquarium", rule: "bingo", price: 3.2e8, cells: 16, cols: 4 },
  { id: "stars", rule: "comet", price: 4e9, cells: 12, cols: 4 },
  { id: "vault", rule: "vault", price: 5e10, cells: 3, cols: 3 },
];
export const SCRATCH_STICKERS = 24;
/** So viele Sticker gehören zu einer Serie */
export const SCRATCH_SERIES = 6;
export const SCRATCH_PICKS = 3;

/** Feld: Symbol k (0 = Niete), Wert v als Vielfaches des Lospreises, Zahl n */
export interface ScratchCell {
  k: number;
  v: number;
  n?: number;
}
export interface ScratchTicket {
  cells: ScratchCell[];
  gold: boolean;
  /** Nummer des Stickers oder -1 */
  sticker: number;
  /** Für den Trostpreis: 0–99 */
  second: number;
}

/** Gewinne der Obstsorten bei drei gleichen */
export const SCRATCH_FRUITS = [1.5, 2, 3, 5, 9, 20];
/** Höhle: Gewinn nach so vielen sicheren Feldern */
export const SCRATCH_CAVE = [0, 1.55, 2.4, 3.7, 5.8, 9.5, 17, 34, 85, 340, 340, 340];
const WISHES = [0, 0, 0, 0.1, 0.2, 0.3, 0.5, 0.7];

/** Würfelt das Los Nummer no der Sorte i aus. luck = Glück ab 0, golden = Chance auf ein goldenes Los in Prozent */
export function scratchTicket(seed: number, i: number, no: number, luck: number, golden = 4): ScratchTicket {
  const rnd = arcadeRandom(seed + no * 7919 + i * 104_729);
  const t = SCRATCH_TICKETS[i];
  const good = 1 + 0.04 * luck;
  const chance = (p: number) => rnd(10_000) < p * 10_000;
  // Hängt nur von der Nummer ab: Ein Los gegen eine andere Sorte zu tauschen, macht es nicht golden
  const fate = arcadeRandom(seed + no * 15_485_863 + 77);
  const of = (list: number[]) => list[rnd(list.length)];
  const mix = <T,>(list: T[]): T[] => {
    for (let a = list.length - 1; a > 0; a--) {
      const b = rnd(a + 1);
      [list[a], list[b]] = [list[b], list[a]];
    }
    return list;
  };
  const many = (n: number, f: (j: number) => ScratchCell) => Array.from({ length: n }, (_, j) => f(j));
  const out: ScratchTicket = { cells: [], gold: fate(100) < golden, sticker: fate(100) < 3 ? fate(SCRATCH_STICKERS) : -1, second: fate(100) };
  const blank = { k: 0, v: 0 };
  switch (t.rule) {
    case "sum": {
      const p = t.price ? 0.42 : 0.7;
      out.cells = many(t.cells, () => {
        if (!chance(Math.min(0.95, p * good))) return blank;
        const v = t.price ? of([0.2, 0.2, 0.3, 0.3, 0.5, 0.5, 0.8, 1.2]) : of([1, 1, 1, 2, 2, 3]);
        return { k: v >= (t.price ? 0.8 : 3) ? 2 : 1, v };
      });
      break;
    }
    case "three": {
      const kinds = SCRATCH_FRUITS.map((_, k) => k);
      const win = chance(Math.min(0.92, 0.31 * good)) ? of([0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 3, 3, 4, 5]) : -1;
      const rest = mix(kinds.filter((k) => k !== win).flatMap((k) => [k, k]));
      out.cells = mix([...(win < 0 ? [] : [win, win, win]), ...rest].slice(0, 9)).map((k) => ({ k: k + 1, v: SCRATCH_FRUITS[k] }));
      break;
    }
    case "match": {
      const all = mix(Array.from({ length: 30 }, (_, n) => n + 1));
      const lucky = all.slice(0, 2);
      out.cells = many(8, (j) => {
        if (j < 2) return { k: 2, v: 0, n: lucky[j] };
        const v = of([0.5, 0.5, 1, 1, 1, 2, 2, 4]);
        return { k: 1, v, n: chance(Math.min(0.5, 0.135 * good)) ? of(lucky) : all[j] };
      });
      break;
    }
    case "storm":
      out.cells = many(9, () => (chance(Math.min(0.75, 0.45 * good)) ? { k: 1, v: of([0.2, 0.3, 0.4, 0.5, 0.7]) } : chance(0.35) ? { k: 2, v: -of([0.2, 0.3, 0.4]) } : blank));
      break;
    case "duel": {
      const mine = many(3, () => {
        const v = of([0.6, 0.8, 0.8, 1, 1.5]);
        let n = 1 + rnd(6);
        for (const p of [0.04, 0.03, 0.02]) if (chance(Math.min(0.9, p * luck))) n = Math.max(n, 1 + rnd(6));
        return { k: 2, v, n };
      });
      out.cells = [...many(3, () => ({ k: 1, v: 0, n: 1 + rnd(6) })), ...mine];
      break;
    }
    case "cave": {
      const rocks = chance(Math.min(0.9, 0.05 * luck)) ? 2 : 3;
      out.cells = mix(many(12, (j) => (j < rocks ? { k: 2, v: 0 } : { k: 1, v: 1 })));
      break;
    }
    case "pick":
      // Mit mehr Glück werden aus Nieten kleine Preise
      out.cells = mix(WISHES.map((v) => (v || !chance(Math.min(0.9, 0.04 * luck)) ? v : 0.7)).concat(of([1.5, 2, 2, 4]))).map((v) => ({ k: v >= 1.5 ? 3 : v >= 0.5 ? 2 : v ? 1 : 0, v }));
      break;
    case "oven":
      out.cells = [...many(6, () => (chance(Math.min(0.9, 0.38 * good)) ? { k: 1 + rnd(3), v: of([0.1, 0.2, 0.2, 0.3, 0.4]) } : blank)), { k: 4, v: 0, n: of([1, 1, 1, 2, 2, 3, 5]) }];
      break;
    case "bingo":
      out.cells = many(16, () => (chance(Math.min(0.85, 0.55 + 0.005 * luck)) ? { k: 1 + rnd(3), v: 1 } : blank));
      break;
    case "comet":
      out.cells = many(12, () => (chance(Math.min(0.75, 0.33 * good)) ? { k: 1, v: of([0.2, 0.3, 0.4, 0.6]) } : chance(0.18) ? { k: 2, v: 0 } : chance(0.08) ? { k: 3, v: 0 } : blank));
      break;
    case "vault":
      out.cells = many(3, () => ({ k: chance(Math.min(0.85, 0.38 * good ** 0.45)) ? 1 : 0, v: 0 }));
      break;
  }
  return out;
}

const LINES = [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11], [12, 13, 14, 15], [0, 4, 8, 12], [1, 5, 9, 13], [2, 6, 10, 14], [3, 7, 11, 15], [0, 5, 10, 15], [3, 6, 9, 12]];
/** Preis einer vollen Reihe im Aquarium und des offenen Tresors */
export const SCRATCH_LINE = 1.35;
export const SCRATCH_VAULT = 25;
/** Volle Reihen im Aquarium */
export const scratchLines = (cells: ScratchCell[], open: number[]) => LINES.filter((l) => l.every((c) => cells[c].k && open.includes(c)));

/** Gewinn der offenen Felder als Vielfaches des Lospreises, bei Blitzen auch unter null */
export function scratchValue(i: number, cells: ScratchCell[], open: number[]): number {
  const seen = open.map((c) => cells[c]);
  const sum = seen.reduce((a, c) => a + c.v, 0);
  switch (SCRATCH_TICKETS[i].rule) {
    case "sum":
    case "storm":
    case "pick":
      return sum;
    case "three":
      return SCRATCH_FRUITS.reduce((top, v, k) => (seen.filter((c) => c.k === k + 1).length >= 3 ? top + v : top), 0);
    case "match": {
      const lucky = open.filter((c) => c < 2).map((c) => cells[c].n);
      return open.reduce((a, c) => (c >= 2 && lucky.includes(cells[c].n) ? a + cells[c].v : a), 0);
    }
    case "duel": {
      const won = [0, 1, 2].filter((d) => open.includes(d) && open.includes(d + 3) && cells[d + 3].n! > cells[d].n!);
      return won.reduce((a, d) => a + cells[d + 3].v, 0) * (won.length === 3 ? 2 : 1);
    }
    case "cave":
      return seen.some((c) => c.k === 2) ? 0 : SCRATCH_CAVE[open.length];
    case "oven":
      return sum * (seen.find((c) => c.k === 4)?.n ?? 1);
    case "bingo":
      return scratchLines(cells, open).length * SCRATCH_LINE;
    case "comet":
      return seen.reduce((a, c) => (c.k === 2 ? a / 2 : c.k === 3 ? a * 2 : a), sum);
    case "vault":
      return seen.filter((c) => c.k).length === 3 ? SCRATCH_VAULT : 0;
  }
}
/** Lässt sich an diesem Los noch etwas öffnen? */
export function scratchOver(i: number, cells: ScratchCell[], open: number[]): boolean {
  const { rule } = SCRATCH_TICKETS[i];
  if (rule === "pick") return open.length >= SCRATCH_PICKS;
  if (rule === "cave") return open.some((c) => cells[c].k === 2) || open.length >= cells.filter((c) => c.k === 1).length;
  return open.length >= cells.length;
}
/** Welche Felder ein Roboter oder der Laubbläser öffnet; careful = lässt Felder liegen, die etwas kosten */
export function scratchSweep(i: number, cells: ScratchCell[], open: number[] = [], careful = false): number[] {
  const rest = cells.map((_, c) => c).filter((c) => !open.includes(c));
  const { rule } = SCRATCH_TICKETS[i];
  if (rule === "pick") return rest.slice(0, SCRATCH_PICKS - open.length);
  if (rule === "cave") return rest.slice(0, Math.max(0, 3 - open.length));
  return careful && (rule === "storm" || rule === "comet") ? rest.filter((c) => cells[c].k !== 2) : rest;
}

const averages = new Map<string, number>();
/** Durchschnittlicher Gewinn eines Loses, wenn ein Roboter rubbelt: 3.000 feste Lose, überall dasselbe Ergebnis */
export function scratchAverage(i: number, luck: number, careful: boolean): number {
  const key = `${i}/${luck}/${careful}`;
  let sum = averages.get(key);
  if (sum === undefined) {
    sum = 0;
    for (let no = 0; no < 3000; no++) {
      const { cells } = scratchTicket(4242, i, no, luck);
      sum += scratchValue(i, cells, scratchSweep(i, cells, [], careful)) / 3000;
    }
    averages.set(key, sum);
  }
  return sum;
}
