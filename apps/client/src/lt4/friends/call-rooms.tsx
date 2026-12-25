// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Sprachräume der Gruppen: wer sitzt wo, beitreten/wechseln, verwalten und moderieren.
import { useEffect, useState } from "react";
import {
  ActionIcon,
  Box,
  Button,
  Group,
  Menu,
  Modal,
  NumberInput,
  Stack,
  Switch,
  Text,
  TextInput,
  Tooltip,
} from "@mantine/core";
import {
  IconArrowsJoin,
  IconDotsVertical,
  IconDoorEnter,
  IconHandStop,
  IconHeadphonesOff,
  IconMicrophone,
  IconMicrophoneOff,
  IconMoonStars,
  IconPencil,
  IconPlus,
  IconScreenShare,
  IconScreenShareOff,
  IconTrash,
  IconUserX,
  IconVolume,
} from "@tabler/icons-react";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import api from "@/lib/api-client";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { callEngine, useCallState } from "./call-engine";
import { ICall, ICallParticipant, IRoom } from "./call-types";
import { errorText, IConversation, useConversations } from "./friends-service";
import classes from "./call.module.css";

type T = (key: string, options?: Record<string, unknown>) => string;

export function roomLabel(t: T, room: { name: string | null }) {
  return room.name ?? t("General");
}

export function useRooms(conversationId: string): IRoom[] {
  const rooms = useCallState((s) => s.rooms[conversationId]);
  return (
    rooms ?? [{ id: conversationId, conversationId, name: null, maxPeople: null, afkMinutes: null }]
  );
}

// ---------------------------------------------------------------- Moderation

/** Einträge für das Menü einer Person; nur für die Gruppenleitung anzeigen. */
export function ModerationItems({
  conversationId,
  roomId,
  p,
}: {
  conversationId: string;
  roomId: string;
  p: ICallParticipant;
}) {
  const { t } = useTranslation();
  const others = useRooms(conversationId).filter((r) => r.id !== roomId);
  const run = (action: Parameters<typeof callEngine.moderate>[1], room?: string) =>
    callEngine.moderate(conversationId, action, { userId: p.userId, roomId: room });
  return (
    <>
      <Menu.Label>{t("Group owner")}</Menu.Label>
      <Menu.Item
        closeMenuOnClick
        leftSection={p.silenced ? <IconMicrophone size={16} /> : <IconMicrophoneOff size={16} />}
        onClick={() => run(p.silenced ? "unsilence" : "silence")}
      >
        {p.silenced ? t("Allow to speak again") : t("Mute for everyone")}
      </Menu.Item>
      {p.hand !== null && (
        <Menu.Item closeMenuOnClick leftSection={<IconHandStop size={16} />} onClick={() => run("lowerHand")}>
          {t("Lower hand")}
        </Menu.Item>
      )}
      {p.screen && (
        <Menu.Item
          closeMenuOnClick
          leftSection={<IconScreenShareOff size={16} />}
          onClick={() => run("stopScreen")}
        >
          {t("Stop screen sharing")}
        </Menu.Item>
      )}
      {others.map((r) => (
        <Menu.Item
          key={r.id}
          closeMenuOnClick
          leftSection={<IconDoorEnter size={16} />}
          onClick={() => run("move", r.id)}
        >
          {t("Move to “{{room}}”", { room: roomLabel(t, r) })}
        </Menu.Item>
      ))}
      <Menu.Item closeMenuOnClick color="red" leftSection={<IconUserX size={16} />} onClick={() => run("remove")}>
        {t("Remove from voice chat")}
      </Menu.Item>
    </>
  );
}

// --------------------------------------------------------------- Raumliste

/** Alle Gruppen mit ihren Räumen (Reiter "Räume" im Freunde-Menü). */
export function RoomsView() {
  const { t } = useTranslation();
  const { data } = useConversations(true);
  const groups = (data?.items ?? []).filter((c) => c.kind === "group");
  if (!groups.length) {
    return (
      <Text size="sm" c="dimmed">
        {t("Voice rooms belong to a group. Create a group first.")}
      </Text>
    );
  }
  return (
    <Stack gap="lg">
      {groups.map((g) => (
        <GroupRooms key={g.id} group={g} title />
      ))}
    </Stack>
  );
}

