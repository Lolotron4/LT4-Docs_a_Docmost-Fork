// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { useEffect, useRef, useState } from "react";

const SAVE_MS = 400;
const RESEND_MS = 5000;

/**
 * Text beim Tippen örtlich halten und gesammelt ins Dokument schreiben. Alle
 * Karten stehen in einem Attribut: Tippt gleichzeitig jemand in einem anderen
 * Feld, kann dessen Stand unseren überholen. Steht hier wieder genau der Text
 * von vor der letzten Änderung, wird unserer noch einmal gesendet.
 */
export function useDraft(value: string, onCommit: (v: string) => void) {
  const [local, setLocal] = useState(value);
  const localRef = useRef(value);
  const sent = useRef(value);
  const before = useRef({ value, at: 0 });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focused = useRef(false);
  const commit = useRef(onCommit);
  commit.current = onCommit;
  const shown = useRef(value);
  shown.current = value;

  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (localRef.current === sent.current) return;
    before.current = { value: sent.current, at: Date.now() };
    sent.current = localRef.current;
    commit.current(localRef.current);
  };
  const take = (v: string) => {
    sent.current = v;
    localRef.current = v;
    setLocal(v);
  };

  useEffect(() => {
    if (value === sent.current) return;
    if (value === before.current.value && Date.now() - before.current.at < RESEND_MS) {
      sent.current = value;
      if (!timer.current) timer.current = setTimeout(flush, 100 + Math.random() * 400);
      return;
    }
    if (!focused.current) take(value);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      if (timer.current) flush();
    },
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );

  return {
    local,
    flush,
    change: (v: string) => {
      setLocal(v);
      localRef.current = v;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_MS);
    },
    onFocus: () => {
      focused.current = true;
    },
    onBlur: () => {
      focused.current = false;
      const typed = localRef.current !== sent.current;
      flush();
      // Nichts getippt, aber jemand anderes hat das Feld inzwischen geändert
      if (!typed && shown.current !== sent.current) take(shown.current);
    },
  };
}
