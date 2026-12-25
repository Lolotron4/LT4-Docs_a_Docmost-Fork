// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Zeigt das Spielfenster, sobald ein Spiel geöffnet ist. Regeln und Bretter laden erst dann nach.
import { lazy, Suspense, useEffect } from "react";
import { useAtom } from "jotai";
import { useSearchParams } from "react-router-dom";
import { openGameAtom } from "./games-service";

const GameWindow = lazy(() => import("./game-window"));

export function GameHost() {
  const [id, setId] = useAtom(openGameAtom);
  // Aus einer Push-Meldung: /home?lt4game=<Spiel>
  const [params, setParams] = useSearchParams();
  const target = params.get("lt4game");
  useEffect(() => {
    if (!target) return;
    setParams(
      (prev) => {
        prev.delete("lt4game");
        return prev;
      },
      { replace: true },
    );
    setId(target);
  }, [target, setParams, setId]);
  if (!id) return null;
  return (
    <Suspense fallback={null}>
      <GameWindow id={id} onOpen={setId} onClose={() => setId(null)} />
    </Suspense>
  );
}
