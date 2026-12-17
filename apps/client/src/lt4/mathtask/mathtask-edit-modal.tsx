// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Einstellungen der Rechenaufgaben: Aufgaben (Text mit Platzhaltern, Lösung,
 * Einheit, Rundung), Zufallszahlen (Bereich, Liste, Formel), Bedingungen,
 * Durchgänge und Speicherart. Wird auch von der LT4-Docs-App genutzt (nur
 * relative Importe; Gruppen nur im Web).
 */
import { Fragment, useEffect, useMemo, useState } from "react";
import {
  ActionIcon,
  Button,
  Fieldset,
  Group,
  Menu,
  Modal,
  MultiSelect,
  NumberInput,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Tabs,
  Text,
  Textarea,
  TextInput,
  Tooltip,
} from "@mantine/core";
import {
  IconArrowDown,
  IconArrowUp,
  IconAtom,
  IconBinary,
  IconDice5,
  IconFileText,
  IconListNumbers,
  IconNetwork,
  IconPlus,
  IconStairs,
  IconTrash,
} from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  type MathQuestion,
  type MathTaskAttributes,
  type MathTaskSaveMode,
  type MathVar,
  type MathVarKind,
  MATHTASK_MAX_QUESTIONS,
  MATHTASK_MAX_ROUNDS,
  VAR_NAME_RE,
  baseName,
  convertValueError,
  defaultConvertQuestion,
  defaultMathQuestion,
  defaultMathVar,
  defaultWordQuestion,
  defaultIpv4Question,
  drawMathValues,
  evalFormula,
  formatItemSolution,
  IPV4_FIELDS,
  IPV4_GIVEN_ONLY,
  type Ipv4Field,
  type Ipv4Split,
  ipv4Info,
  ipv4FieldText,
  ipv4QuestionError,
  formatMathNumber,
  formatMathSolution,
  MATH_CONSTANTS,
  normalizeSciNotation,
  formulaError,
  formulaVars,
  mathConditions,
  mathTaskConfig,
  mathTaskHasRandom,
  mathTaskItems,
  parseFixedTasks,
  prettySymbol,
  wordSymbol,
  normalizeMathQuestions,
  normalizeMathSaveMode,
  normalizeMathVars,
  normalizeRounds,
} from "@docmost/editor-ext";
import { MathText } from "./mathtask-text";
import { ipv4FieldLabel } from "./mathtask-ipv4-table";
import classes from "./mathtask.module.css";

type Props = {
  opened: boolean;
  attrs: MathTaskAttributes;
  onClose: () => void;
  onSave: (next: Partial<MathTaskAttributes>) => void;
  loadGroups?: () => Promise<{ id: string; name: string }[]>;
  draft?: Partial<MathTaskAttributes>;
  onDraft?: (draft: Partial<MathTaskAttributes>) => void;
};

const BASE_OPTIONS = [2, 8, 10, 16, 3, 4, 5, 6, 7, 9, 12, 20, 36];

/** Nutzt die Lösung (oder ein Platzhalter) das e der Eulerschen Zahl? */
function usesEuler(q: MathQuestion): boolean {
  const parts = [q.answer, ...[...q.text.matchAll(/\{([^{}]+)\}/g)].map((m) => m[1])];
  return parts.some((p) => formulaVars(p).includes("e"));
}

const NEXT_NAMES = ["a", "b", "c", "d", "n", "m", "p", "q", "r", "s", "u", "v", "w", "x", "y", "z"];

