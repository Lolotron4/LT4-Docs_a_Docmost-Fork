import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GAMES } from "../../../server/src/lt4/games/registry";
import { gameInfo, isIdle } from "../../../client/src/lt4/games/catalog";
import { NEEDS_PEOPLE } from "./friends";
import { LocalGames } from "./local-games";
import { seeded } from "./undo-random";
import { quizItemsOf } from "../../../server/src/lt4/games/quiz-items";

const disk = new Map<string, string>();
const backend = {
  read: async (n: string) => disk.get(n) ?? null,
  write: async (n: string, c: string) => void disk.set(n, c),
  remove: async (n: string) => void disk.delete(n),
};
const start = (questions?: (p: string) => Promise<unknown[]>) => new LocalGames({ backend, isIdle, questions });
/** Zug, den der Computer an Stelle der Person machen würde */
const suggest = (games: LocalGames, id: string) => {
  const g = (games as any).games.get(id);
  const e = GAMES.find((x) => x.id === g.game)!;
  return e.auto(JSON.parse(g.state), 0, seeded(`${id}:${g.seq}`));
};

beforeEach(() => {
  disk.clear();
  vi.useFakeTimers({ now: new Date("2026-12-31T12:00:00Z") });
});
afterEach(() => vi.useRealTimers());

