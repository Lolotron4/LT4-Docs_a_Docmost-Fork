// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Leiste auf der geteilten Seite: Schalter "Erweiterter Zugriff", danach Notiz und Kommentar.
import { useState } from "react";
import {
  Badge,
  Button,
  Group,
  Modal,
  PasswordInput,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { IconMessage, IconNote } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useSetAtom } from "jotai";
import clsx from "clsx";
import { errorMessage } from "@/lt4/share-guard/share-guard-service";
import { ColorPicker } from "@/lt4/page-notes/note-card";
import { setNoteOpenAtom } from "@/lt4/page-notes/note-atoms";
import { defaultPosition } from "@/lt4/page-notes/note-position";
import {
  INotePosition,
  NOTE_MAX_LENGTH,
  NoteColor,
} from "@/lt4/page-notes/page-notes-service";
import {
  GUEST_NAME_MAX,
  GUEST_SELECTION_MAX,
  guestQuoteAtom,
  useCreateGuestNote,
  useGuestComments,
  useGuestLock,
  useGuestSession,
  useGuestUnlock,
} from "./guest-write-service";
import classes from "./guest-write.module.css";

/** Markierter Text auf der Seite (nicht aus Eingabefeldern oder Kommentaren). */
function selectedPageText() {
  const selection = window.getSelection();
  const node = selection?.anchorNode;
  const element = node instanceof Element ? node : node?.parentElement;
  if (!selection || !element?.closest(".ProseMirror")) return "";
  return selection.toString().replace(/\s+/g, " ").trim().slice(0, GUEST_SELECTION_MAX);
}

export function GuestWriteBar({ pageId }: { pageId: string }) {
  const { t } = useTranslation();
  const { data } = useGuestSession(pageId);
  const lock = useGuestLock(pageId);
  const active = !!data?.enabled && !!data.name;
  const { data: comments } = useGuestComments(pageId, active);
  const setQuote = useSetAtom(guestQuoteAtom);
  const [loginOpen, setLoginOpen] = useState(false);
  const [notePosition, setNotePosition] = useState<INotePosition | null>(null);

  if (!data?.enabled) return null;

  return (
    <div className={clsx("print-hide", classes.bar)} data-active={active || undefined}>
      <Switch
        size="sm"
        label={t("Extended access")}
        checked={active}
        disabled={lock.isPending}
        onChange={(e) => (e.currentTarget.checked ? setLoginOpen(true) : lock.mutate())}
      />
      {active ? (
        <Group gap={6} className={classes.actions}>
          <Text size="sm" c="dimmed" truncate maw={200}>
            {t("as {{name}}", { name: data.name })}
          </Text>
          <Button
            size="compact-sm"
            variant="default"
            leftSection={<IconNote size={15} />}
            // Stelle beim Klick merken, der Dialog verschiebt sonst den sichtbaren Ausschnitt
            onClick={() => setNotePosition(defaultPosition())}
          >
            {t("Page note")}
          </Button>
          <Button
            size="compact-sm"
            variant="default"
            leftSection={<IconMessage size={15} />}
            rightSection={
              comments?.items.length ? (
                <Badge size="xs" variant="light" circle={comments.items.length < 10}>
                  {comments.items.length}
                </Badge>
              ) : undefined
            }
            // Markierung im Text beim Klick nicht verlieren
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const text = selectedPageText();
              setQuote((q) => ({ text, request: q.request + 1 }));
            }}
            title={t("Selected text is quoted in the comment")}
          >
            {t("Comment")}
          </Button>
        </Group>
      ) : (
        <Text size="xs" c="dimmed">
          {t("Write comments and notes with a password")}
        </Text>
      )}
      <LoginModal pageId={pageId} opened={loginOpen} onClose={() => setLoginOpen(false)} />
      <NoteModal pageId={pageId} position={notePosition} onClose={() => setNotePosition(null)} />
    </div>
  );
}

function LoginModal({
  pageId,
  opened,
  onClose,
}: {
  pageId: string;
  opened: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const unlock = useGuestUnlock(pageId);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");

  const close = () => {
    setPassword("");
    unlock.reset();
    onClose();
  };
  const status = (unlock.error as any)?.response?.status;

  return (
    <Modal opened={opened} onClose={close} title={t("Extended access")} centered size="sm">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim() && password) {
            unlock.mutate({ name: name.trim(), password }, { onSuccess: close });
          }
        }}
      >
        <Stack gap="sm">
          <Text size="sm" c="dimmed">
            {t("With the additional password you can write comments and notes on this page.")}
          </Text>
          <TextInput
            label={t("Name")}
            description={t("Shown with your comments and notes")}
            value={name}
            maxLength={GUEST_NAME_MAX}
            onChange={(e) => setName(e.currentTarget.value)}
            data-autofocus
            required
          />
          <PasswordInput
            label={t("Password for extended access")}
            value={password}
            onChange={(e) => setPassword(e.currentTarget.value)}
            autoComplete="off"
            error={
              unlock.error
                ? status === 429
                  ? t("Too many attempts. Please wait a minute.")
                  : t(errorMessage(unlock.error) ?? "Wrong password")
                : undefined
            }
            required
          />
          <Button type="submit" loading={unlock.isPending} disabled={!name.trim() || !password}>
            {t("Unlock")}
          </Button>
        </Stack>
      </form>
    </Modal>
  );
}

function NoteModal({
  pageId,
  position,
  onClose,
}: {
  pageId: string;
  position: INotePosition | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const create = useCreateGuestNote(pageId);
  const setOpen = useSetAtom(setNoteOpenAtom);
  const [text, setText] = useState("");
  const [color, setColor] = useState<NoteColor>("yellow");

  const submit = () => {
    if (!text.trim() || !position || create.isPending) return;
    create.mutate(
      { text: text.trim(), color, position },
      {
        onSuccess: ({ id }) => {
          setText("");
          setOpen({ id, open: true });
          onClose();
        },
      },
    );
  };

  return (
    <Modal opened={!!position} onClose={onClose} title={t("Add note")} centered size="sm">
      <Stack gap="sm">
        <Textarea
          autosize
          minRows={4}
          maxRows={12}
          maxLength={NOTE_MAX_LENGTH}
          placeholder={t("Write a note...")}
          aria-label={t("Note text")}
          value={text}
          onChange={(e) => setText(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit();
          }}
          data-autofocus
        />
        <ColorPicker value={color} onChange={setColor} />
        <Text size="xs" c="dimmed">
          {t("The note is pinned next to the text. Everyone with the link can read it.")}
        </Text>
        <Button onClick={submit} loading={create.isPending} disabled={!text.trim()}>
          {t("Add note")}
        </Button>
      </Stack>
    </Modal>
  );
}
