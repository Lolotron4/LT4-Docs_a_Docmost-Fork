// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Playlisten im Musik-Player: Auswahlleiste, Kopfzeile und Dialoge. Eine
 * Playlist verweist nur auf Titel des Blocks, ein Titel kann also in mehreren
 * liegen. Web + App (nur relative Importe).
 */
import { useEffect, useState } from "react";
import { ActionIcon, Button, Checkbox, Group, Menu, Modal, Stack, Text, TextInput } from "@mantine/core";
import {
  IconArrowLeft,
  IconArrowRight,
  IconDotsVertical,
  IconPencil,
  IconPlayerPlayFilled,
  IconPlaylist,
  IconPlus,
  IconSearch,
  IconTrash,
  IconVolume,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  formatMusicTime,
  MUSIC_PLAYLIST_NAME_MAX,
  musicPlaylistTracks,
  musicTotalSec,
  musicTrackLabel,
  type MusicPlaylist,
  type MusicTrack,
} from "@docmost/editor-ext";
import classes from "./music.module.css";

const clsx = (...c: unknown[]) => c.filter(Boolean).join(" ");

type ChipsProps = {
  playlists: MusicPlaylist[];
  /** Alle Titel des Blocks */
  tracks: MusicTrack[];
  /** Gewählte Playlist, "" = alle Titel */
  selected: string;
  /** Laufende Playlist, null = es läuft nichts aus diesem Block */
  playing: string | null;
  onSelect: (id: string) => void;
  onCreate?: () => void;
  disabled?: boolean;
  /** Playlisten ohne Titel weglassen (Mini-Player) */
  hideEmpty?: boolean;
};

export function PlaylistChips({ playlists, tracks, selected, playing, onSelect, onCreate, disabled, hideEmpty }: ChipsProps) {
  const { t } = useTranslation();
  const lists = [
    { id: "", name: t("All tracks"), count: tracks.length },
    ...playlists.map((p) => ({ id: p.id, name: p.name, count: musicPlaylistTracks(p, tracks).length })),
  ].filter((l) => !hideEmpty || l.count > 0 || l.id === selected);
  return (
    <div className={classes.playlists} role="group" aria-label={t("Playlists")} data-music-interactive>
      {lists.map((l) => (
        <button
          key={l.id}
          type="button"
          className={clsx(classes.playlistChip, l.id === selected && classes.playlistChipActive)}
          aria-pressed={l.id === selected}
          title={l.name}
          disabled={disabled}
          onClick={() => onSelect(l.id)}
        >
          {l.id === playing && <IconVolume size={13} aria-label={t("Now playing")} />}
          <span className={classes.playlistChipName}>{l.name}</span>
          <span className={classes.playlistChipCount}>{l.count}</span>
        </button>
      ))}
      {onCreate && (
        <button type="button" className={clsx(classes.playlistChip, classes.playlistChipNew)} onClick={onCreate}>
          <IconPlus size={13} />
          {t("New playlist")}
        </button>
      )}
    </div>
  );
}

type HeaderProps = {
  /** null = alle Titel */
  playlist: MusicPlaylist | null;
  tracks: MusicTrack[];
  onPlay?: () => void;
  edit?: {
    first: boolean;
    last: boolean;
    onEdit: () => void;
    onMove: (dir: -1 | 1) => void;
    onDelete: () => void;
  };
};

export function PlaylistHeader({ playlist, tracks, onPlay, edit }: HeaderProps) {
  const { t } = useTranslation();
  const total = musicTotalSec(tracks);
  return (
    <Group className={classes.playlistHeader} justify="space-between" wrap="nowrap" data-music-interactive>
      <Group gap={8} wrap="nowrap" style={{ minWidth: 0 }}>
        <IconPlaylist size={18} className={classes.headerIcon} />
        <Text size="sm" fw={600} truncate="end">
          {playlist?.name ?? t("All tracks")}
        </Text>
        <Text size="xs" c="dimmed" style={{ whiteSpace: "nowrap" }}>
          {t("{{count}} entries", { count: tracks.length })}
          {total ? ` · ${formatMusicTime(total)}` : ""}
        </Text>
      </Group>
      <Group gap={4} wrap="nowrap">
        {onPlay && (
          <Button size="compact-sm" variant="light" leftSection={<IconPlayerPlayFilled size={13} />} onClick={onPlay}>
            {t("Play playlist")}
          </Button>
        )}
        {edit && (
          <Menu position="bottom-end" withinPortal shadow="md">
            <Menu.Target>
              <ActionIcon size={26} variant="subtle" color="gray" aria-label={t("Playlist options")}>
                <IconDotsVertical size={15} />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item leftSection={<IconPencil size={15} />} onClick={edit.onEdit}>
                {t("Rename and choose tracks")}
              </Menu.Item>
              <Menu.Item leftSection={<IconArrowLeft size={15} />} disabled={edit.first} onClick={() => edit.onMove(-1)}>
                {t("Move playlist left")}
              </Menu.Item>
              <Menu.Item leftSection={<IconArrowRight size={15} />} disabled={edit.last} onClick={() => edit.onMove(1)}>
                {t("Move playlist right")}
              </Menu.Item>
              <Menu.Divider />
              <Menu.Item color="red" leftSection={<IconTrash size={15} />} onClick={edit.onDelete}>
                {t("Delete playlist (tracks stay)")}
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        )}
      </Group>
    </Group>
  );
}

