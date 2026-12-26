// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Mini-Player unten rechts: erscheint, sobald Musik läuft und der Block nicht
 * zu sehen ist (z. B. nach einem Seitenwechsel). Musik läuft so weiter,
 * während man andere Seiten liest. Web + App (nur relative Importe).
 */
import { useState } from "react";
import { ActionIcon, Group, Text, Tooltip, UnstyledButton } from "@mantine/core";
import {
  IconChevronDown,
  IconChevronUp,
  IconList,
  IconMusic,
  IconRadio,
  IconX,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { formatMusicTime } from "@docmost/editor-ext";
import { musicCoverUrl, musicEngine, useMusicState } from "./music-engine";
import { PlaylistChips } from "./music-playlists";
import { CoverArt, PlayButton, SeekBar, TransportButtons, VolumeControl } from "./music-controls";
import classes from "./music.module.css";

const clsx = (...c: unknown[]) => c.filter(Boolean).join(" ");

type Props = {
  /** Zur Seite mit dem Block wechseln (ohne Neuladen, sonst stoppt die Musik) */
  onOpenSource?: (href: string) => void;
};

export default function MusicMiniPlayer({ onOpenSource }: Props) {
  const { t } = useTranslation();
  const state = useMusicState();
  const [queueOpen, setQueueOpen] = useState(false);
  const src = state.source;
  const cur = state.current;
  if (!src || !cur) return null;
  if (state.visibleSources.includes(src.id)) return null;

  const isStream = cur.kind === "stream";
  const playlists = src.playlists ?? [];
  const playlist = playlists.find((p) => p.id === src.listId);
  const hasQueue = src.tracks.length > 1 || playlists.length > 0;
  const title = isStream && state.streamTitle ? state.streamTitle : cur.name || cur.fileName || t("Track");
  const sub = isStream ? cur.name || t("Web stream") : cur.artist || playlist?.name || src.title;
  const icon = isStream ? <IconRadio size={20} /> : <IconMusic size={20} />;

  if (state.collapsed) {
    return (
      <div className={clsx(classes.mini, classes.miniCollapsed)} role="region" aria-label={t("Music player")}>
        <Group gap={6} wrap="nowrap">
          <PlayButton state={state} size={32} />
          <Text size="sm" fw={500} className={classes.miniTitle} style={{ maxWidth: 180 }} title={title}>
            {title}
          </Text>
          <Tooltip label={t("Expand player")} withArrow>
            <ActionIcon size={28} variant="subtle" color="gray" onClick={() => musicEngine.setCollapsed(false)} aria-label={t("Expand player")}>
              <IconChevronUp size={16} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </div>
    );
  }

  return (
    <div className={classes.mini} role="region" aria-label={t("Music player")}>
      <Group gap={10} wrap="nowrap" align="flex-start">
        <div className={classes.miniCover}>
          <CoverArt url={musicCoverUrl(src.covers, cur.trackId)} fallback={icon} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Text size="sm" fw={600} className={classes.miniTitle} title={title}>
            {title}
          </Text>
          <Text
            size="xs"
            c="dimmed"
            className={src.href && onOpenSource ? classes.miniSource : classes.miniTitle}
            onClick={() => src.href && onOpenSource?.(src.href)}
            title={src.href ? t("Go to page with the player") : undefined}
          >
            {sub}
          </Text>
        </div>
        <Group gap={0} wrap="nowrap">
          {hasQueue && (
            <Tooltip label={t("Playlist")} withArrow>
              <ActionIcon size={26} variant={queueOpen ? "light" : "subtle"} color={queueOpen ? undefined : "gray"} onClick={() => setQueueOpen((v) => !v)} aria-label={t("Playlist")}>
                <IconList size={15} />
              </ActionIcon>
            </Tooltip>
          )}
          <Tooltip label={t("Collapse player")} withArrow>
            <ActionIcon size={26} variant="subtle" color="gray" onClick={() => musicEngine.setCollapsed(true)} aria-label={t("Collapse player")}>
              <IconChevronDown size={15} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label={t("Stop and close")} withArrow>
            <ActionIcon size={26} variant="subtle" color="gray" onClick={() => musicEngine.stop()} aria-label={t("Stop and close")}>
              <IconX size={15} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </Group>
      <SeekBar state={state} hideStreamTitle={isStream && !!state.streamTitle} />
      {state.error && (
        <Text size="xs" c="red">
          {t(state.error)}
        </Text>
      )}
      <Group justify="space-between" wrap="nowrap" mt={4}>
        <TransportButtons state={state} />
        <VolumeControl state={state} />
      </Group>
      {queueOpen && hasQueue && (
        <div className={classes.queue}>
          {playlists.length > 0 && (
            <PlaylistChips
              playlists={playlists}
              tracks={src.allTracks ?? src.tracks}
              selected={playlist?.id ?? ""}
              playing={playlist?.id ?? ""}
              onSelect={(id) => musicEngine.playList(id)}
              disabled={state.locked}
              hideEmpty
            />
          )}
          {src.tracks.map((tr, i) => {
            const active = tr.trackId === cur.trackId;
            return (
              <UnstyledButton
                key={tr.trackId}
                className={clsx(classes.row, active && classes.rowActive)}
                style={{ width: "100%", padding: "4px 6px" }}
                onClick={() => musicEngine.playIndex(i)}
              >
                <span className={classes.rowIndex}>{i + 1}</span>
                <div className={classes.rowBody}>
                  <div className={classes.rowTitle}>{tr.name || tr.fileName}</div>
                </div>
                <Text size="xs" c="dimmed" className={classes.rowMeta}>
                  {tr.kind === "stream" ? t("Live") : tr.durationSec ? formatMusicTime(tr.durationSec) : ""}
                </Text>
              </UnstyledButton>
            );
          })}
        </div>
      )}
    </div>
  );
}
