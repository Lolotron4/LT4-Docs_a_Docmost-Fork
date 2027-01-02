// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Regeln des Spiel-Blocks ohne Oberfläche.
import type { GameInfo, GameOptions } from "../catalog";
import type { IGame } from "../games-service";

/** Weder allein noch gegen den Computer spielbar: Dann geht es nur mit eingeladenen Personen */
export const needsPeople = (game: GameInfo) => game.players[0] > 1 && !game.bots;

/** Computer-Mitspieler des Blocks: mindestens so viele, wie das Spiel braucht, höchstens so viele, wie Platz haben */
export const botsFor = (game: GameInfo, wanted: number) =>
  game.bots ? Math.min(Math.max(wanted, game.players[0] - 1), game.players[1] - 1) : 0;

/** Können alle auf der Seite eine gemeinsame Partie spielen? */
export const canTogether = (game: GameInfo | null | undefined) => !game || game.players[1] > 1;

/** Ganz allein kann sich niemand gegenseitig Wörter ausdenken: Dann kommen sie beim Galgenmännchen aus der Liste */
export const aloneOptions = (game: GameInfo, options: GameOptions, bots: number): GameOptions =>
  game.id === "hangman" && !bots && options.source === "players" ? { ...options, source: "list" } : options;

/**
 * Das angefangene Spiel, mit dem es in diesem Block weitergeht: gleiches Spiel, gleiche Einstellungen, allein oder
 * gegen den Computer. Der Block merkt sich selbst nichts, darum klappt es auch an einem anderen Gerät.
 */
export function runningGame<T extends Pick<IGame, "game" | "status" | "round" | "options" | "seats" | "turnAt" | "page">>(items: T[], game: string, options: GameOptions): T | undefined {
  return items
    .filter((g) => g.game === game && g.status === "running" && g.round && !g.page)
    .filter((g) => g.seats.every((s) => s.local === null) && g.seats.filter((s) => s.userId).length === 1)
    .filter((g) => Object.entries(options).every(([k, v]) => !(k in g.options) || g.options[k] === (typeof v === "string" ? v.trim() : v)))
    .sort((a, b) => b.turnAt.localeCompare(a.turnAt))[0];
}
