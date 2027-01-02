// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import de from "../../../public/locales/de-DE/translation.json";
import { DUEL_CARDS, DUEL_LEADERS, DUEL_SCHOOLS } from "@docmost/editor-ext";
import { DUEL_ART_IDS } from "./boards/duel-art";
import { CHESS_SETS, chessSet, ChessPiece, PIECE_KINDS } from "./boards/chess-sets";
import { GAMES } from "./catalog";
import { stateSounds } from "./game-sound";
import { composeTune, GAME_MOOD, OLD_TUNES } from "./music-tunes";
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

  it("behält frühere Stücke unter einer Kennung, die in Playlisten passt", () => {
    for (const [id, game] of Object.entries(OLD_TUNES)) {
      expect(id).toMatch(/^[a-z0-9]{1,30}$/);
      expect(GAMES.some((g) => g.id === id)).toBe(false);
      expect(JSON.stringify(composeTune(id))).not.toBe(JSON.stringify(composeTune(game)));
    }
  });

  it("bleibt in der Tonart und in der Schleife", () => {
    for (const id of [...GAMES.map((g) => g.id), ...Object.keys(OLD_TUNES)]) {
      const { notes, scale, root, beats, bpm } = composeTune(id);
      expect((beats * 60) / bpm).toBeGreaterThan(45);
      for (const x of notes) {
        expect(x.t).toBeGreaterThanOrEqual(0);
        expect(x.t).toBeLessThan(beats);
        if (["kick", "snare", "hat", "brush", "rim", "taiko", "crash"].includes(x.v)) continue;
        expect(scale, `${id} ${x.v} ${x.n}`).toContain((((x.n - root) % 12) + 12) % 12);
        expect(x.n).toBeGreaterThan(22);
        expect(x.n).toBeLessThan(100);
      }
    }
  });
});

describe("Soundeffekte", () => {
  const state = (game: string, seq: number, extra: object = {}, view: object = {}, active = [1]) =>
    ({ seat: 0, now: 0, view: { log: [], ...view }, game: { game, seq, status: "running", seats: [{}, {}], active, result: null, ...extra } }) as any;

  it("unterscheidet Zug, Schlagen, Würfel und „Du bist dran“", () => {
    expect(stateSounds(state("chess", 1), state("chess", 1))).toEqual([]);
    expect(stateSounds(state("chess", 2, {}, {}, [0]), state("chess", 1))).toEqual(["place", "turn"]);
    expect(stateSounds(state("checkers", 2, {}, { log: [{ s: 1, k: "takes a piece" }] }), state("checkers", 1))).toEqual(["take"]);
    expect(stateSounds(state("poker", 2), state("poker", 1))).toEqual(["card"]);
    expect(stateSounds(state("ludo", 2, {}, { shown: 4 }), state("ludo", 1, {}, { shown: 3 }))).toEqual(["dice"]);
  });

  it("bleibt still, wenn jemand nur andere Figuren aussucht", () => {
    const seats = (look: string) => ({ seats: [{ look }, {}] });
    expect(stateSounds(state("chess", 2, seats("wood")), state("chess", 1, seats("space")))).toEqual([]);
    expect(stateSounds(state("chess", 2, seats("wood")), state("chess", 1, seats("wood")))).toEqual(["place"]);
  });

  it("meldet Sieg und Niederlage", () => {
    const end = (winners: number[]) => stateSounds(state("chess", 2, { status: "finished", result: { winners } }), state("chess", 1));
    expect(end([0])).toEqual(["win"]);
    expect(end([1])).toEqual(["lose"]);
    expect(end([])).toEqual(["done"]);
  });

  it("bleibt bei Meldungen anderer still, wenn jede Person für sich spielt", () => {
    const log = (s: number) => ({ log: [{ s, k: "solves level {{n}} in {{m}} steps" }] });
    expect(stateSounds(state("water", 2, {}, log(1), [0]), state("water", 1))).toEqual([]);
    expect(stateSounds(state("water", 2, {}, log(0), [0]), state("water", 1))).toEqual(["done"]);
  });
});

describe("Schachfiguren", () => {
  it("kennt dieselben Designs wie der Server", () => {
    const engine = readFileSync("../server/src/lt4/games/engines/chess.ts", "utf8");
    const looks = /looks: \[([^\]]*)\]/.exec(engine)![1].match(/\w+/g);
    expect(CHESS_SETS.map((s) => s.id)).toEqual(looks);
    for (const s of CHESS_SETS) expect(texts[s.name], s.name).toBeTruthy();
    expect(chessSet("unknown").id).toBe("classic");
  });

  it("zeichnet jede Figur eigenständig und beide Farben verschieden", () => {
    for (const { id } of CHESS_SETS) {
      const all = PIECE_KINDS.flatMap((k) => [k.toUpperCase(), k]).map((p) => renderToStaticMarkup(createElement(ChessPiece, { p, set: id, german: true })));
      expect(new Set(all).size, id).toBe(12);
      expect(all.join(""), id).not.toMatch(/NaN|undefined/);
    }
  });
});

describe("Karten-Wesen", () => {
  it("hat für jede Karte und jedes Leitwesen ein Bild und Übersetzungen", () => {
    expect([...DUEL_ART_IDS].sort()).toEqual([...DUEL_CARDS.map((c) => c.id), ...DUEL_SCHOOLS].sort());
    const keys = [...DUEL_CARDS.flatMap((c) => [c.name, c.text ?? c.name]), ...DUEL_SCHOOLS.flatMap((s) => [DUEL_LEADERS[s].name, DUEL_LEADERS[s].about, DUEL_LEADERS[s].power.name, DUEL_LEADERS[s].power.text])];
    expect(keys.filter((k) => !texts[k])).toEqual([]);
    expect(new Set(DUEL_CARDS.map((c) => texts[c.name])).size).toBe(DUEL_CARDS.length);
    // Zahlen in Übersetzung und Original sind dieselben
    const numbers = (x: string) => (x.match(/\d+/g) ?? []).join();
    expect(keys.filter((k) => numbers(k) !== numbers(texts[k]))).toEqual([]);
  });
});
