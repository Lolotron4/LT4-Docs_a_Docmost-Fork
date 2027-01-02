// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Bearbeiten des Steckbriefs direkt in den Karten. */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  ActionIcon, Button, Divider, Group, Menu, Popover, ScrollArea, SegmentedControl, Stack, Text, Textarea, TextInput, Tooltip,
} from "@mantine/core";
import {
  IconArrowBackUp, IconArrowDown, IconArrowLeft, IconArrowRight, IconArrowUp, IconArrowsDiff, IconCalendarCheck,
  IconClipboardText, IconCopy, IconDots, IconGripVertical, IconHeading, IconId, IconLayoutColumns, IconLayoutRows, IconPlus, IconTemplate, IconTrash, IconX,
} from "@tabler/icons-react";
import { useClipboard } from "../../hooks/use-clipboard";
import { useTranslation } from "react-i18next";
import {
  cloneFactCard,
  createFactCard,
  createFactRow,
  createFactSection,
  factCardToPlainText,
  factHref,
  factSectionRows,
  factSheetToPlainText,
  FACT_LABEL_MAX,
  FACT_MAX_BESIDE,
  FACT_MAX_CARDS,
  FACT_MAX_COLUMNS,
  FACT_MAX_ROWS,
  FACT_MAX_SECTIONS,
  FACT_VALUE_MAX,
  insertFactSection,
  isFactRowFilled,
  moveFactCard,
  moveFactRow,
  moveFactSection,
  removeFactSection,
  setFactBaselineValue,
  viewFactCards,
  type FactCard,
  type FactContent,
  type FactRow,
  type FactRowView,
  type FactSection,
} from "@docmost/editor-ext";
import { FACT_ICONS } from "./fact-icons";
import { clsx, FactIcon, gridStyle, rowStyle } from "./fact-read";
import { factTemplates, type FactTemplate } from "./fact-templates";
import { useDraft } from "./use-draft";
import { useFactDrag } from "./use-fact-drag";
import classes from "./fact-sheet.module.css";

const UNDO_MS = 10_000;

interface FieldProps {
  value: string;
  onCommit: (v: string) => void;
  label: string;
  placeholder?: string;
  className?: string;
  max: number;
  /** Zum Anspringen per Tastatur: "zeile:label" oder "zeile:value" */
  field?: string;
  onEnter?: () => void;
  onEmptyBackspace?: () => void;
  multiline?: boolean;
}

function Field({ value, onCommit, label, placeholder, className, max, field, onEnter, onEmptyBackspace, multiline }: FieldProps) {
  const draft = useDraft(value, onCommit);
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter" && !(multiline && e.shiftKey)) {
      e.preventDefault();
      draft.flush();
      if (onEnter) onEnter();
      else e.currentTarget.blur();
    } else if (e.key === "Backspace" && !draft.local && onEmptyBackspace) {
      e.preventDefault();
      onEmptyBackspace();
    }
  };
  const common = {
    variant: "unstyled" as const,
    value: draft.local,
    maxLength: max,
    placeholder,
    "aria-label": label,
    "data-fact-field": field,
    onFocus: draft.onFocus,
    onBlur: draft.onBlur,
    onKeyDown,
  };
  const input = clsx(classes.field, className);
  return multiline ? (
    <Textarea {...common} autosize minRows={1} classNames={{ input }} onChange={(e) => draft.change(e.currentTarget.value)} />
  ) : (
    <TextInput {...common} classNames={{ input }} onChange={(e) => draft.change(e.currentTarget.value)} />
  );
}

function IconPicker({ value, onPick }: { value: string; onPick: (key: string) => void }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const icons = FACT_ICONS.filter(([key, , words]) => !q || key.includes(q) || words.includes(q));
  return (
    <div>
      <TextInput
        size="xs"
        label={t("Icon")}
        placeholder={t("Search")}
        value={query}
        onChange={(e) => setQuery(e.currentTarget.value)}
        rightSection={
          value ? (
            <Tooltip label={t("Remove icon")} withinPortal>
              <ActionIcon size="sm" variant="subtle" color="gray" onClick={() => onPick("")} aria-label={t("Remove icon")}>
                <IconX size={14} />
              </ActionIcon>
            </Tooltip>
          ) : null
        }
      />
      <ScrollArea.Autosize mah={132} mt={6} type="auto">
        <div className={classes.iconGrid}>
          {icons.map(([key, Icon, words]) => (
            <ActionIcon
              key={key}
              variant={key === value ? "filled" : "subtle"}
              color={key === value ? undefined : "gray"}
              onClick={() => onPick(key === value ? "" : key)}
              aria-label={words.split(" ")[0]}
              aria-pressed={key === value}
              title={words.split(" ")[0]}
            >
              <Icon size={18} />
            </ActionIcon>
          ))}
        </div>
        {!icons.length && (
          <Text size="xs" c="dimmed">
            {t("No icon found")}
          </Text>
        )}
      </ScrollArea.Autosize>
    </div>
  );
}

