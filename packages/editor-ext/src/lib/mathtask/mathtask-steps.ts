// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Rechenwege für die Rechenaufgaben: Aus der Lösungsformel (mit eingesetzten
 * Zahlen) entsteht Schritt für Schritt die Rechnung nach "Klammer vor Punkt
 * vor Strich", bei einfachen Aufgaben mit ganzen Zahlen zusätzlich die
 * schriftliche Rechnung (Addition, Subtraktion, Multiplikation, Division).
 * Bei Zahlensystemen: Divisionsrestverfahren, Stellenwerte, Bündeln in
 * Dreier-/Vierergruppen oder der Weg über das Dezimal- bzw. Binärsystem.
 * Eigene Rechenwege der Lehrkraft (Text mit Platzhaltern) haben Vorrang.
 */
import { type PlotNode, parsePlotExpression } from '../plot/plot-math';
import {
  baseName,
  formatInBase,
  groupDigits,
  MATH_DIGITS,
  subscriptNumber,
  superscriptNumber,
  toBaseDigits,
  validBaseValue,
} from './mathtask-bases';
import { type Ipv4Field, type Ipv4Info, ipToBinary, ipv4Class } from './mathtask-ipv4';
import { ipToString } from '../network/network-model';
import {
  type MathItem,
  type MathQuestion,
  convertValue,
  fillMathTextPlain,
  formatBaseNumber,
  formatMathNumber,
  formatMathSolution,
  prettySymbol,
  stripMarks,
  useSciNotation,
  wordAnswerSentence,
  wordSymbol,
} from './mathtask-utils';

/** Zeile der schriftlichen Rechnung: eine Zelle pro Ziffer */
export type StepGridRow = {
  cells: string[];
  /** carry = kleine Überträge, result = Ergebnis (fett) */
  style?: 'carry' | 'result';
  /** Strich über dieser Zeile (von Spalte `lineFrom` bis Zeilenende) */
  line?: boolean;
  lineFrom?: number;
  lineTo?: number;
};

export type MathStep =
  /** Erklärender Satz */
  | { t: 'text'; text: string }
  /** Rechenzeile (Gleichungskette) */
  | { t: 'eq'; text: string }
  /** Schriftliche Rechnung */
  | { t: 'grid'; title: string; cols: number; rows: StepGridRow[] }
  /** Tabelle (z. B. Divisionsrestverfahren, Stellenwerte) */
  | { t: 'table'; head: string[]; rows: string[][]; firstColHead?: boolean };

const MAX_CHAIN = 25;

// ---------------------------------------------------------------------------
// Rechnen: Gleichungskette

type N = PlotNode;

function substitute(node: N, values: Record<string, number>): N {
  switch (node.t) {
    case 'var':
      return values[node.name] !== undefined ? { t: 'num', v: values[node.name] } : node;
    case 'neg': {
      const a = substitute(node.a, values);
      return a.t === 'num' ? { t: 'num', v: -a.v } : { t: 'neg', a };
    }
    case 'bin':
      return { ...node, a: substitute(node.a, values), b: substitute(node.b, values) };
    case 'call':
      return { ...node, args: node.args.map((x) => substitute(x, values)) };
    default:
      return node;
  }
}

