// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Inhalt des Freunde-Menüs: Freunde, Anfragen, Personen suchen und (mit
// Rollenrecht presence_all) Online-Monitor aller Personen.
import { useId, useMemo, useState } from "react";
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Group,
  Loader,
  Menu,
  ScrollArea,
  SegmentedControl,
  Stack,
  Switch,
  Text,
  TextInput,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import {
  IconBan,
  IconCheck,
  IconChevronDown,
  IconClock,
  IconDots,
  IconEyeOff,
  IconMessageCircle,
  IconNote,
  IconPhone,
  IconSearch,
  IconUserMinus,
  IconUserPlus,
  IconUsersGroup,
  IconUsersPlus,
  IconX,
} from "@tabler/icons-react";
import { useDebouncedValue, useLocalStorage } from "@mantine/hooks";
import { modals } from "@mantine/modals";
import { useTranslation } from "react-i18next";
import { useRoleLabels } from "@/lt4/roles/use-roles";
import {
  IConversation,
  IFriend,
  IFriendsOverview,
  IPersonResult,
  Relation,
  useBlockAction,
  useConversations,
  useFriendAction,
  useGroupAction,
  useOnlineMonitor,
  usePeopleSearch,
  useSetHidden,
} from "./friends-service";
import { FriendPickerModal } from "./chat-group";
import { splitChatText } from "./chat-links";
import { gameInfo } from "../games/catalog";
import { MyGames } from "../games/my-games";
import { FriendNoteModal } from "./friend-note";
import { CallBadge, useCallPerson } from "./call-ui";
import { RoomsView } from "./call-rooms";

export type ChatPerson = {
  userId: string;
  name: string | null;
  avatarUrl: string | null;
};
import { PresenceAvatar, presenceText } from "./presence-avatar";
import classes from "./friends.module.css";

type View = "friends" | "rooms" | "all";

