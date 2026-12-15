// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Symbol "Freunde" in der Kopfzeile mit Zähler (ungelesene Nachrichten +
// Freundschaftsanfragen). Öffnet das Freunde-Menü als Seitenleiste.
import { ActionIcon, Drawer, Group, Indicator, Text, Tooltip } from "@mantine/core";
import { IconUsers } from "@tabler/icons-react";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import useUserRole from "@/hooks/use-user-role.tsx";
import { useFriendsOverview, useFriendsSummary } from "./friends-service";
import { activeChatAtom, friendsDrawerAtom } from "./friends-atoms";
import { useFriendsSocket } from "./use-friends-socket";
import { FriendsPanel } from "./friends-panel";
import { ChatPanel } from "./chat-panel";
import classes from "./friends.module.css";

export function FriendsButton() {
  const { t } = useTranslation();
  const { can } = useUserRole();
  const enabled = can("friends");
  const [opened, setOpened] = useAtom(friendsDrawerAtom);
  const [chat, setChat] = useAtom(activeChatAtom);
  const { data: summary } = useFriendsSummary();
  const overview = useFriendsOverview(enabled && opened);
  useFriendsSocket(enabled);

  if (!enabled) return null;

  const count = (summary?.unread ?? 0) + (summary?.incoming ?? 0);
  const friend = chat
    ? overview.data?.friends.find((f) => f.userId === chat.userId)
    : undefined;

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
        classNames={{ body: classes.body }}
        styles={{ content: { display: "flex", flexDirection: "column" } }}
      >
        {chat ? (
          <ChatPanel
            key={chat.userId}
            chat={chat}
            friend={friend}
            retentionDays={overview.data?.retentionDays ?? 30}
            onBack={() => setChat(null)}
          />
        ) : (
          <FriendsPanel
            overview={overview.data}
            loading={overview.isLoading}
            onOpenChat={setChat}
          />
        )}
      </Drawer>
    </>
  );
}
