// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Inhalt eines Zettels für Gäste. Eigene Zettel lassen sich bearbeiten und löschen.
import { ReactNode, useState } from "react";
import { ActionIcon, Button, Group, Stack, Text, Textarea, Tooltip } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconNote, IconPencil, IconTrash } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { GuestText } from "@/lt4/page-notes/guest-text";
import { ColorPicker } from "@/lt4/page-notes/note-card";
import { IGuestNote, NOTE_MAX_LENGTH } from "@/lt4/page-notes/page-notes-service";
import noteClasses from "@/lt4/page-notes/page-notes.module.css";
import { useDeleteGuestNote, useUpdateGuestNote } from "./guest-write-service";

interface Props {
  pageId: string;
  note: IGuestNote;
  leading?: ReactNode;
  trailing?: ReactNode;
}

export function GuestNoteBody({ pageId, note, leading, trailing }: Props) {
  const { t } = useTranslation();
  const update = useUpdateGuestNote(pageId);
  const remove = useDeleteGuestNote(pageId);
  const [draft, setDraft] = useState<string | null>(null);

  const save = () => {
    const text = draft?.trim();
    if (!text) return;
    update.mutate({ noteId: note.id, text }, { onSuccess: () => setDraft(null) });
  };

  const confirmDelete = () =>
    modals.openConfirmModal({
      title: t("Delete note"),
      children: <Text size="sm">{t("This note will be deleted permanently.")}</Text>,
      labels: { confirm: t("Delete"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: () => remove.mutate({ noteId: note.id }),
    });

  return (
    <>
      <div className={noteClasses.head}>
        {leading}
        <span className={noteClasses.badge}>
          <IconNote size={12} aria-hidden /> {t("Page note")}
        </span>
        <span className={noteClasses.spacer} />
        {note.isOwn && draft === null && (
          <>
            <Tooltip label={t("Edit")} withArrow>
              <ActionIcon
                size="sm"
                variant="transparent"
                className={noteClasses.action}
                aria-label={t("Edit")}
                onClick={() => setDraft(note.text)}
              >
                <IconPencil size={14} />
              </ActionIcon>
            </Tooltip>
            <Tooltip label={t("Delete note")} withArrow>
              <ActionIcon
                size="sm"
                variant="transparent"
                className={noteClasses.action}
                aria-label={t("Delete note")}
                onClick={confirmDelete}
              >
                <IconTrash size={14} />
              </ActionIcon>
            </Tooltip>
          </>
        )}
        {trailing}
      </div>
      {draft === null ? (
        <div className={noteClasses.text}>
          <GuestText text={note.text} />
        </div>
      ) : (
        <Stack gap={6} className={noteClasses.text}>
          <Textarea
            autosize
            minRows={3}
            maxRows={14}
            maxLength={NOTE_MAX_LENGTH}
            value={draft}
            aria-label={t("Note text")}
            onChange={(e) => setDraft(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) save();
              if (e.key === "Escape") setDraft(null);
            }}
            autoFocus
          />
          <ColorPicker
            value={note.color}
            onChange={(color) => update.mutate({ noteId: note.id, color })}
          />
          <Group gap={6} justify="flex-end">
            <Button size="compact-xs" variant="default" onClick={() => setDraft(null)}>
              {t("Cancel")}
            </Button>
            <Button size="compact-xs" onClick={save} loading={update.isPending} disabled={!draft.trim()}>
              {t("Save")}
            </Button>
          </Group>
        </Stack>
      )}
      {(note.isOwn || note.guestName) && (
        <div className={noteClasses.foot}>
          {note.isOwn ? t("My note") : t("{{name}} (guest)", { name: note.guestName })}
        </div>
      )}
    </>
  );
}
