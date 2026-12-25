// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Speichern der Antworten der Chemie-/Physik-Aufgaben im Web (wie
 * Rechenaufgaben): Server über /cloze/*, Speicherarten pro Person, Gruppe,
 * für alle oder gar nicht, Ergebnis-Übersicht für Schreibberechtigte.
 */
import { useState } from "react";
import type { NodeViewProps } from "@tiptap/react";
import { Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { useTranslation } from "react-i18next";
import { decodeSciAnswers, encodeSciAnswers, normalizeSciSaveMode } from "@docmost/editor-ext";
import { AnswerModeControls, AnswerSaveStatus, useBlockAnswers } from "../cloze/use-block-answers";
import type { SciTaskApi } from "./sci-task";

export function useSciTaskWeb(opts: {
  editor: NodeViewProps["editor"];
  blockId: string;
  saveMode: unknown;
  groupIds: unknown;
  /** Block hat Aufgaben (sonst nichts laden/speichern) */
  active: boolean;
}): { api: SciTaskApi; resultsOpen: boolean; closeResults: () => void; pageId: string | null } {
  const { editor, blockId, active } = opts;
  const { t } = useTranslation();

  const [checked, setChecked] = useState(false);
  const [resultsOpen, setResultsOpen] = useState(false);

  const block = useBlockAnswers<Record<string, string>>({
    editor,
    blockId,
    mode: normalizeSciSaveMode(opts.saveMode),
    groupIds: opts.groupIds,
    active,
    debounceMs: 800,
    empty: {},
    decode: decodeSciAnswers,
    onModeChange: () => setChecked(false),
  });
  const { pageId, value: values, scopeKey, solutionOnly, shared, noGroup, readOnly } = block;

  const api: SciTaskApi = {
    values,
    checked,
    readOnly,
    solutionOnly,
    scopeKey,
    setValues: (patch) => {
      if (readOnly) return;
      setChecked(false);
      const next = { ...values, ...patch };
      for (const k of Object.keys(next)) if (next[k] === "") delete next[k];
      block.edit(next, encodeSciAnswers(next));
    },
    setValue: (key, value) => {
      if (readOnly) return;
      setChecked(false);
      const next = { ...values, [key]: value };
      block.edit(next, encodeSciAnswers(next));
    },
    check: () => {
      setChecked(true);
      block.saveChecked(encodeSciAnswers(values));
    },
    clear: () => {
      const doClear = () => {
        setChecked(false);
        return block.reset();
      };
      modals.openConfirmModal({
        title: t("Start over"),
        children: (
          <Text size="sm">
            {shared
              ? t("Delete all entered results? This also resets them for everyone sharing these answers.")
              : t("Delete all entered results?")}
          </Text>
        ),
        labels: { confirm: t("Start over"), cancel: t("Cancel") },
        confirmProps: { color: "red" },
        onConfirm: doClear,
      });
    },
    notice: noGroup ? (
      <Text size="sm" c="orange" mb="sm">
        {t("You are not in any group for this task, so you can only look at it.")}
      </Text>
    ) : undefined,
    headerExtras: active ? (
      <AnswerModeControls answers={block} mr={4} onResults={block.canViewResults ? () => setResultsOpen(true) : undefined} />
    ) : undefined,
    status: <AnswerSaveStatus answers={block} />,
  };

  return { api, resultsOpen, closeResults: () => setResultsOpen(false), pageId };
}
