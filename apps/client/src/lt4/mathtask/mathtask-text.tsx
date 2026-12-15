// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { fillMathText } from "@docmost/editor-ext";
import classes from "./mathtask.module.css";

/** Aufgabentext mit hervorgehobenen Zahlen; **fett** wird fett gesetzt. */
export function MathText({ text, values }: { text: string; values: Record<string, number> }) {
  // Zwischen zwei ** steht fetter Text; ein einzelnes ** am Ende bleibt sichtbar
  const chunks = text.split("**");
  return (
    <>
      {chunks.map((chunk, ci) => {
        const odd = ci % 2 === 1;
        const closed = ci < chunks.length - 1;
        const inner = <Filled text={chunk} values={values} />;
        if (odd && closed) return <strong key={ci}>{inner}</strong>;
        return (
          <span key={ci}>
            {odd ? "**" : null}
            {inner}
          </span>
        );
      })}
    </>
  );
}

function Filled({ text, values }: { text: string; values: Record<string, number> }) {
  return (
    <>
      {fillMathText(text, values).map((p, i) =>
        p.error ? (
          <span key={i} className={classes.placeholderError}>
            {p.text}
          </span>
        ) : p.value !== undefined ? (
          <span key={i} className={classes.number}>
            {p.text}
          </span>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}
