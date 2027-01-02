// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { GAME_ICON_ROWS } from "./game-icon-list";

/**
 * Game-Icons sind einzelne Schriftzeichen aus dem privaten Unicode-Bereich und
 * werden überall wie ein Emoji als Text gespeichert. Das Bild liefert die
 * Schrift "LT4 Game Icons". Wo es sie nicht gibt (Export, Push, Browser-Tab),
 * ersetzen die Funktionen hier das Zeichen durch lesbaren Text.
 */
export type GameIcon = {
  id: string;
  group: "games" | "items";
  name: string;
  nameEn: string;
  /** Suchtext in Kleinbuchstaben: Id, Name und weitere Wörter */
  search: string;
  native: string;
};

export const GAME_ICONS: readonly GameIcon[] = GAME_ICON_ROWS.map(
  ([group, id, name, nameEn, words, code]) => ({
    id,
    group,
    name,
    nameEn,
    search: `${id.replace("_", " ")} ${name} ${nameEn} ${words}`.toLowerCase().replace(/’/g, "'"),
    native: String.fromCodePoint(code),
  }),
);

const byChar = new Map(GAME_ICONS.map((i) => [i.native, i]));
const byId = new Map(GAME_ICONS.map((i) => [i.id, i]));
const RANGE = /[\u{F7000}-\u{F77FF}]/gu;

export const gameIconById = (id: string): GameIcon | undefined => byId.get(id);

export function searchGameIcons(query: string): GameIcon[] {
  const q = query.toLowerCase().replace(/’/g, "'").trim();
  if (!q) return [];
  const starts = (i: GameIcon) =>
    i.name.toLowerCase().startsWith(q) || i.search.includes(` ${q}`) ? 0 : 1;
  return GAME_ICONS.filter((i) => i.search.includes(q)).sort(
    (a, b) => starts(a) - starts(b),
  );
}

/** Eigene Emojis des Arbeitsbereichs (Einstellungen > Emojis) */
const CUSTOM = /[\u{F8000}-\u{FFFFD}]/gu;

/** Zeichen der eigenen Emojis, die im Text vorkommen */
export const customEmojiCodes = (text: string): number[] => [
  ...new Set(Array.from(text.matchAll(CUSTOM), (m) => m[0].codePointAt(0)!)),
];

/** Zeichen durch den Namen ersetzen, für Text außerhalb von LT4-Docs. */
export function gameIconsToText(text: string, custom?: Map<number, string>): string {
  return text
    .replace(RANGE, (c) => byChar.get(c)?.name ?? "🎮")
    .replace(CUSTOM, (c) => {
      const name = custom?.get(c.codePointAt(0)!);
      return name ? `:${name}:` : "🙂";
    });
}

/** Zeichen durch ein normales Emoji ersetzen, z. B. im Browser-Tab. */
export function gameIconsToEmoji(text: string): string {
  return text.replace(RANGE, "🎮").replace(CUSTOM, "🙂");
}
