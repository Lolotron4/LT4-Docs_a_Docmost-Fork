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
}

export interface IFriendRequest {
  userId: string;
  name: string | null;
  avatarUrl: string | null;
  createdAt: string;
}

export interface IFriendsOverview {
  friends: IFriend[];
  incoming: IFriendRequest[];
  outgoing: IFriendRequest[];
  hidden: boolean;
  canSeeAll: boolean;
  retentionDays: number;
}

export type Relation = "none" | "friend" | "incoming" | "outgoing";

export interface IPersonResult {
  userId: string;
  name: string | null;
  avatarUrl: string | null;
  relation: Relation;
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
  isFriend: boolean;
  isSelf: boolean;
}

export interface IChatMessage {
  id: string;
  senderId: string;
  recipientId: string;
  body: string;
  createdAt: string;
  readAt: string | null;
}

export const FRIENDS_SUMMARY_KEY = "lt4-friends-summary";
export const FRIENDS_OVERVIEW_KEY = "lt4-friends-overview";
export const FRIENDS_MONITOR_KEY = "lt4-friends-monitor";
export const FRIENDS_SEARCH_KEY = "lt4-friends-search";
export const CHAT_KEY = "lt4-chat";
export const MAX_MESSAGE_LENGTH = 2000;

const post = async <T>(url: string, body: object = {}) =>
  (await api.post<T>(`/lt4-friends/${url}`, body)).data;

export function useFriendsSummary() {
  const { can } = useUserRole();
  return useQuery({
    queryKey: [FRIENDS_SUMMARY_KEY],
    queryFn: () =>
      post<{ enabled: boolean; unread: number; incoming: number }>("summary"),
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

type ChatPage = { items: IChatMessage[]; hasMore: boolean };

export function useChatHistory(userId: string | null) {
  return useInfiniteQuery({
    queryKey: [CHAT_KEY, userId],
    queryFn: ({ pageParam }) =>
      post<ChatPage>("chat/history", {
        userId,
        before: pageParam || undefined,
      }),
    initialPageParam: "",
    // Seiten laufen rückwärts: die nächste Seite enthält ältere Nachrichten
    getNextPageParam: (last) =>
      last.hasMore && last.items.length ? last.items[0].id : undefined,
    enabled: !!userId,
  });
}

/** Alle geladenen Nachrichten eines Chats, älteste zuerst. */
export function flattenChat(data?: InfiniteData<ChatPage>): IChatMessage[] {
  if (!data) return [];
  const all: IChatMessage[] = [];
  for (let i = data.pages.length - 1; i >= 0; i--) all.push(...data.pages[i].items);
  const seen = new Set<string>();
  return all.filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)));
}

/** Fügt eine Nachricht in den Cache eines Chats ein (Socket oder eigenes Senden). */
export function addMessageToCache(
  queryClient: ReturnType<typeof useQueryClient>,
  otherId: string,
  message: IChatMessage,
) {
  queryClient.setQueryData<InfiniteData<ChatPage>>([CHAT_KEY, otherId], (old) => {
    if (!old) return old;
    if (old.pages.some((p) => p.items.some((m) => m.id === message.id))) return old;
    const [first, ...rest] = old.pages;
    return {
      ...old,
      pages: [{ ...first, items: [...first.items, message] }, ...rest],
    };
  });
}

export function removeMessageFromCache(
  queryClient: ReturnType<typeof useQueryClient>,
  otherId: string,
  id: string,
) {
  queryClient.setQueryData<InfiniteData<ChatPage>>([CHAT_KEY, otherId], (old) =>
    old
      ? {
          ...old,
          pages: old.pages.map((p) => ({
            ...p,
            items: p.items.filter((m) => m.id !== id),
          })),
        }
      : old,
  );
}

export function useSendMessage(userId: string) {
  const queryClient = useQueryClient();
  const onError = useErrorToast();
  return useMutation({
    mutationFn: (body: string) =>
      post<IChatMessage>("chat/send", { userId, body }),
    onSuccess: (message) => addMessageToCache(queryClient, userId, message),
    onError,
  });
}

export function useDeleteMessage(userId: string) {
  const queryClient = useQueryClient();
  const onError = useErrorToast();
  return useMutation({
    mutationFn: (id: string) => post("chat/delete", { id }),
    onSuccess: (_d, id) => removeMessageFromCache(queryClient, userId, id),
    onError,
  });
}

export async function markChatRead(userId: string) {
  return post("chat/read", { userId });
}
