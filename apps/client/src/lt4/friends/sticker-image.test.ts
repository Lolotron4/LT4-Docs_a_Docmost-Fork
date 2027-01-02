// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { describe, expect, it } from "vitest";
import { isAnimated, stickerNameFrom } from "./sticker-image";

const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));

// 1 x 1, globale Palette mit zwei Farben
const gifHead = bytes("GIF89a", [1, 0, 1, 0, 0x80, 0, 0], [0, 0, 0, 255, 255, 255]);
const gifControl = [0x21, 0xf9, 4, 0, 10, 0, 0, 0];
const gifFrame = [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0];
const gif = (frames: number) =>
  new Uint8Array([...gifHead, ...Array.from({ length: frames }, () => [...gifControl, ...gifFrame]).flat(), 0x3b]);

const png = (...types: string[]) =>
  bytes([0x89], "PNG", [13, 10, 26, 10], ...types.flatMap((t) => [[0, 0, 0, 1], t, [7], [0, 0, 0, 0]]));
const webp = (flags: number) => bytes("RIFF", [0, 0, 0, 0], "WEBPVP8X", [10, 0, 0, 0], [flags, 0, 0, 0]);

describe("isAnimated", () => {
  it("unterscheidet Standbild und Animation", () => {
    expect(isAnimated(gif(1))).toBe(false);
    expect(isAnimated(gif(2))).toBe(true);
    expect(isAnimated(png("IHDR", "IDAT", "IEND"))).toBe(false);
    expect(isAnimated(png("IHDR", "acTL", "IDAT", "IEND"))).toBe(true);
    expect(isAnimated(webp(0x10))).toBe(false);
    expect(isAnimated(webp(0x12))).toBe(true);
  });

  it("kommt mit kaputten und fremden Dateien zurecht", () => {
    expect(isAnimated(new Uint8Array())).toBe(false);
    expect(isAnimated(gif(2).subarray(0, 25))).toBe(false);
    expect(isAnimated(bytes("<svg/>"))).toBe(false);
  });
});

it("macht aus dem Dateinamen einen Namen", () => {
  expect(stickerNameFrom("guter_start.png", 40)).toBe("guter start");
  expect(stickerNameFrom(".png", 40)).toBe("Sticker");
  expect(stickerNameFrom("abcdef.webp", 3)).toBe("abc");
});
