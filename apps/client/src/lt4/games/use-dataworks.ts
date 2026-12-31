// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Datenwerk im Browser: Schritte gelten sofort und gehen gesammelt an den Server, der sie mit denselben
// Uhrzeiten nachrechnet (Muster wie use-clicker.ts, nur ohne Klicks).
import { useEffect, useReducer, useRef } from "react";
import { DwResult, DwRun, dwStep, DwStep, dwTo } from "@docmost/editor-ext";

const SEND_MS = 700;
const BEAT_MS = 60_000;
const SHOW_MS = 8_000;
const AWAY_MS = 5 * 60_000;

interface Local {
  run: DwRun;
  /** bestätigte Schritte; queue enthält alles danach */
  base: number;
  queue: DwStep[];
  /** spätestens dann senden */
  due: number;
  /** seit der letzten Antwort gesendet; so oft ohne Erfolg */
  sent: boolean;
  tries: number;
  /** Zeit um oder Ziel erreicht: der letzte Schritt ist unterwegs */
  over: boolean;
}
const fresh = (run: DwRun): Local => ({ run: structuredClone(run), base: run.n, queue: [], due: Infinity, sent: false, tries: 0, over: false });

export function useDataworks({ view, own, busy, active, others, clockOffset, send, onResult }: {
  view: { seed: number; goal: number; limit: number };
  own: { run: DwRun; done: boolean } | null;
  busy: boolean;
  active: boolean;
  others: boolean;
  clockOffset: number;
  send: (m: object) => void;
  onResult: (r: DwResult, step: DwStep) => void;
}) {
  const [, draw] = useReducer((x: number) => x + 1, 0);
  const g = useRef<Local | null>(null);
  if (!g.current && own) g.current = fresh(own.run);
  const clock = () => Date.now() + clockOffset;
  const shown = useRef(0);
  const wait = useRef(0);
  const endAt = (r: DwRun) => (view.limit && r.start ? r.start + view.limit : Infinity);

  const away = useRef<number | null>(null);
  if (away.current === null) {
    away.current = 0;
    if (own?.run.start && active && clock() - own.run.t > AWAY_MS) {
      const later = { ...own.run };
      dwTo(later, Math.min(clock(), endAt(later)));
      away.current = later.total - own.run.total;
    }
  }

  /** Führt einen Schritt aus und merkt ihn zum Senden vor */
  const apply = (s: Local, kind: DwStep[0], values: number[]): boolean => {
    if (s.over) return false;
    // Nie hinter den letzten Schritt zurück, auch wenn die Uhr neu gestellt wurde
    const step: DwStep = [kind, Math.max(s.run.t, Math.min(Math.round(clock()), endAt(s.run) - 1)), ...values];
    const next = structuredClone(s.run);
    const r = dwStep(next, view.seed, step);
    if (!r) return false;
    s.run = next;
    s.queue.push(step);
    s.due = Math.min(s.due, Date.now() + SEND_MS);
    if (view.goal && s.run.total >= view.goal) Object.assign(s, { over: true, due: 0 });
    onResult(r, step);
    return true;
  };
  const post = (s: Local) => {
    if (!s.queue.length) return;
    const show = others && Date.now() - shown.current > SHOW_MS;
    if (show) shown.current = Date.now();
    Object.assign(s, { sent: true, due: Infinity });
    send({ t: "go", from: s.base, q: s.queue.slice(0, 200), ...(show || s.over ? { show: true } : {}) });
  };

  // Antwort des Servers übernehmen
  useEffect(() => {
    const s = g.current;
    if (!s || !own) return;
    const ok = own.run.n - s.base;
    if (own.done || ok < 0 || ok > s.queue.length) g.current = fresh(own.run);
    else if (ok) {
      Object.assign(s, { base: own.run.n, queue: s.queue.slice(ok), sent: false, tries: 0 });
      wait.current = 0;
      if (s.queue.length) s.due = Math.min(s.due, Date.now() + SEND_MS);
      else Object.assign(s, { run: structuredClone(own.run), over: false });
    } else if (s.sent && !busy) {
      // Abgelehnt: noch zweimal versuchen, dann gilt der Stand des Servers
      s.sent = false;
      if (++s.tries > 2) g.current = fresh(own.run);
      else s.due = Date.now() + SEND_MS;
    }
    draw();
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  const beat = () => {
    const s = g.current;
    if (!s || !active) return;
    const now = clock();
    if (s.run.start && !s.over) {
      const live = { ...s.run };
      dwTo(live, Math.min(now, endAt(live)));
      if (now >= endAt(s.run)) {
        s.queue.push(["h", endAt(s.run)]);
        Object.assign(s, { over: true, due: 0 });
      } else if (now - s.run.t > BEAT_MS || (view.goal && live.total >= view.goal)) apply(s, "h", []);
    }
    // Ohne Verbindung in immer größeren Abständen weiter versuchen
    if (!busy && s.sent && s.due === Infinity && s.queue.length) {
      wait.current = Math.min(15_000, wait.current * 2 || 2_000);
      s.due = Date.now() + wait.current;
    }
    if (!busy && Date.now() >= s.due) post(s);
    draw();
  };
  const live = useRef({ beat, post });
  live.current = { beat, post };
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => live.current.beat(), 200);
    const save = () => g.current && !g.current.over && live.current.post(g.current);
    const hide = () => document.hidden && save();
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", hide);
      save();
    };
  }, [active]);

  const s = g.current;
  const now = clock();
  let run: DwRun | null = null;
  if (s) {
    run = { ...s.run };
    if (active) dwTo(run, Math.min(now, endAt(run)));
  }
  return {
    /** Stand jetzt, mit laufendem Betrieb */
    run,
    now,
    /** Restzeit in ms */
    left: run && view.limit ? (run.start ? Math.max(0, endAt(run) - now) : view.limit) : null,
    away: away.current,
    over: !!s?.over,
    /** Alles sofort an den Server schicken, z. B. vor dem Speichern */
    sync: () => {
      if (!s || !active || s.over) return;
      if (busy) s.due = 0;
      else post(s);
    },
    act: (kind: DwStep[0], ...values: number[]) => {
      if (!s || !active) return false;
      const ok = apply(s, kind, values);
      draw();
      return ok;
    },
  };
}
