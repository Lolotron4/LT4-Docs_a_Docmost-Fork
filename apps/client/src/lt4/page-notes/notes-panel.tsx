// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Leiste "Notizen": neue Notiz schreiben, alle Notizen der Seite, Filter.
import { useState } from "react";
import {
  ActionIcon,
  Button,
  Group,
  Indicator,
  Menu,
  SegmentedControl,
  Stack,
  Switch,
  Text,
  Textarea,
  Tooltip,
} from "@mantine/core";
import { IconMapPin, IconNote } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { useAtom, useSetAtom } from "jotai";
import { extractPageSlugId } from "@/lib";
import { usePageQuery } from "@/features/page/queries/page-query.ts";
import { useAsideTriggerProps } from "@/hooks/use-toggle-aside.tsx";
import {
  NOTE_MAX_LENGTH,
  NoteColor,
  NoteVisibility,
  useCreateNote,
  usePageNotes,
} from "./page-notes-service";
import { highlightedNoteAtom, notesVisibleAtom, setNoteOpenAtom } from "./note-atoms";
import { defaultPosition } from "./note-position";
import {
  ColorPicker,
  NoteBody,
  VISIBILITY_ORDER,
  VisibilityIcon,
  useVisibilityInfo,
} from "./note-card";
import classes from "./page-notes.module.css";

/** Knopf in der Kopfzeile der Seite, mit Anzahl der Notizen. */
export function NotesButton({ pageId }: { pageId?: string }) {
  const { t } = useTranslation();
  const trigger = useAsideTriggerProps("notes");
  const { data } = usePageNotes(pageId);
  const count = data?.items.length ?? 0;
  return (
    <Tooltip label={t("Page notes")} openDelay={250} withArrow>
      <Indicator label={count} disabled={!count} size={14} offset={5} color="yellow.6" zIndex={1} visibleFrom="sm">
        <ActionIcon variant="subtle" color="dark" aria-label={t("Page notes")} {...trigger}>
          <IconNote size={20} stroke={2} />
        </ActionIcon>
      </Indicator>
    </Tooltip>
  );
}

/** Auf dem Handy ist die Kopfzeile zu schmal, dort steht "Notizen" im Seitenmenü. */
export function NotesMenuItem({ pageId }: { pageId?: string }) {
  const { t } = useTranslation();
  const { onClick } = useAsideTriggerProps("notes");
  const { data } = usePageNotes(pageId);
  const count = data?.items.length ?? 0;
  return (
    <Menu.Item
      hiddenFrom="sm"
      leftSection={<IconNote size={16} />}
      rightSection={count ? <Text size="xs" c="dimmed">{count}</Text> : null}
      onClick={onClick}
    >
      {t("Page notes")}
    </Menu.Item>
  );
}

export default function NotesPanel() {
  const { pageSlug } = useParams();
  const { data: page } = usePageQuery({ pageId: extractPageSlugId(pageSlug) });
  if (!page) return null;
  return <NotesList key={page.id} pageId={page.id} canPin={!page.isBase} />;
}

