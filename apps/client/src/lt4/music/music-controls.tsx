// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Bedienelemente für Block und Mini-Player (gemeinsam, nur relative Importe).
 */
import { ActionIcon, Badge, Loader, Slider, Text, Tooltip } from "@mantine/core";
import {
  IconArrowsShuffle,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconPlayerSkipBackFilled,
  IconPlayerSkipForwardFilled,
  IconRepeat,
  IconRepeatOff,
  IconRepeatOnce,
  IconVolume,
  IconVolume2,
  IconVolumeOff,
} from "@tabler/icons-react";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { formatMusicTime, type MusicRepeat } from "@docmost/editor-ext";
import { musicEngine, type MusicState } from "./music-engine";
import classes from "./music.module.css";

export function PlayButton({ state, size = 40, onStart }: { state: MusicState; size?: number; onStart?: () => void }) {
  const { t } = useTranslation();
  const icon = size >= 40 ? 20 : 16;
  return (
    <ActionIcon
      size={size}
      radius="xl"
      variant="filled"
      data-music-interactive
      disabled={state.locked && !onStart}
      aria-label={state.playing ? t("Pause") : t("Play")}
      onClick={() => (onStart ? onStart() : musicEngine.toggle())}
    >
      {state.loading && state.playing ? (
        <Loader size={icon - 2} color="white" />
      ) : state.playing ? (
        <IconPlayerPauseFilled size={icon} />
      ) : (
        <IconPlayerPlayFilled size={icon} />
      )}
    </ActionIcon>
  );
}

const nextRepeat: Record<MusicRepeat, MusicRepeat> = { off: "all", all: "one", one: "off" };

export function TransportButtons({ state, compact }: { state: MusicState; compact?: boolean }) {
  const { t } = useTranslation();
  const src = state.source;
  const repeat = src?.repeat ?? "off";
  const many = (src?.tracks.length ?? 0) > 1;
  const repeatLabel =
    repeat === "all" ? t("Repeat: whole list") : repeat === "one" ? t("Repeat: one track") : t("Repeat: off");
  const sz = compact ? 28 : 32;
  const locked = state.locked;
  return (
    <div className={classes.controls} data-music-interactive>
      {!compact && !state.shared && (
        <Tooltip label={src?.shuffle ? t("Shuffle: on") : t("Shuffle: off")} withArrow>
          <ActionIcon
            size={sz}
            variant={src?.shuffle ? "light" : "subtle"}
            color={src?.shuffle ? undefined : "gray"}
            onClick={() => musicEngine.setShuffle(!src?.shuffle)}
            disabled={!many}
            aria-label={t("Shuffle")}
          >
            <IconArrowsShuffle size={16} />
          </ActionIcon>
        </Tooltip>
      )}
      <ActionIcon size={sz} variant="subtle" color="gray" onClick={() => musicEngine.prev()} disabled={locked} aria-label={t("Previous track")}>
        <IconPlayerSkipBackFilled size={16} />
      </ActionIcon>
      <PlayButton state={state} size={compact ? 32 : 36} />
      <ActionIcon size={sz} variant="subtle" color="gray" onClick={() => musicEngine.next()} disabled={!many || locked} aria-label={t("Next track")}>
        <IconPlayerSkipForwardFilled size={16} />
      </ActionIcon>
      {!compact && (
        <Tooltip label={repeatLabel} withArrow>
          <ActionIcon
            size={sz}
            variant={repeat !== "off" ? "light" : "subtle"}
            color={repeat !== "off" ? undefined : "gray"}
            onClick={() => musicEngine.setRepeat(nextRepeat[repeat])}
            disabled={state.shared}
            aria-label={repeatLabel}
          >
            {repeat === "one" ? <IconRepeatOnce size={16} /> : repeat === "all" ? <IconRepeat size={16} /> : <IconRepeatOff size={16} />}
          </ActionIcon>
        </Tooltip>
      )}
    </div>
  );
}

export function SeekBar({ state, hideStreamTitle }: { state: MusicState; hideStreamTitle?: boolean }) {
  const { t } = useTranslation();
  const [drag, setDrag] = useState<number | null>(null);
  const isStream = state.current?.kind === "stream";
  const hasDuration = Number.isFinite(state.duration) && state.duration > 0 && !isStream;
  if (isStream) {
    return (
      <div className={classes.seekRow}>
        <Badge size="sm" color="red" variant={state.playing ? "filled" : "light"}>
          {t("Live")}
        </Badge>
        {state.streamTitle && !hideStreamTitle && (
          <Text size="xs" c="dimmed" truncate="end" style={{ flex: 1, minWidth: 0 }}>
            {state.streamTitle}
          </Text>
        )}
      </div>
    );
  }
  return (
    <div className={classes.seekRow} data-music-interactive>
      <Text component="span" size="xs" c="dimmed" className={classes.time}>
        {formatMusicTime(drag ?? state.currentTime)}
      </Text>
      <Slider
        className={classes.seek}
        size="xs"
        thumbSize={12}
        min={0}
        max={hasDuration ? state.duration : 1}
        step={0.5}
        value={hasDuration ? (drag ?? state.currentTime) : 0}
        onChange={setDrag}
        onChangeEnd={(v) => {
          musicEngine.seek(v);
          setDrag(null);
        }}
        label={formatMusicTime}
        disabled={!hasDuration || state.locked}
        thumbLabel={t("Seek")}
      />
      <Text component="span" size="xs" c="dimmed" className={classes.time}>
        {hasDuration ? formatMusicTime(state.duration) : "--:--"}
      </Text>
    </div>
  );
}

export function VolumeControl({ state }: { state: MusicState }) {
  const { t } = useTranslation();
  const v = state.muted ? 0 : state.volume;
  return (
    <div className={classes.controls} data-music-interactive>
      <ActionIcon size={28} variant="subtle" color="gray" onClick={() => musicEngine.toggleMute()} aria-label={state.muted ? t("Unmute") : t("Mute")}>
        {v === 0 ? <IconVolumeOff size={16} /> : v < 0.5 ? <IconVolume2 size={16} /> : <IconVolume size={16} />}
      </ActionIcon>
      <Slider
        className={classes.volume}
        size="xs"
        thumbSize={10}
        min={0}
        max={1}
        step={0.02}
        value={v}
        onChange={(x) => musicEngine.setVolume(x)}
        label={(x) => `${Math.round(x * 100)} %`}
        thumbLabel={t("Volume")}
      />
    </div>
  );
}

/** Albumbild; ohne Bild (oder wenn es nicht lädt) das Symbol. */
export function CoverArt({ url, fallback }: { url: string | null; fallback: ReactNode }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!url || failed === url) return <>{fallback}</>;
  return <img className={classes.coverImage} src={url} alt="" draggable={false} onError={() => setFailed(url)} />;
}
