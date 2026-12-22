// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { describe, expect, it } from "vitest";
import de from "../../../public/locales/de-DE/translation.json";
import { GAMES } from "./catalog";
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
