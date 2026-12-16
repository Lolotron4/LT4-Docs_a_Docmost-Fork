// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * IPv4-Aufgaben als Netzdokumentation: Jede IPv4-Aufgabe ist eine Zeile,
 * vorgegebene Spalten zeigen die ausgerechneten Werte, gefragte Spalten ein
 * Eingabefeld. Wird auch von der LT4-Docs-App genutzt (nur relative Importe).
 */
import { Fragment } from "react";
import { ActionIcon, TextInput, Tooltip } from "@mantine/core";
import { IconStairs } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  type Ipv4Field,
  type MathItem,
  type MathStep,
  IPV4_FIELDS,
  IPV4_FIELD_LABELS,
  fillMathTextPlain,
  ipv4FieldText,
  ipv4FieldWidth,
  stripMarks,
} from "@docmost/editor-ext";
import { MathStepsView } from "./mathtask-steps-view";
import classes from "./mathtask.module.css";

const clsx = (...c: unknown[]) => c.filter(Boolean).join(" ");

export type Ipv4Row = {
  /** <FrageId>#<Runde> */
  key: string;
  /** Erste Antwort der Zeile (für Frage, Werte und Rechenweg) */
  head: MathItem;
  /** Gefragte Spalten -> Antwort */
  asked: Partial<Record<Ipv4Field, MathItem>>;
};

/**
 * Spalten einer Tabelle (vorgegeben ∪ gefragt): Was in allen Zeilen
 * vorgegeben ist, steht vorne (Adresse, Präfix, Bedarf), danach die
 * Spalten zum Ausfüllen, jeweils in fester Reihenfolge.
 */
export function ipv4Columns(rows: Ipv4Row[]): Ipv4Field[] {
  const set = new Set<Ipv4Field>();
  for (const r of rows) {
    r.head.question.ipGiven.forEach((f) => set.add(f));
    r.head.question.ipAsk.forEach((f) => set.add(f));
  }
  const all = IPV4_FIELDS.filter((f) => set.has(f));
  const given = all.filter((f) => rows.every((r) => r.head.question.ipGiven.includes(f)));
  return [...given, ...all.filter((f) => !given.includes(f))];
}

/** Englischer Übersetzungsschlüssel einer Spalte */
export const ipv4FieldLabel = (f: Ipv4Field) => IPV4_FIELD_LABELS[f].en;

type Check = { ok: boolean; error: string | null; empty: boolean };

