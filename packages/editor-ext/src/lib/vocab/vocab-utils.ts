// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Vokabel- und Fachwörtertrainer.
 *
 * Eine Vokabelliste (Wort – Bedeutung, optional Lektion, Beispielsatz, Tipp)
 * wird abgefragt: eintippen, aus vier Antworten wählen oder als Karteikarte
 * umdrehen. Der Lernstand läuft über denselben Karteikasten wie bei den
 * Lernkarten (rateFlashcard, fünf Fächer), darum heißen die Seiten intern
 * "front" (Wort) und "back" (Bedeutung).
 *
 * Beim Eintippen wird tolerant geprüft: Groß-/Kleinschreibung, Satzzeichen,
 * Teile in Klammern ("(to) go") und mehrere erlaubte Antworten ("Haus; Gebäude").
 * Fehlende Akzente oder ein Tippfehler zählen als "fast richtig".
 *
 * Editor (Web + Client-App) und Server nutzen diese Funktionen gemeinsam.
 */
import {
  createFlashcardShortId,
  type Flashcard,
  type FlashcardDirection,
  type FlashcardItem,
  flashcardItems,
  shuffleFlashcards,
} from '../flashcards/flashcards-utils';

export interface VocabEntry {
  id: string;
  /** Wort / Fachbegriff (Seite A) */
  term: string;
  /** Bedeutung / Erklärung (Seite B); mehrere erlaubte Antworten mit ";" */
  answer: string;
  /** Lektion / Kapitel (zum Filtern) */
  unit: string;
  /** Beispielsatz, wird nach der Antwort gezeigt */
  example: string;
  /** Tipp, auf Wunsch während der Abfrage */
  hint: string;
}

/** Sprachen-Vokabeln oder Fachwörter (Begriff ↔ Erklärung). */
export type VocabKind = 'language' | 'terms';
export const VOCAB_KINDS: VocabKind[] = ['language', 'terms'];

/** Abfrageart */
export type VocabMode = 'type' | 'choice' | 'cards';
export const VOCAB_MODES: VocabMode[] = ['type', 'choice', 'cards'];

/** Fehlende/falsche Akzente: als fast richtig, als richtig oder als falsch werten. */
export type VocabAccents = 'almost' | 'ignore' | 'strict';
export const VOCAB_ACCENTS: VocabAccents[] = ['almost', 'ignore', 'strict'];

/** person = Lernstand pro Person, none = nur üben, list = nur die Wortliste anzeigen (kein Lernen) */
export type VocabSaveMode = 'person' | 'none' | 'list';
export const VOCAB_SAVE_MODES: VocabSaveMode[] = ['person', 'none', 'list'];

export const VOCAB_MAX_ENTRIES = 500;
export const VOCAB_MAX_TEXT = 500;
export const VOCAB_MAX_UNIT = 80;

/** Sprachen für Beschriftung, Vorlesen (Web Speech) und Sonderzeichen. */
export const VOCAB_LANGUAGES: { code: string; label: string; labelEn: string }[] = [
  { code: 'de-DE', label: 'Deutsch', labelEn: 'German' },
  { code: 'en-GB', label: 'Englisch', labelEn: 'English' },
  { code: 'en-US', label: 'Englisch (US)', labelEn: 'English (US)' },
  { code: 'fr-FR', label: 'Französisch', labelEn: 'French' },
  { code: 'es-ES', label: 'Spanisch', labelEn: 'Spanish' },
  { code: 'it-IT', label: 'Italienisch', labelEn: 'Italian' },
  { code: 'la', label: 'Latein', labelEn: 'Latin' },
  { code: 'nl-NL', label: 'Niederländisch', labelEn: 'Dutch' },
  { code: 'pt-PT', label: 'Portugiesisch', labelEn: 'Portuguese' },
  { code: 'pl-PL', label: 'Polnisch', labelEn: 'Polish' },
  { code: 'ru-RU', label: 'Russisch', labelEn: 'Russian' },
  { code: 'tr-TR', label: 'Türkisch', labelEn: 'Turkish' },
  { code: 'sv-SE', label: 'Schwedisch', labelEn: 'Swedish' },
  { code: 'da-DK', label: 'Dänisch', labelEn: 'Danish' },
  { code: 'el-GR', label: 'Griechisch', labelEn: 'Greek' },
  { code: 'ja-JP', label: 'Japanisch', labelEn: 'Japanese' },
  { code: 'zh-CN', label: 'Chinesisch', labelEn: 'Chinese' },
  { code: 'ar', label: 'Arabisch', labelEn: 'Arabic' },
  { code: 'uk-UA', label: 'Ukrainisch', labelEn: 'Ukrainian' },
];

