import { describe, expect, it } from "vitest";
import { gameInfo, startOptions } from "../catalog";
import { gameBlockToPlainLines, normalizeGameBlockId, normalizeGameBots, normalizeGameOptions } from "@docmost/editor-ext";
import { aloneOptions, botsFor, needsPeople, runningGame } from "./block-rules";

const me = { userId: "me", name: "Me", avatarUrl: null, bot: false, left: false, away: false, look: null, local: null };
const bot = { ...me, userId: null, name: null, bot: true };
const game = (over: object = {}) => ({ game: "sudoku", status: "running" as const, round: true, options: { size: 9, level: "easy" }, seats: [me], turnAt: "2027-01-01T10:00:00Z", ...over });

describe("Spiel-Block", () => {
  it("nimmt die Einstellungen des Blocks und ersetzt Unbekanntes", () => {
    const o = startOptions(gameInfo("sudoku")!, { size: 6, level: "gibt es nicht" });
    expect(o.size).toBe(6);
    expect(o.level).toBe("easy");
  });
  it("füllt mit Computern auf, wenn das Spiel sie braucht", () => {
    expect(botsFor(gameInfo("chess")!, 0)).toBe(1);
    expect(botsFor(gameInfo("pairs")!, 0)).toBe(0);
    expect(botsFor(gameInfo("pairs")!, 99)).toBe(7);
    expect(botsFor(gameInfo("sudoku")!, 3)).toBe(0);
    expect(needsPeople(gameInfo("drawing")!)).toBe(true);
    expect(needsPeople(gameInfo("chess")!)).toBe(false);
  });
  it("nimmt beim Galgenmännchen allein die Wortliste", () => {
    const g = gameInfo("hangman")!;
    expect(aloneOptions(g, { source: "players", rounds: 1 }, 0)).toEqual({ source: "list", rounds: 1 });
    expect(aloneOptions(g, { source: "players" }, 1).source).toBe("players");
  });
  it("lässt aus dem Dokument nur einfache Werte durch", () => {
    expect(normalizeGameOptions('{"size":6,"deep":{"a":1},"bad-key":1}')).toEqual({ size: 6 });
    expect(normalizeGameOptions("kaputt")).toEqual({});
    expect(normalizeGameBlockId("<b>")).toBe("");
    expect(normalizeGameBots("-3")).toBe(0);
    expect(gameBlockToPlainLines({ game: "chess", label: "♞ Schach", note: " Viel Spaß " })).toEqual(["Mini-Game: ♞ Schach", "Viel Spaß"]);
    expect(gameBlockToPlainLines({})).toEqual([]);
  });
  it("setzt nur das eigene Spiel mit gleichen Einstellungen fort, das neueste zuerst", () => {
    const find = (...items: ReturnType<typeof game>[]) => runningGame(items as never[], "sudoku", { size: 9, level: "easy" }) as unknown;
    const newer = game({ turnAt: "2027-01-02T10:00:00Z" });
    expect(find(game(), newer)).toBe(newer);
    expect(find(game({ seats: [me, bot] }))).toBeTruthy();
    expect(find(game({ options: { size: 6, level: "easy" } }))).toBeUndefined();
    expect(find(game({ round: false }))).toBeUndefined();
    expect(find(game({ status: "open" }))).toBeUndefined();
    expect(find(game({ seats: [me, { ...me, userId: "other" }] }))).toBeUndefined();
    expect(find(game({ seats: [{ ...me, local: "A" }, { ...me, local: "B" }] }))).toBeUndefined();
  });
});
