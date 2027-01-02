// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Freunde-Menü: Freunde, Online-Status, Online-Monitor und Chat.
import api from "@/lib/api-client";
import {
  InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import type { IGame } from "../games/games-service";
import useUserRole from "@/hooks/use-user-role.tsx";

export interface IFriend {
  userId: string;
  name: string | null;
  avatarUrl: string | null;
  online: boolean;
  lastActiveAt: string | null;
  unread: number;
  lastMessageAt: string | null;
  since: string | null;
  canBlock: boolean;
}

export interface IFriendRequest {
  userId: string;
  name: string | null;
  avatarUrl: string | null;
  createdAt: string;
}

export interface IChatFeatures {
  retentionDays: number;
  fileRetentionDays: number;
  filesEnabled: boolean;
  maxFileSizeMb: number;
  voiceEnabled: boolean;
  pollsEnabled: boolean;
  stickersEnabled: boolean;
  groupsEnabled: boolean;
  callsEnabled: boolean;
  callMaxParticipants: number;
  gifEnabled: boolean;
  gamesEnabled: boolean;
  /** abgeschaltete Mini-Games */
  disabledGames: string[];
}

export interface IFriendsOverview {
  friends: IFriend[];
  incoming: IFriendRequest[];
  outgoing: IFriendRequest[];
  /** eigene private Notizen (Personen-ID -> Text) */
  notes: Record<string, string>;
  hidden: boolean;
  canSeeAll: boolean;
  retentionDays: number;
  chat: IChatFeatures;
}

export type Relation = "none" | "friend" | "incoming" | "outgoing" | "blocked";
export type MessagePolicy = "everyone" | "fof" | "friends";
export type CallPolicy = "contacts" | "friends" | "nobody";

export interface IPersonResult {
  userId: string;
  name: string | null;
  avatarUrl: string | null;
  relation: Relation;
  canMessage: boolean;
  canBlock: boolean;
}

export interface IMonitorPerson {
  userId: string;
  name: string | null;
  avatarUrl: string | null;
  role: string | null;
  online: boolean;
  connections: number;
  lastActiveAt: string | null;
  hidden: boolean;
  relation: Relation;
  canRequest: boolean;
  canMessage: boolean;
  isSelf: boolean;
}

export type MessageKind = "text" | "gif" | "sticker" | "poll" | "file" | "voice" | "game" | "system";

export interface IPollData {
  question: string;
  options: { id: string; text: string }[];
  multiple: boolean;
  closed?: boolean;
}

export interface IChatMessage {
  id: string;
  conversationId: string;
  senderId: string | null;
  kind: MessageKind;
  body: string;
  data: any;
  createdAt: string;
  /** nur bei Umfragen: Stimmen pro Option (Personen-IDs) */
  poll?: { votes: Record<string, string[]> };
  /** nur bei Mini-Games: Kurzfassung des Spiels */
  game?: IGame | null;
}

export interface IChatMember {
  userId: string;
  role: "owner" | "member";
  name: string | null;
  avatarUrl: string | null;
  lastReadAt: string | null;
  joinedAt: string;
}

export interface IConversation {
  id: string;
  kind: "direct" | "group";
  name: string | null;
  avatarUrl: string | null;
  otherUserId: string | null;
  /** bei Einzelchats: Beziehung zur anderen Person */
  relation: Relation;
  canRequest: boolean;
  isOwner: boolean;
  memberCount: number;
  unread: number;
  lastMessageAt: string;
  lastMessage: {
    senderId: string | null;
    senderName: string | null;
    kind: MessageKind;
    body: string;
  } | null;
}

export interface IGif {
  id: string;
  title: string;
  url: string;
  width: number;
  height: number;
  previewUrl: string;
  previewWidth: number;
  previewHeight: number;
}

export const FRIENDS_SUMMARY_KEY = "lt4-friends-summary";
export const FRIENDS_OVERVIEW_KEY = "lt4-friends-overview";
export const FRIENDS_MONITOR_KEY = "lt4-friends-monitor";
export const FRIENDS_SEARCH_KEY = "lt4-friends-search";
export const CHAT_KEY = "lt4-chat";
export const CONVERSATIONS_KEY = "lt4-chat-conversations";
export const MAX_MESSAGE_LENGTH = 2000;

const post = async <T>(url: string, body: object = {}) =>
  (await api.post<T>(`/lt4-friends/${url}`, body)).data;

export function useFriendsSummary() {
  const { can } = useUserRole();
  return useQuery({
    queryKey: [FRIENDS_SUMMARY_KEY],
    queryFn: () =>
      post<{ enabled: boolean; unread: number; incoming: number; gameInvites: number }>("summary"),
    enabled: can("friends"),
    refetchInterval: 120_000,
    staleTime: 10_000,
  });
}

export function useFriendsOverview(enabled: boolean) {
  return useQuery({
    queryKey: [FRIENDS_OVERVIEW_KEY],
    queryFn: () => post<IFriendsOverview>("overview"),
    enabled,
    refetchInterval: enabled ? 30_000 : false,
  });
}

export function useOnlineMonitor(enabled: boolean) {
  return useQuery({
    queryKey: [FRIENDS_MONITOR_KEY],
    queryFn: () =>
      post<{ items: IMonitorPerson[]; online: number; total: number }>(
        "monitor",
      ),
    enabled,
    refetchInterval: enabled ? 15_000 : false,
  });
}

export function usePeopleSearch(query: string) {
  const q = query.trim();
  return useQuery({
    queryKey: [FRIENDS_SEARCH_KEY, q],
    queryFn: () => post<{ items: IPersonResult[] }>("search", { query: q }),
    enabled: q.length >= 2,
    staleTime: 5_000,
  });
}

function useInvalidateFriends() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: [FRIENDS_OVERVIEW_KEY] });
    queryClient.invalidateQueries({ queryKey: [FRIENDS_SUMMARY_KEY] });
    queryClient.invalidateQueries({ queryKey: [FRIENDS_SEARCH_KEY] });
    queryClient.invalidateQueries({ queryKey: [FRIENDS_MONITOR_KEY] });
    queryClient.invalidateQueries({ queryKey: [CONVERSATIONS_KEY] });
  };
}