/** Sonderzeichen-Leiste beim Eintippen, nach Sprache der Antwort. */
const SPECIAL_CHARS: Record<string, string[]> = {
  de: ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'],
  fr: ['é', 'è', 'ê', 'ë', 'à', 'â', 'ç', 'î', 'ï', 'ô', 'û', 'ù', 'œ', 'É'],
  es: ['á', 'é', 'í', 'ó', 'ú', 'ñ', 'ü', '¿', '¡'],
  it: ['à', 'è', 'é', 'ì', 'ò', 'ù'],
  pt: ['ã', 'õ', 'á', 'â', 'à', 'ç', 'é', 'ê', 'í', 'ó', 'ô', 'ú'],
  pl: ['ą', 'ć', 'ę', 'ł', 'ń', 'ó', 'ś', 'ź', 'ż'],
  tr: ['ç', 'ğ', 'ı', 'İ', 'ö', 'ş', 'ü'],
  sv: ['å', 'ä', 'ö'],
  da: ['æ', 'ø', 'å'],
  nl: ['é', 'ë', 'ï', 'ó'],
  la: ['ā', 'ē', 'ī', 'ō', 'ū'],
};

export function vocabSpecialChars(lang: string | null | undefined): string[] {
  const base = String(lang || '').slice(0, 2).toLowerCase();
  return SPECIAL_CHARS[base] ?? [];
}

export function vocabLanguageLabel(code: string | null | undefined, english = false) {
  const l = VOCAB_LANGUAGES.find((x) => x.code === code);
  if (!l) return '';
  return english ? l.labelEn : l.label;
}

export function newVocabEntry(term = '', answer = '', unit = ''): VocabEntry {
  return { id: createFlashcardShortId(), term, answer, unit, example: '', hint: '' };
}

const cleanId = (v: unknown) =>
  typeof v === 'string' ? v.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) : '';

const text = (v: unknown, max = VOCAB_MAX_TEXT) => String(v ?? '').slice(0, max);

/** Einträge aus dem Knoten-Attribut sicher lesen (fremde/kaputte Daten abfangen). */
export function normalizeVocabEntries(value: unknown): VocabEntry[] {
  let raw: unknown = value;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      raw = [];
    }
  }
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: VocabEntry[] = [];
  for (const e of raw.slice(0, VOCAB_MAX_ENTRIES)) {
    if (!e || typeof e !== 'object') continue;
    let id = cleanId((e as any).id);
    if (!id || seen.has(id)) id = createFlashcardShortId();
    seen.add(id);
    out.push({
      id,
      term: text((e as any).term),
      answer: text((e as any).answer),
      unit: text((e as any).unit, VOCAB_MAX_UNIT).trim(),
      example: text((e as any).example),
      hint: text((e as any).hint),
    });
  }
  return out;
}

export function vocabUsableEntries(entries: VocabEntry[]) {
  return entries.filter((e) => e.term.trim() && e.answer.trim());
}

/** Als Karten für den gemeinsamen Karteikasten (Server-Auswertung, Fächer). */
export function vocabAsFlashcards(entries: VocabEntry[]): Flashcard[] {
  return vocabUsableEntries(entries).map((e) => ({ id: e.id, front: e.term, back: e.answer }));
}

/** Alle Lektionen in der Reihenfolge ihres ersten Auftretens. */
export function vocabUnits(entries: VocabEntry[]): string[] {
  const out: string[] = [];
  for (const e of vocabUsableEntries(entries)) {
    if (e.unit && !out.includes(e.unit)) out.push(e.unit);
  }
  return out;
}

/**
 * Abzufragende Seiten. direction wie bei den Lernkarten: "front" = Wort zeigen,
 * Bedeutung gesucht; "back" = umgekehrt; "both" = beides. units = nur diese
 * Lektionen (leer = alle).
 */
