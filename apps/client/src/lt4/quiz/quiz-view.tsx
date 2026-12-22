// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Auswahlfragen (Single/Multiple Choice) im Editor. Alle (auch mit Leserecht)
 * können ankreuzen; gespeichert wird je nach Block pro Person, pro Gruppe, für
 * alle oder gar nicht – über dieselbe Schnittstelle wie der Lückentext
 * (/cloze/*). Wer bearbeiten darf, sieht den Stift und die Ergebnisse.
 */
import { useEffect, useMemo, useState } from "react";
import { NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Group,
  Text,
  Tooltip,
} from "@mantine/core";
import {
  IconCheck,
  IconEye,
  IconEyeOff,
  IconListCheck,
  IconPencil,
  IconTrash,
} from "@tabler/icons-react";
import { modals } from "@mantine/modals";
import { useTranslation } from "react-i18next";
import clsx from "clsx";
import {
  type QuizAttributes,
  type QuizQuestion,
  type QuizSaveMode,
  type QuizSelection,
  decodeQuizSelection,
  encodeQuizSelection,
  isQuizQuestionCorrect,
  normalizeQuizQuestions,
  quizAnswerableQuestions,
} from "@docmost/editor-ext";
import { getClozeGroups } from "../cloze/cloze-service";
import { AnswerModeControls, AnswerSaveStatus, useBlockAnswers } from "../cloze/use-block-answers";
import clozeClasses from "../cloze/cloze.module.css";
import QuizQuestions from "./quiz-questions";
import QuizEditModal from "./quiz-edit-modal";
import QuizResultsModal from "./quiz-results-modal";

export default function QuizView(props: NodeViewProps) {
  const { node, editor, updateAttributes, selected } = props;
  const { t } = useTranslation();
  const attrs = node.attrs as QuizAttributes;
  const quizId = attrs.quizId || "";

  const questions = useMemo(
    () => quizAnswerableQuestions(normalizeQuizQuestions(attrs.questions)),
    [attrs.questions],
  );

  const mode: QuizSaveMode = attrs.saveMode || "person";
  const [checked, setChecked] = useState<Record<string, boolean> | null>(null);
  const [showSolution, setShowSolution] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [resultsOpen, setResultsOpen] = useState(false);

  const block = useBlockAnswers<QuizSelection>({
    editor,
    blockId: quizId,
    mode,
    groupIds: attrs.groupIds,
    debounceMs: 500,
    empty: {},
    decode: decodeQuizSelection,
    onModeChange: () => {
      setChecked(null);
      setShowSolution(false);
    },
  });
  const { pageId, value: selection, solutionOnly, shared, noGroup, readOnly } = block;

  useEffect(() => {
    const storage = (editor.storage as any)?.quiz;
    if (storage?.autoOpenId && storage.autoOpenId === quizId && editor.isEditable) {
      storage.autoOpenId = null;
      setEditOpen(true);
    }
  }, [quizId]);

  const canEdit = editor.isEditable;
  const canViewResults = canEdit && block.canViewResults;
  // "Für alle: Lösungen": wer nur liest, sieht die Lösung gleich (ohne anzukreuzen)
  const autoSolution = solutionOnly;
  const solutionVisible = showSolution || autoSolution;

  function toggle(q: QuizQuestion, optionId: string) {
    if (readOnly) return;
    const current = selection[q.id] ?? [];
    const nextIds = q.multiple
      ? current.includes(optionId)
        ? current.filter((id) => id !== optionId)
        : [...current, optionId]
      : [optionId];
    const next = { ...selection, [q.id]: nextIds };
    if (!nextIds.length) delete next[q.id];
    if (checked && q.id in checked) {
      const c = { ...checked };
      delete c[q.id];
      setChecked(c);
    }
    block.edit(next, encodeQuizSelection(next));
  }

  function check() {
    const results: Record<string, boolean> = {};
    for (const q of questions) results[q.id] = isQuizQuestionCorrect(q, selection[q.id]);
    setChecked(results);
    block.saveChecked(encodeQuizSelection(selection));
  }

  function clear() {
    const doClear = () => {
      setChecked(null);
      setShowSolution(false);
      return block.reset();
    };
    if (!Object.keys(selection).length) return doClear();
    modals.openConfirmModal({
      title: t("Delete answer"),
      children: (
        <Text size="sm">
          {shared
            ? t("Remove all ticks in these questions? This also clears them for everyone sharing these answers.")
            : t("Remove all your ticks in these questions?")}
        </Text>
      ),
      labels: { confirm: t("Delete"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: doClear,
    });
  }

  const checkedCount = checked ? Object.keys(checked).length : 0;
  const correctCount = checked ? Object.values(checked).filter(Boolean).length : 0;

  return (
    <NodeViewWrapper
      className={clsx(clozeClasses.wrapper, selected && canEdit && clozeClasses.selected)}
      contentEditable={false}
    >
      <Group justify="space-between" wrap="nowrap" className={clozeClasses.header}>
        <Group gap={8} wrap="nowrap">
          <IconListCheck size={18} className={clozeClasses.headerIcon} />
          <Text fw={600}>{attrs.title || t("Choice questions")}</Text>
          {questions.length > 0 && (
            <Text size="sm" c="dimmed">
              {t("{{count}} questions", { count: questions.length })}
            </Text>
          )}
        </Group>
        <Group gap={6} wrap="nowrap" data-quiz-interactive>
          <AnswerModeControls answers={block} onResults={canViewResults ? () => setResultsOpen(true) : undefined} />
          {canEdit && (
            <Tooltip label={t("Edit choice questions")} withArrow>
              <ActionIcon variant="subtle" color="gray" onClick={() => setEditOpen(true)} aria-label={t("Edit choice questions")}>
                <IconPencil size={18} />
              </ActionIcon>
            </Tooltip>
          )}
        </Group>
      </Group>

      {attrs.instruction && (
        <Box className={clozeClasses.instruction}>
          <Text size="sm" className={clozeClasses.preWrap}>
            {attrs.instruction}
          </Text>
        </Box>
      )}

      {noGroup && (
        <Text size="sm" c="orange" mt="sm">
          {t("You are not in any group for these questions, so you can only read them.")}
        </Text>
      )}
      {readOnly && !noGroup && (
        <Text size="sm" c="dimmed" mt="sm">
          {autoSolution
            ? t("This is the solution: correct answers are green, wrong ones red.")
            : t("Only people who can edit this page fill in these shared answers.")}
        </Text>
      )}

      {questions.length === 0 ? (
        <Text size="sm" c="dimmed" mt="sm">
          {canEdit
            ? t("No questions yet. Click the pencil to add questions and answers.")
            : t("These choice questions are still empty.")}
        </Text>
      ) : (
        <QuizQuestions
          quizId={quizId}
          questions={questions}
          selection={selection}
          checked={checked}
          showSolution={solutionVisible}
          shuffle={!!attrs.shuffle}
          numbered={attrs.numbered !== false}
          readOnly={readOnly}
          onToggle={toggle}
        />
      )}

      {questions.length > 0 && (
        <Group justify="space-between" mt="md" pt="sm" className={clozeClasses.footer} data-quiz-interactive>
          <Group gap="xs">
            {attrs.allowCheck && !autoSolution && (
              <Button size="xs" leftSection={<IconCheck size={14} />} onClick={check}>
                {t("Check")}
              </Button>
            )}
            {attrs.allowSolution && !autoSolution && (
              <Button
                size="xs"
                variant="default"
                leftSection={showSolution ? <IconEyeOff size={14} /> : <IconEye size={14} />}
                onClick={() => setShowSolution((v) => !v)}
              >
                {showSolution ? t("Hide solution") : t("Show solution")}
              </Button>
            )}
            {!readOnly && (
              <Button size="xs" variant="subtle" color="gray" leftSection={<IconTrash size={14} />} onClick={clear}>
                {t("Delete answer")}
              </Button>
            )}
          </Group>
          <Group gap="xs">
            {checked && checkedCount > 0 && (
              <Badge
                variant="light"
                color={correctCount === questions.length ? "green" : correctCount === 0 ? "red" : "yellow"}
                tt="none"
              >
                {t("{{correct}} of {{total}} correct", { correct: correctCount, total: questions.length })}
              </Badge>
            )}
            <Text size="xs" c="dimmed">
              <AnswerSaveStatus answers={block} />
            </Text>
          </Group>
        </Group>
      )}

      {editOpen && (
        <QuizEditModal
          opened={editOpen}
          attrs={attrs}
          loadGroups={getClozeGroups}
          onClose={() => setEditOpen(false)}
          onSave={(next) => {
            updateAttributes(next);
            setChecked(null);
            setEditOpen(false);
          }}
        />
      )}
      {resultsOpen && pageId && (
        <QuizResultsModal
          opened={resultsOpen}
          pageId={pageId}
          quizId={quizId}
          title={attrs.title}
          onClose={() => setResultsOpen(false)}
        />
      )}
    </NodeViewWrapper>
  );
}
