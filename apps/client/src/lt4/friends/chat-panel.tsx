// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Chatfenster einer Unterhaltung (Einzelchat oder Gruppe).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ActionIcon,
  Box,
  Menu,
  Button,
  Group,
  Loader,
  ScrollArea,
  Stack,
  Text,
  Tooltip,
} from "@mantine/core";
import { IconArrowLeft, IconBan, IconDotsVertical, IconNote, IconUsersGroup } from "@tabler/icons-react";
import { useAtomValue } from "jotai";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { userAtom } from "@/features/user/atoms/current-user-atom.ts";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import {
  CONVERSATIONS_KEY,
  flattenChat,
  FRIENDS_OVERVIEW_KEY,
  FRIENDS_SUMMARY_KEY,
  IChatFeatures,
  IFriend,
  markChatRead,
  useChatHistory,
  useDeleteMessage,
} from "./friends-service";
import { ActiveChat } from "./friends-atoms";
import { PresenceAvatar, presenceText } from "./presence-avatar";
import { ChatMessage } from "./chat-message";
import { ChatComposer } from "./chat-composer";
import { GroupMenu } from "./chat-group";
import { CallButton, CallStrip } from "./call-ui";
import { FriendNoteModal } from "./friend-note";
import { useConfirmBlock } from "./friends-panel";
import classes from "./friends.module.css";

