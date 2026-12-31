// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Eine geöffnete Playlist oder ein Album: abspielen, Titel hinzufügen und sortieren.
import { useEffect, useMemo, useRef, useState } from "react";
import { ActionIcon, Badge, Button, Group, Loader, Menu, Stack, Text, Title } from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import {
  IconArrowDown,
  IconArrowLeft,
  IconArrowsShuffle,
  IconArrowUp,
  IconBookmark,
  IconBookmarkFilled,
  IconDisc,
  IconDotsVertical,
  IconFolder,
  IconPencil,
  IconPhoto,
  IconPhotoOff,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconPlaylist,
  IconPlaylistAdd,
  IconPlus,
  IconRadio,
  IconTrash,
  IconUpload,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { formatMusicTime, isMusicCoverFile, isMusicFile, normalizeMusicTrack, type MusicTrack } from "@docmost/editor-ext";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { formatBytes } from "@/lib";
import { getFileUploadSizeLimit, getFileUrl } from "@/lib/config.ts";
import { errorMessage, post } from "@/lt4/common/request";
import { inspectStream } from "./music-api";
import { CoverArt } from "./music-controls";
import { MusicStreamModal, MusicTrackModal } from "./music-dialogs";
import { musicEngine, useMusicState } from "./music-engine";
import { MusicLibraryModal, type MusicLibrary, type MusicLibraryItem } from "./music-library-modal";
import { AddToListModal, MusicListFormModal } from "./music-list-modals";
import {
  addMusicTracks,
  addSavedMusic,
  listTrackInput,
  musicListSourceId,
  playMusicList,
  showMusicError,
  syncPlayingList,
  uploadMusicCover,
  uploadMusicTrack,
  useMusicList,
  useMusicListAction,
  useSaveAlbum,
  type IMusicListTrack,
  type MusicTrackInput,
} from "./music-lists-service";
import classes from "./music-page.module.css";
import rowClasses from "./music.module.css";

const clsx = (...c: unknown[]) => c.filter(Boolean).join(" ");

const library: MusicLibrary<void> = {
  spaces: () => post("/music/library/spaces", { kind: "audio" }),
  list: (query, offset, spaceId) => post("/music/library", { kind: "audio", query, offset, spaceId, limit: 50 }),
  add: async () => undefined,
};

type BackTab = "playlists" | "saved" | "albums";
type Props = {
  id: string;
  /** Reiter, aus dem geöffnet wurde; sonst der passende zur Liste */
  backTo?: BackTab;
  onBack: (tab: BackTab) => void;
};

export default function MusicListView({ id, backTo, onBack }: Props) {
  const { t } = useTranslation();
  const { data: list, isPending, isError } = useMusicList(id);
  const state = useMusicState();
  const saving = useSaveAlbum();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const coverRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [streamOpen, setStreamOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editTrack, setEditTrack] = useState<IMusicListTrack | null>(null);
  const [adding, setAdding] = useState<MusicTrackInput[] | null>(null);

  const add = useMusicListAction((tracks: MusicTrackInput[]) => addMusicTracks(id, tracks));
  const addSaved = useMusicListAction((items: MusicLibraryItem[]) => addSavedMusic(id, items));
  const update = useMusicListAction((values: { title: string; artist: string }) => post("/music/lists/update", { id, ...values }));
  const remove = useMusicListAction(() => post("/music/lists/delete", { id }));
  const reorder = useMusicListAction((trackIds: string[]) => post("/music/lists/reorder", { id, trackIds }));
  const saveTrack = useMusicListAction((v: { id: string; name: string; artist: string }) => post("/music/lists/tracks/update", v));
  const removeTrack = useMusicListAction((trackId: string) => post("/music/lists/tracks/delete", { id: trackId }));
  const setCover = useMusicListAction((file: File | null) =>
    file ? uploadMusicCover(id, file) : post("/music/lists/cover/delete", { id }),
  );
  const upload = useMusicListAction(async (files: File[]) => {
    const limit = getFileUploadSizeLimit();
    for (const [i, file] of files.entries()) {
      setUploading(files.length > 1 ? `${i + 1}/${files.length}: ${file.name}` : file.name);
      try {
        if (file.size > limit) throw new Error(t("File exceeds the {{limit}} attachment limit", { limit: formatBytes(limit) }));
        await uploadMusicTrack(id, file);
      } catch (err) {
        // die übrigen Dateien trotzdem hochladen
        notifications.show({ color: "red", message: `${file.name}: ${t(errorMessage(err) || "Upload failed")}` });
      }
    }
    setUploading(null);
  });

  useEffect(() => {
    if (list) syncPlayingList(list);
  }, [list]);

  const form = useMemo(
    () => (editing && list ? { type: list.type, title: list.title, artist: list.artist, isNew: false } : null),
    [editing, list],
  );
  const editModalTrack = useMemo(
    () => (editTrack ? normalizeMusicTrack({ ...editTrack, trackId: editTrack.id, kind: "file" }) : null),
    [editTrack],
  );

  if (isPending) return <Loader size="sm" />;
  if (isError || !list) {
    return (
      <Stack align="flex-start">
        <Text size="sm" c="dimmed">
          {t("This playlist or album does not exist (any more).")}
        </Text>
        <Button variant="default" leftSection={<IconArrowLeft size={16} />} onClick={() => onBack("playlists")}>
          {t("Music")}
        </Button>
      </Stack>
    );
  }

  const album = list.type === "album";
  const back = backTo ?? (album ? "albums" : "playlists");
  const isCurrent = state.source?.id === musicListSourceId(id);
  const playing = isCurrent && state.playing;

  const addFiles = (files: File[]) => {
    const music = files.filter((f) => isMusicFile(f));
    if (!music.length) notifications.show({ color: "red", message: t("Only audio files can be added to the music player.") });
    else upload.mutate(music);
  };

  const pickCover = (file: File | undefined) => {
    if (!file) return;
    if (isMusicCoverFile(file)) setCover.mutate(file);
    else showMusicError(new Error("Please choose an image (PNG, JPG, WebP, GIF or AVIF)."));
  };

  const playAt = (index: number) => {
    if (isCurrent && state.current?.trackId === list.tracks[index].id) musicEngine.toggle();
    else if (isCurrent) musicEngine.playIndex(index);
    else playMusicList(list, index);
  };

  const move = (index: number, dir: -1 | 1) => {
    const ids = list.tracks.map((x) => x.id);
    [ids[index], ids[index + dir]] = [ids[index + dir], ids[index]];
    reorder.mutate(ids);
  };

  const confirmDelete = () =>
    modals.openConfirmModal({
      title: album ? t("Delete album") : t("Delete playlist"),
      children: (
        <Text size="sm">
          {album
            ? t("“{{name}}” disappears for everyone. Music that was only uploaded here is deleted.", { name: list.title })
            : t("“{{name}}” is deleted. Music that was only uploaded here is deleted too, files on pages stay.", { name: list.title })}
        </Text>
      ),
      labels: { confirm: t("Delete"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: () =>
        remove.mutate(undefined, {
          onSuccess: () => {
            if (musicEngine.isSource(musicListSourceId(id))) musicEngine.stop();
            onBack(back);
          },
        }),
    });

  const addItems = (
    <>
      <Menu.Item leftSection={<IconUpload size={15} />} onClick={() => fileRef.current?.click()}>
        {t("Upload audio files")}
      </Menu.Item>
      <Menu.Item leftSection={<IconFolder size={15} />} onClick={() => setLibraryOpen(true)}>
        {t("Saved music")}
      </Menu.Item>
      <Menu.Item leftSection={<IconRadio size={15} />} onClick={() => setStreamOpen(true)}>
        {t("Add web stream")}
      </Menu.Item>
    </>
  );

  return (
    <div
      className={clsx(dragOver && classes.dropActive)}
      onDragOver={(e) => {
        if (!list.canEdit || !Array.from(e.dataTransfer.types).includes("Files")) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        if (!list.canEdit || !e.dataTransfer.files.length) return;
        e.preventDefault();
        setDragOver(false);
        addFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <DocumentTitle title={list.title} />
      <Button size="compact-sm" variant="subtle" color="gray" leftSection={<IconArrowLeft size={15} />} mb="sm" onClick={() => onBack(back)}>
        {back === "saved" ? t("Saved albums") : album ? t("Albums") : t("My playlists")}
      </Button>
      <div className={classes.head}>
        <span className={classes.headCover}>
          <CoverArt url={list.cover ? getFileUrl(list.cover) : null} fallback={album ? <IconDisc size={56} /> : <IconPlaylist size={56} />} />
        </span>
        <div className={classes.headBody}>
          <Badge variant="light" size="sm">
            {album ? t("Album for everyone") : t("Only for you")}
          </Badge>
          <Title order={2} className={classes.headTitle}>
            {list.title}
          </Title>
          <Text size="sm" c="dimmed">
            {[
              list.artist,
              t("{{count}} tracks", { count: list.trackCount }),
              list.durationSec ? formatMusicTime(list.durationSec) : null,
              album && list.ownerName ? t("added by {{name}}", { name: list.ownerName }) : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
          <Group gap="xs" mt="sm">
            <Button
              radius="xl"
              leftSection={playing ? <IconPlayerPauseFilled size={16} /> : <IconPlayerPlayFilled size={16} />}
              disabled={!list.tracks.length}
              onClick={() => (isCurrent ? musicEngine.toggle() : playMusicList(list))}
            >
              {playing ? t("Pause") : t("Play")}
            </Button>
            <Button
              radius="xl"
              variant="default"
              leftSection={<IconArrowsShuffle size={16} />}
              disabled={list.tracks.length < 2}
              onClick={() => playMusicList(list, Math.floor(Math.random() * list.tracks.length), true)}
            >
              {t("Shuffle")}
            </Button>
            {album && (
              <Button
                radius="xl"
                variant={saving.isSaved(id) ? "light" : "default"}
                leftSection={saving.isSaved(id) ? <IconBookmarkFilled size={16} /> : <IconBookmark size={16} />}
                aria-pressed={saving.isSaved(id)}
                onClick={() => saving.toggle(id)}
              >
                {saving.isSaved(id) ? t("Saved") : t("Save")}
              </Button>
            )}
            {list.canEdit && (
              <Menu position="bottom-start" shadow="md">
                <Menu.Target>
                  <Button radius="xl" variant="default" leftSection={<IconPlus size={16} />} loading={add.isPending || addSaved.isPending}>
                    {t("Add")}
                  </Button>
                </Menu.Target>
                <Menu.Dropdown>{addItems}</Menu.Dropdown>
              </Menu>
            )}
            {(list.canEdit || list.tracks.length > 0) && (
              <Menu position="bottom-end" shadow="md">
                <Menu.Target>
                  <ActionIcon size={36} radius="xl" variant="default" loading={setCover.isPending} aria-label={album ? t("Album options") : t("Playlist options")}>
                    <IconDotsVertical size={16} />
                  </ActionIcon>
                </Menu.Target>
                <Menu.Dropdown>
                  {list.tracks.length > 0 && (
                    <Menu.Item
                      leftSection={<IconPlaylistAdd size={15} />}
                      onClick={() => setAdding(list.tracks.map((x) => listTrackInput(id, x)))}
                    >
                      {t("Add all to a playlist…")}
                    </Menu.Item>
                  )}
                  {list.canEdit && (
                    <>
                      <Menu.Item leftSection={<IconPencil size={15} />} onClick={() => setEditing(true)}>
                        {t("Rename")}
                      </Menu.Item>
                      <Menu.Item leftSection={<IconPhoto size={15} />} onClick={() => coverRef.current?.click()}>
                        {t("Upload image")}
                      </Menu.Item>
                      {list.cover && (
                        <Menu.Item leftSection={<IconPhotoOff size={15} />} onClick={() => setCover.mutate(null)}>
                          {t("Remove image")}
                        </Menu.Item>
                      )}
                      <Menu.Divider />
                      <Menu.Item color="red" leftSection={<IconTrash size={15} />} onClick={confirmDelete}>
                        {album ? t("Delete album") : t("Delete playlist")}
                      </Menu.Item>
                    </>
                  )}
                </Menu.Dropdown>
              </Menu>
            )}
          </Group>
        </div>
      </div>

      <div className={classes.tracks}>
        {list.tracks.map((tr, i) => {
          const active = isCurrent && state.current?.trackId === tr.id;
          return (
            <div
              key={tr.id}
              className={clsx(rowClasses.row, active && rowClasses.rowActive)}
              onClick={() => playAt(i)}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
                e.preventDefault();
                playAt(i);
              }}
              role="button"
              tabIndex={0}
              aria-label={t("Play {{name}}", { name: tr.name })}
            >
              <span className={rowClasses.rowIndex}>
                {active ? (
                  <span className={clsx(rowClasses.bars, !state.playing && rowClasses.barsPaused)}>
                    <span />
                    <span />
                    <span />
                  </span>
                ) : (
                  i + 1
                )}
              </span>
              <div className={rowClasses.rowBody}>
                <div className={rowClasses.rowTitle}>{tr.name}</div>
                {(tr.artist || tr.kind === "stream") && (
                  <Text component="div" size="xs" c="dimmed" className={rowClasses.rowArtist}>
                    {tr.artist || t("Web stream")}
                  </Text>
                )}
              </div>
              {tr.kind === "stream" ? (
                <Badge size="xs" variant="light" color="red" leftSection={<IconRadio size={10} />}>
                  {t("Live")}
                </Badge>
              ) : (
                <Text size="xs" c="dimmed" className={rowClasses.rowMeta}>
                  {tr.durationSec ? formatMusicTime(tr.durationSec) : ""}
                </Text>
              )}
              <div onClick={(e) => e.stopPropagation()}>
                <Menu position="bottom-end" shadow="md">
                  <Menu.Target>
                    <ActionIcon size={26} variant="subtle" color="gray" aria-label={t("Track options")}>
                      <IconDotsVertical size={15} />
                    </ActionIcon>
                  </Menu.Target>
                  <Menu.Dropdown>
                    <Menu.Item leftSection={<IconPlaylistAdd size={15} />} onClick={() => setAdding([listTrackInput(id, tr)])}>
                      {t("Add to playlist…")}
                    </Menu.Item>
                    {list.canEdit && (
                      <>
                        <Menu.Item leftSection={<IconPencil size={15} />} onClick={() => setEditTrack(tr)}>
                          {t("Edit")}
                        </Menu.Item>
                        <Menu.Item leftSection={<IconArrowUp size={15} />} disabled={i === 0} onClick={() => move(i, -1)}>
                          {t("Move up")}
                        </Menu.Item>
                        <Menu.Item
                          leftSection={<IconArrowDown size={15} />}
                          disabled={i === list.tracks.length - 1}
                          onClick={() => move(i, 1)}
                        >
                          {t("Move down")}
                        </Menu.Item>
                        <Menu.Divider />
                        <Menu.Item color="red" leftSection={<IconTrash size={15} />} onClick={() => removeTrack.mutate(tr.id)}>
                          {t("Remove from list")}
                        </Menu.Item>
                      </>
                    )}
                  </Menu.Dropdown>
                </Menu>
              </div>
            </div>
          );
        })}
        {uploading && (
          <div className={rowClasses.row}>
            <span className={rowClasses.rowIndex}>
              <Loader size={12} />
            </span>
            <Text size="sm" truncate="end">
              {uploading}
            </Text>
          </div>
        )}
        {!list.tracks.length && !uploading && (
          <Text size="sm" c="dimmed" ta="center" py="xl">
            {list.canEdit
              ? t("No tracks yet. Upload audio files (or drop them here), choose saved music or add a web stream.")
              : t("This album has no tracks yet.")}
          </Text>
        )}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.aac,.ogg,.oga,.opus,.wav,.flac,.webm"
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.currentTarget.files ?? []);
          e.currentTarget.value = "";
          if (files.length) addFiles(files);
        }}
      />
      <input
        ref={coverRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        hidden
        onChange={(e) => {
          pickCover(e.currentTarget.files?.[0]);
          e.currentTarget.value = "";
        }}
      />
      <MusicLibraryModal
        opened={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        library={library}
        onAdd={(items) => {
          setLibraryOpen(false);
          addSaved.mutate(items);
        }}
      />
      <MusicStreamModal
        opened={streamOpen}
        onClose={() => setStreamOpen(false)}
        inspect={inspectStream}
        onAdd={(tracks: MusicTrack[]) => {
          setStreamOpen(false);
          add.mutate(tracks.map((x) => ({ url: x.src, name: x.name, artist: x.artist })));
        }}
      />
      <MusicTrackModal
        opened={!!editTrack}
        track={editModalTrack}
        onClose={() => setEditTrack(null)}
        onSave={(x) => {
          if (editTrack) saveTrack.mutate({ id: editTrack.id, name: x.name || editTrack.name, artist: x.artist });
          setEditTrack(null);
        }}
      />
      <MusicListFormModal
        form={form}
        saving={update.isPending}
        onClose={() => setEditing(false)}
        onSave={(values) => update.mutate(values, { onSuccess: () => setEditing(false) })}
      />
      <AddToListModal tracks={adding} onClose={() => setAdding(null)} />
    </div>
  );
}
