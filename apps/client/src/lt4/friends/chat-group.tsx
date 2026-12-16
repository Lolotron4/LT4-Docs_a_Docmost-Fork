// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Gruppenchats: anlegen, Mitglieder verwalten, umbenennen, verlassen.
import { useEffect, useState } from "react";
import {
  ActionIcon,
  Badge,
  Button,
  Checkbox,
  Group,
  Menu,
  Modal,
  ScrollArea,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import {
  IconDotsVertical,
  IconDoorExit,
  IconPencil,
  IconUserMinus,
  IconUserPlus,
  IconUsers,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { IChatMember, IFriend, useGroupAction } from "./friends-service";

/** Freunde auswählen (für neue Gruppe oder zum Hinzufügen). */
export function FriendPickerModal({
  opened,
  onClose,
  friends,
  exclude = [],
  withName,
  title,
  submitLabel,
  loading,
  onSubmit,
}: {
  opened: boolean;
  onClose: () => void;
  friends: IFriend[];
  exclude?: string[];
  withName: boolean;
  title: string;
  submitLabel: string;
  loading: boolean;
  onSubmit: (input: { name: string; memberIds: string[] }) => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  useEffect(() => {
    if (opened) {
      setName("");
      setSelected([]);
      setFilter("");
    }
  }, [opened]);
  const list = friends
    .filter((f) => !exclude.includes(f.userId))
    .filter((f) => (f.name ?? "").toLowerCase().includes(filter.trim().toLowerCase()));
  const valid = selected.length > 0 && (!withName || name.trim().length > 0);
  return (
    <Modal opened={opened} onClose={onClose} title={title} zIndex={400}>
      <Stack gap="sm">
        {withName && (
          <TextInput
            label={t("Group name")}
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.currentTarget.value)}
            data-autofocus
          />
        )}
        <TextInput
          size="xs"
          placeholder={t("Filter friends…")}
          value={filter}
          onChange={(e) => setFilter(e.currentTarget.value)}
        />
        <ScrollArea.Autosize mah={300}>
          <Stack gap={4}>
            {list.length === 0 && (
              <Text size="sm" c="dimmed">
                {t("No friends to add.")}
              </Text>
            )}
            {list.map((f) => (
              <Checkbox
                key={f.userId}
                checked={selected.includes(f.userId)}
                onChange={(e) => {
                  const on = e.currentTarget.checked;
                  setSelected((cur) => (on ? [...cur, f.userId] : cur.filter((x) => x !== f.userId)));
                }}
                label={
                  <Group gap={6} wrap="nowrap">
                    <CustomAvatar avatarUrl={f.avatarUrl ?? undefined} name={f.name ?? "?"} size={22} radius="xl" />
                    <Text size="sm">{f.name}</Text>
                  </Group>
                }
              />
            ))}
          </Stack>
        </ScrollArea.Autosize>
        <Text size="xs" c="dimmed">
          {t("Only friends can be added to a group.")}
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            disabled={!valid}
            loading={loading}
            onClick={() => onSubmit({ name: name.trim(), memberIds: selected })}
          >
            {submitLabel}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

export function GroupMenu({
  conversationId,
  name,
  isOwner,
  meId,
  members,
  friends,
  onLeft,
}: {
  conversationId: string;
  name: string;
  isOwner: boolean;
  meId: string;
  members: IChatMember[];
  friends: IFriend[];
  onLeft: () => void;
}) {
  const { t } = useTranslation();
  const [membersOpen, setMembersOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [newName, setNewName] = useState(name);
  const rename = useGroupAction<{ conversationId: string; name: string }>("rename");
  const add = useGroupAction<{ conversationId: string; memberIds: string[] }>("add");
  const remove = useGroupAction<{ conversationId: string; userId: string }>("remove");
  const leave = useGroupAction<{ conversationId: string }>("leave");

  return (
    <>
      <Menu position="bottom-end" withinPortal zIndex={400}>
        <Menu.Target>
          <ActionIcon variant="subtle" color="gray" aria-label={t("Group options")}>
            <IconDotsVertical size={18} />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item leftSection={<IconUsers size={16} />} onClick={() => setMembersOpen(true)}>
            {t("Members ({{count}})", { count: members.length })}
          </Menu.Item>
          {isOwner && (
            <>
              <Menu.Item leftSection={<IconUserPlus size={16} />} onClick={() => setAddOpen(true)}>
                {t("Add members")}
              </Menu.Item>
              <Menu.Item
                leftSection={<IconPencil size={16} />}
                onClick={() => {
                  setNewName(name);
                  setRenameOpen(true);
                }}
              >
                {t("Rename group")}
              </Menu.Item>
            </>
          )}
          <Menu.Divider />
          <Menu.Item color="red" leftSection={<IconDoorExit size={16} />} onClick={() => setLeaveOpen(true)}>
            {t("Leave group")}
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>

      <Modal opened={membersOpen} onClose={() => setMembersOpen(false)} title={t("Members")} zIndex={400}>
        <Stack gap={6}>
          {members.map((m) => (
            <Group key={m.userId} justify="space-between" wrap="nowrap">
              <Group gap={8} wrap="nowrap">
                <CustomAvatar avatarUrl={m.avatarUrl ?? undefined} name={m.name ?? "?"} size={28} radius="xl" />
                <Text size="sm">
                  {m.name}
                  {m.userId === meId ? ` (${t("you")})` : ""}
                </Text>
                {m.role === "owner" && (
                  <Badge size="xs" variant="light">
                    {t("Owner")}
                  </Badge>
                )}
              </Group>
              {isOwner && m.userId !== meId && (
                <ActionIcon
                  variant="subtle"
                  color="red"
                  loading={remove.isPending && remove.variables?.userId === m.userId}
                  onClick={() => remove.mutate({ conversationId, userId: m.userId })}
                  aria-label={t("Remove from group")}
                  title={t("Remove from group")}
                >
                  <IconUserMinus size={16} />
                </ActionIcon>
              )}
            </Group>
          ))}
        </Stack>
      </Modal>

      <Modal opened={renameOpen} onClose={() => setRenameOpen(false)} title={t("Rename group")} zIndex={400}>
        <Stack gap="sm">
          <TextInput
            label={t("Group name")}
            value={newName}
            maxLength={80}
            onChange={(e) => setNewName(e.currentTarget.value)}
            data-autofocus
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setRenameOpen(false)}>
              {t("Cancel")}
            </Button>
            <Button
              disabled={!newName.trim()}
              loading={rename.isPending}
              onClick={() =>
                rename.mutate(
                  { conversationId, name: newName.trim() },
                  { onSuccess: () => setRenameOpen(false) },
                )
              }
            >
              {t("Save")}
            </Button>
          </Group>
        </Stack>
      </Modal>

      <FriendPickerModal
        opened={addOpen}
        onClose={() => setAddOpen(false)}
        friends={friends}
        exclude={members.map((m) => m.userId)}
        withName={false}
        title={t("Add members")}
        submitLabel={t("Add")}
        loading={add.isPending}
        onSubmit={({ memberIds }) =>
          add.mutate({ conversationId, memberIds }, { onSuccess: () => setAddOpen(false) })
        }
      />

      <Modal opened={leaveOpen} onClose={() => setLeaveOpen(false)} title={t("Leave group")} zIndex={400}>
        <Stack gap="sm">
          <Text size="sm">
            {t("Do you want to leave “{{name}}”? You will no longer see its messages.", { name })}
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setLeaveOpen(false)}>
              {t("Cancel")}
            </Button>
            <Button
              color="red"
              loading={leave.isPending}
              onClick={() =>
                leave.mutate(
                  { conversationId },
                  {
                    onSuccess: () => {
                      setLeaveOpen(false);
                      onLeft();
                    },
                  },
                )
              }
            >
              {t("Leave")}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}
