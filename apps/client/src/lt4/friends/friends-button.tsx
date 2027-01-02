// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Symbol "Freunde" in der Kopfzeile mit Zähler (ungelesene Nachrichten +
// Freundschaftsanfragen). Öffnet das Freunde-Menü als Seitenleiste.
import { Suspense, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { ActionIcon, Center, Drawer, Group, Indicator, Loader, Stack, Text, Tooltip } from "@mantine/core";
import { IconLock, IconUsers } from "@tabler/icons-react";
import { useAtom } from "jotai";
import { useQueryClient } from "@tanstack/react-query";
import { GAME_KEY, MY_GAMES_KEY } from "../games/games-service";
import { useTranslation } from "react-i18next";
import useUserRole from "@/hooks/use-user-role.tsx";
import { notifications } from "@mantine/notifications";
import {
  CHAT_KEY,
  CONVERSATIONS_KEY,
  errorText,
  FRIENDS_OVERVIEW_KEY,
  FRIENDS_SUMMARY_KEY,
  IChatFeatures,
  openDirectChat,
  useConversations,
  useFriendsOverview,
  useFriendsSummary,
} from "./friends-service";
import { activeChatAtom, friendsDrawerAtom } from "./friends-atoms";
import { useFriendsSocket } from "./use-friends-socket";
import type { ChatPerson } from "./friends-panel";
import { useOpenChat } from "./use-open-chat";
import { GameHost } from "../games/game-host";
import { useMyActiveExams } from "../exam/exam-watcher";
import classes from "./friends.module.css";
import { lazyWithPrefetch } from "@/lib/lazy-prefetch.ts";

// Liste und Chat erst laden, wenn das Menü aufgeht (die Kopfzeile steht auf jeder Seite)
const FriendsPanel = lazyWithPrefetch(() => import("./friends-panel").then((m) => ({ default: m.FriendsPanel })));
const ChatPanel = lazyWithPrefetch(() => import("./chat-panel").then((m) => ({ default: m.ChatPanel })));

const DEFAULT_FEATURES: IChatFeatures = {
  retentionDays: 30,
  fileRetentionDays: 30,
  filesEnabled: false,
  maxFileSizeMb: 10,
  voiceEnabled: false,
  pollsEnabled: false,
  stickersEnabled: false,
  groupsEnabled: false,
  callsEnabled: false,
  callMaxParticipants: 8,
  gifEnabled: false,
  gamesEnabled: false,
  disabledGames: [],
};

export function FriendsButton() {
  const { t } = useTranslation();
  const { can } = useUserRole();
  const enabled = can("friends");
  const [opened, setOpened] = useAtom(friendsDrawerAtom);
  const [chat, setChat] = useAtom(activeChatAtom);
  // Während der eigenen Prüfung gesperrt (der Server lehnt dann auch alles ab)
  const { data: exams } = useMyActiveExams();
  const locked = !!exams?.exams.some((e) => e.lockChat);
  const { data: summary } = useFriendsSummary();
  const overview = useFriendsOverview(enabled && opened);
  const conversations = useConversations(enabled && opened && !locked);
  useFriendsSocket(enabled);

  // Nach der Prüfung nachladen, was inzwischen kam
  const queryClient = useQueryClient();
  const wasLocked = useRef(false);
  useEffect(() => {
    if (wasLocked.current && !locked) {
      for (const key of [FRIENDS_SUMMARY_KEY, FRIENDS_OVERVIEW_KEY, CONVERSATIONS_KEY, CHAT_KEY, GAME_KEY, MY_GAMES_KEY]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      void import("./call-engine").then((m) => m.callEngine.refresh());
    }
    wasLocked.current = locked;
  }, [locked, queryClient]);

  // Aus einer Push-Meldung: /home?lt4chat=<Unterhaltung> oder ?lt4chat=friends
  const openChat = useOpenChat();
  const [params, setParams] = useSearchParams();
  const target = params.get("lt4chat");
  useEffect(() => {
    if (!target || !enabled) return;
    setParams(
      (prev) => {
        prev.delete("lt4chat");
        return prev;
      },
      { replace: true },
    );
    void openChat(target === "friends" ? null : target);
  }, [target, enabled, setParams, openChat]);

  if (!enabled) return null;

  const count = (summary?.unread ?? 0) + (summary?.incoming ?? 0) + (summary?.gameInvites ?? 0);
  const friend = chat?.otherUserId
    ? overview.data?.friends.find((f) => f.userId === chat.otherUserId)
    : undefined;
  const features: IChatFeatures = overview.data?.chat ?? DEFAULT_FEATURES;
  const unread = chat
    ? (conversations.data?.items.find((c) => c.id === chat.conversationId)?.unread ?? 0)
    : 0;

  const openPerson = async (p: ChatPerson) => {
    try {
      const { conversationId } = await openDirectChat(p.userId);
      setChat({
        conversationId,
        kind: "direct",
        name: p.name,
        avatarUrl: p.avatarUrl,
        otherUserId: p.userId,
      });
    } catch (err) {
      notifications.show({ color: "red", message: t(errorText(err)) });
    }
  };

  return (
    <>
      <Tooltip label={t("Friends")} withArrow>
        <ActionIcon
          variant="subtle"
          color="dark"
          size="sm"
          aria-label={
            count ? t("Friends ({{count}} new)", { count }) : t("Friends")
          }
          aria-haspopup="dialog"
          aria-expanded={opened}
          onClick={() => setOpened((o) => !o)}
        >
          <Indicator
            offset={5}
            color="red"
            withBorder
            disabled={count === 0}
          >
            <IconUsers size={20} />
          </Indicator>
        </ActionIcon>
      </Tooltip>

      <Drawer
        opened={opened}
        onClose={() => setOpened(false)}
        position="right"
        size={420}
        title={
          <Group gap="xs">
            <IconUsers size={18} />
            <Text fw={600}>{t("Friends")}</Text>
          </Group>
        }
        // Escape in einem Fenster über dem Menü (Notiz, Umfrage, Link) schließt nur dieses Fenster
        closeOnEscape={false}
        onKeyDown={(e) => {
          if (e.key === "Escape" && e.currentTarget.contains(e.target as Node)) setOpened(false);
        }}
        classNames={{ body: classes.body }}
        styles={{ content: { display: "flex", flexDirection: "column" } }}
      >
        <Suspense
          fallback={
            <Center py="xl">
              <Loader size="sm" />
            </Center>
          }
        >
          {locked ? (
            <Stack align="center" gap="xs" p="xl">
              <IconLock size={32} />
              <Text fw={600} ta="center">
                {t("Locked during your exam")}
              </Text>
              <Text size="sm" c="dimmed" ta="center">
                {t("Chat, calls and games are available again when you have submitted or the time is up. New messages are kept until then.")}
              </Text>
            </Stack>
          ) : chat ? (
            <ChatPanel
              key={chat.conversationId}
              chat={chat}
              friend={friend}
              friends={overview.data?.friends ?? []}
              features={features}
              note={(chat.otherUserId && overview.data?.notes[chat.otherUserId]) || ""}
              unread={unread}
              onBack={() => setChat(null)}
            />
          ) : (
            <FriendsPanel
              overview={overview.data}
              loading={overview.isLoading}
              onOpenChat={openPerson}
              onOpenConversation={(c) =>
                setChat({
                  conversationId: c.id,
                  kind: c.kind,
                  name: c.name,
                  avatarUrl: c.avatarUrl,
                  otherUserId: c.otherUserId,
                })
              }
            />
          )}
        </Suspense>
      </Drawer>
      {!locked && <GameHost />}
    </>
  );
}
