import { describe, expect, it } from "vitest";
import {
  baseNameOf,
  normalizeRotation,
  rotatedDisplaySize,
  rotatedMimeType,
} from "./rotate-image";

describe("Bilder drehen", () => {
  it("normalisiert Winkel auf 0/90/180/270", () => {
    expect(normalizeRotation(-90)).toBe(270);
    expect(normalizeRotation(360)).toBe(0);
    expect(normalizeRotation(450)).toBe(90);
  });

  it("wählt das Zielformat", () => {
    expect(rotatedMimeType("/api/files/x/foto.JPG")).toBe("image/jpeg");
    expect(rotatedMimeType("/api/files/x/bild.png")).toBe("image/png");
    expect(rotatedMimeType("/api/files/x/anim.gif")).toBeNull();
    expect(rotatedMimeType("/api/files/x/logo.svg")).toBeNull();
  });

  it("entfernt die Endung und -gedreht im Dateinamen", () => {
    expect(baseNameOf("/api/files/x/foto-gedreht.jpg")).toBe("foto");
    expect(baseNameOf("/api/files/x/Mein%20Bild.png")).toBe("Mein Bild");
  });

  it("nimmt nach 90° die bisherige Höhe als Breite, begrenzt auf den Platz", () => {
    expect(
      rotatedDisplaySize({ width: 450, height: 720 }, { width: 720, height: 450 }, 800),
    ).toEqual({ width: 720, height: 450 });
    expect(
      rotatedDisplaySize({ width: 800, height: 1280 }, { width: 1600, height: 1000 }, 800),
    ).toEqual({ width: 800, height: 500 });
    expect(
      rotatedDisplaySize({ width: 400, height: 300 }, { width: 800, height: 600 }, 800),
    ).toEqual({ width: 400, height: 300 });
  });
});
