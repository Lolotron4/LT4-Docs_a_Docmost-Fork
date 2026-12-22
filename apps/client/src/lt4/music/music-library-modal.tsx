// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Auswahl bereits gespeicherter Audiodateien für den Musik-Player. Woher die
 * Liste kommt (Server oder lokales Notizbuch), entscheidet `MusicLibrary`.
 * Auch von der LT4-Docs-App genutzt (nur relative Importe).
 */
import { useEffect, useRef, useState } from "react";
import { Button, Checkbox, Group, Loader, Modal, ScrollArea, Stack, Text, TextInput } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { IconSearch } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

export interface MusicLibraryItem {
  id: string;
  fileName: string;
  size: number;
  mime: string;
  pageTitle?: string | null;
  spaceName?: string | null;
}

export interface MusicLibrary<R> {
  list: (query: string, offset: number) => Promise<{ items: MusicLibraryItem[]; total: number }>;
  /** Stellt die Datei für die aktuelle Seite bereit (kopiert sie bei Bedarf) */
  add: (item: MusicLibraryItem) => Promise<R>;
}

function formatSize(bytes: number) {
  if (!bytes) return "";
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

type Props = {
  opened: boolean;
  onClose: () => void;
  list: MusicLibrary<unknown>["list"];
  onAdd: (items: MusicLibraryItem[]) => void;
};

export function MusicLibraryModal({ opened, onClose, list, onAdd }: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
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
      const res = await list(debounced, offset);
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
  }, [opened]);

  useEffect(() => {
    if (opened) void load(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, debounced]);

  const toggle = (item: MusicLibraryItem) =>
    setPicked((p) => (p.some((x) => x.id === item.id) ? p.filter((x) => x.id !== item.id) : [...p, item]));

  return (
    <Modal opened={opened} onClose={onClose} title={t("Add saved music")} size="lg">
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
        {failed ? (
          <Text size="sm" c="red">
            {t("The saved music could not be loaded.")}
          </Text>
        ) : !items.length && !loading ? (
          <Text size="sm" c="dimmed" ta="center" py="md">
            {debounced ? t("No matching audio files.") : t("There are no saved audio files yet.")}
          </Text>
        ) : (
          <ScrollArea.Autosize mah={360} type="auto">
            <Stack gap={10} pr="sm">
              {items.map((f) => (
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
          <Button disabled={!picked.length} onClick={() => onAdd(picked)}>
            {picked.length ? t("Add {{count}} selected", { count: picked.length }) : t("Add")}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