export function GroupRooms({
  group,
  title,
}: {
  group: Pick<IConversation, "id" | "name" | "isOwner">;
  title?: boolean;
}) {
  const { t } = useTranslation();
  const rooms = useRooms(group.id);
  const calls = useCallState((s) => s.calls);
  const [edit, setEdit] = useState<Partial<IRoom> | null>(null);
  useEffect(() => void callEngine.loadRooms(group.id), [group.id]);

  return (
    <Stack gap={2}>
      <Group justify="space-between" wrap="nowrap" gap="xs">
        <Text size="sm" fw={600} truncate>
          {title ? group.name : t("Voice rooms")}
        </Text>
        {group.isOwner && (
          <Tooltip label={t("New room")} withArrow zIndex={440}>
            <ActionIcon variant="subtle" color="gray" size="sm" onClick={() => setEdit({})} aria-label={t("New room")}>
              <IconPlus size={16} />
            </ActionIcon>
          </Tooltip>
        )}
      </Group>
      {rooms.map((r) => (
        <RoomRow key={r.id} room={r} call={calls[r.id]} group={group} onEdit={() => setEdit(r)} />
      ))}
      <RoomModal
        conversationId={group.id}
        room={edit}
        canBeAfk={!rooms.some((r) => r.afkMinutes !== null)}
        onClose={() => setEdit(null)}
      />
    </Stack>
  );
}

