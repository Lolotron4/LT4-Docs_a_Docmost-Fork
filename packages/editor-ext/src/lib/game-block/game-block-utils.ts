// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Reine Funktionen des Spiel-Blocks, auch für Server und Export. */

export type GameBlockOptions = Record<string, string | number | boolean>;

export interface GameBlockAttributes {
  /** Kennung aus lt4/games/catalog.ts, leer = noch nichts ausgesucht */
  game: string;
  /** Symbol und Name beim Aussuchen, damit Export und Suche das Spiel nennen können */
  label: string;
  options: GameBlockOptions;
  /** Computer-Mitspieler */
  bots: number;
  /** Hinweis oder Aufgabe unter dem Namen */
  note: string;
}

export const GAME_BLOCK_NOTE_MAX = 500;
const MAX_OPTIONS = 30;

/** Nur einfache Werte; welche davon ein Spiel kennt, prüft erst der Server beim Start. */
export function normalizeGameOptions(raw: unknown): GameBlockOptions {
  let value = raw;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return {};
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([k, v]) => /^[a-zA-Z]\w{0,39}$/.test(k) && (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length <= 1000)))
      .slice(0, MAX_OPTIONS),
  ) as GameBlockOptions;
}

export const normalizeGameBlockId = (v: unknown) => (typeof v === 'string' && /^[a-z0-9]{1,40}$/.test(v) ? v : '');

export function normalizeGameBots(v: unknown): number {
  const n = Math.floor(Number(v));
  return n > 0 ? Math.min(n, 30) : 0;
}

/** Zeilen für Word, Suche und Text: "Mini-Game: ♞ Schach", darunter der Hinweis */
export function gameBlockToPlainLines(attrs: Partial<GameBlockAttributes>): string[] {
  const name = String(attrs.label || attrs.game || '').trim();
  if (!name) return [];
  return [`Mini-Game: ${name}`, String(attrs.note ?? '').trim()].filter(Boolean);
}
