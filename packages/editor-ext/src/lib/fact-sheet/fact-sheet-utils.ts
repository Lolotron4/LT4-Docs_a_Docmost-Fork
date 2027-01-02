// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Datenmodell des Steckbrief-Blocks ("factSheet"): Karten mit Zeilen aus
 * Bezeichnung und Wert, dazu Zwischenüberschriften. Für den Vergleich alt/neu
 * merkt sich der Block einen früheren Stand (baseline); Zeilen gehören über
 * ihre id zusammen, darum zählt Verschieben nicht als Änderung.
 * Karten stehen in Abschnitten mit eigener Haupt-Überschrift und eigenem Stand,
 * bis zu drei Abschnitte nebeneinander.
 */

export type FactRowKind = 'row' | 'heading';

export interface FactRow {
  id: string;
  kind: FactRowKind;
  label: string;
  value: string;
  /** Schlüssel aus apps/client/src/lt4/fact-sheet/fact-icons.ts, leer = keins */
  icon: string;
  link: string;
}

export interface FactCard {
  id: string;
  title: string;
  icon: string;
  /** id des Abschnitts, leer = erster Abschnitt */
  section: string;
  rows: FactRow[];
}

/** Abschnitt mit Haupt-Überschrift */
export interface FactSection {
  id: string;
  title: string;
  /** "Stand", freier Text wie 07/2026 */
  asOf: string;
  /** Karten pro Reihe, 0 = automatisch */
  columns: number;
  /** Steht rechts neben dem Abschnitt davor statt darunter */
  beside: boolean;
}

/** Gemerkter früherer Stand für den Vergleich */
export interface FactBaseline {
  asOf: string;
  cards: FactCard[];
}

export const FACT_MAX_CARDS = 60;
export const FACT_MAX_SECTIONS = 20;
/** So viele Abschnitte passen nebeneinander */
export const FACT_MAX_BESIDE = 3;
export const FACT_MAX_ROWS = 100;
export const FACT_MAX_COLUMNS = 6;
export const FACT_LABEL_MAX = 200;
export const FACT_VALUE_MAX = 2000;

export function createFactId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function createFactRow(init: Partial<FactRow> = {}): FactRow {
  return { id: createFactId(), kind: 'row', label: '', value: '', icon: '', link: '', ...init };
}

export function createFactCard(init: Partial<FactCard> = {}): FactCard {
  return { id: createFactId(), title: '', icon: '', section: '', rows: [createFactRow()], ...init };
}

/** Kopie mit neuen ids, für "Duplizieren" */
export function cloneFactCard(card: FactCard): FactCard {
  return { ...card, id: createFactId(), rows: card.rows.map((r) => ({ ...r, id: createFactId() })) };
}

const text = (v: unknown, max: number) => (v === null || v === undefined ? '' : String(v)).slice(0, max);
const iconKey = (v: unknown) => (/^[a-z0-9-]{1,40}$/.test(String(v ?? '')) ? String(v) : '');

/** Liest Karten aus beliebigen Daten; ids sind danach im ganzen Block eindeutig. */
export function normalizeFactCards(raw: unknown): FactCard[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const unique = (id: unknown, fallback: string) => {
    let out = text(id || fallback, 40);
    while (seen.has(out)) out += '_';
    seen.add(out);
    return out;
  };
  return raw
    .filter((c) => c && typeof c === 'object')
    .slice(0, FACT_MAX_CARDS)
    .map((c: any, ci) => ({
      id: unique(c.id, `c${ci}`),
      title: text(c.title, FACT_LABEL_MAX),
      icon: iconKey(c.icon),
      section: text(c.section, 40),
      rows: (Array.isArray(c.rows) ? c.rows : [])
        .filter((r: any) => r && typeof r === 'object')
        .slice(0, FACT_MAX_ROWS)
        .map((r: any, ri: number): FactRow => ({
          id: unique(r.id, `r${ci}-${ri}`),
          kind: r.kind === 'heading' ? 'heading' : 'row',
          label: text(r.label, FACT_LABEL_MAX),
          value: text(r.value, FACT_VALUE_MAX),
          icon: iconKey(r.icon),
          link: text(r.link, FACT_VALUE_MAX),
        })),
    }));
}

export function normalizeFactBaseline(raw: unknown): FactBaseline | null {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as any).cards)) return null;
  return { asOf: text((raw as any).asOf, 60), cards: normalizeFactCards((raw as any).cards) };
}

/** 0 = automatisch nach Platz */
export function normalizeFactColumns(v: unknown): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(n, FACT_MAX_COLUMNS) : 0;
}

