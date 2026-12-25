// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { useState } from "react";
import { Button, Group, Modal, Select, Stack, TextInput } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { clampNbBar, NB_BAR_OPTIONS, type NoteblockAttributes } from "@docmost/editor-ext";

interface Props {
  attrs: NoteblockAttributes;
  /** Im Vollbild muss der Dialog innerhalb des Blocks liegen */
  target: HTMLElement | null;
  onClose: () => void;
  onSave: (patch: Partial<NoteblockAttributes>) => void;
}

export default function NoteblockSettingsModal({ attrs, target, onClose, onSave }: Props) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(attrs.title);
  const [author, setAuthor] = useState(attrs.author);
  const [bar, setBar] = useState(clampNbBar(attrs.bar));

  return (
    <Modal opened onClose={onClose} title={t("Song settings")} portalProps={target ? { target } : undefined}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onSave({ title: title.trim(), author: author.trim(), bar });
        }}
      >
        <Stack gap="sm">
          <TextInput label={t("Title")} value={title} maxLength={200} onChange={(e) => setTitle(e.currentTarget.value)} data-autofocus />
          <TextInput label={t("Composer")} value={author} maxLength={200} onChange={(e) => setAuthor(e.currentTarget.value)} />
          <Select
            label={t("Steps per bar")}
            description={t("12 and 24 suit three-four and six-eight time.")}
            data={NB_BAR_OPTIONS.map(String)}
            value={String(bar)}
            allowDeselect={false}
            comboboxProps={{ withinPortal: false }}
            onChange={(v) => setBar(clampNbBar(v))}
          />
          <Group justify="flex-end" mt="xs">
            <Button variant="default" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button type="submit">{t("Save")}</Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
