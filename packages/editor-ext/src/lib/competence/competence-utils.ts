// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Kompetenzraster & Selbsteinschätzung ("competence"): Hilfsfunktionen, die
 * Editor, Web-App, Client-App und Server gemeinsam nutzen.
 *
 * Im Dokument steht nur das Raster (Stufen, Kompetenzen, Beschreibungen).
 * Einschätzungen liegen auf dem Server (Tabelle lt4_competence_ratings) bzw.
 * lokal auf dem Gerät – nie im Seiteninhalt, damit Lernende die
 * Einschätzungen anderer nicht sehen.
 */

export interface CompetenceLevel {
  id: string;
  name: string;
}

export interface CompetenceRow {
  id: string;
  /** Kompetenzbereich (Zwischenüberschrift), darf leer sein */
  area: string;
  /** Die Kompetenz, z. B. "Ich kann Brüche kürzen" */
  text: string;
  /** Beschreibung pro Stufe (Stufen-ID -> Text); leer = nur ankreuzen */
  cells: Record<string, string>;
  /** Übungsmaterial (https://… oder /s/… im eigenen Workspace) */
  link: string;
}

/** Wann Lernende die Einschätzung der Lehrkraft sehen */
export type CompetenceTeacherVisibility = 'afterSelf' | 'always' | 'never';

export interface CompetenceAttributes {
  competenceId: string | null;
  title: string;
  description: string;
  levels: CompetenceLevel[];
  rows: CompetenceRow[];
  /** Lernende dürfen pro Kompetenz eine Notiz schreiben */
  allowComment: boolean;
  teacherVisibility: CompetenceTeacherVisibility;
}

export type CompetenceRatingKind = 'self' | 'teacher';

/** Eine Einschätzung an einem Tag (levelId null = Stufe zurückgenommen). */
export interface CompetenceRating {
  userId: string;
  kind: CompetenceRatingKind;
  rowId: string;
  levelId: string | null;
  comment: string;
  /** YYYY-MM-DD */
  date: string;
}

export interface CompetenceEntry {
  rowId: string;
  levelId: string | null;
  comment: string;
}

export const COMPETENCE_MIN_LEVELS = 2;
export const COMPETENCE_MAX_LEVELS = 6;
export const COMPETENCE_MAX_ROWS = 60;
export const COMPETENCE_MAX_TEXT = 500;
export const COMPETENCE_MAX_LEVEL_NAME = 60;
export const COMPETENCE_MAX_COMMENT = 1000;

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

const parseJson = (v: unknown) => {
  if (typeof v !== 'string') return v;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
};

export const cleanCompetenceId = (v: unknown) =>
  typeof v === 'string' ? v.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) : '';

export function createCompetenceShortId() {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let id = '';
  for (let i = 0; i < 8; i += 1) id += chars[Math.floor(Math.random() * chars.length)];
  return id;
}

export function createCompetenceId() {
  const c: any = (globalThis as any).crypto;
  if (c?.randomUUID) return c.randomUUID() as string;
  return `${createCompetenceShortId()}-${createCompetenceShortId()}-${createCompetenceShortId()}`;
}

/** Nur http(s)-Adressen und Pfade auf dem eigenen Server, sonst leer. */
export function cleanCompetenceLink(v: unknown): string {
  const s = str(v, 1000).trim();
  if (!s) return '';
  if (/^https?:\/\/[^\s]+$/i.test(s)) return s;
  if (/^\/(?![/\\])[^\s\\]*$/.test(s)) return s;
  return '';
}

export type CompetencePresetId = 'grid3' | 'self4' | 'traffic' | 'smileys';

/** Fertige Stufen; "Eigene" entstehen durch Umbenennen. */
export const COMPETENCE_PRESETS: Record<CompetencePresetId, string[]> = {
  grid3: ['Grundlegend', 'Erweitert', 'Vertieft'],
  self4: ['Noch nicht', 'Mit Hilfe', 'Meistens sicher', 'Sicher'],
  traffic: ['🔴 Brauche Hilfe', '🟡 Teilweise', '🟢 Kann ich'],
  smileys: ['🙁 Noch nicht', '😐 Geht so', '🙂 Gut', '😀 Sehr gut'],
};

