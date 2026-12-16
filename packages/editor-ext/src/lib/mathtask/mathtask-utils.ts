// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Rechenaufgaben mit Zufallszahlen ("mathtask"): Die Lehrkraft legt Variablen
 * (Zahlenbereich, Liste oder Formel), Bedingungen und Aufgaben mit
 * Platzhaltern an ("Berechne {a} · {b}", Lösung "a · b"). Jede Person bzw.
 * Gruppe bekommt eigene, aber stabile Zahlen: Sie entstehen aus einem
 * Startwert aus Block-ID und Speicherschlüssel (u:<Person>, g:<Gruppe>, all).
 * Darum kann der Server dieselben Zahlen nachrechnen und bewerten, ohne sie zu
 * speichern. Formeln laufen über den Parser des Funktionen-Blocks (kein eval).
 */
import { compilePlotNode, formatPlotNumber, parsePlotExpression } from '../plot/plot-math';
import { formatInBase, normalizeBase, parseInBase, subscriptNumber, superscriptNumber, validBaseValue } from './mathtask-bases';
import {
  IPV4_DEFAULT_ASK,
  IPV4_DEFAULT_GIVEN,
  type Ipv4Field,
  type Ipv4Info,
  type Ipv4Split,
  checkIpv4Field,
  ipv4Compute,
  ipv4FieldText,
  IPV4_FIELD_LABELS,
  looksLikeIpv4Source,
  normalizeIpv4Fields,
  normalizeIpv4Split,
} from './mathtask-ipv4';

export type MathVarKind = 'range' | 'list' | 'formula' | 'fixed';

export type MathVar = {
  id: string;
  /** Ein Buchstabe, optional mit Index (a, b, n, a_1) */
  name: string;
  kind: MathVarKind;
  /** Zahlenbereich: von, bis, Schrittweite */
  min: number;
  max: number;
  step: number;
  /** Zahlenbereich: diese Werte auslassen (z. B. "0" oder "0; 1") */
  exclude: string;
  /** Liste: Werte, getrennt mit Semikolon ("2; 3; 5; 7") */
  list: string;
  /** Formel aus vorherigen Variablen ("a · b") bzw. fester Wert ("12") */
  formula: string;
  /** Einheit der Größe (C, m/s), erscheint bei "Gegeben" im Rechenweg */
  unit: string;
  /** Bezeichnung (Elementarladung), erscheint bei "Gegeben" im Rechenweg */
  label: string;
};

/**
 * calc = Rechnen (Lösung ist eine Formel), convert = Zahlensystem umrechnen,
 * word = Textaufgabe (Sachtext, gesuchte Größe mit Formelzeichen und Einheit,
 * Rechenweg mit Gegeben/Gesucht/Formel/Rechnung/Antwort), ipv4 = IPv4-Rechnen
 * (eine Zeile einer Netzdokumentation, mehrere gefragte Spalten)
 */
export type MathQuestionKind = 'calc' | 'convert' | 'word' | 'ipv4';

export type MathQuestion = {
  id: string;
  kind: MathQuestionKind;
  /** Aufgabentext mit Platzhaltern: {a}, {a · b} */
  text: string;
  /** Lösung als Formel ("a · b") */
  answer: string;
  /** Einheit hinter dem Eingabefeld (cm, €, %) */
  unit: string;
  /** Runden auf so viele Nachkommastellen (null = nicht runden) */
  decimals: number | null;
  /** Erlaubte Abweichung (0 = exakt bzw. nur Rundung) */
  tolerance: number;
  /** Umrechnen: Ausgangs- und Zielsystem (2, 8, 10, 16; erlaubt 2–36) */
  fromBase: number;
  toBase: number;
  /** Eigener Rechenweg (eine Zeile pro Schritt, Platzhalter erlaubt); leer = automatisch */
  steps: string;
  /** Erlaubte Abweichung in Prozent der Lösung (0 = aus), gut bei Messwerten/Konstanten */
  relTolerance: number;
  /** Textaufgabe: Formelzeichen der gesuchten Größe (Q, s, F_G) */
  symbol: string;
  /** Textaufgabe: Bezeichnung der gesuchten Größe (Ladungsmenge) */
  symbolLabel: string;
  /** Textaufgabe: Antwortsatz mit {Lösung}, z. B. "Die Ladungsmenge beträgt {Lösung}." */
  sentence: string;
  /** IPv4: vorgegebene und gefragte Spalten (Adresse steht in answer) */
  ipGiven: Ipv4Field[];
  ipAsk: Ipv4Field[];
  /** IPv4: Ausgangsnetz aufteilen (gleich große Subnetze bzw. nach Hostbedarf/VLSM) */
  ipSplit: Ipv4Split;
  /** Anzahl Subnetze bzw. Hostbedarf; mehrere Bedarfe mit ; (VLSM), Buchstaben erlaubt */
  ipSplitValue: string;
  /** Welches Subnetz bzw. welcher Bedarf (1 = erstes), Buchstaben erlaubt */
  ipIndex: string;
};

export type MathTaskSaveMode = 'person' | 'group' | 'all' | 'allEdit' | 'none';

export type MathTaskAttrsLike = {
  mathTaskId?: string | null;
  title?: string;
  prompt?: string;
  variables?: unknown;
  conditions?: unknown;
  questions?: unknown;
  rounds?: unknown;
  saveMode?: string;
  groupIds?: unknown;
  allowCheck?: boolean;
  allowSolution?: boolean;
  allowNewNumbers?: boolean;
  showSteps?: boolean;
};

export const MATHTASK_MAX_ROUNDS = 30;
export const MATHTASK_MAX_QUESTIONS = 30;
export const MATHTASK_MAX_ANSWER_LENGTH = 60;

export function createMathTaskId(): string {
  return Math.random().toString(36).slice(2, 10);
}

function parseJson<T>(raw: unknown, fallback: T): T {
  if (raw == null) return fallback;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  return raw as T;
}

const num = (v: unknown, def: number) => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : Number(v);
  return Number.isFinite(n) ? n : def;
};

export const VAR_NAME_RE = /^[A-Za-z](_[0-9A-Za-z])?$/;

export function defaultMathVar(name = 'a'): MathVar {
  return { id: createMathTaskId(), name, kind: 'range', min: 1, max: 10, step: 1, exclude: '', list: '', formula: '', unit: '', label: '' };
}

export function defaultMathQuestion(): MathQuestion {
  return {
    id: createMathTaskId(),
    kind: 'calc',
    text: '',
    answer: '',
    unit: '',
    decimals: null,
    tolerance: 0,
    fromBase: 10,
    toBase: 2,
    steps: '',
    relTolerance: 0,
    symbol: '',
    symbolLabel: '',
    sentence: '',
    ipGiven: [...IPV4_DEFAULT_GIVEN],
    ipAsk: [...IPV4_DEFAULT_ASK],
    ipSplit: 'none',
    ipSplitValue: '',
    ipIndex: '1',
  };
}

