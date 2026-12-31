// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Ersatz für apps/client/src/lt4/friends/friends-service.ts in den Mini-Games (Umleitung in vite.config.ts):
// Ohne Server gibt es keine Freunde, und Spiele, die mehrere Personen brauchen, fallen weg.
import { GAMES } from "../../../client/src/lt4/games/catalog";

export const FRIENDS_SUMMARY_KEY = "lt4-friends-summary";
export const errorText = (err: any): string => String(err?.message ?? "Something went wrong");

/** Weder allein noch gegen den Computer spielbar */
export const NEEDS_PEOPLE = GAMES.filter((g) => g.players[0] > 1 && !g.bots).map((g) => g.id);
const overview = { data: { friends: [], chat: { gamesEnabled: true, disabledGames: NEEDS_PEOPLE } } };
export const useFriendsOverview = (_enabled: boolean) => overview;