export const competenceLevelsFromNames = (names: string[]): CompetenceLevel[] =>
  names.map((name) => ({ id: createCompetenceShortId(), name }));

/**
 * Andere Vorlage wählen, ohne vorhandene Einschätzungen und Texte zu
 * verlieren: gleiche Position behält ihre ID.
 */
export function applyCompetencePreset(
  levels: CompetenceLevel[],
  preset: CompetencePresetId,
): CompetenceLevel[] {
  return COMPETENCE_PRESETS[preset].map((name, i) => ({
    id: levels[i]?.id ?? createCompetenceShortId(),
    name,
  }));
}

export function normalizeCompetenceLevels(value: unknown): CompetenceLevel[] {
  const arr = parseJson(value);
  const out: CompetenceLevel[] = [];
  const seen = new Set<string>();
  if (Array.isArray(arr)) {
    for (const raw of arr) {
      const id = cleanCompetenceId((raw as any)?.id);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push({
        id,
        name: str((raw as any).name, COMPETENCE_MAX_LEVEL_NAME).trim() || `${out.length + 1}`,
      });
      if (out.length >= COMPETENCE_MAX_LEVELS) break;
    }
  }
  // Feste IDs, damit ein kaputter Block bei allen gleich aussieht
  for (let i = 1; out.length < COMPETENCE_MIN_LEVELS; i += 1) {
    const id = `level${i}`;
    if (!seen.has(id)) out.push({ id, name: `${out.length + 1}` });
  }
  return out;
}

export function normalizeCompetenceRows(value: unknown): CompetenceRow[] {
  const arr = parseJson(value);
  if (!Array.isArray(arr)) return [];
  const seen = new Set<string>();
  const out: CompetenceRow[] = [];
  for (const raw of arr) {
    if (!raw || typeof raw !== 'object') continue;
    const id = cleanCompetenceId((raw as any).id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const cells: Record<string, string> = {};
    const rawCells = (raw as any).cells;
    if (rawCells && typeof rawCells === 'object') {
      for (const [k, v] of Object.entries(rawCells).slice(0, 20)) {
        const key = cleanCompetenceId(k);
        const text = str(v, COMPETENCE_MAX_TEXT);
        if (key && text.trim()) cells[key] = text;
      }
    }
    out.push({
      id,
      area: str((raw as any).area, 120).trim(),
      text: str((raw as any).text, COMPETENCE_MAX_TEXT),
      cells,
      link: cleanCompetenceLink((raw as any).link),
    });
    if (out.length >= COMPETENCE_MAX_ROWS) break;
  }
  return out;
}

export function normalizeCompetenceAttrs(attrs: any): CompetenceAttributes {
  const a = attrs || {};
  const vis = a.teacherVisibility;
  return {
    competenceId: cleanCompetenceId(a.competenceId) || null,
    title: str(a.title, 200),
    description: str(a.description, 2000),
    levels: normalizeCompetenceLevels(a.levels),
    rows: normalizeCompetenceRows(a.rows),
    allowComment: a.allowComment === undefined || a.allowComment === null
      ? true
      : a.allowComment === true || a.allowComment === 'true',
    teacherVisibility: vis === 'always' || vis === 'never' ? vis : 'afterSelf',
  };
}

/** Hat das Raster Beschreibungen in den Stufen? Sonst ist es eine Ankreuzliste. */
export const competenceHasCells = (a: Pick<CompetenceAttributes, 'levels' | 'rows'>) =>
  a.rows.some((r) => a.levels.some((l) => !!r.cells[l.id]?.trim()));

/** Aufeinanderfolgende Zeilen mit gleichem Bereich zusammenfassen. */
export function competenceAreas(rows: CompetenceRow[]): { area: string; rows: CompetenceRow[] }[] {
  const out: { area: string; rows: CompetenceRow[] }[] = [];
  for (const r of rows) {
    const last = out[out.length - 1];
    if (last && last.area === r.area) last.rows.push(r);
    else out.push({ area: r.area, rows: [r] });
  }
  return out;
}

/** Tabellentext (aus Excel, Word …) mit Anführungszeichen in Zeilen und Zellen zerlegen. */
function parseTsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/\r\n?/g, '\n');
  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '' && hasClosingQuote(src, i)) {
      quoted = true;
    } else if (c === '\t') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  row.push(cell);
  rows.push(row);
  return rows;
}

