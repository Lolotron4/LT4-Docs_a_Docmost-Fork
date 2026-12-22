// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Text aus einzelnen Wörtern (Wort-Detektiv): Klick, Ziehen und Tastatur. */
import { Fragment, type KeyboardEvent, type PointerEvent, type ReactNode, useRef, useState } from "react";
import type { WordHuntTask } from "@docmost/editor-ext";
import { clsx } from "../science/sci-task";
import classes from "./wordhunt.module.css";

type Props = {
  task: WordHuntTask;
  className: string;
  /** Aussehen und Zustand eines Worts */
  wordProps: (index: number) => { className?: string; pressed: boolean; title?: string };
  /** Fehlt = nur ansehen */
  onToggle?: (index: number) => void;
  /** Mit der Maus über mehrere Wörter gezogen (nur Bearbeiten-Dialog) */
  onRange?: (first: number, last: number) => void;
  label: string;
};

const indexOf = (target: EventTarget | null) => {
  const el = (target as HTMLElement | null)?.closest?.<HTMLElement>("[data-word]");
  return el ? Number(el.dataset.word) : null;
};

export default function WordText({ task, className, wordProps, onToggle, onRange, label }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const down = useRef<number | null>(null);
  const { plain, tokens } = task;
  const tabStop = Math.min(active, tokens.length - 1);

  // Pfeiltasten springen von Wort zu Wort, damit Tab nicht jedes Wort anhält
  const onKeyDown = (e: KeyboardEvent) => {
    const index = indexOf(e.target);
    if (index === null || !onToggle) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onToggle(index);
      return;
    }
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = Math.max(0, Math.min(tokens.length - 1, index + step));
    setActive(next);
    root.current?.querySelector<HTMLElement>(`[data-word="${next}"]`)?.focus();
  };

  const onPointerUp = (e: PointerEvent) => {
    const first = down.current;
    const last = indexOf(e.target);
    down.current = null;
    if (onRange && first !== null && last !== null && first !== last) onRange(first, last);
  };

  const onClick = (e: React.MouseEvent) => {
    const index = indexOf(e.target);
    if (index === null || !onToggle) return;
    // Wer Text zum Kopieren auswählt, will nichts anklicken
    if (!onRange && window.getSelection()?.toString().trim() && e.detail === 1) return;
    setActive(index);
    onToggle(index);
  };

  const parts: ReactNode[] = [];
  let pos = 0;
  for (const tok of tokens) {
    const p = wordProps(tok.index);
    parts.push(
      <Fragment key={tok.index}>
        {plain.slice(pos, tok.start)}
        <span
          data-word={tok.index}
          className={clsx(classes.word, p.className)}
          title={p.title}
          {...(onToggle
            ? { role: "button", tabIndex: tok.index === tabStop ? 0 : -1, "aria-pressed": p.pressed }
            : {})}
        >
          {tok.text}
        </span>
      </Fragment>,
    );
    pos = tok.end;
  }
  parts.push(plain.slice(pos));

  return (
    <div
      ref={root}
      className={clsx(className, onToggle && classes.clickable)}
      role="group"
      aria-label={label}
      data-sci-interactive
      onKeyDown={onKeyDown}
      onClick={onClick}
      onPointerDown={(e) => {
        down.current = indexOf(e.target);
      }}
      onPointerUp={onPointerUp}
    >
      {parts}
    </div>
  );
}
