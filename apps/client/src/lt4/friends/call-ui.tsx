// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Voice-Chat, Oberfläche: Leiste während des Gesprächs, Karte bei Anrufen,
// Anruf-Knopf und Hinweis "Voice-Chat läuft" im Chat.
import { useEffect, useState } from "react";
import {
  ActionIcon,
  Avatar,
  Box,
  Button,
  Group,
  Menu,
  Modal,
  Paper,
  Portal,
  Popover,
  Select,
  Slider,
  Stack,
  Switch,
  Text,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import {
  IconChevronDown,
  IconHeadphones,
  IconHeadphonesOff,
  IconMessageCircle,
  IconMicrophone,
  IconMicrophoneOff,
  IconPhone,
  IconPhoneOff,
  IconSettings,
  IconVolume,
  IconVolumeOff,
  IconX,
} from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { socketAtom } from "@/features/websocket/atoms/socket-atom";
import { userAtom } from "@/features/user/atoms/current-user-atom.ts";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import useUserRole from "@/hooks/use-user-role.tsx";
import { callEngine, CallNotice, CallTarget, NoiseMode, useCallState } from "./call-engine";
import { ICall, ICallParticipant } from "./call-types";
import { activeChatAtom, friendsDrawerAtom } from "./friends-atoms";
import { errorText, openDirectChat } from "./friends-service";
import { formatDuration } from "./chat-message";
import { SoundboardButton } from "./call-soundboard";
import { MusicButton, ReactionsButton, ScreenButton } from "./call-extras";
import { MicTest } from "./call-mic-test";
import { GroupRooms, ModerationItems, roomLabel, StateIcons, useRooms } from "./call-rooms";
import { ScreenView } from "./call-screen-view";
import classes from "./call.module.css";

type T = (key: string, options?: Record<string, unknown>) => string;

function noticeText(t: T, n: CallNotice): { message: string; color?: string } | null {
  if (typeof n === "object") return { message: t(n.error), color: "red" };
  switch (n) {
    case "declined":
      return { message: t("The call was declined.") };
    case "missed":
      return { message: t("Nobody answered.") };
    case "moved":
      return { message: t("You joined the voice chat in another tab or on another device.") };
    case "noAccess":
      return { message: t("You no longer have access to this voice chat."), color: "red" };
    case "exam":
      return { message: t("Your exam has started, so the call was ended.") };
    case "removed":
      return { message: t("The group owner removed you from the voice chat."), color: "red" };
    case "roomDeleted":
      return { message: t("This room was deleted.") };
    case "movedRoom":
      return { message: t("The group owner moved you to another room.") };
    case "afk":
      return { message: t("You were silent for a while and are now in the AFK room.") };
    case "silenced":
      return { message: t("The group owner has muted you."), color: "orange" };
    case "unsilenced":
      return { message: t("You can speak again."), color: "green" };
    case "screenStopped":
      return { message: t("Your screen sharing was stopped.") };
    case "insecure":
      return {
        message: t("Voice chat needs a current browser and a secure address (https://)."),
        color: "red",
      };
    case "microphoneDenied":
      return {
        message: t(
          "The browser blocks the microphone. You can listen; allow the microphone in the address bar to speak.",
        ),
        color: "orange",
      };
    case "noMicrophone":
      return { message: t("No microphone found. You can only listen."), color: "orange" };
    default:
      return null;
  }
}

/** Einmal für die ganze App: verbindet den Voice-Chat mit der WebSocket-Verbindung. */
export default function CallHost() {
  const { t } = useTranslation();
  const socket = useAtomValue(socketAtom);
  const me = useAtomValue(userAtom);
  const { can } = useUserRole();
  const enabled = !!me?.id && can("friends");

  useEffect(() => {
    if (socket && enabled) return callEngine.attach(socket);
  }, [socket, enabled]);

  useEffect(
    () =>
      callEngine.onNotice((n) => {
        const text = noticeText(t, n);
        if (text) notifications.show({ id: `lt4-call-${text.message}`, ...text });
      }),
    [t],
  );

  const active = useCallState((s) => s.phase !== "idle");
  const ringing = useCallState((s) => !!s.ring);
  if (!enabled || (!active && !ringing)) return null;
  return (
    <Portal>
      {ringing && <IncomingCall />}
      {active && <CallBar />}
      {active && <ScreenView />}
    </Portal>
  );
}

function IncomingCall() {
  const { t } = useTranslation();
  const ring = useCallState((s) => s.ring);
  const busy = useCallState((s) => s.phase !== "idle");
  if (!ring) return null;
  const group = ring.kind === "group";
  const caller = ring.caller.name ?? "?";
  const accept = group ? t("Join voice chat") : t("Accept call");
  const decline = group ? t("Not now") : t("Decline call");
  return (
    <Paper
      role="alertdialog"
      aria-label={group ? t("Voice chat") : t("Incoming call")}
      className={classes.incoming}
      withBorder
      shadow="lg"
      radius="lg"
      p="md"
    >
      <Group wrap="nowrap" gap="sm">
        <Box className={group ? undefined : classes.ringing}>
          <CustomAvatar
            avatarUrl={ring.caller.avatarUrl ?? undefined}
            name={caller}
            size={44}
            radius="xl"
          />
        </Box>
        <Box style={{ flex: 1, minWidth: 0 }}>
          <Text fw={600} truncate>
            {group ? ring.name : caller}
          </Text>
          <Text size="sm" c="dimmed" lineClamp={2}>
            {group ? t("{{name}} started a voice chat", { name: caller }) : t("is calling you")}
          </Text>
          {busy && (
            <Text size="xs" c="orange">
              {t("Your current call ends when you accept.")}
            </Text>
          )}
        </Box>
        <Tooltip label={decline} withArrow>
          <ActionIcon
            size={42}
            radius="xl"
            color={group ? "gray" : "red"}
            variant={group ? "light" : "filled"}
            onClick={() => callEngine.decline()}
            aria-label={decline}
          >
            {group ? <IconX size={20} /> : <IconPhoneOff size={20} />}
          </ActionIcon>
        </Tooltip>
        <Tooltip label={accept} withArrow>
          <ActionIcon
            size={42}
            radius="xl"
            color="green"
            variant="filled"
            onClick={() => callEngine.accept()}
            aria-label={accept}
          >
            <IconPhone size={20} />
          </ActionIcon>
        </Tooltip>
      </Group>
    </Paper>
  );
}

function useElapsed(since: string | null | undefined) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!since) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [since]);
  return since ? formatDuration(Math.max(0, now - new Date(since).getTime())) : null;
}