function useErrorToast() {
  const { t } = useTranslation();
  return (err: any) =>
    notifications.show({
      color: "red",
      message: t(err?.response?.data?.message ?? "Something went wrong"),
    });
}

export function useFriendAction(
  action: "request" | "accept" | "remove",
) {
  const invalidate = useInvalidateFriends();
  const onError = useErrorToast();
  return useMutation({
    mutationFn: (userId: string) => post<{ relation: Relation }>(action, { userId }),
    onSuccess: invalidate,
    onError,
  });
}

export const PRIVACY_KEY = "lt4-friends-privacy";

export interface IPrivacy {
  messagePolicy: MessagePolicy;
  callPolicy: CallPolicy;
  confirmLinks: boolean;
  blocked: { userId: string; name: string | null; avatarUrl: string | null; createdAt: string }[];
}

export function usePrivacy(enabled = true) {
  return useQuery({
    queryKey: [PRIVACY_KEY],
    queryFn: () => post<IPrivacy>("privacy"),
    enabled,
    staleTime: 60_000,
  });
}

export function useSetMessagePolicy() {
  const queryClient = useQueryClient();
  const onError = useErrorToast();
  return useMutation({
    mutationFn: (messagePolicy: MessagePolicy) =>
      post<{ messagePolicy: MessagePolicy }>("privacy/policy", { messagePolicy }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [PRIVACY_KEY] }),
    onError,
  });
}

export function useSetCallPolicy() {
  const queryClient = useQueryClient();
  const onError = useErrorToast();
  return useMutation({
    mutationFn: (callPolicy: CallPolicy) =>
      post<{ callPolicy: CallPolicy }>("privacy/calls", { callPolicy }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [PRIVACY_KEY] }),
    onError,
  });
}

