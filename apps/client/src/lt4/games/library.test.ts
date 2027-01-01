// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { describe, expect, it } from "vitest";
import de from "../../../public/locales/de-DE/translation.json";
import { GAMES } from "./catalog";
import { addRecent, endsByHand, filterGames, GameFilter, KINDS, LENGTHS, NO_FILTER, PACES, readPrefs, SHELF, SORTS, sortGames } from "./library";

const texts = de as Record<string, string>;
const t = (k: string) => texts[k] ?? k;
const find = (f: Partial<GameFilter>, favorites: string[] = []) => filterGames(GAMES, { ...NO_FILTER, ...f }, { t, favorites, version: "1.40.2" }).map((g) => g.id);

describe("Spieleliste: Ansichten und Filter", () => {
  it("ordnet jedes Spiel ein und ist übersetzt", () => {
    expect(Object.keys(SHELF).sort()).toEqual(GAMES.map((g) => g.id).sort());
    for (const { label } of [...KINDS, ...LENGTHS, ...PACES, ...SORTS]) expect(texts[label], label).toBeTruthy();
    for (const k of KINDS) expect(find({ kind: k.id }).length, k.id).toBeGreaterThan(3);
  });

  it("zeigt ohne Filter alles", () => {
    expect(find({})).toHaveLength(GAMES.length);
  });

  it("rechnet bei der Personenzahl Computer als Ersatz mit", () => {
    const alone = find({ people: 1 });
    expect(alone).toContain("sudoku");
    expect(alone).toContain("chess");
    expect(alone).not.toContain("categories");
    expect(find({ people: 3 })).not.toContain("chess");
    expect(find({ people: 8 })).toContain("ludo");
    expect(find({ people: 8 })).not.toContain("tycoon");
  });

  it("verbindet Filter und Suche", () => {
    expect(find({ kind: "cards", people: 2, computer: true, query: "mau" })).toEqual(["colors"]);
    expect(find({ query: "netz rennen" })).toEqual(["subnets"]);
    expect(find({ coop: true })).toEqual(expect.arrayContaining(["sudoku", "outbreak", "coldaisle"]));
    expect(find({ coop: true })).not.toContain("chess");
    expect(find({ favorite: true }, ["golf"])).toEqual(["golf"]);
    expect(find({ fresh: true })).toHaveLength(15);
  });

  it("findet Spiele mit Endlos-Modus und weiß, welche Partie nur von Hand endet", () => {
    const list = find({ endless: true });
    expect(list).toEqual(expect.arrayContaining(["water", "crates", "codebreaker", "cipher", "subnets", "bubbles", "cables", "mines", "sudoku", "solitaire"]));
    expect(list).toEqual(expect.arrayContaining(["bricks", "pinball", "snake", "land", "planets", "typing", "hangman", "quizduel", "blackjack", "defense", "clicker", "runes"]));
    expect(list).not.toContain("chess");
    const by = (id: string, o: object) => endsByHand(GAMES.find((g) => g.id === id), o as Record<string, unknown>);
    expect(by("water", { level: "easy", count: 0 })).toBe(true);
    expect(by("water", { level: "easy", count: 3 })).toBe(false);
    // 0 heißt hier „beliebig viele Fehler"
    expect(by("cipher", { errors: 0, rounds: 1 })).toBe(false);
    expect(by("runes", { rooms: 0 })).toBe(false);
  });

  it("sortiert nach Name, Dauer und zuletzt gespielt", () => {
    const ids = (sort: "name" | "recent" | "length") => sortGames(GAMES, sort, { t, recent: ["water", "chess"] }).map((g) => g.id);
    expect(ids("recent").slice(0, 2)).toEqual(["water", "chess"]);
    expect(ids("name")[0]).toBe("merge");
    expect(SHELF[ids("length")[0]].length).toBe("short");
    expect(SHELF[ids("length").at(-1)!].length).toBe("open");
  });

  it("verträgt unlesbare Einstellungen und merkt sich die letzten Spiele ohne Doppelte", () => {
    expect(readPrefs({ view: "x", sort: 3, favorites: "chess", recent: [1, "golf"] } as any)).toEqual({ view: "tiles", sort: "kind", favorites: [], recent: ["golf"] });
    expect(readPrefs(null).view).toBe("tiles");
    expect(addRecent(["golf", "chess"], "chess")).toEqual(["chess", "golf"]);
    expect(addRecent(Array.from({ length: 12 }, (_, i) => `g${i}`), "new")).toHaveLength(12);
  });
});
