// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Live-Ereignisse für Freunde und Chat (über die bestehende WebSocket-Verbindung).
import { useEffect, useRef } from "react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { socketAtom } from "@/features/websocket/atoms/socket-atom";
import { userAtom } from "@/features/user/atoms/current-user-atom.ts";
import api from "@/lib/api-client";
import {
  addMessageToCache,
  CHAT_KEY,
  CONVERSATIONS_KEY,
  FRIENDS_MONITOR_KEY,
  FRIENDS_OVERVIEW_KEY,
  FRIENDS_SUMMARY_KEY,
  IChatMessage,
  IFriendsOverview,
  IPollData,
  markChatRead,
  removeMessageFromCache,
  setMemberReadInCache,
  updateGameInCache,
  updatePollInCache,
} from "./friends-service";
import { previewText } from "./friends-panel";
import { gameInfo } from "../games/catalog";
import { GAME_KEY, IGame, IGameState, inlineGameAtom, inviteToast, isShared, MY_GAMES_KEY, openGameAtom } from "../games/games-service";
import { activeChatAtom, friendsDrawerAtom } from "./friends-atoms";

type FriendsEvent =
  | { type: "presence"; userId: string; online: boolean; hidden?: boolean }
  | { type: "request" | "accepted"; userId: string; name: string | null }
  | { type: "changed" };

type ChatEvent = { conversationId: string } & (
  | {
      type: "message";
      message: IChatMessage;
      senderName: string | null;
      senderAvatarUrl: string | null;
      conversationKind: "direct" | "group";
      conversationName: string | null;
    }
  | { type: "read"; userId: string; at: string }
  | { type: "deleted"; id: string }
  | { type: "poll"; id: string; poll: { votes: Record<string, string[]> }; data?: IPollData }
  | { type: "game"; id: string | null; game: IGame }
  | { type: "conversation" }
);

