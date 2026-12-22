// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { IGame } from "./games-service";

export interface BoardProps {
  /** Sicht der eigenen Person auf den Spielstand (view() der Regel-Datei auf dem Server) */
  view: any;
  game: IGame;
  /** eigener Platz, null = nur zuschauen */
  seat: number | null;
  myTurn: boolean;
  busy: boolean;
  move: (m: object) => void;
  nameOf: (seat: number) => string;
  /** Uhrzeit des Servers minus eigene Uhr in ms */
  clockOffset: number;
}