function NotesList({ pageId, canPin }: { pageId: string; canPin: boolean }) {
  const { t } = useTranslation();
  const info = useVisibilityInfo();
  const { data, isError } = usePageNotes(pageId);
  const [filter, setFilter] = useState<"all" | NoteVisibility>("all");
  const [visible, setVisible] = useAtom(notesVisibleAtom);
  const setOpen = useSetAtom(setNoteOpenAtom);
  const setHighlighted = useSetAtom(highlightedNoteAtom);

  if (isError) {
    return <Text size="sm" c="dimmed">{t("Notes could not be loaded.")}</Text>;
  }
  if (!data) return null;

  const items = data.items.filter((n) => filter === "all" || n.visibility === filter);

  const showOnPage = (id: string) => {
    setVisible(true);
    setOpen({ id, open: true });
    setHighlighted(id);
  };

  return (
    <Stack gap="sm">
      <NoteComposer pageId={pageId} allowed={data.allowed} canPin={canPin} />

      {canPin && (
        <Switch
          size="xs"
          label={t("Show pinned notes on the page")}
          checked={visible}
          onChange={(e) => setVisible(e.currentTarget.checked)}
        />
      )}

      <SegmentedControl
        size="xs"
        fullWidth
        value={filter}
        onChange={(v) => setFilter(v as typeof filter)}
        data={[
          { value: "all", label: t("All") },
          ...VISIBILITY_ORDER.map((v) => ({ value: v, label: info[v].label })),
        ]}
      />

      {!items.length && (
        <Text size="sm" c="dimmed" ta="center" py="md">
          {t("No notes yet")}
        </Text>
      )}

      {items.map((note) => (
        <article key={note.id} className={classes.card} data-note-color={note.color}>
          <NoteBody
            pageId={pageId}
            note={note}
            allowed={data.allowed}
            canPin={canPin}
            trailing={
              canPin &&
              note.position && (
                <Tooltip label={t("Show on page")} withArrow>
                  <ActionIcon
                    size="sm"
                    variant="transparent"
                    className={classes.action}
                    aria-label={t("Show on page")}
                    onClick={() => showOnPage(note.id)}
                  >
                    <IconMapPin size={15} />
                  </ActionIcon>
                </Tooltip>
              )
            }
          />
        </article>
      ))}
    </Stack>
  );
}

function NoteComposer({
  pageId,
  allowed,
  canPin,
}: {
  pageId: string;
  allowed: Record<NoteVisibility, boolean>;
  canPin: boolean;
}) {
  const { t } = useTranslation();
  const info = useVisibilityInfo();
  const [text, setText] = useState("");
  const [color, setColor] = useState<NoteColor>("yellow");
  const [visibility, setVisibility] = useState<NoteVisibility>("private");
  const [pin, setPin] = useState(true);
  const create = useCreateNote(pageId);
  const setOpen = useSetAtom(setNoteOpenAtom);

  const submit = () => {
    if (!text.trim() || create.isPending) return;
    create.mutate(
      {
        text: text.trim(),
        color,
        visibility,
        position: canPin && pin ? defaultPosition() : null,
      },
      {
        onSuccess: ({ id }) => {
          setText("");
          if (canPin && pin) setOpen({ id, open: true });
        },
      },
    );
  };

  return (
    <div className={classes.card} data-note-color={color}>
      <Stack gap={8}>
        <Textarea
          autosize
          minRows={3}
          maxRows={12}
          maxLength={NOTE_MAX_LENGTH}
          placeholder={t("Write a note...")}
          aria-label={t("Note text")}
          value={text}
          onChange={(e) => setText(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit();
          }}
        />
        <ColorPicker value={color} onChange={setColor} />
        <SegmentedControl
          size="xs"
          fullWidth
          value={visibility}
          aria-label={t("Visible to")}
          onChange={(v) => setVisibility(v as NoteVisibility)}
          data={VISIBILITY_ORDER.map((v) => ({
            value: v,
            disabled: !allowed[v],
            label: (
              <Group gap={4} wrap="nowrap" justify="center">
                <VisibilityIcon value={v} />
                <span>{info[v].label}</span>
              </Group>
            ),
          }))}
        />
        <Text size="xs" className={classes.hint}>
          {info[visibility].hint}
        </Text>
        <Group justify="space-between" gap="xs">
          {canPin ? (
            <Switch
              size="xs"
              label={t("Pin to page")}
              checked={pin}
              onChange={(e) => setPin(e.currentTarget.checked)}
            />
          ) : (
            <span />
          )}
          <Button size="xs" onClick={submit} loading={create.isPending} disabled={!text.trim()}>
            {t("Add note")}
          </Button>
        </Group>
      </Stack>
    </div>
  );
}