function RoomRow({
  room,
  call,
  group,
  onEdit,
}: {
  room: IRoom;
  call: ICall | undefined;
  group: Pick<IConversation, "id" | "name" | "isOwner">;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const here = useCallState((s) => s.phase !== "idle" && !!s.call && s.call.roomId === room.id);
  const people = call?.participants ?? [];
  const label = roomLabel(t, room);
  const afk = room.afkMinutes !== null;
  const join = () => {
    if (here) return;
    void callEngine.join({
      conversationId: group.id,
      roomId: room.id,
      kind: "group",
      name: group.name,
      avatarUrl: null,
      otherUserId: null,
    });
  };
  const remove = useMutation({
    mutationFn: () => api.post("/lt4-friends/rooms/delete", { conversationId: group.id, id: room.id }),
    onError: (err) => notifications.show({ color: "red", message: t(errorText(err)) }),
  });
  const confirmRemove = () =>
    modals.openConfirmModal({
      title: t("Delete room “{{room}}”?", { room: label }),
      children: people.length ? (
        <Text size="sm">{t("Everyone in this room leaves the voice chat.")}</Text>
      ) : undefined,
      labels: { confirm: t("Delete"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      zIndex: 430,
      onConfirm: () => remove.mutate(),
    });
  return (
    <Box>
      <Group gap={4} wrap="nowrap" className={classes.room} data-here={here || undefined}>
        <button
          type="button"
          className={classes.roomJoin}
          onClick={join}
          aria-current={here || undefined}
          aria-label={here ? label : t("Join room “{{room}}”", { room: label })}
        >
          {afk ? <IconMoonStars size={16} /> : <IconVolume size={16} />}
          <Text span size="sm" truncate style={{ flex: 1 }}>
            {label}
          </Text>
          <Text span size="xs" c="dimmed">
            {room.maxPeople
              ? `${people.length}/${room.maxPeople}`
              : people.length || t("empty")}
          </Text>
        </button>
        {group.isOwner && (
          <Menu position="bottom-end" withinPortal zIndex={420}>
            <Menu.Target>
              <ActionIcon
                variant="subtle"
                color="gray"
                size="sm"
                aria-label={t("Options for room “{{room}}”", { room: label })}
              >
                <IconDotsVertical size={15} />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              {!afk && (
                <Menu.Item
                  leftSection={<IconArrowsJoin size={16} />}
                  onClick={() => callEngine.moderate(group.id, "gather", { roomId: room.id })}
                >
                  {t("Bring everyone here")}
                </Menu.Item>
              )}
              <Menu.Item leftSection={<IconPencil size={16} />} onClick={onEdit}>
                {t("Edit")}
              </Menu.Item>
              {room.id !== group.id && (
                <Menu.Item color="red" leftSection={<IconTrash size={16} />} onClick={confirmRemove}>
                  {t("Delete")}
                </Menu.Item>
              )}
            </Menu.Dropdown>
          </Menu>
        )}
      </Group>
      {people.map((p) => (
        <RoomPerson key={p.peerId} p={p} group={group} roomId={room.id} />
      ))}
    </Box>
  );
}

function RoomPerson({
  p,
  group,
  roomId,
}: {
  p: ICallParticipant;
  group: Pick<IConversation, "id" | "isOwner">;
  roomId: string;
}) {
  const { t } = useTranslation();
  const me = useCallState((s) => s.myPeerId === p.peerId);
  return (
    <Group gap={6} wrap="nowrap" className={classes.roomPerson}>
      <CustomAvatar avatarUrl={p.avatarUrl ?? undefined} name={p.name ?? "?"} size={20} radius="xl" />
      <Text size="sm" truncate style={{ flex: 1 }}>
        {p.name}
      </Text>
      <StateIcons p={p} />
      {group.isOwner && !me && !p.owner && (
        <Menu position="bottom-end" withinPortal zIndex={420}>
          <Menu.Target>
            <ActionIcon
              variant="subtle"
              color="gray"
              size="xs"
              aria-label={t("Options for {{name}}", { name: p.name ?? "?" })}
            >
              <IconDotsVertical size={14} />
            </ActionIcon>
          </Menu.Target>
          <Menu.Dropdown>
            <ModerationItems conversationId={group.id} roomId={roomId} p={p} />
          </Menu.Dropdown>
        </Menu>
      )}
    </Group>
  );
}

/** Hand, Bildschirm, stumm, Ton aus. */
export function StateIcons({ p, order }: { p: ICallParticipant; order?: number }) {
  const { t } = useTranslation();
  const red = "var(--mantine-color-red-6)";
  return (
    <>
      {p.hand !== null && (
        <Text span size="sm" lh={1} role="img" aria-label={t("Raised hand")} title={t("Raised hand")}>
          ✋{!!order && <sub>{order}</sub>}
        </Text>
      )}
      {p.screen && (
        <IconScreenShare size={15} color="var(--mantine-color-blue-6)" aria-label={t("Shares the screen")} />
      )}
      {p.silenced ? (
        <Tooltip label={t("Muted by the group owner")} withArrow zIndex={440}>
          <IconMicrophoneOff size={15} color="var(--mantine-color-orange-6)" aria-label={t("Muted by the group owner")} />
        </Tooltip>
      ) : p.deafened ? (
        <IconHeadphonesOff size={15} color={red} aria-label={t("Sound off")} />
      ) : (
        p.muted && <IconMicrophoneOff size={15} color={red} aria-label={t("Muted")} />
      )}
    </>
  );
}

// ------------------------------------------------------- Anlegen/Bearbeiten

function RoomModal({
  conversationId,
  room,
  canBeAfk,
  onClose,
}: {
  conversationId: string;
  /** null = zu, ohne id = neuer Raum */
  room: Partial<IRoom> | null;
  canBeAfk: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [max, setMax] = useState<number | string>("");
  const [afk, setAfk] = useState(false);
  const [minutes, setMinutes] = useState<number | string>(15);
  useEffect(() => {
    if (!room) return;
    setName(room.id ? roomLabel(t, { name: room.name ?? null }) : "");
    setMax(room.maxPeople ?? "");
    setAfk(typeof room.afkMinutes === "number");
    setMinutes(room.afkMinutes ?? 15);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room]);
  const save = useMutation({
    mutationFn: () =>
      api.post("/lt4-friends/rooms/save", {
        conversationId,
        id: room?.id,
        name,
        maxPeople: max === "" ? null : Number(max),
        afkMinutes: afk ? Number(minutes) || 0 : null,
      }),
    onSuccess: onClose,
    onError: (err) => notifications.show({ color: "red", message: t(errorText(err)) }),
  });
  return (
    <Modal
      opened={!!room}
      onClose={onClose}
      title={room?.id ? t("Edit room") : t("New room")}
      size="sm"
      zIndex={430}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (name.trim()) save.mutate();
        }}
      >
        <Stack gap="sm">
          <TextInput
            label={t("Name")}
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.currentTarget.value)}
            data-autofocus
          />
          <NumberInput
            label={t("Maximum number of people")}
            description={t("Empty: as many as the voice chat allows.")}
            min={1}
            max={16}
            allowDecimal={false}
            clampBehavior="strict"
            value={max}
            onChange={(v) => setMax(v === "" ? "" : Number(v))}
          />
          {!room?.id && canBeAfk && (
            <Switch
              label={t("AFK room")}
              description={t("Everyone in it is muted and hears nothing.")}
              checked={afk}
              onChange={(e) => {
                setAfk(e.currentTarget.checked);
                if (e.currentTarget.checked && !name.trim()) setName("AFK");
              }}
            />
          )}
          {afk && (
            <NumberInput
              label={t("Move there after minutes of silence")}
              description={t(
                "Applies to people who neither speak nor use LT4-Docs. 0 turns this off.",
              )}
              min={0}
              max={240}
              allowDecimal={false}
              clampBehavior="strict"
              value={minutes}
              onChange={(v) => setMinutes(v === "" ? "" : Number(v))}
            />
          )}
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={!name.trim()} loading={save.isPending}>
              {t("Save")}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
