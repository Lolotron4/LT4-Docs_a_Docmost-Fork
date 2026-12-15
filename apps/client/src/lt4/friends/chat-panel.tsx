// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Chat mit einer befreundeten Person. Nur reiner Text.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ActionIcon,
  Box,
  Button,
  Group,
  Loader,
  ScrollArea,
  Stack,
  Text,
  Textarea,
  Tooltip,
} from "@mantine/core";
import { IconArrowLeft, IconSend, IconTrash } from "@tabler/icons-react";
import { useAtomValue } from "jotai";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { userAtom } from "@/features/user/atoms/current-user-atom.ts";
import { formatLocalized } from "@/lib/date-locale.ts";
import { isToday } from "date-fns";
import {
  flattenChat,
  FRIENDS_OVERVIEW_KEY,
  FRIENDS_SUMMARY_KEY,
  IFriend,
  markChatRead,
  MAX_MESSAGE_LENGTH,
  useChatHistory,
  useDeleteMessage,
  useSendMessage,
} from "./friends-service";
import { ActiveChat } from "./friends-atoms";
import { PresenceAvatar, presenceText } from "./presence-avatar";
import classes from "./friends.module.css";

function timeLabel(iso: string) {
  const d = new Date(iso);
  return isToday(d)
    ? formatLocalized(d, "h:mm a", "p")
    : formatLocalized(d, "MMM d, h:mm a", "Pp");
}

export function ChatPanel({
  chat,
  friend,
  retentionDays,
  onBack,
}: {
  chat: ActiveChat;
  friend?: IFriend;
  retentionDays: number;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const me = useAtomValue(userAtom);
  const queryClient = useQueryClient();
  const history = useChatHistory(chat.userId);
  const send = useSendMessage(chat.userId);
  const del = useDeleteMessage(chat.userId);
  const [text, setText] = useState("");
  const viewport = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const prevHeight = useRef(0);

  const messages = useMemo(() => flattenChat(history.data), [history.data]);
  const lastMine = [...messages].reverse().find((m) => m.senderId === me?.id);
  const unreadFromFriend = messages.some(
    (m) => m.senderId === chat.userId && !m.readAt,
  );

  // Als gelesen markieren, sobald der Chat offen ist
  useEffect(() => {
    if (!unreadFromFriend && !friend?.unread) return;
    markChatRead(chat.userId)
      .then(() => {
        queryClient.invalidateQueries({ queryKey: [FRIENDS_SUMMARY_KEY] });
        queryClient.invalidateQueries({ queryKey: [FRIENDS_OVERVIEW_KEY] });
      })
      .catch(() => undefined);
  }, [chat.userId, unreadFromFriend, friend?.unread, queryClient]);

  // Nach unten scrollen bei neuen Nachrichten; beim Nachladen älterer Position halten
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
    } else if (prevHeight.current && el.scrollHeight > prevHeight.current) {
      el.scrollTop += el.scrollHeight - prevHeight.current;
    }
    prevHeight.current = el.scrollHeight;
  }, [messages.length]);

  const submit = () => {
    const body = text.trim();
    if (!body || send.isPending) return;
    stickToBottom.current = true;
    send.mutate(body, { onSuccess: () => setText("") });
  };

  const tooLong = text.length > MAX_MESSAGE_LENGTH;

  return (
    <Stack gap={0} h="100%" className={classes.chat}>
      <Group gap="sm" wrap="nowrap" className={classes.chatHeader}>
        <Tooltip label={t("Back")} withArrow>
          <ActionIcon variant="subtle" color="gray" onClick={onBack} aria-label={t("Back")}>
            <IconArrowLeft size={18} />
          </ActionIcon>
        </Tooltip>
        <PresenceAvatar
          name={chat.name}
          avatarUrl={chat.avatarUrl}
          online={friend ? friend.online : null}
          size={32}
        />
        <Box style={{ minWidth: 0 }}>
          <Text fw={600} size="sm" truncate>
            {chat.name}
          </Text>
          {friend && (
            <Text size="xs" c="dimmed">
              {presenceText(friend.online, friend.lastActiveAt)}
            </Text>
          )}
        </Box>
      </Group>

      <ScrollArea
        className={classes.messages}
        viewportRef={viewport}
        onScrollPositionChange={({ y }) => {
          const el = viewport.current;
          if (!el) return;
          stickToBottom.current = el.scrollHeight - y - el.clientHeight < 40;
        }}
      >
        <Stack gap={6} p="sm">
          {history.hasNextPage && (
            <Button
              variant="subtle"
              size="xs"
              mx="auto"
              loading={history.isFetchingNextPage}
              onClick={() => {
                stickToBottom.current = false;
                history.fetchNextPage();
              }}
            >
              {t("Load older messages")}
            </Button>
          )}
          {history.isLoading && <Loader size="sm" mx="auto" my="md" />}
          {!history.isLoading && messages.length === 0 && (
            <Text size="sm" c="dimmed" ta="center" my="lg">
              {t("No messages yet. Say hello!")}
            </Text>
          )}
          {messages.map((m) => {
            const mine = m.senderId === me?.id;
            return (
              <Group
                key={m.id}
                justify={mine ? "flex-end" : "flex-start"}
                wrap="nowrap"
                gap={4}
                className={classes.messageRow}
              >
                {mine && (
                  <ActionIcon
                    size="sm"
                    variant="subtle"
                    color="gray"
                    className={classes.deleteBtn}
                    aria-label={t("Delete message")}
                    title={t("Delete message")}
                    onClick={() => del.mutate(m.id)}
                  >
                    <IconTrash size={14} />
                  </ActionIcon>
                )}
                <Box className={mine ? classes.bubbleMine : classes.bubbleTheirs}>
                  <Text size="sm" className={classes.bubbleText}>
                    {m.body}
                  </Text>
                  <Text size="10px" className={classes.bubbleTime}>
                    {timeLabel(m.createdAt)}
                    {mine && m.id === lastMine?.id && m.readAt ? ` · ${t("Seen")}` : ""}
                  </Text>
                </Box>
              </Group>
            );
          })}
        </Stack>
      </ScrollArea>

      <Box className={classes.composer}>
        <Group gap="xs" align="flex-end" wrap="nowrap">
          <Textarea
            style={{ flex: 1 }}
            autosize
            minRows={1}
            maxRows={6}
            placeholder={t("Write a message…")}
            value={text}
            error={tooLong ? t("Too long") : undefined}
            onChange={(e) => setText(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (!tooLong) submit();
              }
            }}
            aria-label={t("Message")}
            data-autofocus
          />
          <ActionIcon
            size="lg"
            onClick={submit}
            loading={send.isPending}
            disabled={!text.trim() || tooLong}
            aria-label={t("Send")}
          >
            <IconSend size={18} />
          </ActionIcon>
        </Group>
        <Text size="xs" c="dimmed" mt={4}>
          {t("Messages are deleted automatically after {{days}} days.", {
            days: retentionDays,
          })}
        </Text>
      </Box>
    </Stack>
  );
}
