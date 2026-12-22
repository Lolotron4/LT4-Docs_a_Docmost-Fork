// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Inhalt eines Zettels: Text, Bearbeiten, Farbe, Sichtbarkeit. Wird in der
// Leiste und auf der Seite verwendet.
import { useEffect, useRef, useState } from "react";
import {
  ActionIcon,
  Button,
  Group,
  Menu,
  Stack,
  Text,
  Textarea,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import {
  IconCheck,
  IconDotsVertical,
  IconLock,
  IconPencil,
  IconPin,
  IconPinnedOff,
  IconTrash,
  IconUsers,
  IconWorld,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useSetAtom } from "jotai";
import { LinkedText } from "@/lt4/friends/chat-text";
import { timeAgo } from "@/lib/time.ts";
import {
  INoteInput,
  IPageNote,
  NOTE_COLORS,
  NOTE_MAX_LENGTH,
  NoteColor,
  NoteVisibility,
  useDeleteNote,
  useUpdateNote,
} from "./page-notes-service";
import { setNoteOpenAtom } from "./note-atoms";
import { defaultPosition } from "./note-position";
import classes from "./page-notes.module.css";

export const VISIBILITY_ORDER: NoteVisibility[] = ["private", "space", "public"];

const VISIBILITY_ICONS = { private: IconLock, space: IconUsers, public: IconWorld };

export function useVisibilityInfo() {
  const { t } = useTranslation();
  return {
    private: { label: t("Private"), hint: t("Only you can see this note.") },
    space: { label: t("Space"), hint: t("Everyone in the space who can open this page") },
    public: {
      label: t("Public"),
      hint: t("Also guests, if the page is shared by link or published"),
    },
  } satisfies Record<NoteVisibility, { label: string; hint: string }>;
}

export function VisibilityIcon({ value, size = 14 }: { value: NoteVisibility; size?: number }) {
  const Icon = VISIBILITY_ICONS[value];
  return <Icon size={size} stroke={1.8} aria-hidden />;
}

export function useColorLabels(): Record<NoteColor, string> {
  const { t } = useTranslation();
  return {
    yellow: t("Yellow"),
    green: t("Green"),
    blue: t("Blue"),
    pink: t("Pink"),
    purple: t("Purple"),
    gray: t("Gray"),
  };
}

export function ColorPicker({
  value,
  onChange,
}: {
  value: NoteColor;
  onChange: (color: NoteColor) => void;
}) {
  const { t } = useTranslation();
  const labels = useColorLabels();
  return (
    <Group gap={6} role="group" aria-label={t("Color")}>
      {NOTE_COLORS.map((color) => (
        <UnstyledButton
          key={color}
          className={classes.swatch}
          data-note-color={color}
          aria-pressed={value === color}
          aria-label={labels[color]}
          title={labels[color]}
          onClick={() => onChange(color)}
        >
          {value === color && <IconCheck size={12} stroke={3} aria-hidden />}
        </UnstyledButton>
      ))}
    </Group>
  );
}

interface NoteBodyProps {
  pageId: string;
  note: IPageNote;
  allowed: Record<NoteVisibility, boolean>;
  /** Seiten ohne Textinhalt (Datenbanken) können keine Zettel anheften */
  canPin?: boolean;
  /** Knöpfe links in der Kopfzeile, z. B. Verschieben oder "Zur Stelle" */
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
}

export function NoteBody({ pageId, note, allowed, canPin, leading, trailing }: NoteBodyProps) {
  const { t } = useTranslation();
  const info = useVisibilityInfo();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note.text);
  const input = useRef<HTMLTextAreaElement>(null);
  const update = useUpdateNote(pageId);
  const remove = useDeleteNote(pageId);
  const setOpen = useSetAtom(setNoteOpenAtom);

  // Erst wenn das Menü zu ist, sonst holt es sich den Fokus zurück
  useEffect(() => {
    if (!editing) return;
    const timer = setTimeout(() => {
      input.current?.focus();
      input.current?.setSelectionRange(input.current.value.length, input.current.value.length);
    }, 200);
    return () => clearTimeout(timer);
  }, [editing]);

  const change = (changes: Partial<INoteInput>) => update.mutate({ noteId: note.id, ...changes });

  const save = () => {
    const text = draft.trim();
    if (!text) return;
    if (text === note.text) return setEditing(false);
    update.mutate({ noteId: note.id, text }, { onSuccess: () => setEditing(false) });
  };

  const changeVisibility = (visibility: NoteVisibility) => {
    if (visibility === note.visibility) return;
    if (visibility !== "public") return change({ visibility });
    modals.openConfirmModal({
      title: t("Make this note public?"),
      children: (
        <Text size="sm">
          {t(
            "Guests with a shared link and visitors of published spaces can then read this note, without your name.",
          )}
        </Text>
      ),
      labels: { confirm: t("Make public"), cancel: t("Cancel") },
      onConfirm: () => change({ visibility }),
    });
  };

  const confirmDelete = () =>
    modals.openConfirmModal({
      title: t("Delete note"),
      children: <Text size="sm">{t("This note will be deleted permanently.")}</Text>,
      labels: { confirm: t("Delete"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: () => remove.mutate(note.id),
    });

  const togglePin = () => {
    if (note.position) return change({ position: null });
    change({ position: defaultPosition() });
    setOpen({ id: note.id, open: true });
  };

  return (
    <>
      <div className={classes.head}>
        {leading}
        <Tooltip label={`${info[note.visibility].label}: ${info[note.visibility].hint}`} withArrow multiline maw={240}>
          <span className={classes.badge}>
            <VisibilityIcon value={note.visibility} size={12} />
            {info[note.visibility].label}
          </span>
        </Tooltip>
        <span className={classes.spacer} />
        {(note.isOwn || note.canDelete) && (
          <Menu position="bottom-end" width={220} withinPortal returnFocus={false}>
            <Menu.Target>
              <ActionIcon size="sm" variant="transparent" className={classes.action} aria-label={t("Note options")}>
                <IconDotsVertical size={15} />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              {note.isOwn && (
                <>
                  <Menu.Item
                    leftSection={<IconPencil size={15} />}
                    onClick={() => {
                      setDraft(note.text);
                      setEditing(true);
                    }}
                  >
                    {t("Edit")}
                  </Menu.Item>
                  {canPin && (
                    <Menu.Item
                      leftSection={note.position ? <IconPinnedOff size={15} /> : <IconPin size={15} />}
                      onClick={togglePin}
                    >
                      {note.position ? t("Unpin from page") : t("Pin to page")}
                    </Menu.Item>
                  )}
                  <Menu.Label>{t("Visible to")}</Menu.Label>
                  {VISIBILITY_ORDER.map((v) => (
                    <Menu.Item
                      key={v}
                      leftSection={<VisibilityIcon value={v} size={15} />}
                      rightSection={v === note.visibility ? <IconCheck size={14} /> : null}
                      disabled={!allowed[v] && v !== note.visibility}
                      onClick={() => changeVisibility(v)}
                    >
                      {info[v].label}
                    </Menu.Item>
                  ))}
                  <Menu.Label>{t("Color")}</Menu.Label>
                  <div className={classes.menuColors}>
                    <ColorPicker value={note.color} onChange={(color) => change({ color })} />
                  </div>
                  <Menu.Divider />
                </>
              )}
              <Menu.Item color="red" leftSection={<IconTrash size={15} />} onClick={confirmDelete}>
                {t("Delete note")}
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        )}
        {trailing}
      </div>

      {editing ? (
        <Stack gap={6} className={classes.text}>
          <Textarea
            autosize
            minRows={3}
            maxRows={14}
            maxLength={NOTE_MAX_LENGTH}
            value={draft}
            ref={input}
            aria-label={t("Note text")}
            onChange={(e) => setDraft(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) save();
              if (e.key === "Escape") {
                e.stopPropagation();
                setEditing(false);
              }
            }}
          />
          <Group gap={6} justify="flex-end">
            <Button size="compact-xs" variant="default" onClick={() => setEditing(false)}>
              {t("Cancel")}
            </Button>
            <Button size="compact-xs" onClick={save} loading={update.isPending} disabled={!draft.trim()}>
              {t("Save")}
            </Button>
          </Group>
        </Stack>
      ) : (
        <div className={classes.text}>
          <LinkedText text={note.text} />
        </div>
      )}

      <div className={classes.foot}>
        {note.isOwn
          ? t("My note")
          : note.isGuest
            ? t("{{name}} (guest)", { name: note.creator.name })
            : note.creator.name}{" "}
        · {timeAgo(new Date(note.updatedAt))}
      </div>
    </>
  );
}