/** Der Abschnitt, der auch ohne gespeicherte Abschnitte da ist */
export const FACT_MAIN_SECTION = 'main';

export function createFactSection(init: Partial<FactSection> = {}): FactSection {
  return { id: createFactId(), title: '', asOf: '', columns: 0, beside: false, ...init };
}

export function normalizeFactSections(raw: unknown): FactSection[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  let inRow = 0;
  return raw
    .filter((s) => s && typeof s === 'object')
    .slice(0, FACT_MAX_SECTIONS)
    .map((s: any, i) => {
      let id = text(s.id || `s${i}`, 40);
      while (seen.has(id)) id += '_';
      seen.add(id);
      const beside = i > 0 && s.beside === true && inRow < FACT_MAX_BESIDE;
      inRow = beside ? inRow + 1 : 1;
      return {
        id,
        title: text(s.title, FACT_LABEL_MAX),
        asOf: text(s.asOf, 60),
        columns: normalizeFactColumns(s.columns),
        beside,
      };
    });
}

/** Inhalt des Blocks: mindestens ein Abschnitt, jede Karte gehört zu einem davon */
export interface FactContent {
  sections: FactSection[];
  cards: FactCard[];
  baseline: FactBaseline | null;
}

/**
 * Attribute -> Inhalt. Blöcke mit nur einem Abschnitt speichern ihn in title,
 * asOf und columns (so wie Blöcke aus der Zeit vor den Abschnitten).
 */
export function readFactContent(attrs: Record<string, any>): FactContent {
  const stored = normalizeFactSections(attrs.sections);
  const sections = stored.length
    ? stored
    : normalizeFactSections([
        { id: FACT_MAIN_SECTION, title: attrs.title, asOf: attrs.asOf, columns: attrs.columns },
      ]);
  const ids = new Set(sections.map((s) => s.id));
  const first = ids.has(FACT_MAIN_SECTION) ? FACT_MAIN_SECTION : sections[0].id;
  const settle = (cards: FactCard[]) => cards.map((c) => (ids.has(c.section) ? c : { ...c, section: first }));
  const baseline = normalizeFactBaseline(attrs.baseline);
  return {
    sections,
    cards: settle(normalizeFactCards(attrs.cards)),
    baseline: baseline && { ...baseline, cards: settle(baseline.cards) },
  };
}

/** Geänderter Inhalt -> Attribute */
export function writeFactContent({ sections, ...rest }: Partial<FactContent>): Record<string, any> {
  if (!sections?.length) return rest;
  const list = normalizeFactSections(sections);
  const { id, title, asOf, columns } = list[0];
  const plain = list.length === 1 && id === FACT_MAIN_SECTION;
  return { ...rest, title, asOf, columns, sections: plain ? [] : list };
}

/** Abschnitte nach Reihen, je Reihe höchstens FACT_MAX_BESIDE */
export function factSectionRows<T extends { beside: boolean }>(sections: T[]): T[][] {
  const rows: T[][] = [];
  for (const s of sections) {
    const row = rows[rows.length - 1];
    if (s.beside && row && row.length < FACT_MAX_BESIDE) row.push(s);
    else rows.push([s]);
  }
  return rows;
}

/** Neuen Abschnitt neben oder unter (nach der ganzen Reihe) einem anderen einfügen */
export function insertFactSection(
  sections: FactSection[],
  nextTo: string,
  fresh: FactSection,
  beside: boolean,
): FactSection[] {
  if (sections.length >= FACT_MAX_SECTIONS) return sections;
  const row = factSectionRows(sections).find((r) => r.some((s) => s.id === nextTo));
  if (!row || (beside && row.length >= FACT_MAX_BESIDE)) return sections;
  const after = beside ? nextTo : row[row.length - 1].id;
  return sections.flatMap((s) => (s.id === after ? [s, { ...fresh, beside }] : [s]));
}

/** Abschnitt mit dem davor oder danach tauschen; die Aufteilung in Reihen bleibt */
export function moveFactSection(sections: FactSection[], id: string, by: number): FactSection[] {
  const from = sections.findIndex((s) => s.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= sections.length) return sections;
  const out = [...sections];
  out.splice(to, 0, ...out.splice(from, 1));
  return out.map((s, i) => ({ ...s, beside: sections[i].beside }));
}

export function removeFactSection(sections: FactSection[], id: string): FactSection[] {
  const at = sections.findIndex((s) => s.id === id);
  if (at < 0 || sections.length < 2) return sections;
  return sections
    // Steht rechts davon noch einer, beginnt jetzt der die Reihe
    .map((s, i) => (i === at + 1 && !sections[at].beside ? { ...s, beside: false } : s))
    .filter((s) => s.id !== id);
}