/** Nur als Zellen-Anführungszeichen werten, wenn direkt danach die Zelle endet. */
function hasClosingQuote(src: string, start: number): boolean {
  for (let i = start + 1; i < src.length; i += 1) {
    if (src[i] !== '"') continue;
    if (src[i + 1] === '"') {
      i += 1;
      continue;
    }
    return i + 1 === src.length || src[i + 1] === '\t' || src[i + 1] === '\n';
  }
  return false;
}

/**
 * Kompetenzen aus Text: eine pro Zeile, Beschreibungen der Stufen per
 * Tabulator getrennt (so kommt eine Tabelle aus Excel oder Word an).
 * "# Name" beginnt einen neuen Kompetenzbereich.
 */
export function competenceRowsFromText(text: string, levels: CompetenceLevel[]): CompetenceRow[] {
  const out: CompetenceRow[] = [];
  let area = '';
  for (const cols of parseTsv(String(text || ''))) {
    const first = (cols[0] ?? '').trim();
    if (/^#+\s*\S/.test(first)) {
      area = first.replace(/^#+\s*/, '').slice(0, 120);
      continue;
    }
    if (!first) continue;
    const cells: Record<string, string> = {};
    levels.forEach((l, i) => {
      const v = (cols[i + 1] ?? '').trim().slice(0, COMPETENCE_MAX_TEXT);
      if (v) cells[l.id] = v;
    });
    out.push({
      id: createCompetenceShortId(),
      area,
      text: first.slice(0, COMPETENCE_MAX_TEXT),
      cells,
      link: '',
    });
    if (out.length >= COMPETENCE_MAX_ROWS) break;
  }
  return out;
}

const ratingKey = (userId: string, kind: string, rowId: string) => `${userId}|${kind}|${rowId}`;

/** Neueste Einschätzung pro Person, Art und Kompetenz. */
export function latestCompetenceRatings(
  ratings: CompetenceRating[],
): Map<string, CompetenceRating> {
  const out = new Map<string, CompetenceRating>();
  for (const r of ratings) {
    const k = ratingKey(r.userId, r.kind, r.rowId);
    const prev = out.get(k);
    if (!prev || r.date >= prev.date) out.set(k, r);
  }
  return out;
}

export const getCompetenceRating = (
  latest: Map<string, CompetenceRating>,
  userId: string,
  kind: CompetenceRatingKind,
  rowId: string,
) => latest.get(ratingKey(userId, kind, rowId)) ?? null;

/** Verlauf einer Kompetenz, älteste zuerst; nur Stufen, die es noch gibt. */
export function competenceHistory(
  ratings: CompetenceRating[],
  userId: string,
  kind: CompetenceRatingKind,
  rowId: string,
  levels: CompetenceLevel[],
): { date: string; level: number }[] {
  return ratings
    .filter((r) => r.userId === userId && r.kind === kind && r.rowId === rowId)
    .map((r) => ({ date: r.date, level: levels.findIndex((l) => l.id === r.levelId) }))
    .filter((r) => r.level >= 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export interface CompetenceRowStats {
  rowId: string;
  /** Anzahl pro Stufe (Reihenfolge wie levels) */
  counts: number[];
  rated: number;
  /** Mittelwert als Stufe 1..n oder null */
  average: number | null;
}

/** Verteilung pro Kompetenz über alle Personen. */
export function competenceStats(
  attrs: Pick<CompetenceAttributes, 'levels' | 'rows'>,
  latest: Map<string, CompetenceRating>,
  userIds: string[],
  kind: CompetenceRatingKind,
): CompetenceRowStats[] {
  return attrs.rows.map((row) => {
    const counts = attrs.levels.map(() => 0);
    let rated = 0;
    let sum = 0;
    for (const u of userIds) {
      const r = getCompetenceRating(latest, u, kind, row.id);
      const i = r ? attrs.levels.findIndex((l) => l.id === r.levelId) : -1;
      if (i < 0) continue;
      counts[i] += 1;
      rated += 1;
      sum += i + 1;
    }
    return { rowId: row.id, counts, rated, average: rated ? sum / rated : null };
  });
}

/** Wie viele Kompetenzen hat die Person eingeschätzt? */
export function competenceRatedCount(
  attrs: Pick<CompetenceAttributes, 'levels' | 'rows'>,
  latest: Map<string, CompetenceRating>,
  userId: string,
  kind: CompetenceRatingKind,
) {
  const ids = new Set(attrs.levels.map((l) => l.id));
  return attrs.rows.filter((row) => {
    const r = getCompetenceRating(latest, userId, kind, row.id);
    return !!r?.levelId && ids.has(r.levelId);
  }).length;
}

/**
 * Farbe einer Stufe: von Rot (unten) nach Grün (oben), unabhängig von der
 * Anzahl der Stufen. Die Ansicht zeigt dazu immer auch die Nummer.
 */
export function competenceLevelColor(index: number, count: number): string {
  const palette = ['red', 'orange', 'yellow', 'lime', 'green'];
  if (count <= 1) return 'green';
  const i = Math.round((Math.max(0, Math.min(count - 1, index)) / (count - 1)) * (palette.length - 1));
  // Bei 6 Stufen fallen zwei zusammen: die oberste wird dann blaugrün
  if (count > palette.length) return index === count - 1 ? 'teal' : palette[Math.min(index, 4)];
  return palette[i];
}

/** Inhalte, die Excel/LibreOffice als Formel ausführen würde, entschärfen. */
const csvCell = (v: string) => {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[;"\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** CSV (Semikolon) mit einer Zeile pro Person und Kompetenz. */
export function competenceCsv(
  attrs: CompetenceAttributes,
  ratings: CompetenceRating[],
  people: { id: string; name: string }[],
  head: string[] = [
    'Name',
    'Bereich',
    'Kompetenz',
    'Selbsteinschätzung',
    'Datum',
    'Notiz',
    'Lehrkraft',
    'Datum',
    'Rückmeldung',
  ],
): string {
  const latest = latestCompetenceRatings(ratings);
  const levelName = (id: string | null | undefined) => attrs.levels.find((l) => l.id === id)?.name ?? '';
  const lines = [head.map(csvCell).join(';')];
  for (const p of people) {
    for (const row of attrs.rows) {
      const self = getCompetenceRating(latest, p.id, 'self', row.id);
      const teacher = getCompetenceRating(latest, p.id, 'teacher', row.id);
      const part = (r: CompetenceRating | null) => [
        levelName(r?.levelId),
        levelName(r?.levelId) ? r!.date : '',
        r?.comment ?? '',
      ];
      lines.push([p.name, row.area, row.text, ...part(self), ...part(teacher)].map(csvCell).join(';'));
    }
  }
  return lines.join('\n');
}

/** Lesbarer Text (Suche, Word-Export) – ohne Einschätzungen. */
export function competenceToPlainText(a: CompetenceAttributes): string {
  const lines = [a.title || 'Kompetenzraster'];
  if (a.description.trim()) lines.push(a.description.trim());
  const hasCells = competenceHasCells(a);
  if (!hasCells) lines.push(`Stufen: ${a.levels.map((l) => l.name).join(' | ')}`);
  for (const g of competenceAreas(a.rows)) {
    if (g.area) lines.push(g.area);
    for (const r of g.rows) {
      lines.push(`☐ ${r.text}`);
      for (const l of a.levels) if (r.cells[l.id]) lines.push(`   ${l.name}: ${r.cells[l.id]}`);
    }
  }
  return lines.join('\n');
}