/** Rückfrage vor dem Blockieren. */
export function useConfirmBlock() {
  const { t } = useTranslation();
  const block = useBlockAction("block");
  return (
    person: { userId: string; name: string | null },
    onDone?: () => void,
  ) =>
    modals.openConfirmModal({
      title: t("Block {{name}}?", { name: person.name ?? "?" }),
      children: (
        <Text size="sm">
          {t(
            "Blocked people can no longer message you or send you friend requests, and your friendship ends. You can unblock them under Settings > Preferences.",
          )}
        </Text>
      ),
      labels: { confirm: t("Block"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      zIndex: 400,
      onConfirm: () =>
        block.mutate(person.userId, { onSuccess: () => onDone?.() }),
    });
}

export function FriendsPanel({
  overview,
  loading,
  onOpenChat,
  onOpenConversation,
}: {
  overview?: IFriendsOverview;
  loading: boolean;
  onOpenChat: (person: ChatPerson) => void;
  onOpenConversation: (conversation: IConversation) => void;
}) {
  const { t } = useTranslation();
  const [view, setView] = useState<View>("friends");
  const canSeeAll = !!overview?.canSeeAll;
  const hasRooms = !!overview?.chat.callsEnabled && overview.chat.groupsEnabled;
  const setHidden = useSetHidden();

  return (
    <>
      {(canSeeAll || hasRooms) && (
        <Box px="md" pt="sm">
          <SegmentedControl
            fullWidth
            size="xs"
            value={view}
            onChange={(v) => setView(v as View)}
            data={[
              { value: "friends", label: t("Friends") },
              ...(hasRooms ? [{ value: "rooms", label: t("Voice rooms") }] : []),
              ...(canSeeAll ? [{ value: "all", label: t("Everyone") }] : []),
            ]}
          />
        </Box>
      )}
      <ScrollArea className={classes.listScroll}>
        <Box px="md" py="sm">
          {view === "all" && canSeeAll ? (
            <OnlineMonitor onOpenChat={onOpenChat} />
          ) : view === "rooms" && hasRooms ? (
            <RoomsView />
          ) : loading || !overview ? (
            <Loader size="sm" mx="auto" display="block" my="lg" />
          ) : (
            <FriendsList
              overview={overview}
              onOpenChat={onOpenChat}
              onOpenConversation={onOpenConversation}
            />
          )}
        </Box>
      </ScrollArea>
      {overview && (
        <Box className={classes.footer}>
          <Switch
            size="sm"
            checked={overview.hidden}
            disabled={setHidden.isPending}
            onChange={(e) => setHidden.mutate(e.currentTarget.checked)}
            label={t("Hide my online status")}
            description={
              overview.hidden
                ? t("Your friends always see you as offline.")
                : t("Your friends can see when you are online.")
            }
          />
        </Box>
      )}
    </>
  );
}

function FriendsList({
  overview,
  onOpenChat,
  onOpenConversation,
}: {
  overview: IFriendsOverview;
  onOpenChat: (person: ChatPerson) => void;
  onOpenConversation: (conversation: IConversation) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [debounced] = useDebouncedValue(query, 250);
  const online = overview.friends.filter((f) => f.online).length;

  return (
    <Stack gap="md">
      <TextInput
        leftSection={<IconSearch size={16} />}
        placeholder={t("Find people to add as friends")}
        value={query}
        onChange={(e) => setQuery(e.currentTarget.value)}
        rightSection={
          query ? (
            <ActionIcon
              variant="subtle"
              color="gray"
              size="sm"
              onClick={() => setQuery("")}
              aria-label={t("Clear")}
            >
              <IconX size={14} />
            </ActionIcon>
          ) : null
        }
      />
      {debounced.trim().length >= 2 && (
        <SearchResults query={debounced} onOpenChat={onOpenChat} />
      )}

      {overview.chat.gamesEnabled && <MyGames disabledGames={overview.chat.disabledGames} />}

      {overview.incoming.length > 0 && (
        <Section title={t("Friend requests")} count={overview.incoming.length}>
          {overview.incoming.map((r) => (
            <RequestRow key={r.userId} person={r} kind="incoming" />
          ))}
        </Section>
      )}

      <Section
        id="friends"
        closedCount={overview.friends.reduce((n, f) => n + f.unread, 0)}
        title={t("Friends")}
        extra={
          overview.friends.length > 0 ? (
            <Text size="xs" c="dimmed">
              {t("{{online}} of {{total}} online", {
                online,
                total: overview.friends.length,
              })}
            </Text>
          ) : null
        }
      >
        {overview.friends.length === 0 ? (
          <Text size="sm" c="dimmed">
            {t(
              "No friends yet. Search for people above to send a friend request.",
            )}
          </Text>
        ) : (
          overview.friends.map((f) => (
            <FriendRow
              key={f.userId}
              friend={f}
              note={overview.notes[f.userId] ?? ""}
              canCall={overview.chat.callsEnabled}
              onOpenChat={onOpenChat}
            />
          ))
        )}
      </Section>

      <OtherChatsSection
        friends={overview.friends}
        onOpenConversation={onOpenConversation}
      />

      {overview.chat.groupsEnabled && (
        <GroupsSection
          overview={overview}
          onOpenConversation={onOpenConversation}
        />
      )}

      {overview.outgoing.length > 0 && (
        <Section id="sent" title={t("Sent requests")} closedCount={overview.outgoing.length} closedColor="gray">
          {overview.outgoing.map((r) => (
            <RequestRow key={r.userId} person={r} kind="outgoing" />
          ))}
        </Section>
      )}
    </Stack>
  );
}

const COLLAPSED_KEY = "lt4-friends-collapsed";

function Section({
  id,
  title,
  count,
  closedCount = 0,
  closedColor = "red",
  extra,
  children,
}: {
  /** gesetzt = zusammenklappbar, der Browser merkt sich den Zustand */
  id?: string;
  title: string;
  count?: number;
  /** Zähler nur bei zugeklapptem Abschnitt: Ungelesenes rot, sonst grau */
  closedCount?: number;
  closedColor?: string;
  extra?: React.ReactNode;
  children: React.ReactNode;
}) {
  const bodyId = useId();
  const [collapsed, setCollapsed] = useLocalStorage<Record<string, boolean>>({
    key: COLLAPSED_KEY,
    defaultValue: {},
    getInitialValueInEffect: false,
  });
  const closed = !!id && !!collapsed[id];
  const badge = closed ? closedCount : count;
  const heading = (
    <Text span size="xs" fw={700} tt="uppercase" c="dimmed">
      {title}
    </Text>
  );
  return (
    <Stack gap={4}>
      <Group justify="space-between" gap="xs">
        <Group gap={6}>
          {id ? (
            <UnstyledButton
              className={classes.sectionToggle}
              onClick={() => setCollapsed((c) => ({ ...c, [id]: !c[id] }))}
              aria-expanded={!closed}
              aria-controls={bodyId}
            >
              <IconChevronDown size={14} data-closed={closed || undefined} />
              {heading}
            </UnstyledButton>
          ) : (
            heading
          )}
          {!!badge && (
            <Badge size="xs" color={closed ? closedColor : "red"} circle>
              {badge}
            </Badge>
          )}
        </Group>
        {extra}
      </Group>
      <Stack gap={4} id={bodyId} hidden={closed} style={closed ? { display: "none" } : undefined}>
        {children}
      </Stack>
    </Stack>
  );
}

function FriendRow({
  friend,
  note,
  canCall,
  onOpenChat,
}: {
  friend: IFriend;
  note: string;
  canCall: boolean;
  onOpenChat: (person: ChatPerson) => void;
}) {
  const { t } = useTranslation();
  const remove = useFriendAction("remove");
  const confirmBlock = useConfirmBlock();
  const [noteOpen, setNoteOpen] = useState(false);
  const callPerson = useCallPerson();
  const open = () =>
    onOpenChat({
      userId: friend.userId,
      name: friend.name,
      avatarUrl: friend.avatarUrl,
    });
  return (
    <Group
      gap="sm"
      wrap="nowrap"
      className={`${classes.person} ${classes.clickable}`}
      onClick={open}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter") open();
      }}
    >
      <PresenceAvatar
        name={friend.name}
        avatarUrl={friend.avatarUrl}
        online={friend.online}
      />
      <Box style={{ flex: 1, minWidth: 0 }}>
        <Text size="sm" fw={friend.unread ? 700 : 500} truncate>
          {friend.name}
        </Text>
        <Text size="xs" c={friend.online ? "green" : "dimmed"}>
          {presenceText(friend.online, friend.lastActiveAt)}
        </Text>
        {note && (
          <Text size="xs" c="dimmed" className={classes.note} title={note}>
            <IconNote size={12} style={{ verticalAlign: -2 }} /> {note}
          </Text>
        )}
      </Box>
      {friend.unread > 0 && (
        <Badge color="red" size="sm" circle={friend.unread < 10}>
          {friend.unread > 99 ? "99+" : friend.unread}
        </Badge>
      )}
      <Box
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <Menu position="bottom-end" withinPortal>
          <Menu.Target>
            <ActionIcon
              variant="subtle"
              color="gray"
              size="sm"
              aria-label={t("More")}
            >
              <IconDots size={16} />
            </ActionIcon>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Item
              leftSection={<IconMessageCircle size={16} />}
              onClick={open}
            >
              {t("Open chat")}
            </Menu.Item>
            {canCall && (
              <Menu.Item
                leftSection={<IconPhone size={16} />}
                onClick={() => void callPerson(friend)}
              >
                {t("Call")}
              </Menu.Item>
            )}
            <Menu.Item
              leftSection={<IconNote size={16} />}
              onClick={() => setNoteOpen(true)}
            >
              {t("Private note")}
            </Menu.Item>
            <Menu.Item
              color="red"
              leftSection={<IconUserMinus size={16} />}
              onClick={() => remove.mutate(friend.userId)}
            >
              {t("Remove friend")}
            </Menu.Item>
            {friend.canBlock && (
              <Menu.Item
                color="red"
                leftSection={<IconBan size={16} />}
                onClick={() => confirmBlock(friend)}
              >
                {t("Block")}
              </Menu.Item>
            )}
          </Menu.Dropdown>
        </Menu>
        <FriendNoteModal
          person={friend}
          note={note}
          canWrite
          opened={noteOpen}
          onClose={() => setNoteOpen(false)}
        />
      </Box>
    </Group>
  );
}

function RequestRow({
  person,
  kind,
}: {
  person: { userId: string; name: string | null; avatarUrl: string | null };
  kind: "incoming" | "outgoing";
}) {
  const { t } = useTranslation();
  const accept = useFriendAction("accept");
  const remove = useFriendAction("remove");
  return (
    <Group gap="sm" wrap="nowrap" className={classes.person}>
      <PresenceAvatar
        name={person.name}
        avatarUrl={person.avatarUrl}
        online={null}
      />
      <Text size="sm" fw={500} truncate style={{ flex: 1, minWidth: 0 }}>
        {person.name}
      </Text>
      {kind === "incoming" ? (
        <Group gap={4} wrap="nowrap">
          <Button
            size="compact-xs"
            leftSection={<IconCheck size={14} />}
            loading={accept.isPending}
            onClick={() => accept.mutate(person.userId)}
          >
            {t("Accept")}
          </Button>
          <Tooltip label={t("Decline")} withArrow>
            <ActionIcon
              variant="subtle"
              color="gray"
              size="sm"
              loading={remove.isPending}
              onClick={() => remove.mutate(person.userId)}
              aria-label={t("Decline")}
            >
              <IconX size={16} />
            </ActionIcon>
          </Tooltip>
        </Group>
      ) : (
        <Button
          size="compact-xs"
          variant="default"
          loading={remove.isPending}
          onClick={() => remove.mutate(person.userId)}
        >
          {t("Withdraw")}
        </Button>
      )}
    </Group>
  );
}

/** Kleiner Knopf für Freundschaftsanfragen (Online-Monitor "Alle" und "Weitere Chats"). */
function FriendRequestButton({
  userId,
  relation,
  canRequest,
}: {
  userId: string;
  relation: Relation;
  canRequest: boolean;
}) {
  const { t } = useTranslation();
  const request = useFriendAction("request");
  const accept = useFriendAction("accept");
  if (relation === "outgoing") {
    return (
      <Tooltip label={t("Request sent")} withArrow>
        <IconClock
          size={16}
          color="var(--mantine-color-dimmed)"
          aria-label={t("Request sent")}
        />
      </Tooltip>
    );
  }
  const incoming = relation === "incoming";
  if (!incoming && !canRequest) return null;
  const action = incoming ? accept : request;
  const label = incoming ? t("Accept friend request") : t("Send friend request");
  return (
    <Tooltip label={label} withArrow>
      <ActionIcon
        variant={incoming ? "filled" : "light"}
        size="sm"
        aria-label={label}
        loading={action.isPending}
        onClick={(e) => {
          e.stopPropagation();
          action.mutate(userId);
        }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        {incoming ? <IconCheck size={16} /> : <IconUserPlus size={16} />}
      </ActionIcon>
    </Tooltip>
  );
}

function RelationButton({
  person,
  onOpenChat,
}: {
  person: Pick<IPersonResult, "userId" | "name" | "avatarUrl" | "relation">;
  onOpenChat: (person: ChatPerson) => void;
}) {
  const { t } = useTranslation();
  const request = useFriendAction("request");
  const accept = useFriendAction("accept");
  const unblock = useBlockAction("unblock");
  switch (person.relation) {
    case "blocked":
      return (
        <Button
          size="compact-xs"
          variant="default"
          leftSection={<IconBan size={14} />}
          loading={unblock.isPending}
          onClick={() => unblock.mutate(person.userId)}
        >
          {t("Unblock")}
        </Button>
      );
    case "friend":
      return (
        <Tooltip label={t("Open chat")} withArrow>
          <ActionIcon
            variant="light"
            size="sm"
            aria-label={t("Open chat")}
            onClick={() =>
              onOpenChat({
                userId: person.userId,
                name: person.name,
                avatarUrl: person.avatarUrl,
              })
            }
          >
            <IconMessageCircle size={16} />
          </ActionIcon>
        </Tooltip>
      );
    case "outgoing":
      return (
        <Badge variant="light" color="gray" size="sm">
          {t("Request sent")}
        </Badge>
      );
    case "incoming":
      return (
        <Button
          size="compact-xs"
          leftSection={<IconCheck size={14} />}
          loading={accept.isPending}
          onClick={() => accept.mutate(person.userId)}
        >
          {t("Accept")}
        </Button>
      );
    default:
      return (
        <Button
          size="compact-xs"
          variant="light"
          leftSection={<IconUserPlus size={14} />}
          loading={request.isPending}
          onClick={() => request.mutate(person.userId)}
        >
          {t("Add")}
        </Button>
      );
  }
}

function SearchResults({
  query,
  onOpenChat,
}: {
  query: string;
  onOpenChat: (person: ChatPerson) => void;
}) {
  const { t } = useTranslation();
  const { data, isLoading } = usePeopleSearch(query);
  if (isLoading) return <Loader size="xs" mx="auto" display="block" />;
  const items = data?.items ?? [];
  return (
    <Section title={t("Search results")}>
      {items.length === 0 ? (
        <Text size="sm" c="dimmed">
          {t("Nobody found.")}
        </Text>
      ) : (
        items.map((p) => (
          <Group
            key={p.userId}
            gap="sm"
            wrap="nowrap"
            className={classes.person}
          >
            <PresenceAvatar
              name={p.name}
              avatarUrl={p.avatarUrl}
              online={null}
            />
            <Text size="sm" fw={500} truncate style={{ flex: 1, minWidth: 0 }}>
              {p.name}
            </Text>
            {p.canMessage && p.relation !== "friend" && (
              <Tooltip label={t("Send message")} withArrow>
                <ActionIcon
                  variant="light"
                  size="sm"
                  aria-label={t("Send message")}
                  onClick={() =>
                    onOpenChat({
                      userId: p.userId,
                      name: p.name,
                      avatarUrl: p.avatarUrl,
                    })
                  }
                >
                  <IconMessageCircle size={16} />
                </ActionIcon>
              </Tooltip>
            )}
            <RelationButton person={p} onOpenChat={onOpenChat} />
            {p.canBlock && p.relation !== "blocked" && <BlockMenu person={p} />}
          </Group>
        ))
      )}
    </Section>
  );
}

function OnlineMonitor({
  onOpenChat,
}: {
  onOpenChat: (person: ChatPerson) => void;
}) {
  const { t } = useTranslation();
  const { labelOf } = useRoleLabels();
  const { data, isLoading } = useOnlineMonitor(true);
  const [filter, setFilter] = useState("");
  const [onlyOnline, setOnlyOnline] = useState(false);

  const items = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return (data?.items ?? []).filter(
      (p) =>
        (!onlyOnline || p.online) &&
        (!f || (p.name ?? "").toLowerCase().includes(f)),
    );
  }, [data, filter, onlyOnline]);

  if (isLoading || !data)
    return <Loader size="sm" mx="auto" display="block" my="lg" />;

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Text size="sm" fw={600}>
          {t("{{online}} of {{total}} online", {
            online: data.online,
            total: data.total,
          })}
        </Text>
        <Switch
          size="xs"
          label={t("Only online")}
          checked={onlyOnline}
          onChange={(e) => setOnlyOnline(e.currentTarget.checked)}
        />
      </Group>
      <TextInput
        size="xs"
        leftSection={<IconSearch size={14} />}
        placeholder={t("Filter by name")}
        value={filter}
        onChange={(e) => setFilter(e.currentTarget.value)}
      />
      <Stack gap={2}>
        {items.map((p) => (
          <Group
            key={p.userId}
            gap="sm"
            wrap="nowrap"
            className={classes.person}
          >
            <PresenceAvatar
              name={p.name}
              avatarUrl={p.avatarUrl}
              online={p.online}
            />
            <Box style={{ flex: 1, minWidth: 0 }}>
              <Group gap={6} wrap="nowrap">
                <Text size="sm" fw={500} truncate>
                  {p.name}
                </Text>
                {p.isSelf && (
                  <Text size="xs" c="dimmed">
                    ({t("you")})
                  </Text>
                )}
                {p.hidden && (
                  <Tooltip
                    label={t("Hides the online status from friends")}
                    withArrow
                  >
                    <IconEyeOff
                      size={14}
                      color="var(--mantine-color-dimmed)"
                      aria-label={t("Hidden")}
                    />
                  </Tooltip>
                )}
              </Group>
              <Text size="xs" c={p.online ? "green" : "dimmed"} truncate>
                {presenceText(p.online, p.lastActiveAt)}
                {p.connections > 1
                  ? ` · ${t("{{count}} tabs/devices", { count: p.connections })}`
                  : ""}
                {p.role ? ` · ${labelOf(p.role)}` : ""}
              </Text>
            </Box>
            {!p.isSelf && (
              <>
                <FriendRequestButton
                  userId={p.userId}
                  relation={p.relation}
                  canRequest={p.canRequest}
                />
                {(p.relation === "friend" || p.canMessage) && (
                  <RelationButton
                    person={{ ...p, relation: "friend" }}
                    onOpenChat={onOpenChat}
                  />
                )}
              </>
            )}
          </Group>
        ))}
        {items.length === 0 && (
          <Text size="sm" c="dimmed">
            {t("Nobody found.")}
          </Text>
        )}
      </Stack>
    </Stack>
  );
}

