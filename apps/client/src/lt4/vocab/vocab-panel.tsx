// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Inhalt eines Vokabeltrainer-Blocks: Übersicht (Karteikasten, Lektionen,
 * Abfrageart, Richtung), Lernrunde (eintippen / auswählen / Karteikarte),
 * Abschluss und Vokabelliste zum Abdecken. Wird von der Web-Version und der
 * LT4-Docs-App genutzt, darum nur relative Importe. Speichern übernimmt der
 * Aufrufer (onRate / onSessionDone / onReset).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Chip,
  Group,
  Progress,
  SegmentedControl,
  Switch,
  Text,
  TextInput,
  Tooltip,
} from "@mantine/core";
import {
  IconArrowRight,
  IconBulb,
  IconCheck,
  IconEye,
  IconEyeOff,
  IconKeyboard,
  IconLanguage,
  IconList,
  IconListCheck,
  IconPlayerPlay,
  IconRefresh,
  IconRotate,
  IconVolume,
  IconX,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  type FlashcardDirection,
  type FlashcardItem,
  type FlashcardProgress,
  type FlashcardProgressEntry,
  type FlashcardRating,
  type VocabAttributes,
  type VocabCheck,
  type VocabMode,
  buildFlashcardSession,
  checkVocabAnswer,
  FLASHCARD_BOXES,
  flashcardStats,
  flashcardToday,
  normalizeVocabEntries,
  normalizeVocabHardDays,
  normalizeVocabIntervals,
  normalizeVocabModes,
  rateFlashcard,
  vocabAcceptedAnswers,
  vocabAutoHint,
  vocabChoices,
  vocabItems,
  vocabLanguageLabel,
  vocabRating,
  vocabSpecialChars,
  vocabUnits,
  vocabUsableEntries,
} from "@docmost/editor-ext";
import { speakText, ttsSupported } from "../read-aloud/speech";
import fcClasses from "../flashcards/flashcards.module.css";
import classes from "./vocab.module.css";

const BOX_COLORS = ["gray", "red", "orange", "yellow", "lime", "green"];

type Phase = "overview" | "study" | "done" | "list";

type Props = {
  deckId: string;
  attrs: VocabAttributes;
  progress: FlashcardProgress;
  /** Lernstand wird gespeichert (sonst nur für diese Runde) */
  persist: boolean;
  canEdit: boolean;
  onRate: (key: string, entry: FlashcardProgressEntry) => void;
  onSessionDone?: () => void;
  onReset?: () => void;
  /** Statuszeile rechts unten (z. B. "Gespeichert") */
  status?: React.ReactNode;
};

type Prefs = { mode?: VocabMode; dir?: FlashcardDirection; units?: string[]; speak?: boolean };

