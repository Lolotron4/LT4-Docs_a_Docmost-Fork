// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { atom } from "jotai";

/** Das Spielfenster zeigt den Mini-Player selbst, dann blendet sich der normale aus */
export const miniPlayerInGameAtom = atom(false);
