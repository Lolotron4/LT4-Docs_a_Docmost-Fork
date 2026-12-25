// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Soundboard in der Gesprächsleiste: Sounds abspielen, eigene hinzufügen, stummschalten.
import { useEffect, useRef, useState } from "react";
import {
  ActionIcon,
  Box,
  Button,
  FileInput,
  Group,
  Modal,
  Popover,
  ScrollArea,
  Slider,
  Stack,
  Text,
  TextInput,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import {
  IconPlayerPlay,
  IconPlayerStop,
  IconPlus,
  IconTrash,
  IconUpload,
  IconVolume,
  IconVolumeOff,
  IconMusicBolt,
} from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import api from "@/lib/api-client";
import { callEngine, useCallState } from "./call-engine";
import { BUILTIN_SOUNDS, levelGain, MAX_SOUND_SECONDS } from "./call-sounds";
import { cutSound, encodeSound, readSoundFile } from "./sound-file";
import { errorText } from "./friends-service";
import classes from "./call.module.css";

const SOUNDS_KEY = "lt4-call-sounds";
const MAX_NAME = 24;
const EMOJIS = [
  "🔊", "😂", "😱", "😭", "😎", "🤡", "💀", "👻", "🐔", "🐐", "🐱", "🐶",
  "🎵", "🎸", "🔔", "🚨", "🔥", "💣", "⛏️", "🎮", "🏆", "👀", "👍", "❤️",
];

interface OwnSound {
  id: string;
  name: string;
  emoji: string;
}

export function SoundboardButton() {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
  const [adding, setAdding] = useState(false);
  const muted = useCallState((s) => s.prefs.soundsMuted);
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
        closeOnClickOutside={!adding}
        closeOnEscape={!adding}
        trapFocus={!adding}
      >
        <Popover.Target>
          <Tooltip label={t("Soundboard")} withArrow>
            <ActionIcon
              size={36}
              radius="xl"
              variant="light"
              color="gray"
              onClick={() => setOpened((o) => !o)}
              aria-label={t("Soundboard")}
            >
              {muted ? <IconVolumeOff size={18} /> : <IconMusicBolt size={18} />}
            </ActionIcon>
          </Tooltip>
        </Popover.Target>
        <Popover.Dropdown p="sm" className={classes.board} aria-label={t("Soundboard")}>
          <Board onAdd={() => setAdding(true)} />
        </Popover.Dropdown>
      </Popover>
      <AddSound opened={adding} onClose={() => setAdding(false)} />
    </>
  );
}