function CallBar() {
  const { t } = useTranslation();
  const phase = useCallState((s) => s.phase);
  const target = useCallState((s) => s.target);
  const call = useCallState((s) => s.call);
  const offline = useCallState((s) => s.offline);
  const muted = useCallState((s) => s.muted);
  const deafened = useCallState((s) => s.deafened);
  const listenOnly = useCallState((s) => s.listenOnly);
  const myPeerId = useCallState((s) => s.myPeerId);
  const soundboard = useCallState((s) => s.soundboard);
  const screenShare = useCallState((s) => s.screenShare);
  const musicTogether = useCallState((s) => s.musicTogether);
  const rooms = useRooms(target?.conversationId ?? "");
  const [collapsed, setCollapsed] = useState(false);
  const [settings, setSettings] = useState(false);
  const setChat = useSetAtom(activeChatAtom);
  const setDrawer = useSetAtom(friendsDrawerAtom);
  const group = target?.kind === "group";
  const elapsed = useElapsed(group ? call?.startedAt : call?.connectedAt);
  if (!target) return null;

  const status = offline
    ? t("Reconnecting…")
    : phase === "joining"
      ? t("Connecting…")
      : (elapsed ?? t("Ringing…"));
  const others = (call?.participants ?? []).filter((p) => p.peerId !== myPeerId);
  const mine = (call?.participants ?? []).find((p) => p.peerId === myPeerId);
  const active = phase === "active";
  const forced = call?.afk
    ? t("Everyone is muted in the AFK room")
    : mine?.silenced
      ? t("Muted by the group owner")
      : null;
  const hands = (call?.participants ?? [])
    .filter((p) => p.hand !== null)
    .sort((a, b) => a.hand! - b.hand!)
    .map((p) => p.peerId);
  const orderOf = (p: ICallParticipant) => (hands.length > 1 ? hands.indexOf(p.peerId) + 1 : 0);
  const micLabel = listenOnly
    ? t("Turn on microphone")
    : muted
      ? t("Unmute microphone")
      : t("Mute microphone");
  const soundLabel = deafened ? t("Turn sound on") : t("Turn sound off");
  const openChat = () => {
    setChat({ ...target });
    setDrawer(true);
  };

  return (
    <>
      <Paper
        className={classes.bar}
        withBorder
        shadow="lg"
        radius="lg"
        role="region"
        aria-label={t("Voice chat")}
      >
        <Group gap={6} wrap="nowrap" justify="space-between">
          <UnstyledButton onClick={openChat} className={classes.barTitle} title={t("Open chat")}>
            <Text size="sm" fw={600} truncate>
              {target.name ?? "?"}
              {group && call && rooms.length > 1 && ` · ${roomLabel(t, { name: call.roomName })}`}
            </Text>
            <Text
              size="xs"
              c={offline ? "orange" : elapsed ? "green" : "dimmed"}
              className={classes.time}
              aria-live="polite"
            >
              {status}
            </Text>
          </UnstyledButton>
          <Group gap={0} wrap="nowrap">
            <Tooltip label={t("Audio settings")} withArrow>
              <ActionIcon
                variant="subtle"
                color="gray"
                onClick={() => setSettings(true)}
                aria-label={t("Audio settings")}
              >
                <IconSettings size={16} />
              </ActionIcon>
            </Tooltip>
            <ActionIcon
              variant="subtle"
              color="gray"
              onClick={() => setCollapsed((c) => !c)}
              aria-expanded={!collapsed}
              aria-label={collapsed ? t("Show participants") : t("Hide participants")}
            >
              <IconChevronDown size={16} style={{ rotate: collapsed ? "180deg" : undefined }} />
            </ActionIcon>
          </Group>
        </Group>

        {!collapsed && call && (
          <Stack gap={2} mt={6} className={classes.people}>
            {mine && <Person p={mine} self order={orderOf(mine)} />}
            {others.map((p) => (
              <Person key={p.userId} p={p} order={orderOf(p)} />
            ))}
            {group && others.length === 0 && (
              <Text size="xs" c="dimmed" px={4}>
                {t("You are alone here. Others can join at any time.")}
              </Text>
            )}
          </Stack>
        )}

        <SharingInfo />
        {active && !call?.afk && (
          <Group gap="xs" justify="center" mt={8} wrap="nowrap">
            <ReactionsButton />
            {soundboard && <SoundboardButton />}
            {musicTogether && <MusicButton />}
            {screenShare && <ScreenButton />}
          </Group>
        )}
        <Group gap="xs" justify="center" mt={8} wrap="nowrap">
          <Tooltip label={forced ?? micLabel} withArrow>
            <ActionIcon
              size={36}
              radius="xl"
              variant={muted || forced ? "filled" : "light"}
              color={forced ? "orange" : muted ? "red" : "gray"}
              aria-disabled={!!forced}
              onClick={() => !forced && callEngine.setMuted(!muted)}
              aria-pressed={muted || !!forced}
              aria-label={forced ?? micLabel}
            >
              {muted || forced ? <IconMicrophoneOff size={18} /> : <IconMicrophone size={18} />}
            </ActionIcon>
          </Tooltip>
          <Tooltip label={soundLabel} withArrow>
            <ActionIcon
              size={36}
              radius="xl"
              variant={deafened ? "filled" : "light"}
              color={deafened ? "red" : "gray"}
              onClick={() => callEngine.setDeafened(!deafened)}
              aria-pressed={deafened}
              aria-label={soundLabel}
            >
              {deafened ? <IconHeadphonesOff size={18} /> : <IconHeadphones size={18} />}
            </ActionIcon>
          </Tooltip>
          <Tooltip label={t("Open chat")} withArrow>
            <ActionIcon
              size={36}
              radius="xl"
              variant="light"
              color="gray"
              onClick={openChat}
              aria-label={t("Open chat")}
            >
              <IconMessageCircle size={18} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label={t("Hang up")} withArrow>
            <ActionIcon
              size={36}
              radius="xl"
              color="red"
              variant="filled"
              onClick={() => callEngine.leave()}
              aria-label={t("Hang up")}
            >
              <IconPhoneOff size={18} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </Paper>
      <AudioSettings opened={settings} onClose={() => setSettings(false)} />
    </>
  );
}