export function useFriendsSocket(enabled: boolean) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [socket] = useAtom(socketAtom);
  const me = useAtomValue(userAtom);
  const drawerOpen = useAtomValue(friendsDrawerAtom);
  const [activeChat, setActiveChat] = useAtom(activeChatAtom);
  const [openGame, setOpenGame] = useAtom(openGameAtom);
  const inlineGame = useAtomValue(inlineGameAtom)?.id ?? null;
  const state = useRef({ drawerOpen, activeChat, openGame, inlineGame });
  state.current = { drawerOpen, activeChat, openGame, inlineGame };
  /** Spiel -> war ich zuletzt am Zug? */
  const turns = useRef(new Map<string, boolean>());
  /** Einladungen ohne Chat, die schon gemeldet wurden */
  const invites = useRef(new Set<string>());
  const setOpen = useSetAtom(friendsDrawerAtom);

  useEffect(() => {
    if (!socket || !enabled || !me?.id) return;

    const refreshLists = () => {
      queryClient.invalidateQueries({ queryKey: [FRIENDS_OVERVIEW_KEY] });
      queryClient.invalidateQueries({ queryKey: [FRIENDS_SUMMARY_KEY] });
      queryClient.invalidateQueries({ queryKey: [CONVERSATIONS_KEY] });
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

    const refreshConversations = () => {
      queryClient.invalidateQueries({ queryKey: [CONVERSATIONS_KEY] });
      queryClient.invalidateQueries({ queryKey: [FRIENDS_SUMMARY_KEY] });
      queryClient.invalidateQueries({ queryKey: [FRIENDS_OVERVIEW_KEY] });
    };

    const onGame = (e: { conversationId: string; id: string | null; game: IGame }) => {
      const { game } = e;
      if (e.id) updateGameInCache(queryClient, e.conversationId, e.id, game);
      const cached = queryClient.getQueryData<IGameState>([GAME_KEY, game.id]);
      if (cached && cached.game.seq < game.seq) queryClient.invalidateQueries({ queryKey: [GAME_KEY, game.id] });
      queryClient.invalidateQueries({ queryKey: [MY_GAMES_KEY] });

      if (game.round) {
        // Ohne Chat gibt es keine Nachricht: Einladung selbst melden, einmal pro Spiel (Folgenummer 1 = gerade angelegt)
        queryClient.invalidateQueries({ queryKey: [FRIENDS_SUMMARY_KEY] });
        const toast = inviteToast(game.id);
        if (game.seq === 1 && game.createdBy !== me.id && !invites.current.has(game.id)) {
          invites.current.add(game.id);
          const info = gameInfo(game.game);
          notifications.show({
            id: toast,
            title: `${info?.icon ?? "🎮"} ${t(info?.name ?? "Game")}`,
            message: t("{{name}} invites you to a game", { name: game.seats.find((s) => s.userId === game.createdBy)?.name ?? "?" }),
            autoClose: 12_000,
            style: { cursor: "pointer" },
            onClick: () => {
              setOpenGame(game.id);
              notifications.hide(toast);
            },
          });
        } else if (game.status !== "open" || game.seats.some((s) => s.userId === me.id)) notifications.hide(toast);
      }

      const myTurn = game.active.some((i) => game.seats[i].userId === me.id && !game.seats[i].left);
      // Unbekannter Stand (z. B. nach dem Neuladen): nur bei Spielen mit einzelnen Zügen melden
      const before = turns.current.get(game.id) ?? game.active.length !== 1;
      turns.current.set(game.id, myTurn);
      const toast = `lt4-game-${game.id}`;
      if (!myTurn) return void notifications.hide(toast);
      // Gerade selbst gestartet oder allein: Das Fenster geht ohnehin auf
      if (game.seats.length === 1 || isShared(game) || (game.seq === 1 && game.createdBy === me.id)) return;
      if (before || ([state.current.openGame, state.current.inlineGame].includes(game.id) && document.visibilityState === "visible")) return;
      const info = gameInfo(game.game);
      notifications.show({
        id: toast,
        title: `${info?.icon ?? "🎮"} ${t(info?.name ?? "Game")}`,
        message: t("It is your turn"),
        autoClose: 8000,
        style: { cursor: "pointer" },
        onClick: () => {
          setOpenGame(game.id);
          notifications.hide(toast);
        },
      });
    };

    const onChat = (e: ChatEvent) => {
      const convId = e.conversationId;
      if (e.type === "message") {
        const m = e.message;
        addMessageToCache(queryClient, m);
        refreshConversations();
        if (m.senderId === me.id || m.kind === "system") return;
        const { drawerOpen, activeChat } = state.current;
        const visible =
          drawerOpen &&
          activeChat?.conversationId === convId &&
          document.visibilityState === "visible";
        if (visible) {
          markChatRead(convId).catch(() => undefined);
          return;
        }
        const isGroup = e.conversationKind === "group";
        const preview = previewText(t, m.kind, m.body);
        notifications.show({
          id: `lt4-chat-${convId}`,
          title: isGroup
            ? `${e.senderName ?? "?"} · ${e.conversationName ?? t("Group")}`
            : (e.senderName ?? t("New message")),
          message: (
            <Text size="sm" lineClamp={3} style={{ whiteSpace: "pre-wrap" }}>
              {preview}
            </Text>
          ),
          autoClose: 6000,
          style: { cursor: "pointer" },
          onClick: () => {
            setActiveChat({
              conversationId: convId,
              kind: isGroup ? "group" : "direct",
              name: isGroup ? e.conversationName : e.senderName,
              avatarUrl: isGroup ? null : e.senderAvatarUrl,
              otherUserId: isGroup ? null : m.senderId,
            });
            setOpen(true);
            notifications.hide(`lt4-chat-${convId}`);
          },
        });
      } else if (e.type === "read") {
        setMemberReadInCache(queryClient, convId, e.userId, e.at);
        if (e.userId === me.id) refreshConversations();
      } else if (e.type === "deleted") {
        removeMessageFromCache(queryClient, convId, e.id);
        refreshConversations();
      } else if (e.type === "poll") {
        updatePollInCache(queryClient, convId, e.id, e.poll, e.data);
      } else if (e.type === "game") {
        onGame(e);
      } else if (e.type === "conversation") {
        refreshConversations();
        queryClient
          .fetchQuery({
            queryKey: [CONVERSATIONS_KEY],
            queryFn: () => api.post("/lt4-friends/chat/conversations").then((r) => r.data),
          })
          .then((res: { items: { id: string }[] }) => {
            const { activeChat } = state.current;
            if (activeChat?.conversationId === convId && !res.items.some((c) => c.id === convId)) {
              // Aus der Gruppe entfernt oder Gruppe aufgelöst
              setActiveChat(null);
              queryClient.removeQueries({ queryKey: [CHAT_KEY, convId] });
            } else {
              queryClient.invalidateQueries({ queryKey: [CHAT_KEY, convId] });
            }
          })
          .catch(() => undefined);
      }
    };

    socket.on("lt4:friends", onFriends);
    socket.on("lt4:chat", onChat);
    return () => {
      socket.off("lt4:friends", onFriends);
      socket.off("lt4:chat", onChat);
    };
  }, [socket, enabled, me?.id, queryClient, t, setOpen, setActiveChat, setOpenGame]);

  // Bei Neuverbindung (z. B. nach Standby) Listen auffrischen
  useEffect(() => {
    if (!socket || !enabled) return;
    const onConnect = () => {
      queryClient.invalidateQueries({ queryKey: [FRIENDS_SUMMARY_KEY] });
      queryClient.invalidateQueries({ queryKey: [FRIENDS_OVERVIEW_KEY] });
      queryClient.invalidateQueries({ queryKey: [CHAT_KEY] });
      queryClient.invalidateQueries({ queryKey: [CONVERSATIONS_KEY] });
      queryClient.invalidateQueries({ queryKey: [GAME_KEY] });
      queryClient.invalidateQueries({ queryKey: [MY_GAMES_KEY] });
    };
    socket.on("connect", onConnect);
    return () => {
      socket.off("connect", onConnect);
    };
  }, [socket, enabled, queryClient]);

}
