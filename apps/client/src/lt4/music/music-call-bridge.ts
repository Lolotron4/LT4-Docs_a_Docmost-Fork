// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Verbindung vom Musik-Block zum Voice-Chat: Der Voice-Chat hinterlegt hier, wie
 * Titel für alle im Gespräch gestartet werden. So kennt der Block (auch in der
 * LT4-Docs-App) den Voice-Chat nicht; ohne Gespräch gibt es den Knopf nicht.
 */
import { useSyncExternalStore } from "react";
import type { MusicTrack } from "@docmost/editor-ext";

type Play = (tracks: MusicTrack[]) => void;

let current: Play | null = null;
const listeners = new Set<() => void>();

export function setCallMusicPlay(play: Play | null) {
  if (current === play) return;
  current = play;
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

/** null = gerade kein Gespräch, in dem Musik erlaubt ist */
export function useCallMusicPlay(): Play | null {
  return useSyncExternalStore(subscribe, () => current);
}