const prefKey = (deckId: string) => `lt4-vocab-pref:${deckId}`;
function readPrefs(deckId: string): Prefs {
  try {
    const v = JSON.parse(localStorage.getItem(prefKey(deckId)) || "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}
function writePrefs(deckId: string, p: Prefs) {
  try {
    localStorage.setItem(prefKey(deckId), JSON.stringify(p));
  } catch {
    /* privates Fenster */
  }
}

function daysBetween(from: string, to: string) {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** Antwortfeld lesbar: "Haus; Gebäude" -> "Haus, Gebäude" */
const pretty = (s: string) => s.split(";").map((x) => x.trim()).filter(Boolean).join(", ");

export default function VocabPanel({
  deckId,
  attrs,
  progress,
  persist,
  canEdit,
  onRate,
  onSessionDone,
  onReset,
  status,
}: Props) {
  const { t, i18n } = useTranslation();
  const english = (i18n.language || "").startsWith("en");
  const entries = useMemo(() => normalizeVocabEntries(attrs.entries), [attrs.entries]);
  const usable = useMemo(() => vocabUsableEntries(entries), [entries]);
  const units = useMemo(() => vocabUnits(entries), [entries]);
  const modes = normalizeVocabModes(attrs.modes);
  const terms = attrs.kind === "terms";
  const tts = ttsSupported();
  const intervals = normalizeVocabIntervals(attrs.intervals);
  /** "Nicht speichern (nur üben)": einfach alle Wörter üben, keine Fächer */
  const practiceOnly = attrs.saveMode === "none";
  /** Fächer anzeigen (bei "Pro Person" abschaltbar, die Wiederholung läuft dann unsichtbar weiter) */
  const showBoxes = !practiceOnly && attrs.useBoxes !== false;
  const schedule = useMemo(
    () => ({ boxes: intervals, hard: normalizeVocabHardDays(attrs.hardDays) }),
    [intervals.join(","), attrs.hardDays],
  );

  const labelA =
    attrs.labelA?.trim() || (terms ? t("Term") : vocabLanguageLabel(attrs.langA, english) || t("Word"));
  const labelB =
    attrs.labelB?.trim() || (terms ? t("Explanation") : vocabLanguageLabel(attrs.langB, english) || t("Meaning"));

  // Wahl der Lernenden (pro Block im Browser gemerkt)
  const [prefs, setPrefs] = useState<Prefs>(() => readPrefs(deckId));
  const updatePrefs = (p: Partial<Prefs>) =>
    setPrefs((cur) => {
      const next = { ...cur, ...p };
      writePrefs(deckId, next);
      return next;
    });
  const mode: VocabMode = prefs.mode && modes.includes(prefs.mode) ? prefs.mode : modes[0];
  const teacherDir = attrs.direction || "both";
  const dir: FlashcardDirection =
    teacherDir === "both" && prefs.dir && ["front", "back", "both"].includes(prefs.dir) ? prefs.dir : teacherDir;
  const selectedUnits = (prefs.units ?? []).filter((u) => units.includes(u));
  const autoSpeak = tts && !!prefs.speak;

  const items = useMemo(() => vocabItems(entries, dir, selectedUnits), [entries, dir, selectedUnits.join("\n")]);
  const today = flashcardToday();
  const [localProgress, setLocalProgress] = useState<FlashcardProgress>({});
  const effective = persist ? progress : localProgress;
  const stats = useMemo(() => flashcardStats(items, effective, today), [items, effective, today]);

  const [phase, setPhase] = useState<Phase>("overview");
  const [practice, setPractice] = useState(false);
  const [roundMode, setRoundMode] = useState<VocabMode>(mode);
  const [queue, setQueue] = useState<FlashcardItem[]>([]);
  const [pos, setPos] = useState(0);
  const [tally, setTally] = useState({ again: 0, hard: 0, good: 0 });
  const [firstSeen, setFirstSeen] = useState<Set<string>>(new Set());
  const [missed, setMissed] = useState<FlashcardItem[]>([]);
  // pro Frage
  const [input, setInput] = useState("");
  const [check, setCheck] = useState<VocabCheck | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [hint, setHint] = useState(false);
  const [cover, setCover] = useState<"none" | "a" | "b">("none");
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);
  const studyRef = useRef<HTMLDivElement>(null);

  const newLimit = attrs.newPerSession > 0 ? attrs.newPerSession : undefined;
  const sessionSize = useMemo(
    () => buildFlashcardSession(items, effective, { today, maxNew: newLimit, seed: deckId }).length,
    [items, effective, today, newLimit, deckId],
  );

  const current = phase === "study" ? queue[pos] : null;
  const currentEntry = current ? effective[current.key] : null;
  const promptText = current ? (current.reverse ? current.card.back : current.card.front) : "";
  const answerText = current ? (current.reverse ? current.card.front : current.card.back) : "";
  const promptLang = current ? (current.reverse ? attrs.langB : attrs.langA) : "";
  const answerLang = current ? (current.reverse ? attrs.langA : attrs.langB) : "";
  const entryOf = (item: FlashcardItem | null) => (item ? entries.find((e) => e.id === item.card.id) : undefined);
  const currentVocab = entryOf(current);

  const choices = useMemo(
    () => (current && roundMode === "choice" ? vocabChoices(current, entries, `${deckId}:${current.key}:${pos}`) : []),
    [current?.key, pos, roundMode, entries],
  );

  // Liste wurde bearbeitet: laufende Runde beenden, wenn Wörter fehlen
  useEffect(() => {
    if (phase !== "study") return;
    const keys = new Set(vocabItems(entries, "both").map((i) => i.key));
    if (queue.some((q) => !keys.has(q.key))) setPhase("overview");
  }, [entries]);

  // Fokus + automatisch vorlesen bei jeder neuen Frage
  useEffect(() => {
    if (phase !== "study" || !current) return;
    if (roundMode === "type") inputRef.current?.focus({ preventScroll: true });
    else studyRef.current?.focus({ preventScroll: true });
    if (autoSpeak && promptLang && promptLang !== "la") speak(promptText, promptLang);
  }, [phase, pos, current?.key]);

  const speak = (text: string, lang: string) => {
    if (!tts || !text) return;
    speakText(pretty(text), { lang: lang || undefined, source: `vocab:${deckId}` });
  };

  const formatDay = (day: string) => {
    const diff = daysBetween(today, day);
    if (diff <= 0) return t("today");
    if (diff === 1) return t("tomorrow");
    if (diff < 7) return t("in {{count}} days", { count: diff });
    const [y, m, d] = day.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(i18n.language || "de-DE", {
      day: "2-digit",
      month: "2-digit",
      year: diff > 300 ? "numeric" : undefined,
    });
  };

  const resetQuestion = () => {
    setInput("");
    setCheck(null);
    setPicked(null);
    setFlipped(false);
    setHint(false);
  };

  const start = (all: boolean, list?: FlashcardItem[]) => {
    const q =
      list ??
      buildFlashcardSession(items, effective, {
        today,
        all,
        shuffle: all ? true : !!attrs.shuffle,
        maxNew: all ? undefined : newLimit,
        seed: `${deckId}:${Date.now()}`,
      });
    if (!q.length) return;
    setPractice(all);
    setRoundMode(mode);
    setQueue(q);
    setPos(0);
    setTally({ again: 0, hard: 0, good: 0 });
    setFirstSeen(new Set());
    setMissed([]);
    resetQuestion();
    setPhase("study");
  };

  /** Bewertung übernehmen und zur nächsten Frage. */
  const commit = (rating: FlashcardRating) => {
    if (!current) return;
    const first = !firstSeen.has(current.key);
    if (first) {
      setFirstSeen((s) => new Set(s).add(current.key));
      setTally((v) => ({ ...v, [rating]: v[rating] + 1 }));
      if (rating !== "good") setMissed((m) => [...m, current]);
    }
    if (!practice) {
      const entry = rateFlashcard(currentEntry, rating, today, new Date(), schedule);
      if (persist) onRate(current.key, entry);
      else setLocalProgress((p) => ({ ...p, [current.key]: entry }));
    }
    let next = queue;
    if (rating === "again") {
      // nach ein paar anderen Wörtern noch einmal
      next = [...queue];
      next.splice(Math.min(next.length, pos + 4), 0, current);
      setQueue(next);
    }
    resetQuestion();
    if (pos + 1 >= next.length) {
      setPhase("done");
      if (!practice && persist) onSessionDone?.();
    } else {
      setPos(pos + 1);
    }
  };

  const submitTyped = (giveUp = false) => {
    if (!current || check) return;
    if (giveUp) setInput("");
    const res = input.trim() && !giveUp
      ? checkVocabAnswer(input, answerText, {
          ignoreCase: attrs.ignoreCase ?? true,
          accents: attrs.accents || "almost",
          typos: attrs.typos ?? true,
        })
      : { result: "wrong" as const, match: vocabAcceptedAnswers(answerText)[0] ?? answerText };
    // mit Tipp höchstens "fast richtig"
    const final: VocabCheck = hint && res.result === "correct" ? { ...res, result: "almost" } : res;
    setCheck(final);
    if (autoSpeak && answerLang && answerLang !== "la") speak(answerText, answerLang);
    setTimeout(() => studyRef.current?.focus({ preventScroll: true }), 0);
  };

  const pick = (value: string) => {
    if (!current || picked) return;
    setPicked(value);
    if (autoSpeak && answerLang && answerLang !== "la") speak(answerText, answerLang);
  };

  const choiceRight = picked != null && picked === answerText.trim();

  const insertChar = (ch: string) => {
    const el = inputRef.current;
    if (!el) {
      setInput((v) => v + ch);
      return;
    }
    const s = el.selectionStart ?? input.length;
    const e = el.selectionEnd ?? input.length;
    const next = input.slice(0, s) + ch + input.slice(e);
    setInput(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + ch.length, s + ch.length);
    });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (phase !== "study" || !current) return;
    if (e.key === "Escape") {
      e.preventDefault();
      setPhase("overview");
      return;
    }
    const inInput = (e.target as HTMLElement).tagName === "INPUT";
    if (roundMode === "type") {
      if (e.key === "Enter") {
        e.preventDefault();
        if (!check) submitTyped();
        else commit(vocabRating(check.result));
      }
      return;
    }
    if (inInput) return;
    if (roundMode === "choice") {
      if (!picked && /^[1-4]$/.test(e.key) && choices[Number(e.key) - 1] != null) {
        e.preventDefault();
        pick(choices[Number(e.key) - 1]);
      } else if (picked && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        commit(choiceRight ? "good" : "again");
      }
      return;
    }
    // Karteikarte
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      setFlipped((f) => !f);
    } else if (flipped && (e.key === "1" || e.key === "2" || e.key === "3")) {
      e.preventDefault();
      commit(e.key === "1" ? "again" : e.key === "2" ? "hard" : "good");
    }
  };

  const boxLabel = (b: number) => (b === 0 ? t("New") : t("Box {{n}}", { n: b }));
  const modeLabel = (m: VocabMode) =>
    m === "type" ? t("Type in") : m === "choice" ? t("Choose") : t("Flip cards");
  const modeIcon = (m: VocabMode) =>
    m === "type" ? <IconKeyboard size={14} /> : m === "choice" ? <IconListCheck size={14} /> : <IconRotate size={14} />;

  const speakButton = (text: string, lang: string, size = 18) =>
    tts && lang && lang !== "la" ? (
      <Tooltip label={t("Listen")} withArrow>
        <ActionIcon
          variant="subtle"
          color="gray"
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            speak(text, lang);
          }}
          aria-label={t("Listen")}
        >
          <IconVolume size={size} />
        </ActionIcon>
      </Tooltip>
    ) : null;

  if (!usable.length) {
    return (
      <Text size="sm" c="dimmed" mt="sm">
        {canEdit
          ? t("No words yet. Click the pencil to add words, or paste a whole list.")
          : t("This word list is still empty.")}
      </Text>
    );
  }

  // ------------------------------------------------------------ Lernrunde
  if (phase === "study" && current) {
    const remaining = queue.length - pos;
    const long = promptText.length > 80;
    const accepted = vocabAcceptedAnswers(answerText);
    const autoHint = currentVocab?.hint?.trim() || vocabAutoHint(answerText);
    const example = currentVocab?.example?.trim();
    const chars = vocabSpecialChars(answerLang);
    const answered = !!check || !!picked || flipped;

    const feedback = () => {
      if (roundMode === "type" && check) {
        const cls =
          check.result === "correct"
            ? classes.feedbackCorrect
            : check.result === "almost"
              ? classes.feedbackAlmost
              : classes.feedbackWrong;
        const head =
          check.result === "correct"
            ? t("Correct!")
            : check.result === "almost"
              ? check.reason === "accent"
                ? t("Almost: check the accents.")
                : check.reason === "case"
                  ? t("Almost: check upper and lower case.")
                  : hint
                    ? t("Correct, but with a hint.")
                    : t("Almost: small typo.")
              : input.trim()
                ? t("Not quite.")
                : t("Here is the answer.");
        return (
          <div className={`${classes.feedback} ${cls}`}>
            <Group justify="space-between" wrap="nowrap" gap="xs">
              <Text fw={600} size="sm">
                {head}
              </Text>
              {speakButton(answerText, answerLang, 16)}
            </Group>
            {check.result !== "correct" && (
              <Text size="sm" mt={2}>
                {t("Correct answer:")} <b>{check.match}</b>
              </Text>
            )}
            {accepted.length > 1 && (
              <Text size="xs" c="dimmed" mt={2}>
                {t("Also correct:")} {accepted.filter((a) => a !== check.match).join(", ")}
              </Text>
            )}
            {example && <div className={classes.example}>{example}</div>}
          </div>
        );
      }
      if (roundMode === "choice" && picked) {
        return (
          <div className={`${classes.feedback} ${choiceRight ? classes.feedbackCorrect : classes.feedbackWrong}`}>
            <Text fw={600} size="sm">
              {choiceRight ? t("Correct!") : t("Not quite.")}
            </Text>
            {!choiceRight && (
              <Text size="sm" mt={2}>
                {t("Correct answer:")} <b>{pretty(answerText)}</b>
              </Text>
            )}
            {example && <div className={classes.example}>{example}</div>}
          </div>
        );
      }
      return null;
    };

    return (
      <div ref={studyRef} className={fcClasses.study} tabIndex={0} onKeyDown={onKeyDown} data-vocab-interactive>
        <Group justify="space-between" mt="sm" gap="xs">
          <Group gap="xs" wrap="nowrap">
            {showBoxes && (
              <Badge variant="light" color={BOX_COLORS[currentEntry?.b ?? 0]} tt="none" radius="sm">
                {boxLabel(currentEntry?.b ?? 0)}
              </Badge>
            )}
            {currentVocab?.unit && (
              <Badge variant="outline" color="gray" tt="none" radius="sm">
                {currentVocab.unit}
              </Badge>
            )}
            {practice && !practiceOnly && (
              <Badge variant="outline" color="gray" tt="none" radius="sm">
                {t("Free practice")}
              </Badge>
            )}
          </Group>
          <Group gap="xs" wrap="nowrap">
            <Text size="sm" c="dimmed" style={{ whiteSpace: "nowrap" }}>
              {t("{{count}} left", { count: remaining })}
            </Text>
            <Button size="compact-xs" variant="subtle" color="gray" leftSection={<IconX size={14} />} onClick={() => setPhase("overview")}>
              {t("End round")}
            </Button>
          </Group>
        </Group>
        <Progress mt={6} size="sm" radius="xl" value={queue.length ? (pos / queue.length) * 100 : 0} transitionDuration={200} />

        {roundMode === "cards" ? (
          <>
            <div className={fcClasses.stage}>
              <div
                className={`${fcClasses.card} ${flipped ? fcClasses.flipped : ""}`}
                onClick={() => setFlipped((f) => !f)}
                role="button"
                aria-label={flipped ? t("Show front") : t("Turn card")}
              >
                <div className={fcClasses.face}>
                  <span className={fcClasses.faceLabel}>{current.reverse ? labelB : labelA}</span>
                  <span className={classes.promptSpeak}>{speakButton(promptText, promptLang)}</span>
                  <div className={`${fcClasses.faceText} ${long ? fcClasses.long : ""}`}>{promptText}</div>
                  <span className={fcClasses.faceHint}>{t("Click or press space to turn")}</span>
                </div>
                <div className={`${fcClasses.face} ${fcClasses.faceBack}`}>
                  <span className={fcClasses.faceLabel}>{current.reverse ? labelA : labelB}</span>
                  <span className={classes.promptSpeak}>{speakButton(answerText, answerLang)}</span>
                  <div className={`${fcClasses.faceText} ${answerText.length > 80 ? fcClasses.long : ""}`}>
                    {pretty(answerText)}
                  </div>
                  {example && <div className={classes.example}>{example}</div>}
                </div>
              </div>
            </div>
            {!flipped ? (
              <Group justify="center" mt="md">
                <Button leftSection={<IconRotate size={16} />} onClick={() => setFlipped(true)}>
                  {t("Turn card")}
                </Button>
              </Group>
            ) : (
              <div className={fcClasses.rateButtons}>
                {(
                  [
                    ["again", "red", t("Didn't know"), "1"],
                    ["hard", "yellow", t("Unsure"), "2"],
                    ["good", "green", t("Knew it"), "3"],
                  ] as [FlashcardRating, string, string, string][]
                ).map(([rating, color, label, key]) => (
                  <button
                    key={rating}
                    type="button"
                    className={fcClasses.rateButton}
                    style={{
                      ["--rate-color" as any]: `var(--mantine-color-${color}-light-color)`,
                      ["--rate-bg" as any]: `var(--mantine-color-${color}-light)`,
                      ["--rate-hover" as any]: `var(--mantine-color-${color}-light-hover)`,
                    }}
                    onClick={() => commit(rating)}
                  >
                    <span className={fcClasses.rateLabel}>
                      {label}
                      <span className={fcClasses.kbd}>{key}</span>
                    </span>
                    <span className={fcClasses.rateWhen}>
                      {practice || rating === "again"
                        ? rating === "again"
                          ? t("again now")
                          : "–"
                        : formatDay(rateFlashcard(currentEntry, rating, today, new Date(), schedule).d)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <div className={classes.prompt}>
              <span className={classes.promptLabel}>{current.reverse ? labelB : labelA}</span>
              <span className={classes.promptSpeak}>{speakButton(promptText, promptLang)}</span>
              <div className={`${classes.promptText} ${long ? classes.long : ""}`}>{promptText}</div>
              {roundMode === "type" && hint && !check && <div className={classes.hint}>{autoHint}</div>}
            </div>

            {roundMode === "type" && (
              <div className={classes.answerArea}>
                <TextInput
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.currentTarget.value)}
                  onKeyDown={onKeyDown}
                  readOnly={!!check}
                  placeholder={t("Type the answer in {{lang}}", { lang: current.reverse ? labelA : labelB })}
                  aria-label={current.reverse ? labelA : labelB}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  lang={answerLang || undefined}
                  size="md"
                />
                {!check && chars.length > 0 && (
                  <div className={classes.chars}>
                    {chars.map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        className={classes.char}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => insertChar(ch)}
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                )}
                {feedback()}
                <Group justify="space-between" mt="sm">
                  {!check ? (
                    <>
                      <Group gap={4}>
                        <Button
                          size="xs"
                          variant="subtle"
                          color="gray"
                          leftSection={<IconBulb size={14} />}
                          disabled={hint}
                          onClick={() => {
                            setHint(true);
                            inputRef.current?.focus();
                          }}
                        >
                          {t("Hint")}
                        </Button>
                        <Button size="xs" variant="subtle" color="gray" onClick={() => submitTyped(true)}>
                          {t("I don't know")}
                        </Button>
                      </Group>
                      <Button size="xs" leftSection={<IconCheck size={14} />} onClick={() => submitTyped()} disabled={!input.trim()}>
                        {t("Check")}
                      </Button>
                    </>
                  ) : (
                    <>
                      {check.result !== "correct" && input.trim() ? (
                        <Tooltip label={t("Counts as known, e.g. for a synonym that is not on the list.")} withArrow multiline w={240}>
                          <Button size="xs" variant="subtle" color="gray" onClick={() => commit("good")}>
                            {t("I was right")}
                          </Button>
                        </Tooltip>
                      ) : (
                        <span />
                      )}
                      <Button size="xs" rightSection={<IconArrowRight size={14} />} onClick={() => commit(vocabRating(check.result))}>
                        {t("Next")}
                      </Button>
                    </>
                  )}
                </Group>
              </div>
            )}

            {roundMode === "choice" && (
              <>
                <div className={classes.choices}>
                  {choices.map((c, i) => {
                    const right = c === answerText.trim();
                    const cls = picked
                      ? right
                        ? classes.choiceRight
                        : c === picked
                          ? classes.choiceWrong
                          : ""
                      : "";
                    return (
                      <button key={`${i}-${c}`} type="button" className={`${classes.choice} ${cls}`} disabled={!!picked} onClick={() => pick(c)}>
                        <span className={classes.choiceKey}>{i + 1}</span>
                        <span>{pretty(c)}</span>
                      </button>
                    );
                  })}
                </div>
                <Box className={classes.answerArea}>
                  {feedback()}
                  {picked && (
                    <Group justify="flex-end" mt="sm">
                      <Button size="xs" rightSection={<IconArrowRight size={14} />} onClick={() => commit(choiceRight ? "good" : "again")}>
                        {t("Next")}
                      </Button>
                    </Group>
                  )}
                </Box>
              </>
            )}
          </>
        )}
        {!answered && roundMode !== "cards" && (
          <Text size="xs" c="dimmed" ta="center" mt="xs">
            {roundMode === "type" ? t("Enter checks the answer, Enter again goes on.") : t("Keys 1–4 choose, Enter goes on.")}
          </Text>
        )}
      </div>
    );
  }

  // ------------------------------------------------------------ Abschluss
  if (phase === "done") {
    const total = tally.again + tally.hard + tally.good;
    return (
      <div className={fcClasses.done} data-vocab-interactive>
        <IconCheck size={36} color="var(--mantine-color-green-6)" />
        <Text fw={700} size="lg" mt={4}>
          {practice ? t("Practice finished!") : t("Round finished!")}
        </Text>
        <Text size="sm" c="dimmed" mt={4}>
          {t("{{count}} words", { count: total })} · {t("{{n}} right", { n: tally.good })} · {t("{{n}} almost", { n: tally.hard })} ·{" "}
          {t("{{n}} wrong", { n: tally.again })}
        </Text>
        {!practice && (
          <Text size="sm" mt={6}>
            {sessionSize > 0
              ? t("{{count}} more words are waiting.", { count: sessionSize })
              : stats.nextDue
                ? t("Next review: {{when}}", { when: formatDay(stats.nextDue) })
                : null}
          </Text>
        )}
        {missed.length > 0 && (
          <Box className={classes.wrongList}>
            <Text size="sm" fw={600} mb={4}>
              {t("Practise these again:")}
            </Text>
            {missed.slice(0, 12).map((m) => (
              <Text size="sm" key={m.key}>
                {m.reverse ? m.card.back : m.card.front} – <b>{pretty(m.reverse ? m.card.front : m.card.back)}</b>
              </Text>
            ))}
            {missed.length > 12 && (
              <Text size="xs" c="dimmed">
                {t("and {{count}} more", { count: missed.length - 12 })}
              </Text>
            )}
          </Box>
        )}
        <Group justify="center" mt="md" gap="xs">
          <Button variant="default" size="xs" onClick={() => setPhase("overview")}>
            {t("Back to overview")}
          </Button>
          {missed.length > 0 && (
            <Tooltip label={t("Only the words you missed, does not change your progress.")} withArrow>
              <Button size="xs" variant="light" leftSection={<IconRefresh size={14} />} onClick={() => start(true, [...missed])}>
                {t("Practise missed words")}
              </Button>
            </Tooltip>
          )}
          {practiceOnly && (
            <Button size="xs" leftSection={<IconPlayerPlay size={14} />} onClick={() => start(true)}>
              {t("Practice again")}
            </Button>
          )}
          {!practice && sessionSize > 0 && (
            <Button size="xs" leftSection={<IconPlayerPlay size={14} />} onClick={() => start(false)}>
              {t("Continue learning")}
            </Button>
          )}
        </Group>
      </div>
    );
  }

  // ------------------------------------------------------------ Übersicht / Liste
  const maxBox = Math.max(1, ...stats.boxes);
  const listItems = vocabUsableEntries(entries).filter((e) => !selectedUnits.length || selectedUnits.includes(e.unit));
  const unitChips = (
    <>
      {units.length > 1 && (
        <div className={classes.units}>
          <Chip size="xs" checked={!selectedUnits.length} onChange={() => updatePrefs({ units: [] })} variant="light">
            {t("All units / lessons")}
          </Chip>
          {units.map((u) => (
            <Chip
              key={u}
              size="xs"
              variant="light"
              checked={selectedUnits.includes(u)}
              onChange={(on) =>
                updatePrefs({ units: on ? [...selectedUnits, u] : selectedUnits.filter((x) => x !== u) })
              }
            >
              {u}
            </Chip>
          ))}
        </div>
      )}

    </>
  );

  const wordList = (listOnly: boolean, noBox = listOnly) => {
    let lastUnit = "";
    return (
        <>
          {!listOnly && (
          <Group gap="xs" mt="sm">
            <Text size="xs" c="dimmed">
              {t("Cover to test yourself:")}
            </Text>
            <SegmentedControl
              size="xs"
              value={cover}
              onChange={(v) => {
                setCover(v as any);
                setRevealed(new Set());
              }}
              data={[
                { value: "none", label: t("Nothing") },
                { value: "a", label: labelA },
                { value: "b", label: labelB },
              ]}
            />
          </Group>
          )}
          <div className={`${classes.list} ${listOnly ? classes.listFull : ""}`}>
            <div className={`${classes.listHead} ${noBox ? classes.noBox : ""}`}>
              <span />
              <span>{labelA}</span>
              <span>{labelB}</span>
              {!noBox && <span>{t("Box")}</span>}
            </div>
            {listItems.map((e, i) => {
              const b = Math.max(effective[e.id]?.b ?? 0, effective[`${e.id}~r`]?.b ?? 0);
              const head =
                e.unit && e.unit !== lastUnit && units.length > 0 ? (
                  <div className={classes.listUnit} key={`u-${e.id}`}>
                    {e.unit}
                  </div>
                ) : null;
              lastUnit = e.unit;
              const coveredA = cover === "a" && !revealed.has(e.id);
              const coveredB = cover === "b" && !revealed.has(e.id);
              const reveal = () => setRevealed((s) => new Set(s).add(e.id));
              return [
                head,
                <div className={`${classes.listRow} ${noBox ? classes.noBox : ""}`} key={e.id}>
                  <Text size="xs" c="dimmed" ta="right">
                    {i + 1}.
                  </Text>
                  <span className={`${classes.cell} ${coveredA ? classes.covered : ""}`} onClick={coveredA ? reveal : undefined}>
                    <b>{e.term}</b>
                    {speakButton(e.term, attrs.langA, 14)}
                  </span>
                  <span className={`${classes.cell} ${coveredB ? classes.covered : ""}`} onClick={coveredB ? reveal : undefined}>
                    <span>
                      {pretty(e.answer)}
                      {listOnly && e.example && <span className={classes.listExample}>{e.example}</span>}
                    </span>
                    {speakButton(e.answer, attrs.langB, 14)}
                  </span>
                  {!noBox && (
                    <Badge size="sm" variant="light" color={BOX_COLORS[b]} tt="none" radius="sm">
                      {boxLabel(b)}
                    </Badge>
                  )}
                </div>,
              ];
            })}
          </div>
          {cover !== "none" && (
            <Group gap={6} mt={6}>
              <Button size="compact-xs" variant="subtle" color="gray" leftSection={<IconEye size={14} />} onClick={() => setRevealed(new Set(listItems.map((e) => e.id)))}>
                {t("Reveal all")}
              </Button>
              <Button size="compact-xs" variant="subtle" color="gray" leftSection={<IconEyeOff size={14} />} onClick={() => setRevealed(new Set())}>
                {t("Cover all")}
              </Button>
            </Group>
          )}
        </>
    );
  };

  // Nur Wortliste: kein Lernen, kein Lernstand
  if (attrs.saveMode === "list") {
    return (
      <Box data-vocab-interactive>
        {unitChips}
        {wordList(true)}
      </Box>
    );
  }

  return (
    <Box data-vocab-interactive>
      {/* Einstellungen der Lernenden */}
      <div className={classes.settingsRow}>
        {modes.length > 1 && (
          <SegmentedControl
            size="xs"
            value={mode}
            onChange={(v) => updatePrefs({ mode: v as VocabMode })}
            data={modes.map((m) => ({
              value: m,
              label: (
                <Group gap={4} wrap="nowrap" justify="center">
                  {modeIcon(m)}
                  <span>{modeLabel(m)}</span>
                </Group>
              ),
            }))}
          />
        )}
        {teacherDir === "both" ? (
          <SegmentedControl
            size="xs"
            value={dir}
            onChange={(v) => updatePrefs({ dir: v as FlashcardDirection })}
            data={[
              { value: "front", label: `${labelA} → ${labelB}` },
              { value: "back", label: `${labelB} → ${labelA}` },
              { value: "both", label: t("Both") },
            ]}
          />
        ) : (
          <Group gap={4}>
            <IconLanguage size={16} color="var(--mantine-color-dimmed)" />
            <Text size="sm" c="dimmed">
              {teacherDir === "front" ? `${labelA} → ${labelB}` : `${labelB} → ${labelA}`}
            </Text>
          </Group>
        )}
        {tts && (
          <Switch
            size="xs"
            label={t("Read aloud automatically")}
            checked={autoSpeak}
            onChange={(e) => updatePrefs({ speak: e.currentTarget.checked })}
          />
        )}
      </div>

      {unitChips}

      {!practiceOnly && (
        <>
      {showBoxes && (
      <div className={fcClasses.boxes}>
        {stats.boxes.map((count, b) => (
          <Tooltip
            key={b}
            withArrow
            label={
              b === 0
                ? t("Not learned yet")
                : b === FLASHCARD_BOXES
                  ? t("Box {{n}}: learned, again after {{days}} days", { n: b, days: intervals[b - 1] })
                  : t("Box {{n}}: again after {{days}} days", { n: b, days: intervals[b - 1] })
            }
          >
            <div className={fcClasses.box}>
              <span className={fcClasses.boxCount}>{count}</span>
              <span className={fcClasses.boxLabel}>{boxLabel(b)}</span>
              <div className={fcClasses.boxBar}>
                <div className={fcClasses.boxBarFill} style={{ width: `${(count / maxBox) * 100}%`, background: `var(--mantine-color-${BOX_COLORS[b]}-6)` }} />
              </div>
            </div>
          </Tooltip>
        ))}
      </div>
      )}

      <Group justify="space-between" mt="sm" gap="xs">
        <Text size="sm">
          {sessionSize > 0 ? (
            <>
              <b>{t("{{count}} words to learn today", { count: sessionSize })}</b>
              {stats.due > 0 && stats.fresh > 0 && (
                <Text span c="dimmed" size="sm">
                  {" "}
                  ({t("{{due}} due, {{fresh}} new", { due: stats.due, fresh: Math.max(0, sessionSize - stats.due) })})
                </Text>
              )}
            </>
          ) : (
            <>
              <b>{t("All done for today!")}</b>{" "}
              {stats.nextDue && (
                <Text span c="dimmed" size="sm">
                  {t("Next review: {{when}}", { when: formatDay(stats.nextDue) })}
                </Text>
              )}
            </>
          )}
        </Text>
        <Text size="sm" c="dimmed">
          {t("{{percent}} % learned", { percent: stats.percent })}
        </Text>
      </Group>
      <Progress.Root size="sm" radius="xl" mt={6}>
        {stats.boxes.map((count, b) =>
          b === 0 || !count ? null : <Progress.Section key={b} value={(count / stats.total) * 100} color={BOX_COLORS[b]} />,
        )}
      </Progress.Root>
        </>
      )}

      <Group justify="space-between" mt="md" pt="sm" style={{ borderTop: "1px solid var(--mantine-color-default-border)" }}>
        <Group gap="xs">
          {!practiceOnly ? (
            <Button size="xs" leftSection={<IconPlayerPlay size={14} />} disabled={sessionSize === 0} onClick={() => start(false)}>
              {t("Start learning")}
            </Button>
          ) : (
            <Button size="xs" leftSection={<IconPlayerPlay size={14} />} disabled={!items.length} onClick={() => start(true)}>
              {t("Start learning")}
            </Button>
          )}
          {!practiceOnly && (
          <Tooltip label={t("All words in random order. Does not change your progress.")} withArrow>
            <Button size="xs" variant="default" leftSection={modeIcon(mode)} onClick={() => start(true)} disabled={!items.length}>
              {t("Practise all words")}
            </Button>
          </Tooltip>
          )}
          <Button
            size="xs"
            variant={phase === "list" ? "light" : "subtle"}
            color="gray"
            leftSection={<IconList size={14} />}
            onClick={() => setPhase(phase === "list" ? "overview" : "list")}
          >
            {phase === "list" ? t("Hide word list") : t("Word list")}
          </Button>
          {!practiceOnly && onReset && stats.total - stats.fresh > 0 && (
            <Button
              size="xs"
              variant="subtle"
              color="gray"
              leftSection={<IconRefresh size={14} />}
              onClick={() => (persist ? onReset() : setLocalProgress({}))}
            >
              {t("Reset progress")}
            </Button>
          )}
        </Group>
        <Text size="xs" c="dimmed">
          {status}
        </Text>
      </Group>

      {phase === "list" && wordList(false, !showBoxes)}
    </Box>
  );
}
