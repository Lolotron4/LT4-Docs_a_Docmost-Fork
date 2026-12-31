// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Der Mini-Player des Musik-Players im Spielfenster. Er liegt im Fenster selbst, damit ihn auch Tab und
// Vorlesehilfen erreichen, und nimmt dem Spiel weder Tastatur noch Mausfokus weg.
import { useEffect, useState, useSyncExternalStore } from "react";
import { MantineThemeProvider } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { useSetAtom } from "jotai";
import { miniPlayerInGameAtom } from "../music/mini-player-place";
import { musicEngine } from "../music/music-engine";
import MusicMiniPlayer from "../music/music-mini-player";

/** Tooltips über dem Spielfenster (zIndex 350) */
const THEME = { components: { Tooltip: { defaultProps: { zIndex: 450 } } } };

const hasMusic = () => !!musicEngine.getSnapshot().source && !!musicEngine.getSnapshot().current;
export const useHasMusic = () => useSyncExternalStore(musicEngine.subscribe, hasMusic, hasMusic);

const isRunning = () => {
  const { playing, loading, current } = musicEngine.getSnapshot();
  return !!current && (playing || loading);
};
/** Läuft der Musik-Player? Kurze Lücken zwischen zwei Titeln zählen mit. */
export function useMusicRunning() {
  const running = useSyncExternalStore(musicEngine.subscribe, isRunning, isRunning);
  const [held, setHeld] = useState(running);
  useEffect(() => {
    if (running) return setHeld(true);
    const timer = window.setTimeout(() => setHeld(false), 2000);
    return () => window.clearTimeout(timer);
  }, [running]);
  return running || held;
}

/** Nach einem Klick gehören die Tasten wieder dem Spiel */
const releaseFocus = (e: React.PointerEvent) => {
  const box = e.currentTarget;
  const done = () => {
    window.removeEventListener("pointerup", done, true);
    window.removeEventListener("pointercancel", done, true);
    window.setTimeout(() => {
      if (box.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    });
  };
  window.addEventListener("pointerup", done, true);
  window.addEventListener("pointercancel", done, true);
};

export function GameMusicPlayer() {
  const setInGame = useSetAtom(miniPlayerInGameAtom);
  useEffect(() => {
    setInGame(true);
    return () => setInGame(false);
  }, [setInGame]);
  // Der ganze Player passt erst ab dieser Breite neben das Spielfenster, sonst ist er zuerst eingeklappt
  const beside = useMediaQuery("(min-width: 1912px)", undefined, { getInitialValueInEffect: false });
  const [chosen, setChosen] = useState<boolean | null>(null);
  const collapsed = chosen ?? (!beside || musicEngine.getSnapshot().collapsed);
  return (
    <MantineThemeProvider theme={THEME}>
      <div
        onPointerDown={releaseFocus}
        onKeyDown={(e) => {
          if (e.key !== "Escape") e.stopPropagation();
        }}
      >
        <MusicMiniPlayer inGame={{ collapsed, setCollapsed: setChosen }} />
      </div>
    </MantineThemeProvider>
  );
}
