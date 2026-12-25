// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { describe, expect, it } from "vitest";
import de from "../../../public/locales/de-DE/translation.json";
import { GAMES } from "./catalog";
import { composeTune, GAME_MOOD } from "./music-tunes";
import { RULES } from "./rules";

const texts = de as Record<string, string>;

describe("Spieleliste", () => {
  it("hat eindeutige Kennungen und Regeln in beiden Sprachen", () => {
    expect(new Set(GAMES.map((g) => g.id)).size).toBe(GAMES.length);
    expect(Object.keys(RULES).sort()).toEqual(GAMES.map((g) => g.id).sort());
    for (const r of Object.values(RULES)) expect(r.de.length).toBe(r.en.length);
  });

  it("ist vollständig übersetzt", () => {
    const missing = GAMES.flatMap((g) => [
      g.name,
      g.about,
      ...(g.options ?? []).flatMap((o) => [
        o.label,
        ...(o.text ? [o.text.placeholder] : []),
        ...(o.values ?? []).map((v) => v.label).filter((l) => !/^\d+$/.test(l)),
      ]),
    ]).filter((k) => !texts[k]);
    expect(missing).toEqual([]);
  });
});

describe("Musik", () => {
  it("hat für jedes Spiel ein eigenes Stück", () => {
    expect(Object.keys(GAME_MOOD).sort()).toEqual(GAMES.map((g) => g.id).sort());
    const tunes = GAMES.map((g) => JSON.stringify(composeTune(g.id)));
    expect(new Set(tunes).size).toBe(GAMES.length);
    expect(JSON.stringify(composeTune("chess"))).toBe(tunes[GAMES.findIndex((g) => g.id === "chess")]);
  });

  it("bleibt in der Tonart und in der Schleife", () => {
    for (const { id } of GAMES) {
      const { notes, scale, root, beats, bpm } = composeTune(id);
      expect((beats * 60) / bpm).toBeGreaterThan(45);
      for (const x of notes) {
        expect(x.t).toBeGreaterThanOrEqual(0);
        expect(x.t).toBeLessThan(beats);
        if (["kick", "snare", "hat", "brush", "rim"].includes(x.v)) continue;
        expect(scale, `${id} ${x.v} ${x.n}`).toContain((((x.n - root) % 12) + 12) % 12);
        expect(x.n).toBeGreaterThan(22);
        expect(x.n).toBeLessThan(100);
      }
    }
  });
});
