// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Ersatz für apps/client/src/lt4/friends/page-link-picker.tsx: Seite aus dem lokalen Notizbuch aussuchen.
import { useState } from "react";
import { Modal, ScrollArea, Stack, Text, TextInput, UnstyledButton } from "@mantine/core";
import { IconSearch } from "@tabler/icons-react";
import { useStore } from "../lib/store";

export function PageLinkPicker({ opened, onClose, onPick }: {
  opened: boolean;
  onClose: () => void;
  onPick: (url: string, page: { slugId: string; title: string }) => void;
}) {
  const { state } = useStore();
  const [query, setQuery] = useState("");
  const pages = state.pages.filter((p) => !p.isBase && (p.title || "Unbenannt").toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <Modal opened={opened} onClose={onClose} title="Seite wählen" zIndex={450}>
      <Stack gap="sm">
        <TextInput data-autofocus leftSection={<IconSearch size={16} />} placeholder="Seiten suchen …" value={query} onChange={(e) => setQuery(e.currentTarget.value)} />
        <ScrollArea.Autosize mah={320}>
          {pages.map((p) => (
            <UnstyledButton
              key={p.id} className="lt4-tree-row" w="100%" px={8} py={6}
              onClick={() => {
                onPick("", { slugId: p.id, title: p.title || "Unbenannt" });
                setQuery("");
              }}
            >
              <Text size="sm" fw={500} truncate>{p.icon ? `${p.icon} ` : ""}{p.title || "Unbenannt"}</Text>
              <Text size="xs" c="dimmed" truncate>{state.spaces.find((s) => s.id === p.spaceId)?.name}</Text>
            </UnstyledButton>
          ))}
          {!pages.length && <Text size="sm" c="dimmed">Keine Seite gefunden</Text>}
        </ScrollArea.Autosize>
      </Stack>
    </Modal>
  );
}
