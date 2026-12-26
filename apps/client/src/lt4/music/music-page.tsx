// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Seite "Musik" (/music): eigene Playlisten und Alben für alle. Gespielt wird im
// Mini-Player, die Musik läuft also beim Seitenwechsel weiter.
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button, Container, Group, Loader, SimpleGrid, Tabs, Text, TextInput, Title, UnstyledButton } from "@mantine/core";
import { IconDisc, IconMusic, IconPlaylist, IconPlus, IconSearch } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { getFileUrl } from "@/lib/config.ts";
import { CoverArt } from "./music-controls";
import { MusicListFormModal } from "./music-list-modals";
import MusicListView from "./music-list-view";
import { createMusicList, useMusicListAction, useMusicLists, type IMusicList, type MusicListType } from "./music-lists-service";
import classes from "./music-page.module.css";

function ListCard({ list, onOpen }: { list: IMusicList; onOpen: () => void }) {
  const { t } = useTranslation();
  const sub = [list.type === "album" ? list.artist : null, t("{{count}} tracks", { count: list.trackCount })];
  return (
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
}

export default function MusicPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const listId = params.get("list");
  const tab: MusicListType = params.get("tab") === "albums" ? "album" : "playlist";
  const { data, isPending, isError } = useMusicLists();
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState<{ type: MusicListType; title: string; artist: string; isNew: boolean } | null>(null);
  const create = useMusicListAction(createMusicList);
  const openTab = (type: MusicListType) => setParams(type === "album" ? { tab: "albums" } : {});

  if (listId) {
    return (
      <Container size={900} py="lg" className={classes.page}>
        <MusicListView key={listId} id={listId} onBack={openTab} />
      </Container>
    );
  }

  const all = (tab === "album" ? data?.albums : data?.playlists) ?? [];
  const q = query.trim().toLowerCase();
  const lists = q ? all.filter((l) => `${l.title} ${l.artist}`.toLowerCase().includes(q)) : all;
  const canCreate = tab === "playlist" || !!data?.canCreateAlbums;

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
            onClick={() => setCreating({ type: tab, title: "", artist: "", isNew: true })}
          >
            {tab === "album" ? t("New album") : t("New playlist")}
          </Button>
        )}
      </Group>
      <Tabs
        value={tab}
        onChange={(v) => {
          setQuery("");
          openTab(v === "album" ? "album" : "playlist");
        }}
        mb="md"
      >
        <Tabs.List>
          <Tabs.Tab value="playlist" leftSection={<IconPlaylist size={16} />}>
            {t("My playlists")}
          </Tabs.Tab>
          <Tabs.Tab value="album" leftSection={<IconDisc size={16} />}>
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
            : tab === "album"
              ? t("There are no albums yet. Everyone in this workspace can open and play albums.")
              : t("You have no playlists yet. Only you can see your playlists.")}
        </Text>
      ) : (
        <SimpleGrid cols={{ base: 2, xs: 3, sm: 4 }} spacing="md">
          {lists.map((l) => (
            <ListCard key={l.id} list={l} onOpen={() => setParams({ list: l.id })} />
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
