// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Wasser sortieren": gefärbtes Wasser umgießen, bis in jedem Glas nur noch eine Farbe ist.
import { arcadeRandom } from "./blocks";

export const WATER_SIZE = 4;
/** Farben je Schwierigkeit; dazu kommen zwei leere Gläser */
export const WATER_COLORS: Record<string, number> = { easy: 5, medium: 8, hard: 11 };
/** Gläser mit Farben von unten nach oben */
export type WaterTubes = number[][];

export const waterDone = (t: WaterTubes) => t.every((g) => !g.length || (g.length === WATER_SIZE && g.every((c) => c === g[0])));
/** So viele Schichten lassen sich umgießen, 0 = geht nicht */
export function waterAmount(t: WaterTubes, from: number, to: number): number {
  const [a, b] = [t[from], t[to]];
  if (from === to || !a?.length || !b || b.length >= WATER_SIZE) return 0;
  const c = a[a.length - 1];
  if (b.length && b[b.length - 1] !== c) return 0;
  let n = 0;
  while (n < a.length && a[a.length - 1 - n] === c) n++;
  return Math.min(n, WATER_SIZE - b.length);
}
export function pourWater(t: WaterTubes, from: number, to: number): boolean {
  const n = waterAmount(t, from, to);
  if (n) t[to].push(...t[from].splice(-n));
  return n > 0;
}
const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";
export const waterStep = (from: number, to: number) => DIGITS[from] + DIGITS[to];
/** Spielt Schritte nach: je zwei Zeichen (von, nach), "++" = ein Glas mehr (nur einmal). null = ungültig */
export function runWater(start: WaterTubes, steps: string): WaterTubes | null {
  const t = start.map((g) => [...g]);
  if (steps.length % 2) return null;
  for (let i = 0; i < steps.length; i += 2) {
    if (steps[i] === "+") {
      if (steps[i + 1] !== "+" || t.length > start.length) return null;
      t.push([]);
    } else if (!pourWater(t, DIGITS.indexOf(steps[i]), DIGITS.indexOf(steps[i + 1]))) return null;
  }
  return t;
}
export const waterExtra = (steps: string) => steps.includes("+");

/** Sucht eine Lösung (nicht die kürzeste); null = keine gefunden, höchstens limit Stellungen */
export function solveWater(start: WaterTubes, limit = 4000): string | null {
  const seen = new Set<string>();
  const go = (t: WaterTubes, steps: string): string | null => {
    if (waterDone(t)) return steps;
    const key = t.map((g) => g.map((c) => DIGITS[c]).join("")).sort().join("|");
    if (seen.has(key) || seen.size > limit) return null;
    seen.add(key);
    const options: [number, number, number][] = [];
    for (let a = 0; a < t.length; a++) {
      const g = t[a];
      if (!g.length) continue;
      const pure = g.every((c) => c === g[0]);
      if (pure && g.length === WATER_SIZE) continue;
      let empty = false;
      for (let b = 0; b < t.length; b++) {
        const n = waterAmount(t, a, b);
        if (!n) continue;
        if (!t[b].length) {
          // Leere Gläser sind gleich, und ein reines Glas umzufüllen bringt nichts
          if (empty || pure) continue;
          empty = true;
        }
        options.push([t[b].length ? (n === g.length ? 3 : 2) : 1, a, b]);
      }
    }
    options.sort((x, y) => y[0] - x[0]);
    for (const [, a, b] of options) {
      const next = t.map((g) => [...g]);
      pourWater(next, a, b);
      const r = go(next, steps + waterStep(a, b));
      if (r !== null) return r;
    }
    return null;
  };
  return go(start, "");
}
/** Mischt eine Aufgabe, die sich ohne zusätzliches Glas lösen lässt. */
export function newWater(seed: number, colors: number): WaterTubes {
  for (let k = 0; ; k++) {
    const rnd = arcadeRandom(seed + k * 7561);
    const all = Array.from({ length: colors * WATER_SIZE }, (_, i) => i % colors);
    for (let i = all.length - 1; i > 0; i--) {
      const j = rnd(i + 1);
      [all[i], all[j]] = [all[j], all[i]];
    }
    const t = [...Array.from({ length: colors }, (_, i) => all.slice(i * WATER_SIZE, (i + 1) * WATER_SIZE)), [], []];
    if (t.some((g) => g.length && g.every((c) => c === g[0]))) continue;
    if (solveWater(t) !== null) return t;
  }
}