export function Ipv4Table(props: {
  rows: Ipv4Row[];
  /** Laufende Nummer der ersten Zeile (für Zeilen ohne Bezeichnung) */
  startIndex: number;
  values: Record<string, string>;
  checks: Record<string, Check>;
  disabled: boolean;
  hideInput: boolean;
  /** Ergebnis (richtig/falsch) zeigen */
  showResults: boolean;
  showSolutions: boolean;
  steps: Record<string, MathStep[]>;
  isStepOpen: (key: string) => boolean;
  onToggleSteps: (key: string) => void;
  onChange: (key: string, v: string) => void;
  onEnter: () => void;
}) {
  const { t } = useTranslation();
  const allColumns = ipv4Columns(props.rows);
  const anyLabel = props.rows.some((r) => r.head.question.text.trim());
  // Ohne Bezeichnungen steht die erste vorgegebene Spalte (meist die IP-Adresse) vorne fest
  const keyField: Ipv4Field | null =
    !anyLabel && allColumns.length > 1 && props.rows.every((r) => r.head.question.ipGiven.includes(allColumns[0])) ? allColumns[0] : null;
  const columns = keyField ? allColumns.slice(1) : allColumns;
  const anySteps = props.rows.some((r) => props.steps[r.head.key]?.length);
  const openRows = props.rows.filter((r) => props.steps[r.head.key]?.length && props.isStepOpen(r.head.key));

  return (
    <div className={classes.ipWrap}>
      <div className={classes.ipScroll}>
        <table className={classes.ipTable}>
          <thead>
            <tr>
              <th className={classes.ipLabelCol}>{anyLabel ? t("Name") : keyField ? t(ipv4FieldLabel(keyField)) : "#"}</th>
              {columns.map((f) => (
                <th key={f}>{t(ipv4FieldLabel(f))}</th>
              ))}
              {anySteps && <th aria-label={t("Solution steps")} />}
            </tr>
          </thead>
          <tbody>
            {props.rows.map((r, ri) => {
              const q = r.head.question;
              const info = r.head.ipv4!.info;
              const label = stripMarks(fillMathTextPlain(q.text.trim(), r.head.values));
              const stepKey = r.head.key;
              const hasSteps = !!props.steps[stepKey]?.length;
              const open = hasSteps && props.isStepOpen(stepKey);
              return (
                <tr key={r.key}>
                  <th scope="row" className={clsx(classes.ipLabelCol, keyField && classes.mono)}>
                    {label || (keyField ? ipv4FieldText(info, keyField) : `${props.startIndex + ri + 1}.`)}
                  </th>
                  {columns.map((f) => {
                    const it = r.asked[f];
                    if (!it) {
                      const given = q.ipGiven.includes(f);
                      return (
                        <td key={f} className={clsx(classes.ipGiven, classes.mono)}>
                          {given ? ipv4FieldText(info, f) : ""}
                        </td>
                      );
                    }
                    const c = props.checks[it.key];
                    const result = props.showResults && c && !c.empty ? c.ok : null;
                    const solution = props.showSolutions ? ipv4FieldText(info, f) : null;
                    return (
                      <td
                        key={f}
                        className={clsx(classes.ipAsk, result === true && classes.itemOk, result === false && classes.itemWrong)}
                      >
                        {props.hideInput ? (
                          solution !== null ? (
                            <span className={clsx(classes.solution, classes.mono)}>{solution}</span>
                          ) : (
                            <span className={classes.convertGap}>?</span>
                          )
                        ) : (
                          <>
                            <TextInput
                              size="xs"
                              className={classes.ipInput}
                              style={{ width: ipv4FieldWidth(f) * 7.9 + 16 }}
                              classNames={{ input: classes.mono }}
                              value={props.values[it.key] ?? ""}
                              disabled={props.disabled}
                              error={c?.error ? true : undefined}
                              title={c?.error || undefined}
                              autoComplete="off"
                              spellCheck={false}
                              inputMode={f === "class" ? "text" : "decimal"}
                              aria-label={`${label || `${props.startIndex + ri + 1}.`} – ${t(ipv4FieldLabel(f))}`}
                              onChange={(e) => props.onChange(it.key, e.currentTarget.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  props.onEnter();
                                }
                              }}
                            />
                            {solution !== null && <div className={clsx(classes.solution, classes.mono, classes.ipSolution)}>{solution}</div>}
                          </>
                        )}
                      </td>
                    );
                  })}
                  {anySteps && (
                    <td className={classes.ipStepsCol}>
                      {hasSteps && (
                        <Tooltip label={open ? t("Hide solution steps") : t("Show solution steps")} withArrow>
                          <ActionIcon
                            variant={open ? "light" : "subtle"}
                            color={open ? "green" : "gray"}
                            size="sm"
                            onClick={() => props.onToggleSteps(stepKey)}
                            aria-label={open ? t("Hide solution steps") : t("Show solution steps")}
                            aria-expanded={open}
                          >
                            <IconStairs size={16} />
                          </ActionIcon>
                        </Tooltip>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {openRows.map((r) => {
        const label = stripMarks(fillMathTextPlain(r.head.question.text.trim(), r.head.values));
        return (
          <Fragment key={r.key}>
            {props.rows.length > 1 && label && <div className={classes.ipStepsHead}>{label}</div>}
            <MathStepsView steps={props.steps[r.head.key]} />
          </Fragment>
        );
      })}
      {props.rows.some((r) => Object.values(r.asked).some((it) => it && props.checks[it.key]?.error)) && !props.hideInput && (
        <div className={classes.ipErrors}>
          {[...new Set(props.rows.flatMap((r) => Object.values(r.asked).map((it) => (it ? props.checks[it.key]?.error : null))).filter(Boolean))].map(
            (e) => (
              <div key={e as string}>{t(e as string)}</div>
            ),
          )}
        </div>
      )}
    </div>
  );
}