const FN: Record<string, (...a: number[]) => number> = {
  sqrt: Math.sqrt,
  wurzel: Math.sqrt,
  abs: Math.abs,
  betrag: Math.abs,
  sin: (x) => Math.sin((x * Math.PI) / 180),
  cos: (x) => Math.cos((x * Math.PI) / 180),
  tan: (x) => Math.tan((x * Math.PI) / 180),
  ln: Math.log,
  log: (x, b) => (b === undefined ? Math.log10(x) : Math.log(x) / Math.log(b)),
  lg: Math.log10,
  exp: Math.exp,
  round: (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d,
  runden: (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d,
  floor: Math.floor,
  ceil: Math.ceil,
  min: Math.min,
  max: Math.max,
};

/** Priorität des nächsten Rechenschritts: Funktionen/Potenzen vor Punkt vor Strich. */
function prio(n: N): number {
  if (n.t === 'call') return 4;
  if (n.t === 'bin') return n.op === '^' ? 3 : n.op === '*' || n.op === '/' ? 2 : 1;
  return 0;
}

function reducible(n: N): boolean {
  if (n.t === 'bin') return n.a.t === 'num' && n.b.t === 'num';
  if (n.t === 'call') return !!FN[n.name] && n.args.every((x) => x.t === 'num');
  return false;
}

const PREC: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 };

/** Steht das Kind in Klammern? (wie in printStep) */
function wrapped(child: N, parent: N, right: boolean): boolean {
  if (parent.t !== 'bin' || child.t !== 'bin') return false;
  const pc = PREC[child.op];
  const pp = parent.op === '^' ? 5 : PREC[parent.op];
  return pc < pp || (pc === pp && right);
}

/** Klammertiefe zählt zuerst: innerste Klammer, darin Hoch vor Punkt vor Strich. */
function eff(n: N, depth: number): number {
  return depth * 10 + prio(n);
}

function childDepth(child: N, parent: N, right: boolean, depth: number): number {
  return depth + (wrapped(child, parent, right) ? 1 : 0);
}

function maxReduciblePrio(n: N, depth = 0): number {
  let best = reducible(n) ? eff(n, depth) : 0;
  if (n.t === 'bin') {
    best = Math.max(best, maxReduciblePrio(n.a, childDepth(n.a, n, false, depth)), maxReduciblePrio(n.b, childDepth(n.b, n, true, depth)));
  }
  if (n.t === 'neg') best = Math.max(best, maxReduciblePrio(n.a, depth));
  if (n.t === 'call') for (const a of n.args) best = Math.max(best, maxReduciblePrio(a, depth + 1));
  return best;
}

function compute(n: N): number {
  if (n.t === 'call') return FN[n.name](...n.args.map((a) => (a as { v: number }).v));
  if (n.t !== 'bin') return NaN;
  const a = (n.a as { v: number }).v;
  const b = (n.b as { v: number }).v;
  switch (n.op) {
    case '+':
      return a + b;
    case '-':
      return a - b;
    case '*':
      return a * b;
    case '/':
      return a / b;
    case '^':
      return Math.pow(a, b);
  }
}

const clean = (v: number) => {
  const r = Number(v.toPrecision(12));
  return Object.is(r, -0) ? 0 : r;
};

/** Einen Schritt rechnen: alle rechenbaren Teile mit der höchsten Stufe. */
function reduceStep(n: N, p: number, depth = 0): N {
  if (reducible(n) && eff(n, depth) === p) return { t: 'num', v: clean(compute(n)) };
  if (n.t === 'bin') {
    const a = reduceStep(n.a, p, childDepth(n.a, n, false, depth));
    // Gleiche Stufe von links nach rechts: rechts erst im nächsten Schritt
    if (a !== n.a && eff(n, depth) === p) return { ...n, a };
    return { ...n, a, b: reduceStep(n.b, p, childDepth(n.b, n, true, depth)) };
  }
  if (n.t === 'neg') {
    const a = reduceStep(n.a, p, depth);
    return a.t === 'num' ? { t: 'num', v: -a.v } : { t: 'neg', a };
  }
  if (n.t === 'call') return { ...n, args: n.args.map((x) => reduceStep(x, p, depth + 1)) };
  return n;
}

function fmt(v: number): string {
  return v === Math.PI ? 'π' : formatMathNumber(v, 6);
}

/** Schreibweise wie im Heft: 3 · 4, 12 : 3, 2³, √(16), negative Zahlen in Klammern. */
export function printStep(n: N, parent = 0, right = false): string {
  const wrap = (s: string, p: number) => (p < parent || (p === parent && right) ? `(${s})` : s);
  switch (n.t) {
    case 'num': {
      const s = fmt(n.v);
      // 1,6 · 10⁻¹⁹ ist selbst ein Produkt: hinter "·", ":" und bei Potenzen in Klammern
      if (useSciNotation(n.v) && /·/.test(s) && (parent > 2 || (parent === 2 && right))) return `(${s})`;
      return n.v < 0 && (parent > 0 || right) ? `(${s})` : s;
    }
    case 'var':
      return n.name;
    case 'neg':
      return wrap(`−${printStep(n.a, 3)}`, 3);
    case 'call': {
      const args = n.args.map((a) => printStep(a)).join('; ');
      if (n.name === 'sqrt' || n.name === 'wurzel') return `√(${args})`;
      if (n.name === 'abs' || n.name === 'betrag') return `|${args}|`;
      return `${n.name}(${args})`;
    }
    case 'ufn':
      return `${n.name}(${printStep(n.arg)})`;
    case 'bin': {
      const p = PREC[n.op];
      if (n.op === '^') {
        const base = printStep(n.a, 5);
        if (n.b.t === 'num' && Number.isInteger(n.b.v) && n.b.v >= 0 && n.b.v < 100) return wrap(base + superscriptNumber(n.b.v), p);
        // 10^-19 -> 10⁻¹⁹
        const negExp = n.b.t === 'neg' && n.b.a.t === 'num' ? n.b.a.v : n.b.t === 'num' && n.b.v < 0 ? -n.b.v : null;
        if (negExp !== null && Number.isInteger(negExp) && negExp > 0 && negExp < 100) return wrap(`${base}⁻${superscriptNumber(negExp)}`, p);
        return wrap(`${base}^${printStep(n.b, 5)}`, p);
      }
      const l = printStep(n.a, p);
      // 1000 · 1,6 · 10⁻¹⁹ braucht keine Klammer (anders als bei ":")
      const sciRight = n.op === '*' && n.b.t === 'num' && n.b.v > 0 && useSciNotation(n.b.v);
      const r = sciRight ? fmt((n.b as { v: number }).v) : printStep(n.b, p, true);
      const op = n.op === '*' ? '·' : n.op === '/' ? ':' : n.op === '-' ? '−' : '+';
      return wrap(`${l} ${op} ${r}`, p);
    }
  }
}

/** Gleichungskette "2 + 3 · 4 = 2 + 12 = 14" (Teile als Liste). */
export function calcChain(formula: string, values: Record<string, number>): string[] {
  let node: N;
  try {
    node = substitute(parsePlotExpression(formula.trim(), []), values);
  } catch {
    return [];
  }
  const out = [printStep(node)];
  for (let i = 0; i < MAX_CHAIN && node.t !== 'num'; i++) {
    const p = maxReduciblePrio(node);
    if (!p) break;
    const next = reduceStep(node, p);
    if (next === node) break;
    node = next;
    const s = printStep(node);
    if (s !== out[out.length - 1]) out.push(s);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Schriftliche Rechnung

const digits = (n: number) => String(n).split('');

function placeRight(cells: string[], text: string[], endCol: number) {
  for (let i = 0; i < text.length; i++) {
    const c = endCol - (text.length - 1 - i);
    if (c >= 0 && c < cells.length) cells[c] = text[i];
  }
}

const emptyRow = (cols: number) => Array.from({ length: cols }, () => '');

/** Schriftliche Addition mit Überträgen. */
export function writtenAddition(a: number, b: number): MathStep {
  const sum = a + b;
  const cols = Math.max(digits(a).length, digits(b).length, digits(sum).length) + 1;
  const last = cols - 1;
  const r1 = emptyRow(cols);
  placeRight(r1, digits(a), last);
  const r2 = emptyRow(cols);
  placeRight(r2, digits(b), last);
  r2[0] = '+';
  const carry = emptyRow(cols);
  const da = digits(a).reverse();
  const db = digits(b).reverse();
  let c = 0;
  for (let i = 0; i < cols; i++) {
    const s = Number(da[i] ?? 0) + Number(db[i] ?? 0) + c;
    c = Math.floor(s / 10);
    if (c && last - i - 1 >= 1) carry[last - i - 1] = String(c);
  }
  const res = emptyRow(cols);
  placeRight(res, digits(sum), last);
  return {
    t: 'grid',
    title: 'Schriftliche Addition',
    cols,
    rows: [{ cells: r1 }, { cells: r2 }, { cells: carry, style: 'carry' }, { cells: res, style: 'result', line: true }],
  };
}

/** Schriftliche Subtraktion (Ergänzungsverfahren mit Übertrag). */
export function writtenSubtraction(a: number, b: number): MathStep {
  const diff = a - b;
  const cols = Math.max(digits(a).length, digits(b).length) + 1;
  const last = cols - 1;
  const r1 = emptyRow(cols);
  placeRight(r1, digits(a), last);
  const r2 = emptyRow(cols);
  placeRight(r2, digits(b), last);
  r2[0] = '−';
  const carry = emptyRow(cols);
  const da = digits(a).reverse();
  const db = digits(b).reverse();
  let c = 0;
  for (let i = 0; i < da.length; i++) {
    const sub = Number(db[i] ?? 0) + c;
    c = sub > Number(da[i]) ? 1 : 0;
    if (c && last - i - 1 >= 1 && i + 1 < da.length) carry[last - i - 1] = '1';
  }
  const res = emptyRow(cols);
  placeRight(res, digits(diff), last);
  return {
    t: 'grid',
    title: 'Schriftliche Subtraktion',
    cols,
    rows: [{ cells: r1 }, { cells: r2 }, { cells: carry, style: 'carry' }, { cells: res, style: 'result', line: true }],
  };
}

/** Schriftliche Multiplikation: Teilprodukte unter den Ziffern des 2. Faktors. */
export function writtenMultiplication(a: number, b: number): MathStep {
  const A = digits(a);
  const B = digits(b);
  const prod = a * b;
  // Spalte 0 bleibt frei für Überläufe und das Pluszeichen
  const off = Math.max(1, digits(prod).length - (A.length + B.length) + 1);
  const cols = off + A.length + 1 + B.length;
  const last = cols - 1;
  const head = emptyRow(cols);
  A.forEach((d, i) => (head[off + i] = d));
  head[off + A.length] = '·';
  B.forEach((d, i) => (head[off + A.length + 1 + i] = d));
  const rows: StepGridRow[] = [{ cells: head }];
  if (B.length === 1) {
    const res = emptyRow(cols);
    placeRight(res, digits(prod), last);
    rows.push({ cells: res, style: 'result', line: true, lineFrom: 0 });
    return { t: 'grid', title: 'Schriftliche Multiplikation', cols, rows };
  }
  const partials: { end: number; ds: string[] }[] = [];
  B.forEach((d, j) => {
    const p = a * Number(d);
    const end = off + A.length + 1 + j;
    const cells = emptyRow(cols);
    placeRight(cells, digits(p), end);
    rows.push({ cells, line: j === 0 });
    partials.push({ end, ds: digits(p) });
  });
  // Überträge beim Addieren der Teilprodukte
  const carry = emptyRow(cols);
  let c = 0;
  for (let col = last; col >= 1; col--) {
    let s = c;
    for (const p of partials) {
      const idx = p.ds.length - 1 - (p.end - col);
      if (idx >= 0 && idx < p.ds.length && col <= p.end) s += Number(p.ds[idx]);
    }
    c = Math.floor(s / 10);
    if (c && col - 1 >= 1) carry[col - 1] = String(c);
  }
  rows.push({ cells: carry, style: 'carry' });
  const res = emptyRow(cols);
  placeRight(res, digits(prod), last);
  rows.push({ cells: res, style: 'result', line: true });
  return { t: 'grid', title: 'Schriftliche Multiplikation', cols, rows };
}

/** Schriftliche Division (ganzzahlig, ggf. mit Rest). */
export function writtenDivision(a: number, b: number): MathStep | null {
  if (b <= 0 || a < b) return null;
  const A = digits(a);
  const q = Math.floor(a / b);
  const rest = a - q * b;
  const tail = ` : ${b} = ${q}${rest ? ` Rest ${rest}` : ''}`.split('');
  const cols = 1 + A.length + tail.length;
  const head = emptyRow(cols);
  A.forEach((d, i) => (head[1 + i] = d));
  tail.forEach((ch, i) => (head[1 + A.length + i] = ch === ' ' ? '' : ch));
  const rows: StepGridRow[] = [{ cells: head }];
  let cur = 0;
  let started = false;
  for (let i = 0; i < A.length; i++) {
    cur = cur * 10 + Number(A[i]);
    if (!started && cur < b) continue;
    started = true;
    const qd = Math.floor(cur / b);
    const prod = qd * b;
    const col = 1 + i;
    const sub = emptyRow(cols);
    const pd = digits(prod);
    placeRight(sub, pd, col);
    sub[Math.max(0, col - pd.length)] = '−';
    rows.push({ cells: sub });
    cur -= prod;
    const remRow = emptyRow(cols);
    const remDigits = digits(cur);
    const hasNext = i + 1 < A.length;
    placeRight(remRow, hasNext ? [...remDigits, A[i + 1]] : remDigits, hasNext ? col + 1 : col);
    if (hasNext && cur === 0) remRow[col] = '';
    // Strich unter der abgezogenen Zahl
    rows.push({ cells: remRow, line: true, lineFrom: col - pd.length + 1, lineTo: col, style: hasNext ? undefined : 'result' });
  }
  return { t: 'grid', title: 'Schriftliche Division', cols, rows };
}

function writtenFor(node: N): MathStep | null {
  if (node.t !== 'bin' || node.a.t !== 'num' || node.b.t !== 'num') return null;
  const a = node.a.v;
  const b = node.b.v;
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) return null;
  if (a > 1e9 || b > 1e9) return null;
  const big = a >= 10 || b >= 10;
  switch (node.op) {
    case '+':
      return big ? writtenAddition(a, b) : null;
    case '-':
      return big && a >= b ? writtenSubtraction(a, b) : null;
    case '*':
      return big && a * b < 1e12 ? writtenMultiplication(a, b) : null;
    case '/':
      return a >= 10 && b > 1 ? writtenDivision(a, b) : null;
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Zahlensysteme

const digitLabel = (d: number) => (d >= 10 ? `${d} (${MATH_DIGITS[d]})` : String(d));

/** Dezimal -> Basis b: Divisionsrestverfahren */
export function divisionRemainderSteps(n: number, base: number): MathStep[] {
  if (n === 0) return [{ t: 'text', text: 'Die Null ist in jedem Zahlensystem 0.' }];
  const rows: string[][] = [];
  let x = n;
  while (x > 0) {
    const q = Math.floor(x / base);
    const r = x % base;
    rows.push([`${x} : ${base}`, String(q), digitLabel(r)]);
    x = q;
  }
  return [
    { t: 'text', text: `Divisionsrestverfahren: Teile immer wieder durch ${base}, bis 0 herauskommt, und schreibe jeweils den Rest auf.` },
    { t: 'table', head: ['Rechnung', 'Ergebnis', 'Rest'], rows },
    {
      t: 'text',
      text: `Die Reste von unten nach oben gelesen ergeben die Zahl: ${formatBaseNumber(n, 10)} = ${formatBaseNumber(n, base)}`,
    },
  ];
}

/** Basis b -> Dezimal: Stellenwerte */
export function placeValueSteps(n: number, base: number): MathStep[] {
  const ds = toBaseDigits(n, base).split('');
  const k = ds.length;
  const powers = ds.map((_, i) => `${base}${superscriptNumber(k - 1 - i)}`);
  const place = ds.map((_, i) => base ** (k - 1 - i));
  const vals = ds.map((d) => MATH_DIGITS.indexOf(d));
  const terms = vals.map((v, i) => v * place[i]);
  const rows: string[][] = [
    ['Stellenwert', ...powers],
    ['', ...place.map(String)],
    ['Ziffer', ...ds.map((d, i) => (vals[i] >= 10 ? `${d} = ${vals[i]}` : d))],
    ['Ziffer · Stellenwert', ...terms.map(String)],
  ];
  const nonZero = terms.filter((t) => t > 0);
  const sum1 = vals.map((v, i) => `${v} · ${powers[i]}`).join(' + ');
  const sum2 = nonZero.length ? nonZero.join(' + ') : '0';
  return [
    { t: 'text', text: `Jede Ziffer wird mit ihrem Stellenwert (Potenz von ${base}) malgenommen, danach wird alles addiert.` },
    { t: 'table', head: [], rows, firstColHead: true },
    { t: 'eq', text: `${formatBaseNumber(n, base)} = ${sum1}` },
    { t: 'eq', text: `= ${sum2} = ${n}` },
  ];
}

const POW2: Record<number, number> = { 2: 1, 4: 2, 8: 3, 16: 4, 32: 5 };

/** Binär -> 8/16: Bündeln */
export function groupingSteps(n: number, toBase: number): MathStep[] {
  const size = POW2[toBase];
  const bin = toBaseDigits(n, 2);
  const padded = bin.padStart(Math.ceil(bin.length / size) * size, '0');
  const groups: string[] = [];
  for (let i = 0; i < padded.length; i += size) groups.push(padded.slice(i, i + size));
  const vals = groups.map((g) => parseInt(g, 2));
  const word = size === 3 ? 'Dreiergruppen' : size === 4 ? 'Vierergruppen' : `Gruppen zu je ${size}`;
  return [
    {
      t: 'text',
      text: `Weil ${toBase} = 2${superscriptNumber(size)} ist, steht jede ${toBase === 16 ? 'Hex' : toBase === 8 ? 'Oktal' : ''}ziffer für genau ${size} Binärstellen. Teile die Binärzahl von rechts in ${word} (vorne mit Nullen auffüllen) und rechne jede Gruppe einzeln um.`,
    },
    {
      t: 'table',
      head: [],
      rows: [
        ['Gruppe', ...groups],
        ['Wert', ...vals.map(String)],
        ['Ziffer', ...vals.map((v) => MATH_DIGITS[v])],
      ],
      firstColHead: true,
    },
    { t: 'eq', text: `${formatBaseNumber(n, 2)} = ${formatBaseNumber(n, toBase)}` },
  ];
}

/** 8/16 -> Binär: jede Ziffer einzeln */
export function ungroupSteps(n: number, fromBase: number): MathStep[] {
  const size = POW2[fromBase];
  const ds = toBaseDigits(n, fromBase).split('');
  const groups = ds.map((d) => MATH_DIGITS.indexOf(d).toString(2).padStart(size, '0'));
  return [
    {
      t: 'text',
      text: `Weil ${fromBase} = 2${superscriptNumber(size)} ist, wird jede Ziffer einzeln in ${size} Binärstellen umgerechnet (vorne mit Nullen auffüllen). Führende Nullen fallen am Ende weg.`,
    },
    {
      t: 'table',
      head: [],
      rows: [
        ['Ziffer', ...ds.map((d) => (MATH_DIGITS.indexOf(d) >= 10 ? `${d} = ${MATH_DIGITS.indexOf(d)}` : d))],
        ['Binär', ...groups],
      ],
      firstColHead: true,
    },
    {
      t: 'eq',
      text:
        groups.join('') === toBaseDigits(n, 2)
          ? `${formatBaseNumber(n, fromBase)} = ${formatBaseNumber(n, 2)}`
          : `${formatBaseNumber(n, fromBase)} = (${groupDigits(groups.join(''), 2)})₂ = ${formatBaseNumber(n, 2)}`,
    },
  ];
}

/** Rechenweg für eine Umrechnung. */
export function convertSteps(n: number, from: number, to: number): MathStep[] {
  if (!validBaseValue(n)) return [];
  if (from === to) return [{ t: 'text', text: 'Ausgangs- und Zielsystem sind gleich, die Zahl bleibt gleich.' }];
  if (from === 10) return divisionRemainderSteps(n, to);
  if (to === 10) return placeValueSteps(n, from);
  if (from === 2 && POW2[to]) return groupingSteps(n, to);
  if (to === 2 && POW2[from]) return ungroupSteps(n, from);
  if (POW2[from] && POW2[to]) {
    return [
      { t: 'text', text: `Am einfachsten über das Binärsystem: erst ins Binärsystem, dann ins ${baseName(to)}.` },
      { t: 'text', text: `1. ${baseName(from)} → Binärsystem` },
      ...ungroupSteps(n, from),
      { t: 'text', text: `2. Binärsystem → ${baseName(to)}` },
      ...groupingSteps(n, to),
    ];
  }
  return [
    { t: 'text', text: `Über das Dezimalsystem: erst ins Dezimalsystem, dann ins ${baseName(to)}.` },
    { t: 'text', text: `1. ${baseName(from)} → Dezimalsystem` },
    ...placeValueSteps(n, from),
    { t: 'text', text: `2. Dezimalsystem → ${baseName(to)}` },
    ...divisionRemainderSteps(n, to),
  ];
}

// ---------------------------------------------------------------------------
// Gesamter Rechenweg einer Aufgabe

/** Eigener Rechenweg: eine Zeile pro Schritt, Platzhalter {a} werden ersetzt. */
export function customSteps(q: MathQuestion, values: Record<string, number>): MathStep[] {
  return q.steps
    .split(/\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim())
    .map((l) => {
      const text = fillMathTextPlain(stripMarks(l), values);
      return /^\s*=|^[\d\s()+\-−·*:/=,.^²³√π]+$/.test(text) ? { t: 'eq' as const, text } : { t: 'text' as const, text };
    });
}

/** Buchstaben, die in einer Formel vorkommen (in der Reihenfolge des Auftretens). */
export function formulaVars(formula: string): string[] {
  let node: N;
  try {
    node = parsePlotExpression(formula.trim(), []);
  } catch {
    return [];
  }
  const out: string[] = [];
  const walk = (n: any) => {
    if (!n) return;
    if (n.t === 'var' && !out.includes(n.name)) out.push(n.name);
    if (n.a) walk(n.a);
    if (n.b) walk(n.b);
    if (n.args) n.args.forEach(walk);
    if (n.arg) walk(n.arg);
  };
  walk(node);
  return out;
}

/**
 * Rechenweg einer Textaufgabe wie im Heft: Gegeben, Gesucht, Formel,
 * Rechnung (mit Einheit am Ergebnis) und Antwortsatz.
 */
export function wordSteps(item: MathItem, vars: { name: string; unit: string; label: string }[] = []): MathStep[] {
  const q = item.question;
  const steps: MathStep[] = [];
  const unit = q.unit ? ` ${q.unit}` : '';
  const used = formulaVars(q.answer).filter((n) => item.values[n] !== undefined);
  if (used.length) {
    const given = used.map((n) => {
      const v = vars.find((x) => x.name === n);
      const u = v?.unit?.trim() ? ` ${v.unit.trim()}` : '';
      const label = v?.label?.trim() ? ` (${v.label.trim()})` : '';
      return `${prettySymbol(n)} = ${formatMathNumber(item.values[n])}${u}${label}`;
    });
    steps.push({ t: 'text', text: `Gegeben: ${given.join('; ')}` });
  }
  const rawSym = wordSymbol(q);
  const sym = rawSym ? prettySymbol(rawSym) : '';
  if (sym || q.symbolLabel.trim()) {
    const label = q.symbolLabel.trim() === rawSym ? '' : q.symbolLabel.trim();
    const what = [label, sym].filter(Boolean).join(' ');
    steps.push({ t: 'text', text: `Gesucht: ${what}${q.unit ? ` in ${q.unit}` : ''}` });
  }
  let pretty = '';
  try {
    pretty = printStep(parsePlotExpression(q.answer.trim(), []));
  } catch {
    pretty = q.answer.trim();
  }
  const lhs = sym ? `${sym} = ` : '';
  if (used.length) steps.push({ t: 'eq', text: `Formel: ${lhs}${pretty}` });
  const chain = calcChain(q.answer, item.values);
  const exact = chain[chain.length - 1] ?? '';
  const rounded = q.decimals !== null && Number.isFinite(item.solution) ? formatMathNumber(item.solution, q.decimals) : null;
  const roundTail = rounded !== null && rounded !== exact ? ` ≈ ${rounded}` : '';
  if (chain.length) {
    const body = chain.length > 1 ? chain.join(' = ') : `${exact}`;
    steps.push({ t: 'eq', text: `Rechnung: ${lhs}${body}${roundTail}${unit}` });
  }
  const sentence = wordAnswerSentence(q, item.values);
  steps.push({ t: 'text', text: `Antwort: ${sentence || `${lhs}${formatMathSolution(q, item.values)}`}` });
  return steps;
}

export function mathSteps(item: MathItem, vars: { name: string; unit: string; label: string }[] = []): MathStep[] {
  const q = item.question;
  if (q.steps.trim()) return customSteps(q, item.values);
  if (q.kind === 'convert') return convertSteps(convertValue(q, item.values), q.fromBase, q.toBase);
  if (q.kind === 'word') return wordSteps(item, vars);
  if (item.ipv4) return ipv4Steps(item.ipv4.info, item.question.ipAsk);

  const chain = calcChain(q.answer, item.values);
  if (!chain.length) return [];
  const steps: MathStep[] = [];
  let node: N | null = null;
  try {
    node = substitute(parsePlotExpression(q.answer.trim(), []), item.values);
  } catch {
    node = null;
  }
  const written = node ? writtenFor(node) : null;
  const unit = q.unit ? ` ${q.unit}` : '';
  const exact = chain[chain.length - 1];
  const rounded = q.decimals !== null && Number.isFinite(item.solution) ? formatMathNumber(item.solution, q.decimals) : null;
  const roundTail = rounded !== null && rounded !== exact ? ` ≈ ${rounded}` : '';
  if (chain.length > 1 || roundTail) {
    if (chain.length > 2) steps.push({ t: 'text', text: 'Klammern zuerst, dann Hoch, dann Punkt- vor Strichrechnung:' });
    steps.push({ t: 'eq', text: chain.join(' = ') + roundTail + unit });
  }
  if (written) steps.push(written);
  if (rounded !== null && roundTail) {
    steps.push({ t: 'text', text: `Auf ${q.decimals === 0 ? 'ganze Zahlen' : `${q.decimals} Nachkommastelle${q.decimals === 1 ? '' : 'n'}`} gerundet: ${rounded}${unit}` });
  }
  return steps;
}

// ---------------------------------------------------------------------------
// IPv4

const CLASS_RANGES: Record<string, string> = {
  A: '0 bis 127',
  B: '128 bis 191',
  C: '192 bis 223',
  D: '224 bis 239 (Multicast)',
  E: '240 bis 255 (reserviert)',
};

/** Rechenweg einer Netzdokumentations-Zeile: Aufteilung, UND-Verknüpfung binär, Hostanzahl. */
export function ipv4Steps(info: Ipv4Info, ask: Ipv4Field[] = []): MathStep[] {
  if (info.error) return [];
  const steps: MathStep[] = [];
  if (ask.includes('class') || info.noPrefix) {
    const c = ipv4Class(info.ip);
    steps.push({ t: 'text', text: `Das erste Oktett ${info.ip >>> 24} liegt im Bereich ${CLASS_RANGES[c]} → Klasse ${c}.` });
  }
  if (info.noPrefix) {
    steps.push({ t: 'table', head: ['', 'Dezimal', 'Binär'], rows: [['IP-Adresse', ipToString(info.ip), ipToBinary(info.ip)]], firstColHead: true });
    return steps;
  }
  const p = info.prefix;
  const size = 2 ** (32 - p);
  if (info.split === 'subnets') {
    const bits = p - info.basePrefix;
    steps.push({
      t: 'text',
      text: `Für ${info.needSubnets} Subnetze braucht man ${bits} zusätzliche Netzbit (2^${bits} = ${2 ** bits} ≥ ${info.needSubnets}) → neues Präfix /${info.basePrefix} + ${bits} = /${p}.`,
    });
    steps.push({
      t: 'text',
      text: `Jedes Subnetz hat 2^${32 - p} = ${size} Adressen. Subnetz ${info.index} beginnt bei ${ipToString(info.baseNetwork)} + ${info.index - 1} · ${size} = ${ipToString(info.network)}.`,
    });
  } else if (info.split === 'hosts' && !info.vlsm) {
    const h = 32 - p;
    steps.push({
      t: 'text',
      text: `Für ${info.needHosts} Hosts braucht man ${h} Hostbit (2^${h} − 2 = ${2 ** h - 2} ≥ ${info.needHosts}) → Präfix /32 − ${h} = /${p}.`,
    });
    steps.push({
      t: 'text',
      text: `Jedes Subnetz hat ${size} Adressen. Subnetz ${info.index} beginnt bei ${ipToString(info.baseNetwork)} + ${info.index - 1} · ${size} = ${ipToString(info.network)}.`,
    });
  } else if (info.vlsm) {
    steps.push({ t: 'text', text: `VLSM: Den größten Bedarf zuerst vergeben, die Netze lückenlos ab ${ipToString(info.baseNetwork)}/${info.basePrefix} hintereinander.` });
    const order = info.vlsm.map((a, i) => ({ ...a, i })).sort((a, b) => b.hosts - a.hosts || a.i - b.i);
    steps.push({
      t: 'table',
      head: ['Bedarf', 'Hostbit', 'Präfix', 'Netzadresse', 'Broadcast'],
      rows: order.map((a) => [
        `${a.i + 1 === info.index ? '▶ ' : ''}${a.hosts} Hosts`,
        `${32 - a.prefix} (2^${32 - a.prefix} − 2 = ${2 ** (32 - a.prefix) - 2})`,
        `/${a.prefix}`,
        ipToString(a.network),
        ipToString((a.network + 2 ** (32 - a.prefix) - 1) >>> 0),
      ]),
    });
  }
  const rows: string[][] = [];
  if (info.split === 'none') rows.push(['IP-Adresse', ipToString(info.ip), ipToBinary(info.ip, p)]);
  rows.push([`Subnetzmaske (/${p})`, ipToString(info.mask), ipToBinary(info.mask, p)]);
  rows.push([info.split === 'none' ? 'Netzadresse (IP UND Maske)' : 'Netzadresse (Hostteil 0)', ipToString(info.network), ipToBinary(info.network, p)]);
  if (p <= 30) rows.push(['Erster Host (Netz + 1)', ipToString(info.first), ipToBinary(info.first, p)]);
  if (p <= 30) rows.push(['Letzter Host (Broadcast − 1)', ipToString(info.last), ipToBinary(info.last, p)]);
  rows.push(['Broadcast (Hostteil alles 1)', ipToString(info.broadcast), ipToBinary(info.broadcast, p)]);
  if (ask.includes('wildcard')) rows.push(['Wildcard (Maske umgedreht)', ipToString(~info.mask >>> 0), ipToBinary(~info.mask >>> 0, p)]);
  steps.push({ t: 'table', head: ['', 'Dezimal', 'Binär (Netzteil | Hostteil)'], rows, firstColHead: true });
  const h = 32 - p;
  if (p <= 30) steps.push({ t: 'eq', text: `Hostteil: 32 − ${p} = ${h} Bit → 2^${h} − 2 = ${2 ** h - 2} nutzbare Hosts` });
  else steps.push({ t: 'text', text: p === 31 ? '/31: Punkt-zu-Punkt-Netz (RFC 3021), beide Adressen nutzbar.' : '/32: einzelne Adresse.' });
  return steps;
}

/** Hat die Aufgabe einen sinnvollen Rechenweg? (Nicht bei "7 =" mit Lösung 7.) */
export function hasMathSteps(item: MathItem, vars: { name: string; unit: string; label: string }[] = []): boolean {
  return mathSteps(item, vars).length > 0;
}

export { formatInBase };
