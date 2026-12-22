// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Zuordnungs- und Reihenfolge-Aufgaben im Editor. Alle (auch mit Leserecht)
 * können Karten ziehen; gespeichert wird je nach Block pro Person, pro Gruppe,
 * für alle oder gar nicht – über dieselbe Schnittstelle wie der Lückentext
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
  IconArrowsSort,
  IconCheck,
  IconEye,
  IconEyeOff,
  IconLayoutColumns,
  IconPencil,
  IconPuzzle,
  IconTrash,
} from "@tabler/icons-react";
import { modals } from "@mantine/modals";
import { useTranslation } from "react-i18next";
import clsx from "clsx";
import {
  type MatchingAnswer,
  type MatchingAttributes,
  type MatchingSaveMode,
  decodeMatchingAnswer,
  matchingSolutionAnswer,
  encodeMatchingAnswer,
  matchingTask,
  scoreMatching,
} from "@docmost/editor-ext";
import { getClozeGroups } from "../cloze/cloze-service";
import { AnswerModeControls, AnswerSaveStatus, useBlockAnswers } from "../cloze/use-block-answers";
import clozeClasses from "../cloze/cloze.module.css";
import MatchingBoard from "./matching-board";
import MatchingEditModal from "./matching-edit-modal";
import MatchingResultsModal from "./matching-results-modal";

export const MATCHING_KIND_INFO = {
  pairs: { label: "Match pairs", icon: IconPuzzle },
  categories: { label: "Sort into groups", icon: IconLayoutColumns },
  order: { label: "Put in order", icon: IconArrowsSort },
} as const;

export default function MatchingView(props: NodeViewProps) {
  const { node, editor, updateAttributes, selected } = props;
  const { t } = useTranslation();
  const attrs = node.attrs as MatchingAttributes;
  const blockId = attrs.matchingId || "";

  const task = useMemo(
    () => matchingTask(attrs),
    [attrs.kind, attrs.targets, attrs.items],
  );
  const kindInfo = MATCHING_KIND_INFO[task.kind];

  const mode: MatchingSaveMode = attrs.saveMode || "person";
  const [checked, setChecked] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [resultsOpen, setResultsOpen] = useState(false);

  const block = useBlockAnswers<string[]>({
    editor,
    blockId,
    mode,
    groupIds: attrs.groupIds,
    debounceMs: 500,
    empty: [],
    decode: (raw) => raw,
    onModeChange: () => {
      setChecked(false);
      setShowSolution(false);
    },
  });
  const { pageId, value: raw, solutionOnly, shared, noGroup, readOnly } = block;
  const answer = useMemo(() => decodeMatchingAnswer(task, raw), [task, raw]);

  useEffect(() => {
    const storage = (editor.storage as any)?.matching;
    if (storage?.autoOpenId && storage.autoOpenId === blockId && editor.isEditable) {
      storage.autoOpenId = null;
      setEditOpen(true);
    }
  }, [blockId]);

  const canEdit = editor.isEditable;
  const canViewResults = canEdit && block.canViewResults;

  function change(next: MatchingAnswer) {
    if (readOnly) return;
    const encoded = encodeMatchingAnswer(task, next);
    setChecked(false);
    block.edit(encoded, encoded);
  }

  const score = useMemo(() => scoreMatching(task, answer), [task, answer]);

  function check() {
    setChecked(true);
    block.saveChecked(encodeMatchingAnswer(task, answer));
  }

  function clear() {
    const doClear = () => {
      setChecked(false);
      setShowSolution(false);
      return block.reset();
    };
    if (!raw.length) return doClear();
    modals.openConfirmModal({
      title: t("Start over"),
      children: (
        <Text size="sm">
          {shared
            ? t("Put all cards back? This also resets them for everyone sharing these answers.")
            : t("Put all cards back to the start?")}
        </Text>
      ),
      labels: { confirm: t("Start over"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: doClear,
    });
  }

  const empty = task.kind === "order" ? task.items.length < 2 : !task.targets.length || !task.items.length;
  const KindIcon = kindInfo.icon;

  return (
    <NodeViewWrapper
      className={clsx(clozeClasses.wrapper, selected && canEdit && clozeClasses.selected)}
      contentEditable={false}
    >
      <Group justify="space-between" wrap="nowrap" className={clozeClasses.header}>
        <Group gap={8} wrap="nowrap">
          <KindIcon size={18} className={clozeClasses.headerIcon} />
          <Text fw={600}>{attrs.title || t(kindInfo.label)}</Text>
        </Group>
        <Group gap={6} wrap="nowrap" data-matching-interactive>
          <AnswerModeControls answers={block} onResults={canViewResults ? () => setResultsOpen(true) : undefined} />
          {canEdit && (
            <Tooltip label={t("Edit matching task")} withArrow>
              <ActionIcon variant="subtle" color="gray" onClick={() => setEditOpen(true)} aria-label={t("Edit matching task")}>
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
          {t("You are not in any group for this task, so you can only look at it.")}
        </Text>
      )}
      {readOnly && !noGroup && (
        <Text size="sm" c="dimmed" mt="sm">
          {solutionOnly
            ? t("This is the solution: every card is already in the right place.")
            : t("Only people who can edit this page fill in these shared answers.")}
        </Text>
      )}

      {empty ? (
        <Text size="sm" c="dimmed" mt="sm">
          {canEdit
            ? t("No cards yet. Click the pencil to add terms and cards.")
            : t("This task is still empty.")}
        </Text>
      ) : (
        <MatchingBoard
          blockId={blockId}
          task={task}
          answer={solutionOnly ? matchingSolutionAnswer(task) : answer}
          onChange={change}
          checked={checked || solutionOnly}
          showSolution={showSolution}
          readOnly={readOnly}
        />
      )}

      {!empty && (
        <Group justify="space-between" mt="md" pt="sm" className={clozeClasses.footer} data-matching-interactive>
          <Group gap="xs">
            {attrs.allowCheck && !solutionOnly && (
              <Button size="xs" leftSection={<IconCheck size={14} />} onClick={check}>
                {t("Check")}
              </Button>
            )}
            {attrs.allowSolution && !solutionOnly && (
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
                {t("Start over")}
              </Button>
            )}
          </Group>
          <Group gap="xs">
            {checked && (
              <Badge
                variant="light"
                color={score.correct === score.total ? "green" : score.correct === 0 ? "red" : "yellow"}
                tt="none"
              >
                {t("{{correct}} of {{total}} correct", { correct: score.correct, total: score.total })}
              </Badge>
            )}
            {checked && score.wrongDistractors > 0 && (
              <Text size="xs" c="red">
                {t("{{count}} card that belongs nowhere was placed", { count: score.wrongDistractors })}
              </Text>
            )}
            <Text size="xs" c="dimmed">
              <AnswerSaveStatus answers={block} />
            </Text>
          </Group>
        </Group>
      )}

      {editOpen && (
        <MatchingEditModal
          opened={editOpen}
          attrs={attrs}
          loadGroups={getClozeGroups}
          onClose={() => setEditOpen(false)}
          onSave={(next) => {
            updateAttributes(next);
            setChecked(false);
            setEditOpen(false);
          }}
        />
      )}
      {resultsOpen && pageId && (
        <MatchingResultsModal
          opened={resultsOpen}
          pageId={pageId}
          blockId={blockId}
          title={attrs.title}
          onClose={() => setResultsOpen(false)}
        />
      )}
    </NodeViewWrapper>
  );
}
