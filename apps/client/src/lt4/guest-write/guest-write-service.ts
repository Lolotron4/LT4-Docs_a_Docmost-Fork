// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Erweiterter Zugriff: Gäste geteilter Links schreiben mit Passwort Kommentare und Notizen.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import { atom } from "jotai";
import api from "@/lib/api-client";
import { errorMessage } from "@/lt4/share-guard/share-guard-service";
import type { INotePosition, NoteColor } from "@/lt4/page-notes/page-notes-service";

export const MIN_GUEST_PASSWORD_LENGTH = 6;
export const MAX_GUEST_PASSWORDS = 10;
export const GUEST_NAME_MAX = 40;
export const GUEST_COMMENT_MAX = 4000;
export const GUEST_SELECTION_MAX = 250;
/** Gäste haben keine Live-Verbindung. Läuft nur, solange der Tab sichtbar ist. */
const GUEST_REFRESH_MS = 10_000;

export interface GuestWriteSettings {
  enabled: boolean;
  passwords: { id: string; label: string; createdAt: string; lastUsedAt: string | null }[];
}

export interface GuestWriteSession {
  enabled: boolean;
  /** null = noch kein Passwort eingegeben */
  name: string | null;
}

export interface GuestComment {
  id: string;
  parentCommentId: string | null;
  author: string | null;
  isGuest: boolean;
  isOwn: boolean;
  text: string;
  selection: string | null;
  createdAt: string;
  editedAt: string | null;
  resolved: boolean;
}

/** Zitat für den nächsten Kommentar; request zählt hoch, damit das Feld den Fokus bekommt. */
export const guestQuoteAtom = atom<{ text: string; request: number }>({ text: "", request: 0 });

const post = async <T>(path: string, data: object) =>
  (await api.post<T>(`/lt4-guest-write/${path}`, data)).data;

// ---------------------------------------------------------------- Teilen-Dialog

export function useGuestWriteSettings(shareId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["lt4-guest-write", shareId],
    queryFn: () => post<GuestWriteSettings>("settings", { shareId }),
    enabled: !!shareId && enabled,
  });
}

function useSettingsMutation<T extends object>(shareId: string, path: string) {
  const client = useQueryClient();
  const { t } = useTranslation();
  const key = ["lt4-guest-write", shareId];
  return useMutation({
    mutationFn: (data: T) => post<GuestWriteSettings>(path, { shareId, ...data }),
    onSuccess: (settings) => client.setQueryData(key, settings),
    onError: (err) => {
      notifications.show({ color: "red", message: t(errorMessage(err) ?? "Error") });
      void client.invalidateQueries({ queryKey: key });
    },
  });
}

export const useSetGuestWrite = (shareId: string) =>
  useSettingsMutation<{ enabled: boolean }>(shareId, "update");
export const useAddGuestPassword = (shareId: string) =>
  useSettingsMutation<{ label?: string; password: string }>(shareId, "passwords/add");
export const useDeleteGuestPassword = (shareId: string) =>
  useSettingsMutation<{ passwordId: string; deleteContent: boolean }>(shareId, "passwords/delete");

// ---------------------------------------------------------------- Gäste

// Beginnt mit "share", damit das Entsperren des Links (ShareGate) auch das hier neu lädt
const sessionKey = (pageId: string) => ["share-guest-write", pageId];
const commentsKey = (pageId: string) => ["lt4-guest-comments", pageId];

export function useGuestSession(pageId: string) {
  return useQuery({
    queryKey: sessionKey(pageId),
    queryFn: () => post<GuestWriteSession>("guest/session", { pageId }),
    retry: false,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });
}

function useSessionMutation<T extends object | void>(pageId: string, path: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (data: T) => post<GuestWriteSession>(path, { pageId, ...data }),
    onSuccess: (session) => {
      client.setQueryData(sessionKey(pageId), session);
      void client.invalidateQueries({ queryKey: ["lt4-guest-notes", pageId] });
      if (!session.name) client.removeQueries({ queryKey: commentsKey(pageId) });
    },
  });
}

export const useGuestUnlock = (pageId: string) =>
  useSessionMutation<{ name: string; password: string }>(pageId, "guest/unlock");
export const useGuestLock = (pageId: string) => useSessionMutation<void>(pageId, "guest/lock");

export function useGuestComments(pageId: string, enabled: boolean) {
  return useQuery({
    queryKey: commentsKey(pageId),
    queryFn: () => post<{ items: GuestComment[] }>("guest/comments", { pageId }),
    enabled,
    retry: false,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    refetchInterval: GUEST_REFRESH_MS,
  });
}

/** Schreiben als Gast. Passwort inzwischen gelöscht: Zustand neu laden und Bescheid geben. */
function useGuestMutation<T extends object, R = unknown>(
  pageId: string,
  send: (data: T) => Promise<R>,
  refreshKey: string,
) {
  const client = useQueryClient();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: send,
    onSuccess: () => client.invalidateQueries({ queryKey: [refreshKey, pageId] }),
    onError: (err: any) => {
      const status = err?.response?.status;
      if (status === 403) void client.invalidateQueries({ queryKey: sessionKey(pageId) });
      notifications.show({
        color: "red",
        message:
          status === 403
            ? t("Your extended access has ended. Please enter a password again.")
            : status === 429
              ? t("Too many attempts. Please wait a minute.")
              : t(errorMessage(err) ?? "Error"),
      });
    },
  });
}

export const useCreateGuestComment = (pageId: string) =>
  useGuestMutation(
    pageId,
    (data: { text: string; parentCommentId?: string; selection?: string }) =>
      post("guest/comments/create", { pageId, ...data }),
    "lt4-guest-comments",
  );
export const useUpdateGuestComment = (pageId: string) =>
  useGuestMutation(
    pageId,
    (data: { commentId: string; text: string }) =>
      post("guest/comments/update", { pageId, ...data }),
    "lt4-guest-comments",
  );
export const useDeleteGuestComment = (pageId: string) =>
  useGuestMutation(
    pageId,
    (data: { commentId: string }) => post("guest/comments/delete", { pageId, ...data }),
    "lt4-guest-comments",
  );

interface GuestNoteInput {
  text: string;
  color: NoteColor;
  position: INotePosition;
}

const notePost = async <T>(path: string, data: object) =>
  (await api.post<T>(`/page-notes/guest/${path}`, data)).data;

export const useCreateGuestNote = (pageId: string) =>
  useGuestMutation(
    pageId,
    (data: GuestNoteInput) => notePost<{ id: string }>("create", { pageId, ...data }),
    "lt4-guest-notes",
  );
export const useUpdateGuestNote = (pageId: string) =>
  useGuestMutation(
    pageId,
    (data: { noteId: string } & Partial<GuestNoteInput>) =>
      notePost("update", { pageId, ...data }),
    "lt4-guest-notes",
  );
export const useDeleteGuestNote = (pageId: string) =>
  useGuestMutation(
    pageId,
    (data: { noteId: string }) => notePost("delete", { pageId, ...data }),
    "lt4-guest-notes",
  );