export default function MathTaskEditModal({ opened, attrs: saved, onClose, onSave, loadGroups, draft, onDraft }: Props) {
  const { t } = useTranslation();
  const [attrs] = useState<MathTaskAttributes>(() => ({ ...saved, ...(draft || {}) }));
  const [title, setTitle] = useState(attrs.title || "");
  const [prompt, setPrompt] = useState(attrs.prompt || "");
  const [variables, setVariables] = useState<MathVar[]>(() => normalizeMathVars(attrs.variables));
  const [conditions, setConditions] = useState(attrs.conditions || "");
  const [questions, setQuestions] = useState<MathQuestion[]>(() => {
    const q = normalizeMathQuestions(attrs.questions);
    return q.length ? q : [defaultMathQuestion()];
  });
  const [rounds, setRounds] = useState(normalizeRounds(attrs.rounds));
  const [saveMode, setSaveMode] = useState<MathTaskSaveMode>(normalizeMathSaveMode(attrs.saveMode));
  const [groupIds, setGroupIds] = useState<string[]>(Array.isArray(attrs.groupIds) ? attrs.groupIds : []);
  const [allowCheck, setAllowCheck] = useState(attrs.allowCheck !== false);
  const [allowSolution, setAllowSolution] = useState(!!attrs.allowSolution);
  const [allowNewNumbers, setAllowNewNumbers] = useState(!!attrs.allowNewNumbers);
  const [showSteps, setShowSteps] = useState(attrs.showSteps !== false);
  const [numbered, setNumbered] = useState(attrs.numbered !== false);
  const [stepsOpen, setStepsOpen] = useState<Set<string>>(
    () => new Set(normalizeMathQuestions(attrs.questions).filter((q) => q.steps.trim()).map((q) => q.id)),
  );
  const [previewSeed, setPreviewSeed] = useState(0);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkErrors, setBulkErrors] = useState<string[]>([]);

  const addBulk = () => {
    const { questions: parsed, errors } = parseFixedTasks(bulkText);
    setBulkErrors(errors);
    if (!parsed.length) return;
    setQuestions((l) => {
      // Leere Startaufgabe ersetzen
      const kept = l.filter((q) => q.text.trim() || q.answer.trim());
      return [...kept, ...parsed].slice(0, MATHTASK_MAX_QUESTIONS);
    });
    setBulkText(errors.join("\n"));
    if (!errors.length) setBulkOpen(false);
  };

  const groups = useQuery({
    queryKey: ["lt4-cloze-groups"],
    queryFn: () => loadGroups!(),
    enabled: opened && saveMode === "group" && !!loadGroups,
  });

  const next = (): Partial<MathTaskAttributes> => ({
    title: title.trim(),
    prompt,
    variables,
    conditions,
    questions,
    rounds,
    saveMode,
    groupIds,
    allowCheck,
    allowSolution,
    allowNewNumbers,
    showSteps,
    numbered,
  });

  useEffect(() => {
    onDraft?.(next());
  }, [title, prompt, variables, conditions, questions, rounds, saveMode, groupIds, allowCheck, allowSolution, allowNewNumbers, showSteps, numbered]);

  // Fehler: Namen, Formeln, Platzhalter
  const names = variables.map((v) => v.name.trim());
  const varErrors = variables.map((v, i) => {
    const name = v.name.trim();
    if (!VAR_NAME_RE.test(name)) return t("One letter, e.g. a or a_1");
    if (names.indexOf(name) !== i) return t("Name used twice");
    if (v.kind === "formula") return formulaError(v.formula, names.slice(0, i)) ? t("Formula: {{msg}}", { msg: formulaError(v.formula, names.slice(0, i)) }) : null;
    if (v.kind === "list" && !v.list.trim()) return t("Enter values");
    if (v.kind === "fixed" && !Number.isFinite(evalFormula(normalizeSciNotation(v.formula), {}))) return t("Enter a number");
    if (v.kind === "range" && v.max < v.min) return t("From must be smaller than to");
    return null;
  });
  // Beispielzahlen (wie in der Vorschau) für die Autovervollständigung der IPv4-Zeilen
  const sampleValues = useMemo(
    () => drawMathValues(variables, mathConditions(conditions), `${attrs.mathTaskId || ""}|preview:${previewSeed}|0|0`).values,
    [variables, conditions, previewSeed, attrs.mathTaskId],
  );
  const questionErrors = questions.map((q) => {
    if (q.kind === "ipv4") {
      if (!q.answer.trim()) return t("Enter an IPv4 address, e.g. 192.168.1.10/24");
      const placeholder = [...q.answer.matchAll(/\{([^{}]+)\}/g)].map((m) => formulaError(m[1], names)).find(Boolean);
      if (placeholder) return t("Placeholder: {{msg}}", { msg: placeholder });
      const err = ipv4QuestionError(q, sampleValues);
      return err ? t(err) : null;
    }
    if (q.kind === "convert") {
      if (!q.answer.trim()) return t("Enter a number");
      const err = convertValueError(q, names);
      if (err) return t("Number: {{msg}}", { msg: err });
      if (q.fromBase === q.toBase) return t("Choose two different number systems");
      return null;
    }
    if (!q.answer.trim()) return t("Enter a solution formula");
    const err = formulaError(q.answer, names);
    if (err) return t("Solution: {{msg}}", { msg: err });
    const bad = [...q.text.matchAll(/\{([^{}]+)\}/g), ...(q.kind === "word" ? q.sentence.matchAll(/\{([^{}]+)\}/g) : [])]
      .map((m) => m[1])
      .filter((x) => !/^\s*(Lösung|Loesung|solution|=)\s*$/i.test(x))
      .map((x) => formulaError(x, names))
      .find(Boolean);
    if (bad) return t("Placeholder: {{msg}}", { msg: bad });
    return null;
  });
  const condErrors = mathConditions(conditions)
    .map((c) => {
      const parts = c.split(/<=|>=|!=|≠|≤|≥|==|<|>|=/);
      const err = parts.map((p) => formulaError(p, names)).find(Boolean);
      return err ? `${c}: ${err}` : null;
    })
    .filter(Boolean) as string[];

  const previewCfg = useMemo(
    () => mathTaskConfig({ mathTaskId: attrs.mathTaskId, variables, conditions, questions, rounds: 1 }),
    [variables, conditions, questions, attrs.mathTaskId],
  );
  const preview = useMemo(() => mathTaskItems(previewCfg, `preview:${previewSeed}`), [previewCfg, previewSeed]);

  const setVar = (id: string, patch: Partial<MathVar>) => setVariables((l) => l.map((v) => (v.id === id ? { ...v, ...patch } : v)));
  const setQ = (id: string, patch: Partial<MathQuestion>) => setQuestions((l) => l.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  const moveQ = (idx: number, dir: -1 | 1) =>
    setQuestions((l) => {
      const n = [...l];
      const j = idx + dir;
      if (j < 0 || j >= n.length) return l;
      [n[idx], n[j]] = [n[j], n[idx]];
      return n;
    });
  const addVar = () => {
    const free = NEXT_NAMES.find((n) => !names.includes(n)) ?? "k";
    setVariables((l) => [...l, defaultMathVar(free)]);
  };

  const hasRandom = mathTaskHasRandom({ variables });
  const hasWord = questions.some((q) => q.kind === "word");
  const hasErrors = varErrors.some(Boolean) || questionErrors.some(Boolean) || condErrors.length > 0;

  return (
    <Modal opened={opened} onClose={onClose} size="xl" title={<Text fw={600}>{t("Calculation tasks")}</Text>}>
      <Stack gap="sm">
        <Tabs defaultValue="questions" keepMounted={false}>
          <Tabs.List>
            <Tabs.Tab value="questions">{t("Tasks")}</Tabs.Tab>
            <Tabs.Tab value="numbers">{t("Random numbers")}</Tabs.Tab>
            <Tabs.Tab value="settings">{t("Settings")}</Tabs.Tab>
          </Tabs.List>

          <Tabs.Panel value="questions" pt="sm">
            <Stack gap="sm">
              <Text size="xs" c="dimmed">
                {t("Fixed task: just type it, e.g. 12 · 7 = with solution 84 (or 12 · 7). Random numbers: placeholders in curly braces, e.g. {a} · {b} = with solution a · b, letters under Random numbers.")}
              </Text>
              {questions.map((q, i) => (
                <div key={q.id} className={classes.questionCard}>
                  <Group gap="xs" align="flex-start" wrap="nowrap">
                    <Text size="sm" fw={600} w={22} pt={6}>
                      {i + 1}.
                    </Text>
                    <Stack gap={6} style={{ flex: 1 }}>
                      <SegmentedControl
                        size="xs"
                        value={q.kind}
                        onChange={(k) =>
                          setQ(
                            q.id,
                            k === "convert" || k === "ipv4"
                              ? { kind: k, answer: q.kind === k ? q.answer : "" }
                              : { kind: k as "calc" | "word", answer: q.kind === "convert" || q.kind === "ipv4" ? "" : q.answer },
                          )
                        }
                        data={[
                          { value: "calc", label: t("Calculate") },
                          { value: "word", label: t("Word problem") },
                          { value: "convert", label: t("Convert number system") },
                          { value: "ipv4", label: t("IPv4") },
                        ]}
                        style={{ alignSelf: "flex-start" }}
                      />
                      {q.kind === "ipv4" ? (
                        <Ipv4Editor q={q} values={sampleValues} onChange={(patch) => setQ(q.id, patch)} />
                      ) : q.kind === "convert" ? (
                        <>
                          <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs">
                            <TextInput
                              size="xs"
                              label={t("Number")}
                              placeholder={q.fromBase === 16 ? "CA" : q.fromBase === 2 ? "1100 1010" : "202"}
                              classNames={{ input: classes.mono }}
                              value={q.answer}
                              onChange={(e) => setQ(q.id, { answer: e.currentTarget.value })}
                              inputWrapperOrder={["label", "input", "description", "error"]}
                              description={t("Written in the source system, or a letter for random numbers (e.g. a)")}
                            />
                            <Select
                              size="xs"
                              label={t("From")}
                              value={String(q.fromBase)}
                              onChange={(v) => v && setQ(q.id, { fromBase: Number(v) })}
                              allowDeselect={false}
                              comboboxProps={{ withinPortal: true }}
                              data={BASE_OPTIONS.map((b) => ({ value: String(b), label: `${t(baseName(b))} (${b})` }))}
                            />
                            <Select
                              size="xs"
                              label={t("To")}
                              value={String(q.toBase)}
                              onChange={(v) => v && setQ(q.id, { toBase: Number(v) })}
                              allowDeselect={false}
                              comboboxProps={{ withinPortal: true }}
                              data={BASE_OPTIONS.map((b) => ({ value: String(b), label: `${t(baseName(b))} (${b})` }))}
                            />
                          </SimpleGrid>
                          <TextInput
                            size="xs"
                            label={t("Text before the number (optional)")}
                            placeholder={t("e.g. IP address part:")}
                            value={q.text}
                            onChange={(e) => setQ(q.id, { text: e.currentTarget.value })}
                          />
                        </>
                      ) : q.kind === "word" ? (
                        <>
                          <Textarea
                            size="sm"
                            autosize
                            minRows={3}
                            label={t("Task text")}
                            inputWrapperOrder={["label", "input", "description", "error"]}
                            description={t("Situation and question. Numbers as placeholders like {n}, **bold** for highlighting, empty lines for paragraphs.")}
                            placeholder={t("e.g. A charge consists of **{n} elementary charges**. How large is the charge?")}
                            value={q.text}
                            onChange={(e) => setQ(q.id, { text: e.currentTarget.value })}
                          />
                          <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="xs">
                            <TextInput
                              size="xs"
                              label={t("Wanted quantity")}
                              placeholder={t("e.g. charge")}
                              value={q.symbolLabel}
                              onChange={(e) => setQ(q.id, { symbolLabel: e.currentTarget.value })}
                            />
                            <TextInput
                              size="xs"
                              label={t("Symbol")}
                              placeholder="Q"
                              classNames={{ input: classes.mono }}
                              maxLength={12}
                              value={q.symbol}
                              onChange={(e) => setQ(q.id, { symbol: e.currentTarget.value })}
                            />
                            <TextInput
                              size="xs"
                              label={t("Solution (formula)")}
                              placeholder="n · e"
                              classNames={{ input: classes.mono }}
                              value={q.answer}
                              onChange={(e) => setQ(q.id, { answer: e.currentTarget.value })}
                            />
                            <TextInput
                              size="xs"
                              label={t("Unit")}
                              placeholder={t("e.g. C, m/s")}
                              value={q.unit}
                              onChange={(e) => setQ(q.id, { unit: e.currentTarget.value })}
                            />
                            <Select
                              size="xs"
                              label={t("Round to")}
                              value={q.decimals === null ? "" : String(q.decimals)}
                              onChange={(v) => setQ(q.id, { decimals: v === "" || v === null ? null : Number(v) })}
                              allowDeselect={false}
                              comboboxProps={{ withinPortal: true }}
                              data={[
                                { value: "", label: t("Do not round") },
                                { value: "0", label: t("Whole numbers") },
                                { value: "1", label: t("1 decimal place") },
                                { value: "2", label: t("2 decimal places") },
                                { value: "3", label: t("3 decimal places") },
                              ]}
                            />
                            <NumberInput
                              size="xs"
                              label={t("Allowed deviation")}
                              decimalSeparator=","
                              min={0}
                              step={0.1}
                              value={q.tolerance}
                              onChange={(v) => setQ(q.id, { tolerance: Math.max(0, Number(v) || 0) })}
                            />
                            <NumberInput
                              size="xs"
                              label={t("Allowed deviation in %")}
                              decimalSeparator=","
                              min={0}
                              max={100}
                              step={0.5}
                              suffix=" %"
                              value={q.relTolerance}
                              onChange={(v) => setQ(q.id, { relTolerance: Math.max(0, Math.min(100, Number(v) || 0)) })}
                            />
                          </SimpleGrid>
                          <TextInput
                            size="xs"
                            label={t("Answer sentence (optional)")}
                            inputWrapperOrder={["label", "input", "description", "error"]}
                            description={t("Shown at the end of the solution steps. {Lösung} is replaced by the result with unit.")}
                            placeholder={t("e.g. The charge is {Lösung}.")}
                            value={q.sentence}
                            onChange={(e) => setQ(q.id, { sentence: e.currentTarget.value })}
                          />
                        </>
                      ) : (
                      <>
                      <Textarea
                        size="sm"
                        autosize
                        minRows={1}
                        label={t("Task text")}
                        placeholder={t("e.g. {a} · {b} =")}
                        value={q.text}
                        onChange={(e) => setQ(q.id, { text: e.currentTarget.value })}
                      />
                      <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="xs">
                        <TextInput
                          size="xs"
                          label={t("Solution (formula)")}
                          placeholder="a · b"
                          classNames={{ input: classes.mono }}
                          value={q.answer}
                          onChange={(e) => setQ(q.id, { answer: e.currentTarget.value })}
                        />
                        <TextInput
                          size="xs"
                          label={t("Unit")}
                          placeholder={t("e.g. cm, €")}
                          value={q.unit}
                          onChange={(e) => setQ(q.id, { unit: e.currentTarget.value })}
                        />
                        <Select
                          size="xs"
                          label={t("Round to")}
                          value={q.decimals === null ? "" : String(q.decimals)}
                          onChange={(v) => setQ(q.id, { decimals: v === "" || v === null ? null : Number(v) })}
                          allowDeselect={false}
                          comboboxProps={{ withinPortal: true }}
                          data={[
                            { value: "", label: t("Do not round") },
                            { value: "0", label: t("Whole numbers") },
                            { value: "1", label: t("1 decimal place") },
                            { value: "2", label: t("2 decimal places") },
                            { value: "3", label: t("3 decimal places") },
                          ]}
                        />
                        <NumberInput
                          size="xs"
                          label={t("Allowed deviation")}
                          decimalSeparator=","
                          min={0}
                          step={0.1}
                          value={q.tolerance}
                          onChange={(v) => setQ(q.id, { tolerance: Math.max(0, Number(v) || 0) })}
                        />
                      </SimpleGrid>
                      </>
                      )}
                      {stepsOpen.has(q.id) ? (
                        <Textarea
                          size="xs"
                          autosize
                          minRows={2}
                          label={t("Own solution steps")}
                          inputWrapperOrder={["label", "input", "description", "error"]}
                          description={t("One step per line, placeholders like {a} are allowed. Leave empty for automatic solution steps.")}
                          placeholder={q.kind === "convert" ? "202 : 16 = 12 Rest 10 (A)\n12 : 16 = 0 Rest 12 (C)\n→ CA" : "24 · 15 = 24 · 10 + 24 · 5\n= 240 + 120\n= 360"}
                          classNames={{ input: classes.mono }}
                          value={q.steps}
                          onChange={(e) => setQ(q.id, { steps: e.currentTarget.value })}
                        />
                      ) : (
                        <Button
                          size="compact-xs"
                          variant="subtle"
                          color="gray"
                          leftSection={<IconStairs size={14} />}
                          style={{ alignSelf: "flex-start" }}
                          onClick={() => setStepsOpen((s) => new Set(s).add(q.id))}
                        >
                          {t("Write own solution steps")}
                        </Button>
                      )}
                      {(q.kind === "calc" || q.kind === "word") && !names.includes("e") && usesEuler(q) && (
                        <Group gap={6} wrap="wrap">
                          <Text size="xs" c="orange">
                            {t("e is Euler's number (2.718…) here. For the elementary charge, add the letter e.")}
                          </Text>
                          <Button
                            size="compact-xs"
                            variant="light"
                            color="orange"
                            onClick={() => {
                              const c = MATH_CONSTANTS.find((x) => x.name === "e")!;
                              setVariables((l) => [
                                ...l,
                                { ...defaultMathVar("e"), kind: "fixed", formula: c.value, unit: c.unit, label: c.label },
                              ]);
                            }}
                          >
                            {t("Add e as elementary charge")}
                          </Button>
                        </Group>
                      )}
                      {questionErrors[i] && (
                        <Text size="xs" c="red">
                          {questionErrors[i]}
                        </Text>
                      )}
                    </Stack>
                    <Stack gap={2}>
                      <ActionIcon variant="subtle" color="gray" disabled={i === 0} onClick={() => moveQ(i, -1)} aria-label={t("Move up")}>
                        <IconArrowUp size={16} />
                      </ActionIcon>
                      <ActionIcon
                        variant="subtle"
                        color="gray"
                        disabled={i === questions.length - 1}
                        onClick={() => moveQ(i, 1)}
                        aria-label={t("Move down")}
                      >
                        <IconArrowDown size={16} />
                      </ActionIcon>
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        disabled={questions.length <= 1}
                        onClick={() => setQuestions((l) => l.filter((x) => x.id !== q.id))}
                        aria-label={t("Delete")}
                      >
                        <IconTrash size={16} />
                      </ActionIcon>
                    </Stack>
                  </Group>
                </div>
              ))}
              <Group gap="xs">
                <Button
                  size="xs"
                  variant="light"
                  leftSection={<IconPlus size={14} />}
                  disabled={questions.length >= MATHTASK_MAX_QUESTIONS}
                  onClick={() => setQuestions((l) => [...l, defaultMathQuestion()])}
                >
                  {t("Add task")}
                </Button>
                <Button
                  size="xs"
                  variant="light"
                  leftSection={<IconBinary size={14} />}
                  disabled={questions.length >= MATHTASK_MAX_QUESTIONS}
                  onClick={() =>
                    setQuestions((l) => [...l.filter((q) => q.text.trim() || q.answer.trim()), defaultConvertQuestion(10, 2, "")])
                  }
                >
                  {t("Add conversion")}
                </Button>
                <Button
                  size="xs"
                  variant="light"
                  leftSection={<IconFileText size={14} />}
                  disabled={questions.length >= MATHTASK_MAX_QUESTIONS}
                  onClick={() => setQuestions((l) => [...l.filter((q) => q.text.trim() || q.answer.trim()), defaultWordQuestion()])}
                >
                  {t("Add word problem")}
                </Button>
                <Button
                  size="xs"
                  variant="light"
                  leftSection={<IconNetwork size={14} />}
                  disabled={questions.length >= MATHTASK_MAX_QUESTIONS}
                  onClick={() =>
                    setQuestions((l) => [...l.filter((q) => q.text.trim() || q.answer.trim()), defaultIpv4Question("")])
                  }
                >
                  {t("Add IPv4 task")}
                </Button>
                <Button
                  size="xs"
                  variant="light"
                  leftSection={<IconNetwork size={14} />}
                  disabled={questions.length >= MATHTASK_MAX_QUESTIONS}
                  onClick={() => setSplitOpen((o) => !o)}
                >
                  {t("Split network (network documentation)")}
                </Button>
                <Button
                  size="xs"
                  variant="default"
                  leftSection={<IconListNumbers size={14} />}
                  disabled={questions.length >= MATHTASK_MAX_QUESTIONS}
                  onClick={() => setBulkOpen((o) => !o)}
                >
                  {t("Add several fixed tasks")}
                </Button>
              </Group>
              {splitOpen && (
                <SplitGenerator
                  max={MATHTASK_MAX_QUESTIONS - questions.filter((q) => q.text.trim() || q.answer.trim()).length}
                  onAdd={(rows) => {
                    setQuestions((l) => [...l.filter((q) => q.text.trim() || q.answer.trim()), ...rows].slice(0, MATHTASK_MAX_QUESTIONS));
                    setSplitOpen(false);
                  }}
                />
              )}
              {bulkOpen && (
                <div className={classes.preview}>
                  <Textarea
                    label={t("Fixed tasks, one per line")}
                    inputWrapperOrder={["label", "input", "description", "error"]}
                  description={t("12 · 7 (solution is calculated) · 12 · 7 = 84 · word problem with solution after a bar: How many legs do 3 dogs have? | 12 · conversion with an arrow: 202 -> 2, CA_16 -> 10, 1011_2 -> 16 · IPv4 network documentation: Sales | 192.168.1.10/26")}
                    placeholder={"125 + 378\n24 · 15 = 360\n3,5 kg + 1200 g in kg | 4,7 kg\n202 -> 2\nCA_16 -> 10\nVerwaltung | 192.168.10.77/26"}
                    autosize
                    minRows={4}
                    classNames={{ input: classes.mono }}
                    value={bulkText}
                    onChange={(e) => setBulkText(e.currentTarget.value)}
                  />
                  {bulkErrors.length > 0 && (
                    <Text size="xs" c="red" mt={4}>
                      {t("Not understood (still in the field): {{lines}}", { lines: bulkErrors.join(" · ") })}
                    </Text>
                  )}
                  <Group justify="flex-end" mt="xs">
                    <Button size="xs" onClick={addBulk} disabled={!bulkText.trim()}>
                      {t("Add tasks")}
                    </Button>
                  </Group>
                </div>
              )}
            </Stack>
          </Tabs.Panel>

          <Tabs.Panel value="numbers" pt="sm">
            <Stack gap="sm">
              <Text size="xs" c="dimmed">
                {t("Each letter gets a random number per person, or a fixed value that is the same for everyone. Formulas can use letters defined above, e.g. c = a · b for division tasks without remainder.")}
              </Text>
              {variables.map((v, i) => (
                <div key={v.id}>
                  <div className={classes.varRow}>
                    <TextInput
                      size="xs"
                      label={i === 0 ? t("Letter") : undefined}
                      value={v.name}
                      classNames={{ input: classes.mono }}
                      maxLength={3}
                      onChange={(e) => setVar(v.id, { name: e.currentTarget.value.trim() })}
                    />
                    <Select
                      size="xs"
                      label={i === 0 ? t("Type") : undefined}
                      value={v.kind}
                      onChange={(k) => k && setVar(v.id, { kind: k as MathVarKind })}
                      allowDeselect={false}
                      comboboxProps={{ withinPortal: true }}
                      data={[
                        { value: "range", label: t("Number range") },
                        { value: "list", label: t("List of values") },
                        { value: "fixed", label: t("Fixed value") },
                        { value: "formula", label: t("Formula") },
                      ]}
                    />
                    {v.kind === "range" ? (
                      <SimpleGrid cols={4} spacing={6}>
                        <NumberInput
                          size="xs"
                          label={i === 0 ? t("From") : undefined}
                          decimalSeparator=","
                          value={v.min}
                          onChange={(x) => setVar(v.id, { min: Number(x) || 0 })}
                        />
                        <NumberInput
                          size="xs"
                          label={i === 0 ? t("To") : undefined}
                          decimalSeparator=","
                          value={v.max}
                          onChange={(x) => setVar(v.id, { max: Number(x) || 0 })}
                        />
                        <NumberInput
                          size="xs"
                          label={i === 0 ? t("Step") : undefined}
                          decimalSeparator=","
                          min={0}
                          value={v.step}
                          onChange={(x) => setVar(v.id, { step: Math.abs(Number(x)) || 1 })}
                        />
                        <TextInput
                          size="xs"
                          label={i === 0 ? t("Except") : undefined}
                          placeholder="0"
                          value={v.exclude}
                          onChange={(e) => setVar(v.id, { exclude: e.currentTarget.value })}
                        />
                      </SimpleGrid>
                    ) : v.kind === "fixed" ? (
                      <TextInput
                        size="xs"
                        label={i === 0 ? t("Value") : undefined}
                        placeholder="12"
                        value={v.formula}
                        onChange={(e) => setVar(v.id, { formula: e.currentTarget.value })}
                      />
                    ) : v.kind === "list" ? (
                      <TextInput
                        size="xs"
                        label={i === 0 ? t("Values") : undefined}
                        placeholder="2; 3; 5; 7; 11"
                        value={v.list}
                        onChange={(e) => setVar(v.id, { list: e.currentTarget.value })}
                      />
                    ) : (
                      <TextInput
                        size="xs"
                        label={i === 0 ? t("Formula") : undefined}
                        placeholder="a · b"
                        classNames={{ input: classes.mono }}
                        value={v.formula}
                        onChange={(e) => setVar(v.id, { formula: e.currentTarget.value })}
                      />
                    )}
                    <ActionIcon
                      variant="subtle"
                      color="red"
                      mt={i === 0 ? 22 : 2}
                      onClick={() => setVariables((l) => l.filter((x) => x.id !== v.id))}
                      aria-label={t("Delete")}
                    >
                      <IconTrash size={16} />
                    </ActionIcon>
                  </div>
                  {(hasWord || v.unit || v.label) && (
                    <div className={classes.varMeta}>
                      <TextInput
                        size="xs"
                        placeholder={t("Unit, e.g. C")}
                        aria-label={t("Unit")}
                        value={v.unit}
                        onChange={(e) => setVar(v.id, { unit: e.currentTarget.value })}
                      />
                      <TextInput
                        size="xs"
                        placeholder={t("Name, e.g. elementary charge")}
                        aria-label={t("Name")}
                        value={v.label}
                        onChange={(e) => setVar(v.id, { label: e.currentTarget.value })}
                      />
                    </div>
                  )}
                  {varErrors[i] && (
                    <Text size="xs" c="red" mt={2}>
                      {v.name || "?"}: {varErrors[i]}
                    </Text>
                  )}
                </div>
              ))}
              <Group>
                <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} onClick={addVar}>
                  {t("Add letter")}
                </Button>
                <Menu withinPortal position="bottom-start" shadow="md">
                  <Menu.Target>
                    <Button size="xs" variant="default" leftSection={<IconAtom size={14} />}>
                      {t("Add constant")}
                    </Button>
                  </Menu.Target>
                  <Menu.Dropdown>
                    {MATH_CONSTANTS.map((c) => (
                      <Menu.Item
                        key={c.name}
                        disabled={names.includes(c.name)}
                        onClick={() =>
                          setVariables((l) => [
                            ...l,
                            { ...defaultMathVar(c.name), kind: "fixed", formula: c.value, unit: c.unit, label: c.label },
                          ])
                        }
                      >
                        <Text size="sm">
                          <b>{c.name}</b> = {formatMathNumber(evalFormula(normalizeSciNotation(c.value), {}))} {c.unit}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {c.label}
                        </Text>
                      </Menu.Item>
                    ))}
                  </Menu.Dropdown>
                </Menu>
              </Group>
              <Textarea
                label={t("Conditions")}
                inputWrapperOrder={["label", "input", "description", "error"]}
                  description={t("One per line, e.g. a > b (no negative results) or a ≠ b. New numbers are drawn until all conditions are met.")}
                placeholder={"a > b"}
                autosize
                minRows={2}
                classNames={{ input: classes.mono }}
                value={conditions}
                onChange={(e) => setConditions(e.currentTarget.value)}
              />
              {condErrors.map((e) => (
                <Text key={e} size="xs" c="red">
                  {e}
                </Text>
              ))}
            </Stack>
          </Tabs.Panel>

          <Tabs.Panel value="settings" pt="sm">
            <Stack gap="sm">
              <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
                <TextInput label={t("Title")} placeholder={t("Calculation tasks")} value={title} onChange={(e) => setTitle(e.currentTarget.value)} />
                <NumberInput
                  label={t("Rounds")}
                  inputWrapperOrder={["label", "input", "description", "error"]}
                  description={t("All tasks this many times, each with new numbers.")}
                  min={1}
                  max={MATHTASK_MAX_ROUNDS}
                  value={rounds}
                  onChange={(v) => setRounds(normalizeRounds(v))}
                  error={rounds > 1 && !hasRandom ? t("Without random numbers all rounds are the same.") : undefined}
                />
              </SimpleGrid>
              <Textarea
                label={t("Instructions")}
                placeholder={t("e.g. Calculate in your head and enter the results.")}
                autosize
                minRows={2}
                value={prompt}
                onChange={(e) => setPrompt(e.currentTarget.value)}
              />
              <Fieldset legend={t("Saving answers")}>
                <Stack gap="sm">
                  <Select
                    value={saveMode}
                    onChange={(v) => v && setSaveMode(v as MathTaskSaveMode)}
                    allowDeselect={false}
                    comboboxProps={{ withinPortal: true }}
                    data={[
                      { value: "person", label: t("Per person (e.g. exercises, tests)") },
                      { value: "allEdit", label: t("For everyone: editing (everyone fills in together)") },
                      { value: "group", label: t("Per group (e.g. group work)") },
                      { value: "none", label: t("Do not save (e.g. repeated practice)") },
                      { value: "all", label: t("Do not save – solutions only") },
                    ]}
                    inputWrapperOrder={["label", "input", "description", "error"]}
                    description={
                      !loadGroups && saveMode !== "none" && saveMode !== "all"
                        ? t("In the app, answers stay on this device. On the server this setting applies.")
                        : saveMode === "all"
                          ? t("Nothing is saved. Everyone sees the solution right away, nobody fills anything in.")
                          : saveMode === "allEdit"
                            ? t("Everyone gets the same numbers and fills in the answers together.")
                            : saveMode === "group"
                              ? t("Each group gets its own numbers and shares the answers.")
                              : saveMode === "none"
                                ? t("Everyone gets their own numbers; nothing is stored.")
                                : t("Everyone gets their own numbers. You see all results via the chart icon.")
                    }
                  />
                  {saveMode === "group" && loadGroups && (
                    <MultiSelect
                      label={t("Groups")}
                      placeholder={groupIds.length ? undefined : t("All groups")}
                      inputWrapperOrder={["label", "input", "description", "error"]}
                  description={t("Leave empty to allow all groups.")}
                      data={(groups.data ?? []).map((g) => ({ value: g.id, label: g.name }))}
                      value={groupIds}
                      onChange={setGroupIds}
                      searchable
                      clearable
                      comboboxProps={{ withinPortal: true }}
                    />
                  )}
                </Stack>
              </Fieldset>
              <Fieldset legend={t("Help for readers")}>
                <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
                  <Switch label={t("May check their answers")} checked={allowCheck} onChange={(e) => setAllowCheck(e.currentTarget.checked)} />
                  <Switch label={t("May show the solution")} checked={allowSolution} onChange={(e) => setAllowSolution(e.currentTarget.checked)} />
                  <Switch
                    disabled={!hasRandom}
                    label={t("May get new numbers")}
                    description={t("Clears the answers. Good for practice, not for tests.")}
                    checked={allowNewNumbers}
                    onChange={(e) => setAllowNewNumbers(e.currentTarget.checked)}
                  />
                  <Switch
                    label={t("Show solution steps with the solution")}
                    description={t("Automatic (e.g. written calculation, division-remainder method) or your own steps.")}
                    checked={showSteps}
                    onChange={(e) => setShowSteps(e.currentTarget.checked)}
                  />
                  <Switch
                    label={t("Number the tasks")}
                    description={t("Turn off if your tasks are already numbered.")}
                    checked={numbered}
                    onChange={(e) => setNumbered(e.currentTarget.checked)}
                  />
                </SimpleGrid>
              </Fieldset>
            </Stack>
          </Tabs.Panel>
        </Tabs>

        <div className={classes.preview}>
          <Group justify="space-between" mb={4}>
            <Text size="sm" fw={600}>
              {t("Preview")}
            </Text>
            <Tooltip label={t("Try other numbers")} withArrow>
              <ActionIcon
                variant="subtle"
                color="gray"
                disabled={!hasRandom}
                onClick={() => setPreviewSeed((s) => s + 1)}
                aria-label={t("Try other numbers")}
              >
                <IconDice5 size={18} />
              </ActionIcon>
            </Tooltip>
          </Group>
          {preview.length === 0 ? (
            <Text size="sm" c="dimmed">
              {t("No tasks yet.")}
            </Text>
          ) : (
            <Stack gap={2}>
              {preview.map((it, i) =>
                it.ipv4 ? (
                  <Text key={it.key} size="sm">
                    {i + 1}. {it.text} <span className={classes.solution}>= {formatItemSolution(it)}</span>
                  </Text>
                ) : (
                <Text key={it.key} size="sm" style={it.question.kind === "word" ? { whiteSpace: "pre-wrap" } : undefined}>
                  {i + 1}.{" "}
                  {it.question.kind === "convert" ? (
                    it.text.replace(/ = \(\?\)[₀-₉]+$/, " =")
                  ) : (
                    <MathText text={it.question.text || "…"} values={it.values} />
                  )}{" "}
                  <span className={classes.solution}>
                    {it.question.kind === "word"
                      ? wordSymbol(it.question)
                        ? `→ ${prettySymbol(wordSymbol(it.question))} = `
                        : "→ "
                      : it.question.kind === "convert" || /=\s*$/.test(it.text)
                        ? ""
                        : "= "}
                    {formatMathSolution(it.question, it.values)}
                  </span>
                </Text>
                ),
              )}
              {preview[0]?.conditionFailed && (
                <Text size="xs" c="orange">
                  {t("The conditions could not be met with the number ranges. Check variables and conditions.")}
                </Text>
              )}
            </Stack>
          )}
        </div>

        <Group justify="space-between" mt="xs">
          <Text size="xs" c="dimmed">
            {t("{{count}} points in total", {
              count:
                questions.filter((q) => q.answer.trim()).reduce((n, q) => n + (q.kind === "ipv4" ? q.ipAsk.length : 1), 0) * rounds,
            })}
          </Text>
          <Group>
            <Button variant="default" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button onClick={() => onSave(next())} disabled={hasErrors}>
              {t("Save")}
            </Button>
          </Group>
        </Group>
      </Stack>
    </Modal>
  );
}

