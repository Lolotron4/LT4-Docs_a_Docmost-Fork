// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Altgeld im Browser: Schritte gelten sofort und gehen gesammelt an den Server. Aus seiner Antwort wird der Stand
// neu aufgebaut, was noch unterwegs ist, kommt wieder obendrauf. So klappt auch ein gemeinsamer Tresor.
import { useEffect, useReducer, useRef } from "react";
import { vtGone, VT_PIECES, vtPlay, VtResult, VtRun, vtStep, VtStep, vtTo } from "@docmost/editor-ext";

const SEND_MS = 2_500;
const SEND_BUY = 600;
/** Gemeinsam sollen die anderen schneller sehen, was passiert */
const SEND_COOP = 1_200;
const BEAT_MS = 60_000;
const SHOW_MS = 10_000;
const AWAY_MS = 5 * 60_000;
const DRAW_MS = 200;
const CHUNK = 200;
const TRIES = 6;
const QUICK = "swdfmh";

interface Local {
  run: VtRun;
  /** bestätigte eigene Schritte; queue enthält alles danach */
  base: number;
  queue: VtStep[];
  due: number;
  sent: boolean;
  tries: number;
  /** Zeit um oder Ziel erreicht */
  over: boolean;
}

export function useVault({ view, me, busy, active, others, clockOffset, send, onResult }: {
  view: { own: VtRun; goal: number; limit: number; coop: boolean };
  /** eigene Nummer im Tresor */
  me: number;
  busy: boolean;
  active: boolean;
  others: boolean;
  clockOffset: number;
  send: (m: object) => void;
  onResult: (r: VtResult, step: VtStep) => void;
}) {
  const [, draw] = useReducer((x: number) => x + 1, 0);
  const g = useRef<Local | null>(null);
  if (!g.current) g.current = { run: structuredClone(view.own), base: view.own.people[me].n, queue: [], due: Infinity, sent: false, tries: 0, over: false };
  const offset = useRef(clockOffset);
  offset.current = clockOffset;
  const clock = () => Math.round(Date.now() + offset.current);
  const endAt = (r: VtRun) => (view.limit && r.start ? r.start + view.limit : Infinity);
  const shown = useRef(0);
  /** Bis hierhin gezeichnet; wird fünfmal pro Sekunde erneuert */
  const now = useRef<VtRun>(g.current.run);

  /** Was Drohnen und Maschinen erledigt haben, während das Fenster zu war */
  const away = useRef<number | null>(null);
  if (away.current === null) {
    away.current = 0;
    if (view.own.start && active && clock() - view.own.t > AWAY_MS) {
      const later = structuredClone(view.own);
      vtTo(later, Math.min(clock(), endAt(later)));
      away.current = vtGone(later) - vtGone(view.own);
    }
  }

  const refresh = () => {
    const r = structuredClone(g.current!.run);
    if (active) vtTo(r, Math.min(clock(), endAt(r)));
    now.current = r;
    draw();
  };

  // Antwort des Servers übernehmen und offene Schritte wieder draufrechnen
  useEffect(() => {
    const s = g.current!;
    const n = view.own.people[me].n;
    const ok = n - s.base;
    if (ok || !s.sent) s.tries = 0;
    s.queue = !active || ok < 0 || ok > s.queue.length ? [] : s.queue.slice(ok);
    s.base = n;
    s.sent = false;
    s.run = structuredClone(view.own);
    for (const step of s.queue) vtPlay(s.run, me, step);
    s.over = s.over && s.queue.length > 0;
    s.due = s.queue.length ? Math.min(s.due, Date.now() + SEND_BUY) : Infinity;
    refresh();
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = (kind: VtStep[0], a?: number, b?: number): VtResult | null => {
    const s = g.current!;
    if (!active || s.over) return null;
    // Nie hinter den letzten eigenen Schritt zurück, auch wenn die Uhr neu gestellt wurde
    const at = Math.max(s.run.people[me].at, Math.min(clock(), endAt(s.run) - 1));
    const step = (b !== undefined ? [kind, at, a, b] : a !== undefined ? [kind, at, a] : [kind, at]) as VtStep;
    const next = structuredClone(s.run);
    const r = vtStep(next, me, step);
    if (!r) return null;
    next.people[me].n++;
    s.run = next;
    s.queue.push(step);
    s.due = Math.min(s.due, Date.now() + (!QUICK.includes(kind) ? SEND_BUY : view.coop ? SEND_COOP : SEND_MS));
    if (view.goal && next.all.vaults * VT_PIECES + vtGone(next) >= view.goal) Object.assign(s, { over: true, due: 0 });
    onResult(r, step);
    refresh();
    return r;
  };
  const post = () => {
    const s = g.current!;
    if (!s.queue.length) return;
    const show = view.coop ? others : others && Date.now() - shown.current > SHOW_MS;
    if (show) shown.current = Date.now();
    Object.assign(s, { sent: true, due: Infinity });
    send({ t: "go", from: s.base, q: s.queue.slice(0, CHUNK), ...(show || s.over ? { show: true } : {}) });
  };
  const beat = () => {
    const s = g.current!;
    if (!active) return;
    const at = clock();
    if (s.run.start && !s.over) {
      if (at >= endAt(s.run)) {
        s.queue.push(["h", endAt(s.run)]);
        Object.assign(s, { over: true, due: 0 });
      } else if (at - s.run.t > BEAT_MS || (view.goal && now.current.all.vaults * VT_PIECES + vtGone(now.current) >= view.goal)) act("h");
    }
    if (!busy && s.sent && s.due === Infinity && s.queue.length) {
      // Keine Antwort: in immer größeren Abständen noch einmal, am Ende gilt der Stand des Servers
      s.sent = false;
      if (++s.tries > TRIES) {
        Object.assign(s, { queue: [], tries: 0, over: false, run: structuredClone(view.own) });
      } else s.due = Date.now() + Math.min(15_000, 1_000 * 2 ** s.tries);
    }
    if (!busy && Date.now() >= s.due) post();
    refresh();
  };
  const live = useRef({ beat, post, act });
  live.current = { beat, post, act };
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => live.current.beat(), DRAW_MS);
    const save = () => live.current.post();
    const hide = () => document.hidden && save();
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", hide);
      save();
    };
  }, [active]);

  const r = now.current;
  return {
    /** Stand jetzt, mit der laufenden Arbeit von Drohnen und Maschinen */
    run: r,
    now,
    clock,
    left: view.limit ? (r.start ? Math.max(0, endAt(r) - clock()) : view.limit) : null,
    away: away.current,
    over: g.current.over,
    act: (kind: VtStep[0], a?: number, b?: number) => live.current.act(kind, a, b),
    /** Alles sofort an den Server schicken, z. B. vor dem Speichern */
    sync: () => {
      if (!active) return;
      if (busy) g.current!.due = 0;
      else post();
    },
  };
}