function Act({ label, icon, onClick, disabled, danger }: {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <Tooltip label={label} withinPortal>
      <ActionIcon variant="subtle" color={danger ? "red" : "gray"} onClick={onClick} disabled={disabled} aria-label={label}>
        {icon}
      </ActionIcon>
    </Tooltip>
  );
}

function LinkField({ row, onPatch }: { row: FactRow; onPatch: (p: Partial<FactRow>) => void }) {
  const { t } = useTranslation();
  const draft = useDraft(row.link, (link) => onPatch({ link }));
  return (
    <TextInput
      size="xs"
      label={t("Link")}
      placeholder="https://"
      value={draft.local}
      maxLength={FACT_VALUE_MAX}
      error={draft.local.trim() && !factHref(draft.local) ? t("This is not a valid link") : undefined}
      onChange={(e) => draft.change(e.currentTarget.value)}
      onFocus={draft.onFocus}
      onBlur={draft.onBlur}
    />
  );
}

function OldValueField({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const { t } = useTranslation();
  const draft = useDraft(value, onCommit);
  return (
    <TextInput
      size="xs"
      label={t("Previous value")}
      value={draft.local}
      maxLength={FACT_VALUE_MAX}
      onChange={(e) => draft.change(e.currentTarget.value)}
      onFocus={draft.onFocus}
      onBlur={draft.onBlur}
    />
  );
}

export default function FactEdit({
  content,
  change,
  onDelete,
  onUndo,
}: {
  content: FactContent;
  /** Ändert den neuesten Stand des Dokuments */
  change: (fn: (now: FactContent) => Partial<FactContent>) => void;
  onDelete: () => void;
  onUndo: () => void;
}) {
  const { t } = useTranslation();
  const { sections, cards, baseline } = content;
  const root = useRef<HTMLDivElement>(null);
  const clipboard = useClipboard();
  const templates = useMemo(() => factTemplates(t), [t]);

  const setCards = (fn: (list: FactCard[]) => FactCard[]) => change((now) => ({ cards: fn(now.cards) }));
  const patchCard = (id: string, patch: Partial<FactCard> | ((c: FactCard) => Partial<FactCard>)) =>
    setCards((l) => l.map((c) => (c.id === id ? { ...c, ...(typeof patch === "function" ? patch(c) : patch) } : c)));
  const patchRow = (id: string, patch: Partial<FactRow>) =>
    setCards((l) => l.map((c) => ({ ...c, rows: c.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)) })));

  const patchSection = (id: string, patch: Partial<FactSection>) =>
    change((now) => ({ sections: now.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));

  // Nach dem Einfügen in das neue Feld springen
  const wanted = useRef<string | null>(null);
  useEffect(() => {
    if (!wanted.current) return;
    const el = root.current?.querySelector<HTMLElement>(`[data-fact-field="${CSS.escape(wanted.current)}"]`);
    if (!el) return;
    wanted.current = null;
    el.focus();
  });
  const focusField = (field: string) => {
    const el = root.current?.querySelector<HTMLElement>(`[data-fact-field="${CSS.escape(field)}"]`);
    if (el) el.focus();
    else wanted.current = field;
  };

  // Löschen lässt sich kurz rückgängig machen
  const [deleted, setDeleted] = useState<{ text: string; restore: () => void } | null>(null);
  useEffect(() => {
    if (!deleted) return;
    const timer = setTimeout(() => setDeleted(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [deleted]);

  const addRow = (card: FactCard, after: string | null, kind: FactRow["kind"] = "row") => {
    if (card.rows.length >= FACT_MAX_ROWS) return;
    const fresh = createFactRow({ kind });
    wanted.current = `${fresh.id}:label`;
    patchCard(card.id, (c) => {
      const i = after ? c.rows.findIndex((r) => r.id === after) : -1;
      const at = i < 0 ? c.rows.length : i + 1;
      return { rows: [...c.rows.slice(0, at), fresh, ...c.rows.slice(at)] };
    });
  };
  const removeRow = (card: FactCard, row: FactRow) => {
    const index = card.rows.findIndex((r) => r.id === row.id);
    setCards((l) => l.map((c) => ({ ...c, rows: c.rows.filter((r) => r.id !== row.id) })));
    if (!row.label.trim() && !row.value.trim()) return;
    setDeleted({
      text: t("“{{name}}” deleted", { name: row.label || row.value }),
      restore: () =>
        patchCard(card.id, (c) => ({ rows: [...c.rows.slice(0, index), row, ...c.rows.slice(index)] })),
    });
  };
  const addCards = (section: FactSection, fresh: FactCard[], tpl?: FactTemplate) => {
    const first = fresh[0];
    if (first) wanted.current = first.title && first.rows[0] ? `${first.rows[0].id}:value` : `${first.id}:title`;
    change((now) => ({
      cards: [...now.cards, ...fresh.map((c) => ({ ...c, section: section.id }))].slice(0, FACT_MAX_CARDS),
      ...(tpl && !now.cards.some((c) => c.section === section.id)
        ? { sections: now.sections.map((s) => (s.id === section.id && !s.title ? { ...s, title: tpl.title } : s)) }
        : {}),
    }));
  };
  const addSection = (nextTo: string, beside: boolean) => {
    const fresh = createFactSection();
    wanted.current = `${fresh.id}:title`;
    change((now) => ({ sections: insertFactSection(now.sections, nextTo, fresh, beside) }));
  };
  const removeSection = (section: FactSection) => {
    const at = sections.findIndex((s) => s.id === section.id);
    const next = sections[at + 1];
    const own = cards.filter((c) => c.section === section.id);
    change((now) => ({
      sections: removeFactSection(now.sections, section.id),
      cards: now.cards.filter((c) => c.section !== section.id),
    }));
    if (!section.title.trim() && !own.length) return;
    setDeleted({
      text: t("“{{name}}” deleted", { name: section.title || t("Section") }),
      restore: () =>
        change((now) => {
          const list = now.sections.map((s) => (next && s.id === next.id ? { ...s, beside: next.beside } : s));
          return {
            sections: [...list.slice(0, at), section, ...list.slice(at)],
            cards: [...now.cards, ...own],
          };
        }),
    });
  };
  const removeCard = (card: FactCard) => {
    const index = cards.findIndex((c) => c.id === card.id);
    setCards((l) => l.filter((c) => c.id !== card.id));
    if (!card.title.trim() && !card.rows.some(isFactRowFilled)) return;
    setDeleted({
      text: t("“{{name}}” deleted", { name: card.title || t("Card") }),
      restore: () => setCards((l) => [...l.slice(0, index), card, ...l.slice(index)]),
    });
  };

  const { drag, start } = useFactDrag(root, (kind, id, drop) =>
    setCards((l) => (kind === "card" ? moveFactCard(l, id, drop.index, drop.sectionId) : moveFactRow(l, id, drop.cardId, drop.index))),
  );
  const stepRow = (card: FactCard, row: FactRow, by: number) => {
    const at = card.rows.findIndex((r) => r.id === row.id) + by;
    if (at >= 0 && at < card.rows.length) setCards((l) => moveFactRow(l, row.id, card.id, at));
  };

  const month = () => {
    const d = new Date();
    return `${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  };
  const keepState = () =>
    change((now) => ({
      baseline: {
        // Haben die Abschnitte verschiedene Stände, gibt es kein gemeinsames Datum
        asOf: new Set(now.sections.map((s) => s.asOf)).size === 1 ? now.sections[0].asOf : "",
        cards: now.cards,
      },
      // Ab jetzt beginnt der neue Stand
      // bei mehreren Abschnitten bleibt jeder Stand, wie er ist: geändert wird meist nur einer
      sections: now.sections.length === 1 ? now.sections.map((s) => (s.asOf ? { ...s, asOf: month() } : s)) : now.sections,
    }));

  const diff = useMemo(() => {
    const rows = new Map<string, FactRowView>();
    const gone = new Map<string, FactRow[]>();
    const goneCards: FactCard[] = [];
    if (baseline) {
      const ids = new Set(cards.flatMap((c) => c.rows.map((r) => r.id)));
      for (const c of viewFactCards(cards, baseline)) {
        if (c.change === "removed") goneCards.push({ ...c.card, rows: c.rows.map((r) => r.row) });
        else {
          for (const r of c.rows) {
            if (ids.has(r.row.id)) rows.set(r.row.id, r);
            else gone.set(c.card.id, [...(gone.get(c.card.id) ?? []), r.row]);
          }
        }
      }
    }
    const old = new Map((baseline?.cards ?? []).flatMap((c) => c.rows.map((r) => [r.id, r.value] as const)));
    return { rows, gone, goneCards, old };
  }, [cards, baseline]);

  const templateItems = (onPick: (tpl: FactTemplate) => void) =>
    templates.map((tpl) => (
      <Menu.Item
        key={tpl.key}
        leftSection={tpl.icon ? <FactIcon name={tpl.icon} /> : <IconPlus size={16} />}
        onClick={() => onPick(tpl)}
      >
        {tpl.name}
      </Menu.Item>
    ));

  const rowView = (card: FactCard, row: FactRow, index: number) => {
    const view = diff.rows.get(row.id);
    const mark = view && view.change !== "same" && classes[view.change];
    const dropHere = drag?.kind === "row" && drag.drop?.cardId === card.id && drag.drop.anchorId === row.id;
    const heading = row.kind === "heading";
    const name = row.label || row.value || t("Row");
    const previous = card.rows[index - 1];
    const backspace = () => {
      if (row.value.trim()) return;
      removeRow(card, { ...row, label: "" });
      if (previous) focusField(`${previous.id}:${previous.kind === "heading" ? "label" : "value"}`);
    };
    return (
      <div
        key={row.id}
        data-fact-row={row.id}
        className={clsx(
          heading ? classes.heading : classes.row,
          classes.editRow,
          mark,
          dropHere && classes.dropBefore,
          drag?.id === row.id && classes.dragged,
          !isFactRowFilled(row) && classes.noPrint,
        )}
      >
        <button
          type="button"
          className={clsx(classes.grip, classes.noPrint)}
          aria-label={t("Move “{{name}}” (drag or arrow keys)", { name })}
          onPointerDown={(e) => start(e, "row", row.id, name)}
          onKeyDown={(e) => {
            if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
            e.preventDefault();
            stepRow(card, row, e.key === "ArrowUp" ? -1 : 1);
          }}
        >
          <IconGripVertical size={14} />
        </button>
        <div className={classes.label}>
          {view?.oldLabel && <s className={classes.old}>{view.oldLabel}</s>}
          <Field
            multiline
            field={`${row.id}:label`}
            value={row.label}
            label={heading ? t("Subheading") : t("Label")}
            placeholder={heading ? t("Subheading") : t("Label")}
            max={FACT_LABEL_MAX}
            onCommit={(label) => patchRow(row.id, { label })}
            onEnter={() => (heading ? addRow(card, row.id) : focusField(`${row.id}:value`))}
            onEmptyBackspace={backspace}
          />
        </div>
        {!heading && (
          <div className={classes.value}>
            {view?.oldValue && <s className={classes.old}>{view.oldValue}</s>}
            <div className={classes.valueLine}>
              <FactIcon name={row.icon} />
              <Field
                multiline
                field={`${row.id}:value`}
                value={row.value}
                label={row.label ? `${t("Value")}: ${row.label}` : t("Value")}
                placeholder={t("Value")}
                className={clsx(row.link.trim() && factHref(row.link) && classes.link)}
                max={FACT_VALUE_MAX}
                onCommit={(value) => patchRow(row.id, { value })}
                onEnter={() => addRow(card, row.id)}
              />
              {view?.change === "new" && <span className={classes.badge}>{t("New")}</span>}
            </div>
            {view?.change === "removed" && <s className={classes.old}>{view.row.value}</s>}
          </div>
        )}
        <Popover width={264} position="bottom-end" shadow="md" withinPortal trapFocus>
          <Popover.Target>
            <ActionIcon
              variant="subtle"
              color="gray"
              size="sm"
              className={clsx(classes.more, classes.noPrint)}
              aria-label={t("Edit “{{name}}”", { name })}
            >
              <IconDots size={16} />
            </ActionIcon>
          </Popover.Target>
          <Popover.Dropdown p="sm">
            <Stack gap="xs">
              {!heading && (
                <>
                  <LinkField row={row} onPatch={(p) => patchRow(row.id, p)} />
                  {baseline && (
                    <OldValueField
                      value={diff.old.get(row.id) ?? ""}
                      onCommit={(v) =>
                        change((now) =>
                          now.baseline ? { baseline: setFactBaselineValue(now.baseline, now.cards, row.id, v) } : {},
                        )
                      }
                    />
                  )}
                  <IconPicker value={row.icon} onPick={(icon) => patchRow(row.id, { icon })} />
                  <Divider />
                </>
              )}
              <Group gap={2} wrap="nowrap" justify="space-between">
                <Act label={t("Move up")} icon={<IconArrowUp size={16} />} disabled={index === 0} onClick={() => stepRow(card, row, -1)} />
                <Act label={t("Move down")} icon={<IconArrowDown size={16} />} disabled={index === card.rows.length - 1} onClick={() => stepRow(card, row, 1)} />
                <Act label={t("Add row below")} icon={<IconPlus size={16} />} onClick={() => addRow(card, row.id)} />
                <Act label={t("Add subheading below")} icon={<IconHeading size={16} />} onClick={() => addRow(card, row.id, "heading")} />
                <Act label={t("Copy")} icon={<IconCopy size={16} />} disabled={heading || !row.value} onClick={() => clipboard.copy(row.value)} />
                <Act label={t("Delete")} icon={<IconTrash size={16} />} danger onClick={() => removeRow(card, row)} />
              </Group>
            </Stack>
          </Popover.Dropdown>
        </Popover>
      </div>
    );
  };

  const cardView = (card: FactCard, index: number, count: number) => {
    const drop = drag?.kind === "card" && drag.drop?.anchorId === card.id ? drag.drop : null;
    const name = card.title || t("Card");
    const rowEnd = drag?.kind === "row" && drag.drop?.cardId === card.id && !drag.drop.anchorId;
    const empty = !card.rows.some((r) => r.kind === "row" && isFactRowFilled(r));
    return (
      <section
        key={card.id}
        data-fact-card={card.id}
        className={clsx(
          classes.card,
          classes.editCard,
          baseline && !baseline.cards.some((c) => c.id === card.id) && classes.newCard,
          drag?.id === card.id && classes.dragged,
          drop && classes[`drop${drop.inline ? "X" : "Y"}${drop.side}`],
          empty && classes.noPrint,
        )}
      >
        <div className={classes.cardTitle}>
          <button
            type="button"
            className={clsx(classes.grip, classes.noPrint)}
            aria-label={t("Move “{{name}}” (drag or arrow keys)", { name })}
            onPointerDown={(e) => start(e, "card", card.id, name)}
            onKeyDown={(e) => {
              const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
              if (!by) return;
              e.preventDefault();
              if (index + by >= 0) setCards((l) => moveFactCard(l, card.id, index + by));
            }}
          >
            <IconGripVertical size={16} />
          </button>
          <FactIcon name={card.icon} size={20} />
          <Field
            field={`${card.id}:title`}
            value={card.title}
            label={t("Card title")}
            placeholder={t("Card title")}
            max={FACT_LABEL_MAX}
            onCommit={(v) => patchCard(card.id, { title: v })}
            onEnter={() => (card.rows[0] ? focusField(`${card.rows[0].id}:label`) : addRow(card, null))}
          />
          <Popover width={264} position="bottom-end" shadow="md" withinPortal trapFocus>
            <Popover.Target>
              <ActionIcon
                variant="subtle"
                color="gray"
                size="sm"
                className={clsx(classes.more, classes.noPrint)}
                aria-label={t("Edit “{{name}}”", { name })}
              >
                <IconDots size={16} />
              </ActionIcon>
            </Popover.Target>
            <Popover.Dropdown p="sm">
              <Stack gap="xs">
                <IconPicker value={card.icon} onPick={(icon) => patchCard(card.id, { icon })} />
                <Divider />
                <Group gap={2} wrap="nowrap" justify="space-between">
                  <Act label={t("Move left")} icon={<IconArrowLeft size={16} />} disabled={index === 0} onClick={() => setCards((l) => moveFactCard(l, card.id, index - 1))} />
                  <Act label={t("Move right")} icon={<IconArrowRight size={16} />} disabled={index === count - 1} onClick={() => setCards((l) => moveFactCard(l, card.id, index + 1))} />
                  <Act label={t("Copy as text")} icon={<IconClipboardText size={16} />} onClick={() => clipboard.copy(factCardToPlainText(card))} />
                  <Act
                    label={t("Duplicate")}
                    icon={<IconCopy size={16} />}
                    disabled={cards.length >= FACT_MAX_CARDS}
                    onClick={() => setCards((l) => l.flatMap((c) => (c.id === card.id ? [c, cloneFactCard(c)] : [c])))}
                  />
                  <Act label={t("Delete")} icon={<IconTrash size={16} />} danger onClick={() => removeCard(card)} />
                </Group>
              </Stack>
            </Popover.Dropdown>
          </Popover>
        </div>
        {card.rows.map((r, i) => rowView(card, r, i))}
        {(diff.gone.get(card.id) ?? []).map((r) => (
          <GoneRow key={r.id} row={r} onRestore={() => patchCard(card.id, (c) => ({ rows: [...c.rows, r] }))} />
        ))}
        <Group gap={4} className={clsx(classes.cardFoot, classes.noPrint, rowEnd && classes.dropBefore)}>
          <Button size="compact-xs" variant="subtle" color="gray" leftSection={<IconPlus size={14} />} onClick={() => addRow(card, null)}>
            {t("Row")}
          </Button>
          <Button size="compact-xs" variant="subtle" color="gray" leftSection={<IconHeading size={14} />} onClick={() => addRow(card, null, "heading")}>
            {t("Subheading")}
          </Button>
        </Group>
      </section>
    );
  };

  const sectionRows = factSectionRows(sections);
  const sectionView = (section: FactSection, row: FactSection[]) => {
    const own = cards.filter((c) => c.section === section.id);
    const gone = diff.goneCards.filter((c) => c.section === section.id);
    const at = sections.findIndex((s) => s.id === section.id);
    const name = section.title || t("Section");
    const several = sections.length > 1;
    const full = sections.length >= FACT_MAX_SECTIONS;
    const above = sectionRows[sectionRows.indexOf(row) - 1];
    const starts = row[0].id === section.id;
    const dropHere = drag?.kind === "card" && drag.drop?.sectionId === section.id && !drag.drop.anchorId;
    return (
      <div
        key={section.id}
        data-fact-section={section.id}
        className={clsx(classes.section, several && !own.length && !gone.length && classes.noPrint)}
      >
        <div className={classes.header}>
          <IconId size={20} className={clsx(classes.headerIcon, classes.noPrint)} aria-hidden />
          <div className={classes.titleField}>
            <Field
              field={`${section.id}:title`}
              value={section.title}
              label={t("Title")}
              placeholder={t("Title of the fact sheet")}
              className={classes.title}
              max={FACT_LABEL_MAX}
              onCommit={(v) => patchSection(section.id, { title: v })}
            />
          </div>
          <div className={clsx(classes.asOf, classes.asOfEdit, !section.asOf && classes.noPrint)}>
            <span>{t("As of")}</span>
            <Field
              value={section.asOf}
              label={t("As of (date)")}
              placeholder={t("MM/YYYY")}
              className={classes.asOfField}
              max={60}
              onCommit={(v) => patchSection(section.id, { asOf: v.trim() })}
            />
            <Tooltip label={t("Set to this month")} withinPortal>
              <ActionIcon
                size="sm"
                variant="subtle"
                color="gray"
                className={classes.noPrint}
                onClick={() => patchSection(section.id, { asOf: month() })}
                aria-label={t("Set to this month")}
              >
                <IconCalendarCheck size={16} />
              </ActionIcon>
            </Tooltip>
          </div>
          <Menu withinPortal position="bottom-end" shadow="md" width={270}>
            <Menu.Target>
              <ActionIcon
                variant="subtle"
                color="gray"
                className={classes.noPrint}
                aria-label={several ? t("Edit “{{name}}”", { name }) : t("Options")}
              >
                <IconDots size={18} />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Label>{t("Cards per row")}</Menu.Label>
              <SegmentedControl
                size="xs"
                fullWidth
                value={String(section.columns)}
                onChange={(v) => patchSection(section.id, { columns: Number(v) })}
                data={[
                  { value: "0", label: "Auto" },
                  ...Array.from({ length: FACT_MAX_COLUMNS }, (_, i) => ({ value: String(i + 1), label: String(i + 1) })),
                ]}
                aria-label={t("Cards per row")}
              />
              <Menu.Divider />
              <Menu.Item
                leftSection={<IconLayoutRows size={16} />}
                disabled={full}
                onClick={() => addSection(section.id, false)}
              >
                {t("Add section below")}
              </Menu.Item>
              <Menu.Item
                leftSection={<IconLayoutColumns size={16} />}
                disabled={full || row.length >= FACT_MAX_BESIDE}
                onClick={() => addSection(section.id, true)}
              >
                {t("Add section beside")}
              </Menu.Item>
              {several && (
                <>
                  {at > 0 && (
                    <Menu.Item
                      leftSection={starts ? <IconLayoutColumns size={16} /> : <IconLayoutRows size={16} />}
                      disabled={starts && above.length + row.length > FACT_MAX_BESIDE}
                      onClick={() => patchSection(section.id, { beside: starts })}
                    >
                      {starts ? t("Place beside the section above") : t("Start a new row")}
                    </Menu.Item>
                  )}
                  <Menu.Item
                    leftSection={<IconArrowUp size={16} />}
                    disabled={at === 0}
                    onClick={() => change((now) => ({ sections: moveFactSection(now.sections, section.id, -1) }))}
                  >
                    {t("Swap with previous section")}
                  </Menu.Item>
                  <Menu.Item
                    leftSection={<IconArrowDown size={16} />}
                    disabled={at === sections.length - 1}
                    onClick={() => change((now) => ({ sections: moveFactSection(now.sections, section.id, 1) }))}
                  >
                    {t("Swap with next section")}
                  </Menu.Item>
                </>
              )}
              <Menu.Divider />
              {several && (
                <Menu.Item
                  leftSection={<IconClipboardText size={16} />}
                  onClick={() => clipboard.copy(factSheetToPlainText(content, section.id))}
                >
                  {t("Copy section as text")}
                </Menu.Item>
              )}
              <Menu.Item
                leftSection={<IconClipboardText size={16} />}
                onClick={() => clipboard.copy(factSheetToPlainText(content))}
              >
                {t("Copy all as text")}
              </Menu.Item>
              {several && (
                <Menu.Item color="red" leftSection={<IconTrash size={16} />} onClick={() => removeSection(section)}>
                  {t("Delete section")}
                </Menu.Item>
              )}
              <Menu.Item color="red" leftSection={<IconTrash size={16} />} onClick={onDelete}>
                {t("Delete block")}
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </div>

        {(own.length > 0 || gone.length > 0) && (
          <div className={classes.grid} style={gridStyle(section.columns)}>
            {own.map((c, i) => cardView(c, i, own.length))}
            {gone.map((c) => (
              <section key={c.id} className={clsx(classes.card, classes.removedCard)}>
                <div className={classes.cardTitle}>
                  <s>{c.title || t("Card")}</s>
                  <Button
                    size="compact-xs"
                    variant="subtle"
                    ml="auto"
                    className={classes.noPrint}
                    onClick={() => setCards((l) => [...l, c].slice(0, FACT_MAX_CARDS))}
                  >
                    {t("Restore")}
                  </Button>
                </div>
                {c.rows.map((r) => (
                  <GoneRow key={r.id} row={r} />
                ))}
              </section>
            ))}
          </div>
        )}

        {own.length ? (
          <Group gap="xs" className={clsx(classes.foot, classes.noPrint)}>
            <Button
              size="compact-sm"
              variant="light"
              leftSection={<IconPlus size={15} />}
              disabled={cards.length >= FACT_MAX_CARDS}
              onClick={() => addCards(section, [createFactCard()])}
            >
              {t("Card")}
            </Button>
            <Menu withinPortal shadow="md" position="bottom-start">
              <Menu.Target>
                <Button
                  size="compact-sm"
                  variant="subtle"
                  color="gray"
                  leftSection={<IconTemplate size={15} />}
                  disabled={cards.length >= FACT_MAX_CARDS}
                >
                  {t("Cards from template")}
                </Button>
              </Menu.Target>
              <Menu.Dropdown>{templateItems((tpl) => addCards(section, tpl.cards(), tpl)).slice(0, -1)}</Menu.Dropdown>
            </Menu>
          </Group>
        ) : (
          <div className={clsx(classes.chooser, classes.noPrint, dropHere && classes.dropInto)}>
            <Text size="sm" c="dimmed" ta="center" mb={8}>
              {t("Start with a template or with an empty card:")}
            </Text>
            <Group gap="xs" justify="center">
              {templates.map((tpl) => (
                <Button
                  key={tpl.key}
                  size="xs"
                  variant="default"
                  leftSection={tpl.icon ? <FactIcon name={tpl.icon} /> : <IconPlus size={16} />}
                  onClick={() => addCards(section, tpl.cards(), tpl)}
                >
                  {tpl.key === "empty" ? t("Empty card") : tpl.name}
                </Button>
              ))}
            </Group>
          </div>
        )}
      </div>
    );
  };
  const lastRow = sectionRows[sectionRows.length - 1];
  const last = lastRow[lastRow.length - 1];

  return (
    <div
      ref={root}
      data-fact-interactive
      onKeyDown={(e) => {
        // Außerhalb der Felder gilt Strg+Z für den Block
        const inField = (e.target as HTMLElement).closest("input, textarea");
        if (!inField && (e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
          e.preventDefault();
          onUndo();
        }
      }}
    >
      {sectionRows.map((row) => (
        <div key={row[0].id} className={classes.sectionRow} style={rowStyle(row.length)}>
          {row.map((s) => sectionView(s, row))}
        </div>
      ))}

      {deleted && (
        <Group gap="xs" className={clsx(classes.undo, classes.noPrint)} role="status">
          <Text size="sm">{deleted.text}</Text>
          <Button
            size="compact-sm"
            variant="light"
            leftSection={<IconArrowBackUp size={15} />}
            onClick={() => {
              deleted.restore();
              setDeleted(null);
            }}
          >
            {t("Undo")}
          </Button>
        </Group>
      )}

      {(cards.length > 0 || sections.length > 1) && (
        <Group gap="xs" className={clsx(classes.blockFoot, classes.noPrint)}>
          <Button
            size="compact-sm"
            variant="subtle"
            color="gray"
            leftSection={<IconLayoutRows size={15} />}
            disabled={sections.length >= FACT_MAX_SECTIONS}
            onClick={() => addSection(last.id, false)}
          >
            {t("Section below")}
          </Button>
          <Button
            size="compact-sm"
            variant="subtle"
            color="gray"
            leftSection={<IconLayoutColumns size={15} />}
            disabled={sections.length >= FACT_MAX_SECTIONS || lastRow.length >= FACT_MAX_BESIDE}
            onClick={() => addSection(last.id, true)}
          >
            {t("Section beside")}
          </Button>
          {baseline ? (
            <Group gap={6} className={classes.compare}>
              <IconArrowsDiff size={15} aria-hidden />
              <Text size="sm">{t("Compared with")}</Text>
              <Field
                value={baseline.asOf}
                label={t("Date of the previous state")}
                placeholder={t("earlier")}
                className={classes.asOfField}
                max={60}
                onCommit={(v) => change((now) => (now.baseline ? { baseline: { ...now.baseline, asOf: v.trim() } } : {}))}
              />
              <Button size="compact-xs" variant="subtle" onClick={keepState}>
                {t("Compare from now on")}
              </Button>
              <Button size="compact-xs" variant="subtle" color="gray" onClick={() => change(() => ({ baseline: null }))}>
                {t("End comparison")}
              </Button>
            </Group>
          ) : (
            <Tooltip label={t("Keeps the current state. Everything you change afterwards is marked.")} multiline w={240} withinPortal>
              <Button size="compact-sm" variant="subtle" color="gray" leftSection={<IconArrowsDiff size={15} />} onClick={keepState}>
                {t("Compare old and new")}
              </Button>
            </Tooltip>
          )}
        </Group>
      )}

      {drag && (
        <div className={classes.ghost} style={{ left: drag.x + 12, top: drag.y + 12 }} aria-hidden>
          {drag.label}
        </div>
      )}
    </div>
  );
}

/** Gelöschte Zeile aus dem früheren Stand */
function GoneRow({ row, onRestore }: { row: FactRow; onRestore?: () => void }) {
  const { t } = useTranslation();
  return (
    <div className={clsx(row.kind === "heading" ? classes.heading : classes.row, classes.editRow, classes.removed)}>
      <div className={classes.label}>
        <s>{row.label}</s>
      </div>
      {row.kind === "row" && (
        <div className={classes.value}>
          <s>{row.value}</s>
        </div>
      )}
      {onRestore && (
        <Tooltip label={t("Restore")} withinPortal>
          <ActionIcon variant="subtle" color="gray" size="sm" className={clsx(classes.more, classes.noPrint)} onClick={onRestore} aria-label={t("Restore")}>
            <IconArrowBackUp size={15} />
          </ActionIcon>
        </Tooltip>
      )}
    </div>
  );
}