export function vocabItems(
  entries: VocabEntry[],
  direction: FlashcardDirection,
  units: string[] = [],
): FlashcardItem[] {
  const usable = vocabUsableEntries(entries).filter(
    (e) => !units.length || units.includes(e.unit),
  );
  const items: FlashcardItem[] = [];
  for (const e of usable) {
    const card = { id: e.id, front: e.term, back: e.answer };
    if (direction !== 'back') items.push({ key: e.id, card, reverse: false });
    if (direction !== 'front') items.push({ key: `${e.id}~r`, card, reverse: true });
  }
  return items;
}

// ---------------------------------------------------------------------------
// Wiederholungsabstände

/** Standard wie bei den Lernkarten: Fach 1–5 nach 1, 3, 7, 14, 30 Tagen, "Unsicher" morgen. */
export const VOCAB_DEFAULT_INTERVALS = [1, 3, 7, 14, 30];
export const VOCAB_DEFAULT_HARD_DAYS = 1;
export const VOCAB_MAX_INTERVAL = 365;

/** Vorlagen für die Abstände (Tage für Fach 1–5). */
export const VOCAB_INTERVAL_PRESETS: { key: string; boxes: number[]; hard: number }[] = [
  { key: 'standard', boxes: [1, 3, 7, 14, 30], hard: 1 },
  { key: 'test', boxes: [1, 1, 2, 3, 5], hard: 1 },
  { key: 'daily', boxes: [1, 1, 1, 1, 1], hard: 1 },
  { key: 'long', boxes: [2, 7, 21, 60, 180], hard: 2 },
];

const clampDays = (v: unknown, def: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(0, Math.min(VOCAB_MAX_INTERVAL, n)) : def;
};

export function normalizeVocabIntervals(value: unknown): number[] {
  let raw: unknown = value;
  if (typeof raw === 'string') raw = raw.split(',');
  if (!Array.isArray(raw) || raw.length !== 5) return [...VOCAB_DEFAULT_INTERVALS];
  return raw.map((v, i) => clampDays(v, VOCAB_DEFAULT_INTERVALS[i]));
}

export function normalizeVocabHardDays(value: unknown) {
  return value === '' || value == null ? VOCAB_DEFAULT_HARD_DAYS : clampDays(value, VOCAB_DEFAULT_HARD_DAYS);
}

// ---------------------------------------------------------------------------
// Antworten prüfen

/**
 * Erlaubte Antworten aus dem Feld: getrennt durch ";" (auch " / " oder " | ").
 * Klammerteile sind optional: "(to) go" erlaubt "to go" und "go",
 * "der Hund (die Hunde)" erlaubt mit und ohne Klammer.
 */
export function vocabAcceptedAnswers(answer: string): string[] {
  const parts = String(answer || '')
    .split(/;|\s\/\s|\s\|\s/)
    .map((p) => p.trim())
    .filter(Boolean);
  const out = new Set<string>();
  for (const part of parts) {
    for (const v of expandParens(part)) {
      const clean = v.replace(/\s+/g, ' ').trim();
      if (clean) out.add(clean);
    }
  }
  return [...out];
}

