// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Gemeinsame Typen der beiden Ansichten (2D/3D) für Werkzeuge und Zeiger. */
import type { RsCell, RsDir } from "@docmost/editor-ext";

export type RsCellPos = [number, number, number];
export type RsToolKind = "hand" | "place" | "erase" | "select" | "paste";
export type RsSelection = { a: RsCellPos; b: RsCellPos };
export type RsGhost = { pos: RsCellPos; cell: RsCell };
/** Was unter dem Mauszeiger gezeigt wird. `side` = Seite, an der der Block anliegt (nur 3D) */
export type RsCursor = { kind: RsToolKind; ghost: (p: RsCellPos, side?: RsDir) => RsGhost[] };

export interface RsPointerEvent {
  /** start/move/end = Strich mit gedrückter Taste, click = einzelner Klick */
  phase: "start" | "move" | "end" | "click";
  /** Feld, in das gebaut würde */
  pos: RsCellPos | null;
  /** Getroffener Block (3D: der angeklickte, sonst wie pos) */
  hit: RsCellPos | null;
  /** 3D: Richtung zur Fläche, an der gebaut wird */
  side?: RsDir;
}
