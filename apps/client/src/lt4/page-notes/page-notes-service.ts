// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import api from "@/lib/api-client";

export type NoteVisibility = "private" | "space" | "public";
export const NOTE_COLORS = ["yellow", "green", "blue", "pink", "purple", "gray"] as const;
export type NoteColor = (typeof NOTE_COLORS)[number];
export const NOTE_MAX_LENGTH = 4000;

export interface INotePosition {
  /** Block, an dem der Zettel hängt; null = Anfang des Inhalts */
  anchorId: string | null;
  /** Anteil der Textbreite (0 = links, 1 = rechts, größer = Seitenrand) */
  x: number;
  /** Pixel ab Oberkante des Blocks */
  y: number;
  /** Höhe auf der ganzen Seite, falls der Block gelöscht wurde */
  top: number;
}

/** Was auch Gäste sehen */
export interface IGuestNote {
  id: string;
  color: NoteColor;
  text: string;
  position: INotePosition | null;
  /** Nur mit erweitertem Zugriff (lt4/guest-write) */
  isOwn?: boolean;
  guestName?: string | null;
}

export interface IPageNote extends IGuestNote {
  visibility: NoteVisibility;
  createdAt: string;
  updatedAt: string;
  isOwn: boolean;
  canDelete: boolean;
  /** Von einem Gast mit erweitertem Zugriff geschrieben, ohne Konto */
  isGuest: boolean;
  creator: { id: string | null; name: string | null; avatarUrl: string | null };
}

export interface IPageNotes {
  allowed: Record<NoteVisibility, boolean>;
  items: IPageNote[];
}

export interface INoteInput {
  text: string;
  color: NoteColor;
  visibility: NoteVisibility;
  position?: INotePosition | null;
}

/**
 * Beim Öffnen der Seite, beim Zurückkehren ins Fenster und nach einer
 * Verbindungspause immer frisch laden (die App-Vorgabe wäre: nie).
 */
const LIVE = {
  staleTime: 0,
  refetchOnMount: "always",
  refetchOnWindowFocus: "always",
  refetchOnReconnect: "always",
  retry: false,
} as const;

/** Normal meldet der Server Änderungen sofort; das hier fängt verpasste Meldungen auf. */
const FALLBACK_REFRESH_MS = 30_000;
/** Gäste haben keine Live-Verbindung. Läuft nur, solange der Tab sichtbar ist. */
const GUEST_REFRESH_MS = 10_000;

/** Muss zum "invalidate"-Ereignis des Servers passen (page-notes.service.ts). */
export const pageNotesKey = (pageId: string) => ["lt4-page-notes", pageId];

export function usePageNotes(pageId: string | undefined) {
  return useQuery({
    queryKey: pageNotesKey(pageId ?? ""),
    queryFn: async () => (await api.post<IPageNotes>("/page-notes", { pageId })).data,
    enabled: !!pageId,
    ...LIVE,
    refetchInterval: FALLBACK_REFRESH_MS,
  });
}

export function useGuestNotes(pageId: string, spaceSlug?: string) {
  return useQuery({
    queryKey: ["lt4-guest-notes", pageId, spaceSlug],
    queryFn: async () =>
      (await api.post<{ items: IGuestNote[] }>("/page-notes/guest", { pageId, spaceSlug })).data,
    ...LIVE,
    refetchInterval: GUEST_REFRESH_MS,
  });
}

function useNoteError() {
  const { t } = useTranslation();
  return (err: any) => {
    const message = err?.response?.data?.message;
    notifications.show({
      color: "red",
      message:
        err?.response?.status === 403
          ? t("You are not allowed to do this with notes here.")
          : message === "Too many notes on this page"
            ? t("You already have 100 notes on this page.")
            : t("The note could not be saved."),
    });
  };
}

export function useCreateNote(pageId: string) {
  const client = useQueryClient();
  const onError = useNoteError();
  return useMutation({
    mutationFn: async (input: INoteInput) =>
      (await api.post<{ id: string }>("/page-notes/create", { pageId, ...input })).data,
    onSuccess: () => client.invalidateQueries({ queryKey: pageNotesKey(pageId) }),
    onError,
  });
}

export function useUpdateNote(pageId: string) {
  const client = useQueryClient();
  const onError = useNoteError();
  const key = pageNotesKey(pageId);
  return useMutation({
    mutationFn: async (input: { noteId: string } & Partial<INoteInput>) =>
      api.post("/page-notes/update", input),
    // Sofort anzeigen, sonst springt ein verschobener Zettel kurz zurück
    onMutate: async ({ noteId, ...changes }) => {
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<IPageNotes>(key);
      if (previous) {
        client.setQueryData<IPageNotes>(key, {
          ...previous,
          items: previous.items.map((n) => (n.id === noteId ? { ...n, ...changes } : n)),
        });
      }
      return { previous };
    },
    onError: (err, _input, context) => {
      if (context?.previous) client.setQueryData(key, context.previous);
      onError(err);
    },
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  });
}

export function useDeleteNote(pageId: string) {
  const client = useQueryClient();
  const onError = useNoteError();
  return useMutation({
    mutationFn: async (noteId: string) => api.post("/page-notes/delete", { noteId }),
    onSuccess: () => client.invalidateQueries({ queryKey: pageNotesKey(pageId) }),
    onError,
  });
}
