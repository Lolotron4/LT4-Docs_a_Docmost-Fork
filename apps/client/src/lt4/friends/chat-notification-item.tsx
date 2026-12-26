// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Eintrag im Reiter "Chat" der Glocke: neue Nachrichten und Freundschaftsanfragen.
import { Avatar, Group, Text, UnstyledButton } from "@mantine/core";
import { IconPointFilled, IconUsersGroup } from "@tabler/icons-react";
import { Trans, useTranslation } from "react-i18next";
import { CustomAvatar } from "@/components/ui/custom-avatar";
import { INotification } from "@/features/notification/types/notification.types";
import { useMarkReadMutation } from "@/features/notification/queries/notification-query";
import { formatRelativeTime } from "@/features/notification/notification.utils";
import notificationClasses from "@/features/notification/notification.module.css";
import { useSetAtom } from "jotai";
import { gameInfo } from "../games/catalog";
import { openGameAtom } from "../games/games-service";
import { useConversations } from "./friends-service";
import { previewText } from "./friends-panel";
import { useOpenChat } from "./use-open-chat";

export function isChatNotification(n: INotification) {
  return (
    n.type === "lt4.chat_message" ||
    n.type === "lt4.call" ||
    n.type === "lt4.game_turn" ||
    n.type === "lt4.game_invite" ||
    n.type === "lt4.friend_request" ||
    n.type === "lt4.friend_accepted"
  );
}

/** Bei Chat-Nachrichten zählt die Zeit der letzten Nachricht, nicht der ersten. */
export function withChatTime(n: INotification): INotification {
  const lastAt = n.type === "lt4.chat_message" ? n.data?.lastAt : null;
  return typeof lastAt === "string" ? { ...n, createdAt: lastAt } : n;
}

export function ChatNotificationItem({
  notification: n,
  onNavigate,
}: {
  notification: INotification;
  onNavigate: () => void;
}) {
  const { t } = useTranslation();
  const markRead = useMarkReadMutation();
  const openChat = useOpenChat();
  const openGame = useSetAtom(openGameAtom);
  const isInvite = n.type === "lt4.game_invite";
  const isGame = isInvite || n.type === "lt4.game_turn";
  const isMessage = n.type === "lt4.chat_message";
  const isCall = n.type === "lt4.call";
  const { data: conversations } = useConversations(isMessage);
  const isUnread = !n.readAt;
  const conversationId =
    typeof n.data?.conversationId === "string" ? n.data.conversationId : null;
  const isGroup = n.data?.conversationKind === "group";
  const count = Number(n.data?.count) || 1;
  const conversation = conversations?.items.find((c) => c.id === conversationId);
  const last = isUnread ? conversation?.lastMessage : null;
  const name = n.actor?.name ?? t("Former member");

  const messageKey = isInvite
    ? "<bold>{{name}}</bold> invites you to <bold>{{game}}</bold>"
    : isGame
    ? "It is your turn in <bold>{{game}}</bold>"
    : isCall
    ? n.data?.missed || Date.now() - new Date(n.createdAt).getTime() > 60_000
      ? "Missed call from <bold>{{name}}</bold>"
      : "<bold>{{name}}</bold> is calling you"
    : n.type === "lt4.friend_request"
      ? "<bold>{{name}}</bold> wants to be your friend"
      : n.type === "lt4.friend_accepted"
        ? "<bold>{{name}}</bold> accepted your friend request"
        : isGroup
          ? count > 1
            ? "{{n}} new messages in <bold>{{group}}</bold>"
            : "<bold>{{name}}</bold> wrote in <bold>{{group}}</bold>"
          : count > 1
            ? "<bold>{{name}}</bold> sent you {{n}} messages"
            : "<bold>{{name}}</bold> sent you a message";

  const open = () => {
    if (isUnread) markRead.mutate([n.id]);
    onNavigate();
    if (isGame) return openGame(String(n.data?.gameId));
    void openChat(isMessage || isCall ? conversationId : null);
  };

  return (
    <UnstyledButton onClick={open} w="100%" className={notificationClasses.notificationItem}>
      <Group wrap="nowrap" align="flex-start" gap="sm">
        {isGame ? (
          <Avatar size="sm" radius="xl">
            {gameInfo(String(n.data?.game))?.icon ?? "🎮"}
          </Avatar>
        ) : isGroup ? (
          <Avatar size="sm" color="blue" radius="xl">
            <IconUsersGroup size={14} />
          </Avatar>
        ) : (
          <CustomAvatar avatarUrl={n.actor?.avatarUrl ?? undefined} name={name} size="sm" />
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <Text size="sm" lineClamp={2}>
            <Trans
              i18nKey={messageKey}
              values={{
                name,
                n: count,
                game: t(gameInfo(String(n.data?.game))?.name ?? "Game"),
                group: conversation?.name ?? n.data?.conversationName ?? t("Group"),
              }}
              components={{ bold: <Text span fw={600} /> }}
            />
          </Text>
          {last && last.kind !== "system" && (
            <Text size="xs" c="dimmed" lineClamp={1} mt={2}>
              {isGroup && last.senderName ? `${last.senderName}: ` : ""}
              {previewText(t, last.kind, last.body)}
            </Text>
          )}
        </div>
        <Group gap={4} wrap="nowrap" align="center" style={{ flexShrink: 0 }}>
          <Text size="xs" c="dimmed" style={{ whiteSpace: "nowrap" }}>
            {formatRelativeTime(n.createdAt)}
          </Text>
          {isUnread && (
            <IconPointFilled size={12} color="var(--mantine-color-blue-filled)" />
          )}
        </Group>
      </Group>
    </UnstyledButton>
  );
}
