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
}

export interface IPageNote extends IGuestNote {
  visibility: NoteVisibility;
  createdAt: string;
  updatedAt: string;
  isOwn: boolean;
  canDelete: boolean;
  creator: { id: string; name: string | null; avatarUrl: string | null };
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

/** Muss zum "invalidate"-Ereignis des Servers passen (page-notes.service.ts). */
export const pageNotesKey = (pageId: string) => ["lt4-page-notes", pageId];

export function usePageNotes(pageId: string | undefined) {
  return useQuery({
    queryKey: pageNotesKey(pageId ?? ""),
    queryFn: async () => (await api.post<IPageNotes>("/page-notes", { pageId })).data,
    enabled: !!pageId,
    retry: false,
  });
}

export function useGuestNotes(pageId: string, spaceSlug?: string) {
  return useQuery({
    queryKey: ["lt4-guest-notes", pageId, spaceSlug],
    queryFn: async () =>
      (await api.post<{ items: IGuestNote[] }>("/page-notes/guest", { pageId, spaceSlug })).data,
    retry: false,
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
