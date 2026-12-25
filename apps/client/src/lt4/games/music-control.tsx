// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Musik im Spielfenster: von sich aus aus, je Spiel oder für alle Spiele einschaltbar. Gemerkt wird es in diesem Browser.
import { useEffect, useRef } from "react";
import { ActionIcon, Group, Popover, Slider, Stack, Switch, Text, Tooltip } from "@mantine/core";
import { IconAdjustmentsHorizontal, IconMusic, IconMusicOff } from "@tabler/icons-react";
import { useAtom } from "jotai";
import { atomWithStorage, createJSONStorage } from "jotai/utils";
import { useTranslation } from "react-i18next";
import { GameMusic } from "./music-player";

interface MusicSettings {
  all: boolean;
  /** Ausnahmen je Spiel */
  games: Record<string, boolean>;
  volume: number;
}
const musicAtom = atomWithStorage<MusicSettings>("lt4GameMusic", { all: false, games: {}, volume: 50 }, createJSONStorage<MusicSettings>(() => localStorage), { getOnInit: true });

export function MusicControl({ game, opened, setOpened }: { game: string; opened: boolean; setOpened: (x: boolean) => void }) {
  const { t } = useTranslation();
  const [music, setMusic] = useAtom(musicAtom);
  const on = music.games[game] ?? music.all;
  const player = useRef<GameMusic | null>(null);
  const volume = useRef(music.volume);
  volume.current = music.volume;
  useEffect(() => {
    if (!on || typeof AudioContext === "undefined") return;
    const p = new GameMusic(game, volume.current);
    player.current = p;
    return () => {
      player.current = null;
      p.stop();
    };
  }, [on, game]);
  useEffect(() => player.current?.volume(music.volume), [music.volume]);
  const toggle = () => setMusic((m) => ({ ...m, games: { ...m.games, [game]: !on } }));
  const label = on ? t("Turn off the music") : t("Turn on the music");
  return (
    <Group gap={2} wrap="nowrap">
      <Tooltip label={label} withArrow zIndex={450}>
        <ActionIcon variant={on ? "light" : "subtle"} color={on ? undefined : "gray"} aria-label={label} aria-pressed={on} data-music onClick={(e) => { e.currentTarget.blur(); toggle(); }}>
          {on ? <IconMusic size={18} /> : <IconMusicOff size={18} />}
        </ActionIcon>
      </Tooltip>
      <Popover opened={opened} onChange={setOpened} position="bottom-end" withArrow shadow="md" zIndex={440} width={240} trapFocus returnFocus>
        <Popover.Target>
          <ActionIcon variant="subtle" color="gray" aria-label={t("Music settings")} aria-expanded={opened} onClick={() => setOpened(!opened)}><IconAdjustmentsHorizontal size={18} /></ActionIcon>
        </Popover.Target>
        <Popover.Dropdown onKeyDown={(e) => e.stopPropagation()}>
          <Stack gap="sm">
            <Switch checked={on} onChange={toggle} label={t("Music in this game")} />
            <Switch checked={music.all} onChange={(e) => { const all = e.currentTarget.checked; setMusic((m) => ({ ...m, all, games: {} })); }} label={t("Music in all games")} />
            <div>
              <Text size="sm" mb={4}>{t("Volume")}</Text>
              <Slider value={music.volume} onChange={(v) => setMusic((m) => ({ ...m, volume: v }))} min={5} max={100} step={5} label={(v) => `${v} %`} thumbLabel={t("Volume")} />
            </div>
          </Stack>
        </Popover.Dropdown>
      </Popover>
    </Group>
  );
}
