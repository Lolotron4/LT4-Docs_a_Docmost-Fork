// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Seite "Musik" (/music): eigene Playlisten und Alben für alle. Gespielt wird im
// Mini-Player, die Musik läuft also beim Seitenwechsel weiter.
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ActionIcon, Button, Container, Group, Loader, SimpleGrid, Tabs, Text, TextInput, Title, Tooltip, UnstyledButton } from "@mantine/core";
import { IconBookmark, IconBookmarkFilled, IconDisc, IconMusic, IconPlaylist, IconPlus, IconSearch } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { getFileUrl } from "@/lib/config.ts";
import { CoverArt } from "./music-controls";
import { MusicListFormModal } from "./music-list-modals";
import MusicListView from "./music-list-view";
import { createMusicList, useMusicListAction, useMusicLists, useSaveAlbum, type IMusicList, type MusicListType } from "./music-lists-service";
import classes from "./music-page.module.css";

type ListCardProps = {
  list: IMusicList;
  onOpen: () => void;
  /** Nur bei Alben: für sich merken */
  saved?: boolean;
  onSave?: () => void;
};

function ListCard({ list, onOpen, saved, onSave }: ListCardProps) {
  const { t } = useTranslation();
  const sub = [list.type === "album" ? list.artist : null, t("{{count}} tracks", { count: list.trackCount })];
  const saveLabel = saved ? t("Remove from saved albums") : t("Save album");
  const card = (
    <UnstyledButton className={classes.card} onClick={onOpen}>
      <span className={classes.cardCover}>
        <CoverArt
          url={list.cover ? getFileUrl(list.cover) : null}
          fallback={list.type === "album" ? <IconDisc size={44} /> : <IconPlaylist size={44} />}
        />
      </span>
      <Text size="sm" fw={600} truncate="end">
        {list.title}
      </Text>
      <Text size="xs" c="dimmed" truncate="end">
        {sub.filter(Boolean).join(" · ")}
      </Text>
    </UnstyledButton>
  );
  if (!onSave) return card;
  return (
    <div className={classes.cardWrap}>
      {card}
      <Tooltip label={saveLabel} withArrow>
        <ActionIcon className={classes.cardSave} variant="default" radius="xl" aria-label={`${saveLabel}: ${list.title}`} aria-pressed={saved} onClick={onSave}>
          {saved ? <IconBookmarkFilled size={16} /> : <IconBookmark size={16} />}
        </ActionIcon>
      </Tooltip>
    </div>
  );
}

const TABS = ["playlists", "saved", "albums"] as const;
type Tab = (typeof TABS)[number];

export default function MusicPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const listId = params.get("list");
  // Beim Öffnen eines Albums bleibt der Reiter in der Adresse, "Zurück" führt wieder dorthin
  const tab: Tab = TABS.find((x) => x === params.get("tab")) ?? "playlists";
  const type: MusicListType = tab === "playlists" ? "playlist" : "album";
  const { data, isPending, isError } = useMusicLists();
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState<{ type: MusicListType; title: string; artist: string; isNew: boolean } | null>(null);
  const create = useMusicListAction(createMusicList);
  const { isSaved, toggle } = useSaveAlbum();
  const openTab = (next: Tab) => setParams(next === "playlists" ? {} : { tab: next });

  if (listId) {
    return (
      <Container size={900} py="lg" className={classes.page}>
        <MusicListView key={listId} id={listId} backTo={tab === "saved" ? "saved" : undefined} onBack={openTab} />
      </Container>
    );
  }

  const all = (type === "playlist"
    ? data?.playlists
    : tab === "albums"
      ? data?.albums
      : data?.saved.flatMap((id) => data.albums.find((a) => a.id === id) ?? [])) ?? [];
  const q = query.trim().toLowerCase();
  const lists = q ? all.filter((l) => `${l.title} ${l.artist}`.toLowerCase().includes(q)) : all;
  const canCreate = tab === "playlists" || (tab === "albums" && !!data?.canCreateAlbums);

  return (
    <Container size={900} py="lg" className={classes.page}>
      <DocumentTitle title={t("Music")} />
      <Group justify="space-between" mb="md">
        <Group gap="xs">
          <IconMusic size={22} />
          <Title order={3}>{t("Music")}</Title>
        </Group>
        {canCreate && (
          <Button
            size="sm"
            leftSection={<IconPlus size={16} />}
            onClick={() => setCreating({ type, title: "", artist: "", isNew: true })}
          >
            {type === "album" ? t("New album") : t("New playlist")}
          </Button>
        )}
      </Group>
      <Tabs
        value={tab}
        onChange={(v) => {
          setQuery("");
          openTab(v as Tab);
        }}
        mb="md"
      >
        <Tabs.List>
          <Tabs.Tab value="playlists" leftSection={<IconPlaylist size={16} />}>
            {t("My playlists")}
          </Tabs.Tab>
          <Tabs.Tab value="saved" leftSection={<IconBookmark size={16} />}>
            {t("Saved albums")}
          </Tabs.Tab>
          <Tabs.Tab value="albums" leftSection={<IconDisc size={16} />}>
            {t("Albums")}
          </Tabs.Tab>
        </Tabs.List>
      </Tabs>
      {all.length > 8 && (
        <TextInput
          mb="md"
          leftSection={<IconSearch size={16} />}
          placeholder={t("Search")}
          aria-label={t("Search")}
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
        />
      )}
      {isPending ? (
        <Loader size="sm" />
      ) : isError ? (
        <Text size="sm" c="red">
          {t("The music could not be loaded.")}
        </Text>
      ) : !lists.length ? (
        <Text size="sm" c="dimmed" ta="center" py="xl">
          {q
            ? t("Nothing found.")
            : tab === "saved"
              ? t("You have not saved any albums yet. Choose the bookmark on an album under “Albums”.")
              : t("You have no playlists yet. Only you can see your playlists.")}
        </Text>
      ) : (
        <SimpleGrid cols={{ base: 2, xs: 3, sm: 4 }} spacing="md">
          {lists.map((l) => (
            <ListCard
              key={l.id}
              list={l}
              onOpen={() => setParams(tab === "saved" ? { tab, list: l.id } : { list: l.id })}
              saved={isSaved(l.id)}
              onSave={type === "album" ? () => toggle(l.id) : undefined}
            />
          ))}
        </SimpleGrid>
      )}
      <MusicListFormModal
        form={creating}
        saving={create.isPending}
        onClose={() => setCreating(null)}
        onSave={(values) =>
          creating &&
          create.mutate(
            { type: creating.type, ...values },
            {
              onSuccess: ({ id }) => {
                setCreating(null);
                setParams({ list: id });
              },
            },
          )
        }
      />
    </Container>
  );
}