function expandParens(s: string): string[] {
  const m = s.match(/\(([^()]*)\)/);
  if (!m || m.index == null) return [s];
  const before = s.slice(0, m.index);
  const after = s.slice(m.index + m[0].length);
  // höchstens 4 Klammern auswerten (16 Varianten)
  const depth = (s.match(/\(/g) || []).length;
  if (depth > 4) return [s.replace(/[()]/g, '')];
  return [
    ...expandParens(before + m[1] + after),
    ...expandParens(before + ' ' + after),
  ];
}

/** Text für den Vergleich vereinheitlichen (Satzzeichen, Leerzeichen, Apostrophe). */
export function vocabNormalize(s: string, ignoreCase = true) {
  let v = String(s || '')
    .normalize('NFC')
    .replace(/[’‘`´]/g, "'")
    .replace(/[“”„«»"]/g, '')
    .replace(/[.!?¡¿,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (ignoreCase) v = v.toLocaleLowerCase();
  return v;
}

/** Akzente entfernen (é → e, ß → ss, ł → l ...). */
export function vocabFoldAccents(s: string) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/ẞ/g, 'SS')
    .replace(/[łŁ]/g, (c) => (c === 'ł' ? 'l' : 'L'))
    .replace(/[øØ]/g, (c) => (c === 'ø' ? 'o' : 'O'))
    .replace(/æ/g, 'ae')
    .replace(/œ/g, 'oe')
    .replace(/ı/g, 'i');
}

/** Damerau-Levenshtein (vertauschte Nachbarn zählen als ein Fehler). */
export function vocabDistance(a: string, b: string) {
  const n = a.length;
  const m = b.length;
  if (!n) return m;
  if (!m) return n;
  if (Math.abs(n - m) > 3) return Math.abs(n - m);
  const d: number[][] = [];
  for (let i = 0; i <= n; i += 1) {
    d.push(new Array(m + 1).fill(0));
    d[i][0] = i;
  }
  for (let j = 0; j <= m; j += 1) d[0][j] = j;
  for (let i = 1; i <= n; i += 1) {
    for (let j = 1; j <= m; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[n][m];
}

/** Erlaubte Tippfehler je nach Länge der Antwort. */
export function vocabTypoLimit(length: number) {
  if (length < 5) return 0;
  if (length < 9) return 1;
  return 2;
}

export type VocabResult = 'correct' | 'almost' | 'wrong';
export type VocabAlmostReason = 'case' | 'accent' | 'typo';

export interface VocabCheck {
  result: VocabResult;
  /** die erlaubte Antwort, der die Eingabe am nächsten kam */
  match: string;
  reason?: VocabAlmostReason;
}

export interface VocabCheckOptions {
  ignoreCase?: boolean;
  accents?: VocabAccents;
  typos?: boolean;
}

/** Eingetippte Antwort mit dem Antwortfeld vergleichen. */
export function checkVocabAnswer(
  input: string,
  answer: string,
  opts: VocabCheckOptions = {},
): VocabCheck {
  const ignoreCase = opts.ignoreCase ?? true;
  const accents = opts.accents ?? 'almost';
  const typos = opts.typos ?? true;
  const accepted = vocabAcceptedAnswers(answer);
  const first = accepted[0] ?? String(answer || '').trim();
  const given = vocabNormalize(input, ignoreCase);
  if (!given) return { result: 'wrong', match: first };

  let best: VocabCheck | null = null;
  const rank = (c: VocabCheck) => (c.result === 'correct' ? 0 : c.result === 'almost' ? 1 : 2);
  const consider = (c: VocabCheck) => {
    if (!best || rank(c) < rank(best)) best = c;
  };

  for (const acc of accepted) {
    const want = vocabNormalize(acc, ignoreCase);
    if (given === want) return { result: 'correct', match: acc };
    // Nur Groß-/Kleinschreibung falsch (wenn sie zählt)
    if (!ignoreCase && given.toLocaleLowerCase() === want.toLocaleLowerCase()) {
      consider({ result: 'almost', match: acc, reason: 'case' });
      continue;
    }
    const g = vocabFoldAccents(given.toLocaleLowerCase());
    const w = vocabFoldAccents(want.toLocaleLowerCase());
    // ä/ö/ü als ae/oe/ue geschrieben (Tastatur ohne Umlaute) zählt wie ein Akzentfehler
    const umlaut = (x: string) =>
      vocabFoldAccents(x.toLocaleLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue'));
    if (g === w || umlaut(given) === umlaut(want)) {
      if (accents === 'ignore') {
        if (ignoreCase || vocabFoldAccents(given) === vocabFoldAccents(want)) {
          return { result: 'correct', match: acc };
        }
        consider({ result: 'almost', match: acc, reason: 'case' });
      } else if (accents === 'almost') {
        consider({ result: 'almost', match: acc, reason: 'accent' });
      }
      continue;
    }
    if (typos && vocabDistance(g, w) <= vocabTypoLimit(w.length)) {
      consider({ result: 'almost', match: acc, reason: 'typo' });
    }
  }
  return best ?? { result: 'wrong', match: first };
}

/** Bewertung für den Karteikasten: richtig = gewusst, fast = unsicher. */
export function vocabRating(result: VocabResult): 'good' | 'hard' | 'again' {
  return result === 'correct' ? 'good' : result === 'almost' ? 'hard' : 'again';
}

/** Tipp zur gesuchten Antwort: eigener Tipp oder Anfangsbuchstabe + Länge. */
export function vocabAutoHint(answer: string) {
  const first = vocabAcceptedAnswers(answer)[0] ?? '';
  if (!first) return '';
  const words = first.split(' ');
  return words
    .map((w) => (w.length <= 1 ? w : w[0] + '·'.repeat(Math.min(w.length - 1, 20))))
    .join(' ');
}

/**
 * Antwortmöglichkeiten für "Auswählen": richtige + bis zu drei andere aus der
 * Liste (bevorzugt aus derselben Lektion), gemischt mit festem Seed.
 */
export function vocabChoices(
  item: FlashcardItem,
  pool: VocabEntry[],
  seed: string,
  count = 4,
): string[] {
  const right = (item.reverse ? item.card.front : item.card.back).trim();
  const own = pool.find((e) => e.id === item.card.id);
  const values = (e: VocabEntry) => (item.reverse ? e.term : e.answer);
  const others = vocabUsableEntries(pool).filter(
    (e) => e.id !== item.card.id && vocabNormalize(values(e)) !== vocabNormalize(right),
  );
  const sameUnit = shuffleFlashcards(
    others.filter((e) => own && e.unit === own.unit),
    seed,
  );
  const rest = shuffleFlashcards(
    others.filter((e) => !own || e.unit !== own.unit),
    seed + ':r',
  );
  const picked: string[] = [];
  for (const e of [...sameUnit, ...rest]) {
    const v = values(e).trim();
    if (!picked.some((p) => vocabNormalize(p) === vocabNormalize(v))) picked.push(v);
    if (picked.length >= count - 1) break;
  }
  return shuffleFlashcards([right, ...picked], seed + ':c');
}

// ---------------------------------------------------------------------------
// Liste einfügen

/**
 * Text aus mehreren Zeilen in Einträge umwandeln (z. B. aus Excel, Quizlet,
 * Anki, dem Schulbuch). Pro Zeile: Wort und Bedeutung getrennt durch Tab,
 * " = ", " – ", " - " oder ":". Eine dritte Spalte (Tab oder " | ") wird zum
 * Beispielsatz. Zeilen wie "# Lektion 3" setzen die Lektion für die folgenden.
 * Ohne anderen Trenner wird am ersten ";" geteilt (CSV aus Excel).
 */
export function parseVocabBulk(input: string, unit = ''): VocabEntry[] {
  const out: VocabEntry[] = [];
  let currentUnit = unit.trim().slice(0, VOCAB_MAX_UNIT);
  for (const rawLine of input.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const head = line.match(/^#+\s*(.+)$/);
    if (head) {
      currentUnit = head[1].trim().slice(0, VOCAB_MAX_UNIT);
      continue;
    }
    let cols: string[] | null = null;
    if (line.includes('\t')) {
      cols = line.split('\t');
    } else {
      const [main, example] = line.split(/\s\|\s/, 2);
      for (const sep of [' = ', '=', ' – ', ' - ', ': ', ';']) {
        const i = main.indexOf(sep);
        if (i > 0) {
          cols = [main.slice(0, i), main.slice(i + sep.length)];
          if (example) cols.push(example);
          break;
        }
      }
    }
    if (!cols) continue;
    const term = cols[0].trim();
    const answer = (cols[1] ?? '').trim();
    if (!term || !answer) continue;
    const e = newVocabEntry(term.slice(0, VOCAB_MAX_TEXT), answer.slice(0, VOCAB_MAX_TEXT), currentUnit);
    if (cols[2]) e.example = cols[2].trim().slice(0, VOCAB_MAX_TEXT);
    out.push(e);
    if (out.length >= VOCAB_MAX_ENTRIES) break;
  }
  return out;
}

/** Lesbare Fassung (Suche, Export, Druck). */
export function vocabToPlainText(title: string, instruction: string, entries: VocabEntry[]) {
  const lines: string[] = [];
  if (title) lines.push(title);
  if (instruction) lines.push(instruction);
  let unit = '';
  vocabUsableEntries(entries).forEach((e, i) => {
    if (e.unit && e.unit !== unit) {
      unit = e.unit;
      lines.push(unit);
    }
    lines.push(`${i + 1}. ${e.term} – ${e.answer}`);
  });
  return lines.join('\n');
}
