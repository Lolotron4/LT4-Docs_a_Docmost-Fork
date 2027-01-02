// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Reine Funktionen des Spiel-Blocks, auch für Server und Export. */

export type GameBlockOptions = Record<string, string | number | boolean>;

/** local = jede Person spielt für sich, together = alle auf der Seite spielen dieselbe Partie */
export type GameBlockMode = 'local' | 'together';

export interface GameBlockAttributes {
  /** Kennung des Blocks: Daran hängt die gemeinsame Partie. Leer bei Blöcken von früher, sie bekommen beim Bearbeiten eine. */
  blockId: string;
  mode: GameBlockMode;
  /** Lesende und Gäste suchen das Spiel selbst aus; das Spiel des Blocks ist dann nur der Vorschlag */
  choose: boolean;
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

export const createGameBlockId = () => `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

export function normalizeGameBlockAttrs(raw: Record<string, any> | null | undefined): GameBlockAttributes {
  return {
    blockId: typeof raw?.blockId === 'string' ? raw.blockId : '',
    mode: raw?.mode === 'together' ? 'together' : 'local',
    choose: raw?.choose === true,
    game: normalizeGameBlockId(raw?.game),
    label: String(raw?.label ?? ''),
    options: normalizeGameOptions(raw?.options),
    bots: normalizeGameBots(raw?.bots),
    note: String(raw?.note ?? ''),
  };
}

/** Zeilen für Word, Suche und Text: "Mini-Game: ♞ Schach", darunter der Hinweis */
export function gameBlockToPlainLines(attrs: Partial<GameBlockAttributes>): string[] {
  const name = String(attrs.label || attrs.game || '').trim();
  if (!name && !attrs.choose) return [];
  return [name ? `Mini-Game: ${name}` : 'Mini-Game', String(attrs.note ?? '').trim()].filter(Boolean);
}