/** Zeile, solange jemand den Bildschirm teilt. */
function SharingInfo() {
  const { t } = useTranslation();
  const call = useCallState((s) => s.call);
  const myPeerId = useCallState((s) => s.myPeerId);
  const sharing = useCallState((s) => s.sharing);
  const viewers = useCallState((s) => s.viewers);
  const watching = useCallState((s) => s.watching);
  const sharer = call?.participants.find((p) => p.screen && p.peerId !== myPeerId);
  if (sharing) {
    return (
      <Text size="xs" mt={6} className={classes.sharing}>
        {viewers
          ? t("You are sharing your screen, {{count}} watching.", { count: viewers })
          : t("You are sharing your screen. Nobody is watching yet.")}
      </Text>
    );
  }
  if (!sharer || watching) return null;
  return (
    <Group gap="xs" mt={6} wrap="nowrap" className={classes.sharing}>
      <Text size="xs" style={{ flex: 1, minWidth: 0 }}>
        {t("{{name}} is sharing the screen", { name: sharer.name ?? "?" })}
      </Text>
      <Button size="compact-xs" onClick={() => callEngine.watchScreen(sharer.userId)}>
        {t("Watch")}
      </Button>
    </Group>
  );
}

function Person({ p, self, order }: { p: ICallParticipant; self?: boolean; order: number }) {
  const { t } = useTranslation();
  const call = useCallState((s) => s.call);
  const canModerate = useCallState(
    (s) => !!s.call?.participants.find((o) => o.peerId === s.myPeerId)?.owner,
  );
  const speaking = useCallState((s) => s.speaking.includes(self ? "me" : p.peerId)) && !p.muted && !p.silenced;
  const link = useCallState((s) => s.peers[p.peerId]);
  const volume = useCallState((s) => s.prefs.volumes[p.userId] ?? 1);
  const sounding = useCallState((s) => s.sounding[p.peerId]);
  const boardMuted = useCallState((s) => !!s.prefs.mutedBoards[p.userId]);
  const soundboard = useCallState((s) => s.soundboard);
  const status = self || call?.afk
    ? null
    : p.lost
      ? t("Reconnecting…")
      : link === "failed"
        ? t("No connection")
        : link !== "connected"
          ? t("Connecting…")
          : null;
  return (
    <Group gap="xs" wrap="nowrap" className={classes.person} data-speaking={speaking || undefined}>
      <Box className={classes.avatar}>
        <CustomAvatar avatarUrl={p.avatarUrl ?? undefined} name={p.name ?? "?"} size={26} radius="xl" />
      </Box>
      <Box style={{ flex: 1, minWidth: 0 }}>
        <Text size="sm" truncate>
          {p.name}
          {self && (
            <Text span size="xs" c="dimmed">
              {" "}
              ({t("you")})
            </Text>
          )}
        </Text>
        {status && (
          <Text size="xs" c={link === "failed" ? "red" : "dimmed"} lh={1.2}>
            {status}
          </Text>
        )}
      </Box>
      {sounding && (
        <span className={classes.sounding} aria-hidden>
          {sounding}
        </span>
      )}
      <StateIcons p={p} order={order} />
      {!self && (
        <Menu position="top-end" withinPortal zIndex={420} closeOnItemClick={false}>
          <Menu.Target>
            <ActionIcon
              variant="subtle"
              color="gray"
              size="sm"
              aria-label={t("Volume of {{name}}", { name: p.name ?? "?" })}
            >
              {volume === 0 ? <IconVolumeOff size={15} /> : <IconVolume size={15} />}
            </ActionIcon>
          </Menu.Target>
          <Menu.Dropdown w={236}>
            <Box p="xs">
            <Text size="xs" mb={6}>
              {t("Volume of {{name}}", { name: p.name ?? "?" })}
            </Text>
            <Slider
              value={Math.round(volume * 100)}
              onChange={(v) => callEngine.setVolume(p.userId, v / 100)}
              label={(v) => `${v} %`}
              thumbLabel={t("Volume of {{name}}", { name: p.name ?? "?" })}
            />
            {soundboard && (
              <Switch
                mt="sm"
                size="xs"
                label={t("Mute this person's soundboard")}
                checked={boardMuted}
                onChange={(e) => callEngine.setBoardMuted(p.userId, e.currentTarget.checked)}
              />
            )}
            </Box>
            {canModerate && call && (
              <>
                <Menu.Divider />
                <ModerationItems conversationId={call.conversationId} roomId={call.roomId} p={p} />
              </>
            )}
          </Menu.Dropdown>
        </Menu>
      )}
    </Group>
  );
}