export function ChatPanel({
  chat,
  friend,
  friends,
  features,
  note,
  unread,
  onBack,
}: {
  chat: ActiveChat;
  friend?: IFriend;
  friends: IFriend[];
  features: IChatFeatures;
  /** eigene private Notiz über die andere Person */
  note: string;
  unread: number;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const me = useAtomValue(userAtom);
  const meId = me?.id ?? "";
  const queryClient = useQueryClient();
  const history = useChatHistory(chat.conversationId);
  const del = useDeleteMessage(chat.conversationId);
  const viewport = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const prevHeight = useRef(0);
  const confirmBlock = useConfirmBlock();
  const [noteOpen, setNoteOpen] = useState(false);
  const canBlock = friend?.canBlock !== false;
  const hasNote = !!friend || !!note;

  const messages = useMemo(() => flattenChat(history.data), [history.data]);
  const first = history.data?.pages[0];
  const members = first?.members ?? [];
  const conv = first?.conversation;
  const isGroup = chat.kind === "group";
  const title = (isGroup ? conv?.name : null) ?? chat.name ?? "";

  const myRead = members.find((m) => m.userId === meId)?.lastReadAt;
  const last = messages[messages.length - 1];
  const hasUnseen =
    !!last && last.senderId !== meId && (!myRead || new Date(myRead) < new Date(last.createdAt));

  // Als gelesen markieren, sobald der Chat offen ist
  useEffect(() => {
    if (!hasUnseen && !unread) return;
    markChatRead(chat.conversationId)
      .then(() => {
        queryClient.invalidateQueries({ queryKey: [FRIENDS_SUMMARY_KEY] });
        queryClient.invalidateQueries({ queryKey: [FRIENDS_OVERVIEW_KEY] });
        queryClient.invalidateQueries({ queryKey: [CONVERSATIONS_KEY] });
      })
      .catch(() => undefined);
  }, [chat.conversationId, hasUnseen, unread, last?.id, queryClient]);

  // Spielkarten wachsen, wenn sich der Stand ändert (Beitritt, Ergebnis)
  const gameState = messages.map((m) => (m.kind === "game" ? (m.game?.status ?? "-") : "")).join("");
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
  }, [messages.length, gameState]);

  // Bilder/GIFs laden nach: unten bleiben
  const onMediaLoad = () => {
    const el = viewport.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  };

  // Lesebestätigung: nur unter der letzten eigenen Nachricht
  const lastMine = [...messages].reverse().find((m) => m.senderId === meId && m.kind !== "system");
  const readLabel = (() => {
    if (!lastMine) return null;
    const at = new Date(lastMine.createdAt);
    const others = members.filter((m) => m.userId !== meId);
    const readers = others.filter((m) => m.lastReadAt && new Date(m.lastReadAt) >= at);
    if (!readers.length) return null;
    if (!isGroup) return t("Seen");
    return readers.length === others.length
      ? t("Seen by all")
      : t("Seen by {{count}}", { count: readers.length });
  })();

  return (
    <Stack gap={0} h="100%" className={classes.chat}>
      <Group gap="sm" wrap="nowrap" className={classes.chatHeader}>
        <Tooltip label={t("Back")} withArrow>
          <ActionIcon variant="subtle" color="gray" onClick={onBack} aria-label={t("Back")}>
            <IconArrowLeft size={18} />
          </ActionIcon>
        </Tooltip>
        {isGroup ? (
          <CustomAvatar name={title} size={32} radius="xl" />
        ) : (
          <PresenceAvatar
            name={chat.name}
            avatarUrl={chat.avatarUrl}
            online={friend ? friend.online : null}
            size={32}
          />
        )}
        <Box style={{ minWidth: 0, flex: 1 }}>
          <Text fw={600} size="sm" truncate>
            {title}
          </Text>
          {isGroup ? (
            <Text size="xs" c="dimmed" truncate>
              <IconUsersGroup size={11} />{" "}
              {members.length
                ? members.map((m) => (m.userId === meId ? t("you") : m.name)).join(", ")
                : "…"}
            </Text>
          ) : (
            friend && (
              <Text size="xs" c="dimmed">
                {presenceText(friend.online, friend.lastActiveAt)}
              </Text>
            )
          )}
        </Box>
        {features.callsEnabled && !history.isError && <CallButton target={{ ...chat, name: title }} isOwner={!!conv?.isOwner} />}
        {!isGroup && chat.otherUserId && (canBlock || hasNote) && (
          <Menu position="bottom-end" withinPortal zIndex={400}>
            <Menu.Target>
              <ActionIcon variant="subtle" color="gray" aria-label={t("Chat options")}>
                <IconDotsVertical size={18} />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              {hasNote && (
                <Menu.Item leftSection={<IconNote size={16} />} onClick={() => setNoteOpen(true)}>
                  {t("Private note")}
                </Menu.Item>
              )}
              {canBlock && (
                <Menu.Item
                  color="red"
                  leftSection={<IconBan size={16} />}
                  onClick={() =>
                    confirmBlock({ userId: chat.otherUserId!, name: chat.name }, onBack)
                  }
                >
                  {t("Block")}
                </Menu.Item>
              )}
            </Menu.Dropdown>
          </Menu>
        )}
        {isGroup && conv && (
          <GroupMenu
            conversationId={chat.conversationId}
            name={title}
            isOwner={conv.isOwner}
            meId={meId}
            members={members}
            friends={friends}
            onLeft={onBack}
          />
        )}
      </Group>
      {!history.isError && <CallStrip target={{ ...chat, name: title }} />}
      {!isGroup && chat.otherUserId && (
        <FriendNoteModal
          person={{ userId: chat.otherUserId, name: chat.name }}
          note={note}
          canWrite={!!friend}
          opened={noteOpen}
          onClose={() => setNoteOpen(false)}
        />
      )}

      <ScrollArea
        className={classes.messages}
        viewportRef={viewport}
        onScrollPositionChange={({ y }) => {
          const el = viewport.current;
          if (!el) return;
          stickToBottom.current = el.scrollHeight - y - el.clientHeight < 40;
        }}
      >
        <Stack gap={6} p="sm" onLoadCapture={onMediaLoad}>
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
          {history.isError && (
            <Text size="sm" c="red" ta="center" my="lg">
              {t("This chat is not available.")}
            </Text>
          )}
          {!history.isLoading && !history.isError && messages.length === 0 && (
            <Text size="sm" c="dimmed" ta="center" my="lg">
              {t("No messages yet. Say hello!")}
            </Text>
          )}
          {messages.map((m, i) => {
            const prev = messages[i - 1];
            const showSender =
              !prev ||
              prev.senderId !== m.senderId ||
              prev.kind === "system" ||
              new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime() > 5 * 60_000;
            return (
              <ChatMessage
                key={m.id}
                m={m}
                meId={meId}
                isGroup={isGroup}
                members={members}
                showSender={showSender}
                readLabel={m.id === lastMine?.id ? readLabel : null}
                onDelete={(id) => del.mutate(id)}
              />
            );
          })}
        </Stack>
      </ScrollArea>

      {!history.isError && (
        <ChatComposer
          conversationId={chat.conversationId}
          features={features}
          onSent={() => {
            stickToBottom.current = true;
          }}
        />
      )}
    </Stack>
  );
}
