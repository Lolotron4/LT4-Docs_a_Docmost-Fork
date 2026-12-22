// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Eingabefeld für einen Minecraft-Befehl: ein durchsichtiges <textarea> über
 * dem eingefärbten Text, dazu die Vorschlagsliste am Cursor. Tab übernimmt,
 * Pfeile wählen, Strg+Leertaste öffnet die Liste, Esc schließt sie.
 * Von Web und LT4-Docs-App genutzt (nur relative Importe).
 */
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { McData } from "./mc-data";
import { completeCommand, type Analysis, type Completion, type Suggestion } from "./mc-parser";
import classes from "./command-block.module.css";

const clsx = (...c: unknown[]) => c.filter(Boolean).join(" ");
const BRACKET_COLORS = 4;

/** Text mit Farben, unterstrichenen Fehlern und (für die Liste) einer Marke am Cursor */
export function HighlightedCommand({ value, analysis, markAt }: { value: string; analysis: Analysis | null; markAt?: number | null }) {
  const nodes = useMemo(() => {
    const cuts = new Set<number>([0, value.length]);
    const tokens = analysis?.tokens ?? [];
    const issues = (analysis?.issues ?? []).map((i) => ({ ...i, e: Math.max(i.e, i.s) }));
    for (const x of [...tokens, ...issues]) {
      cuts.add(Math.min(x.s, value.length));
      cuts.add(Math.min(x.e, value.length));
    }
    if (markAt != null) cuts.add(Math.min(markAt, value.length));
    const pts = [...cuts].sort((a, b) => a - b);
    const out: ReactNode[] = [];
    let ti = 0;
    for (let i = 0; i < pts.length; i++) {
      const s = pts[i];
      if (markAt === s) out.push(<span key="mark" data-mc-mark />);
      const e = pts[i + 1];
      if (e === undefined) break;
      while (ti < tokens.length && tokens[ti].e <= s) ti++;
      const tok = tokens[ti] && tokens[ti].s <= s ? tokens[ti] : null;
      const issue = issues.find((x) => x.s <= s && x.e >= e);
      const cls = clsx(
        tok && classes[`t_${tok.k}`],
        tok?.k === "bracket" && classes[`b${(tok.d ?? 0) % BRACKET_COLORS}`],
        issue && (issue.level === "error" ? classes.markError : classes.markWarn),
      );
      out.push(
        cls ? (
          <span key={s} className={cls}>
            {value.slice(s, e)}
          </span>
        ) : (
          value.slice(s, e)
        ),
      );
    }
    return out;
  }, [value, analysis, markAt]);
  return <>{nodes}</>;
}

export type CommandInputHandle = { insert: (text: string) => void; focus: () => void };

type Props = {
  value: string;
  analysis: Analysis | null;
  data: McData | null;
  onChange: (v: string) => void;
  onFocusChange: (focused: boolean) => void;
  onCompletion: (c: Completion | null) => void;
  ariaLabel: string;
  placeholder: string;
};

const PAIRS: Record<string, string> = { "{": "}", "[": "]", '"': '"' };

