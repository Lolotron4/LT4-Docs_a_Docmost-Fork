// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Spielfenster der App. Die Spieluhr läuft nur, solange es zu sehen ist: Wer es schließt, zu einer anderen App
// wechselt oder das Handy sperrt, macht später an derselben Stelle weiter.
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Button, Center, Modal, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useQueryClient } from "@tanstack/react-query";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { GAME_KEY, MY_GAMES_KEY, openGameAtom } from "../../../client/src/lt4/games/games-service";
import { localGames } from ".";
import { errorText } from "./friends";

const GameWindow = lazy(() => import("../../../client/src/lt4/games/game-window"));

export function GameHost() {
  const [id, setId] = useAtom(openGameAtom);
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [ready, setReady] = useState<string | null>(null);
  // Nach der Rückkehr zur App erst auf Knopfdruck weiter, sonst liefe die Schlange gleich in die Wand
  const [paused, setPaused] = useState<string | null>(null);
  const resume = useRef(() => {});

  useEffect(() => {
    if (!id) return;
    let gone = false;
    let stop = () => {};
    let waiting = false;
    const opened = localGames();
    const refresh = () => {
      queryClient.invalidateQueries({ queryKey: [GAME_KEY, id] });
      queryClient.invalidateQueries({ queryKey: [MY_GAMES_KEY] });
    };
    const show = async () => {
      try {
        const games = await opened;
        if (gone || document.hidden || waiting) return;
        await games.enter(id);
        if (gone) return games.close(id);
        setReady(id);
        refresh();
      } catch (e) {
        if (gone) return;
        notifications.show({ color: "red", message: t(errorText(e)) });
        setId(null);
      }
    };
    const visibility = async () => {
      if (!document.hidden) return show();
      const games = await opened;
      if (gone || !document.hidden) return;
      // Läuft eine Zeit, rechnet das Brett mit der alten Uhr weiter und muss danach neu starten. Alle anderen Bretter
      // bleiben stehen, damit etwa der Ball beim Steinbrecher nicht verloren geht.
      if (games.ticking(id)) {
        waiting = true;
        setPaused(id);
        setReady(null);
        queryClient.removeQueries({ queryKey: [GAME_KEY, id] });
      }
      games.leave(id);
      games.flush().catch(() => undefined);
    };
    resume.current = () => {
      waiting = false;
      setPaused(null);
      void show();
    };
    document.addEventListener("visibilitychange", visibility);
    opened.then((games) => !gone && (stop = games.onChange((changed) => changed === id && refresh()))).catch(() => undefined);
    void show();
    return () => {
      gone = true;
      stop();
      setReady(null);
      setPaused(null);
      document.removeEventListener("visibilitychange", visibility);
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
  }, [id, queryClient, setId, t]);

  if (id && paused === id) {
    return (
      <Modal opened onClose={() => setId(null)} title="Spiel angehalten" centered zIndex={350} size="sm">
        <Center>
          <Stack align="center" gap="md">
            <Text size="sm" ta="center">Die Zeit stand still, solange du weg warst.</Text>
            <Button data-autofocus onClick={() => resume.current()}>Weiterspielen</Button>
          </Stack>
        </Center>
      </Modal>
    );
  }
  if (!id || ready !== id) return null;
  return (
    <Suspense fallback={null}>
      <GameWindow id={id} onOpen={setId} onClose={() => setId(null)} />
    </Suspense>
  );
}
