// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Rechenaufgaben im Seiten-Editor (Web). Die Antworten laufen über dieselbe
 * Schnittstelle wie Lückentext und Auswahlfragen (/cloze/*), inkl.
 * Notenübersicht. Die Zufallszahlen hängen am Speicherschlüssel und werden
 * auf dem Server zum Bewerten nachgerechnet.
 */
import { useState } from "react";
import { type NodeViewProps, useEditorState } from "@tiptap/react";
import { Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { useTranslation } from "react-i18next";
import {
  type MathAnswers,
  type MathTaskAttributes,
  decodeMathAnswers,
  encodeMathAnswers,
  normalizeMathSaveMode,
} from "@docmost/editor-ext";
import { getClozeGroups } from "../cloze/cloze-service";
import { AnswerModeControls, AnswerSaveStatus, useBlockAnswers } from "../cloze/use-block-answers";
import MathTaskBlock, { type MathTaskApi } from "./mathtask-block";
import MathTaskResultsModal from "./mathtask-results-modal";

export default function MathTaskView(props: NodeViewProps) {
  const { editor, node } = props;
  const { t } = useTranslation();
  const attrs = node.attrs as MathTaskAttributes;
  const blockId = attrs.mathTaskId || "";

  const canControl = useEditorState({
    editor,
    selector: (ctx) => !!ctx.editor?.isEditable || !!(ctx.editor?.storage as any)?.lt4CanWrite,
  });

  const [checked, setChecked] = useState(false);
  const [resultsOpen, setResultsOpen] = useState(false);

  const block = useBlockAnswers<MathAnswers>({
    editor,
    blockId,
    mode: normalizeMathSaveMode(attrs.saveMode),
    groupIds: attrs.groupIds,
    debounceMs: 800,
    empty: EMPTY,
    decode: decodeMathAnswers,
    onModeChange: () => setChecked(false),
  });
  const { pageId, value: answers, scopeKey, solutionOnly, shared, noGroup, readOnly } = block;

  const api: MathTaskApi = {
    answers,
    seedScope: scopeKey,
    checked,
    readOnly,
    solutionOnly,
    setAnswer: (key, value) => {
      if (readOnly) return;
      setChecked(false);
      const next = { ...answers, values: { ...answers.values, [key]: value } };
      block.edit(next, encodeMathAnswers(next));
    },
    check: () => {
      setChecked(true);
      block.saveChecked(encodeMathAnswers(answers));
    },
    newNumbers: () => {
      if (readOnly) return;
      const doIt = () => {
        setChecked(false);
        const next = { variant: answers.variant + 1, values: {} };
        block.edit(next, encodeMathAnswers(next));
        block.pushNow(encodeMathAnswers(next), true);
      };
      if (!Object.values(answers.values).some((v) => v.trim())) return doIt();
      modals.openConfirmModal({
        title: t("New numbers"),
        children: (
          <Text size="sm">
            {shared
              ? t("Get new numbers? The entered answers are deleted, also for everyone sharing them.")
              : t("Get new numbers? The entered answers are deleted.")}
          </Text>
        ),
        labels: { confirm: t("New numbers"), cancel: t("Cancel") },
        onConfirm: doIt,
      });
    },
    clear: () => {
      const doClear = () => {
        setChecked(false);
        if (answers.variant) {
          // Variante behalten, damit die Zahlen gleich bleiben
          const next = { variant: answers.variant, values: {} };
          block.edit(next, encodeMathAnswers(next));
          return block.pushNow(encodeMathAnswers(next));
        }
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
    headerExtras: (
      <AnswerModeControls answers={block} mr={4} onResults={block.canViewResults ? () => setResultsOpen(true) : undefined} />
    ),
    status: <AnswerSaveStatus answers={block} />,
  };

  return (
    <>
      <MathTaskBlock {...props} canControl={!!canControl} task={api} loadGroups={getClozeGroups} />
      {resultsOpen && pageId && (
        <MathTaskResultsModal
          opened={resultsOpen}
          pageId={pageId}
          blockId={blockId}
          attrs={attrs}
          onClose={() => setResultsOpen(false)}
        />
      )}
    </>
  );
}

const EMPTY: MathAnswers = { variant: 0, values: {} };