const SPLIT_ASK_DEFAULT: Ipv4Field[] = ["network", "prefix", "mask", "first", "last", "broadcast"];

/**
 * IPv4-Zeile bearbeiten: Adresse (mit Platzhaltern), optional Aufteilung,
 * und für jede Spalte der automatisch ausgerechnete Wert mit der Wahl
 * "nicht zeigen / vorgegeben / gefragt" (Autovervollständigung).
 */
function Ipv4Editor({
  q,
  values,
  onChange,
}: {
  q: MathQuestion;
  values: Record<string, number>;
  onChange: (patch: Partial<MathQuestion>) => void;
}) {
  const { t } = useTranslation();
  const info = useMemo(() => ipv4Info(q, values), [q, values]);
  const state = (f: Ipv4Field): "off" | "given" | "ask" => (q.ipAsk.includes(f) ? "ask" : q.ipGiven.includes(f) ? "given" : "off");
  const setState = (f: Ipv4Field, st: "off" | "given" | "ask") => {
    const order = (l: Ipv4Field[]) => IPV4_FIELDS.filter((x) => l.includes(x));
    onChange({
      ipGiven: order(st === "given" ? [...q.ipGiven.filter((x) => x !== f), f] : q.ipGiven.filter((x) => x !== f)),
      ipAsk: order(st === "ask" ? [...q.ipAsk.filter((x) => x !== f), f] : q.ipAsk.filter((x) => x !== f)),
    });
  };
  const fields = IPV4_FIELDS.filter((f) => (f === "need" ? q.ipSplit !== "none" : f === "subnets" ? q.ipSplit !== "none" : true));
  return (
    <>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
        <TextInput
          size="xs"
          label={t("Name (optional)")}
          placeholder={t("e.g. Sales, PC 1, Server room")}
          value={q.text}
          onChange={(e) => onChange({ text: e.currentTarget.value })}
        />
        <TextInput
          size="xs"
          label={q.ipSplit === "none" ? t("IP address with prefix or mask") : t("Base network")}
          placeholder={q.ipSplit === "none" ? "192.168.{b}.{c}/{p}" : "10.0.0.0/16"}
          classNames={{ input: classes.mono }}
          value={q.answer}
          onChange={(e) => onChange({ answer: e.currentTarget.value })}
          inputWrapperOrder={["label", "input", "description", "error"]}
          description={t("e.g. 192.168.1.10/24 or 10.0.0.5 255.0.0.0. Placeholders like {b} for random numbers.")}
        />
      </SimpleGrid>
      <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs">
        <Select
          size="xs"
          label={t("Split")}
          value={q.ipSplit}
          allowDeselect={false}
          comboboxProps={{ withinPortal: true }}
          onChange={(v) => {
            const split = (v || "none") as Ipv4Split;
            const patch: Partial<MathQuestion> = { ipSplit: split };
            // Beim ersten Aufteilen: Ausgangsnetz und Bedarf vorgeben
            if (split !== "none" && q.ipSplit === "none") {
              patch.ipGiven = IPV4_FIELDS.filter((f) => f === "base" || f === "need");
              patch.ipAsk = SPLIT_ASK_DEFAULT;
              if (!q.ipSplitValue.trim()) patch.ipSplitValue = split === "subnets" ? "4" : "50";
            }
            if (split === "none") patch.ipGiven = q.ipGiven.filter((f) => !IPV4_GIVEN_ONLY.includes(f));
            onChange(patch);
          }}
          data={[
            { value: "none", label: t("No split") },
            { value: "subnets", label: t("Equal subnets (number)") },
            { value: "hosts", label: t("By hosts needed (VLSM)") },
          ]}
        />
        {q.ipSplit !== "none" && (
          <>
            <TextInput
              size="xs"
              label={q.ipSplit === "subnets" ? t("Number of subnets") : t("Hosts needed")}
              placeholder={q.ipSplit === "subnets" ? "4" : "50; 25; 12"}
              classNames={{ input: classes.mono }}
              value={q.ipSplitValue}
              onChange={(e) => onChange({ ipSplitValue: e.currentTarget.value })}
              inputWrapperOrder={["label", "input", "description", "error"]}
              description={
                q.ipSplit === "hosts" ? t("Several with ; = VLSM (largest first, no gaps)") : t("Letters for random numbers allowed")
              }
            />
            <TextInput
              size="xs"
              label={q.ipSplit === "hosts" && q.ipSplitValue.includes(";") ? t("Which requirement (1 = first)") : t("Which subnet (1 = first)")}
              placeholder="1"
              classNames={{ input: classes.mono }}
              value={q.ipIndex}
              onChange={(e) => onChange({ ipIndex: e.currentTarget.value })}
            />
          </>
        )}
      </SimpleGrid>
      <div className={classes.ipEditGrid}>
        <Text size="xs" fw={600} c="dimmed">
          {t("Column")}
        </Text>
        <Text size="xs" fw={600} c="dimmed">
          {t("Calculated automatically (sample numbers)")}
        </Text>
        <Text size="xs" fw={600} c="dimmed">
          {t("In the table")}
        </Text>
        {fields.map((f) => (
          <Fragment key={f}>
            <Text size="xs">{t(ipv4FieldLabel(f))}</Text>
            <Text size="xs" className={classes.mono} c={info.error ? "red" : undefined}>
              {info.error ? "?" : ipv4FieldText(info, f)}
            </Text>
            <SegmentedControl
              size="xs"
              value={state(f)}
              onChange={(v) => setState(f, v as "off" | "given" | "ask")}
              data={[
                { value: "off", label: t("Hidden") },
                { value: "given", label: t("Given") },
                ...(IPV4_GIVEN_ONLY.includes(f) ? [] : [{ value: "ask", label: t("Asked") }]),
              ]}
            />
          </Fragment>
        ))}
      </div>
    </>
  );
}

