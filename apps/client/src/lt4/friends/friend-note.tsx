// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Private Notiz über einen Freund: nur für die Person sichtbar, die sie schreibt.
import { useEffect, useState } from "react";
import { Button, Group, Modal, Stack, Text, Textarea } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { useSetNote } from "./friends-service";

const MAX_NOTE_LENGTH = 1000;

export function FriendNoteModal({
  person,
  note,
  canWrite,
  opened,
  onClose,
}: {
  person: { userId: string; name: string | null };
  note: string;
  /** false: keine Freunde mehr, die Notiz lässt sich nur noch löschen */
  canWrite: boolean;
  opened: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(note);
  const save = useSetNote();

  useEffect(() => {
    if (opened) setText(note);
  }, [opened, note]);

  const submit = (value: string) =>
    save.mutate({ userId: person.userId, note: value }, { onSuccess: onClose });

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={t("Private note about {{name}}", { name: person.name ?? "?" })}
      zIndex={400}
      centered
    >
      <Stack gap="sm">
        <Text size="sm" c="dimmed">
          {t("Only you can see this note.")}
        </Text>
        <Textarea
          data-autofocus
          autosize
          minRows={4}
          maxRows={12}
          maxLength={MAX_NOTE_LENGTH}
          readOnly={!canWrite}
          value={text}
          onChange={(e) => setText(e.currentTarget.value)}
          placeholder={t("e.g. birthday, learning group, favorite game")}
          description={`${text.length} / ${MAX_NOTE_LENGTH}`}
          inputWrapperOrder={["label", "input", "description", "error"]}
          aria-label={t("Private note")}
        />
        <Group justify="space-between">
          {note ? (
            <Button
              variant="subtle"
              color="red"
              loading={save.isPending}
              onClick={() => submit("")}
            >
              {t("Delete note")}
            </Button>
          ) : (
            <span />
          )}
          <Group gap="xs">
            <Button variant="default" onClick={onClose}>
              {t("Cancel")}
            </Button>
            {canWrite && (
              <Button
                loading={save.isPending}
                disabled={text.trim() === note}
                onClick={() => submit(text)}
              >
                {t("Save")}
              </Button>
            )}
          </Group>
        </Group>
      </Stack>
    </Modal>
  );
}
