// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Bearbeitungssperren (Editor-Timeouts) gegen Trolle.
import { atom } from "jotai";
import api from "@/lib/api-client";

export const EDIT_TIMEOUTS_KEY = "lt4-edit-timeouts";
export const MY_EDIT_TIMEOUTS_KEY = "lt4-edit-timeouts-me";

/**
 * Zählt hoch, sobald sich die eigenen Sperren ändern (z. B. aufgehoben).
 * Der Seiten-Editor hängt daran seinen Schlüssel und verbindet sich neu,
 * damit der Live-Editor wieder Schreibrecht bekommt.
 */
export const editTimeoutEpochAtom = atom(0);

export interface IMyEditTimeout {
  id: string;
  spaceId: string | null;
  spaceName: string | null;
  spaceSlug: string | null;
  endsAt: string | null;
  reason: string | null;
  blockComments: boolean;
  viaGroup: boolean;
}

export type EditTimeoutStatus = "active" | "expired" | "lifted";

export interface IEditTimeout {
  id: string;
  target:
    | { type: "user"; id: string; name: string | null; avatarUrl: string | null }
    | { type: "group"; id: string; name: string | null; memberCount: number };
  spaceId: string | null;
  spaceName: string | null;
  reason: string | null;
  blockComments: boolean;
  startsAt: string;
  endsAt: string | null;
  createdAt: string;
  liftedAt: string | null;
  liftedByName: string | null;
  createdBy: { id: string; name: string } | null;
  status: EditTimeoutStatus;
  canLift: boolean;
}

export interface ICreateEditTimeout {
  userId?: string | null;
  groupId?: string | null;
  spaceId?: string | null;
  minutes?: number | null;
  endsAt?: string | null;
  reason?: string | null;
  blockComments?: boolean;
}

export async function getMyEditTimeouts() {
  const req = await api.post<{ items: IMyEditTimeout[] }>("/lt4-edit-timeouts/me");
  return req.data;
}

export async function listEditTimeouts() {
  const req = await api.post<{ items: IEditTimeout[] }>("/lt4-edit-timeouts/list");
  return req.data;
}

export async function createEditTimeout(data: ICreateEditTimeout) {
  const req = await api.post<{ id: string }>("/lt4-edit-timeouts/create", data);
  return req.data;
}

export async function liftEditTimeout(id: string) {
  const req = await api.post<{ ok: boolean }>("/lt4-edit-timeouts/lift", { id });
  return req.data;
}

/** Vorgegebene Dauern in Minuten (0 = unbefristet, -1 = eigenes Ende). */
export const DURATION_PRESETS: { value: string; label: string; minutes: number }[] = [
  { value: "10", label: "10 minutes", minutes: 10 },
  { value: "30", label: "30 minutes", minutes: 30 },
  { value: "60", label: "1 hour", minutes: 60 },
  { value: "180", label: "3 hours", minutes: 180 },
  { value: "1440", label: "1 day", minutes: 1440 },
  { value: "4320", label: "3 days", minutes: 4320 },
  { value: "10080", label: "1 week", minutes: 10080 },
  { value: "custom", label: "Until a date", minutes: -1 },
  { value: "forever", label: "Until lifted", minutes: 0 },
];