describe("Spiele ohne Server", () => {
  it("App und Server nennen dieselben Spiele für ein gemeinsames Gerät", () => {
    expect(GAMES.map((g) => [g.id, g.local])).toEqual(GAMES.map((g) => [g.id, gameInfo(g.id)?.local]));
    expect(GAMES.filter((g) => g.local)).toHaveLength(22);
  });

  it.each(GAMES.filter((g) => g.local).flatMap((g) => (g.max > 2 ? [[g.id, 2, 0], [g.id, 3, g.max > 3 ? 1 : 0]] : [[g.id, 2, 0]]) as [string, number, number][]))(
    "%s: %i Personen an einem Gerät, %i Computer",
    async (game, people, bots) => {
      const e = GAMES.find((x) => x.id === game)!;
      const games = start();
      const local = ["Anna", "", "Cem"].slice(0, people);
      const { id, status } = await games.handle("create", { game, local, bots });
      expect(status).toBe("running");
      await games.enter(id);
      const played = new Set<number>();
      const state = () => JSON.parse((games as any).games.get(id).state);
      for (let i = 0; i < 60; i++) {
        const s = await games.handle("get", { id });
        expect(s.game.seats.map((x: any) => x.local)).toEqual([...local, ...Array(bots).fill(null)]);
        if (s.game.status !== "running") break;
        const active: number[] = e.active(state());
        const mine = active.filter((x) => x < people);
        if (!mine.length) {
          // Nur der Computer ist dran: verdeckte Hände bleiben zu
          expect(s.seat).toBe(e.local === "hidden" ? null : 0);
          await vi.advanceTimersByTimeAsync(3000);
          continue;
        }
        expect(s.seat).toBe(mine[0]);
        expect(s.view).toEqual(JSON.parse(JSON.stringify(e.view(state(), s.seat))));
        if (e.local === "hidden") expect(s.undo).toBeNull();
        played.add(s.seat);
        await games.handle("move", { id, move: e.auto(state(), s.seat, seeded(`${id}:${i}`)) });
      }
      expect(played.size).toBeGreaterThan(1);
    }, 60_000);

  it("Endlos-Modus: geht über die übliche Länge hinaus, Aufhören beendet die Partie mit dem Stand", async () => {
    const games = start();
    const water = await games.handle("create", { game: "water", options: { level: "easy", count: 0 } });
    await games.enter(water.id);
    for (let lv = 0; lv < 7; lv++) await games.handle("move", { id: water.id, move: { t: "pass", lv } });
    expect((await games.handle("get", { id: water.id })).view.endless).toMatchObject({ at: 7, seats: [{ solved: 0 }] });
    await games.handle("leave", { id: water.id });
    expect((await games.handle("get", { id: water.id })).game).toMatchObject({ status: "finished", result: { scores: [0], reason: "Endless mode ended" } });
    const quiz = await games.handle("create", { game: "quizduel", bots: 1, options: { count: 0 } });
    await games.enter(quiz.id);
    await games.handle("leave", { id: quiz.id });
    expect((await games.handle("get", { id: quiz.id })).game).toMatchObject({ status: "finished", result: { reason: "Endless mode ended" } });
  });

  it("Schach zu zweit: abwechselnd ziehen, zurücknehmen, aufgeben", async () => {
    const games = start();
    const { id } = await games.handle("create", { game: "chess", local: ["Anna", "Ben"], look: "wood", botLook: "space" });
    await games.enter(id);
    const s1 = await games.handle("move", { id, move: { from: 52, to: 36 } });
    expect(s1).toMatchObject({ seat: 1, undo: 1, game: { seats: [{ local: "Anna", look: "wood" }, { local: "Ben", look: "space", bot: false }] } });
    await vi.advanceTimersByTimeAsync(10_000);
    expect((await games.handle("get", { id })).game.active).toEqual([1]);
    const s2 = await games.handle("move", { id, move: { from: 12, to: 28 } });
    expect(s2).toMatchObject({ seat: 0, undo: 2 });
    expect(await games.handle("undo", { id })).toMatchObject({ seat: 1, undo: 1, view: { board: s1.view.board } });
    await games.handle("leave", { id });
    expect((await games.handle("get", { id })).game).toMatchObject({ status: "finished", result: { winners: [0] } });
  });

  it("„Weiter“ gilt für alle am Gerät, und wer aufgibt, scheidet allein aus", async () => {
    const games = start();
    const { id } = await games.handle("create", { game: "poker", local: ["", "", ""] });
    await games.enter(id);
    await games.handle("move", { id, move: { t: "fold" } });
    const pause = await games.handle("move", { id, move: { t: "fold" } });
    expect(pause.view.pause).toBeTruthy();
    const next = await games.handle("move", { id, move: { t: "next" } });
    expect(next.view.pause).toBeNull();
    const seat = next.seat;
    await games.handle("leave", { id });
    const after = await games.handle("get", { id });
    expect(after.game.status).toBe("running");
    expect(after.game.seats[seat].left).toBe(true);
    await vi.advanceTimersByTimeAsync(3000);
    await games.handle("leave", { id });
    expect((await games.handle("get", { id })).game).toMatchObject({ status: "finished", result: { winners: [expect.any(Number)] } });
  });

  it("nur passende Spiele und Personenzahlen an einem Gerät", async () => {
    const games = start();
    for (const [game, local] of [["sudoku", ["", ""]], ["chess", [""]], ["chess", ["", "", ""]]] as const) await expect(games.handle("create", { game, local })).rejects.toThrow();
  });

  it("nur Spiele, die mehrere Personen brauchen, fehlen", () => {
    expect(NEEDS_PEOPLE).toEqual(["categories", "drawing"]);
  });

  it.each(GAMES.filter((g) => !NEEDS_PEOPLE.includes(g.id)).map((g) => [g.id]))("%s lässt sich starten, spielen und nach einem Neustart fortsetzen", async (game) => {
    const e = GAMES.find((x) => x.id === game)!;
    let games = start();
    const { id, status } = await games.handle("create", { game, options: game === "hangman" ? { source: "list" } : {}, bots: e.min - 1 });
    expect(status).toBe("running");
    await games.enter(id);
    for (let i = 0; i < 12; i++) {
      const s = await games.handle("get", { id });
      expect(s.game.seats[0].userId).toBe("local");
      if (s.game.status !== "running") break;
      if (s.game.active.includes(0)) {
        const move = suggest(games, id);
        if (move) await games.handle("move", { id, move }).catch((err: Error) => expect(err.message).toMatch(/./));
      }
      await vi.advanceTimersByTimeAsync(3000);
    }
    const before = await games.handle("get", { id });
    expect(before.game.seq).toBeGreaterThan(isIdle(game) ? 0 : 1);
    await games.shutdown();
    games = start();
    const { items } = await games.handle("mine");
    if (before.game.status !== "running") return expect(items).toEqual([]);
    expect(items.map((g: any) => g.id)).toEqual([id]);
    const after = await games.handle("get", { id });
    expect(after.game).toEqual(before.game);
    expect(after.undo).toBe(before.undo);
    // Schach rechnet pro Zug eine Weile
  }, 60_000);

  it("die Uhr steht, solange das Spiel zu ist, auch nach einem Neustart", async () => {
    let games = start();
    const { id } = await games.handle("create", { game: "quizduel", options: { limit: 20 }, bots: 1 });
    await games.enter(id);
    await vi.advanceTimersByTimeAsync(2000);
    const before = await games.handle("get", { id });
    games.leave(id);
    await vi.advanceTimersByTimeAsync(3 * 3600_000);
    expect((await games.handle("get", { id })).now).toBe(before.now);
    await games.flush();
    // App abgeschossen, ohne zu schließen
    games = start();
    await vi.advanceTimersByTimeAsync(3600_000);
    await games.enter(id);
    const after = await games.handle("get", { id });
    expect(after.now).toBe(before.now);
    expect(after.view).toEqual(before.view);
    expect(games.ticking(id)).toBe(true);
    // Danach läuft sie weiter und die Bereit-Zeit läuft ab
    await vi.advanceTimersByTimeAsync(100_000);
    expect((await games.handle("get", { id })).game.seq).toBeGreaterThan(after.game.seq);
  });

  it("nach einem Absturz zählt der letzte gespeicherte Zug", async () => {
    let games = start();
    const { id } = await games.handle("create", { game: "quizduel", bots: 1 });
    await games.enter(id);
    await games.flush();
    const { now } = await games.handle("get", { id });
    await vi.advanceTimersByTimeAsync(100);
    games.forget();
    games = start();
    await vi.advanceTimersByTimeAsync(3600_000);
    expect((await games.handle("get", { id })).now).toBe(now);
  });

  it("der Hardware-Klicker läuft weiter, wenn er zu ist", async () => {
    const games = start();
    const { id } = await games.handle("create", { game: "clicker" });
    await games.enter(id);
    games.leave(id);
    await vi.advanceTimersByTimeAsync(3600_000);
    expect((await games.handle("get", { id })).now).toBe(Date.now());
  });

  it("ein verbotener Zug ändert nichts", async () => {
    const games = start();
    const { id } = await games.handle("create", { game: "chess", bots: 1 });
    await games.enter(id);
    const before = await games.handle("get", { id });
    await expect(games.handle("move", { id, move: { from: 0, to: 63 } })).rejects.toThrow();
    expect(await games.handle("get", { id })).toEqual(before);
  });

  it("Rückgängig nimmt den eigenen Zug und die Antwort des Computers zurück", async () => {
    const games = start();
    const { id } = await games.handle("create", { game: "connect4", bots: 1 });
    await games.enter(id);
    while (!(await games.handle("get", { id })).game.active.includes(0)) await vi.advanceTimersByTimeAsync(1000);
    const before = await games.handle("get", { id });
    await games.handle("move", { id, move: suggest(games, id) });
    await vi.advanceTimersByTimeAsync(2000);
    const after = await games.handle("undo", { id });
    expect(after.view).toEqual(before.view);
  });

  it("speichert Stände, setzt sie fort und löscht sie", async () => {
    let games = start();
    const { id } = await games.handle("create", { game: "clicker" });
    await games.handle("saves/save", { id, name: "Unterwegs" });
    await expect(games.handle("saves/save", { id, name: "  " })).rejects.toThrow("Please enter a name");
    await games.shutdown();
    games = start();
    const [save] = (await games.handle("saves/list", { game: "clicker" })).saves;
    expect(save).toMatchObject({ kind: "save", name: "Unterwegs" });
    const again = await games.handle("saves/load", { id: save.id });
    expect(again.id).not.toBe(id);
    expect((await games.handle("get", again)).game.status).toBe("running");
    await games.handle("saves/delete", { id: save.id });
    await games.flush();
    expect([...disk.keys()].filter((k) => k.startsWith("gamesave-"))).toEqual([]);
  });

  it("Aufgeben beendet das Spiel, Schließen räumt es weg", async () => {
    const games = start();
    const { id } = await games.handle("create", { game: "chess", bots: 1 });
    await games.enter(id);
    await games.handle("leave", { id });
    expect((await games.handle("get", { id })).game).toMatchObject({ status: "finished", result: { winners: [1] } });
    games.close(id);
    await games.flush();
    expect(disk.has(`game-${id}`)).toBe(false);
  });

  it("Löschen wirft das angefangene Spiel weg, gespeicherte Stände bleiben", async () => {
    const games = start();
    const { id } = await games.handle("create", { game: "clicker" });
    await games.handle("saves/save", { id, name: "Bleibt" });
    await games.handle("remove", { id });
    expect((await games.handle("mine")).items).toEqual([]);
    expect((await games.handle("saves/list", { game: "clicker" })).saves).toHaveLength(1);
    await games.flush();
    expect(disk.has(`game-${id}`)).toBe(false);
  });

  it("Quizduell mit Fragen aus dem Notizbuch", async () => {
    const card = (n: number) => ({ id: `c${n}`, front: `Frage ${n}`, back: `Antwort ${n}` });
    const doc = { type: "doc", content: [{ type: "flashcards", attrs: { cards: [1, 2, 3, 4, 5].map(card) } }] };
    const games = start(async (pages) => (expect(pages).toBe("seite-1"), quizItemsOf(doc)));
    const { id } = await games.handle("create", { game: "quizduel", options: { topic: "pages", pages: "seite-1" } });
    await games.enter(id);
    await games.handle("move", { id, move: { t: "next" } });
    expect(JSON.stringify((await games.handle("get", { id })).view)).toContain("Frage ");
  });
});