function Board({ onAdd }: { onAdd: () => void }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const muted = useCallState((s) => s.prefs.soundsMuted);
  const volume = useCallState((s) => s.prefs.soundVolume);
  const [editMode, setEditing] = useState(false);
  const own = useQuery({
    queryKey: [SOUNDS_KEY],
    queryFn: async () =>
      (await api.post<{ items: OwnSound[]; max: number }>("/lt4-friends/sounds")).data,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.post("/lt4-friends/sounds/delete", { id }),
    onSettled: () => client.invalidateQueries({ queryKey: [SOUNDS_KEY] }),
    onError: (err) => notifications.show({ color: "red", message: t(errorText(err)) }),
  });
  const items = own.data?.items ?? [];
  // Nach dem Löschen des letzten Sounds von selbst zurück
  const editing = editMode && items.length > 0;
  const muteLabel = muted ? t("Unmute soundboard") : t("Mute soundboard");
  return (
    <Stack gap="xs">
      <Group gap="xs" wrap="nowrap">
        <Text fw={600} size="sm">
          {t("Soundboard")}
        </Text>
        <Slider
          style={{ flex: 1 }}
          size="sm"
          value={muted ? 0 : Math.round(volume * 100)}
          onChange={(v) => callEngine.setSoundVolume(v / 100)}
          label={(v) => `${v} %`}
          thumbLabel={t("Soundboard volume")}
        />
        <Tooltip label={muteLabel} withArrow zIndex={440}>
          <ActionIcon
            variant={muted ? "filled" : "subtle"}
            color={muted ? "red" : "gray"}
            onClick={() => callEngine.setSoundsMuted(!muted)}
            aria-pressed={muted}
            aria-label={muteLabel}
          >
            {muted ? <IconVolumeOff size={18} /> : <IconVolume size={18} />}
          </ActionIcon>
        </Tooltip>
      </Group>
      {muted && (
        <Text size="xs" c="dimmed">
          {t("You do not hear any sounds. The others still hear them.")}
        </Text>
      )}
      <ScrollArea.Autosize mah="min(380px, 55vh)" type="auto" offsetScrollbars="present">
        <Stack gap="xs">
          <div className={classes.sounds}>
            {BUILTIN_SOUNDS.map((s) => (
              <SoundButton
                key={s.id}
                emoji={s.emoji}
                name={t(s.label)}
                onClick={() => void callEngine.playSound(s.id)}
              />
            ))}
          </div>
          <Group justify="space-between" gap="xs">
            <Text size="xs" fw={600} c="dimmed">
              {t("My sounds")}
            </Text>
            {items.length > 0 && (
              <Button size="compact-xs" variant="subtle" onClick={() => setEditing(!editing)}>
                {editing ? t("Done") : t("Edit")}
              </Button>
            )}
          </Group>
          {own.isError && (
            <Text size="xs" c="red">
              {t(errorText(own.error))}
            </Text>
          )}
          <div className={classes.sounds}>
            {items.map((s) => (
              <Box key={s.id} pos="relative">
                <SoundButton
                  emoji={s.emoji}
                  name={s.name}
                  disabled={editing}
                  onClick={() => void callEngine.playSound(s.id)}
                />
                {editing && (
                  <ActionIcon
                    className={classes.soundDelete}
                    size="sm"
                    radius="xl"
                    color="red"
                    variant="filled"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(s.id)}
                    aria-label={t("Delete “{{name}}”", { name: s.name })}
                  >
                    <IconTrash size={12} />
                  </ActionIcon>
                )}
              </Box>
            ))}
            {!editing && own.data && items.length < own.data.max && (
              <UnstyledButton
                className={classes.sound}
                onClick={onAdd}
                aria-label={t("Add sound")}
              >
                <IconPlus size={20} />
                <Text size="xs" truncate w="100%" ta="center">
                  {t("New")}
                </Text>
              </UnstyledButton>
            )}
          </div>
        </Stack>
      </ScrollArea.Autosize>
    </Stack>
  );
}

function SoundButton({
  emoji,
  name,
  disabled,
  onClick,
}: {
  emoji: string;
  name: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <UnstyledButton className={classes.sound} onClick={onClick} disabled={disabled} title={name}>
      <span className={classes.soundEmoji} aria-hidden>
        {emoji}
      </span>
      <Text size="xs" truncate w="100%" ta="center">
        {name}
      </Text>
    </UnstyledButton>
  );
}

// ------------------------------------------------------- Eigener Sound

function AddSound({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Modal opened={opened} onClose={onClose} title={t("Add sound")} size="sm" zIndex={430}>
      <AddSoundForm onClose={onClose} />
    </Modal>
  );
}

function AddSoundForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [audio, setAudio] = useState<AudioBuffer | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState(EMOJIS[0]);
  const [start, setStart] = useState(0);
  const preview = usePreview();
  const turn = useRef(0);

  const seconds = Math.min(audio?.duration ?? 0, MAX_SOUND_SECONDS);
  const lastStart = Math.max(0, (audio?.duration ?? 0) - MAX_SOUND_SECONDS);

  const pick = async (next: File | null) => {
    const mine = ++turn.current;
    preview.stop();
    setFile(next);
    setAudio(null);
    setError(null);
    setStart(0);
    setReading(!!next);
    if (!next) return;
    try {
      const buffer = await readSoundFile(next);
      if (mine !== turn.current) return;
      setAudio(buffer);
      setName((n) => n || [...next.name.replace(/\.[^.]+$/, "")].slice(0, MAX_NAME).join(""));
    } catch (err) {
      if (mine === turn.current) setError((err as Error).message);
    } finally {
      if (mine === turn.current) setReading(false);
    }
  };

  const save = useMutation({
    mutationFn: async () => {
      preview.stop();
      const fd = new FormData();
      fd.append("name", name.trim());
      fd.append("emoji", emoji);
      fd.append("file", await encodeSound(cutSound(audio!, start, seconds)), "sound.mp3");
      await api.post("/lt4-friends/sounds/add", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: [SOUNDS_KEY] });
      onClose();
    },
    onError: (err) => setError(errorText(err)),
  });

  return (
    <Stack gap="sm">
      <FileInput
        label={t("Audio file")}
        description={t("MP3, WAV, OGG and other formats, up to {{n}} seconds of it", {
          n: MAX_SOUND_SECONDS,
        })}
        placeholder={t("Choose file")}
        accept="audio/*"
        leftSection={<IconUpload size={16} />}
        clearable
        value={file}
        disabled={save.isPending}
        onChange={(f) => void pick(f)}
        error={error ? t(error) : undefined}
      />
      {reading && (
        <Text size="sm" c="dimmed">
          {t("Reading file…")}
        </Text>
      )}
      {audio && (
        <>
          {lastStart > 0 && (
            <div>
              <Text size="sm" fw={500}>
                {t("Section: {{from}} to {{to}} s", {
                  from: start.toFixed(1),
                  to: (start + seconds).toFixed(1),
                })}
              </Text>
              <Slider
                min={0}
                max={lastStart}
                step={0.1}
                value={start}
                onChange={(v) => {
                  preview.stop();
                  setStart(v);
                }}
                label={(v) => `${v.toFixed(1)} s`}
                thumbLabel={t("Start of the section")}
              />
            </div>
          )}
          <Button
            variant="default"
            leftSection={
              preview.playing ? <IconPlayerStop size={16} /> : <IconPlayerPlay size={16} />
            }
            onClick={() =>
              preview.playing ? preview.stop() : preview.play(cutSound(audio, start, seconds))
            }
          >
            {preview.playing ? t("Stop") : t("Listen (only you)")}
          </Button>
        </>
      )}
      <TextInput
        label={t("Name")}
        value={name}
        maxLength={MAX_NAME}
        onChange={(e) => setName(e.currentTarget.value)}
      />
      <div>
        <Text size="sm" fw={500} mb={4}>
          {t("Icon")}
        </Text>
        <div className={classes.emojis} role="radiogroup" aria-label={t("Icon")}>
          {EMOJIS.map((e) => (
            <UnstyledButton
              key={e}
              role="radio"
              aria-checked={e === emoji}
              aria-label={e}
              className={classes.emoji}
              onClick={() => setEmoji(e)}
            >
              {e}
            </UnstyledButton>
          ))}
        </div>
      </div>
      <Text size="xs" c="dimmed">
        {t("Only you can play this sound. Everyone in the voice chat hears it.")}
      </Text>
      <Group justify="flex-end" gap="xs">
        <Button variant="default" onClick={onClose}>
          {t("Cancel")}
        </Button>
        <Button
          disabled={!audio || !name.trim()}
          loading={save.isPending}
          onClick={() => save.mutate()}
        >
          {t("Save")}
        </Button>
      </Group>
    </Stack>
  );
}

/** Vorhören, nur für einen selbst. */
function usePreview() {
  const ctx = useRef<AudioContext | null>(null);
  const [playing, setPlaying] = useState(false);
  const stop = () => {
    void ctx.current?.close().catch(() => undefined);
    ctx.current = null;
    setPlaying(false);
  };
  const play = (channels: Float32Array[]) => {
    stop();
    const c = new AudioContext();
    ctx.current = c;
    const buffer = c.createBuffer(channels.length, channels[0].length, 44100);
    channels.forEach((data, i) => buffer.getChannelData(i).set(data));
    const src = c.createBufferSource();
    const gain = c.createGain();
    src.buffer = buffer;
    gain.gain.value = levelGain(channels) * callEngine.getState().prefs.soundVolume;
    src.connect(gain).connect(c.destination);
    src.onended = () => {
      if (ctx.current === c) stop();
    };
    src.start();
    setPlaying(true);
  };
  useEffect(
    () => () => {
      void ctx.current?.close().catch(() => undefined);
    },
    [],
  );
  return { playing, play, stop };
}
