// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Spielfenster auf öffentlichen Seiten und die Spieluhr der Spiele, die im Browser laufen: Sie steht, sobald ein Spiel zu ist.
import { lazy, Suspense, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAtom, useAtomValue } from "jotai";
import { GAME_KEY, inlineGameAtom, MY_GAMES_KEY, openGameAtom } from "../games-service";
import { pageOf } from "../transport";

const GameWindow = lazy(() => import("../game-window"));

export function GuestGameHost() {
  const [inWindow, openWindow] = useAtom(openGameAtom);
  const inline = useAtomValue(inlineGameAtom)?.id ?? null;
  const id = inWindow ?? inline;
  // Andere Seite: Das Fenster gehört zu dieser hier
  useEffect(() => () => openWindow(null), [openWindow]);
  if (!id) return null;
  return (
    <>
      <GameClock id={id} />
      {inWindow && (
        <Suspense fallback={null}>
          <GameWindow id={inWindow} onOpen={openWindow} onClose={() => openWindow(null)} />
        </Suspense>
      )}
    </>
  );
}

/** Solange ein Spiel zu sehen ist: Züge des Computers anzeigen, danach die Uhr anhalten und Beendetes wegräumen */
function GameClock({ id }: { id: string }) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (pageOf(id)) return;
    const opened = import(".").then((m) => m.guestGames());
    let gone = false;
    let stop = () => {};
    opened
      .then((games) => {
        if (!gone) stop = games.onChange((changed) => changed === id && queryClient.invalidateQueries({ queryKey: [GAME_KEY, id] }));
      })
      .catch(() => undefined);
    return () => {
      gone = true;
      stop();
      // Bretter schicken beim Schließen noch gesammelte Züge, darum erst danach aufräumen
      window.setTimeout(() => {
        opened
          .then((games) => games.close(id))
          .then(() => {
            queryClient.removeQueries({ queryKey: [GAME_KEY, id] });
            queryClient.invalidateQueries({ queryKey: [MY_GAMES_KEY] });
          })
          .catch(() => undefined);
      }, 300);
    };
  }, [id, queryClient]);
  return null;
}
