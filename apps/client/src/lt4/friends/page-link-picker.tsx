// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Seite suchen und als Link in die Chat-Eingabe einfügen.
import { useState } from "react";
import { Loader, Modal, ScrollArea, Stack, Text, TextInput, UnstyledButton } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { IconFileDescription, IconSearch } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useSearchSuggestionsQuery } from "@/features/search/queries/search-query.ts";
import { getPageTitle } from "@/features/page/page.utils";
import classes from "./friends.module.css";

export function PageLinkPicker({
  opened,
  onClose,
  onPick,
}: {
  opened: boolean;
  onClose: () => void;
  onPick: (url: string, page: { slugId: string; title: string }) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [debounced] = useDebouncedValue(query.trim(), 250);
  const { data, isFetching } = useSearchSuggestionsQuery({
    query: opened ? debounced : "",
    includePages: true,
    limit: 10,
  });
  const pages = debounced ? (data?.pages ?? []) : [];

  return (
    <Modal opened={opened} onClose={onClose} title={t("Link a page")} zIndex={400}>
      <Stack gap="sm">
        <TextInput
          data-autofocus
          leftSection={<IconSearch size={16} />}
          rightSection={isFetching ? <Loader size="xs" /> : null}
          placeholder={t("Search pages...")}
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
        />
        <ScrollArea.Autosize mah={320}>
          {pages.map((p) => (
            <UnstyledButton
              key={p.id}
              className={classes.pagePick}
              onClick={() => {
                // Kurze Adresse ohne Titel, damit sie ohne Zugriff nichts verrät
                onPick(`${window.location.origin}/p/${p.slugId}`, { slugId: p.slugId, title: getPageTitle(p.title, undefined, t) });
                setQuery("");
              }}
            >
              {p.icon ? <span>{p.icon}</span> : <IconFileDescription size={18} />}
              <span style={{ minWidth: 0 }}>
                <Text size="sm" fw={500} truncate>
                  {getPageTitle(p.title, undefined, t)}
                </Text>
                <Text size="xs" c="dimmed" truncate>
                  {p.space?.name}
                </Text>
              </span>
            </UnstyledButton>
          ))}
          {debounced && !isFetching && pages.length === 0 && (
            <Text size="sm" c="dimmed">
              {t("No results found")}
            </Text>
          )}
        </ScrollArea.Autosize>
        <Text size="xs" c="dimmed">
          {t("People without access to the page see neither its title nor its content.")}
        </Text>
      </Stack>
    </Modal>
  );
}
