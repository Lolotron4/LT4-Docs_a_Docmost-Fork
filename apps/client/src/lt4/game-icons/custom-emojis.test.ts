// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { beforeEach, describe, expect, it } from "vitest";
import { getEmojiItems } from "@/features/editor/components/emoji-menu/emoji-items";
import { getEmojiCategories } from "@/features/editor/components/emoji-menu/utils";
import { addCustomEmojis, forgetCustomEmojis, setCustomEmojis } from "./custom-emojis";
import { emojiNameFrom } from "./custom-emoji-service";
import { forgetOldCustomEmojis, gameIconCategories } from "./picker-category";

const ID = "01a2d3d2-8859-7789-ad7e-7aeca57f30f8";
const names = { custom: "Eigene", games: "Spiele", items: "Symbole" };
const faces = () => document.getElementById("lt4-custom-emojis")?.textContent ?? "";

describe("Eigene Emojis", () => {
  beforeEach(forgetCustomEmojis);

  it("bildet Namen aus Dateinamen", () => {
    expect(emojiNameFrom("Team Logo (1).png", [])).toBe("Team_Logo_1");
    expect(emojiNameFrom("grün.webp", ["Grün"])).toBe("grün_2");
    expect(emojiNameFrom("….png", [])).toBe("emoji");
  });

  it("erscheint in Menü und Wähler, ausgeblendete nicht", async () => {
    setCustomEmojis([
      { id: ID, code: 0xf8000, name: "Logo" },
      { id: ID, code: 0xf8001, name: "LogoAlt", hidden: true },
    ]);
    expect((await getEmojiItems({ query: "logo" })).map((i) => i.id)).toEqual(["ws_Logo"]);
    expect((await getEmojiCategories()).at(-1)?.emojis).toHaveLength(1);
    expect(gameIconCategories(names, true).map((c) => c.id)).toEqual(["lt4_custom", "lt4_games", "lt4_items"]);
    // Ausgeblendete brauchen trotzdem ihr Bild
    expect(faces()).toContain("U+f8001");
    setCustomEmojis([]);
    expect(await getEmojiItems({ query: "logo" })).toEqual([]);
    expect(gameIconCategories(names, true)).toHaveLength(2);
  });

  it("übernimmt für Gäste nur Bilder, keine Auswahl", async () => {
    addCustomEmojis([{ id: ID, code: 0xf8000 }, { id: 'x");}', code: 0xf8002 }]);
    expect(faces()).toContain(`/api/lt4-emojis/font/${ID}`);
    expect(faces()).not.toContain("U+f8002");
    expect((await getEmojiCategories()).map((c) => c.id)).not.toContain("custom");
  });

  it("räumt alte Einträge aus den Daten des Wählers", () => {
    const data = { emojis: { ws_alt: {}, rocket: {} } as Record<string, unknown> };
    forgetOldCustomEmojis(data);
    expect(Object.keys(data.emojis)).toEqual(["rocket"]);
  });
});