/** Vor dem Öffnen externer Links im Chat nachfragen? */
export function useSetConfirmLinks() {
  const queryClient = useQueryClient();
  const onError = useErrorToast();
  return useMutation({
    mutationFn: (confirmLinks: boolean) =>
      post<{ confirmLinks: boolean }>("privacy/links", { confirmLinks }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [PRIVACY_KEY] }),
    onError,
  });
}

/** Private Notiz speichern (leer = löschen). */
export function useSetNote() {
  const queryClient = useQueryClient();
  const onError = useErrorToast();
  return useMutation({
    mutationFn: (input: { userId: string; note: string }) => post<{ note: string }>("note", input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [FRIENDS_OVERVIEW_KEY] }),
    onError,
  });
}

/** Person blockieren oder Blockierung aufheben. */
export function useBlockAction(action: "block" | "unblock") {
  const invalidate = useInvalidateFriends();
  const queryClient = useQueryClient();
  const onError = useErrorToast();
  return useMutation({
    mutationFn: (userId: string) => post<{ blocked: boolean }>(action, { userId }),
    onSuccess: () => {
      invalidate();
      queryClient.invalidateQueries({ queryKey: [PRIVACY_KEY] });
    },
    onError,
  });
}

export function useSetHidden() {
  const invalidate = useInvalidateFriends();
  const onError = useErrorToast();
  return useMutation({
    mutationFn: (hidden: boolean) => post<{ hidden: boolean }>("hidden", { hidden }),
    onSuccess: invalidate,
    onError,
  });
}

// ---------------------------------------------------------------- Chat

type ChatPage = {
  items: IChatMessage[];
  hasMore: boolean;
  members?: IChatMember[];
  conversation?: { id: string; kind: "direct" | "group"; name: string | null; isOwner: boolean };
};

export function errorText(err: any): string {
  const m = err?.response?.data?.message ?? err?.message;
  return Array.isArray(m) ? m.join(", ") : String(m ?? "Something went wrong");
}

export function fetchConversations() {
  return post<{ items: IConversation[] }>("chat/conversations");
}

export function useConversations(enabled: boolean) {
  return useQuery({
    queryKey: [CONVERSATIONS_KEY],
    queryFn: fetchConversations,
    enabled,
    refetchInterval: enabled ? 60_000 : false,
  });
}

export async function openDirectChat(userId: string) {
  return post<{ conversationId: string }>("chat/direct", { userId });
}

export function useChatHistory(conversationId: string | null) {
  return useInfiniteQuery({
    queryKey: [CHAT_KEY, conversationId],
    queryFn: ({ pageParam }) =>
      post<ChatPage>("chat/history", {
        conversationId,
        before: pageParam || undefined,
      }),
    initialPageParam: "",
    // Seiten laufen rückwärts: die nächste Seite enthält ältere Nachrichten
    getNextPageParam: (last) =>
      last.hasMore && last.items.length ? last.items[0].id : undefined,
    enabled: !!conversationId,
  });
}

/** Alle geladenen Nachrichten einer Unterhaltung, älteste zuerst. */
export function flattenChat(data?: InfiniteData<ChatPage>): IChatMessage[] {
  if (!data) return [];
  const all: IChatMessage[] = [];
  for (let i = data.pages.length - 1; i >= 0; i--) all.push(...data.pages[i].items);
  const seen = new Set<string>();
  return all.filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)));
}

type QC = ReturnType<typeof useQueryClient>;

function updateChat(queryClient: QC, conversationId: string, fn: (p: ChatPage, i: number) => ChatPage) {
  queryClient.setQueryData<InfiniteData<ChatPage>>([CHAT_KEY, conversationId], (old) =>
    old ? { ...old, pages: old.pages.map(fn) } : old,
  );
}

