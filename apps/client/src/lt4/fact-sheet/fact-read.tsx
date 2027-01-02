// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Leseansicht des Steckbriefs: nur die Karten, Werte per Klick kopierbar. */
import { useState } from "react";
import { ActionIcon, Switch, Text, Tooltip } from "@mantine/core";
import { IconCheck, IconClipboardText, IconCopy, IconExternalLink } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  factRowHref,
  factSheetToPlainText,
  viewFactSections,
  type FactCardView,
  type FactContent,
  type FactRowView,
} from "@docmost/editor-ext";
import { useClipboard } from "../../hooks/use-clipboard";
import { factIcon } from "./fact-icons";
import classes from "./fact-sheet.module.css";

export const clsx = (...c: unknown[]) => c.filter(Boolean).join(" ");

export function FactIcon({ name, size = 16 }: { name: string; size?: number }) {
  const Icon = factIcon(name);
  return Icon ? <Icon size={size} className={classes.icon} aria-hidden /> : null;
}

function ReadRow({ view }: { view: FactRowView }) {
  const { t } = useTranslation();
  const { copied, copy } = useClipboard({ timeout: 1500 });
  const { row, change, oldLabel, oldValue } = view;
  const mark = change !== "same" && classes[change];
  const label =
    change === "removed" ? (
      <s>{row.label}</s>
    ) : (
      <>
        {oldLabel && <s className={classes.old}>{oldLabel}</s>}
        {row.label}
      </>
    );
  if (row.kind === "heading") {
    return (
      <div className={clsx(classes.heading, mark)} role="heading" aria-level={4}>
        {label}
      </div>
    );
  }
  const href = change === "removed" ? null : factRowHref(row);
  const value = row.value.trim();
  const onCopy = () => {
    // Beim Markieren mit der Maus nicht dazwischenfunken
    if (!window.getSelection()?.toString()) copy(value);
  };
  return (
    <div className={clsx(classes.row, mark)} data-fact-interactive>
      <div className={classes.label}>{label}</div>
      <div className={classes.value}>
        {oldValue && (
          <s className={classes.old} aria-label={`${t("Before")}: ${oldValue}`}>
            {oldValue}
          </s>
        )}
        <div className={classes.valueLine}>
          <FactIcon name={row.icon} />
          {change === "removed" ? (
            <s>{row.value}</s>
          ) : href ? (
            <a href={href} target="_blank" rel="noopener noreferrer" className={classes.link}>
              {row.value}
              <IconExternalLink size={13} className={classes.linkIcon} aria-hidden />
            </a>
          ) : (
            <span className={classes.copyValue} onClick={onCopy}>
              {row.value}
            </span>
          )}
          {change === "new" && <span className={classes.badge}>{t("New")}</span>}
        </div>
      </div>
      {change !== "removed" && (
        <Tooltip label={copied ? t("Copied") : t("Copy")} opened={copied || undefined} withinPortal>
          <ActionIcon
            variant="subtle"
            size="sm"
            color={copied ? "teal" : "gray"}
            className={clsx(classes.copy, copied && classes.copyDone)}
            onClick={() => copy(value)}
            aria-label={`${t("Copy")}: ${row.label || value}`}
          >
            {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
          </ActionIcon>
        </Tooltip>
      )}
    </div>
  );
}

export const gridStyle = (columns: number) =>
  ({ "--fact-min": columns ? `calc((100% - ${(columns - 1) * 14}px) / ${columns})` : "230px" }) as React.CSSProperties;

/** Abschnitte einer Reihe nebeneinander, bei wenig Platz untereinander */
export const rowStyle = (count: number) =>
  ({ "--fact-beside": `calc((100% - ${(count - 1) * 24}px) / ${count})` }) as React.CSSProperties;

function ReadCard({ view }: { view: FactCardView }) {
  const { card, change, oldTitle, rows } = view;
  return (
    <section className={clsx(classes.card, (change === "new" || change === "removed") && classes[`${change}Card`])}>
      {(card.title || card.icon) && (
        <div className={classes.cardTitle} role="heading" aria-level={3}>
          <FactIcon name={card.icon} size={20} />
          {change === "removed" ? <s>{card.title}</s> : card.title}
          {oldTitle && <s className={classes.old}>{oldTitle}</s>}
        </div>
      )}
      {rows.map((r) => (
        <ReadRow key={r.row.id} view={r} />
      ))}
    </section>
  );
}

export default function FactRead({ content }: { content: FactContent }) {
  const { t } = useTranslation();
  const [showChanges, setShowChanges] = useState(true);
  const { copied, copy } = useClipboard({ timeout: 1500 });
  const { baseline, sections } = content;
  const rows = viewFactSections(content, showChanges);

  const actions = (
    <span className={clsx(classes.actions, classes.noPrint)} data-fact-interactive>
      {baseline && (
        <Switch
          size="xs"
          checked={showChanges}
          onChange={(e) => setShowChanges(e.currentTarget.checked)}
          label={baseline.asOf ? t("Changes since{{date}}", { date: ` ${baseline.asOf}` }) : t("Show changes")}
        />
      )}
      {rows.length > 0 && (
        <Tooltip label={copied ? t("Copied") : t("Copy all as text")} withinPortal>
          <ActionIcon
            variant="subtle"
            size="sm"
            color={copied ? "teal" : "gray"}
            onClick={() => copy(factSheetToPlainText(content))}
            aria-label={t("Copy all as text")}
          >
            {copied ? <IconCheck size={16} /> : <IconClipboardText size={16} />}
          </ActionIcon>
        </Tooltip>
      )}
    </span>
  );
  const header = (title: string, asOf: string, first: boolean) =>
    title || asOf || first ? (
      <div className={classes.header}>
        {title && (
          <span className={classes.title} role="heading" aria-level={2}>
            {title}
          </span>
        )}
        {asOf && <span className={classes.asOf}>{t("As of {{date}}", { date: asOf })}</span>}
        {first && actions}
      </div>
    ) : null;

  if (!rows.length) {
    return (
      <>
        {header(sections[0].title, sections[0].asOf, true)}
        <Text size="sm" c="dimmed">
          {t("Nothing entered yet.")}
        </Text>
      </>
    );
  }
  return (
    <>
      {rows.map((row, r) => (
        <div key={row[0].section.id} className={classes.sectionRow} style={rowStyle(row.length)}>
          {row.map(({ section, cards }, i) => (
            <div key={section.id} className={classes.section}>
              {header(section.title, section.asOf, r === 0 && i === row.length - 1)}
              <div className={classes.grid} style={gridStyle(section.columns)}>
                {cards.map((c) => (
                  <ReadCard key={c.card.id} view={c} />
                ))}
              </div>
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