function GroupsSection({
  overview,
  onOpenConversation,
}: {
  overview: IFriendsOverview;
  onOpenConversation: (conversation: IConversation) => void;
}) {
  const { t } = useTranslation();
  const { data } = useConversations(true);
  const [createOpen, setCreateOpen] = useState(false);
  const create = useGroupAction<{ name: string; memberIds: string[] }>(
    "create",
  );
  const groups = (data?.items ?? []).filter((c) => c.kind === "group");
  return (
    <Section
      id="groups"
      closedCount={groups.reduce((n, g) => n + g.unread, 0)}
      title={t("Groups")}
      extra={
        overview.friends.length > 0 ? (
          <Button
            size="compact-xs"
            variant="subtle"
            leftSection={<IconUsersPlus size={14} />}
            onClick={() => setCreateOpen(true)}
          >
            {t("New group")}
          </Button>
        ) : null
      }
    >
      {groups.length === 0 ? (
        <Text size="sm" c="dimmed">
          {overview.friends.length
            ? t("No group chats yet.")
            : t("Add friends to start a group chat.")}
        </Text>
      ) : (
        groups.map((g) => (
          <Group
            key={g.id}
            gap="sm"
            wrap="nowrap"
            className={`${classes.person} ${classes.clickable}`}
            onClick={() => onOpenConversation(g)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter") onOpenConversation(g);
            }}
          >
            <Box className={classes.groupIcon}>
              <IconUsersGroup size={18} />
            </Box>
            <Box style={{ flex: 1, minWidth: 0 }}>
              <Text size="sm" fw={g.unread ? 700 : 500} truncate>
                {g.name}
              </Text>
              <Text size="xs" c="dimmed" truncate>
                {g.lastMessage && g.lastMessage.kind !== "system"
                  ? `${g.lastMessage.senderName ? g.lastMessage.senderName + ": " : ""}${previewText(t, g.lastMessage.kind, g.lastMessage.body)}`
                  : t("{{count}} members", { count: g.memberCount })}
              </Text>
            </Box>
            <CallBadge conversationId={g.id} />
            {g.unread > 0 && (
              <Badge color="red" size="sm" circle={g.unread < 10}>
                {g.unread > 99 ? "99+" : g.unread}
              </Badge>
            )}
          </Group>
        ))
      )}
      <FriendPickerModal
        opened={createOpen}
        onClose={() => setCreateOpen(false)}
        friends={overview.friends}
        withName
        title={t("New group")}
        submitLabel={t("Create group")}
        loading={create.isPending}
        onSubmit={(input) =>
          create.mutate(input, {
            onSuccess: (res: { conversationId: string }) => {
              setCreateOpen(false);
              onOpenConversation({
                id: res.conversationId,
                kind: "group",
                name: input.name,
                avatarUrl: null,
                otherUserId: null,
                relation: "none",
                canRequest: false,
                isOwner: true,
                memberCount: input.memberIds.length + 1,
                unread: 0,
                lastMessageAt: new Date().toISOString(),
                lastMessage: null,
              });
            },
          })
        }
      />
    </Section>
  );
}

