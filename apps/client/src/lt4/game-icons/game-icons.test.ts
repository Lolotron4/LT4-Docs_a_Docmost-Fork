// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { describe, expect, it } from "vitest";
import { GAME_ICONS, gameIconById, gameIconsToEmoji, gameIconsToText } from "@docmost/editor-ext";
import { gameIconCategories } from "./picker-category";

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

  it("ersetzt Zeichen außerhalb von LT4-Docs", () => {
    expect(gameIconsToText(`Server ${mc.native} 🎉`)).toBe("Server Minecraft 🎉");
    expect(gameIconsToEmoji(`${mc.native} Server`)).toBe("🎮 Server");
    expect(gameIconsToText("\u{F77FF}")).toBe("🎮");
  });

  it("ist im Wähler nach Namen und Thema suchbar", () => {
    const [games, items] = gameIconCategories({ custom: "", games: "Spiele", items: "Symbole" }, true);
    expect([games.emojis.length, items.emojis.length]).toEqual([80, 60]);
    expect(games.emojis.find((e) => e.id === "game_gta")?.keywords).toContain("gta");
    expect(items.emojis.find((e) => e.id === "gaming_pick")?.keywords).toContain("pickaxe");
  });
});
