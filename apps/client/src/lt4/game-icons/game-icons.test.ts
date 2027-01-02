// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { describe, expect, it } from "vitest";
import { GAME_ICONS, gameIconById, gameIconsToEmoji, gameIconsToText, searchGameIcons } from "@docmost/editor-ext";
import { getEmojiItems } from "@/features/editor/components/emoji-menu/emoji-items";
import { getEmojiCategories } from "@/features/editor/components/emoji-menu/utils";

const mc = gameIconById("game_minecraft")!;

describe("Game-Icons", () => {
  it("hat eindeutige Ids und Zeichen", () => {
    expect(new Set(GAME_ICONS.map((i) => i.id)).size).toBe(GAME_ICONS.length);
    expect(new Set(GAME_ICONS.map((i) => i.native)).size).toBe(GAME_ICONS.length);
  });

  it("behält gespeicherte Zeichen", () => {
    expect(mc.native.codePointAt(0)).toBe(0xf7000);
    expect(gameIconById("game_drg")!.native.codePointAt(0)).toBe(0xf704f);
    expect(gameIconById("gaming_controller")!.native.codePointAt(0)).toBe(0xf7400);
    expect(gameIconById("gaming_minecart")!.native.codePointAt(0)).toBe(0xf743b);
  });

  it("findet Spiele nach Namen, Kürzel und Thema", () => {
    expect(searchGameIcons("terra")[0].id).toBe("game_terraria");
    expect(searchGameIcons("gta")[0].id).toBe("game_gta");
    expect(searchGameIcons("assassin's")[0].id).toBe("game_assassinscreed");
    expect(searchGameIcons("pickaxe").map((i) => i.id)).toContain("gaming_pick");
  });

  it("ersetzt Zeichen außerhalb von LT4-Docs", () => {
    expect(gameIconsToText(`Server ${mc.native} 🎉`)).toBe("Server Minecraft 🎉");
    expect(gameIconsToEmoji(`${mc.native} Server`)).toBe("🎮 Server");
    expect(gameIconsToText("\u{F77FF}")).toBe("🎮");
  });

  it("erscheint im Doppelpunkt-Menü", async () => {
    expect((await getEmojiItems({ query: "mine" }))[0].id).toBe("game_minecraft");
    const rocket = (await getEmojiItems({ query: "rocket" })).map((i) => i.id);
    expect(rocket).toContain("rocket");
    expect(rocket).toContain("game_rocketleague");
    const cats = await getEmojiCategories();
    expect(cats.slice(-2).map((c) => [c.id, c.emojis.length])).toEqual([["games", 80], ["gaming", 60]]);
  });
});