export function AudioSettings({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const micId = useCallState((s) => s.prefs.micId);
  const speakerId = useCallState((s) => s.prefs.speakerId);
  const noise = useCallState((s) => s.prefs.noise);
  const noiseFallback = useCallState((s) => s.noiseFallback);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  /** Erst nach der ersten Freigabe nennt der Browser die Namen der Geräte */
  const [asked, setAsked] = useState(0);

  useEffect(() => {
    if (!opened || !navigator.mediaDevices?.enumerateDevices) return;
    const load = () =>
      navigator.mediaDevices
        .enumerateDevices()
        .then(setDevices)
        .catch(() => undefined);
    void load();
    navigator.mediaDevices.addEventListener("devicechange", load);
    return () => navigator.mediaDevices.removeEventListener("devicechange", load);
  }, [opened, asked]);

  const options = (kind: MediaDeviceKind) => [
    { value: "", label: t("System default") },
    ...devices
      .filter((d) => d.kind === kind && d.deviceId && d.deviceId !== "default")
      .map((d, i) => ({ value: d.deviceId, label: d.label || `${t("Device")} ${i + 1}` })),
  ];
  const known = (kind: MediaDeviceKind, id: string) =>
    options(kind).some((o) => o.value === id) ? id : "";

  const noiseHint: Record<NoiseMode, string> = {
    strong: t("Also removes keyboard clicks and other sudden noises."),
    browser: t("Removes steady noise such as fans. Voices sound the most natural."),
    off: t("Good for music and instruments. Others hear all background noise."),
  };

  return (
    <Modal opened={opened} onClose={onClose} title={t("Audio settings")} size="sm" zIndex={430}>
      <Stack gap="md">
        <Select
          label={t("Microphone")}
          data={options("audioinput")}
          value={known("audioinput", micId)}
          onChange={(v) => void callEngine.setMic(v ?? "")}
          allowDeselect={false}
          comboboxProps={{ zIndex: 440 }}
        />
        <Box>
          <Select
            label={t("Noise suppression")}
            description={noiseHint[noise]}
            data={[
              { value: "strong", label: t("Strong") },
              { value: "browser", label: t("Standard") },
              { value: "off", label: t("Off") },
            ]}
            value={noise}
            onChange={(v) => v && callEngine.setNoise(v as NoiseMode)}
            allowDeselect={false}
            comboboxProps={{ zIndex: 440 }}
          />
          {noiseFallback && (
            <Text size="xs" c="orange" mt={4}>
              {t("“Strong” does not work in this browser. The standard filter is used instead.")}
            </Text>
          )}
        </Box>
        {callEngine.canPickSpeaker ? (
          <Select
            label={t("Speaker or headphones")}
            data={options("audiooutput")}
            value={known("audiooutput", speakerId)}
            onChange={(v) => callEngine.setSpeaker(v ?? "")}
            allowDeselect={false}
            comboboxProps={{ zIndex: 440 }}
          />
        ) : (
          <Text size="sm" c="dimmed">
            {t("This browser uses the speaker chosen in the system settings.")}
          </Text>
        )}
        <MicTest onRecorded={() => setAsked((n) => n + 1)} />
      </Stack>
    </Modal>
  );
}

// --------------------------------------------------------------- im Chat

/** Einzelchat bei Bedarf anlegen und anrufen. */
export function useCallPerson() {
  const { t } = useTranslation();
  return async (p: { userId: string; name: string | null; avatarUrl: string | null }) => {
    try {
      const { conversationId } = await openDirectChat(p.userId);
      await callEngine.join({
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
}

export function CallButton({ target, isOwner }: { target: CallTarget; isOwner: boolean }) {
  const { t } = useTranslation();
  const rooms = useRooms(target.conversationId);
  const inThis = useCallState(
    (s) => s.phase !== "idle" && s.target?.conversationId === target.conversationId,
  );
  const running = useCallState((s) =>
    Object.values(s.calls).some((c) => c.conversationId === target.conversationId),
  );
  const label =
    target.kind === "direct" ? t("Call") : running ? t("Join voice chat") : t("Start voice chat");
  if (target.kind === "group" && (rooms.length > 1 || (isOwner && inThis))) {
    return (
      <Popover position="bottom-end" withinPortal zIndex={400} shadow="lg" radius="md" width={300}>
        <Popover.Target>
          <Tooltip label={t("Voice rooms")} withArrow>
            <ActionIcon variant="subtle" color={running ? "green" : "gray"} aria-label={t("Voice rooms")}>
              <IconPhone size={18} />
            </ActionIcon>
          </Tooltip>
        </Popover.Target>
        <Popover.Dropdown p="sm">
          <GroupRooms group={{ id: target.conversationId, name: target.name, isOwner }} />
        </Popover.Dropdown>
      </Popover>
    );
  }
  if (inThis) return null;
  return (
    <Tooltip label={label} withArrow>
      <ActionIcon
        variant="subtle"
        color={running ? "green" : "gray"}
        onClick={() => void callEngine.join(target)}
        aria-label={label}
      >
        <IconPhone size={18} />
      </ActionIcon>
    </Tooltip>
  );
}

/** Hinweis unter dem Chat-Kopf, solange ein Voice-Chat läuft. */
export function CallStrip({ target }: { target: CallTarget }) {
  const calls = useCallState((s) => s.calls);
  const inThis = useCallState(
    (s) => s.phase !== "idle" && s.target?.conversationId === target.conversationId,
  );
  // Im Gespräch wechselt man über die Raumliste
  if (inThis) return null;
  return Object.values(calls)
    .filter((c) => c.conversationId === target.conversationId && !c.afk)
    .map((c) => <RoomStrip key={c.roomId} target={{ ...target, roomId: c.roomId }} call={c} />);
}

function RoomStrip({ target, call }: { target: CallTarget; call: ICall }) {
  const { t } = useTranslation();
  const ringing = useCallState((s) => s.ring?.callId === call.id);
  const rooms = useRooms(target.conversationId);
  const names = call.participants.map((p) => p.name ?? "?").join(", ");
  return (
    <Group gap="sm" wrap="nowrap" className={classes.strip}>
      <Avatar.Group spacing="xs">
        {call.participants.slice(0, 4).map((p) => (
          <CustomAvatar
            key={p.peerId}
            avatarUrl={p.avatarUrl ?? undefined}
            name={p.name ?? "?"}
            size={24}
            radius="xl"
          />
        ))}
      </Avatar.Group>
      <Text size="xs" style={{ flex: 1, minWidth: 0 }} truncate title={names}>
        {rooms.length > 1
          ? `${roomLabel(t, { name: call.roomName })}: ${names}`
          : t("Voice chat: {{names}}", { names })}
      </Text>
      <Button
        size="compact-xs"
        color="green"
        leftSection={<IconPhone size={13} />}
        onClick={() => (ringing ? callEngine.accept() : void callEngine.join(target, true))}
      >
        {t("Join")}
      </Button>
    </Group>
  );
}

/** Kleines Zeichen in der Gruppenliste: hier läuft ein Voice-Chat. */
export function CallBadge({ conversationId }: { conversationId: string }) {
  const { t } = useTranslation();
  const count = useCallState((s) =>
    Object.values(s.calls)
      .filter((c) => c.conversationId === conversationId)
      .reduce((n, c) => n + c.participants.length, 0),
  );
  if (!count) return null;
  return (
    <Tooltip label={t("Voice chat running")} withArrow>
      <Group gap={2} wrap="nowrap" c="green" aria-label={t("Voice chat running")}>
        <IconPhone size={14} />
        <Text size="xs" fw={600}>
          {count}
        </Text>
      </Group>
    </Tooltip>
  );
}
