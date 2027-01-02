// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Strippenzieher im Browser: Schritte gelten sofort und gehen gebündelt an den Server. Aus seiner Antwort wird der
// Stand neu aufgebaut; was jemand anderes schneller erledigt hat, verschwindet dabei wieder.
import { useEffect, useRef } from "react";
import { hpOver, HpStep, hpStep, HpWorld } from "@docmost/editor-ext";

const SEND_MS = 350;
/** So oft geht in einer gemeinsamen Halle der eigene Standort mit, wenn man läuft */
const WALK_MS = 2_500;
/** So oft sehen die anderen beim Wettlauf den Zwischenstand */
const SHOW_MS = 15_000;
/** Reine Zeitmeldungen haben es nicht eilig */
const TICK_SEND_MS = 8_000;
const RETRY_MS = 2_500;
const CHUNK = 50;

interface Local {
  w: HpWorld;
  /** bestätigte Schritte; queue enthält alles danach */
  base: number;
  queue: HpStep[];
  due: number;
  sent: boolean;
  tries: number;
  /** zuletzt gemeldeter Standort */
  pos: [number, number, number];
  walk: number;
}

export function useHeap({ own, n, place, busy, active, coop, others, clockOffset, send }: {
  own: HpWorld;
  /** so viele eigene Schritte hat der Server verarbeitet */
  n: number;
  /** eigener Platz in der Halle */
  place: number;
  busy: boolean;
  active: boolean;
  coop: boolean;
  others: boolean;
  clockOffset: number;
  send: (m: object) => void;
}) {
  const g = useRef<Local | null>(null);
  if (!g.current) g.current = { w: structuredClone(own), base: n, queue: [], due: Infinity, sent: false, tries: 0, pos: own.players[place].pos, walk: 0 };
  /** Standort in der Ansicht, von außen gesetzt */
  const here = useRef<[number, number, number]>(own.players[place].pos);
  const shown = useRef(0);

  useEffect(() => {
    const s = g.current!;
    const done = n - s.base;
    s.queue = done < 0 || done > s.queue.length || !active ? [] : s.queue.slice(done);
    s.base = n;
    s.sent = false;
    s.tries = 0;
    s.w = structuredClone(own);
    for (const step of s.queue) hpStep(s.w, place, step);
    s.due = s.queue.length ? Math.min(s.due, performance.now() + SEND_MS) : Infinity;
  }, [own, n, active, place]);

  const post = () => {
    const s = g.current!;
    const now = performance.now();
    const q = s.queue.slice(0, CHUNK);
    const show = others && (coop || hpOver(s.w) || now - shown.current > SHOW_MS);
    if (show) shown.current = now;
    Object.assign(s, { sent: true, due: q.length ? now + RETRY_MS : Infinity, pos: here.current, walk: now });
    send({ t: "go", from: s.base, q, hall: s.w.hall, pos: here.current, ...(show ? { show: true } : {}) });
  };
  const beat = () => {
    const s = g.current!;
    const now = performance.now();
    if (!active || busy) return;
    const moved = Math.abs(s.pos[0] - here.current[0]) + Math.abs(s.pos[1] - here.current[1]) > 0.4;
    if (now < s.due && !(coop && others && moved && now - s.walk > WALK_MS)) return;
    // Nichts zurückgekommen: in größeren Abständen weiter versuchen
    if (s.sent && s.queue.length) s.tries++;
    post();
    s.due += Math.min(15_000, s.tries * 2_000);
  };
  const live = useRef({ beat, post, active });
  live.current = { beat, post, active };
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => live.current.beat(), 100);
    // Ist das Spiel gerade zu Ende gegangen, nimmt der Server nichts mehr an
    const save = () => live.current.active && g.current!.queue.length && live.current.post();
    const hide = () => document.hidden && save();
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", hide);
      save();
    };
  }, [active]);

  return {
    here,
    world: () => g.current!.w,
    /** Uhrzeit des Servers */
    now: () => Math.round(Date.now() + clockOffset),
    act: (kind: HpStep[0], value = 0) => {
      const s = g.current!;
      if (!active) return null;
      const step: HpStep = [kind, Math.max(s.w.players[place].t, Math.round(Date.now() + clockOffset)), s.w.hall, value];
      const e = hpStep(s.w, place, step);
      if (!e) return null;
      s.queue.push(step);
      s.due = Math.min(s.due, performance.now() + (e === "tick" ? TICK_SEND_MS : SEND_MS));
      return e;
    },
    /** Alles sofort an den Server schicken, z. B. vor dem Speichern */
    sync: () => active && post(),
  };
}
