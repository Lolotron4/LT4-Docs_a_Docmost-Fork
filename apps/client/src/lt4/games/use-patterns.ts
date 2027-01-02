// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Musterwerk im Browser: Die Fabrik läuft hier sofort weiter, Befehle gehen gesammelt mit ihrer Schrittnummer an
// den Server. Aus seiner Antwort wird der Stand neu aufgebaut und mit den offenen Befehlen bis jetzt gerechnet.
import { useCallback, useEffect, useRef } from "react";
import { PW_HZ, pwApply, PwCommand, pwLoad, pwOver, PwPlaced, pwRun, PwSave, pwStep, PwWorld } from "@docmost/editor-ext";

const TICK = 1000 / PW_HZ;
const SEND_MS = 400;
/** Auch ohne Befehle so oft melden, damit der Server mitkommt */
const BEAT_MS = 8_000;
const SHOW_MS = 15_000;
/** So weit darf der Browser ohne Antwort vorausrechnen; der Server holt höchstens eine Minute nach */
const AHEAD = 550;
const CHUNK = 60;

interface Local {
  w: PwWorld;
  /** bestätigter Schritt und bestätigte Befehle; queue enthält alles danach */
  t: number;
  base: number;
  queue: PwCommand[];
  sent: boolean;
  tries: number;
  due: number;
  /** Wege vor dem letzten Schritt, für flüssige Bewegung */
  was: { a: Int32Array; b: Int32Array; w: Int32Array; d: Int32Array };
  last: number;
  rest: number;
}
const before = (w: PwWorld) => ({ a: w.a.slice(), b: w.b.slice(), w: w.w.slice(), d: w.d.slice() });

export function usePatterns({ own, n, busy, active, coop, others, send }: {
  own: PwSave;
  /** so viele eigene Befehle hat der Server ausgeführt */
  n: number;
  busy: boolean;
  active: boolean;
  coop: boolean;
  others: boolean;
  send: (m: object) => void;
}) {
  const g = useRef<Local | null>(null);
  if (!g.current) {
    const w = pwLoad(own);
    g.current = { w, t: w.t, base: n, queue: [], sent: false, tries: 0, due: performance.now() + 1500, was: before(w), last: performance.now(), rest: 0 };
  }
  const shown = useRef(0);

  useEffect(() => {
    const s = g.current!;
    const done = n - s.base;
    s.queue = done < 0 || done > s.queue.length ? [] : s.queue.slice(done);
    s.base = n;
    s.t = own.t;
    s.sent = false;
    s.tries = 0;
    const w = pwLoad(own);
    if (active) {
      const until = Math.max(own.t, Math.min(s.w.t, own.t + AHEAD));
      pwRun(w, s.queue, until);
    } else s.queue = [];
    s.w = w;
    if (s.queue.length) s.due = Math.min(s.due, performance.now() + SEND_MS);
  }, [own, n, active]);

  const advance = useCallback(() => {
    const s = g.current!;
    const now = performance.now();
    const pass = Math.min(60_000, now - s.last);
    s.last = now;
    if (!live.current.active || pwOver(s.w)) return { w: s.w, was: s.was, part: 1, stuck: false };
    s.rest += pass / TICK;
    let steps = Math.floor(s.rest);
    s.rest -= steps;
    const stuck = s.w.t + steps > s.t + AHEAD;
    if (stuck) steps = Math.max(0, s.t + AHEAD - s.w.t);
    const order = s.w.order;
    for (let k = 0; k < steps && !pwOver(s.w); k++) {
      if (k === steps - 1) s.was = before(s.w);
      pwStep(s.w);
    }
    if (s.w.order > order || (steps && pwOver(s.w))) s.due = Math.min(s.due, now + SEND_MS);
    return { w: s.w, was: s.was, part: stuck ? 1 : s.rest, stuck };
  }, []);

  const post = () => {
    const s = g.current!;
    const q = s.queue.slice(0, CHUNK);
    const now = performance.now();
    const show = (coop && q.length > 0) || (others && now - shown.current > SHOW_MS) || pwOver(s.w);
    if (show) shown.current = now;
    Object.assign(s, { sent: true, due: now + BEAT_MS });
    // Nicht über Befehle hinausrechnen, die erst mit dem nächsten Paket kommen
    send({ t: "go", from: s.base, to: s.queue[CHUNK]?.[1] ?? s.w.t, q, ...(show ? { show: true } : {}) });
  };
  const beat = () => {
    if (!active) return;
    advance();
    const s = g.current!;
    if (busy || performance.now() < s.due) return;
    // Nichts zurückgekommen: noch ein paarmal versuchen, dann gilt der Stand des Servers
    if (s.sent && s.queue.length && ++s.tries > 5) Object.assign(s, { queue: [], tries: 0 });
    post();
    if (s.queue.length) s.due = performance.now() + 2_000;
  };
  const live = useRef({ active, beat, post });
  live.current = { active, beat, post };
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
    act: (...commands: (["b", PwPlaced[]] | ["d", number[]] | ["u", number] | ["f", number, number] | ["m", number])[]) => {
      const s = g.current!;
      if (!active || pwOver(s.w)) return;
      for (const [kind, ...x] of commands) {
        const step = [kind, s.w.t, ...x] as PwCommand;
        pwApply(s.w, step);
        s.queue.push(step);
      }
      s.due = Math.min(s.due, performance.now() + SEND_MS);
    },
    /** Alles sofort an den Server schicken, z. B. vor dem Speichern */
    sync: () => active && post(),
  };
}
