// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Wort-Detektiv: gesuchte Wörter (z. B. Fach- oder Fremdwörter) im Text
 * anklicken und so markieren. Web + App (nur relative Importe).
 */
import { useMemo, useState } from "react";
import { NodeViewWrapper } from "@tiptap/react";
import { ActionIcon, Badge, Button, Group, Text, Tooltip } from "@mantine/core";
import { IconCheck, IconEye, IconEyeOff, IconHighlight, IconPencil, IconTrash } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  WORDHUNT_MAX_MARKS,
  type WordHuntAttributes,
  parseWordHunt,
  scoreWordHuntMarks,
  wordHuntMarks,
} from "@docmost/editor-ext";
import { type SciBlockProps, clsx, useEditDialog, useEditable } from "../science/sci-task";
import clozeClasses from "../cloze/cloze.module.css";
import WordText from "./word-text";
import WordHuntEditModal from "./wordhunt-edit-modal";
import classes from "./wordhunt.module.css";

export default function WordHuntBlock(props: SciBlockProps) {
  const { node, editor, updateAttributes, selected, canControl, task: answers } = props;
  const { t } = useTranslation();
  const attrs = node.attrs as WordHuntAttributes;
  const blockId = attrs.wordHuntId || "";
  const editing = useEditable(editor);
  const [editOpen, setEditOpen] = useEditDialog(editor, "wordhunt", blockId, editing);
  const [showSolution, setShowSolution] = useState(false);

  const task = useMemo(() => parseWordHunt(attrs.text), [attrs.text]);
  const marks = useMemo(() => wordHuntMarks(task, answers.values), [task, answers.values]);
  const penalty = attrs.penalty !== false;
  const score = useMemo(() => scoreWordHuntMarks(task, marks, penalty), [task, marks, penalty]);
  const count = attrs.hiddenCount ?? task.targets.length;
  const solution = answers.solutionOnly || showSolution;
  const checked = answers.checked && task.targets.length > 0;
  const full = marks.size >= WORDHUNT_MAX_MARKS;

  const toggle = (index: number) => {
    const next = new Set(marks);
    if (next.has(index)) next.delete(index);
    else if (!full) next.add(index);
    else return;
    // Alle Einträge neu schreiben: Nach Textänderungen zeigen alte Nummern auf andere Wörter
    const patch: Record<string, string> = {};
    for (const key of Object.keys(answers.values)) patch[key] = "";
    for (const i of next) patch[i] = task.tokens[i].text;
    answers.setValues?.(patch);
  };

  const wordProps = (index: number) => {
    const target = task.tokens[index].target;
    const marked = marks.has(index);
    const note = target !== null ? task.targets[target].note : "";
    if (answers.solutionOnly) {
      return { className: target !== null ? classes.ok : undefined, pressed: target !== null, title: note || undefined };
    }
    const judged = checked || solution;
    // Mehrteilige Begriffe zählen erst, wenn alle Wörter markiert sind
    const complete = target !== null && score.results[target];
    return {
      pressed: marked,
      title: note && (solution || (checked && complete)) ? note : undefined,
      className: clsx(
        marked && (!judged ? classes.marked : target === null ? classes.bad : complete ? classes.ok : classes.marked),
        solution && target !== null && !complete && classes.missed,
      ),
    };
  };

  const notes = task.targets.filter(
    (x, i) =>
      x.note &&
      (solution || (checked && score.results[x.index])) &&
      task.targets.findIndex((y) => y.text === x.text && y.note === x.note) === i,
  );
  const partial = checked && task.targets.some((x) => !score.results[x.index] && x.tokens.some((i) => marks.has(i)));
  const empty = !task.tokens.length;

  return (
    <NodeViewWrapper
      className={clsx(clozeClasses.wrapper, selected && editing && clozeClasses.selected)}
      contentEditable={false}
      data-wordhunt-id={blockId}
    >
      <Group justify="space-between" wrap="nowrap" className={clozeClasses.header}>
        <Group gap={8} wrap="nowrap" style={{ minWidth: 0 }}>
          <IconHighlight size={18} className={clozeClasses.headerIcon} />
          <Text fw={600}>{attrs.title || t("Word detective")}</Text>
        </Group>
        <Group gap={2} wrap="nowrap" data-sci-interactive>
          {answers.headerExtras}
          {editing && (
            <Tooltip label={t("Edit")} withArrow>
              <ActionIcon variant="subtle" color="gray" onClick={() => setEditOpen(true)} aria-label={t("Edit")}>
                <IconPencil size={18} />
              </ActionIcon>
            </Tooltip>
          )}
        </Group>
      </Group>

      {attrs.instruction && (
        <div className={clozeClasses.instruction}>
          <Text size="sm" className={clozeClasses.preWrap}>
            {attrs.instruction}
          </Text>
        </div>
      )}
      {answers.notice}

      {empty ? (
        <Text size="sm" c="dimmed" mt="sm">
          {editing ? t("No text yet. Click the pencil to add a text and choose the words.") : t("This task is still empty.")}
        </Text>
      ) : (
        <WordText
          task={task}
          className={classes.text}
          wordProps={wordProps}
          onToggle={answers.readOnly ? undefined : toggle}
          label={t("Text to search")}
        />
      )}
      {!empty && editing && !task.targets.length && attrs.hiddenCount === null && (
        <Text size="sm" c="orange" mt="sm">
          {t("No words are being searched for yet. Click the pencil and choose them in the text.")}
        </Text>
      )}

      {!answers.solutionOnly && (checked || solution) && (
        <div className={classes.legend}>
          <span>
            <span className={clsx(classes.word, classes.ok)}>Abc</span>
            {t("correct")}
          </span>
          <span>
            <span className={clsx(classes.word, classes.bad)}>Abc</span>
            {t("not searched for")}
          </span>
          {partial && (
            <span>
              <span className={clsx(classes.word, classes.marked)}>Abc</span>
              {t("part of a longer term")}
            </span>
          )}
          {solution && (
            <span>
              <span className={clsx(classes.word, classes.missed)}>Abc</span>
              {t("not found yet")}
            </span>
          )}
        </div>
      )}
      {notes.length > 0 && (
        <div className={classes.notes}>
          {notes.map((x) => (
            <div key={x.index}>
              <b>{x.text}</b>: {x.note}
            </div>
          ))}
        </div>
      )}

      {!empty && (
        <Group justify="space-between" mt="md" pt="sm" className={clozeClasses.footer} data-sci-interactive>
          <Group gap="xs">
            {attrs.allowCheck && !answers.solutionOnly && !answers.readOnly && (
              <Button size="xs" leftSection={<IconCheck size={14} />} onClick={answers.check}>
                {t("Check")}
              </Button>
            )}
            {(attrs.allowSolution || canControl) && !answers.solutionOnly && task.targets.length > 0 && (
              <Button
                size="xs"
                variant="default"
                leftSection={showSolution ? <IconEyeOff size={14} /> : <IconEye size={14} />}
                onClick={() => setShowSolution((v) => !v)}
              >
                {showSolution ? t("Hide solution") : t("Show solution")}
              </Button>
            )}
            {!answers.readOnly && marks.size > 0 && (
              <Button size="xs" variant="subtle" color="gray" leftSection={<IconTrash size={14} />} onClick={answers.clear}>
                {t("Start over")}
              </Button>
            )}
          </Group>
          <Group gap="xs">
            {checked && (
              <Badge
                variant="light"
                tt="none"
                color={score.correct === score.total ? "green" : score.found === 0 ? "red" : "yellow"}
              >
                {t("{{found}} of {{total}} found", { found: score.found, total: score.total })}
              </Badge>
            )}
            {checked && score.wrong.length > 0 && (
              <Text size="xs" c="red">
                {t("{{count}} marked wrongly", { count: score.wrong.length })}
                {penalty && ` · ${t("{{points}} points", { points: score.correct })}`}
              </Text>
            )}
            {!answers.solutionOnly && (
              <Text size="xs" c={full ? "orange" : "dimmed"}>
                {full
                  ? t("No more than {{max}} words can be marked", { max: WORDHUNT_MAX_MARKS })
                  : attrs.showCount !== false && count > 0
                    ? t("{{marked}} words marked · {{total}} terms searched for", { marked: marks.size, total: count })
                    : t("{{marked}} words marked", { marked: marks.size })}
              </Text>
            )}
            <Text size="xs" c="dimmed">
              {answers.status}
            </Text>
          </Group>
        </Group>
      )}

      {editOpen && (
        <WordHuntEditModal
          opened={editOpen}
          attrs={attrs}
          loadGroups={props.loadGroups}
          onClose={() => setEditOpen(false)}
          onSave={(next) => {
            updateAttributes(next);
            setEditOpen(false);
          }}
        />
      )}
    </NodeViewWrapper>
  );
}
