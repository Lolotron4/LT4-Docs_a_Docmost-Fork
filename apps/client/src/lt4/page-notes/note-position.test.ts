import { describe, expect, it } from "vitest";
import { NOTE_WIDTH, freeTop, placeNote, positionFromPixels } from "./note-position";

const anchors = [
  { id: "a", top: 0 },
  { id: "b", top: 100 },
  { id: "c", top: 300 },
];
const wide = { left: -300, right: 1200 };

describe("Position von Notizen", () => {
  it("hängt am letzten Block darüber und landet wieder an derselben Stelle", () => {
    const pos = positionFromPixels(820, 150, 800, anchors);
    expect(pos).toEqual({ anchorId: "b", x: 1.025, y: 50, top: 150 });
    expect(placeNote(pos, 100, 800, wide)).toEqual({ left: 820, top: 150, crowded: false });
  });

  it("wandert mit, wenn der Block nach unten rutscht", () => {
    const pos = positionFromPixels(820, 150, 800, anchors);
    expect(placeNote(pos, 400, 800, wide).top).toBe(450);
  });

  it("bleibt auf seiner Höhe, wenn der Block gelöscht wurde", () => {
    const pos = positionFromPixels(820, 350, 800, anchors);
    expect(placeNote(pos, null, 800, wide).top).toBe(350);
  });

  it("nimmt den ersten Block, wenn der Zettel darüber liegt, und kommt ohne Blöcke aus", () => {
    expect(positionFromPixels(0, 10, 800, [{ id: "x", top: 40 }])).toMatchObject({ anchorId: "x", y: -30 });
    expect(positionFromPixels(0, 10, 800, [])).toMatchObject({ anchorId: null, y: 10 });
  });

  it("legt neue Zettel unter vorhandene", () => {
    expect(freeTop(50, [])).toBe(50);
    expect(freeTop(50, [{ top: 170, bottom: 300 }])).toBe(50);
    expect(freeTop(50, [{ top: 170, bottom: 300 }, { top: 40, bottom: 160 }])).toBe(310);
  });

  it("meldet Platzmangel am Rand und bleibt innerhalb der Grenzen", () => {
    const pos = positionFromPixels(820, 0, 800, anchors);
    const placed = placeNote(pos, 0, 800, { left: 0, right: 820 });
    expect(placed).toMatchObject({ left: 820 - NOTE_WIDTH, crowded: true });
  });
});
