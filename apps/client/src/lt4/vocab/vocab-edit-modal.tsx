// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Bearbeiten-Dialog für den Vokabeltrainer. Wird auch von der LT4-Docs-App
 * genutzt, darum nur relative Importe.
 */
import { useState } from "react";
import {
  ActionIcon,
  Autocomplete,
  Button,
  Checkbox,
  Collapse,
  Group,
  Modal,
  NumberInput,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Tabs,
  Text,
  TextInput,
  Textarea,
  Tooltip,
} from "@mantine/core";
import {
  IconArrowDown,
  IconArrowUp,
  IconArrowsExchange,
  IconChevronDown,
  IconChevronUp,
  IconClipboardText,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  type FlashcardDirection,
  type VocabAccents,
  type VocabAttributes,
  type VocabEntry,
  type VocabKind,
  type VocabMode,
  type VocabSaveMode,
  newVocabEntry,
  normalizeVocabEntries,
  normalizeVocabHardDays,
  normalizeVocabIntervals,
  normalizeVocabModes,
  VOCAB_INTERVAL_PRESETS,
  VOCAB_MAX_INTERVAL,
  parseVocabBulk,
  VOCAB_LANGUAGES,
  VOCAB_MAX_ENTRIES,
  VOCAB_MAX_TEXT,
  VOCAB_MAX_UNIT,
  VOCAB_MODES,
  vocabLanguageLabel,
} from "@docmost/editor-ext";
import classes from "./vocab.module.css";

type Props = {
  opened: boolean;
  attrs: VocabAttributes;
  onClose: () => void;
  onSave: (attrs: Partial<VocabAttributes>) => void;
  /** Hinweis unter "Lernstand speichern" (z. B. in der App) */
  saveModeHint?: string;
};