const CommandInput = forwardRef<CommandInputHandle, Props>(function CommandInput(
  { value, analysis, data, onChange, onFocusChange, onCompletion, ariaLabel, placeholder },
  handle,
) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const stack = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  /** Enter übernimmt nur, wenn vorher mit den Pfeilen gewählt wurde */
  const [picked, setPicked] = useState(false);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);

  const completion = useMemo(
    () => (data && cursor !== null ? completeCommand(value, Math.min(cursor, value.length), data) : null),
    [value, cursor, data],
  );
  useEffect(() => onCompletion(completion), [completion]); // eslint-disable-line react-hooks/exhaustive-deps
  const items = open && completion ? completion.items : [];
  const shown = items.length > 0;

  useEffect(() => {
    setActive(0);
    setPicked(false);
  }, [value, cursor]);

  // Liste unter die Stelle setzen, ab der ersetzt wird
  useLayoutEffect(() => {
    if (!shown || !stack.current) return setPlace(null);
    const mark = stack.current.querySelector("[data-mc-mark]");
    if (!mark) return;
    const box = stack.current.getBoundingClientRect();
    const m = mark.getBoundingClientRect();
    const width = 300;
    setPlace({ left: Math.max(0, Math.min(m.left - box.left, box.width - width)), top: m.bottom - box.top + 4 });
  }, [shown, completion?.from, value]);
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active, shown]);

  const sync = () => setCursor(ref.current ? ref.current.selectionEnd : null);

  /** Text ersetzen, so dass Strg+Z weiter funktioniert. */
  const replace = (s: number, e: number, text: string, back = 0) => {
    const ta = ref.current;
    if (!ta) return;
    ta.focus();
    ta.setSelectionRange(s, e);
    let ok = false;
    try {
      ok = document.execCommand(text ? "insertText" : "delete", false, text);
    } catch {
      ok = false;
    }
    if (!ok) {
      ta.setRangeText(text, s, e, "end");
      onChange(ta.value);
    }
    if (back) ta.setSelectionRange(s + text.length - back, s + text.length - back);
    sync();
  };

  useImperativeHandle(handle, () => ({
    insert: (text) => {
      const ta = ref.current;
      if (ta) replace(ta.selectionStart, ta.selectionEnd, text);
    },
    focus: () => ref.current?.focus(),
  }));

  const accept = (it: Suggestion) => {
    const ta = ref.current;
    if (!ta || !completion || !data) return;
    let end = ta.selectionEnd;
    // Rest des Wortes hinter dem Cursor mit ersetzen
    while (end < value.length && /[A-Za-z0-9_\-./:]/.test(value[end])) end++;
    if (it.value.length > 1 && it.value.endsWith('"') && value[end] === '"') end++;
    if (it.value.endsWith("=") && value[end] === "=") end++;
    let text = it.value;
    if (it.kind === "literal" && !/\s/.test(value[end] ?? "")) {
      // Leerzeichen anhängen, wenn der Befehl noch weitergeht
      const next = completeCommand(`${value.slice(0, completion.from)}${text} `, completion.from + text.length + 1, data);
      if (next.items.length || next.hints.length) text += " ";
    }
    replace(completion.from, end, text);
    setOpen(true);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    const { selectionStart: s, selectionEnd: end } = ta;
    if ((e.ctrlKey || e.metaKey) && e.code === "Space") {
      e.preventDefault();
      sync();
      setOpen(true);
      return;
    }
    if (e.key === "Escape") {
      if (shown) {
        e.stopPropagation();
        setOpen(false);
      } else ta.blur();
      return;
    }
    if (shown) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const d = e.key === "ArrowDown" ? 1 : -1;
        setActive((a) => (a + d + items.length) % items.length);
        setPicked(true);
        return;
      }
      if ((e.key === "Tab" && !e.shiftKey) || (e.key === "Enter" && picked)) {
        e.preventDefault();
        accept(items[Math.min(active, items.length - 1)]);
        return;
      }
    }
    if (e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing) return;
    const nextCh = value[end] ?? "";
    if (e.key === "Enter") {
      e.preventDefault();
      setOpen(false);
      const line = value.slice(value.lastIndexOf("\n", s - 1) + 1, s);
      const indent = /^ */.exec(line)![0];
      const opens = /[{[]\s*$/.test(line);
      if (opens && /[}\]]/.test(nextCh)) replace(s, end, `\n${indent}  \n${indent}`, indent.length + 1);
      else replace(s, end, `\n${indent}${opens || !line.trim().includes(" ") ? "  " : ""}`);
      return;
    }
    // Klammern und Anführungszeichen paarweise
    if (s === end && /^[}\]"]$/.test(e.key) && nextCh === e.key) {
      e.preventDefault();
      ta.setSelectionRange(s + 1, s + 1);
      sync();
      return;
    }
    if (PAIRS[e.key] && s === end && /^$|[\s}\],]/.test(nextCh) && !(e.key === '"' && /[\w"\\]/.test(value[s - 1] ?? ""))) {
      e.preventDefault();
      replace(s, end, e.key + PAIRS[e.key], 1);
      setOpen(true);
      return;
    }
    if (e.key === "Backspace" && s === end && s > 0 && PAIRS[value[s - 1]] && PAIRS[value[s - 1]] === nextCh) {
      e.preventDefault();
      replace(s - 1, s + 1, "");
    }
  };

  return (
    <div className={classes.stack} ref={stack} data-mc-interactive>
      <pre className={classes.code} aria-hidden>
        <HighlightedCommand value={value} analysis={analysis} markAt={shown ? completion!.from : null} />
        {"\n"}
      </pre>
      <textarea
        ref={ref}
        className={classes.textarea}
        value={value}
        rows={1}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        aria-label={ariaLabel}
        aria-autocomplete="list"
        placeholder={placeholder}
        onChange={(e) => {
          onChange(e.target.value);
          setCursor(e.target.selectionEnd);
          setOpen(true);
        }}
        onSelect={sync}
        onKeyDown={onKeyDown}
        onClick={() => {
          sync();
          setOpen(!value);
        }}
        onFocus={() => {
          sync();
          onFocusChange(true);
        }}
        onBlur={() => {
          setOpen(false);
          setCursor(null);
          onFocusChange(false);
        }}
      />
      {shown && place && (
        <div
          ref={listRef}
          className={classes.suggestions}
          style={place}
          role="listbox"
          // Fokus im Textfeld lassen
          onMouseDown={(e) => e.preventDefault()}
        >
          {items.map((it, i) => (
            <div
              key={it.value}
              role="option"
              aria-selected={i === active}
              className={clsx(classes.suggestion, i === active && classes.suggestionActive)}
              onClick={() => accept(it)}
            >
              <span className={clsx(classes.sugDot, classes[`sug_${it.kind}`])} />
              <span className={classes.sugText}>{it.value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

export default CommandInput;