export function defaultIpv4Question(source = '', patch: Partial<MathQuestion> = {}): MathQuestion {
  return { ...defaultMathQuestion(), kind: 'ipv4', answer: source, ...patch };
}

export function defaultWordQuestion(): MathQuestion {
  return { ...defaultMathQuestion(), kind: 'word' };
}

export function defaultConvertQuestion(fromBase = 10, toBase = 2, value = ''): MathQuestion {
  return { ...defaultMathQuestion(), kind: 'convert', answer: value, fromBase, toBase };
}

export function normalizeMathVars(raw: unknown): MathVar[] {
  const list = parseJson<any[]>(raw, []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((v) => v && typeof v === 'object')
    .map((v) => ({
      id: String(v.id || createMathTaskId()),
      name: String(v.name ?? '').trim(),
      kind: (['range', 'list', 'formula', 'fixed'].includes(v.kind) ? v.kind : 'range') as MathVarKind,
      min: num(v.min, 1),
      max: num(v.max, 10),
      step: Math.abs(num(v.step, 1)) || 1,
      exclude: String(v.exclude ?? ''),
      list: String(v.list ?? ''),
      formula: String(v.formula ?? ''),
      unit: String(v.unit ?? ''),
      label: String(v.label ?? ''),
    }));
}

export function normalizeMathQuestions(raw: unknown): MathQuestion[] {
  const list = parseJson<any[]>(raw, []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((q) => q && typeof q === 'object')
    .slice(0, MATHTASK_MAX_QUESTIONS)
    .map((q) => {
      const d = q.decimals === null || q.decimals === undefined || q.decimals === '' ? null : Math.round(num(q.decimals, 0));
      return {
        id: String(q.id || createMathTaskId()),
        kind: (q.kind === 'convert' || q.kind === 'word' || q.kind === 'ipv4' ? q.kind : 'calc') as MathQuestionKind,
        text: String(q.text ?? ''),
        answer: String(q.answer ?? ''),
        unit: String(q.unit ?? ''),
        decimals: d === null ? null : Math.max(0, Math.min(6, d)),
        tolerance: Math.max(0, num(q.tolerance, 0)),
        fromBase: normalizeBase(q.fromBase, 10),
        toBase: normalizeBase(q.toBase, 2),
        steps: String(q.steps ?? ''),
        relTolerance: Math.max(0, Math.min(100, num(q.relTolerance, 0))),
        symbol: String(q.symbol ?? '').trim().slice(0, 12),
        symbolLabel: String(q.symbolLabel ?? '').slice(0, 80),
        sentence: String(q.sentence ?? ''),
        ...normalizeIpv4Parts(q),
      };
    });
}

function normalizeIpv4Parts(q: any): Pick<MathQuestion, 'ipGiven' | 'ipAsk' | 'ipSplit' | 'ipSplitValue' | 'ipIndex'> {
  const ipAsk = normalizeIpv4Fields(q.ipAsk, false, IPV4_DEFAULT_ASK);
  return {
    // Gefragt gewinnt: dieselbe Spalte nicht zugleich vorgeben
    ipGiven: normalizeIpv4Fields(q.ipGiven, true, IPV4_DEFAULT_GIVEN).filter((f) => !ipAsk.includes(f)),
    ipAsk,
    ipSplit: normalizeIpv4Split(q.ipSplit),
    ipSplitValue: String(q.ipSplitValue ?? '').slice(0, 200),
    ipIndex: String(q.ipIndex ?? '1').slice(0, 40) || '1',
  };
}

export function normalizeRounds(raw: unknown): number {
  return Math.max(1, Math.min(MATHTASK_MAX_ROUNDS, Math.round(num(raw, 1)) || 1));
}

export function normalizeMathSaveMode(raw: unknown): MathTaskSaveMode {
  return (['person', 'group', 'all', 'allEdit', 'none'].includes(raw as string) ? raw : 'person') as MathTaskSaveMode;
}

/** Bedingungen, eine pro Zeile ("a > b", "a ≠ b", "a + b <= 20"). */
export function mathConditions(raw: unknown): string[] {
  return String(raw ?? '')
    .split(/\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

// ---------------------------------------------------------------------------
// Zufall mit Startwert

/** FNV-1a: Text -> 32-Bit-Zahl */
export function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: kleiner, schneller Zufallsgenerator mit Startwert */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function stepDecimals(step: number): number {
  const s = String(step);
  if (/e-/.test(s)) return Math.min(10, Number(s.split('e-')[1]) || 0);
  const i = s.indexOf('.');
  return i < 0 ? 0 : Math.min(10, s.length - i - 1);
}

function cleanNumber(v: number, digits = 10): number {
  const r = Number(v.toFixed(digits));
  return Object.is(r, -0) ? 0 : r;
}

/** Zahlenliste aus "2; 3; 5" bzw. "2,5; 3" (Komma als Dezimalzeichen). */
export function parseNumberList(src: string): number[] {
  return String(src || '')
    .split(/[;\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => evalFormula(s, {}))
    .filter((v) => Number.isFinite(v));
}

const exprCache = new Map<string, ReturnType<typeof parsePlotExpression> | null>();

/** Formel mit Variablen auswerten (NaN bei Fehlern). */
export function evalFormula(src: string, vars: Record<string, number>): number {
  const key = src.trim();
  if (!key) return NaN;
  let node = exprCache.get(key);
  if (node === undefined) {
    try {
      node = parsePlotExpression(key, []);
    } catch {
      node = null;
    }
    if (exprCache.size > 500) exprCache.clear();
    exprCache.set(key, node);
  }
  if (!node) return NaN;
  try {
    return compilePlotNode(node, '\u0000', { vars, fns: {} })(0);
  } catch {
    return NaN;
  }
}

/** Prüft eine Formel und liefert die Fehlermeldung (null = in Ordnung). */
export function formulaError(src: string, known: string[]): string | null {
  if (!src.trim()) return 'Leer';
  try {
    const node = parsePlotExpression(src.trim(), []);
    const unknown: string[] = [];
    const walk = (n: any) => {
      if (!n) return;
      if (n.t === 'var' && n.name !== 'e' && !known.includes(n.name)) unknown.push(n.name);
      if (n.a) walk(n.a);
      if (n.b) walk(n.b);
      if (n.args) n.args.forEach(walk);
      if (n.arg) walk(n.arg);
    };
    walk(node);
    return unknown.length ? `Unbekannt: ${[...new Set(unknown)].join(', ')}` : null;
  } catch (e: any) {
    return e?.message || 'Fehler';
  }
}

const COND_RE = /(<=|>=|!=|≠|≤|≥|==|<|>|=)/;

/** Bedingung "links Vergleich rechts" auswerten. */
export function evalCondition(src: string, vars: Record<string, number>): boolean {
  const m = COND_RE.exec(src);
  if (!m) {
    // Ohne Vergleich: Ausdruck muss ungleich 0 sein
    const v = evalFormula(src, vars);
    return Number.isFinite(v) && Math.abs(v) > 1e-12;
  }
  const l = evalFormula(src.slice(0, m.index), vars);
  const r = evalFormula(src.slice(m.index + m[0].length), vars);
  if (!Number.isFinite(l) || !Number.isFinite(r)) return false;
  const eps = 1e-9 * Math.max(1, Math.abs(l), Math.abs(r));
  switch (m[0]) {
    case '<':
      return l < r - eps;
    case '>':
      return l > r + eps;
    case '<=':
    case '≤':
      return l <= r + eps;
    case '>=':
    case '≥':
      return l >= r - eps;
    case '!=':
    case '≠':
      return Math.abs(l - r) > eps;
    default:
      return Math.abs(l - r) <= eps;
  }
}

function drawVar(v: MathVar, rnd: () => number, vars: Record<string, number>): number {
  if (v.kind === 'fixed') return evalFormula(normalizeSciNotation(v.formula), vars);
  if (v.kind === 'formula') return evalFormula(v.formula, vars);
  if (v.kind === 'list') {
    const list = parseNumberList(v.list);
    if (!list.length) return NaN;
    return list[Math.floor(rnd() * list.length) % list.length];
  }
  const lo = Math.min(v.min, v.max);
  const hi = Math.max(v.min, v.max);
  const step = v.step > 0 ? v.step : 1;
  const digits = stepDecimals(step);
  const excluded = parseNumberList(v.exclude);
  const count = Math.floor((hi - lo) / step + 1e-9) + 1;
  const allowed: number[] = [];
  // Bei sehr großen Bereichen direkt ziehen (ohne Liste)
  if (count > 5000) {
    for (let i = 0; i < 50; i++) {
      const x = cleanNumber(lo + Math.floor(rnd() * count) * step, digits);
      if (!excluded.some((e) => Math.abs(e - x) < 1e-9)) return x;
    }
    return cleanNumber(lo, digits);
  }
  for (let i = 0; i < count; i++) {
    const x = cleanNumber(lo + i * step, digits);
    if (!excluded.some((e) => Math.abs(e - x) < 1e-9)) allowed.push(x);
  }
  if (!allowed.length) return NaN;
  return allowed[Math.floor(rnd() * allowed.length) % allowed.length];
}

export type MathDraw = {
  values: Record<string, number>;
  /** Bedingungen nach vielen Versuchen nicht erfüllbar */
  conditionFailed: boolean;
};

/** Zieht die Werte aller Variablen für einen Startwert. */
export function drawMathValues(vars: MathVar[], conditions: string[], seed: string): MathDraw {
  const rnd = seededRandom(hashSeed(seed));
  const usable = vars.filter((v) => VAR_NAME_RE.test(v.name));
  let values: Record<string, number> = {};
  for (let attempt = 0; attempt < 400; attempt++) {
    values = {};
    for (const v of usable) values[v.name] = drawVar(v, rnd, values);
    if (conditions.every((c) => evalCondition(c, values))) return { values, conditionFailed: false };
  }
  return { values, conditionFailed: conditions.length > 0 };
}

// ---------------------------------------------------------------------------
// Darstellung

/** Zahl in deutscher Schreibweise: Komma, Minuszeichen, höchstens `digits` Nachkommastellen. */
export function formatMathNumber(v: number, digits = 6): string {
  if (!Number.isFinite(v)) return '?';
  // Bei Zehnerpotenzen gilt "Runden auf n Nachkommastellen" für die Zahl vor dem · 10ⁿ
  if (useSciNotation(v)) return formatSciNumber(v, digits < 6 ? digits + 1 : 6);
  return formatPlotNumber(v, digits);
}

/** Sehr kleine (unter 0,0001) bzw. sehr große Zahlen in Zehnerpotenz-Schreibweise. */
export function useSciNotation(v: number): boolean {
  const a = Math.abs(v);
  if (!Number.isFinite(v) || a === 0) return false;
  if (a < 1e-4 || a >= 1e15) return true;
  // Ab 10⁸ nur, wenn höchstens 6 gültige Ziffern verloren gehen würden (2,998 · 10⁸, aber 123456789 bleibt)
  return a >= 1e8 && Number(a.toPrecision(6)) === a;
}

/** Exponent der Zehnerpotenz (1,6 · 10⁻¹⁹ -> −19). */
export function sciExponent(v: number): number {
  const exp = Math.floor(Math.log10(Math.abs(v)));
  return Math.abs(v) / Math.pow(10, exp) >= 9.9999999995 ? exp + 1 : exp;
}

/** "1,602 · 10⁻¹⁹" (höchstens `sig` gültige Ziffern). */
export function formatSciNumber(v: number, sig = 6): string {
  if (!Number.isFinite(v)) return '?';
  if (v === 0) return '0';
  let exp = Math.floor(Math.log10(Math.abs(v)));
  let mant = Number((v / Math.pow(10, exp)).toPrecision(sig));
  if (Math.abs(mant) >= 10) {
    mant = Number((mant / 10).toPrecision(sig));
    exp += 1;
  }
  const m = String(mant).replace('.', ',').replace('-', '−');
  const e = (exp < 0 ? '⁻' : '') + superscriptNumber(Math.abs(exp));
  return mant === 1 ? `10${e}` : mant === -1 ? `−10${e}` : `${m} · 10${e}`;
}

/**
 * Zehnerpotenz-Schreibweisen vereinheitlichen, damit der Formel-Parser sie
 * versteht: "1,6e-19", "1.6E−19", "1,6 x 10^-19", "1,6×10^(-19)" -> "1,6 · 10^(-19)".
 * Nur für Zahlen ohne Buchstaben (Eingaben, feste Werte), sonst wäre 2e-3 = 2·e − 3.
 */
export function normalizeSciNotation(src: string): string {
  return String(src ?? '')
    .replace(/(\d)\s*[eE]\s*([+\-−]?)\s*(\d+)/g, (_m, d, sign, ex) => `${d} · 10^(${sign === '−' ? '-' : sign === '+' ? '' : sign}${ex})`)
    .replace(/(\d)\s*[x×]\s*10/g, '$1 · 10')
    .replace(/10\s*\^\s*([+\-−])\s*(\d+)/g, (_m, sign, ex) => `10^(${sign === '+' ? '' : '-'}${ex})`);
}

export type TextPart = { text: string; value?: number; error?: boolean };

/** Aufgabentext mit eingesetzten Zahlen ({a}, {a · b}). */
export function fillMathText(text: string, values: Record<string, number>): TextPart[] {
  const parts: TextPart[] = [];
  const re = /\{([^{}]+)\}/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index) });
    const v = evalFormula(m[1], values);
    parts.push(Number.isFinite(v) ? { text: formatMathNumber(v), value: v } : { text: `{${m[1]}}`, error: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

export function fillMathTextPlain(text: string, values: Record<string, number>): string {
  return fillMathText(text, values)
    .map((p) => p.text)
    .join('');
}

// ---------------------------------------------------------------------------
// Zahlensysteme umrechnen

/**
 * Zahl einer Umrechnungsaufgabe. Das Feld "answer" enthält entweder die Zahl
 * im Ausgangssystem ("CA" bei Basis 16, "1011" bei Basis 2) oder eine Formel
 * mit Buchstaben ("a", "a + 16"), die dezimal gerechnet wird. Ein Buchstabe,
 * der als Zufallszahl angelegt ist, gilt immer als Buchstabe.
 */
export function convertValue(q: Pick<MathQuestion, 'answer' | 'fromBase'>, values: Record<string, number>): number {
  const src = q.answer.trim();
  if (!src) return NaN;
  if (!(src in values) && /^[0-9A-Za-z\s_]+$/.test(src)) {
    const lit = parseInBase(src, q.fromBase);
    if (!lit.error && !lit.empty) return lit.value;
  }
  const v = evalFormula(src, values);
  return validBaseValue(v) ? v : NaN;
}

/** Fehler im Zahl-Feld einer Umrechnungsaufgabe (null = in Ordnung). */
export function convertValueError(q: Pick<MathQuestion, 'answer' | 'fromBase'>, known: string[]): string | null {
  const src = q.answer.trim();
  if (!src) return 'Leer';
  if (!known.includes(src) && /^[0-9A-Za-z\s_]+$/.test(src)) {
    const lit = parseInBase(src, q.fromBase);
    if (!lit.error) return null;
    // Ungültige Ziffer, aber vielleicht eine Formel mit Buchstaben ("a")
    if (formulaError(src, known)) return lit.error;
  }
  return formulaError(src, known);
}

/** "(CA)₁₆" */
export function formatBaseNumber(n: number, base: number): string {
  return `(${formatInBase(n, base)})${subscriptNumber(base)}`;
}

export function convertTaskText(q: MathQuestion, values: Record<string, number>): string {
  const prefix = q.text.trim() ? `${fillMathTextPlain(q.text.trim(), values)} ` : '';
  return `${prefix}${formatBaseNumber(convertValue(q, values), q.fromBase)} = (?)${subscriptNumber(q.toBase)}`;
}

/** Lösung einer Aufgabe (gerundet, falls eingestellt). */
export function mathSolution(q: MathQuestion, values: Record<string, number>): number {
  if (q.kind === 'convert') return convertValue(q, values);
  const v = evalFormula(q.answer, values);
  if (!Number.isFinite(v) || q.decimals === null) return v;
  if (useSciNotation(v)) {
    // 1,24844 · 10¹⁸ auf 2 Nachkommastellen -> 1,25 · 10¹⁸
    const fs = Math.pow(10, q.decimals - sciExponent(v));
    return Number((Math.round(v * fs) / fs).toPrecision(15));
  }
  const f = Math.pow(10, q.decimals);
  return Math.round(v * f + (v >= 0 ? 1e-9 : -1e-9)) / f;
}

export function formatMathSolution(q: MathQuestion, values: Record<string, number>): string {
  if (q.kind === 'ipv4') {
    const info = ipv4Info(q, values);
    return q.ipAsk.map((f) => `${IPV4_FIELD_LABELS[f].de}: ${ipv4FieldText(info, f)}`).join(', ');
  }
  if (q.kind === 'convert') {
    const n = convertValue(q, values);
    return validBaseValue(n) ? `${formatInBase(n, q.toBase)}${subscriptNumber(q.toBase)}` : '?';
  }
  const v = mathSolution(q, values);
  return formatMathNumber(v, q.decimals ?? 6) + (q.unit ? ` ${q.unit}` : '');
}

/** Formelzeichen mit Index lesbar: F_G -> F_G bleibt, aber "a_1" -> "a₁" bei Ziffern. */
export function prettySymbol(s: string): string {
  if (!s) return s;
  return s.replace(/_([0-9])/g, (_m, d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]);
}

/** Formelzeichen einer Textaufgabe; steht dort nichts, aber bei "Gesuchte Größe" nur ein Zeichen (N, F_G), gilt das. */
export function wordSymbol(q: Pick<MathQuestion, 'symbol' | 'symbolLabel'>): string {
  if (q.symbol.trim()) return q.symbol.trim();
  const l = q.symbolLabel.trim();
  return /^[A-Za-zΑ-Ωα-ω](_[0-9A-Za-z]+)?$/.test(l) ? l : '';
}

/** Antwortsatz einer Textaufgabe mit eingesetzter Lösung ("" ohne Vorlage). */
export function wordAnswerSentence(q: MathQuestion, values: Record<string, number>): string {
  const tpl = q.sentence.trim();
  if (!tpl) return '';
  const solution = formatMathSolution(q, values);
  const parts = tpl.split(/\{\s*(?:Lösung|Loesung|solution|=)\s*\}/i);
  return parts.map((p) => fillMathTextPlain(p, values)).join(solution);
}

// ---------------------------------------------------------------------------
// Antworten

export type MathItem = {
  /** Schlüssel der Antwort: <FrageId>#<Runde> */
  key: string;
  question: MathQuestion;
  round: number;
  values: Record<string, number>;
  text: string;
  solution: number;
  conditionFailed: boolean;
  /** IPv4: gefragte Spalte dieser Antwort und die ausgerechnete Zeile */
  ipv4?: { field: Ipv4Field; info: Ipv4Info };
};

/** Lösung einer einzelnen Antwort als Text (IPv4: nur die gefragte Spalte). */
export function formatItemSolution(item: MathItem): string {
  if (item.ipv4) return ipv4FieldText(item.ipv4.info, item.ipv4.field);
  return formatMathSolution(item.question, item.values);
}

// ---------------------------------------------------------------------------
// IPv4

/** Adresse einer IPv4-Aufgabe mit eingesetzten Zahlen ("192.168.{a}.0/{p}" -> "192.168.17.0/26") */
export function ipv4SourceText(q: Pick<MathQuestion, 'answer'>, values: Record<string, number>): string {
  return fillMathTextPlain(q.answer.trim(), values);
}

function ipv4Number(src: string, values: Record<string, number>): number {
  const s = src.trim().replace(/^\{(.*)\}$/, '$1');
  return s ? evalFormula(s, values) : NaN;
}

/** Alle Werte einer IPv4-Zeile (Autovervollständigung der Netzdokumentation). */
export function ipv4Info(q: MathQuestion, values: Record<string, number>): Ipv4Info {
  return ipv4Compute({
    source: ipv4SourceText(q, values),
    split: q.ipSplit,
    splitValues: q.ipSplitValue
      .split(/[;\n]/)
      .map((x) => x.trim())
      .filter(Boolean)
      .map((x) => ipv4Number(x, values)),
    index: q.ipIndex.trim() ? ipv4Number(q.ipIndex, values) : 1,
  });
}

/** Fehler in einer IPv4-Aufgabe (mit Beispielzahlen), null = in Ordnung */
export function ipv4QuestionError(q: MathQuestion, values: Record<string, number>): string | null {
  if (!q.answer.trim()) return 'Leer';
  if (!q.ipAsk.length) return 'Mindestens eine gefragte Spalte wählen';
  const info = ipv4Info(q, values);
  if (info.error) return info.error;
  if (info.noPrefix && [...q.ipAsk, ...q.ipGiven].some((f) => !['ip', 'class', 'ipBin', 'base'].includes(f)))
    return 'Präfix fehlt (z. B. /24 oder 255.255.255.0)';
  return null;
}

export type MathTaskConfig = {
  id: string;
  variables: MathVar[];
  conditions: string[];
  questions: MathQuestion[];
  rounds: number;
};

export function mathTaskConfig(attrs: MathTaskAttrsLike): MathTaskConfig {
  return {
    id: String(attrs.mathTaskId || ''),
    variables: normalizeMathVars(attrs.variables),
    conditions: mathConditions(attrs.conditions),
    questions: normalizeMathQuestions(attrs.questions).filter((q) => q.answer.trim()),
    rounds: normalizeRounds(attrs.rounds),
  };
}

/** Gibt es überhaupt Zufall? (Sonst sehen alle dieselben, festen Aufgaben.) */
export function mathTaskHasRandom(cfg: Pick<MathTaskConfig, 'variables'>): boolean {
  return cfg.variables.some((v) => VAR_NAME_RE.test(v.name) && (v.kind === 'range' || v.kind === 'list'));
}

/**
 * Feste Aufgaben aus Text, eine pro Zeile:
 *   "12 · 7"            -> Aufgabe "12 · 7 =", Lösung wird ausgerechnet
 *   "12 · 7 = 84"       -> Lösung 84 (Kontrolle der Lehrkraft)
 *   "Wie viel …? | 7"   -> Textaufgabe mit Lösung nach dem Strich
 * Liefert Aufgaben und die Zeilen, die nicht verstanden wurden.
 */
export function parseFixedTasks(src: string): { questions: MathQuestion[]; errors: string[] } {
  const questions: MathQuestion[] = [];
  const errors: string[] = [];
  for (const raw of String(src || '').split(/\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const conv = parseConvertLine(line);
    if (conv) {
      questions.push(conv);
      continue;
    }
    const ip = parseIpv4Line(line);
    if (ip) {
      questions.push(ip);
      continue;
    }
    let text: string;
    let answer: string;
    let unit = '';
    const bar = line.lastIndexOf('|');
    if (bar >= 0) {
      text = line.slice(0, bar).trim();
      answer = line.slice(bar + 1).trim();
    } else {
      const eq = line.lastIndexOf('=');
      const left = (eq >= 0 ? line.slice(0, eq) : line).trim();
      const right = eq >= 0 ? line.slice(eq + 1).trim() : '';
      text = `${left} =`;
      answer = right || left;
    }
    // Einheit hinter der Lösung ("12 cm") abtrennen
    const m = /^(.*?[0-9)])\s*([A-Za-zÄÖÜäöüß€%²³]+[²³]?)$/.exec(answer);
    if (m && !Number.isFinite(evalFormula(answer, {})) && Number.isFinite(evalFormula(m[1], {}))) {
      answer = m[1].trim();
      unit = m[2];
    }
    if (!text || !Number.isFinite(evalFormula(answer, {}))) {
      errors.push(line);
      continue;
    }
    questions.push({ ...defaultMathQuestion(), text, answer, unit });
  }
  return { questions, errors };
}

/**
 * IPv4-Zeile einer Netzdokumentation: "192.168.1.10/24" oder
 * "Verwaltung | 192.168.10.0/26" bzw. "PC 1: 10.0.0.5 255.0.0.0".
 * Vorgegeben sind Adresse und Präfix, gefragt die Standardspalten.
 */
export function parseIpv4Line(line: string, patch: Partial<MathQuestion> = {}): MathQuestion | null {
  const s = line.trim();
  if (looksLikeIpv4Source(s)) return defaultIpv4Question(s, patch);
  const m = /^(.+?)\s*[|:]\s*(\d{1,3}(?:\s*\.\s*\d{1,3}){3}.*)$/.exec(s);
  if (m && looksLikeIpv4Source(m[2])) return defaultIpv4Question(m[2].trim(), { text: m[1].trim(), ...patch });
  return null;
}

const BASE_WORDS: Record<string, number> = {
  bin: 2, b: 2, binär: 2, dual: 2, oct: 8, okt: 8, oktal: 8, o: 8, dez: 10, dec: 10, dezimal: 10, d: 10, hex: 16, h: 16, hexadezimal: 16,
};
const SUB_RE = /[₀-₉]+$/;

function readBaseWord(w: string): number | null {
  const s = w.trim().toLowerCase().replace(/^\(|\)$/g, '');
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    return n >= 2 && n <= 36 ? n : null;
  }
  if (SUB_RE.test(s)) return readBaseWord(String([...s].map((c) => '₀₁₂₃₄₅₆₇₈₉'.indexOf(c)).join('')));
  return BASE_WORDS[s] ?? null;
}

/**
 * Umrechnung als Zeile: "202 -> 2", "202_10 -> 16", "CA_16 -> 10",
 * "0b1011 -> hex", "(777)₈ -> 2", "1011 bin -> dez". Ohne Angabe ist die Zahl dezimal.
 */
export function parseConvertLine(line: string): MathQuestion | null {
  const m = /^(.+?)\s*(?:->|→|=>|➜)\s*(.+)$/.exec(line.trim());
  if (!m) return null;
  const to = readBaseWord(m[2]);
  if (!to) return null;
  let src = m[1].trim();
  let from: number | null = null;
  const pre = /^0([bxod])/i.exec(src);
  let sub: RegExpExecArray | null;
  if (pre) {
    from = { b: 2, x: 16, o: 8, d: 10 }[pre[1].toLowerCase() as 'b']!;
    src = src.slice(2);
  } else if ((sub = /^\(?([0-9A-Za-z\s]+?)\)?\s*(?:_\s*\(?(\d+)\)?|([₀-₉]+)|\s+(bin|binär|dual|okt|oct|oktal|dez|dec|dezimal|hex|hexadezimal))$/i.exec(src))) {
    from = readBaseWord(sub[2] || sub[3] || sub[4]);
    src = sub[1];
  }
  from = from ?? 10;
  src = src.replace(/^\(|\)$/g, '').trim();
  const lit = parseInBase(src, from);
  if (lit.error || lit.empty) return null;
  return {
    ...defaultMathQuestion(),
    kind: 'convert',
    answer: formatInBase(lit.value, from).replace(/\s/g, ''),
    fromBase: from,
    toBase: to,
  };
}

/** Startwert-Schlüssel: gleiche Zahlen für alle, die eine Antwort teilen. */
export function mathSeedScope(mode: MathTaskSaveMode, userId: string, groupId: string | null): string {
  if (mode === 'all' || mode === 'allEdit') return 'all';
  if (mode === 'group') return `g:${groupId ?? 'local'}`;
  return `u:${userId}`;
}

/** Alle Aufgaben (Runden × Fragen) für einen Speicherschlüssel und eine Variante. */
export function mathTaskItems(cfg: MathTaskConfig, scopeKey: string, variant = 0): MathItem[] {
  const out: MathItem[] = [];
  for (let r = 0; r < cfg.rounds; r++) {
    const draw = drawMathValues(cfg.variables, cfg.conditions, `${cfg.id}|${scopeKey}|${variant}|${r}`);
    for (const q of cfg.questions) {
      if (q.kind === 'ipv4') {
        const info = ipv4Info(q, draw.values);
        const label = stripMarks(fillMathTextPlain(q.text.trim(), draw.values));
        const head = `${label ? `${label}: ` : ''}${ipv4SourceText(q, draw.values)}`;
        for (const f of q.ipAsk) {
          out.push({
            key: `${q.id}.${f}#${r}`,
            question: q,
            round: r,
            values: draw.values,
            text: `${head} → ${IPV4_FIELD_LABELS[f].de}`,
            solution: f === 'hosts' ? info.hosts : f === 'addresses' ? info.addresses : f === 'subnets' ? info.subnets : NaN,
            conditionFailed: draw.conditionFailed,
            ipv4: { field: f, info },
          });
        }
        continue;
      }
      out.push({
        key: `${q.id}#${r}`,
        question: q,
        round: r,
        values: draw.values,
        text: q.kind === 'convert' ? convertTaskText(q, draw.values) : fillMathTextPlain(stripMarks(q.text), draw.values),
        solution: mathSolution(q, draw.values),
        conditionFailed: draw.conditionFailed,
      });
    }
  }
  return out;
}

/** Hervorhebungen (**fett**) für reinen Text entfernen. */
export function stripMarks(text: string): string {
  return text.replace(/\*\*(.+?)\*\*/g, '$1');
}

export type MathAnswers = { variant: number; values: Record<string, string> };

/** Antworten als "FrageId#Runde=Wert", Variante als "_v=N". */
export function encodeMathAnswers(a: MathAnswers): string[] {
  const out = Object.entries(a.values)
    .filter(([, v]) => typeof v === 'string' && v.trim())
    .map(([k, v]) => `${k}=${v.slice(0, MATHTASK_MAX_ANSWER_LENGTH)}`);
  if (a.variant) out.unshift(`_v=${a.variant}`);
  return out;
}

export function decodeMathAnswers(raw: unknown): MathAnswers {
  const values: Record<string, string> = {};
  let variant = 0;
  if (Array.isArray(raw)) {
    for (const a of raw) {
      if (typeof a !== 'string') continue;
      const i = a.indexOf('=');
      if (i <= 0) continue;
      const k = a.slice(0, i);
      if (k === '_v') variant = Math.max(0, Math.round(Number(a.slice(i + 1)) || 0));
      else values[k] = a.slice(i + 1);
    }
  }
  return { variant, values };
}

export type MathAnswerCheck = { ok: boolean; value: number; error: string | null; empty: boolean };

/** Eingabe einer Zahl: "12", "−3,5", "3/4", "1 1/2" nicht. Einheit darf dahinter stehen. */
export function parseMathInput(src: string, unit = ''): { value: number; error: string | null; empty: boolean } {
  let s = String(src ?? '').trim();
  if (!s) return { value: NaN, error: null, empty: true };
  let factor = 1;
  const u = unit.trim();
  if (u && s.toLowerCase().endsWith(u.toLowerCase())) {
    s = s.slice(0, s.length - u.length);
    // Vorsilbe direkt vor der Einheit: 160 mC, 1,6 kV, 2 cm² (bei Einheit m²)
    const pre = unitPrefixFactor(s, u);
    if (pre) {
      s = s.slice(0, s.length - pre.prefix.length);
      factor = pre.factor;
    }
    s = s.trim();
  }
  s = s.replace(/%$/, '').trim();
  s = normalizeSciNotation(s);
  // Tausenderpunkte (1.000.000) entfernen, Komma bleibt Dezimalzeichen
  if (/^[-−]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '');
  if (/[A-Za-zÄÖÜäöüß]/.test(s.replace(/sqrt|wurzel|pi|π/gi, ''))) return { value: NaN, error: 'Bitte nur eine Zahl eingeben', empty: false };
  const raw = evalFormula(s, {});
  if (!Number.isFinite(raw)) return { value: NaN, error: 'Keine gültige Zahl', empty: false };
  const v = factor === 1 ? raw : Number((raw * factor).toPrecision(15));
  return { value: v, error: null, empty: false };
}

const SI_PREFIXES: [string, number][] = [
  ['da', 1e1],
  ['f', 1e-15],
  ['p', 1e-12],
  ['n', 1e-9],
  ['µ', 1e-6],
  ['μ', 1e-6],
  ['u', 1e-6],
  ['m', 1e-3],
  ['c', 1e-2],
  ['d', 1e-1],
  ['h', 1e2],
  ['k', 1e3],
  ['M', 1e6],
  ['G', 1e9],
  ['T', 1e12],
];

/**
 * Vorsilbe am Ende von `rest` (der Teil der Eingabe vor der Einheit), nur bei
 * Einheiten aus Buchstaben (C, V, m, m², km/h). Nicht bei €, %, °C.
 */
export function unitPrefixFactor(rest: string, unit: string): { prefix: string; factor: number } | null {
  if (!/^[A-Za-zΩ]/.test(unit) || rest.length === 0) return null;
  for (const [p, f] of SI_PREFIXES) {
    if (!rest.endsWith(p)) continue;
    const before = rest.slice(0, rest.length - p.length);
    // Davor muss die Zahl stehen (mit oder ohne Leerzeichen), kein Buchstabe
    if (!/[0-9)⁰¹²³⁴⁵⁶⁷⁸⁹\s]$/.test(before)) continue;
    const pow = /^[A-Za-zΩ]+([²³])$/.exec(unit);
    const exp = pow ? (pow[1] === '²' ? 2 : 3) : 1;
    return { prefix: p, factor: Math.pow(f, exp) };
  }
  return null;
}

export function checkMathAnswer(item: MathItem, src: string): MathAnswerCheck {
  if (item.ipv4) {
    const c = checkIpv4Field(item.ipv4.info, item.ipv4.field, src);
    return { ok: c.ok, value: NaN, error: c.error, empty: c.empty };
  }
  if (item.question.kind === 'convert') {
    const p = parseInBase(src, item.question.toBase);
    if (p.empty || p.error) return { ok: false, value: p.value, error: p.error, empty: p.empty };
    return { ok: validBaseValue(item.solution) && p.value === item.solution, value: p.value, error: null, empty: false };
  }
  const p = parseMathInput(src, item.question.unit);
  if (p.empty || p.error) return { ok: false, value: p.value, error: p.error, empty: p.empty };
  const want = evalFormula(item.question.answer, item.values);
  if (!Number.isFinite(want)) return { ok: false, value: p.value, error: null, empty: false };
  const q = item.question;
  const roundTol =
    q.decimals === null
      ? 0
      : useSciNotation(want)
        ? 0.5 * Math.pow(10, sciExponent(want) - q.decimals)
        : 0.5 * Math.pow(10, -q.decimals);
  // Relativ, damit auch sehr kleine Werte (1,6 · 10⁻¹⁹) genau geprüft werden
  const eps = Math.max(1e-9 * Math.abs(want), 1e-300);
  const relTol = q.relTolerance > 0 ? (q.relTolerance / 100) * Math.abs(want) : 0;
  const ok =
    Math.abs(p.value - want) <= Math.max(q.tolerance, roundTol, relTol) + eps ||
    Math.abs(p.value - item.solution) <= Math.max(q.tolerance, relTol) + eps;
  return { ok, value: p.value, error: null, empty: false };
}

/** Bewertung wie bei den anderen Lernblöcken: 1 Punkt je Aufgabe. */
export function scoreMathTask(
  attrs: MathTaskAttrsLike,
  answers: unknown,
  scopeKey: string,
): { correct: number; total: number; filled: number; results: boolean[] } {
  const cfg = mathTaskConfig(attrs);
  const given = decodeMathAnswers(answers);
  const items = mathTaskItems(cfg, scopeKey, given.variant);
  let correct = 0;
  let filled = 0;
  const results = items.map((it) => {
    const src = given.values[it.key];
    if (!src || !src.trim()) return false;
    filled++;
    const ok = checkMathAnswer(it, src).ok;
    if (ok) correct++;
    return ok;
  });
  return { correct, total: items.length, filled, results };
}

/** Erreichbare Punkte. */
export function mathTaskTotal(attrs: MathTaskAttrsLike): number {
  const cfg = mathTaskConfig(attrs);
  const perRound = cfg.questions.reduce((n, q) => n + (q.kind === 'ipv4' ? q.ipAsk.length : 1), 0);
  return perRound * cfg.rounds;
}

/** Text für Suche, Export und Word: Aufgaben mit Beispielzahlen. */
export function mathTaskToPlainText(attrs: MathTaskAttrsLike): string {
  const cfg = mathTaskConfig(attrs);
  const head = attrs.title ? `${attrs.title}: ` : 'Rechenaufgaben: ';
  const items = mathTaskItems({ ...cfg, rounds: 1 }, 'all');
  const list = items.map((it) =>
    it.ipv4
      ? `${it.text}: ____`
      : it.question.kind === 'convert'
      ? it.text
      : it.question.kind === 'word'
        ? `${it.text.replace(/\s*\n+\s*/g, ' ').trim() || '…'} ${wordSymbol(it.question) ? `${prettySymbol(wordSymbol(it.question))} = ` : ''}____${it.question.unit ? ` ${it.question.unit}` : ''}`
        : `${it.text || '…'} = ____${it.question.unit ? ` ${it.question.unit}` : ''}`,
  );
  const rounds = cfg.rounds > 1 ? ` (${cfg.rounds} Durchgänge)` : '';
  return `🧮 ${head}${list.join('; ') || '–'}${rounds}`;
}

// ---------------------------------------------------------------------------
// Vorlagen für das "/"-Menü (Web und App)

const v = (name: string, patch: Partial<MathVar>): MathVar => ({
  id: createMathTaskId(),
  name,
  kind: 'range',
  min: 1,
  max: 10,
  step: 1,
  exclude: '',
  list: '',
  formula: '',
  unit: '',
  label: '',
  ...patch,
});
const q = (text: string, answer: string, patch: Partial<MathQuestion> = {}): MathQuestion => ({
  ...defaultMathQuestion(),
  text,
  answer,
  ...patch,
});
const conv = (answer: string, fromBase: number, toBase: number): MathQuestion =>
  q('', answer, { kind: 'convert', fromBase, toBase });

export type MathTaskPreset =
  | 'fixed'
  | 'addsub'
  | 'times'
  | 'division'
  | 'percent'
  | 'pythagoras'
  | 'bases'
  | 'basesFixed'
  | 'word'
  | 'ipv4'
  | 'ipv4Subnets'
  | 'ipv4Doc';

/** Naturkonstanten zum Einfügen als feste Werte (Textaufgaben in Physik/Chemie). */
export const MATH_CONSTANTS: { name: string; value: string; unit: string; label: string }[] = [
  { name: 'e', value: '1,602 · 10^(-19)', unit: 'C', label: 'Elementarladung' },
  { name: 'g', value: '9,81', unit: 'm/s²', label: 'Fallbeschleunigung' },
  { name: 'c', value: '2,998 · 10^8', unit: 'm/s', label: 'Lichtgeschwindigkeit' },
  { name: 'h', value: '6,626 · 10^(-34)', unit: 'J·s', label: 'Planck-Konstante' },
  { name: 'N_A', value: '6,022 · 10^23', unit: '1/mol', label: 'Avogadro-Konstante' },
  { name: 'k_B', value: '1,381 · 10^(-23)', unit: 'J/K', label: 'Boltzmann-Konstante' },
  { name: 'R', value: '8,314', unit: 'J/(mol·K)', label: 'Gaskonstante' },
  { name: 'G', value: '6,674 · 10^(-11)', unit: 'N·m²/kg²', label: 'Gravitationskonstante' },
  { name: 'm_e', value: '9,109 · 10^(-31)', unit: 'kg', label: 'Elektronenmasse' },
];

const w = (text: string, answer: string, patch: Partial<MathQuestion> = {}): MathQuestion =>
  q(text, answer, { kind: 'word', ...patch });

/** Fertige Aufgaben (neue IDs bei jedem Aufruf). */
export function mathTaskPreset(kind: MathTaskPreset): Record<string, unknown> {
  switch (kind) {
    case 'fixed':
      return {
        title: 'Rechenaufgaben',
        prompt: 'Rechne die Aufgaben und trage die Ergebnisse ein.',
        variables: [],
        conditions: '',
        questions: parseFixedTasks('125 + 378\n1000 − 456\n24 · 15\n144 : 12').questions,
        rounds: 1,
      };
    case 'addsub':
      return {
        title: 'Kopfrechnen: Plus und Minus',
        prompt: 'Rechne im Kopf und trage die Ergebnisse ein.',
        variables: [v('a', { min: 20, max: 99 }), v('b', { min: 11, max: 89 })],
        conditions: 'a > b',
        questions: [q('{a} + {b} =', 'a + b'), q('{a} − {b} =', 'a - b')],
        rounds: 4,
      };
    case 'times':
      return {
        title: 'Einmaleins',
        prompt: 'Rechne die Aufgaben aus dem kleinen Einmaleins.',
        variables: [v('a', { min: 2, max: 10 }), v('b', { min: 2, max: 10 })],
        questions: [q('{a} · {b} =', 'a · b')],
        rounds: 10,
        allowNewNumbers: true,
      };
    case 'division':
      return {
        title: 'Teilen ohne Rest',
        prompt: 'Teile. Alle Aufgaben gehen ohne Rest auf.',
        variables: [v('b', { min: 2, max: 10 }), v('c', { min: 2, max: 12 }), v('a', { kind: 'formula', formula: 'b · c' })],
        questions: [q('{a} : {b} =', 'a / b')],
        rounds: 8,
      };
    case 'percent':
      return {
        title: 'Prozentrechnung',
        prompt: 'Berechne den Prozentwert. Runde auf Cent.',
        variables: [v('G', { min: 40, max: 400, step: 10 }), v('p', { kind: 'list', list: '5; 10; 15; 20; 25; 30; 40; 50; 75' })],
        questions: [q('Wie viel sind {p} % von {G} €?', 'p / 100 · G', { unit: '€', decimals: 2 })],
        rounds: 3,
      };
    case 'bases':
      return {
        title: 'Zahlensysteme umrechnen',
        prompt: 'Rechne die Zahlen in das angegebene Zahlensystem um. Die kleine Zahl unten rechts ist die Basis.',
        variables: [v('a', { min: 16, max: 255 })],
        questions: [conv('a', 10, 2), conv('a', 10, 16), conv('a', 2, 10), conv('a', 16, 10)],
        rounds: 2,
        allowSolution: true,
        allowNewNumbers: true,
      };
    case 'basesFixed':
      return {
        title: 'Zahlensysteme umrechnen',
        prompt: 'Rechne die Zahlen in das angegebene Zahlensystem um. Die kleine Zahl unten rechts ist die Basis.',
        variables: [],
        conditions: '',
        questions: parseFixedTasks('202 -> 2\n202 -> 16\n1011 0110_2 -> 10\nCA_16 -> 2\n777_8 -> 16').questions,
        rounds: 1,
        allowSolution: true,
      };
    case 'word':
      return {
        title: 'Textaufgaben',
        prompt: 'Lies die Aufgabe genau. Schreibe Gegeben, Gesucht, Formel und Rechnung ins Heft und trage das Ergebnis ein.',
        variables: [
          v('n', { kind: 'list', list: '1000; 2000; 2500; 5000; 10000; 50000', label: 'Anzahl der Elementarladungen' }),
          v('e', { kind: 'fixed', formula: '1,602 · 10^(-19)', unit: 'C', label: 'Elementarladung' }),
          v('v', { min: 30, max: 130, step: 10, unit: 'km/h', label: 'Geschwindigkeit' }),
          v('t', { kind: 'list', list: '0,5; 1,5; 2; 2,5; 3', unit: 'h', label: 'Zeit' }),
        ],
        conditions: '',
        questions: [
          w('Eine Ladung besteht aus **{n} Elementarladungen**.\n\nWie groß ist die Ladungsmenge?', 'n · e', {
            symbol: 'Q',
            symbolLabel: 'Ladungsmenge',
            unit: 'C',
            relTolerance: 1,
            sentence: 'Die Ladungsmenge beträgt {Lösung}.',
          }),
          w('Ein Auto fährt **{t} Stunden** lang mit **{v} km/h**.\n\nWie weit kommt es?', 'v · t', {
            symbol: 's',
            symbolLabel: 'Strecke',
            unit: 'km',
            sentence: 'Das Auto fährt {Lösung} weit.',
          }),
        ],
        rounds: 1,
        allowSolution: true,
        allowNewNumbers: true,
      };
    case 'ipv4':
      return {
        title: 'IPv4: Netz berechnen',
        prompt: 'Berechne zu der IP-Adresse Netzadresse, Subnetzmaske, ersten und letzten Host, Broadcastadresse und die Anzahl nutzbarer Hosts.',
        variables: [
          v('b', { min: 0, max: 255 }),
          v('c', { min: 1, max: 254 }),
          v('p', { kind: 'list', list: '22; 23; 24; 25; 26; 27; 28; 29; 30' }),
        ],
        conditions: '',
        questions: [
          defaultIpv4Question('192.168.{b}.{c}/{p}', {
            ipGiven: ['ip', 'prefix'],
            ipAsk: ['network', 'mask', 'first', 'last', 'broadcast', 'hosts'],
          }),
        ],
        rounds: 3,
        allowSolution: true,
        allowNewNumbers: true,
      };
    case 'ipv4Subnets':
      return {
        title: 'IPv4: Subnetze bilden',
        prompt: 'Teile das Ausgangsnetz in gleich große Subnetze auf und vervollständige die Netzdokumentation.',
        variables: [v('a', { min: 1, max: 254 }), v('n', { kind: 'list', list: '4; 8; 16' })],
        conditions: '',
        questions: [1, 2, 3].map((k) =>
          defaultIpv4Question('10.{a}.0.0/16', {
            text: `Subnetz ${k}`,
            ipSplit: 'subnets',
            ipSplitValue: 'n',
            ipIndex: String(k),
            ipGiven: ['base', 'need'],
            ipAsk: ['network', 'prefix', 'mask', 'first', 'last', 'broadcast'],
          }),
        ).concat(
          defaultIpv4Question('10.{a}.0.0/16', {
            text: 'Letztes Subnetz',
            ipSplit: 'subnets',
            ipSplitValue: 'n',
            ipIndex: 'n',
            ipGiven: ['base', 'need'],
            ipAsk: ['network', 'prefix', 'mask', 'first', 'last', 'broadcast'],
          }),
        ),
        rounds: 1,
        allowSolution: true,
        allowNewNumbers: true,
      };
    case 'ipv4Doc':
      return {
        title: 'Netzdokumentation vervollständigen',
        prompt:
          'Das Firmennetz wird nach Hostbedarf aufgeteilt (VLSM: größter Bedarf zuerst, ohne Lücken). Vervollständige die Netzdokumentation.',
        variables: [v('b', { min: 0, max: 255 })],
        conditions: '',
        questions: (
          [
            ['Verwaltung', 1],
            ['Vertrieb', 2],
            ['Technik', 3],
            ['Server', 4],
          ] as const
        ).map(([name, k]) =>
          defaultIpv4Question('192.168.{b}.0/24', {
            text: name,
            ipSplit: 'hosts',
            ipSplitValue: '50; 25; 12; 5',
            ipIndex: String(k),
            ipGiven: ['base', 'need'],
            ipAsk: ['network', 'prefix', 'mask', 'first', 'last', 'broadcast'],
          }),
        ),
        rounds: 1,
        allowSolution: true,
        allowNewNumbers: true,
      };
    case 'pythagoras':
      return {
        title: 'Satz des Pythagoras',
        prompt: 'Berechne die Länge der Hypotenuse c. Runde auf eine Nachkommastelle.',
        variables: [v('a', { min: 3, max: 12 }), v('b', { min: 3, max: 12 })],
        questions: [
          q('Rechtwinkliges Dreieck mit a = {a} cm und b = {b} cm. Wie lang ist c?', 'sqrt(a^2 + b^2)', { unit: 'cm', decimals: 1 }),
        ],
        rounds: 3,
      };
  }
}
