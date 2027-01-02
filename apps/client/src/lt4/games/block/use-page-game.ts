// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Gemeinsames Spiel eines Blocks: Stand holen und auf Neuigkeiten warten. Gäste haben keine Live-Verbindung, darum
// bleibt eine Anfrage offen, bis sich etwas tut (höchstens 20 Sekunden), dann kommt gleich die nächste.
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { GAME_KEY, type IGameState, type IPageGame, PAGE_GAME_KEY, type PageKey } from "../games-service";
import { pagePost } from "../transport";

/** Browser öffnen nur wenige Verbindungen zugleich: Weitere Blöcke fragen stattdessen alle paar Sekunden nach */
const MAX_OPEN = 3;
const POLL_MS = 8000;
let watching = 0;

const visible = () =>
  new Promise<void>((resolve) => {
    if (!document.hidden) return resolve();
    const check = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", check);
      resolve();
    };
    document.addEventListener("visibilitychange", check);
  });

export function usePageGame({ pageId, blockId }: PageKey, enabled = true) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: [PAGE_GAME_KEY, pageId, blockId], queryFn: () => pagePost<IPageGame>("state", { pageId, blockId }), enabled });
  const ready = enabled && !!query.data;
  useEffect(() => {
    if (!ready) return;
    const queryKey = [PAGE_GAME_KEY, pageId, blockId];
    let gone = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pause = 0;
    const sleep = (ms: number) => new Promise((resolve) => (timer = setTimeout(resolve, ms)));
    const loop = async () => {
      while (!gone) {
        await visible();
        const open = watching < MAX_OPEN;
        if (!open) await sleep(POLL_MS);
        if (gone) return;
        if (open) watching++;
        try {
          const known = queryClient.getQueryData<IPageGame>(queryKey)?.game;
          const res = await pagePost<IPageGame>(open ? "watch" : "state", { pageId, blockId, ...(open && known ? { id: known.id, seq: known.seq } : {}) });
          if (gone) return;
          pause = 0;
          const g = res.game;
          // Die Anfrage kann älter sein als der eigene Beitritt und kennt den eigenen Platz dann noch nicht
          queryClient.setQueryData<IPageGame>(queryKey, (old) => (g && old?.game?.id === g.id && old.game.seq >= g.seq ? { ...old, replace: res.replace } : res));
          const shown = g && queryClient.getQueryData<IGameState>([GAME_KEY, g.id]);
          if (shown && shown.game.seq < g.seq) queryClient.invalidateQueries({ queryKey: [GAME_KEY, g.id] });
          if (res.busy) pause = POLL_MS;
        } catch {
          pause = Math.min(60_000, Math.max(5000, pause * 2));
        } finally {
          if (open) watching--;
        }
        if (pause && !gone) await sleep(pause);
      }
    };
    void loop();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [ready, pageId, blockId, queryClient]);
  return query;
}
