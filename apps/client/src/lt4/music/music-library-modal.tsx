// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Auswahl bereits gespeicherter Audiodateien oder Bilder (Albumbild) für den
 * Musik-Player. Woher die
 * Liste kommt (Server oder lokales Notizbuch), entscheidet `MusicLibrary`.
 * Auch von der LT4-Docs-App genutzt (nur relative Importe).
 */
import { useEffect, useRef, useState } from "react";
import { Button, Checkbox, Group, Loader, Modal, ScrollArea, Select, SimpleGrid, Stack, Text, TextInput } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { IconSearch } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import classes from "./music.module.css";

export interface MusicLibraryItem {
  id: string;
  fileName: string;
  size: number;
  mime: string;
  pageTitle?: string | null;
  spaceName?: string | null;
}

export interface MusicLibrarySpace {
  id: string;
  name: string;
  count: number;
}

export interface MusicLibrary<R> {
  /** Bereiche mit passenden Dateien (für den Filter) */
  spaces: () => Promise<MusicLibrarySpace[]>;
  /** `spaceId` null = alle Bereiche */
  list: (query: string, offset: number, spaceId: string | null) => Promise<{ items: MusicLibraryItem[]; total: number }>;
  /** Stellt die Datei für die aktuelle Seite bereit (kopiert sie bei Bedarf) */
  add: (item: MusicLibraryItem) => Promise<R>;
  /** Adresse der Vorschau; vorhanden = Bilder statt Musik */
  imageUrl?: (item: MusicLibraryItem) => Promise<string | null>;
}

export function formatSize(bytes: number) {
  if (!bytes) return "";
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Vorschaubild, das seine Adresse erst beim Anzeigen auflöst. */
function ImageTile({ item, imageUrl, onPick }: { item: MusicLibraryItem; imageUrl: NonNullable<MusicLibrary<unknown>["imageUrl"]>; onPick: () => void }) {
  const { t } = useTranslation();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    imageUrl(item).then((u) => alive && setUrl(u), () => undefined);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);
  const info = [item.pageTitle || t("untitled"), item.spaceName, formatSize(item.size)].filter(Boolean).join(" · ");
  return (
    <button type="button" className={classes.imageTile} onClick={onPick} aria-label={item.fileName} title={`${item.fileName}\n${info}`}>
      <span className={classes.imageThumb}>{url && <img src={url} alt="" loading="lazy" />}</span>
      <Text component="span" size="xs" truncate="end">
        {item.fileName}
      </Text>
      <Text component="span" size="xs" c="dimmed" truncate="end">
        {item.pageTitle || t("untitled")}
      </Text>
    </button>
  );
}

type Props = {
  opened: boolean;
  onClose: () => void;
  library: MusicLibrary<unknown>;
  onAdd: (items: MusicLibraryItem[]) => void;
  zIndex?: number;
};

export function MusicLibraryModal({ opened, onClose, library, onAdd, zIndex }: Props) {
  const { t } = useTranslation();
  const { imageUrl } = library;
  const [query, setQuery] = useState("");
  const [spaces, setSpaces] = useState<MusicLibrarySpace[]>([]);
  const [spaceId, setSpaceId] = useState<string | null>(null);
  const [debounced] = useDebouncedValue(query.trim(), 250);
  const [items, setItems] = useState<MusicLibraryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  // bleibt beim Suchen erhalten; Reihenfolge = Reihenfolge des Anklickens
  const [picked, setPicked] = useState<MusicLibraryItem[]>([]);
  const request = useRef(0);

  const load = async (offset: number) => {
    const id = ++request.current;
    setLoading(true);
    setFailed(false);
    try {
      const res = await library.list(debounced, offset, spaceId);
      if (id !== request.current) return;
      setItems((prev) => (offset ? [...prev, ...res.items] : res.items));
      setTotal(res.total);
    } catch {
      if (id === request.current) setFailed(true);
    } finally {
      if (id === request.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (!opened) return;
    setQuery("");
    setPicked([]);
    setSpaceId(null);
    // ohne Bereichsliste geht die Auswahl trotzdem, nur ohne Filter
    library.spaces().then(setSpaces, () => setSpaces([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened]);

  useEffect(() => {
    if (opened) void load(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, debounced, spaceId]);

  const toggle = (item: MusicLibraryItem) =>
    setPicked((p) => (p.some((x) => x.id === item.id) ? p.filter((x) => x.id !== item.id) : [...p, item]));

  return (
    <Modal opened={opened} onClose={onClose} title={imageUrl ? t("Choose saved image") : t("Add saved music")} size="lg" zIndex={zIndex}>
      <Stack gap="md">
        <TextInput
          placeholder={t("Search by file name or page")}
          aria-label={t("Search by file name or page")}
          leftSection={<IconSearch size={16} />}
          rightSection={loading ? <Loader size={14} /> : null}
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
          data-autofocus
        />
        {spaces.length > 1 && (
          <Select
            label={t("Space")}
            placeholder={t("All spaces")}
            value={spaceId}
            onChange={(v) => setSpaceId(v ? String(v) : null)}
            data={spaces.map((s) => ({ value: s.id, label: `${s.name} (${s.count})` }))}
            searchable
            clearable
            comboboxProps={zIndex ? { zIndex: zIndex + 10 } : undefined}
          />
        )}
        {failed ? (
          <Text size="sm" c="red">
            {imageUrl ? t("The saved images could not be loaded.") : t("The saved music could not be loaded.")}
          </Text>
        ) : !items.length && !loading ? (
          <Text size="sm" c="dimmed" ta="center" py="md">
            {imageUrl
              ? debounced
                ? t("No matching images.")
                : t("There are no saved images yet.")
              : debounced
                ? t("No matching audio files.")
                : t("There are no saved audio files yet.")}
          </Text>
        ) : (
          <ScrollArea.Autosize mah={360} type="auto">
            <Stack gap={10} pr="sm">
              {imageUrl && (
                <SimpleGrid cols={{ base: 2, xs: 4 }} spacing="xs">
                  {items.map((f) => (
                    <ImageTile key={f.id} item={f} imageUrl={imageUrl} onPick={() => onAdd([f])} />
                  ))}
                </SimpleGrid>
              )}
              {!imageUrl && items.map((f) => (
                <Checkbox
                  key={f.id}
                  checked={picked.some((x) => x.id === f.id)}
                  onChange={() => toggle(f)}
                  label={f.fileName}
                  description={[f.pageTitle || t("untitled"), f.spaceName, formatSize(f.size)].filter(Boolean).join(" · ")}
                  styles={{ label: { wordBreak: "break-word" } }}
                />
              ))}
              {items.length < total && (
                <Button variant="subtle" size="xs" loading={loading} onClick={() => void load(items.length)}>
                  {t("Load more")}
                </Button>
              )}
            </Stack>
          </ScrollArea.Autosize>
        )}
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onClose}>
            {t("Cancel")}
          </Button>
          {!imageUrl && (
            <Button disabled={!picked.length} onClick={() => onAdd(picked)}>
              {picked.length ? t("Add {{count}} selected", { count: picked.length }) : t("Add")}
            </Button>
          )}
        </Group>
      </Stack>
    </Modal>
  );
}
