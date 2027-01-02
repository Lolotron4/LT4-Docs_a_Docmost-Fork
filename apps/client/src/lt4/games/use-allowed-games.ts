// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Welche Spiele sind erlaubt? Mit Konto steht es in der Freundesübersicht, Gäste fragen nur danach.
import { useQuery } from "@tanstack/react-query";
import { useFriendsOverview } from "../friends/friends-service";
import { GAMES } from "./catalog";
import { guestPlace } from "./place";
import { guestSettings } from "./transport";

/** Ohne eingeladene Personen nicht spielbar */
const NEEDS_PEOPLE = GAMES.filter((g) => g.players[0] > 1 && !g.bots).map((g) => g.id);

export interface AllowedGames {
  gamesEnabled: boolean;
  /** vom Workspace ausgeschaltet; für Gäste kommen Spiele dazu, die allein nicht gehen */
  disabledGames: string[];
  /** nur vom Workspace ausgeschaltet (für gemeinsame Spiele) */
  turnedOff: string[];
}

export function useAllowedGames(enabled: boolean): { data?: AllowedGames; error: unknown } {
  const guest = guestPlace();
  const account = useFriendsOverview(enabled && !guest) as { data?: { chat: { gamesEnabled: boolean; disabledGames: string[] } }; error?: unknown };
  const settings = useQuery({ queryKey: ["lt4-guest-game-settings"], queryFn: guestSettings, enabled: enabled && guest, staleTime: 300_000 });
  const chat = guest ? settings.data : account.data?.chat;
  return {
    data: chat && { gamesEnabled: chat.gamesEnabled, turnedOff: chat.disabledGames, disabledGames: guest ? [...chat.disabledGames, ...NEEDS_PEOPLE] : chat.disabledGames },
    error: guest ? settings.error : (account.error ?? null),
  };
}
