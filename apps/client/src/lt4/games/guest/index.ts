// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Eigene Spiele von Gästen: dieselbe Spielverwaltung wie in der Client-App, der Spielstand liegt im Browser.
// Zwei offene Tabs derselben Adresse teilen sich die Ablage, der zuletzt geschriebene Stand gilt.
import type { LocalGames } from "../../../../../client-app/src/games/local-games";
import { browserFiles } from "./browser-files";

let current: Promise<LocalGames> | null = null;
export function guestGames(): Promise<LocalGames> {
  current ??= Promise.all([import("../../../../../client-app/src/games/local-games"), import("../catalog"), import("@/i18n")]).then(([{ LocalGames }, { isIdle }, { default: i18n }]) => {
    const games = new LocalGames({
      backend: browserFiles(), isIdle, myName: i18n.t("You (in a game)"),
      questions: () => Promise.reject(new Error("The questions come from pages. Someone with an account has to start this game.")),
    });
    window.addEventListener("pagehide", () => void games.flush().catch(() => undefined));
    return games;
  });
  current.catch(() => (current = null));
  return current;
}

export async function guestPost<T>(path: string, body: Record<string, any>): Promise<T> {
  const games = await guestGames();
  // Wer den Stand holt, sieht das Spiel: Ab jetzt laufen Uhr und Computer
  if (path === "get") await games.enter(body.id);
  return games.handle(path, body);
}
