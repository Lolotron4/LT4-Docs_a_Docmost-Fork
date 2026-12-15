// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Vokabeltrainer (Knoten "vocab") wie in der Web-Version. In der App bleibt
// der Lernstand auf diesem Gerät (komplett offline); Wörter und Einstellungen
// wandern mit der Seite (.lt4docs / Server-Import) und gelten dort wieder.
import { secureKv } from "../lib/secure-kv";
import { useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { ActionIcon, Box, Group, Text, Tooltip } from "@mantine/core";
import { IconLanguage, IconPencil, IconSchool } from "@tabler/icons-react";
import { modals } from "@mantine/modals";
import {
  type FlashcardProgress,
  type VocabAttributes,
  normalizeFlashcardProgress,
  normalizeVocabEntries,
  vocabUsableEntries,
} from "@docmost/editor-ext";
import clozeClasses from "../../../client/src/lt4/cloze/cloze.module.css";
import VocabPanel from "../../../client/src/lt4/vocab/vocab-panel";
import VocabEditModal from "../../../client/src/lt4/vocab/vocab-edit-modal";

const clsx = (...c: unknown[]) => c.filter(Boolean).join(" ");
const key = (id: string) => `lt4-app-vocab:${id}`;

function readProgress(id: string): FlashcardProgress {
  try {
    return normalizeFlashcardProgress(secureKv.getItem(key(id)) || "{}");
  } catch {
    return {};
  }
}
function writeProgress(id: string, v: FlashcardProgress | null) {
  try {
    if (v) secureKv.setItem(key(id), JSON.stringify(v));
    else secureKv.removeItem(key(id));
  } catch {
    /* egal */
  }
}

export default function VocabView({ node, editor, updateAttributes, selected }: NodeViewProps) {
  const attrs = node.attrs as VocabAttributes;
  const id = attrs.deckId || "";
  const persist = attrs.saveMode === "person" || !attrs.saveMode;
  const noBoxes = attrs.saveMode === "none";
  const count = vocabUsableEntries(normalizeVocabEntries(attrs.entries)).length;
  const terms = attrs.kind === "terms";

  const [progress, setProgress] = useState<FlashcardProgress>(() => (persist ? readProgress(id) : {}));
  const [editOpen, setEditOpen] = useState(() => {
    const s = (editor.storage as any)?.vocab;
    if (s?.autoOpenId && s.autoOpenId === id) {
      s.autoOpenId = null;
      return true;
    }
    return false;
  });

  return (
    <NodeViewWrapper className={clsx(clozeClasses.wrapper, selected && editor.isEditable && clozeClasses.selected)} contentEditable={false}>
      <Group justify="space-between" wrap="nowrap" className={clozeClasses.header}>
        <Group gap={8} wrap="nowrap">
          {terms ? <IconSchool size={18} className={clozeClasses.headerIcon} /> : <IconLanguage size={18} className={clozeClasses.headerIcon} />}
          <Text fw={600}>{attrs.title || (terms ? "Fachwörter" : "Vokabeltrainer")}</Text>
          {count > 0 && <Text size="sm" c="dimmed">{count === 1 ? "1 Wort" : `${count} Wörter`}</Text>}
        </Group>
        {editor.isEditable && (
          <Tooltip label="Wortliste bearbeiten" withArrow>
            <ActionIcon variant="subtle" color="gray" onClick={() => setEditOpen(true)} data-vocab-interactive>
              <IconPencil size={18} />
            </ActionIcon>
          </Tooltip>
        )}
      </Group>

      {attrs.instruction && (
        <Box className={clozeClasses.instruction}>
          <Text size="sm" className={clozeClasses.preWrap}>{attrs.instruction}</Text>
        </Box>
      )}

      <VocabPanel
        deckId={id}
        attrs={attrs}
        progress={progress}
        persist={persist}
        canEdit={editor.isEditable}
        onRate={(k, entry) =>
          setProgress((p) => {
            const next = { ...p, [k]: entry };
            writeProgress(id, next);
            return next;
          })
        }
        onReset={() =>
          modals.openConfirmModal({
            title: "Lernstand zurücksetzen",
            children: <Text size="sm">Alle Wörter wieder an den Anfang legen? Dein Lernstand für diese Liste wird gelöscht.</Text>,
            labels: { confirm: "Zurücksetzen", cancel: "Abbrechen" },
            confirmProps: { color: "red" },
            onConfirm: () => {
              setProgress({});
              writeProgress(id, null);
            },
          })
        }
        status={attrs.saveMode === "list" || noBoxes ? null : persist ? "Lernstand auf diesem Gerät gespeichert" : "Lernstand wird nicht gespeichert"}
      />

      {editOpen && (
        <VocabEditModal opened attrs={attrs} onClose={() => setEditOpen(false)}
          saveModeHint="Gilt auf dem Server. In der App bleibt der Lernstand immer auf diesem Gerät."
          onSave={(a) => { updateAttributes(a); setEditOpen(false); }} />
      )}
    </NodeViewWrapper>
  );
}
