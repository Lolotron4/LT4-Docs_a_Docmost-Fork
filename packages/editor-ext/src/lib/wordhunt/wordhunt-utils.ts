// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Wort-Detektiv: Lesende suchen in einem Text bestimmte Wörter (z. B. Fach-
 * oder Fremdwörter) und markieren sie per Klick. Hilfsfunktionen, die Editor
 * (Web + Client-App) und Server gemeinsam nutzen, damit alle gleich rechnen.
 *
 * Schreibweise im Text:
 *   [Diode]                  gesuchtes Wort (auch mehrere: [ohmsches Gesetz])
 *   [Diode|Lässt Strom nur in eine Richtung durch]   mit Erklärung
 *   \[ und \]                eckige Klammer als normales Zeichen
 * Klammern ohne Buchstaben oder Ziffern, z. B. [...], bleiben normaler Text.
 *
 * Antworten: Schlüssel = Nummer des Worts im Text, Wert = das Wort selbst.
 * Ändert sich der Text später, wird die Markierung am Wort wiedergefunden.
 */

export const WORDHUNT_MAX_TEXT = 20000;
export const WORDHUNT_MAX_TARGETS = 150;
/** So viele Zeilen speichert der Server höchstens pro Antwort. */
export const WORDHUNT_MAX_MARKS = 200;
export const WORDHUNT_MAX_NOTE = 300;

/** Gesuchte Stelle, Positionen beziehen sich auf den Text ohne Klammern. */
export interface WordHuntRange {
  start: number;
  end: number;
  note: string;
}

export interface WordHuntToken {
  index: number;
  text: string;
  start: number;
  end: number;
  /** Nummer des gesuchten Worts, zu dem dieses Wort gehört */
  target: number | null;
}

export interface WordHuntTarget {
  index: number;
  text: string;
  note: string;
  /** Nummern der Wörter im Text (mehrere z. B. bei "ohmsches Gesetz") */
  tokens: number[];
  range: WordHuntRange;
}

export interface WordHuntTask {
  /** Text ohne Klammern und Erklärungen */
  plain: string;
  tokens: WordHuntToken[];
  targets: WordHuntTarget[];
}

export interface WordHuntScore {
  /** Punkte (gefunden, ggf. minus falsch markierte) */
  correct: number;
  total: number;
  /** Anzahl markierter Wörter */
  filled: number;
  /** pro gesuchtem Wort: vollständig markiert? */
  results: boolean[];
  found: number;
  /** falsch markierte Wörter */
  wrong: string[];
}

