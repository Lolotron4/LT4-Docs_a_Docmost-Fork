// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Bit-Battle": Zeilen mit Binär- und IPv4-Aufgaben lösen, bevor sich zu viele stapeln.
import { arcadeRandom } from "./blocks";

export type BitMode = "binary" | "ipv4";
export type BitLevel = "easy" | "medium" | "hard";
export interface BitTask {
  /** bits = Dezimalzahl ist gegeben, Bits schalten; alles andere: Zahl eintippen */
  kind: "bits" | "decimal" | "mask" | "network" | "broadcast" | "hosts";
  /** Text der Aufgabe, bei decimal die acht Bits */
  text: string;
  answer: number;
  points: number;
}

const bin = (v: number) => v.toString(2).padStart(8, "0");
export { bin as bitsOf };

/** Die n-te Aufgabe, für alle Mitspielenden dieselbe. */
export function bitTask(seed: number, n: number, mode: BitMode, level: BitLevel): BitTask {
  const rnd = arcadeRandom(seed + n * 104729);
  // Am Anfang einfache Zahlen mit wenigen Einsen
  const value = () => {
    if (level === "easy" && n < 6) return (1 << rnd(8)) | (1 << rnd(8));
    return 1 + rnd(255);
  };
  const kinds: BitTask["kind"][] =
    mode === "binary"
      ? ["bits", "decimal"]
      : ["bits", "decimal", "mask", "mask", "network", "network", ...(level === "easy" ? [] : (["broadcast", "hosts"] as const))];
  const kind = kinds[rnd(kinds.length)];
  if (kind === "bits") {
    const v = value();
    return { kind, text: String(v), answer: v, points: 10 };
  }
  if (kind === "decimal") {
    const v = value();
    return { kind, text: bin(v), answer: v, points: 10 };
  }
  // IPv4: gefragt ist immer das Oktett, in dem die Grenze liegt
  const last = 25 + rnd(6);
  if (kind === "mask") {
    const octet = level === "hard" ? 1 + rnd(3) : 3;
    const bitsIn = 1 + rnd(octet === 3 ? 6 : 8);
    const parts = [255, 255, 255, 255].map((v, i) => (i < octet ? String(v) : i === octet ? "?" : "0"));
    return { kind, text: `/${octet * 8 + bitsIn} = ${parts.join(".")}`, answer: 256 - 2 ** (8 - bitsIn), points: 15 };
  }
  if (kind === "hosts") return { kind, text: `/${last}`, answer: 2 ** (32 - last) - 2, points: 15 };
  const size = 2 ** (32 - last);
  const host = 1 + rnd(254);
  const net = Math.floor(host / size) * size;
  const ip = `192.168.${rnd(255)}.${host}/${last}`;
  return { kind, text: ip, answer: kind === "network" ? net : net + size - 1, points: 20 };
}

export const BIT_ROWS = 8;
const SOLVED_PER_LEVEL = 5;
const START_ROWS = 2;
/** Nach dieser Zeit ist auf jeden Fall Schluss. */
export const BIT_MAX_MS = 15 * 60_000;
export interface BitRun {
  /** Nummern der offenen Aufgaben, die älteste zuerst */
  rows: number[];
  /** Nummer der nächsten Aufgabe */
  n: number;
  /** Zeitpunkt der nächsten Zeile */
  next: number;
  started: number;
  solved: number;
  score: number;
  /** Zeitpunkt des Endes, null = läuft */
  end: number | null;
}
export const bitLevel = (solved: number) => 1 + Math.floor(solved / SOLVED_PER_LEVEL);
export function bitInterval(solved: number, mode: BitMode, level: BitLevel): number {
  const base = { easy: 13_000, medium: 9000, hard: 6500 }[level] * (mode === "ipv4" ? 1.7 : 1);
  return Math.max(2500, Math.round(base * 0.92 ** (bitLevel(solved) - 1)));
}
export const newBitRun = (now: number, mode: BitMode, level: BitLevel): BitRun => ({
  rows: Array.from({ length: START_ROWS }, (_, i) => i),
  n: START_ROWS,
  next: now + bitInterval(0, mode, level),
  started: now,
  solved: 0,
  score: 0,
  end: null,
});

/** Lässt bis zum Zeitpunkt now neue Zeilen erscheinen (verändert r). */
export function advanceBits(r: BitRun, now: number, mode: BitMode, level: BitLevel): void {
  while (r.end === null) {
    const limit = r.started + BIT_MAX_MS;
    if (Math.min(r.next, limit) > now) return;
    if (limit <= r.next) r.end = limit;
    else if (r.rows.length >= BIT_ROWS) r.end = r.next;
    else {
      r.rows.push(r.n++);
      r.next += bitInterval(r.solved, mode, level);
    }
  }
}

/** Prüft eine Antwort; true = richtig, Zeile ist weg. */
export function solveBits(r: BitRun, id: number, answer: number, now: number, seed: number, mode: BitMode, level: BitLevel): boolean {
  advanceBits(r, now, mode, level);
  if (r.end !== null || !r.rows.includes(id)) return false;
  const task = bitTask(seed, id, mode, level);
  if (task.answer !== answer) return false;
  r.score += task.points * bitLevel(r.solved);
  r.solved++;
  r.rows = r.rows.filter((x) => x !== id);
  // Alles gelöst: Bonus, und es geht sofort weiter
  if (!r.rows.length) {
    r.score += 25;
    r.rows.push(r.n++);
    r.next = now + bitInterval(r.solved, mode, level);
  }
  return true;
}

/** Wann das Spiel endet, wenn nichts mehr gelöst wird. */
export function bitsEnd(r: BitRun, mode: BitMode, level: BitLevel): number {
  const copy = { ...r, rows: [...r.rows] };
  advanceBits(copy, r.started + BIT_MAX_MS, mode, level);
  return copy.end!;
}
