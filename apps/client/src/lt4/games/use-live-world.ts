// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Echtzeitspiele auf dem Rundengerüst des Servers (engines/rounds.ts): Der Browser rechnet ab dem
// gesicherten Stand weiter, eigene Eingaben gelten sofort.
import { useCallback, useEffect, useRef } from "react";
import { BoardProps } from "./board-types";
import { playSound } from "./game-sound";

interface Input {
  k: number;
  s: number;
}
/**
 * Eigene Eingaben, die der Server noch nicht kennt. Eine Eingabe gilt, bis er sie bestätigt oder ihr Schritt gesichert ist.
 * Sie muss dafür dieselben Felder haben wie beim Server, sonst zählt sie doppelt.
 */
export function unconfirmed<I extends Input>(own: I[], turns: I[], saved: number): I[] {
  const same = (a: any, b: any) => a.s === b.s && a.k === b.k && Object.keys(b).every((x) => JSON.stringify(a[x]) === JSON.stringify(b[x]));
  const left = [...turns];
  return own.filter((o) => {
    if (o.k < saved) return false;
    const i = left.findIndex((x) => same(x, o));
    if (i >= 0) left.splice(i, 1);
    return i < 0;
  });
}
export function useLiveWorld<W extends { tick: number }, I extends Input>(p: BoardProps, g: {
  copy: (w: W) => W;
  run: (w: W, inputs: I[], tick: number) => void;
  over: (w: W) => boolean;
  ticks: (w: W, ms: number) => number;
  time: (w: W, tick: number) => number;
}) {
  const { view, seat, move, clockOffset, game } = p;
  const own = useRef<I[]>([]);
  const world = useRef<W>(view.base);
  const before = useRef<W>(view.base);
  const offset = useRef(clockOffset);
  // Je schneller die Antwort kam, desto genauer die Uhr: den größten Wert behalten
  offset.current = Math.max(offset.current, clockOffset);
  const second = useRef(0);
  const live = useRef({ view, move, running: false, g });
  live.current = { view, move, running: game.status === "running" && !view.pause, g };
  useEffect(() => {
    const v = live.current.view;
    own.current = unconfirmed(own.current, v.turns as I[], v.base.tick);
    world.current = live.current.g.copy(v.base);
    before.current = world.current;
  }, [view]);
  /** Rechnet bis jetzt weiter. part = Anteil des laufenden Schritts */
  const advance = useCallback(() => {
    const { view: v, g: x } = live.current;
    const w = world.current;
    const ms = Date.now() + offset.current - v.start;
    const tick = Math.min(x.ticks(w, ms), w.tick + 600);
    // 3, 2, 1, los
    const wait = Math.max(0, Math.ceil(-ms / 1000));
    if (wait !== second.current && live.current.running) playSound(wait ? "count" : "go");
    second.current = wait;
    const inputs = [...v.turns, ...own.current] as I[];
    if (tick > w.tick && !x.over(w)) {
      x.run(w, inputs, tick - 1);
      before.current = x.copy(w);
      x.run(w, inputs, tick);
    }
    const from = x.time(w, w.tick);
    const part = x.over(w) ? 1 : Math.max(0, Math.min(1, (ms - from) / (x.time(w, w.tick + 1) - from)));
    return { w, before: before.current, ms, part };
  }, []);
  /** Eingabe für Schritt k (ab jetzt) */
  const push = useCallback((input: Omit<I, "k" | "s">, later = 0) => {
    const { move: send, running } = live.current;
    if (!running || seat === null) return;
    const k = world.current.tick + later;
    own.current.push({ ...input, k, s: seat } as I);
    send({ t: "turn", k, ...input });
  }, [seat]);
  return { world, own, advance, push, running: live.current.running, isRunning: () => live.current.running };
}