// Bindestriche, Apostrophe und Gendern (Schüler*innen, Schüler:innen) halten
// ein Wort zusammen, Punkt und Komma nur zwischen Ziffern (3,5).
const WORD =
  /(?:\p{N}+(?:[.,]\p{N}+)+[\p{L}\p{N}\p{M}]*|[\p{L}\p{N}\p{M}]+)(?:[-\u2010\u2011'’*_:](?=[\p{L}\p{N}])[\p{L}\p{N}\p{M}]+)*(?:\+\+|#)?/gu;
const HAS_WORD = /[\p{L}\p{N}]/u;

/** Zerlegt die Schreibweise mit Klammern in Text und gesuchte Stellen. */
function parseMarkup(value: unknown): { plain: string; ranges: WordHuntRange[] } {
  const source = (typeof value === 'string' ? value : '').replace(/\r\n?/g, '\n').slice(0, WORDHUNT_MAX_TEXT);
  const ranges: WordHuntRange[] = [];
  let plain = '';
  let i = 0;
  const escaped = (pos: number) => source[pos] === '\\' && (source[pos + 1] === '[' || source[pos + 1] === ']');

  while (i < source.length) {
    if (escaped(i)) {
      plain += source[i + 1];
      i += 2;
      continue;
    }
    if (source[i] === '[' && ranges.length < WORDHUNT_MAX_TARGETS) {
      let j = i + 1;
      let inner = '';
      while (j < source.length && !'[]\n'.includes(source[j])) {
        if (escaped(j)) j += 1;
        inner += source[j];
        j += 1;
      }
      const bar = inner.indexOf('|');
      const word = (bar < 0 ? inner : inner.slice(0, bar)).trim();
      if (source[j] === ']' && HAS_WORD.test(word)) {
        const note = bar < 0 ? '' : inner.slice(bar + 1).trim().slice(0, WORDHUNT_MAX_NOTE);
        ranges.push({ start: plain.length, end: plain.length + word.length, note });
        plain += word;
        i = j + 1;
        continue;
      }
    }
    plain += source[i];
    i += 1;
  }
  return { plain, ranges };
}

export function parseWordHunt(text: unknown): WordHuntTask {
  const { plain, ranges } = parseMarkup(text);
  const tokens: WordHuntToken[] = [];
  for (const m of plain.matchAll(WORD)) {
    tokens.push({ index: tokens.length, text: m[0], start: m.index, end: m.index + m[0].length, target: null });
  }
  const targets: WordHuntTarget[] = [];
  let from = 0;
  for (const range of ranges) {
    while (from < tokens.length && tokens[from].end <= range.start) from += 1;
    const own: number[] = [];
    for (let k = from; k < tokens.length && tokens[k].start < range.end; k += 1) {
      if (tokens[k].target !== null) continue;
      tokens[k].target = targets.length;
      own.push(k);
    }
    if (!own.length) continue;
    targets.push({
      index: targets.length,
      // Ganze Wörter: aus "[Strom]kreis" wird "Stromkreis"
      text: plain.slice(tokens[own[0]].start, tokens[own[own.length - 1]].end),
      note: range.note,
      tokens: own,
      range,
    });
  }
  return { plain, tokens, targets };
}

/** Gegenstück zu parseWordHunt: Text und gesuchte Stellen -> Schreibweise mit Klammern. */
export function buildWordHuntText(plain: string, ranges: WordHuntRange[]): string {
  const literal = (s: string) =>
    s.replace(/\[([^[\]\n]*)\]/g, (all, inner) => (HAS_WORD.test(inner) ? `\\[${inner}\\]` : all));
  const inside = (s: string) => 
    s.replace(/\s*\n\s*/g, ' ').replace(/\\+$/, '').replace(/[[\]]/g, '\\$&');
  let out = '';
  let pos = 0;
  for (const r of [...ranges].sort((a, b) => a.start - b.start)) {
    if (r.start < pos) continue;
    out += literal(plain.slice(pos, r.start));
    const note = r.note.trim();
    out += `[${inside(plain.slice(r.start, r.end))}${note ? `|${inside(note)}` : ''}]`;
    pos = r.end;
  }
  return out + literal(plain.slice(pos));
}

const sameWord = (a: string, b: string) => a.toLocaleLowerCase('de-DE') === b.toLocaleLowerCase('de-DE');

/**
 * Wort im Bearbeiten-Dialog an- oder abwählen. `last` für mehrere Wörter, die
 * zusammen gesucht werden. `everywhere`: gleiche Wörter im Text mitnehmen.
 */
export function toggleWordHuntTarget(
  text: string,
  first: number,
  last = first,
  everywhere = false,
): string {
  const task = parseWordHunt(text);
  const a = task.tokens[Math.min(first, last)];
  const b = task.tokens[Math.max(first, last)];
  if (!a || !b) return text;
  // Grenzen auf ganze Wörter bringen, damit Markierungen eindeutig bleiben
  const all = task.targets.map((x) => ({
    text: x.text,
    first: x.tokens[0],
    last: x.tokens[x.tokens.length - 1],
    range: {
      start: task.tokens[x.tokens[0]].start,
      end: task.tokens[x.tokens[x.tokens.length - 1]].end,
      note: x.note,
    },
  }));
  if (first === last && a.target !== null) {
    const gone = task.targets[a.target];
    return buildWordHuntText(
      task.plain,
      all
        .filter((x, i) => i !== gone.index && !(everywhere && sameWord(x.text, gone.text)))
        .map((x) => x.range),
    );
  }
  const kept = all.filter((x) => x.last < a.index || x.first > b.index).map((x) => x.range);
  const added = [{ start: a.start, end: b.end, note: '' }];
  if (everywhere && first === last) {
    for (const x of task.tokens) {
      if (x.index !== a.index && x.target === null && sameWord(x.text, a.text)) {
        added.push({ start: x.start, end: x.end, note: '' });
      }
    }
  }
  return buildWordHuntText(task.plain, [...kept, ...added].slice(0, WORDHUNT_MAX_TARGETS));
}

/** Erklärung zu einem gesuchten Wort ändern (gilt für alle gleichen Wörter). */
export function setWordHuntNote(text: string, target: number, note: string): string {
  const task = parseWordHunt(text);
  const word = task.targets[target]?.text ?? '';
  return buildWordHuntText(
    task.plain,
    task.targets.map((x) => ({ ...x.range, note: sameWord(x.text, word) ? note.slice(0, WORDHUNT_MAX_NOTE) : x.note })),
  );
}

/**
 * Gespeicherte Markierungen auf den aktuellen Text beziehen. Steht an der
 * Stelle inzwischen ein anderes Wort, gilt das nächstgelegene gleiche Wort.
 */
export function wordHuntMarks(task: WordHuntTask, values: Record<string, string>): Set<number> {
  const marks = new Set<number>();
  const moved: { index: number; word: string }[] = [];
  for (const [key, word] of Object.entries(values)) {
    const index = Number(key);
    if (!Number.isInteger(index) || index < 0 || !word) continue;
    if (task.tokens[index]?.text === word) marks.add(index);
    else moved.push({ index, word });
  }
  for (const m of moved) {
    let best: number | null = null;
    for (const x of task.tokens) {
      if (x.text !== m.word || marks.has(x.index)) continue;
      if (best === null || Math.abs(x.index - m.index) < Math.abs(best - m.index)) best = x.index;
    }
    if (best !== null) marks.add(best);
  }
  return marks;
}

export function scoreWordHuntMarks(task: WordHuntTask, marks: Set<number>, penalty: boolean): WordHuntScore {
  const results = task.targets.map((x) => x.tokens.every((i) => marks.has(i)));
  const found = results.filter(Boolean).length;
  const wrong = [...marks]
    .sort((a, b) => a - b)
    .filter((i) => task.tokens[i].target === null)
    .map((i) => task.tokens[i].text);
  return {
    correct: Math.max(0, found - (penalty ? wrong.length : 0)),
    total: task.targets.length,
    filled: marks.size,
    results,
    found,
    wrong,
  };
}

/** Auswertung auf dem Server: Antworten als Zeilen "Nummer=Wort". */
export function scoreWordHunt(attrs: any, answers: unknown): WordHuntScore {
  const task = parseWordHunt(attrs?.text);
  const values: Record<string, string> = {};
  for (const line of Array.isArray(answers) ? answers : []) {
    const eq = typeof line === 'string' ? line.indexOf('=') : -1;
    if (eq > 0) values[line.slice(0, eq)] = line.slice(eq + 1);
  }
  return scoreWordHuntMarks(task, wordHuntMarks(task, values), attrs?.penalty !== false);
}

export function wordHuntTotal(attrs: any): number {
  return parseWordHunt(attrs?.text).targets.length;
}

/**
 * Attribute ohne Lösung (Prüfungsmodus, Lösungsschutz). Die Anzahl bleibt
 * erhalten, falls sie angezeigt werden soll.
 */
export function stripWordHuntSolution(attrs: Record<string, any>): Record<string, any> {
  const task = parseWordHunt(attrs.text);
  return {
    ...attrs,
    text: buildWordHuntText(task.plain, []),
    hiddenCount: attrs.showCount === false ? null : task.targets.length,
    allowCheck: false,
    allowSolution: false,
  };
}

/** Lesbare Fassung ohne Lösungen (Suche, Export, Druck). */
export function wordHuntToPlainLines(attrs: any): string[] {
  const task = parseWordHunt(attrs?.text);
  const count = attrs?.hiddenCount ?? task.targets.length;
  return [
    attrs?.title || 'Wort-Detektiv',
    ...(attrs?.instruction ? [String(attrs.instruction)] : []),
    ...task.plain.split('\n').filter((l) => l.trim()),
    ...(attrs?.showCount !== false && count ? [`Gesucht: ${count}`] : []),
  ];
}
