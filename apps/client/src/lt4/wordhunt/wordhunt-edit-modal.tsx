// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Einstellungen des Wort-Detektivs (Web + App, nur relative Importe). */
import { useMemo, useState } from "react";
import { ActionIcon, Button, Group, Modal, SimpleGrid, Stack, Switch, Text, TextInput, Textarea } from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  WORDHUNT_MAX_NOTE,
  WORDHUNT_MAX_TEXT,
  type WordHuntAttributes,
  normalizeSciSaveMode,
  parseWordHunt,
  setWordHuntNote,
  toggleWordHuntTarget,
} from "@docmost/editor-ext";
import type { LoadGroups } from "../science/sci-task";
import SciTaskSettings, { type SciTaskSettingsValue } from "../science/sci-task-settings";
import WordText from "./word-text";
import classes from "./wordhunt.module.css";

export default function WordHuntEditModal(props: {
  opened: boolean;
  attrs: WordHuntAttributes;
  loadGroups?: LoadGroups;
  onClose: () => void;
  onSave: (next: Partial<WordHuntAttributes>) => void;
}) {
  const { t } = useTranslation();
  const { attrs } = props;
  const [title, setTitle] = useState(attrs.title ?? "");
  const [instruction, setInstruction] = useState(attrs.instruction ?? "");
  const [text, setText] = useState(attrs.text ?? "");
  const [everywhere, setEverywhere] = useState(true);
  const [showCount, setShowCount] = useState(attrs.showCount !== false);
  const [penalty, setPenalty] = useState(attrs.penalty !== false);
  const [settings, setSettings] = useState<SciTaskSettingsValue>({
    saveMode: normalizeSciSaveMode(attrs.saveMode),
    groupIds: Array.isArray(attrs.groupIds) ? attrs.groupIds : [],
    allowCheck: attrs.allowCheck !== false,
    allowSolution: !!attrs.allowSolution,
  });
  const task = useMemo(() => parseWordHunt(text), [text]);
  // Gleiche Wörter teilen sich eine Zeile und eine Erklärung
  const rows = useMemo(() => {
    const byWord = new Map<string, { target: (typeof task.targets)[number]; times: number }>();
    for (const target of task.targets) {
      const key = target.text.toLocaleLowerCase("de-DE");
      const row = byWord.get(key);
      if (row) row.times += 1;
      else byWord.set(key, { target, times: 1 });
    }
    return [...byWord.values()];
  }, [task]);

  return (
    <Modal
      opened={props.opened}
      onClose={props.onClose}
      size="xl"
      title={t("Edit word detective")}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <Stack gap="sm">
        <TextInput
          label={t("Title")}
          placeholder={t("e.g. Exercise 1")}
          value={title}
          maxLength={200}
          onChange={(e) => setTitle(e.currentTarget.value)}
        />
        <Textarea
          label={t("Instruction")}
          autosize
          minRows={1}
          maxRows={5}
          value={instruction}
          onChange={(e) => setInstruction(e.currentTarget.value)}
        />
        <Textarea
          label={t("Text")}
          description={t("Type or paste the text. Searched words are in square brackets; it is easier to click them below.")}
          autosize
          minRows={4}
          maxRows={12}
          maxLength={WORDHUNT_MAX_TEXT}
          value={text}
          onChange={(e) => setText(e.currentTarget.value)}
          data-autofocus
        />
        {task.tokens.length > 0 && (
          <div>
            <Text size="sm" fw={500}>
              {t("Click the searched words")}
            </Text>
            <Text size="xs" c="dimmed" mb={6}>
              {t("Drag the mouse across several words that belong together, e.g. a two-word term. Click again to remove.")}
            </Text>
            <WordText
              task={task}
              className={classes.preview}
              label={t("Click the searched words")}
              wordProps={(i) => {
                const target = task.tokens[i].target;
                return { className: target !== null ? classes.ok : undefined, pressed: target !== null };
              }}
              onToggle={(i) => setText(toggleWordHuntTarget(text, i, i, everywhere))}
              onRange={(a, b) => setText(toggleWordHuntTarget(text, a, b))}
            />
            <Switch
              mt={8}
              size="sm"
              label={t("Include the same word everywhere in the text")}
              checked={everywhere}
              onChange={(e) => setEverywhere(e.currentTarget.checked)}
            />
          </div>
        )}
        {task.tokens.length > 0 && !task.targets.length && (
          <Text size="sm" c="orange">
            {t("Choose at least one word.")}
          </Text>
        )}
        {task.targets.length > 0 && (
          <div>
            <Text size="sm" fw={500}>
              {t("Searched words ({{count}})", { count: task.targets.length })}
            </Text>
            <Text size="xs" c="dimmed" mb={6}>
              {t("Explanations are optional. They appear once the word was found and checked, or with the solution.")}
            </Text>
            <Stack gap={6}>
              {rows.map(({ target: x, times }) => (
                <div key={x.index} className={classes.targetRow}>
                  <Text size="sm" fw={600} truncate>
                    {x.text}
                    {times > 1 && ` (${times}×)`}
                  </Text>
                  <NoteInput value={x.note} label={`${t("Explanation")}: ${x.text}`} onChange={(v) => setText(setWordHuntNote(text, x.index, v))} />
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    aria-label={`${t("Remove")}: ${x.text}`}
                    onClick={() => setText(toggleWordHuntTarget(text, x.tokens[0], x.tokens[0], true))}
                  >
                    <IconTrash size={14} />
                  </ActionIcon>
                </div>
              ))}
            </Stack>
          </div>
        )}

        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
          <Switch
            label={t("Show how many words are searched for")}
            checked={showCount}
            onChange={(e) => setShowCount(e.currentTarget.checked)}
          />
          <Switch
            label={t("Wrongly marked words cost a point")}
            description={t("Otherwise marking everything would give full points.")}
            checked={penalty}
            onChange={(e) => setPenalty(e.currentTarget.checked)}
          />
        </SimpleGrid>
        <SciTaskSettings value={settings} onChange={setSettings} loadGroups={props.loadGroups} opened={props.opened} />

        <Group justify="flex-end" mt="xs">
          <Button variant="default" onClick={props.onClose}>
            {t("Cancel")}
          </Button>
          <Button
            onClick={() =>
              props.onSave({ title: title.trim(), instruction, text, showCount, penalty, hiddenCount: null, ...settings })
            }
          >
            {t("Save")}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

/** Eigener Zustand, damit Leerzeichen am Ende beim Tippen erhalten bleiben. */
function NoteInput(props: { value: string; label: string; onChange: (v: string) => void }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(props.value);
  const value = draft.trim() === props.value ? draft : props.value;
  return (
    <TextInput
      size="xs"
      placeholder={t("Explanation (optional)")}
      aria-label={props.label}
      value={value}
      maxLength={WORDHUNT_MAX_NOTE}
      onChange={(e) => {
        setDraft(e.currentTarget.value);
        props.onChange(e.currentTarget.value);
      }}
    />
  );
}
