// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Ein Befehlsblock der Kette: Art, Bedingung, Redstone, Notiz, Befehl und Prüfung. */
import { useEffect, useMemo, useRef, useState } from "react";
import { ActionIcon, Button, Group, Menu, Text, TextInput, Tooltip } from "@mantine/core";
import {
  IconAlertTriangle,
  IconArrowDown,
  IconArrowUp,
  IconCheck,
  IconCircleCheck,
  IconCircleX,
  IconCopy,
  IconDots,
  IconGift,
  IconNote,
  IconPlus,
  IconTextWrap,
  IconTextWrapDisabled,
  IconTrash,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { MC_COMMAND_MAX, mcFlatten, type McBlockKind, type McCommandEntry } from "@docmost/editor-ext";
import { hintText } from "./arg-labels";
import CommandInput, { HighlightedCommand, type CommandInputHandle } from "./command-input";
import type { McData } from "./mc-data";
import { analyzeCommand, type Completion } from "./mc-parser";
import { formatCommand, toGive } from "./mc-tools";
import classes from "./command-block.module.css";

const clsx = (...c: unknown[]) => c.filter(Boolean).join(" ");

export const KIND_LABEL: Record<McBlockKind, string> = { impulse: "Impulse", chain: "Chain", repeat: "Repeat" };
/** So lange nach dem Senden gilt ein Rückfall auf den alten Text als überholt */
const RESEND_MS = 5000;
const KINDS: McBlockKind[] = ["impulse", "chain", "repeat"];

export function useCopy(): [string | null, (text: string, what?: string) => void] {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (text: string, what = "") => {
    navigator.clipboard?.writeText(text).then(
      () => {
        setCopied(what);
        setTimeout(() => setCopied(null), 1500);
      },
      () => undefined,
    );
  };
  return [copied, copy];
}

type Props = {
  entry: McCommandEntry;
  index: number;
  count: number;
  data: McData | null;
  canEdit: boolean;
  autoFocus: boolean;
  onPatch: (patch: Partial<McCommandEntry>) => void;
  onMove: (by: number) => void;
  onAddBelow: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onFieldFocus: (h: CommandInputHandle) => void;
};

export default function CommandEntry(props: Props) {
  const { entry, index, count, data, canEdit, autoFocus, onPatch, onMove, onAddBelow, onDuplicate, onRemove, onFieldFocus } = props;
  const { t } = useTranslation();
  const [local, setLocal] = useState(entry.command);
  const [note, setNote] = useState(entry.note);
  const [showNote, setShowNote] = useState(false);
  const [focused, setFocused] = useState(false);
  const [completion, setCompletion] = useState<Completion | null>(null);
  const [copied, copy] = useCopy();
  const input = useRef<CommandInputHandle>(null);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sent = useRef(entry.command);
  const localRef = useRef(local);
  localRef.current = local;
  const patchRef = useRef(onPatch);
  patchRef.current = onPatch;
  const focusRef = useRef(false);

  // Änderungen anderer übernehmen, solange hier nicht getippt wird
  const before = useRef({ value: entry.command, at: 0 });
  useEffect(() => {
    // Alle Befehle stehen in einem Attribut: Tippt gleichzeitig jemand in einem
    // anderen Befehl, kann dessen Stand unseren überholen. Steht hier wieder
    // genau der Text von vor der letzten Änderung, unseren noch einmal senden.
    if (
      entry.command !== sent.current &&
      entry.command === before.current.value &&
      Date.now() - before.current.at < RESEND_MS
    ) {
      if (!pending.current) {
        sent.current = entry.command;
        pending.current = setTimeout(flush, 100 + Math.random() * 400);
      }
      return;
    }
    if (!focusRef.current && entry.command !== sent.current) {
      sent.current = entry.command;
      setLocal(entry.command);
    }
  }, [entry.command]);
  useEffect(() => setNote(entry.note), [entry.note]);

  const flush = () => {
    if (pending.current) clearTimeout(pending.current);
    pending.current = null;
    if (localRef.current !== sent.current) {
      before.current = { value: sent.current, at: Date.now() };
      sent.current = localRef.current;
      patchRef.current({ command: localRef.current });
    }
  };
  useEffect(
    () => () => {
      if (pending.current) flush();
    },
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const change = (v: string) => {
    setLocal(v);
    localRef.current = v;
    if (pending.current) clearTimeout(pending.current);
    pending.current = setTimeout(flush, 400);
  };
  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const command = canEdit ? local : entry.command;
  const analysis = useMemo(() => (data && command.trim() ? analyzeCommand(command, data) : null), [command, data]);
  const flat = analysis?.text ?? mcFlatten(command);
  const wrapped = command.trim().includes("\n");
  const formatted = useMemo(() => (data && canEdit && !wrapped ? formatCommand(command, data) : ""), [command, data, canEdit, wrapped]);
  const canWrap = formatted.includes("\n");
  const setNow = (v: string) => {
    setLocal(v);
    localRef.current = v;
    flush();
  };

  // Typische Stolperstellen der Kette
  const chainHint = !canEdit
    ? null
    : entry.kind === "chain" && !entry.auto
      ? t("This chain block needs its own redstone signal. Usually chain blocks are set to “Always active”.")
      : entry.kind === "chain" && index === 0
        ? t("A chain block never starts by itself. The first block should be impulse or repeat.")
        : entry.conditional && index === 0
          ? t("“Conditional” looks at the block before it, but this is the first block.")
          : null;

  const hints = focused && completion ? completion.hints : [];
  const label = t(KIND_LABEL[entry.kind]);

  return (
    <div className={clsx(classes.entry, classes[entry.kind], focused && classes.entryFocused)} data-kind={entry.kind}>
      <div className={classes.rail} aria-hidden>
        <span className={clsx(classes.cube, entry.conditional && classes.cubeConditional)}>{index + 1}</span>
        {index < count - 1 && <span className={classes.line} />}
      </div>
      <div className={classes.body}>
        <Group gap={6} wrap="wrap" className={classes.entryHead}>
          {canEdit ? (
            <>
              <Menu withinPortal position="bottom-start" shadow="md">
                <Menu.Target>
                  <button type="button" className={clsx(classes.chip, classes.kindChip)} aria-label={t("Type of command block")}>
                    {label}
                  </button>
                </Menu.Target>
                <Menu.Dropdown>
                  {KINDS.map((k) => (
                    <Menu.Item
                      key={k}
                      leftSection={<span className={clsx(classes.kindDot, classes[k])} />}
                      onClick={() => onPatch({ kind: k, ...(k !== entry.kind ? { auto: k === "chain" } : {}) })}
                    >
                      {t(KIND_LABEL[k])}
                      <Text size="xs" c="dimmed">
                        {k === "impulse"
                          ? t("Runs once when it gets power")
                          : k === "repeat"
                            ? t("Runs 20 times per second")
                            : t("Runs after the block before it")}
                      </Text>
                    </Menu.Item>
                  ))}
                </Menu.Dropdown>
              </Menu>
              <Tooltip label={t("Conditional: only runs if the block before it was successful")} withinPortal multiline w={260}>
                <button
                  type="button"
                  className={clsx(classes.chip, entry.conditional && classes.chipOn)}
                  aria-pressed={entry.conditional}
                  onClick={() => onPatch({ conditional: !entry.conditional })}
                >
                  {entry.conditional ? t("Conditional") : t("Unconditional")}
                </button>
              </Tooltip>
              <Tooltip label={t("Click to switch between “Always active” and “Needs redstone”")} withinPortal multiline w={260}>
                <button
                  type="button"
                  className={clsx(classes.chip, entry.auto && classes.chipOn)}
                  aria-pressed={entry.auto}
                  onClick={() => onPatch({ auto: !entry.auto })}
                >
                  {entry.auto ? t("Always active") : t("Needs redstone")}
                </button>
              </Tooltip>
            </>
          ) : (
            <>
              <span className={clsx(classes.chip, classes.kindChip)}>{label}</span>
              {entry.conditional && <span className={classes.chip}>{t("Conditional")}</span>}
              <span className={classes.chip}>{entry.auto ? t("Always active") : t("Needs redstone")}</span>
            </>
          )}
          {!canEdit && entry.note.trim() && (
            <Text size="sm" c="dimmed" component="span" className={classes.noteText}>
              {entry.note}
            </Text>
          )}
          <Group gap={2} ml="auto" wrap="nowrap">
            {canEdit && (canWrap || wrapped) && (
              <Tooltip label={wrapped ? t("Put on one line") : t("Break into readable lines (the command stays the same)")} withinPortal multiline w={220}>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  size="sm"
                  onClick={() => setNow(wrapped ? mcFlatten(command) : formatted)}
                  aria-label={wrapped ? t("Put on one line") : t("Break into lines")}
                >
                  {wrapped ? <IconTextWrapDisabled size={16} /> : <IconTextWrap size={16} />}
                </ActionIcon>
              </Tooltip>
            )}
            <Tooltip label={copied === "cmd" ? t("Copied") : t("Copy command (one line)")} withinPortal>
              <ActionIcon variant="subtle" color={copied === "cmd" ? "teal" : "gray"} size="sm" disabled={!flat} onClick={() => copy(flat, "cmd")} aria-label={t("Copy command (one line)")}>
                {copied === "cmd" ? <IconCheck size={16} /> : <IconCopy size={16} />}
              </ActionIcon>
            </Tooltip>
            {(canEdit || flat) && (
              <Menu withinPortal position="bottom-end" shadow="md">
                <Menu.Target>
                  <ActionIcon variant="subtle" color="gray" size="sm" aria-label={t("More")}>
                    <IconDots size={16} />
                  </ActionIcon>
                </Menu.Target>
                <Menu.Dropdown>
                  <Menu.Item leftSection={<IconGift size={16} />} disabled={!data || !flat} onClick={() => data && copy(toGive({ ...entry, command }, data), "give")}>
                    {t("Copy /give for this command block")}
                  </Menu.Item>
                  {canEdit && (
                    <>
                      <Menu.Divider />
                      <Menu.Item leftSection={<IconNote size={16} />} onClick={() => setShowNote(true)}>
                        {t("Add note")}
                      </Menu.Item>
                      <Menu.Item leftSection={<IconPlus size={16} />} onClick={onAddBelow}>
                        {t("Insert block below")}
                      </Menu.Item>
                      <Menu.Item leftSection={<IconCopy size={16} />} onClick={() => { flush(); onDuplicate(); }}>
                        {t("Duplicate")}
                      </Menu.Item>
                      <Menu.Item leftSection={<IconArrowUp size={16} />} disabled={index === 0} onClick={() => onMove(-1)}>
                        {t("Move up")}
                      </Menu.Item>
                      <Menu.Item leftSection={<IconArrowDown size={16} />} disabled={index === count - 1} onClick={() => onMove(1)}>
                        {t("Move down")}
                      </Menu.Item>
                      <Menu.Divider />
                      <Menu.Item color="red" leftSection={<IconTrash size={16} />} onClick={onRemove}>
                        {t("Delete")}
                      </Menu.Item>
                    </>
                  )}
                </Menu.Dropdown>
              </Menu>
            )}
          </Group>
        </Group>

        {canEdit && (showNote || !!entry.note) && (
          <TextInput
            size="xs"
            variant="unstyled"
            className={classes.noteInput}
            placeholder={t("What does this block do?")}
            aria-label={t("What does this block do?")}
            value={note}
            autoFocus={showNote && !entry.note}
            maxLength={300}
            onChange={(e) => setNote(e.currentTarget.value)}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            onBlur={() => {
              setShowNote(false);
              if (note !== entry.note) onPatch({ note });
            }}
          />
        )}

        {canEdit ? (
          <CommandInput
            ref={input}
            value={local}
            analysis={analysis}
            data={data}
            onChange={change}
            onCompletion={setCompletion}
            onFocusChange={(f) => {
              focusRef.current = f;
              setFocused(f);
              if (f && input.current) onFieldFocus(input.current);
              if (!f) flush();
            }}
            ariaLabel={t("Command {{n}}", { n: index + 1 })}
            placeholder={t("Enter a command, e.g. give @p diamond")}
          />
        ) : (
          <div className={classes.stack}>
            <pre className={classes.code}>{flat ? <HighlightedCommand value={command} analysis={analysis} /> : <span className={classes.t_text}>–</span>}</pre>
          </div>
        )}

        {canEdit && (
          <div className={classes.status} aria-live="polite">
            {hints.length > 0 && (
              <div className={classes.hints}>
                {hints.slice(0, 4).map((h) => (
                  <span key={h.name + h.p} className={classes.hint}>
                    <b>{`<${h.name}>`}</b> {hintText(t, h)}
                  </span>
                ))}
              </div>
            )}
            {analysis?.issues.map((i, n) => {
              // Beim Tippen ist ein halber Befehl kein Fehler
              const soft = focused && i.level === "error" && i.s >= Math.min(completion?.from ?? Infinity, command.trimEnd().length);
              // Halb getippte ID, zu der es noch Vorschläge gibt: noch nicht warnen
              if (focused && i.level === "warn" && completion?.items.length && i.s >= completion.from) return null;
              return (
                <div key={n} className={clsx(classes.issue, soft ? classes.issueSoft : i.level === "error" ? classes.issueError : classes.issueWarn)}>
                  {i.level === "error" ? <IconCircleX size={15} /> : <IconAlertTriangle size={15} />}
                  <span>{t(i.key, { ...i.params, interpolation: { escapeValue: false } })}</span>
                </div>
              );
            })}
            {analysis && !analysis.issues.length && (
              <div className={clsx(classes.issue, classes.issueOk)}>
                <IconCircleCheck size={15} />
                <span>{t("Command is valid for {{version}}", { version: data!.version })}</span>
              </div>
            )}
            {chainHint && (
              <div className={clsx(classes.issue, classes.issueWarn)}>
                <IconAlertTriangle size={15} />
                <span>{chainHint}</span>
              </div>
            )}
            {flat.length > MC_COMMAND_MAX * 0.9 && (
              <div className={clsx(classes.issue, flat.length > MC_COMMAND_MAX ? classes.issueError : classes.issueWarn)}>
                <IconAlertTriangle size={15} />
                <span>{t("{{n}} of at most {{max}} characters", { n: flat.length, max: MC_COMMAND_MAX })}</span>
              </div>
            )}
          </div>
        )}
        {canEdit && index === count - 1 && (
          <Button size="compact-xs" variant="subtle" color="gray" leftSection={<IconPlus size={14} />} onClick={onAddBelow} className={classes.addButton}>
            {t("Add command block")}
          </Button>
        )}
      </div>
    </div>
  );
}
