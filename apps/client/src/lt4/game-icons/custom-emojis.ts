// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Eigene Emojis des Arbeitsbereichs. Jedes ist ein Schriftzeichen, dessen Bild
// der Server als kleine Schrift liefert. Die Schriften laufen unter den Namen
// aus game-icons.css und laden erst, wenn das Zeichen vorkommt (unicode-range).

export type CustomEmoji = {
  id: string;
  code: number;
  /** Fehlt bei Gästen auf geteilten Seiten */
  name?: string;
  hidden?: boolean;
  creatorName?: string | null;
};

/** Zwischenspeicher, damit die Zeichen auch beim Offline-Lesen ein Bild haben */
const STORAGE_KEY = "lt4-custom-emojis";
const STYLE_ID = "lt4-custom-emojis";

let emojis: CustomEmoji[] = [];

function writeFaces() {
  let style = document.getElementById(STYLE_ID);
  if (!style) {
    style = document.createElement("style");
    style.id = STYLE_ID;
    document.head.appendChild(style);
  }
  const css = emojis
    .filter((e) => /^[0-9a-f-]{36}$/i.test(e.id) && Number.isInteger(e.code))
    .flatMap((e) =>
      ["LT4 Game Icons", "EmojiMart"].map(
        (family) =>
          `@font-face{font-family:"${family}";src:url("/api/lt4-emojis/font/${e.id}");` +
          `font-display:block;unicode-range:U+${e.code.toString(16)}}`,
      ),
    )
    .join("\n");
  // Gleiche Regeln nicht neu schreiben, sonst flackern die Zeichen
  if (style.textContent !== css) style.textContent = css;
}

/** Vollständige Liste vom Server (angemeldet) */
export function setCustomEmojis(list: CustomEmoji[]) {
  emojis = list;
  writeFaces();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    /* voller oder gesperrter Speicher: nur offline fehlen dann die Bilder */
  }
}

/** Auf geteilten Seiten schickt der Server nur die vorkommenden Emojis mit. */
export function addCustomEmojis(list: CustomEmoji[]) {
  const known = new Set(emojis.map((e) => e.id));
  const fresh = list.filter((e) => !known.has(e.id));
  if (!fresh.length) return;
  emojis = [...emojis, ...fresh];
  writeFaces();
}

export function restoreCustomEmojis() {
  try {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (Array.isArray(list) && list.length) {
      emojis = list;
      writeFaces();
    }
  } catch {
    /* ignore */
  }
}

export function forgetCustomEmojis() {
  emojis = [];
  document.getElementById(STYLE_ID)?.remove();
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/** Vorsilbe der Ids im Emoji-Wähler, damit sie nie mit Emoji-Namen kollidieren */
export const CUSTOM_PREFIX = "ws_";

/** Auswählbare Emojis, in der Form der Emoji-Liste */
export const pickableCustomEmojis = () =>
  emojis
    .filter((e) => e.name && !e.hidden)
    .map((e) => ({
      id: CUSTOM_PREFIX + e.name,
      name: e.name!.toLowerCase(),
      native: String.fromCodePoint(e.code),
    }));