/**
 * Ziel eines Links oder null. Erlaubt sind nur Web-, Mail- und Telefonlinks
 * sowie Pfade auf dem eigenen Server; "example.org" wird zu https ergänzt.
 */
export function factHref(link: unknown): string | null {
  const raw = String(link ?? '').trim();
  if (!raw || /\s/.test(raw)) return null;
  if (/^\/(?![/\\])/.test(raw)) return raw;
  if (/^(mailto|tel):[^\s]+$/i.test(raw)) return raw;
  const url = /^https?:\/\//i.test(raw)
    ? raw
    : /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?([/?#].*)?$/i.test(raw)
      ? `https://${raw}`
      : '';
  if (!url) return null;
  try {
    return new URL(url).href;
  } catch {
    return null;
  }
}

/** Link einer Zeile: der eingetragene oder der Wert selbst, wenn er eine http-Adresse ist */
export function factRowHref(row: FactRow): string | null {
  if (row.link.trim()) return factHref(row.link);
  return /^https?:\/\//i.test(row.value.trim()) ? factHref(row.value) : null;
}

/** Zeilen ohne Wert sehen nur Schreibende */
export function isFactRowFilled(row: FactRow): boolean {
  return row.kind === 'heading' ? !!row.label.trim() : !!row.value.trim();
}

/** Ausgefüllte Zeilen; eine Zwischenüberschrift bleibt nur mit Zeilen darunter */
function dropEmpty<T extends { row: FactRow; shown: boolean }>(rows: T[]): T[] {
  return rows.filter((r, i) => {
    if (!r.shown || r.row.kind !== 'heading') return r.shown;
    for (const next of rows.slice(i + 1)) {
      if (next.row.kind === 'heading') return false;
      if (next.shown) return true;
    }
    return false;
  });
}

export type FactChange = 'same' | 'new' | 'changed' | 'removed';

export interface FactRowView {
  row: FactRow;
  change: FactChange;
  /** Nur bei "changed" */
  oldLabel: string;
  oldValue: string;
}

export interface FactCardView {
  card: FactCard;
  change: FactChange;
  oldTitle: string;
  rows: FactRowView[];
}

/** Karten zum Anzeigen, auf Wunsch mit markierten Änderungen gegenüber baseline. */
export function viewFactCards(cards: FactCard[], baseline: FactBaseline | null = null): FactCardView[] {
  const oldRows = new Map<string, FactRow>();
  const oldCards = new Map<string, FactCard>();
  for (const c of baseline?.cards ?? []) {
    oldCards.set(c.id, c);
    for (const r of c.rows) oldRows.set(r.id, r);
  }
  const present = new Set(cards.flatMap((c) => c.rows.map((r) => r.id)));
  const removedRow = (row: FactRow): FactRowView => ({ row, change: 'removed', oldLabel: '', oldValue: '' });

  const viewRow = (row: FactRow): FactRowView => {
    const old = oldRows.get(row.id);
    const view: FactRowView = { row, change: 'same', oldLabel: '', oldValue: '' };
    if (!baseline) return view;
    const was = !!old && isFactRowFilled(old);
    const is = isFactRowFilled(row);
    if (!was) return { ...view, change: is ? 'new' : 'same' };
    if (!is) return removedRow(old!);
    const label = old!.label.trim() !== row.label.trim();
    const value = old!.value.trim() !== row.value.trim();
    if (!label && !value) return view;
    return { row, change: 'changed', oldLabel: label ? old!.label : '', oldValue: value ? old!.value : '' };
  };

  const out: FactCardView[] = cards.map((card) => {
    const rows = card.rows.map(viewRow);
    const old = oldCards.get(card.id);
    // Gelöschte Zeilen wieder dort zeigen, wo sie standen
    old?.rows.forEach((r, i) => {
      if (present.has(r.id)) return;
      const before = old.rows
        .slice(0, i)
        .reverse()
        .map((p) => rows.findIndex((v) => v.row.id === p.id))
        .find((at) => at >= 0);
      rows.splice((before ?? -1) + 1, 0, removedRow(r));
    });
    const renamed = !!old && old.title.trim() !== card.title.trim();
    return {
      card,
      change: !baseline ? 'same' : !old ? 'new' : renamed ? 'changed' : 'same',
      oldTitle: renamed ? old!.title : '',
      rows,
    };
  });
  const cardIds = new Set(cards.map((c) => c.id));
  for (const c of baseline?.cards ?? []) {
    if (cardIds.has(c.id)) continue;
    const rows = c.rows.filter((r) => !present.has(r.id)).map(removedRow);
    out.push({ card: c, change: 'removed', oldTitle: '', rows });
  }
  return out
    .map((c) => ({
      ...c,
      rows: dropEmpty(c.rows.map((v) => ({ ...v, shown: isFactRowFilled(v.row) }))).map(
        ({ shown: _shown, ...v }): FactRowView => v,
      ),
    }))
    .filter((c) => c.rows.length > 0);
}

export interface FactSectionView {
  section: FactSection;
  beside: boolean;
  cards: FactCardView[];
}

/** Abschnitte mit sichtbaren Karten, nach Reihen */
export function viewFactSections(content: FactContent, compare = true): FactSectionView[][] {
  const cards = viewFactCards(content.cards, compare ? content.baseline : null);
  return factSectionRows(content.sections)
    .map((row) =>
      row
        .map((section) => ({
          section,
          beside: section.beside,
          cards: cards.filter((c) => c.card.section === section.id),
        }))
        .filter((s) => s.cards.length > 0),
    )
    .filter((row) => row.length > 0);
}

/** Alten Wert einer Zeile setzen; leer = Zeile gab es früher nicht */
export function setFactBaselineValue(
  baseline: FactBaseline,
  cards: FactCard[],
  rowId: string,
  value: string,
): FactBaseline {
  const card = cards.find((c) => c.rows.some((r) => r.id === rowId));
  const row = card?.rows.find((r) => r.id === rowId);
  if (!card || !row) return baseline;
  const known = baseline.cards.some((c) => c.rows.some((r) => r.id === rowId));
  if (known) {
    return {
      ...baseline,
      cards: baseline.cards.map((c) => ({
        ...c,
        rows: c.rows.map((r) => (r.id === rowId ? { ...r, value } : r)),
      })),
    };
  }
  if (!value.trim()) return baseline;
  const fresh = { ...row, value };
  const has = baseline.cards.some((c) => c.id === card.id);
  return {
    ...baseline,
    cards: has
      ? baseline.cards.map((c) => (c.id === card.id ? { ...c, rows: [...c.rows, fresh] } : c))
      : [...baseline.cards, { ...card, rows: [fresh] }],
  };
}

/** Karte im Abschnitt section (sonst: im eigenen) an die Stelle index, gezählt ohne die Karte selbst */
export function moveFactCard(cards: FactCard[], id: string, index: number, section?: string): FactCard[] {
  const card = cards.find((c) => c.id === id);
  if (!card) return cards;
  const target = section ?? card.section;
  const rest = cards.filter((c) => c.id !== id);
  const before = rest.filter((c) => c.section === target)[Math.max(0, index)];
  rest.splice(before ? rest.indexOf(before) : rest.length, 0, { ...card, section: target });
  return rest;
}

/** Zeile in die Karte cardId an die Stelle index (gezählt ohne die Zeile selbst) */
export function moveFactRow(cards: FactCard[], rowId: string, cardId: string, index: number): FactCard[] {
  const from = cards.find((c) => c.rows.some((r) => r.id === rowId));
  const row = from?.rows.find((r) => r.id === rowId);
  const target = cards.find((c) => c.id === cardId);
  if (!from || !row || !target) return cards;
  if (from !== target && target.rows.length >= FACT_MAX_ROWS) return cards;
  return cards.map((c) => {
    if (c !== from && c !== target) return c;
    const rows = c.rows.filter((r) => r.id !== rowId);
    if (c === target) rows.splice(Math.max(0, Math.min(index, rows.length)), 0, row);
    return { ...c, rows };
  });
}

export function factCardToPlainText(card: FactCard): string {
  const view = viewFactCards([card])[0];
  const rows = (view?.rows ?? []).map(({ row }) =>
    row.kind === 'heading'
      ? `\n${row.label}`
      : `${row.label ? `${row.label}: ` : ''}${row.value}${row.link.trim() ? ` (${row.link.trim()})` : ''}`,
  );
  return [card.title, ...rows].filter((l, i) => i > 0 || l).join('\n');
}

export function factSectionHead({ title, asOf }: Pick<FactSection, 'title' | 'asOf'>): string {
  return [title, asOf ? `Stand ${asOf}` : ''].filter(Boolean).join(' – ');
}

export function factSheetToPlainText(content: FactContent, onlySection?: string): string {
  const shown = viewFactSections(content, false).flat();
  const list = onlySection ? shown.filter((s) => s.section.id === onlySection) : shown;
  return list
    .flatMap(({ section, cards }) => [factSectionHead(section), ...cards.map((c) => factCardToPlainText(c.card))])
    .filter(Boolean)
    .join('\n\n');
}
