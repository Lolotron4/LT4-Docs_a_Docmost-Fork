// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Schnittstelle zwischen dem Kompetenzraster und dem Speicherort der
// Einschätzungen: Web-App -> Server (/api/competence/*), Gastlink und
// Client-App -> nur dieses Gerät.
// Nur relative Importe: die Client-App bindet diese Dateien direkt ein.
import {
  type CompetenceEntry,
  type CompetenceRating,
  localDateString,
} from "@docmost/editor-ext";

export interface CompetenceState {
  /** Darf alle Einschätzungen sehen und selbst welche geben */
  canManage: boolean;
  /** false = Block steht noch nicht im gespeicherten Seiteninhalt */
  saved: boolean;
  ratings: CompetenceRating[];
}

export interface CompetenceBackend {
  /** Person, zu der die eigenen Einschätzungen gehören */
  userId: string;
  /** true = nur auf diesem Gerät gespeichert, ohne Lehrkraft */
  local: boolean;
  load(): Promise<CompetenceState>;
  save(entries: CompetenceEntry[]): Promise<Omit<CompetenceState, "canManage">>;
}

export const LOCAL_USER = "local";

export interface CompetenceStore {
  read(): string | null;
  write(value: string): void;
}

/** Einschätzungen auf dem Gerät; gleiche Regeln wie auf dem Server (ein Eintrag pro Tag). */
export function localCompetenceBackend(store: CompetenceStore): CompetenceBackend {
  const read = (): CompetenceRating[] => {
    try {
      const v = JSON.parse(store.read() || "[]");
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  };
  return {
    userId: LOCAL_USER,
    local: true,
    load: async () => ({ canManage: false, saved: true, ratings: read() }),
    save: async (entries) => {
      const date = localDateString();
      const rows = new Set(entries.map((e) => e.rowId));
      const ratings: CompetenceRating[] = [
        ...read().filter((r) => !(r.date === date && rows.has(r.rowId))),
        ...entries.map((e) => ({ ...e, userId: LOCAL_USER, kind: "self" as const, date })),
      ];
      store.write(JSON.stringify(ratings));
      return { saved: true, ratings };
    },
  };
}
