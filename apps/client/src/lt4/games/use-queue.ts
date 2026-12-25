// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Züge gelten sofort im Browser und gehen gesammelt an den Server, der sie nachrechnet. Lehnt er sie ab
// oder kommt durch „Rückgängig" ein früherer Stand, gilt wieder seiner.
import { useEffect, useReducer, useRef } from "react";

interface Local<R, S> {
  run: R;
  base: number;
  queue: S[];
  tries: number;
}
export function useQueue<R extends { n: number }, S, X>({ view, run, done, busy, myTurn, send, apply }: {
  view: unknown;
  /** eigener Stand vom Server */
  run: R | null;
  done: boolean;
  busy: boolean;
  myTurn: boolean;
  send: (from: number, steps: S[]) => void;
  /** führt einen Zug aus, null = geht nicht */
  apply: (run: R, step: S) => X | null;
}) {
  const [, draw] = useReducer((x: number) => x + 1, 0);
  const g = useRef<Local<R, S> | null>(null);
  const fresh = (r: R): Local<R, S> => ({ run: structuredClone(r), base: r.n, queue: [], tries: 0 });
  if (!g.current && run) g.current = fresh(run);
  useEffect(() => {
    const s = g.current;
    if (!s || !run) return;
    const ok = run.n - s.base;
    if (ok < 0 || ok > s.queue.length || done) g.current = run.n === s.run.n ? { ...s, base: run.n, queue: [] } : fresh(run);
    else if (ok) Object.assign(s, { queue: s.queue.slice(ok), base: run.n, tries: 0 });
    draw();
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
  const waiting = g.current?.queue.length ?? 0;
  useEffect(() => {
    const s = g.current;
    if (busy || !myTurn || !s?.queue.length) return;
    if (++s.tries > 3) {
      g.current = fresh(run!);
      draw();
    } else send(s.base, s.queue.slice(0, 50));
  }, [busy, view, waiting]); // eslint-disable-line react-hooks/exhaustive-deps
  const play = (step: S): X | null => {
    const s = g.current;
    if (!s || !myTurn) return null;
    const r = apply(s.run, step);
    if (r === null) return null;
    s.queue = [...s.queue, step];
    draw();
    return r;
  };
  return { run: g.current?.run ?? null, play };
}
