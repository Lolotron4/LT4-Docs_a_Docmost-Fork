// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Dialoge zu Playlisten und Alben: anlegen/umbenennen und Titel hinzufügen.
import { useEffect, useState } from "react";
import { Button, Group, Loader, Modal, ScrollArea, Stack, Text, TextInput, UnstyledButton } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconDisc, IconPlaylist } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  addMusicTracks,
  createMusicList,
  useMusicListAction,
  useMusicLists,
  type IMusicList,
  type MusicListType,
  type MusicTrackInput,
} from "./music-lists-service";
import classes from "./music-page.module.css";

type FormProps = {
  /** null = geschlossen */
  form: { type: MusicListType; title: string; artist: string; isNew: boolean } | null;
  saving: boolean;
  onClose: () => void;
  onSave: (values: { title: string; artist: string }) => void;
};

export function MusicListFormModal({ form, saving, onClose, onSave }: FormProps) {
  const { t } = useTranslation();
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");

  useEffect(() => {
    if (!form) return;
    setTitle(form.title);
    setArtist(form.artist);
  }, [form]);

  const album = form?.type === "album";
  const heading = form?.isNew ? (album ? t("New album") : t("New playlist")) : album ? t("Edit album") : t("Edit playlist");
  return (
    <Modal opened={!!form} onClose={onClose} title={heading} size="sm">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim()) onSave({ title: title.trim(), artist: artist.trim() });
        }}
      >
        <Stack gap="md">
          <TextInput label={t("Name")} value={title} onChange={(e) => setTitle(e.currentTarget.value)} maxLength={120} data-autofocus />
          {album && (
            <TextInput label={t("Artist")} value={artist} onChange={(e) => setArtist(e.currentTarget.value)} maxLength={120} />
          )}
          <Text size="xs" c="dimmed">
            {album ? t("Everyone in this workspace can open and play albums.") : t("Only you can see your playlists.")}
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button type="submit" loading={saving} disabled={!title.trim()}>
              {form?.isNew ? t("Create") : t("Save")}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

type AddProps = {
  /** Titel, die hinzukommen sollen; null = geschlossen */
  tracks: MusicTrackInput[] | null;
  onClose: () => void;
};

/** Titel in eine eigene Playlist (oder ein Album, das man ändern darf) legen. */
export function AddToListModal({ tracks, onClose }: AddProps) {
  const { t } = useTranslation();
  return (
    <Modal opened={!!tracks} onClose={onClose} title={t("Add to playlist")} size="sm">
      {tracks && <AddToList tracks={tracks} onDone={onClose} />}
    </Modal>
  );
}

function AddToList({ tracks, onDone }: { tracks: MusicTrackInput[]; onDone: () => void }) {
  const { t } = useTranslation();
  const { data, isPending } = useMusicLists();
  const [name, setName] = useState("");
  const add = useMusicListAction(async (target: { id: string; title: string } | { create: string }) => {
    const list = "create" in target ? { ...(await createMusicList({ type: "playlist", title: target.create })), title: target.create } : target;
    const { added } = await addMusicTracks(list.id, tracks);
    return { added, title: list.title };
  });
  const run = (target: Parameters<typeof add.mutate>[0]) =>
    add.mutate(target, {
      onSuccess: ({ added, title }) => {
        notifications.show({ message: t("{{count}} tracks added to “{{name}}”", { count: added, name: title }) });
        onDone();
      },
    });

  const albums = (data?.albums ?? []).filter((l) => l.canEdit);
  const section = (label: string, lists: IMusicList[]) =>
    lists.length > 0 && (
      <div>
        <Text size="xs" c="dimmed" fw={600} mb={4}>
          {label}
        </Text>
        {lists.map((l) => (
          <UnstyledButton key={l.id} className={classes.pick} disabled={add.isPending} onClick={() => run({ id: l.id, title: l.title })}>
            {l.type === "album" ? <IconDisc size={16} /> : <IconPlaylist size={16} />}
            <Text size="sm" truncate="end" style={{ flex: 1 }}>
              {l.title}
            </Text>
            <Text size="xs" c="dimmed">
              {l.trackCount}
            </Text>
          </UnstyledButton>
        ))}
      </div>
    );

  return (
    <Stack gap="md">
      <Text size="sm" c="dimmed" lineClamp={2}>
        {tracks.length === 1 ? tracks[0].name : t("{{count}} tracks", { count: tracks.length })}
      </Text>
      {isPending ? (
        <Loader size="sm" />
      ) : (
        <ScrollArea.Autosize mah={300} type="auto">
          <Stack gap="sm">
            {section(t("My playlists"), data?.playlists ?? [])}
            {section(t("Albums (for everyone)"), albums)}
          </Stack>
        </ScrollArea.Autosize>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) run({ create: name.trim() });
        }}
      >
        <Group gap="xs" align="flex-end" wrap="nowrap">
          <TextInput
            style={{ flex: 1 }}
            label={t("New playlist")}
            placeholder={t("e.g. Quiet work")}
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            maxLength={120}
          />
          <Button type="submit" loading={add.isPending} disabled={!name.trim()}>
            {t("Create")}
          </Button>
        </Group>
      </form>
    </Stack>
  );
}
