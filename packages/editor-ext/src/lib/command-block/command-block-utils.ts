// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Datenmodell des Befehlsblock-Editors ("commandBlock"): eine Kette von
 * Minecraft-Befehlsblöcken (Impuls, Kette, Wiederholen). Befehle dürfen zur
 * besseren Lesbarkeit umgebrochen sein; mcFlatten() macht daraus wieder die
 * eine Zeile, die Minecraft erwartet.
 */

/** Unterstützte Java-Versionen, neueste zuerst (Daten: apps/client/scripts/lt4-minecraft-data.mjs) */
export const MC_COMMAND_VERSIONS = [
  '26.4',
  '26.3',
  '26.2',
  '26.1',
  '1.21.11',
  '1.21.8',
  '1.21.4',
  '1.21.1',
  '1.20.6',
  '1.20.4',
  '1.20.1',
] as const;
export type McCommandVersion = (typeof MC_COMMAND_VERSIONS)[number];

export type McBlockKind = 'impulse' | 'chain' | 'repeat';

export interface McCommandEntry {
  id: string;
  kind: McBlockKind;
  /** Bedingt: läuft nur, wenn der Block davor erfolgreich war */
  conditional: boolean;
  /** true = immer aktiv, false = braucht Redstone */
  auto: boolean;
  command: string;
  note: string;
}

export const MC_MAX_ENTRIES = 100;
/** So viele Zeichen passen in einen Befehlsblock */
export const MC_COMMAND_MAX = 32500;

export function createMcEntryId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function createMcEntry(init: Partial<McCommandEntry> = {}): McCommandEntry {
  const kind = init.kind ?? 'impulse';
  return {
    id: createMcEntryId(),
    kind,
    conditional: false,
    // Wie im Spiel: Kettenblöcke sind üblicherweise "Immer aktiv"
    auto: kind === 'chain',
    command: '',
    note: '',
    ...init,
  };
}

export function normalizeMcVersion(v: unknown): McCommandVersion {
  return (MC_COMMAND_VERSIONS as readonly string[]).includes(String(v))
    ? (v as McCommandVersion)
    : MC_COMMAND_VERSIONS[0];
}

export function normalizeMcEntries(raw: unknown): McCommandEntry[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw
    .filter((e) => e && typeof e === 'object')
    .slice(0, MC_MAX_ENTRIES)
    .map((e: any, i) => {
      let id = String(e.id || `c${i}`);
      while (seen.has(id)) id += '_';
      seen.add(id);
      const kind: McBlockKind = e.kind === 'chain' || e.kind === 'repeat' ? e.kind : 'impulse';
      return {
        id,
        kind,
        conditional: e.conditional === true,
        auto: typeof e.auto === 'boolean' ? e.auto : kind === 'chain',
        command: String(e.command ?? ''),
        note: String(e.note ?? ''),
      };
    });
}

/**
 * Umbrüche (samt Einrückung) entfernen. map[i] = Stelle des i-ten Zeichens im
 * ursprünglichen Text, map[length] = Ende. In Klammern verschwindet der
 * Umbruch neben Klammern, Komma, ":" und "=", sonst wird er ein Leerzeichen.
 */
export function mcFlattenMap(raw: string, trimEnd = true): { text: string; map: number[] } {
  let text = '';
  const map: number[] = [];
  let quote = '';
  let depth = 0;
  let i = /^\s*/.exec(raw)![0].length;
  const end = trimEnd ? raw.trimEnd().length : raw.length;
  while (i < end) {
    const ch = raw[i];
    if (/\s/.test(ch)) {
      const ws = /^\s+/.exec(raw.slice(i, end))![0];
      if (/[\r\n]/.test(ws)) {
        const prev = text[text.length - 1] ?? '';
        const next = raw[i + ws.length] ?? '';
        const glue = !quote && depth > 0 && (/[{[(,:=;|]/.test(prev) || /[}\]),]/.test(next));
        if (!glue) {
          text += ' ';
          map.push(i);
        }
        i += ws.length;
        continue;
      }
    }
    if (quote) {
      if (ch === '\\' && i + 1 < end && !/\s/.test(raw[i + 1])) {
        text += ch;
        map.push(i);
        i++;
      } else if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if ('{[('.includes(ch)) depth++;
    else if ('}])'.includes(ch)) depth = Math.max(0, depth - 1);
    text += raw[i];
    map.push(i);
    i++;
  }
  map.push(end);
  return { text, map };
}

/** Befehl als eine Zeile, so wie er in den Befehlsblock gehört */
export function mcFlatten(raw: string): string {
  return mcFlattenMap(raw).text;
}

const KIND_LABEL: Record<McBlockKind, string> = { impulse: 'Impuls', chain: 'Kette', repeat: 'Wiederholen' };

/** Für Suche, Word- und Text-Export: ein Eintrag pro Befehlsblock */
export function mcCommandLines(entries: McCommandEntry[]): { label: string; command: string }[] {
  return entries.map((e, i) => ({
    label: `${i + 1}. ${KIND_LABEL[e.kind]}${e.conditional ? ', bedingt' : ''}${e.auto ? ', immer aktiv' : ', braucht Redstone'}${
      e.note.trim() ? ` – ${e.note.trim()}` : ''
    }`,
    command: mcFlatten(e.command),
  }));
}

export function mcCommandsToPlainText(title: string, entries: McCommandEntry[]): string {
  return [title.trim(), ...mcCommandLines(entries).flatMap((l) => [l.label, l.command])].filter(Boolean).join('\n');
}
