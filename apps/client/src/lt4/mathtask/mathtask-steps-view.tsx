// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Anzeige eines Rechenwegs: Sätze, Rechenzeilen, Tabellen (Divisionsrest-
 * verfahren, Stellenwerte) und schriftliche Rechnungen im Karogitter. Wird
 * auch von der LT4-Docs-App genutzt, darum nur relative Importe.
 */
import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import type { MathStep } from "@docmost/editor-ext";
import classes from "./mathtask.module.css";

export function MathStepsView({ steps }: { steps: MathStep[] }) {
  const { t } = useTranslation();
  if (!steps.length) return null;
  return (
    <div className={classes.steps} aria-label={t("Solution steps")}>
      <div className={classes.stepsTitle}>{t("Solution steps")}</div>
      {steps.map((s, i) => (
        <Fragment key={i}>{renderStep(s)}</Fragment>
      ))}
    </div>
  );
}

function renderStep(s: MathStep) {
  switch (s.t) {
    case "text":
      return <div className={classes.stepText}>{s.text}</div>;
    case "eq":
      return <div className={classes.stepEq}>{s.text}</div>;
    case "table":
      return (
        <div className={classes.stepTableWrap}>
          <table className={classes.stepTable}>
            {s.head.length > 0 && (
              <thead>
                <tr>
                  {s.head.map((h, i) => (
                    <th key={i}>{h}</th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {s.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) =>
                    j === 0 && s.firstColHead ? (
                      <th key={j} scope="row">
                        {c}
                      </th>
                    ) : (
                      <td key={j}>{c}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "grid":
      return (
        <div className={classes.stepTableWrap}>
          <div className={classes.stepGridTitle}>{s.title}</div>
          <div className={classes.stepGrid} style={{ gridTemplateColumns: `repeat(${s.cols}, 1.35em)` }} role="img" aria-label={s.title}>
            {s.rows.map((r, ri) =>
              r.cells.map((c, ci) => {
                const from = r.lineFrom ?? 0;
                const to = r.lineTo ?? r.cells.length - 1;
                const lined = r.line && ci >= from && ci <= to;
                return (
                  <span
                    key={`${ri}-${ci}`}
                    className={[
                      classes.stepCell,
                      r.style === "carry" && classes.stepCarry,
                      r.style === "result" && classes.stepResult,
                      lined && classes.stepLine,
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    {c}
                  </span>
                );
              }),
            )}
          </div>
        </div>
      );
  }
}