/** Neue (id null) oder vorhandene Playlist im Dialog. */
export type PlaylistDraft = { id: string | null; name: string; trackIds: string[] };

type ModalProps = {
  draft: PlaylistDraft | null;
  tracks: MusicTrack[];
  onClose: () => void;
  onSave: (draft: PlaylistDraft) => void;
};

export function PlaylistModal({ draft, tracks, onClose, onSave }: ModalProps) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!draft) return;
    setName(draft.name);
    setPicked(draft.trackIds);
    setQuery("");
  }, [draft]);

  const q = query.trim().toLowerCase();
  const shown = q ? tracks.filter((x) => `${musicTrackLabel(x)} ${x.fileName}`.toLowerCase().includes(q)) : tracks;
  const chosen = tracks.filter((x) => picked.includes(x.trackId)).length;
  const allShown = shown.length > 0 && shown.every((x) => picked.includes(x.trackId));

  // Vorhandene Reihenfolge bleibt, neu gewählte Titel kommen ans Ende.
  const toggle = (ids: string[], on: boolean) =>
    setPicked((p) => (on ? [...p, ...ids.filter((id) => !p.includes(id))] : p.filter((id) => !ids.includes(id))));

  const save = () => {
    if (draft && name.trim()) onSave({ id: draft.id, name: name.trim(), trackIds: picked });
  };

  return (
    <Modal opened={!!draft} onClose={onClose} title={draft?.id ? t("Edit playlist") : t("New playlist")} size="md">
      <Stack gap="md">
        <TextInput
          label={t("Name")}
          placeholder={t("e.g. Quiet work")}
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
          }}
          maxLength={MUSIC_PLAYLIST_NAME_MAX}
          data-autofocus
        />
        <div>
          <Group justify="space-between" mb={6}>
            <Text size="sm" fw={500}>
              {t("Tracks")}
            </Text>
            <Text size="xs" c="dimmed">
              {t("{{count}} selected", { count: chosen })}
            </Text>
          </Group>
          {tracks.length > 8 && (
            <TextInput
              size="xs"
              mb={6}
              leftSection={<IconSearch size={14} />}
              placeholder={t("Search tracks")}
              aria-label={t("Search tracks")}
              value={query}
              onChange={(e) => setQuery(e.currentTarget.value)}
            />
          )}
          <Stack gap={8} className={classes.pickList}>
            {shown.length > 1 && (
              <Checkbox
                size="xs"
                label={t("Select all")}
                checked={allShown}
                indeterminate={!allShown && shown.some((x) => picked.includes(x.trackId))}
                onChange={() => toggle(shown.map((x) => x.trackId), !allShown)}
              />
            )}
            {shown.map((x) => (
              <Checkbox
                key={x.trackId}
                size="sm"
                label={musicTrackLabel(x)}
                checked={picked.includes(x.trackId)}
                onChange={(e) => toggle([x.trackId], e.currentTarget.checked)}
              />
            ))}
            {!shown.length && (
              <Text size="sm" c="dimmed">
                {t("No tracks found.")}
              </Text>
            )}
          </Stack>
        </div>
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button onClick={save} disabled={!name.trim()}>
            {draft?.id ? t("Save") : t("Create")}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

type TrackPlaylistsProps = {
  track: MusicTrack | null;
  playlists: MusicPlaylist[];
  onClose: () => void;
  onToggle: (playlistId: string, trackId: string, on: boolean) => void;
  onCreate?: (trackId: string) => void;
};

/** Einen Titel in Playlisten ein- und aussortieren (wirkt sofort). */
export function TrackPlaylistsModal({ track, playlists, onClose, onToggle, onCreate }: TrackPlaylistsProps) {
  const { t } = useTranslation();
  if (!track) return null;
  return (
    <Modal opened onClose={onClose} title={t("Add to playlist")} size="sm">
      <Stack gap="md">
        <Text size="sm" c="dimmed">
          {musicTrackLabel(track)}
        </Text>
        {playlists.length > 0 ? (
          <Stack gap={8} className={classes.pickList}>
            {playlists.map((p) => (
              <Checkbox
                key={p.id}
                label={p.name}
                checked={p.trackIds.includes(track.trackId)}
                onChange={(e) => onToggle(p.id, track.trackId, e.currentTarget.checked)}
              />
            ))}
          </Stack>
        ) : (
          <Text size="sm">{t("There are no playlists yet.")}</Text>
        )}
        <Group justify="space-between">
          {onCreate ? (
            <Button variant="light" leftSection={<IconPlus size={14} />} onClick={() => onCreate(track.trackId)}>
              {t("New playlist")}
            </Button>
          ) : (
            <span />
          )}
          <Button variant="default" onClick={onClose}>
            {t("Close")}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
