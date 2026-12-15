// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Zahlensysteme (Stellenwertsysteme) für die Rechenaufgaben: Zahlen in einer
 * Basis lesen und schreiben, Namen und tiefgestellte Basis. Nur ganze Zahlen
 * ab 0, höchstens 2^48 (damit alles exakt in einer JS-Zahl bleibt).
 */

export const MATH_BASE_MAX_VALUE = 2 ** 48;
export const MATH_DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Basen für die Auswahl im Dialog */
export const MATH_COMMON_BASES = [2, 8, 10, 16] as const;

export function normalizeBase(raw: unknown, def: number): number {
  const n = Math.round(Number(raw));
  return Number.isFinite(n) && n >= 2 && n <= 36 ? n : def;
}

const BASE_NAMES: Record<number, string> = {
  2: 'Binärsystem',
  8: 'Oktalsystem',
  10: 'Dezimalsystem',
  16: 'Hexadezimalsystem',
};

/** "Binärsystem", "Hexadezimalsystem", sonst "Zahlensystem zur Basis 5" */
export function baseName(base: number): string {
  return BASE_NAMES[base] ?? `Zahlensystem zur Basis ${base}`;
}

const SUB = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];
const SUP = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];

export function subscriptNumber(n: number): string {
  return String(n)
    .split('')
    .map((d) => SUB[Number(d)] ?? d)
    .join('');
}

export function superscriptNumber(n: number): string {
  return String(n)
    .split('')
    .map((d) => SUP[Number(d)] ?? d)
    .join('');
}

/** Ziffer -> Wert (A = 10 …), -1 bei ungültigen Zeichen */
export function digitValue(ch: string): number {
  return MATH_DIGITS.indexOf(ch.toUpperCase());
}

/** Ziffern einer Zahl in einer Basis, Großbuchstaben, ohne Gruppierung. */
export function toBaseDigits(n: number, base: number): string {
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) return '?';
  return n.toString(base).toUpperCase();
}

/** Lesbar gruppiert: Binärzahlen in Vierergruppen von rechts ("1100 1010"). */
export function groupDigits(digits: string, base: number): string {
  if (base !== 2 || digits.length <= 4) return digits;
  const out: string[] = [];
  for (let i = digits.length; i > 0; i -= 4) out.unshift(digits.slice(Math.max(0, i - 4), i));
  return out.join(' ');
}

export function formatInBase(n: number, base: number): string {
  return groupDigits(toBaseDigits(n, base), base);
}

const PREFIX: Record<string, number> = { '0b': 2, '0o': 8, '0x': 16, '0d': 10 };

export type BaseParse = { value: number; error: string | null; empty: boolean };

/**
 * Liest eine Zahl in einer Basis. Erlaubt Leerzeichen, Unterstriche und
 * Punkte als Trenner ("1100 1010"), passende Vorsilbe (0b, 0o, 0x), eine
 * tiefgestellte Basis dahinter ("1010₂") und kleine Buchstaben.
 */
export function parseInBase(src: string, base: number): BaseParse {
  let s = String(src ?? '').trim();
  if (!s) return { value: NaN, error: null, empty: true };
  // tiefgestellte Basis oder "(2)" am Ende entfernen
  s = s.replace(/[₀-₉]+$/, '').replace(/^(.+?)\s*\(\s*\d{1,2}\s*\)$/, '$1').trim();
  // (1010)₂ -> 1010
  if (/^\(.*\)$/.test(s)) s = s.slice(1, -1).trim();
  const pre = s.slice(0, 2).toLowerCase();
  if (PREFIX[pre] !== undefined && s.length > 2) {
    if (PREFIX[pre] !== base) return { value: NaN, error: `Die Vorsilbe ${s.slice(0, 2)} passt nicht zum ${baseName(base)}`, empty: false };
    s = s.slice(2);
  }
  // Hexadezimal oft mit h am Ende (CAh), binär mit b nur bei Basis 2 eindeutig
  if (base === 16 && /h$/i.test(s)) s = s.slice(0, -1);
  s = s.replace(/[\s_.'’]/g, '');
  if (!s) return { value: NaN, error: 'Keine Zahl', empty: false };
  if (s.startsWith('-') || s.startsWith('−')) return { value: NaN, error: 'Nur Zahlen ab 0', empty: false };
  let value = 0;
  for (const ch of s) {
    const d = digitValue(ch);
    if (d < 0) return { value: NaN, error: `„${ch}“ ist keine Ziffer`, empty: false };
    if (d >= base) {
      const allowed = base === 2 ? '0 und 1' : base <= 10 ? `0 bis ${base - 1}` : `0 bis 9 und A bis ${MATH_DIGITS[base - 1]}`;
      return { value: NaN, error: `Im ${baseName(base)} gibt es nur die Ziffern ${allowed}`, empty: false };
    }
    value = value * base + d;
    if (value > MATH_BASE_MAX_VALUE) return { value: NaN, error: 'Zahl zu groß', empty: false };
  }
  return { value, error: null, empty: false };
}

/** Wert einer Zahl ist für die Umrechnung geeignet (ganz, ≥ 0, nicht zu groß). */
export function validBaseValue(n: number): boolean {
  return Number.isFinite(n) && Number.isInteger(n) && n >= 0 && n <= MATH_BASE_MAX_VALUE;
}