export default function VocabEditModal({ opened, attrs, onClose, onSave, saveModeHint }: Props) {
  const { t, i18n } = useTranslation();
  const english = (i18n.language || "").startsWith("en");
  const [tab, setTab] = useState<string | null>("words");
  const [title, setTitle] = useState(attrs.title || "");
  const [instruction, setInstruction] = useState(attrs.instruction || "");
  const [kind, setKind] = useState<VocabKind>(attrs.kind || "language");
  const [entries, setEntries] = useState<VocabEntry[]>(() => {
    const list = normalizeVocabEntries(attrs.entries);
    return list.length ? list : [newVocabEntry(), newVocabEntry()];
  });
  const [langA, setLangA] = useState(attrs.langA ?? "en-GB");
  const [langB, setLangB] = useState(attrs.langB ?? "de-DE");
  const [labelA, setLabelA] = useState(attrs.labelA || "");
  const [labelB, setLabelB] = useState(attrs.labelB || "");
  const [direction, setDirection] = useState<FlashcardDirection>(attrs.direction || "both");
  const [modes, setModes] = useState<VocabMode[]>(normalizeVocabModes(attrs.modes));
  const [ignoreCase, setIgnoreCase] = useState(attrs.ignoreCase ?? true);
  const [accents, setAccents] = useState<VocabAccents>(attrs.accents || "almost");
  const [typos, setTypos] = useState(attrs.typos ?? true);
  const [shuffle, setShuffle] = useState(attrs.shuffle ?? true);
  const [saveMode, setSaveMode] = useState<VocabSaveMode>(attrs.saveMode || "person");
  const [newPerSession, setNewPerSession] = useState<number>(attrs.newPerSession || 0);
  const [intervals, setIntervals] = useState<number[]>(normalizeVocabIntervals(attrs.intervals));
  const [useBoxes, setUseBoxes] = useState<boolean>(attrs.useBoxes !== false);
  const noBoxes = saveMode === "none";
  const [hardDays, setHardDays] = useState<number>(normalizeVocabHardDays(attrs.hardDays));
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulk, setBulk] = useState("");
  const [bulkUnit, setBulkUnit] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [focusId, setFocusId] = useState<string | null>(null);

  const terms = kind === "terms";
  const nameA = labelA.trim() || (terms ? t("Term") : vocabLanguageLabel(langA, english) || t("Word"));
  const nameB = labelB.trim() || (terms ? t("Explanation") : vocabLanguageLabel(langB, english) || t("Meaning"));
  const bulkEntries = bulk.trim() ? parseVocabBulk(bulk, bulkUnit) : [];
  const full = entries.length >= VOCAB_MAX_ENTRIES;
  const langData = [
    { value: "", label: t("Other / none") },
    ...VOCAB_LANGUAGES.map((l) => ({ value: l.code, label: english ? l.labelEn : l.label })),
  ];
  const unitOptions = [...new Set(entries.map((e) => e.unit.trim()).filter(Boolean))];

  const update = (id: string, patch: Partial<VocabEntry>) =>
    setEntries((list) => list.map((e) => (e.id === id ? { ...e, ...patch } : e)));

  const move = (i: number, dir: -1 | 1) =>
    setEntries((list) => {
      const next = [...list];
      const j = i + dir;
      if (j < 0 || j >= next.length) return list;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const add = () => {
    if (full) return;
    // neue Zeile bekommt die Lektion der letzten
    const e = newVocabEntry("", "", entries[entries.length - 1]?.unit ?? "");
    setEntries((list) => [...list, e]);
    setFocusId(e.id);
  };

  const applyBulk = () => {
    setEntries((list) => {
      const kept = list.filter((e) => e.term.trim() || e.answer.trim());
      return [...kept, ...bulkEntries].slice(0, VOCAB_MAX_ENTRIES);
    });
    setBulk("");
    setBulkOpen(false);
  };

  const switchKind = (k: VocabKind) => {
    setKind(k);
    if (k === "terms") {
      setLangA("de-DE");
      setLangB("de-DE");
      if (direction === "both") setDirection("back");
      setModes(["choice", "cards", "type"]);
    } else {
      if (langA === langB) setLangA("en-GB");
      setModes([...VOCAB_MODES]);
    }
  };

  const halfFilled = entries
    .map((e, i) => ((e.term.trim() ? 1 : 0) + (e.answer.trim() ? 1 : 0) === 1 ? i + 1 : null))
    .filter(Boolean) as number[];

  const save = () => {
    const cleaned = entries
      .map((e) => ({
        ...e,
        term: e.term.trim(),
        answer: e.answer.trim(),
        unit: e.unit.trim(),
        example: e.example.trim(),
        hint: e.hint.trim(),
      }))
      .filter((e) => e.term || e.answer);
    onSave({
      title: title.trim(),
      instruction,
      kind,
      entries: cleaned,
      langA,
      langB,
      labelA: labelA.trim(),
      labelB: labelB.trim(),
      direction,
      modes: modes.length ? modes : [...VOCAB_MODES],
      ignoreCase,
      accents,
      typos,
      shuffle,
      saveMode,
      newPerSession: Math.max(0, Math.round(newPerSession || 0)),
      useBoxes,
      intervals: normalizeVocabIntervals(intervals),
      hardDays: normalizeVocabHardDays(hardDays),
    });
  };

  const modeLabel = (m: VocabMode) =>
    m === "type" ? t("Type in") : m === "choice" ? t("Choose") : t("Flip cards");

  const presetLabel = (key: string) =>
    key === "standard"
      ? t("Standard (1, 3, 7, 14, 30 days)")
      : key === "test"
        ? t("Before a test (1, 1, 2, 3, 5 days)")
        : key === "daily"
          ? t("Every day")
          : t("Long-term (2, 7, 21, 60, 180 days)");
  const currentPreset =
    VOCAB_INTERVAL_PRESETS.find((p) => p.boxes.join(",") === intervals.join(",") && p.hard === hardDays)?.key ?? "custom";

  return (
    <Modal opened={opened} onClose={onClose} title={terms ? t("Edit technical terms") : t("Edit vocabulary")} size="xl" onKeyDown={(e) => e.stopPropagation()}>
      <Stack gap="sm">
        <SegmentedControl
          value={kind}
          onChange={(v) => switchKind(v as VocabKind)}
          data={[
            { value: "language", label: t("Vocabulary (languages)") },
            { value: "terms", label: t("Technical terms (term ↔ explanation)") },
          ]}
        />
        <TextInput
          label={t("Title")}
          placeholder={terms ? t("e.g. Networking basics") : t("e.g. English unit 3")}
          value={title}
          onChange={(e) => setTitle(e.currentTarget.value)}
          maxLength={200}
        />
        <Textarea label={t("Instruction")} value={instruction} onChange={(e) => setInstruction(e.currentTarget.value)} autosize minRows={1} maxRows={4} />

        <Tabs value={tab} onChange={setTab}>
          <Tabs.List>
            <Tabs.Tab value="words">
              {terms ? t("Terms") : t("Words")} ({entries.filter((e) => e.term.trim() || e.answer.trim()).length})
            </Tabs.Tab>
            <Tabs.Tab value="settings">{t("Settings")}</Tabs.Tab>
          </Tabs.List>

          <Tabs.Panel value="words" pt="sm">
            <Stack gap="sm">
              {!terms && (
                <SimpleGrid cols={2} spacing="sm">
                  <Select label={t("Language of the words")} value={langA} onChange={(v) => setLangA(v ?? "")} data={langData} allowDeselect={false} comboboxProps={{ withinPortal: true }} searchable />
                  <Select label={t("Language of the meanings")} value={langB} onChange={(v) => setLangB(v ?? "")} data={langData} allowDeselect={false} comboboxProps={{ withinPortal: true }} searchable />
                </SimpleGrid>
              )}

              <Group justify="space-between">
                <Text size="sm" c="dimmed">
                  {t("Several correct answers: separate with ;. Optional parts in brackets, e.g. (to) go.")}
                </Text>
                <Group gap={4}>
                  <Tooltip label={t("Swap both columns of all entries")} withArrow>
                    <Button
                      size="compact-xs"
                      variant="subtle"
                      color="gray"
                      leftSection={<IconArrowsExchange size={14} />}
                      onClick={() => {
                        setEntries((list) => list.map((e) => ({ ...e, term: e.answer, answer: e.term })));
                        setLangA(langB);
                        setLangB(langA);
                        setLabelA(labelB);
                        setLabelB(labelA);
                      }}
                    >
                      {t("Swap columns")}
                    </Button>
                  </Tooltip>
                  <Button size="compact-xs" variant={bulkOpen ? "light" : "subtle"} leftSection={<IconClipboardText size={14} />} onClick={() => setBulkOpen((v) => !v)}>
                    {t("Paste a list")}
                  </Button>
                </Group>
              </Group>

              <Collapse expanded={bulkOpen}>
                <Stack gap={6}>
                  <Textarea
                    placeholder={terms
                      ? "# Netzwerk\nRouter = Gerät, das Pakete zwischen Netzen weiterleitet\nSwitch = verbindet Geräte innerhalb eines Netzes"
                      : "# Unit 3\nhouse = Haus\n(to) go = gehen; fahren\nfriendly = freundlich | She is very friendly."}
                    description={t(
                      "One entry per line: word and meaning separated by =, tab (e.g. from Excel), \" - \" or \":\". A third column after | becomes the example sentence. A line like # Unit 3 sets the unit for the following words.",
                    )}
                    value={bulk}
                    onChange={(e) => setBulk(e.currentTarget.value)}
                    autosize
                    minRows={4}
                    maxRows={12}
                  />
                  <Group justify="space-between">
                    <TextInput size="xs" placeholder={t("Lesson for these words (optional)")} value={bulkUnit} onChange={(e) => setBulkUnit(e.currentTarget.value)} maxLength={VOCAB_MAX_UNIT} w={260} />
                    <Button size="xs" disabled={!bulkEntries.length} onClick={applyBulk}>
                      {t("Add {{count}} words", { count: bulkEntries.length })}
                    </Button>
                  </Group>
                </Stack>
              </Collapse>

              <div className={classes.editRow}>
                <span />
                <Text size="xs" fw={600} c="dimmed">{nameA}</Text>
                <Text size="xs" fw={600} c="dimmed">{nameB}</Text>
                <Text size="xs" fw={600} c="dimmed">{t("Unit / lesson")}</Text>
                <span />
              </div>
              <Stack gap={6}>
                {entries.map((e, i) => {
                  const open = expanded.has(e.id) || !!e.example || !!e.hint;
                  const showExtra = expanded.has(e.id);
                  return (
                    <div key={e.id}>
                      <div className={classes.editRow}>
                        <Text size="sm" fw={700} ta="right" pt={7} c="var(--mantine-primary-color-filled)">
                          {i + 1}.
                        </Text>
                        <Textarea
                          placeholder={nameA}
                          aria-label={nameA}
                          value={e.term}
                          onChange={(ev) => update(e.id, { term: ev.currentTarget.value })}
                          autosize
                          minRows={1}
                          maxRows={4}
                          maxLength={VOCAB_MAX_TEXT}
                          autoFocus={focusId === e.id}
                          lang={langA || undefined}
                        />
                        <Textarea
                          placeholder={nameB}
                          aria-label={nameB}
                          value={e.answer}
                          onChange={(ev) => update(e.id, { answer: ev.currentTarget.value })}
                          autosize
                          minRows={1}
                          maxRows={4}
                          maxLength={VOCAB_MAX_TEXT}
                          lang={langB || undefined}
                          onKeyDown={(ev) => {
                            if (ev.key === "Enter" && !ev.shiftKey && i === entries.length - 1) {
                              ev.preventDefault();
                              add();
                            }
                          }}
                        />
                        <Autocomplete
                          placeholder={t("Unit / lesson")}
                          aria-label={t("Unit / lesson")}
                          value={e.unit}
                          data={unitOptions.filter((u) => u !== e.unit)}
                          comboboxProps={{ withinPortal: true }}
                          onChange={(v) => update(e.id, { unit: v.slice(0, VOCAB_MAX_UNIT) })}
                        />
                        <Group gap={0} wrap="nowrap" pt={2}>
                          <Tooltip label={t("Example sentence and hint")} withArrow>
                            <ActionIcon
                              variant={open ? "light" : "subtle"}
                              color="gray"
                              size="sm"
                              onClick={() =>
                                setExpanded((s) => {
                                  const n = new Set(s);
                                  if (n.has(e.id)) n.delete(e.id);
                                  else n.add(e.id);
                                  return n;
                                })
                              }
                              aria-label={t("Example sentence and hint")}
                            >
                              {showExtra ? <IconChevronUp size={14} /> : <IconChevronDown size={14} />}
                            </ActionIcon>
                          </Tooltip>
                          <ActionIcon variant="subtle" color="gray" size="sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("Move up")}>
                            <IconArrowUp size={14} />
                          </ActionIcon>
                          <ActionIcon variant="subtle" color="gray" size="sm" disabled={i === entries.length - 1} onClick={() => move(i, 1)} aria-label={t("Move down")}>
                            <IconArrowDown size={14} />
                          </ActionIcon>
                          <ActionIcon
                            variant="subtle"
                            color="red"
                            size="sm"
                            disabled={entries.length <= 1}
                            onClick={() => setEntries((list) => list.filter((x) => x.id !== e.id))}
                            aria-label={t("Delete")}
                          >
                            <IconTrash size={14} />
                          </ActionIcon>
                        </Group>
                      </div>
                      {showExtra && (
                        <div className={classes.editExtra}>
                          <TextInput
                            size="xs"
                            placeholder={t("Example sentence (shown after answering)")}
                            value={e.example}
                            onChange={(ev) => update(e.id, { example: ev.currentTarget.value })}
                            maxLength={VOCAB_MAX_TEXT}
                          />
                          <TextInput
                            size="xs"
                            placeholder={t("Hint (otherwise first letter)")}
                            value={e.hint}
                            onChange={(ev) => update(e.id, { hint: ev.currentTarget.value })}
                            maxLength={VOCAB_MAX_TEXT}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </Stack>
              <Group justify="space-between">
                <Button variant="light" size="xs" leftSection={<IconPlus size={14} />} disabled={full} onClick={add}>
                  {terms ? t("Add term") : t("Add word")}
                </Button>
                <Text size="xs" c="dimmed">
                  {t("Tip: Enter in the last row adds a new one.")}
                </Text>
              </Group>
              {halfFilled.length > 0 && (
                <Text size="sm" c="orange">
                  {t("Entries {{list}} only have one side and are skipped when learning.", { list: halfFilled.join(", ") })}
                </Text>
              )}
            </Stack>
          </Tabs.Panel>

          <Tabs.Panel value="settings" pt="sm">
            <Stack gap="sm">
              <SimpleGrid cols={2} spacing="sm">
                <TextInput
                  label={t("Name of the first column")}
                  placeholder={terms ? t("Term") : vocabLanguageLabel(langA, english) || t("Word")}
                  value={labelA}
                  onChange={(e) => setLabelA(e.currentTarget.value)}
                  maxLength={40}
                />
                <TextInput
                  label={t("Name of the second column")}
                  placeholder={terms ? t("Explanation") : vocabLanguageLabel(langB, english) || t("Meaning")}
                  value={labelB}
                  onChange={(e) => setLabelB(e.currentTarget.value)}
                  maxLength={40}
                />
              </SimpleGrid>
              {terms && (
                <SimpleGrid cols={2} spacing="sm">
                  <Select label={t("Language (for reading aloud)")} value={langA} onChange={(v) => { setLangA(v ?? ""); setLangB(v ?? ""); }} data={langData} allowDeselect={false} comboboxProps={{ withinPortal: true }} searchable />
                </SimpleGrid>
              )}

              <div>
                <Text size="sm" fw={500}>
                  {t("Ask for")}
                </Text>
                <SegmentedControl
                  fullWidth
                  value={direction}
                  onChange={(v) => setDirection(v as FlashcardDirection)}
                  data={[
                    { value: "front", label: `${nameA} → ${nameB}` },
                    { value: "back", label: `${nameB} → ${nameA}` },
                    { value: "both", label: t("Both, learners choose") },
                  ]}
                />
                <Text size="xs" c="dimmed" mt={4}>
                  {direction === "both"
                    ? t("Learners can choose the direction. Progress is tracked for each direction.")
                    : t("Only this direction is asked.")}
                </Text>
              </div>

              <Checkbox.Group label={t("Ways to learn")} description={t("Learners choose among these. The first one is preselected.")} value={modes} onChange={(v) => setModes(VOCAB_MODES.filter((m) => v.includes(m)))}>
                <Group mt={6}>
                  {VOCAB_MODES.map((m) => (
                    <Checkbox key={m} value={m} label={modeLabel(m)} />
                  ))}
                </Group>
              </Checkbox.Group>
              {modes.length === 0 && (
                <Text size="xs" c="orange">
                  {t("Without a selection, all ways are allowed.")}
                </Text>
              )}

              <Text size="sm" fw={500} mt="xs">
                {t("Checking typed answers")}
              </Text>
              <Switch label={t("Ignore upper and lower case")} checked={ignoreCase} onChange={(e) => setIgnoreCase(e.currentTarget.checked)} />
              <Switch label={t("Allow small typos (counts as almost right)")} checked={typos} onChange={(e) => setTypos(e.currentTarget.checked)} />
              <Select
                label={t("Missing accents (é, ü, ñ ...)")}
                value={accents}
                onChange={(v) => v && setAccents(v as VocabAccents)}
                allowDeselect={false}
                comboboxProps={{ withinPortal: true }}
                data={[
                  { value: "almost", label: t("Count as almost right") },
                  { value: "ignore", label: t("Count as right") },
                  { value: "strict", label: t("Count as wrong") },
                ]}
                w={280}
              />
              <Text size="xs" c="dimmed" mt={-4}>
                {t("Almost right counts like \"unsure\" (see repetition below).")}
              </Text>

              {saveMode !== "list" && !noBoxes && (
                <div>
                  <Text size="sm" fw={500} mt="xs">
                    {t("Repetition")}
                  </Text>
                  {!noBoxes && (
                  <>
                  <Text size="xs" c="dimmed">
                    {t("After how many days a word comes back, depending on its box. Known words move one box up, unknown words go back to box 1.")}
                  </Text>
                  <Select
                    mt={6}
                    w={320}
                    value={currentPreset}
                    allowDeselect={false}
                    comboboxProps={{ withinPortal: true }}
                    onChange={(v) => {
                      const p = VOCAB_INTERVAL_PRESETS.find((x) => x.key === v);
                      if (p) {
                        setIntervals([...p.boxes]);
                        setHardDays(p.hard);
                      }
                    }}
                    data={[
                      ...VOCAB_INTERVAL_PRESETS.map((p) => ({ value: p.key, label: presetLabel(p.key) })),
                      { value: "custom", label: t("Custom"), disabled: true },
                    ]}
                  />
                  <SimpleGrid cols={{ base: 3, sm: 6 }} spacing="xs" mt="xs">
                    {intervals.map((d, i) => (
                      <NumberInput
                        key={i}
                        label={t("Box {{n}}", { n: i + 1 })}
                        suffix={` ${t("days (short)")}`}
                        min={0}
                        max={VOCAB_MAX_INTERVAL}
                        value={d}
                        onChange={(v) =>
                          setIntervals((list) => list.map((x, j) => (j === i ? Math.max(0, Math.min(VOCAB_MAX_INTERVAL, Number(v) || 0)) : x)))
                        }
                      />
                    ))}
                    <NumberInput
                      label={t("Unsure")}
                      suffix={` ${t("days (short)")}`}
                      min={0}
                      max={VOCAB_MAX_INTERVAL}
                      value={hardDays}
                      onChange={(v) => setHardDays(Math.max(0, Math.min(VOCAB_MAX_INTERVAL, Number(v) || 0)))}
                    />
                  </SimpleGrid>
                  <Text size="xs" c="dimmed" mt={4}>
                    {t("d = days. 0 = again on the same day. \"Unsure\" also applies to almost right answers. Changes apply to the next answer, not to dates already planned.")}
                  </Text>
                  </>
                  )}
                </div>
              )}

              <Select
                mt="xs"
                label={t("Save learning progress")}
                value={saveMode}
                onChange={(v) => v && setSaveMode(v as VocabSaveMode)}
                allowDeselect={false}
                comboboxProps={{ withinPortal: true }}
                data={[
                  { value: "person", label: t("Per person (repetition by learning progress)") },
                  { value: "none", label: t("Do not save (practice only)") },
                  { value: "list", label: t("Do not save – word list only") },
                ]}
                description={
                  saveModeHint ??
                  (saveMode === "list"
                    ? t("Readers only see the word list with read-aloud buttons, without learning modes.")
                    : saveMode === "none"
                    ? t("Nothing is stored, every visit starts from the beginning.")
                    : t("Everyone has their own card box. You see everyone's progress via the chart icon."))
                }
              />
              {saveMode === "person" && (
                <Switch
                  label={t("Show card box with compartments")}
                  description={t("Off: the compartments are hidden. Repetition by learning progress continues in the background.")}
                  checked={useBoxes}
                  onChange={(e) => setUseBoxes(e.currentTarget.checked)}
                />
              )}
              {saveMode !== "list" && !noBoxes && (
                <>
              <NumberInput
                label={t("New words per round")}
                description={t("0 = all new words at once. Useful for long lists.")}
                min={0}
                max={VOCAB_MAX_ENTRIES}
                value={newPerSession}
                onChange={(v) => setNewPerSession(typeof v === "number" ? v : Number(v) || 0)}
                w={240}
              />
              <Switch label={t("Ask new words in random order")} checked={shuffle} onChange={(e) => setShuffle(e.currentTarget.checked)} />
                </>
              )}
            </Stack>
          </Tabs.Panel>
        </Tabs>

        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button onClick={save}>{t("Save")}</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
