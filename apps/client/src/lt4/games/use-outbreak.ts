// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Sperrstunde": rechnet die Stadt im Browser aus den Befehlen aus, die der Server verteilt. Kommt ein Befehl für
// einen schon gezeigten Schritt an, geht es vom letzten gemerkten Stand davor neu los.
import { useCallback, useEffect, useRef } from "react";
import { copyOutbreak, newOutbreak, OUTBREAK_HZ, OutbreakEvent, outbreakEnd, OutbreakOrder, OutbreakSetup, OutbreakWorld, runOutbreak } from "@docmost/editor-ext";

export interface OutbreakCityView {
  id: string;
  started: boolean;
  tick: number;
  at: number;
  rate: number;
  orders: OutbreakOrder[];
  end: { t: number; alive: number; count: number[]; history: number[][] } | null;
}
const KEEP_EVERY = 10;
const KEEP = 14;
/** So lange darf das Rechnen je Bild dauern (ms) */
const BUDGET = 12;

export function useOutbreak(set: OutbreakSetup, city: OutbreakCityView, clockOffset: number) {
  const first = useRef<OutbreakWorld | null>(null);
  if (!first.current) first.current = newOutbreak(set);
  const world = useRef<OutbreakWorld>(first.current);
  if (world.current === first.current) world.current = copyOutbreak(first.current);
  const kept = useRef<OutbreakWorld[]>([]);
  const seen = useRef(0);
  const offset = useRef(clockOffset);
  // Je schneller die Antwort kam, desto genauer die Uhr: den größten Wert behalten
  offset.current = Math.max(offset.current, clockOffset);
  const live = useRef(city);
  live.current = city;
  useEffect(() => {
    seen.current = world.current.t;
  }, []);
  /** Rechnet bis jetzt weiter. part = Anteil des laufenden Schritts, behind = Schritte, die noch fehlen */
  const advance = useCallback(() => {
    const c = live.current;
    const exact = c.end ? c.end.t : Math.min(outbreakEnd(set), c.tick + Math.max(0, ((Date.now() + offset.current - c.at) * c.rate * OUTBREAK_HZ) / 1000));
    const goal = Math.floor(exact);
    const late = c.orders[world.current.done];
    if (late && late.k < world.current.t) {
      while (kept.current.length && kept.current[kept.current.length - 1].t > late.k) kept.current.pop();
      world.current = copyOutbreak(kept.current[kept.current.length - 1] ?? first.current!);
    }
    const w = world.current;
    const events: OutbreakEvent[] = [];
    const stop = performance.now() + BUDGET;
    runOutbreak(w, c.orders, w.t);
    while (w.t < goal && !w.over && performance.now() < stop) {
      runOutbreak(w, c.orders, w.t + 1);
      // Beim Aufholen zählt nur, was gerade eben passiert ist
      if (w.t > seen.current && goal - w.t < 12) events.push(...w.events);
      w.events = [];
      seen.current = Math.max(seen.current, w.t);
      if (w.t % KEEP_EVERY === 0) {
        kept.current.push(copyOutbreak(w));
        if (kept.current.length > KEEP) kept.current.shift();
      }
    }
    w.events = [];
    return { w, part: w.over || w.t !== goal || !c.rate ? 1 : exact - goal, events, behind: w.over ? 0 : Math.max(0, goal - w.t) };
  }, [set]);
  return { world, advance };
}
