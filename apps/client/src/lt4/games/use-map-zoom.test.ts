// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { describe, expect, it } from "vitest";
import { fitBox, MapBox, zoomBox } from "./use-map-zoom";

const full: MapBox = [0, 0, 1000, 500];
describe("Kartenzoom", () => {
  it("hält den Punkt unter der Maus fest", () => {
    const b = zoomBox(full, full, 0.5, 600, 200, 10);
    expect(b).toEqual([300, 100, 500, 250]);
    expect((600 - b[0]) / b[2]).toBeCloseTo(0.6);
  });
  it("bleibt auf der Karte und in den Grenzen", () => {
    expect(zoomBox(full, full, 0.001, 0, 0, 10)).toEqual([0, 0, 100, 50]);
    expect(zoomBox([800, 400, 100, 50], full, 2, 900, 450, 10)).toEqual([700, 350, 200, 100]);
    expect(fitBox([950, -20, 100, 50], full)).toEqual([900, 0, 100, 50]);
  });
  it("zeigt ganz herausgezoomt wieder alles", () => {
    expect(zoomBox([300, 100, 500, 250], full, 3, 600, 200, 10)).toBe(full);
  });
});
