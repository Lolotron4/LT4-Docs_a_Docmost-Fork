// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Kaltgang im Browser (Muster wie use-patterns.ts): Das Rechenzentrum läuft hier sofort weiter, Befehle gehen gesammelt mit
// ihrer Schrittnummer an den Server. Aus seiner Antwort wird der Stand neu aufgebaut und bis jetzt weitergerechnet.
import { useCallback, useEffect, useRef } from "react";
import { CA_HZ, caApply, CaCommand, caLoad, caOver, caRun, CaSave, caStep, CaWorld } from "@docmost/editor-ext";

const TICK = 1000 / CA_HZ;
const SEND_MS = 400;
/** Auch ohne Befehle so oft melden, damit der Server mitkommt */
const BEAT_MS = 8_000;
const SHOW_MS = 15_000;
/** So oft sehen die anderen im gemeinsamen Rechenzentrum, wo die eigene Figur steht */
const POSE_MS = 1_500;
/** So weit darf der Browser ohne Antwort vorausrechnen; der Server holt höchstens eine Minute nach */
const AHEAD = 275;
const CHUNK = 60;

interface Local {
  w: CaWorld;
  /** bestätigter Schritt und bestätigte Befehle; queue enthält alles danach */
  t: number;
  base: number;
  queue: CaCommand[];
  sent: boolean;
  tries: number;
  due: number;
  last: number;
  rest: number;
}

export function useColdaisle({ own, n, busy, active, coop, others, paused, pose, send }: {
  own: CaSave;
  /** so viele eigene Befehle hat der Server ausgeführt */
  n: number;
  busy: boolean;
  active: boolean;
  coop: boolean;
  others: boolean;
  /** Pause: Die Zeit steht, Befehle gehen weiter */
  paused: boolean;
  pose: () => number[] | null;
  send: (m: object) => void;
}) {
  const g = useRef<Local | null>(null);
  if (!g.current) {
    const w = caLoad(own);
    g.current = { w, t: w.s.t, base: n, queue: [], sent: false, tries: 0, due: performance.now() + 1500, last: performance.now(), rest: 0 };
  }
  const shown = useRef(0);
  const stood = useRef("");

  useEffect(() => {
    const s = g.current!;
    const done = n - s.base;
    s.queue = done < 0 || done > s.queue.length ? [] : s.queue.slice(done);
    s.base = n;
    s.t = own.t;
    s.sent = false;
    s.tries = 0;
    const w = caLoad(own);
    if (active) caRun(w, s.queue, Math.max(own.t, Math.min(s.w.s.t, own.t + AHEAD)));
    else s.queue = [];
    s.w = w;
    if (s.queue.length) s.due = Math.min(s.due, performance.now() + SEND_MS);
  }, [own, n, active]);

  const advance = useCallback(() => {
    const s = g.current!;
    const now = performance.now();
    const pass = Math.min(60_000, now - s.last);
    s.last = now;
    if (!live.current.active || caOver(s.w.s)) return { w: s.w, part: 1, stuck: false };
    if (live.current.paused) return { w: s.w, part: s.rest, stuck: false };
    s.rest += pass / TICK;
    let steps = Math.floor(s.rest);
    s.rest -= steps;
    const stuck = s.w.s.t + steps > s.t + AHEAD;
    if (stuck) steps = Math.max(0, s.t + AHEAD - s.w.s.t);
    for (let k = 0; k < steps && !caOver(s.w.s); k++) caStep(s.w);
    if (steps && caOver(s.w.s)) s.due = Math.min(s.due, now + SEND_MS);
    return { w: s.w, part: stuck ? 1 : s.rest, stuck };
  }, []);

  const post = () => {
    const s = g.current!;
    const q = s.queue.slice(0, CHUNK);
    const now = performance.now();
    const pos = coop && others ? pose() : null;
    const moved = !!pos && pos.join() !== stood.current;
    if (pos) stood.current = pos.join();
    const show = (coop && others && (q.length > 0 || moved)) || (others && now - shown.current > SHOW_MS) || caOver(s.w.s);
    if (show) shown.current = now;
    Object.assign(s, { sent: true, due: now + BEAT_MS });
    // Nicht über Befehle hinausrechnen, die erst mit dem nächsten Paket kommen
    send({ t: "go", from: s.base, to: s.queue[CHUNK]?.[1] ?? s.w.s.t, q, ...(pos ? { pos } : {}), ...(show ? { show: true } : {}) });
  };
  const beat = () => {
    if (!active) return;
    advance();
    const s = g.current!;
    const now = performance.now();
    if (busy) return;
    const walked = coop && others && now - shown.current > POSE_MS && (pose()?.join() ?? stood.current) !== stood.current;
    if (now < s.due && !walked) return;
    // Nichts zurückgekommen: noch ein paarmal versuchen, dann gilt der Stand des Servers
    if (s.sent && s.queue.length && ++s.tries > 5) Object.assign(s, { queue: [], tries: 0 });
    post();
    if (s.queue.length) s.due = performance.now() + 2_000;
  };
  const live = useRef({ active, paused, beat, post });
  live.current = { active, paused, beat, post };
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => live.current.beat(), 100);
    const save = () => live.current.post();
    const hide = () => document.hidden && save();
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", hide);
      save();
    };
  }, [active]);

  return {
    /** Stand jetzt; part = Bruchteil bis zum nächsten Schritt */
    advance,
    world: () => g.current!.w,
    act: (...commands: [string, ...number[]][]) => {
      const s = g.current!;
      if (!active || caOver(s.w.s)) return;
      for (const [kind, ...x] of commands) {
        const step = [kind, s.w.s.t, ...x] as CaCommand;
        caApply(s.w, step);
        s.queue.push(step);
      }
      s.due = Math.min(s.due, performance.now() + SEND_MS);
    },
    /** Alles sofort an den Server schicken, z. B. vor dem Speichern */
    sync: () => active && post(),
  };
}
