// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Funktionen-Block im Seiten-Editor (Web). Regler und Ansicht für alle
 * speichern darf, wer die Seite bearbeiten darf – auch im Lesemodus. Die
 * Antworten im Aufgabenmodus laufen über dieselbe Schnittstelle wie
 * Lückentext und Auswahlfragen (/cloze/*), inkl. Notenübersicht.
 */
import { useMemo, useState } from "react";
import { type NodeViewProps, useEditorState } from "@tiptap/react";
import { Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { useTranslation } from "react-i18next";
import {
  type PlotAttributes,
  decodePlotAnswers,
  encodePlotAnswers,
  normalizePlotTask,
  plotTaskItems,
} from "@docmost/editor-ext";
import { getClozeGroups } from "../cloze/cloze-service";
import { AnswerModeControls, AnswerSaveStatus, useBlockAnswers } from "../cloze/use-block-answers";
import PlotBlock, { type PlotTaskApi } from "./plot-block";
import PlotResultsModal from "./plot-results-modal";

export default function PlotView(props: NodeViewProps) {
  const { editor, node } = props;
  const { t } = useTranslation();
  const attrs = node.attrs as PlotAttributes;
  const blockId = attrs.plotId || "";

  const canControl = useEditorState({
    editor,
    selector: (ctx) => !!ctx.editor?.isEditable || !!(ctx.editor?.storage as any)?.lt4CanWrite,
  });

  const taskMode = Array.isArray(attrs.functions) && attrs.functions.some((f) => f.task);
  const task = useMemo(() => normalizePlotTask(attrs.task), [attrs.task]);
  const [checked, setChecked] = useState(false);
  const [resultsOpen, setResultsOpen] = useState(false);

  const block = useBlockAnswers<Record<string, string>>({
    editor,
    blockId,
    mode: task.saveMode,
    groupIds: task.groupIds,
    active: taskMode,
    debounceMs: 800,
    empty: {},
    decode: decodePlotAnswers,
    onModeChange: () => setChecked(false),
  });
  const { pageId, value: answers, solutionOnly, shared, noGroup, readOnly } = block;

  const api: PlotTaskApi = {
    answers,
    checked,
    readOnly,
    solutionOnly,
    setAnswer: (fnId, expr) => {
      if (readOnly) return;
      const next = { ...answers, [fnId]: expr };
      setChecked(false);
      block.edit(next, encodePlotAnswers(next));
    },
    check: () => {
      setChecked(true);
      block.saveChecked(encodePlotAnswers(answers));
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
              ? t("Delete all entered terms? This also resets them for everyone sharing these answers.")
              : t("Delete all entered terms?")}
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
      <PlotBlock {...props} canControl={!!canControl} task={taskMode ? api : undefined} loadGroups={getClozeGroups} />
      {resultsOpen && pageId && (
        <PlotResultsModal
          opened={resultsOpen}
          pageId={pageId}
          blockId={blockId}
          title={attrs.title}
          items={plotTaskItems(attrs)}
          onClose={() => setResultsOpen(false)}
        />
      )}
    </>
  );
}
