// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Zuletzt gewählte Schachfiguren, gemerkt im Browser und Vorauswahl fürs nächste Spiel.
import { atomWithStorage, createJSONStorage } from "jotai/utils";

export interface ChessLooks {
  own?: string;
  /** Figuren des Computers */
  computer?: string;
  /** Figuren der zweiten Person am selben Gerät */
  guest?: string;
}
const KEY = "lt4ChessLooks";
export const chessLooksAtom = atomWithStorage<ChessLooks>(KEY, {}, createJSONStorage<ChessLooks>(() => localStorage), { getOnInit: true });

/** Stand aus dem Speicher, damit auch andere Tabs zählen. Unlesbares gilt als nichts gewählt. */
export function savedLooks(): ChessLooks {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    const text = (x: unknown) => (typeof x === "string" ? x : undefined);
    return { own: text(v?.own), computer: text(v?.computer), guest: text(v?.guest) };
  } catch {
    return {};
  }
}
