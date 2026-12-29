// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Vormarsch": rechnet die Welt im Browser aus dem letzten Stand des Servers und den Befehlen seitdem. Kommt ein Befehl für einen
// schon gezeigten Schritt an, geht es vom letzten gemerkten Stand davor neu los. Weicht ein neuer Stand vom Server ab, gilt der.
import { useCallback, useEffect, useRef } from "react";
import { copyMarch, MARCH_HZ, MARCH_KEEP, marchEnd, MarchEvent, MarchOrder, MarchSetup, MarchWorld, newMarch, packMarch, runMarch, unpackMarch } from "@docmost/editor-ext";

export interface MarchView {
  set: MarchSetup;
  id: string;
  started: boolean;
  tick: number;
  at: number;
  rate: number;
  base: string | null;
  baseAt: number;
  orders: MarchOrder[];
  count: number;
  ready: boolean[];
  gone: boolean[];
  out: boolean[];
  until: number | null;
  end: { t: number; best: number[]; share: number[] } | null;
}
const KEEP = 14;
/** So lange darf das Rechnen je Bild dauern (ms) */
const BUDGET = 12;

/** Vor dem Start sind nur die Plätze der Menschen zu sehen */
const preview = (set: MarchSetup) => newMarch({ ...set, nations: 0, tribes: 0 });
export function useMarch(view: MarchView, clockOffset: number) {
  const live = useRef(view);
  live.current = view;
  const s = useRef<{ world: MarchWorld; floor: MarchWorld; kept: MarchWorld[]; from: string; orders: MarchOrder[]; seen: number } | null>(null);
  const load = (v: MarchView) => {
    const world = !v.started ? preview(v.set) : v.base ? unpackMarch(v.set, v.base) : newMarch(v.set);
    return { world, floor: copyMarch(world), kept: [], from: key(v), orders: [], seen: world.t };
  };
  s.current ??= load(view);
  const world = useRef(s.current.world);
  const offset = useRef(clockOffset);
  // Je schneller die Antwort kam, desto genauer die Uhr: den größten Wert behalten
  offset.current = Math.max(offset.current, clockOffset);

  /** Rechnet bis jetzt weiter. part = Anteil des laufenden Schritts, behind = Schritte, die noch fehlen */
  const advance = useCallback(() => {
    const v = live.current;
    const q = s.current!;
    if (key(v) !== q.from) {
      const next = load(v);
      const known = q.orders.length ? q.orders[q.orders.length - 1].n : q.floor.done;
      const old = q.kept.find((w) => w.t === next.world.t);
      const ours = q.from !== "" && v.started && v.base !== null && q.world.t >= next.world.t && known >= next.world.done && (!old || packMarch(old) === v.base);
      if (ours) Object.assign(q, { floor: next.floor, from: next.from });
      else s.current = Object.assign(q, next, { seen: v.started && v.base ? Math.max(q.seen, next.seen) : 0 });
    }
    const now = Date.now() + offset.current;
    if (!v.started) {
      world.current = q.world;
      return { w: q.world, part: 0, events: [] as MarchEvent[], behind: 0, wait: 0 };
    }
    const last = q.orders.length ? q.orders[q.orders.length - 1].n : 0;
    for (const o of v.orders) if (o.n > last) q.orders.push(o);
    const exact = v.end ? v.end.t : Math.min(marchEnd(v.set), v.tick + Math.max(0, ((now - v.at) * v.rate * MARCH_HZ) / 1000));
    const goal = Math.floor(exact);
    const late = q.orders.find((o) => o.n > q.world.done);
    if (late && late.k < q.world.t) {
      while (q.kept.length && q.kept[q.kept.length - 1].t > late.k) q.kept.pop();
      q.world = copyMarch(q.kept[q.kept.length - 1] ?? q.floor);
    }
    const w = q.world;
    const events: MarchEvent[] = [];
    const stop = performance.now() + BUDGET;
    runMarch(w, q.orders, w.t);
    while (w.t < goal && !w.over && performance.now() < stop) {
      runMarch(w, q.orders, w.t + 1);
      // Beim Aufholen zählt nur, was gerade eben passiert ist
      if (w.t > q.seen && goal - w.t < 12) events.push(...w.events);
      w.events = [];
      q.seen = Math.max(q.seen, w.t);
      if (w.t % MARCH_KEEP === 0) {
        q.kept.push(copyMarch(w));
        if (q.kept.length > KEEP) q.kept.shift();
      }
    }
    if (w.events.length) events.push(...w.events);
    w.events = [];
    world.current = w;
    return { w, part: w.over || w.t !== goal || !v.rate ? 1 : exact - goal, events, behind: w.over ? 0 : Math.max(0, goal - w.t), wait: v.tick ? 0 : Math.max(0, v.at - now) };
  }, []);
  useEffect(() => {
    // Beim ersten Bild keine alten Meldungen nachholen
    s.current!.seen = s.current!.world.t;
  }, []);
  return { world, advance };
}
/** Ändert sich, wenn neu geladen oder abgeglichen werden muss */
const key = (v: MarchView) => (v.started ? `${v.baseAt}` : v.set.homes.join());