/** Fügt eine Nachricht in den Cache ein (Socket oder eigenes Senden). */
export function addMessageToCache(queryClient: QC, message: IChatMessage) {
  updateChat(queryClient, message.conversationId, (p, i) => {
    if (i !== 0 || p.items.some((m) => m.id === message.id)) return p;
    return { ...p, items: [...p.items, message] };
  });
}

export function removeMessageFromCache(queryClient: QC, conversationId: string, id: string) {
  updateChat(queryClient, conversationId, (p) => ({ ...p, items: p.items.filter((m) => m.id !== id) }));
}

export function updatePollInCache(
  queryClient: QC,
  conversationId: string,
  id: string,
  poll: { votes: Record<string, string[]> },
  data?: IPollData,
) {
  updateChat(queryClient, conversationId, (p) => ({
    ...p,
    items: p.items.map((m) => (m.id === id ? { ...m, poll, data: data ?? m.data } : m)),
  }));
}

export function updateGameInCache(queryClient: QC, conversationId: string, id: string, game: IGame) {
  updateChat(queryClient, conversationId, (p) => ({
    ...p,
    items: p.items.map((m) => (m.id === id && !(m.game && m.game.seq > game.seq) ? { ...m, game } : m)),
  }));
}

export function setMemberReadInCache(queryClient: QC, conversationId: string, userId: string, at: string) {
  updateChat(queryClient, conversationId, (p) =>
    p.members
      ? { ...p, members: p.members.map((m) => (m.userId === userId ? { ...m, lastReadAt: at } : m)) }
      : p,
  );
}

export function useSendMessage(conversationId: string) {
  const queryClient = useQueryClient();
  const onError = useErrorToast();
  return useMutation({
    mutationFn: (input: { body?: string; kind?: "text" | "gif" | "sticker" | "poll"; stickerId?: string; gif?: any; poll?: any }) =>
      post<IChatMessage>("chat/send", { conversationId, ...input }),
    onSuccess: (message) => {
      addMessageToCache(queryClient, message);
      queryClient.invalidateQueries({ queryKey: [CONVERSATIONS_KEY] });
    },
    onError,
  });
}

export function useUploadChatFile(conversationId: string) {
  const queryClient = useQueryClient();
  const onError = useErrorToast();
  return useMutation({
    mutationFn: async (input: {
      file: Blob;
      fileName: string;
      kind: "file" | "voice";
      caption?: string;
      durationMs?: number;
    }) => {
      const fd = new FormData();
      fd.append("conversationId", conversationId);
      fd.append("kind", input.kind);
      if (input.caption) fd.append("caption", input.caption);
      if (input.durationMs) fd.append("durationMs", String(Math.round(input.durationMs)));
      fd.append("file", input.file, input.fileName);
      const res = await api.post<IChatMessage>("/lt4-friends/chat/upload", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      return res.data;
    },
    onSuccess: (message) => {
      addMessageToCache(queryClient, message);
      queryClient.invalidateQueries({ queryKey: [CONVERSATIONS_KEY] });
    },
    onError,
  });
}

export function useDeleteMessage(conversationId: string) {
  const queryClient = useQueryClient();
  const onError = useErrorToast();
  return useMutation({
    mutationFn: (id: string) => post("chat/delete", { id }),
    onSuccess: (_d, id) => removeMessageFromCache(queryClient, conversationId, id),
    onError,
  });
}

export function useVote(conversationId: string) {
  const queryClient = useQueryClient();
  const onError = useErrorToast();
  return useMutation({
    mutationFn: (input: { id: string; optionIds: string[] }) =>
      post<{ poll: { votes: Record<string, string[]> } }>("chat/poll/vote", input),
    onSuccess: (res, input) => updatePollInCache(queryClient, conversationId, input.id, res.poll),
    onError,
  });
}

export function useClosePoll() {
  const onError = useErrorToast();
  return useMutation({
    mutationFn: (id: string) => post("chat/poll/close", { id }),
    onError,
  });
}

export async function markChatRead(conversationId: string) {
  return post("chat/read", { conversationId });
}

export function chatFileUrl(fileId: string, download = false) {
  return `/api/lt4-friends/chat/file?id=${encodeURIComponent(fileId)}${download ? "&download=1" : ""}`;
}

export function gifMediaUrl(url: string) {
  return `/api/lt4-friends/gif/media?u=${encodeURIComponent(url)}`;
}

// ---------------------------------------------------------------- Links

export interface IPageLink {
  slugId: string;
  title: string | null;
  icon: string | null;
  spaceSlug: string;
  spaceName: string | null;
}

/** Interne Seite zu einem Link; null = fehlt oder kein Zugriff. */
export function usePageLink(pageId: string) {
  return useQuery({
    queryKey: ["lt4-chat-page-link", pageId],
    queryFn: async () =>
      (await post<{ items: Record<string, IPageLink | null> }>("chat/page-links", { ids: [pageId] }))
        .items[pageId] ?? null,
    staleTime: 60_000,
  });
}

export function useYoutubeInfo(id: string) {
  return useQuery({
    queryKey: ["lt4-chat-youtube", id],
    queryFn: () => post<{ title: string | null; author: string | null }>("chat/youtube", { id }),
    staleTime: Infinity,
    retry: false,
  });
}

export function youtubeThumbUrl(id: string) {
  return `/api/lt4-friends/chat/youtube/thumb?id=${encodeURIComponent(id)}`;
}

// -------------------------------------------------------------- Gruppen

export function useGroupAction<T extends object>(path: string) {
  const queryClient = useQueryClient();
  const onError = useErrorToast();
  return useMutation({
    mutationFn: (input: T) => post<any>(`chat/group/${path}`, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [CONVERSATIONS_KEY] });
      queryClient.invalidateQueries({ queryKey: [CHAT_KEY] });
    },
    onError,
  });
}

