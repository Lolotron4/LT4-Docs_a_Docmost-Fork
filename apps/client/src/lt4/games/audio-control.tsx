// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Musik und Soundeffekte im Spielfenster, je Spiel oder für alle Spiele schaltbar. Die Musik ist von sich aus aus,
// die Effekte sind an. Gemerkt wird es in diesem Browser. Läuft der Musik-Player, schweigt die Spielmusik.
import { ReactNode, useEffect, useRef } from "react";
import { ActionIcon, Divider, Group, Popover, Slider, Stack, Switch, Text, Tooltip } from "@mantine/core";
import { IconAdjustmentsHorizontal, IconMusic, IconMusicOff, IconVolume, IconVolumeOff } from "@tabler/icons-react";
import { useAtom } from "jotai";
import { atomWithStorage, createJSONStorage } from "jotai/utils";
import { useTranslation } from "react-i18next";
import { useMusicRunning } from "./game-music-player";
import { playSound, setSoundLevel } from "./game-sound";
import { GameMusic } from "./music-player";

interface AudioSettings {
  all: boolean;
  /** Ausnahmen je Spiel */
  games: Record<string, boolean>;
  volume: number;
}
const stored = (key: string, first: AudioSettings) => atomWithStorage<AudioSettings>(key, first, createJSONStorage<AudioSettings>(() => localStorage), { getOnInit: true });
const musicAtom = stored("lt4GameMusic", { all: false, games: {}, volume: 50 });
const soundAtom = stored("lt4GameSound", { all: true, games: {}, volume: 60 });

function useAudio(atom: typeof musicAtom, game: string) {
  const [value, set] = useAtom(atom);
  const on = value.games[game] ?? value.all;
  return {
    on, all: value.all, volume: value.volume,
    toggle: () => set((m) => ({ ...m, games: { ...m.games, [game]: !on } })),
    setAll: (all: boolean) => set((m) => ({ ...m, all, games: {} })),
    setVolume: (volume: number) => set((m) => ({ ...m, volume })),
  };
}
type Audio = ReturnType<typeof useAudio>;

function Toggle({ audio, label, icons, id, silent }: { audio: Audio; label: string; icons: [ReactNode, ReactNode]; id: string; silent?: boolean }) {
  return (
    <Tooltip label={label} withArrow multiline maw={260} zIndex={450}>
      <ActionIcon variant={audio.on ? "light" : "subtle"} color={audio.on && !silent ? undefined : "gray"} aria-label={label} aria-pressed={audio.on} data-audio={id} onClick={(e) => { e.currentTarget.blur(); audio.toggle(); }}>
        {icons[audio.on && !silent ? 0 : 1]}
      </ActionIcon>
    </Tooltip>
  );
}
function Settings({ audio, title, note, volumeLabel, onVolume }: { audio: Audio; title: string; note?: string; volumeLabel: string; onVolume?: () => void }) {
  const { t } = useTranslation();
  return (
    <Stack gap="xs" role="group" aria-label={title}>
      <Text size="sm" fw={600}>{title}</Text>
      {note && <Text size="xs" c="dimmed">{note}</Text>}
      <Switch size="sm" checked={audio.on} onChange={audio.toggle} label={t("In this game")} />
      <Switch size="sm" checked={audio.all} onChange={(e) => audio.setAll(e.currentTarget.checked)} label={t("In all games")} />
      <Slider value={audio.volume} onChange={audio.setVolume} onChangeEnd={onVolume} min={5} max={100} step={5} label={(v) => `${v} %`} thumbLabel={volumeLabel} />
    </Stack>
  );
}

export function AudioControl({ game, opened, setOpened }: { game: string; opened: boolean; setOpened: (x: boolean) => void }) {
  const { t } = useTranslation();
  const music = useAudio(musicAtom, game);
  const sound = useAudio(soundAtom, game);
  const silent = useMusicRunning() && music.on;
  const silentText = t("Game music stays off while the music player is playing.");
  const player = useRef<GameMusic | null>(null);
  const volume = useRef(music.volume);
  volume.current = music.volume;
  useEffect(() => {
    if (!music.on || silent || typeof AudioContext === "undefined") return;
    const p = new GameMusic(game, volume.current);
    player.current = p;
    return () => {
      player.current = null;
      p.stop();
    };
  }, [music.on, silent, game]);
  useEffect(() => player.current?.volume(music.volume), [music.volume]);
  useEffect(() => {
    setSoundLevel(sound.on ? sound.volume : 0);
    return () => setSoundLevel(0);
  }, [sound.on, sound.volume]);
  return (
    <Group gap={2} wrap="nowrap">
      <Toggle audio={music} id="music" silent={silent} label={silent ? silentText : music.on ? t("Turn off the music") : t("Turn on the music")} icons={[<IconMusic key="on" size={18} />, <IconMusicOff key="off" size={18} />]} />
      <Toggle audio={sound} id="sound" label={sound.on ? t("Turn off the sound effects") : t("Turn on the sound effects")} icons={[<IconVolume key="on" size={18} />, <IconVolumeOff key="off" size={18} />]} />
      <Popover opened={opened} onChange={setOpened} position="bottom-end" withArrow shadow="md" zIndex={440} width={240} trapFocus returnFocus>
        <Popover.Target>
          <ActionIcon variant="subtle" color="gray" aria-label={t("Music and sound settings")} aria-expanded={opened} onClick={() => setOpened(!opened)}><IconAdjustmentsHorizontal size={18} /></ActionIcon>
        </Popover.Target>
        <Popover.Dropdown onKeyDown={(e) => e.stopPropagation()}>
          <Stack gap="md">
            <Settings audio={music} title={t("Music")} note={silent ? silentText : undefined} volumeLabel={t("Music volume")} />
            <Divider />
            <Settings audio={sound} title={t("Sound effects")} volumeLabel={t("Sound effects volume")} onVolume={() => playSound("good")} />
          </Stack>
        </Popover.Dropdown>
      </Popover>
    </Group>
  );
}
