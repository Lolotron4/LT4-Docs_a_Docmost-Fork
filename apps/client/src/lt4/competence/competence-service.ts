// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import api from "@/lib/api-client";
import type { CompetenceEntry, CompetenceRating } from "@docmost/editor-ext";
import type { CompetenceBackend, CompetenceState } from "./competence-types";

async function post<T>(url: string, body?: unknown): Promise<T> {
  const req = await api.post<T>(url, body);
  return req.data;
}

export interface CompetenceRef {
  pageId: string;
  competenceId: string;
}

export interface CompetencePerson {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export interface CompetenceOverview {
  people: CompetencePerson[];
  ratings: CompetenceRating[];
}

export const competenceOverviewKey = (ref: CompetenceRef) => [
  "lt4-competence-overview",
  ref.pageId,
  ref.competenceId,
];

/** Eigene Einschätzungen auf dem Server. */
export const serverCompetenceBackend = (ref: CompetenceRef, userId: string): CompetenceBackend => ({
  userId,
  local: false,
  load: () => post<CompetenceState>("/competence/state", ref),
  save: (entries) => post("/competence/save", { ...ref, entries }),
});

export const getCompetenceOverview = (ref: CompetenceRef) =>
  post<CompetenceOverview>("/competence/overview", ref);

export const rateCompetence = (ref: CompetenceRef, userId: string, entries: CompetenceEntry[]) =>
  post<{ ratings: CompetenceRating[] }>("/competence/rate", { ...ref, userId, entries });

export const notifyCompetence = (ref: CompetenceRef, userId: string) =>
  post<{ success: boolean }>("/competence/notify", { ...ref, userId });

export const resetCompetence = (ref: CompetenceRef, userId?: string) =>
  post<{ deleted: number }>("/competence/reset", { ...ref, ...(userId ? { userId } : {}) });