// ------------------------------------------------------------------ GIFs

export function useGifSearch(query: string, enabled: boolean) {
  const q = query.trim();
  return useQuery({
    queryKey: ["lt4-gif-search", q],
    queryFn: () => post<{ items: IGif[] }>("gif/search", { query: q }),
    enabled,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

const GIF_FAVORITES_KEY = "lt4-gif-favorites";

type FavoriteGif = Pick<IGif, "url" | "width" | "height" | "title"> & { previewUrl?: string };

/** Gleiche Kennung wie gifKey() in gif.service.ts. */
export function gifKey(url: string): string {
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean);
    if (/(^|\.)giphy\.com$/i.test(u.hostname) && parts.length >= 2) {
      return `giphy:${parts[parts.length - 2]}`;
    }
    return `${u.hostname}${u.pathname}`;
  } catch {
    return url;
  }
}

/** Eigene GIF-Favoriten; schlägt fehl, wenn GIFs ausgeschaltet sind. */
export function useGifFavorites() {
  const queryClient = useQueryClient();
  const onError = useErrorToast();
  const query = useQuery({
    queryKey: [GIF_FAVORITES_KEY],
    queryFn: () => post<{ items: IGif[] }>("gif/favorites"),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const set = useMutation({
    mutationFn: ({ gif, favorite }: { gif: FavoriteGif; favorite: boolean }) =>
      post("gif/favorites/set", {
        url: gif.url,
        previewUrl: gif.previewUrl,
        title: gif.title,
        width: gif.width,
        height: gif.height,
        favorite,
      }),
    onError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: [GIF_FAVORITES_KEY] }),
  });
  const items = query.data?.items ?? [];
  const isFavorite = (url: string) => {
    if (set.isPending && gifKey(set.variables.gif.url) === gifKey(url)) return set.variables.favorite;
    return items.some((g) => g.id === gifKey(url));
  };
  return {
    items,
    available: query.isSuccess,
    loading: query.isLoading,
    isFavorite,
    toggle: (gif: FavoriteGif) => set.mutate({ gif, favorite: !isFavorite(gif.url) }),
  };
}