/**
 * Netz aufteilen: erzeugt die Zeilen einer Netzdokumentation (ein Subnetz
 * bzw. ein Hostbedarf pro Zeile). Die Werte rechnet der Block selbst aus.
 */
function SplitGenerator({ max, onAdd }: { max: number; onAdd: (rows: MathQuestion[]) => void }) {
  const { t } = useTranslation();
  const [base, setBase] = useState("192.168.10.0/24");
  const [mode, setMode] = useState<"subnets" | "hosts">("hosts");
  const [count, setCount] = useState<number | string>(4);
  const [needs, setNeeds] = useState("Verwaltung: 50\nVertrieb: 25\nTechnik: 12\nServer: 5");
  const [ask, setAsk] = useState<Ipv4Field[]>(SPLIT_ASK_DEFAULT);

  const parsedNeeds = needs
    .split(/\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = /^(.*?)[\s:|;,-]*(\d+)\s*(?:hosts?)?$/i.exec(l);
      return m ? { name: m[1].trim(), hosts: Number(m[2]) } : null;
    });
  const n = Math.max(1, Math.min(max, Math.round(Number(count)) || 1));
  const rows: MathQuestion[] =
    mode === "subnets"
      ? Array.from({ length: n }, (_, k) =>
          defaultIpv4Question(base.trim(), {
            text: `${t("Subnet")} ${k + 1}`,
            ipSplit: "subnets",
            ipSplitValue: String(n),
            ipIndex: String(k + 1),
            ipGiven: ["base", "need"],
            ipAsk: ask,
          }),
        )
      : parsedNeeds.every(Boolean) && parsedNeeds.length
        ? parsedNeeds.slice(0, max).map((x, k) =>
            defaultIpv4Question(base.trim(), {
              text: x!.name || `${t("Subnet")} ${k + 1}`,
              ipSplit: "hosts",
              ipSplitValue: parsedNeeds.map((p) => p!.hosts).join("; "),
              ipIndex: String(k + 1),
              ipGiven: ["base", "need"],
              ipAsk: ask,
            }),
          )
        : [];
  const errors = [...new Set(rows.map((r) => ipv4QuestionError(r, {})).filter(Boolean))] as string[];
  const badLines = mode === "hosts" && parsedNeeds.some((p) => !p);

  return (
    <div className={classes.preview}>
      <Text size="sm" fw={600} mb={4}>
        {t("Split network (network documentation)")}
      </Text>
      <Text size="xs" c="dimmed" mb="xs">
        {t("Creates one row per subnet. All values are calculated automatically; choose which columns readers fill in.")}
      </Text>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
        <TextInput
          size="xs"
          label={t("Base network")}
          classNames={{ input: classes.mono }}
          value={base}
          onChange={(e) => setBase(e.currentTarget.value)}
          inputWrapperOrder={["label", "input", "description", "error"]}
          description={t("Placeholders like {b} for random numbers are allowed (add the letter under Random numbers).")}
        />
        <Select
          size="xs"
          label={t("Split")}
          value={mode}
          allowDeselect={false}
          comboboxProps={{ withinPortal: true }}
          onChange={(v) => setMode((v as "subnets" | "hosts") || "hosts")}
          data={[
            { value: "hosts", label: t("By hosts needed (VLSM)") },
            { value: "subnets", label: t("Equal subnets (number)") },
          ]}
        />
      </SimpleGrid>
      {mode === "subnets" ? (
        <NumberInput size="xs" mt="xs" label={t("Number of subnets")} min={1} max={max} value={count} onChange={(v) => setCount(Number(v) || 1)} w={200} />
      ) : (
        <Textarea
          size="xs"
          mt="xs"
          label={t("Hosts needed, one subnet per line")}
          classNames={{ input: classes.mono }}
          autosize
          minRows={3}
          value={needs}
          onChange={(e) => setNeeds(e.currentTarget.value)}
          error={badLines ? t("Each line needs a number of hosts, e.g. Sales: 25") : undefined}
        />
      )}
      <MultiSelect
        size="xs"
        mt="xs"
        label={t("Columns to fill in")}
        comboboxProps={{ withinPortal: true }}
        value={ask}
        onChange={(v) => setAsk(IPV4_FIELDS.filter((f) => v.includes(f)))}
        data={IPV4_FIELDS.filter((f) => !IPV4_GIVEN_ONLY.includes(f)).map((f) => ({ value: f, label: t(ipv4FieldLabel(f)) }))}
      />
      {errors.length > 0 && !/\{/.test(base) && (
        <Text size="xs" c="red" mt={4}>
          {errors.map((e) => t(e)).join(" · ")}
        </Text>
      )}
      <Group justify="flex-end" mt="xs">
        <Button
          size="xs"
          onClick={() => onAdd(rows)}
          disabled={!rows.length || !ask.length || badLines || (errors.length > 0 && !/\{/.test(base))}
        >
          {t("Add {{count}} rows", { count: rows.length })}
        </Button>
      </Group>
    </div>
  );
}
