// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Globaler Einstieg in "Dateien umwandeln": jede Stelle (Editor, Datei-Manager,
// Chat ...) ruft openConvert() auf, der Dialog hängt einmal im Layout.
import { atom, getDefaultStore } from "jotai";
import type { ConvertResultFile, ConvertTarget } from "./convert-types";

export interface ConvertSourceRef {
  /** Datei-URL wie im Editor (/api/files/<id>/<name>) */
  url: string;
  name?: string;
  mime?: string;
}

export interface ConvertRequest {
  /** Bereits geladene Dateien */
  files?: File[];
  /** Dateien, die erst noch vom Server geladen werden */
  sources?: ConvertSourceRef[];
  /** Vorgewähltes Ziel */
  target?: ConvertTarget;
  /** Ergebnisse in die Seite einfügen (nur mit Schreibrecht) */
  onInsert?: (results: ConvertResultFile[]) => Promise<void>;
  /** Weitere Dateien aus der Seite holen (z. B. alle Bilder für Bilder -> PDF) */
  collectMore?: { label: string; load: () => ConvertSourceRef[] };
}

export const convertRequestAtom = atom<{ request: ConvertRequest | null }>({ request: null });

export function openConvert(request: ConvertRequest) {
  getDefaultStore().set(convertRequestAtom, { request: { ...request } });
}