export function previewText(
  t: (k: string) => string,
  kind: string,
  body: string,
) {
  switch (kind) {
    case "gif":
      return "GIF";
    case "sticker":
      return `${t("Sticker")}: ${body}`;
    case "voice":
      return "🎤 " + t("Voice message");
    case "file":
      return "📎 " + body;
    case "poll":
      return "📊 " + body;
    case "game":
      return "🎮 " + t(gameInfo(body)?.name ?? "Game");
    case "system":
      return "…";
    default:
      // Adressen interner Seiten enthalten den Titel: in Vorschauen nicht zeigen
      return splitChatText(body, window.location.origin)
        .map((p) => (p.kind === "page" ? "📄 " + t("Page link") : p.text))
        .join("");
  }
}

function BlockMenu({
  person,
}: {
  person: { userId: string; name: string | null };
}) {
  const { t } = useTranslation();
  const confirmBlock = useConfirmBlock();
  return (
    <Menu position="bottom-end" withinPortal>
      <Menu.Target>
        <ActionIcon
          variant="subtle"
          color="gray"
          size="sm"
          aria-label={t("More")}
        >
          <IconDots size={16} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item
          color="red"
          leftSection={<IconBan size={16} />}
          onClick={() => confirmBlock(person)}
        >
          {t("Block")}
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}

/** Einzelchats mit Personen, die keine Freunde sind (z. B. eine Lehrkraft hat geschrieben). */
function OtherChatsSection({
  friends,
  onOpenConversation,
}: {
  friends: IFriend[];
  onOpenConversation: (conversation: IConversation) => void;
}) {
  const { t } = useTranslation();
  const { data } = useConversations(true);
  const friendIds = new Set(friends.map((f) => f.userId));
  const chats = (data?.items ?? []).filter(
    (c) =>
      c.kind === "direct" &&
      c.lastMessage &&
      c.otherUserId &&
      !friendIds.has(c.otherUserId),
  );
  if (!chats.length) return null;
  return (
    <Section title={t("Other chats")}>
      {chats.map((c) => (
        <Group
          key={c.id}
          gap="sm"
          wrap="nowrap"
          className={`${classes.person} ${classes.clickable}`}
          onClick={() => onOpenConversation(c)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter") onOpenConversation(c);
          }}
        >
          <PresenceAvatar name={c.name} avatarUrl={c.avatarUrl} online={null} />
          <Box style={{ flex: 1, minWidth: 0 }}>
            <Text size="sm" fw={c.unread ? 700 : 500} truncate>
              {c.name}
            </Text>
            <Text size="xs" c="dimmed" truncate>
              {c.lastMessage
                ? previewText(t, c.lastMessage.kind, c.lastMessage.body)
                : ""}
            </Text>
          </Box>
          {c.unread > 0 && (
            <Badge color="red" size="sm" circle={c.unread < 10}>
              {c.unread > 99 ? "99+" : c.unread}
            </Badge>
          )}
          {c.otherUserId && (
            <FriendRequestButton
              userId={c.otherUserId}
              relation={c.relation}
              canRequest={c.canRequest}
            />
          )}
        </Group>
      ))}
    </Section>
  );
}
