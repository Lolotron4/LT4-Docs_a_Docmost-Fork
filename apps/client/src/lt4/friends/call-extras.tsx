// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Zusätzliche Knöpfe der Gesprächsleiste: Reaktionen, gemeinsame Musik, Bildschirm teilen.
import { useMemo, useState } from "react";
import {
  ActionIcon,
  Box,
  Button,
  Group,
  Menu,
  Popover,
  ScrollArea,
  Stack,
  Switch,
  Text,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import {
  IconDeviceGamepad2,
  IconFileText,
  IconFolder,
  IconMoodSmile,
  IconMusic,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconPlayerSkipBackFilled,
  IconPlayerSkipForwardFilled,
  IconRadio,
  IconScreenShare,
  IconScreenShareOff,
  IconTrash,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import api from "@/lib/api-client";
import { VolumeControl } from "../music/music-controls";
import { useMusicState } from "../music/music-engine";
import { MusicLibraryModal, type MusicLibrary, type MusicLibraryItem } from "../music/music-library-modal";
import { MusicStreamModal } from "../music/music-dialogs";
import { inspectStream } from "../music/music-api";
import { callEngine, useCallState } from "./call-engine";
import { canShareScreen } from "./call-screen";
import classes from "./call.module.css";

/** Gleiche Liste wie REACTIONS in call.service.ts. */
const REACTIONS = ["👍", "👎", "😂", "❤️", "👏", "🎉", "😮", "🤔"];

const round = { size: 36, radius: "xl", variant: "light", color: "gray" } as const;

export function ReactionsButton() {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
  const hand = useCallState((s) => s.handRaised);
  const label = t("Reactions and raise hand");
  return (
    <Popover opened={opened} onChange={setOpened} position="top" withinPortal zIndex={420} shadow="lg" radius="lg" trapFocus>
      <Popover.Target>
        <Tooltip label={label} withArrow>
          <ActionIcon
            {...round}
            variant={hand ? "filled" : "light"}
            color={hand ? "yellow" : "gray"}
            onClick={() => setOpened((o) => !o)}
            aria-label={label}
          >
            {hand ? <span aria-hidden>✋</span> : <IconMoodSmile size={18} />}
          </ActionIcon>
        </Tooltip>
      </Popover.Target>
      <Popover.Dropdown p="xs">
        <Stack gap="xs">
          <Button
            size="xs"
            variant={hand ? "filled" : "light"}
            color="yellow"
            leftSection={<span aria-hidden>✋</span>}
            aria-pressed={hand}
            onClick={() => {
              callEngine.setHand(!hand);
              setOpened(false);
            }}
          >
            {hand ? t("Lower hand") : t("Raise hand")}
          </Button>
          <Box className={classes.reactions}>
            {REACTIONS.map((e) => (
              <UnstyledButton
                key={e}
                className={classes.emoji}
                onClick={() => callEngine.react(e)}
                aria-label={t("React with {{emoji}}", { emoji: e })}
              >
                {e}
              </UnstyledButton>
            ))}
          </Box>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}

export function ScreenButton() {
  const { t } = useTranslation();
  const sharing = useCallState((s) => s.sharing);
  // Handys können ihren Bildschirm im Browser nicht teilen
  if (!canShareScreen()) return null;
  if (sharing) {
    return (
      <Tooltip label={t("Stop screen sharing")} withArrow>
        <ActionIcon
          {...round}
          variant="filled"
          color="blue"
          onClick={() => callEngine.stopSharing()}
          aria-label={t("Stop screen sharing")}
        >
          <IconScreenShareOff size={18} />
        </ActionIcon>
      </Tooltip>
    );
  }
  return (
    <Menu position="top" withinPortal zIndex={420}>
      <Menu.Target>
        <Tooltip label={t("Share screen")} withArrow>
          <ActionIcon {...round} aria-label={t("Share screen")}>
            <IconScreenShare size={18} />
          </ActionIcon>
        </Tooltip>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>{t("Share screen")}</Menu.Label>
        <Menu.Item leftSection={<IconFileText size={16} />} onClick={() => void callEngine.shareScreen("sharp")}>
          {t("Text and pages (sharp)")}
        </Menu.Item>
        <Menu.Item leftSection={<IconDeviceGamepad2 size={16} />} onClick={() => void callEngine.shareScreen("smooth")}>
          {t("Games and videos (smooth)")}
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}

// --------------------------------------------------------------- Musik

const library: MusicLibrary<unknown> = {
  spaces: async () => (await api.post("/music/library/spaces", { kind: "audio" })).data,
  list: async (query, offset, spaceId) =>
    (await api.post("/music/library", { kind: "audio", query, offset, spaceId, limit: 50 })).data,
  // Hier wird nichts auf eine Seite kopiert
  add: async () => null,
};

export function MusicButton() {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
  const [dialog, setDialog] = useState<"library" | "stream" | null>(null);
  const playing = useCallState((s) => !!s.music?.playing);
  const label = t("Listen to music together");
  const addFiles = (items: MusicLibraryItem[]) => {
    setDialog(null);
    callEngine.addMusic(
      items.map((f) => ({
        kind: "file" as const,
        src: "",
        attachmentId: f.id,
        name: f.fileName.replace(/\.[^.]+$/, ""),
        artist: "",
        durationSec: 0,
      })),
    );
  };
  return (
    <>
      <Popover
        opened={opened}
        onChange={setOpened}
        position="top-start"
        withinPortal
        zIndex={420}
        shadow="lg"
        radius="lg"
        closeOnClickOutside={!dialog}
        closeOnEscape={!dialog}
        trapFocus={!dialog}
      >
        <Popover.Target>
          <Tooltip label={label} withArrow>
            <ActionIcon {...round} color={playing ? "blue" : "gray"} onClick={() => setOpened((o) => !o)} aria-label={label}>
              <IconMusic size={18} />
            </ActionIcon>
          </Tooltip>
        </Popover.Target>
        <Popover.Dropdown p="sm" className={classes.board} aria-label={label}>
          <MusicPanel onAdd={setDialog} />
        </Popover.Dropdown>
      </Popover>
      <MusicLibraryModal
        opened={dialog === "library"}
        onClose={() => setDialog(null)}
        library={library}
        onAdd={addFiles}
        zIndex={430}
      />
      <MusicStreamModal
        opened={dialog === "stream"}
        onClose={() => setDialog(null)}
        inspect={inspectStream}
        onAdd={(tracks) => {
          setDialog(null);
          callEngine.addMusic(tracks);
        }}
        zIndex={430}
      />
    </>
  );
}

function MusicPanel({ onAdd }: { onAdd: (dialog: "library" | "stream") => void }) {
  const { t } = useTranslation();
  const music = useCallState((s) => s.music);
  const hearing = useCallState((s) => s.hearing);
  const player = useMusicState();
  const current = music?.tracks[music.index];
  const send = (action: string, trackId?: string) => callEngine.musicCommand({ action, trackId });
  const list = useMemo(() => music?.tracks ?? [], [music]);
  return (
    <Stack gap="xs">
      <Text fw={600} size="sm">
        {t("Listen to music together")}
      </Text>
      {!music || !current ? (
        <Text size="xs" c="dimmed">
          {t(
            "Plays for everyone in the voice chat at the same time. Everyone can control it and sets their own volume.",
          )}
        </Text>
      ) : (
        <>
          <Box>
            <Text size="sm" fw={500} truncate title={current.name}>
              {current.name}
            </Text>
            <Text size="xs" c="dimmed" truncate>
              {[current.artist, current.addedBy && t("added by {{name}}", { name: current.addedBy })]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </Box>
          <Group gap="xs" wrap="nowrap" justify="space-between">
            <Group gap={2} wrap="nowrap">
              <ActionIcon variant="subtle" color="gray" onClick={() => send("prev")} aria-label={t("Previous track")}>
                <IconPlayerSkipBackFilled size={16} />
              </ActionIcon>
              <ActionIcon
                radius="xl"
                size={34}
                onClick={() => send(music.playing ? "pause" : "play")}
                aria-label={music.playing ? t("Pause for everyone") : t("Play for everyone")}
              >
                {music.playing ? <IconPlayerPauseFilled size={16} /> : <IconPlayerPlayFilled size={16} />}
              </ActionIcon>
              <ActionIcon
                variant="subtle"
                color="gray"
                disabled={list.length < 2}
                onClick={() => send("next")}
                aria-label={t("Next track")}
              >
                <IconPlayerSkipForwardFilled size={16} />
              </ActionIcon>
            </Group>
            {hearing && <VolumeControl state={player} />}
          </Group>
          <Switch
            size="xs"
            label={t("Listen along")}
            checked={hearing}
            onChange={(e) => callEngine.setHearing(e.currentTarget.checked)}
          />
          {hearing && player.error && (
            <Text size="xs" c="red">
              {t(player.error)}
            </Text>
          )}
          <ScrollArea.Autosize mah={180} type="auto">
            <Stack gap={0}>
              {list.map((tr) => (
                <Group key={tr.trackId} gap={4} wrap="nowrap" className={classes.track} data-active={tr === current || undefined}>
                  <UnstyledButton
                    style={{ flex: 1, minWidth: 0 }}
                    onClick={() => send("play", tr.trackId)}
                    aria-label={t("Play {{name}}", { name: tr.name })}
                  >
                    <Text size="xs" truncate>
                      {tr.name}
                    </Text>
                  </UnstyledButton>
                  <ActionIcon
                    size="xs"
                    variant="subtle"
                    color="gray"
                    onClick={() => send("remove", tr.trackId)}
                    aria-label={t("Remove {{name}}", { name: tr.name })}
                  >
                    <IconTrash size={13} />
                  </ActionIcon>
                </Group>
              ))}
            </Stack>
          </ScrollArea.Autosize>
        </>
      )}
      <Group gap="xs">
        <Button size="compact-xs" variant="light" leftSection={<IconFolder size={13} />} onClick={() => onAdd("library")}>
          {t("Saved music")}
        </Button>
        <Button size="compact-xs" variant="light" leftSection={<IconRadio size={13} />} onClick={() => onAdd("stream")}>
          {t("Web radio")}
        </Button>
        {!!list.length && (
          <Button size="compact-xs" variant="subtle" color="red" onClick={() => send("clear")}>
            {t("Stop for everyone")}
          </Button>
        )}
      </Group>
    </Stack>
  );
}
