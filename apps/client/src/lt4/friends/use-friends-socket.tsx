// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Live-Ereignisse für Freunde und Chat (über die bestehende WebSocket-Verbindung).
import { useEffect, useRef } from "react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { InfiniteData, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { socketAtom } from "@/features/websocket/atoms/socket-atom";
import { userAtom } from "@/features/user/atoms/current-user-atom.ts";
import {
  addMessageToCache,
  CHAT_KEY,
  FRIENDS_MONITOR_KEY,
  FRIENDS_OVERVIEW_KEY,
  FRIENDS_SUMMARY_KEY,
  IChatMessage,
  IFriendsOverview,
  markChatRead,
  removeMessageFromCache,
} from "./friends-service";
import { activeChatAtom, friendsDrawerAtom } from "./friends-atoms";

type FriendsEvent =
  | { type: "presence"; userId: string; online: boolean; hidden?: boolean }
  | { type: "request" | "accepted"; userId: string; name: string | null }
  | { type: "changed" };

type ChatEvent =
  | {
      type: "message";
      message: IChatMessage;
      senderName: string | null;
      senderAvatarUrl: string | null;
    }
  | { type: "read"; readerId: string; otherId: string }
  | { type: "deleted"; id: string; senderId: string; recipientId: string };

export function useFriendsSocket(enabled: boolean) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [socket] = useAtom(socketAtom);
  const me = useAtomValue(userAtom);
  const drawerOpen = useAtomValue(friendsDrawerAtom);
  const [activeChat, setActiveChat] = useAtom(activeChatAtom);
  const state = useRef({ drawerOpen, activeChat });
  state.current = { drawerOpen, activeChat };
  const setOpen = useSetAtom(friendsDrawerAtom);

  useEffect(() => {
    if (!socket || !enabled || !me?.id) return;

    const refreshLists = () => {
      queryClient.invalidateQueries({ queryKey: [FRIENDS_OVERVIEW_KEY] });
      queryClient.invalidateQueries({ queryKey: [FRIENDS_SUMMARY_KEY] });
    };

    const onFriends = (e: FriendsEvent) => {
      if (e.type === "presence") {
        // Liste direkt anpassen, ohne neu zu laden
        queryClient.setQueryData<IFriendsOverview>([FRIENDS_OVERVIEW_KEY], (old) =>
          old
            ? {
                ...old,
                friends: old.friends.map((f) =>
                  f.userId === e.userId
                    ? {
                        ...f,
                        online: e.online,
                        lastActiveAt: e.hidden
                          ? null
                          : e.online
                            ? f.lastActiveAt
                            : new Date().toISOString(),
                      }
                    : f,
                ),
              }
            : old,
        );
        queryClient.invalidateQueries({ queryKey: [FRIENDS_MONITOR_KEY] });
        return;
      }
      refreshLists();
      queryClient.invalidateQueries({ queryKey: [FRIENDS_MONITOR_KEY] });
      if (e.type === "request") {
        notifications.show({
          title: t("Friend request"),
          message: t("{{name}} wants to be your friend.", { name: e.name ?? "?" }),
          onClick: () => setOpen(true),
          style: { cursor: "pointer" },
        });
      } else if (e.type === "accepted") {
        notifications.show({
          color: "green",
          title: t("Friend request accepted"),
          message: t("{{name}} is now your friend.", { name: e.name ?? "?" }),
        });
      }
    };

    const onChat = (e: ChatEvent) => {
      if (e.type === "message") {
        const m = e.message;
        const mine = m.senderId === me.id;
        const otherId = mine ? m.recipientId : m.senderId;
        addMessageToCache(queryClient, otherId, m);
        if (mine) {
          refreshLists();
          return;
        }
        const { drawerOpen, activeChat } = state.current;
        const visible =
          drawerOpen && activeChat?.userId === otherId && document.visibilityState === "visible";
        if (visible) {
          markChatRead(otherId).catch(() => undefined);
          return;
        }
        refreshLists();
        notifications.show({
          id: `lt4-chat-${otherId}`,
          title: e.senderName ?? t("New message"),
          message: (
            <Text size="sm" lineClamp={3} style={{ whiteSpace: "pre-wrap" }}>
              {m.body}
            </Text>
          ),
          autoClose: 6000,
          style: { cursor: "pointer" },
          onClick: () => {
            setActiveChat({
              userId: otherId,
              name: e.senderName,
              avatarUrl: e.senderAvatarUrl,
            });
            setOpen(true);
            notifications.hide(`lt4-chat-${otherId}`);
          },
        });
      } else if (e.type === "read") {
        if (e.readerId === me.id) {
          refreshLists();
          return;
        }
        // Meine Nachrichten an diese Person als gelesen markieren
        const now = new Date().toISOString();
        queryClient.setQueryData<InfiniteData<{ items: IChatMessage[]; hasMore: boolean }>>(
          [CHAT_KEY, e.readerId],
          (old) =>
            old
              ? {
                  ...old,
                  pages: old.pages.map((p) => ({
                    ...p,
                    items: p.items.map((x) =>
                      x.senderId === me.id && !x.readAt ? { ...x, readAt: now } : x,
                    ),
                  })),
                }
              : old,
        );
      } else if (e.type === "deleted") {
        const otherId = e.senderId === me.id ? e.recipientId : e.senderId;
        removeMessageFromCache(queryClient, otherId, e.id);
        refreshLists();
      }
    };

    socket.on("lt4:friends", onFriends);
    socket.on("lt4:chat", onChat);
    return () => {
      socket.off("lt4:friends", onFriends);
      socket.off("lt4:chat", onChat);
    };
  }, [socket, enabled, me?.id, queryClient, t, setOpen, setActiveChat]);

  // Bei Neuverbindung (z. B. nach Standby) Listen auffrischen
  useEffect(() => {
    if (!socket || !enabled) return;
    const onConnect = () => {
      queryClient.invalidateQueries({ queryKey: [FRIENDS_SUMMARY_KEY] });
      queryClient.invalidateQueries({ queryKey: [FRIENDS_OVERVIEW_KEY] });
      queryClient.invalidateQueries({ queryKey: [CHAT_KEY] });
    };
    socket.on("connect", onConnect);
    return () => {
      socket.off("connect", onConnect);
    };
  }, [socket, enabled, queryClient]);

}
