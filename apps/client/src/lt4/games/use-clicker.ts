// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Hardware-Klicker im Browser: Schritte gelten sofort und gehen alle paar Sekunden gesammelt an den Server,
// der sie mit denselben Uhrzeiten nachrechnet.
import { useEffect, useReducer, useRef } from "react";
import { clickerFan, CLICKER_GAPS, clickerRobotic, ClickerResult, ClickerRun, clickerStep, ClickerStep, clickerTo } from "@docmost/editor-ext";

const CLICKS_MS = 150;
const SEND_CLICKS = 2_500;
const SEND_BUY = 600;
const BEAT_MS = 60_000;
const SHOW_MS = 8_000;
const AWAY_MS = 5 * 60_000;

interface Local {
  run: ClickerRun;
  /** bestätigte Schritte; queue enthält alles danach */
  base: number;
  queue: ClickerStep[];
  /** Klicks, die gleich zusammen als ein Schritt zählen */
  clicks: number;
  since: number;
  /** spätestens dann senden */
  due: number;
  /** seit der letzten Antwort gesendet; so oft ohne Erfolg */
  sent: boolean;
  tries: number;
  /** Zeit um oder Ziel erreicht: der letzte Schritt ist unterwegs */
  over: boolean;
}
const fresh = (run: ClickerRun): Local => ({ run: structuredClone(run), base: run.n, queue: [], clicks: 0, since: 0, due: Infinity, sent: false, tries: 0, over: false });

export function useClicker({ view, own, busy, active, others, clockOffset, send, onResult }: {
  view: { seed: number; goal: number; limit: number };
  own: { run: ClickerRun; done: boolean } | null;
  busy: boolean;
  active: boolean;
  others: boolean;
  clockOffset: number;
  send: (m: object) => void;
  onResult: (r: ClickerResult, step: ClickerStep) => void;
}) {
  const [, draw] = useReducer((x: number) => x + 1, 0);
  const g = useRef<Local | null>(null);
  if (!g.current && own) g.current = fresh(own.run);
  const clock = () => Date.now() + clockOffset;
  const shown = useRef(0);
  const lastSend = useRef(0);
  const wait = useRef(0);

  /** Abstände der letzten Klicks, um Auto-Klicker zu erkennen */
  const gaps = useRef<number[]>([]);
  const lastClick = useRef(0);

  const away = useRef<number | null>(null);
  if (away.current === null) {
    away.current = 0;
    if (own?.run.start && active && clock() - own.run.t > AWAY_MS) {
      const later = { ...own.run };
      clickerTo(later, Math.min(clock(), view.limit ? later.start + view.limit : Infinity));
      away.current = later.total - own.run.total;
    }
  }

  const endAt = (r: ClickerRun) => (view.limit && r.start ? r.start + view.limit : Infinity);
  /** Führt einen Schritt aus und merkt ihn zum Senden vor */
  const apply = (s: Local, kind: ClickerStep[0], a?: number, b?: number): boolean => {
    if (s.over) return false;
    // Nie hinter den letzten Schritt zurück, auch wenn die Uhr neu gestellt wurde
    const at = Math.max(s.run.t, Math.min(Math.round(clock()), endAt(s.run) - 1));
    const step = (b !== undefined ? [kind, at, a, b] : a !== undefined ? [kind, at, a] : [kind, at]) as ClickerStep;
    const next = structuredClone(s.run);
    const r = clickerStep(next, view.seed, step);
    if (!r) return false;
    s.run = next;
    s.queue.push(step);
    s.due = Math.min(s.due, Date.now() + (kind === "c" || kind === "h" ? SEND_CLICKS : SEND_BUY));
    if (view.goal && s.run.total >= view.goal) Object.assign(s, { over: true, due: 0 });
    onResult(r, step);
    return true;
  };
  const flush = (s: Local) => {
    if (!s.clicks) return;
    const n = Math.min(100, s.clicks);
    s.clicks = 0;
    apply(s, "c", n);
  };
  const post = (s: Local) => {
    if (!s.queue.length) return;
    const show = others && Date.now() - shown.current > SHOW_MS;
    if (show) shown.current = Date.now();
    Object.assign(s, { sent: true, due: Infinity });
    lastSend.current = Date.now();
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
      if (s.queue.length) s.due = Math.min(s.due, Date.now() + SEND_BUY);
      else Object.assign(s, { run: structuredClone(own.run), over: false });
    } else if (s.sent && !busy) {
      // Abgelehnt: noch zweimal versuchen, dann gilt der Stand des Servers
      s.sent = false;
      if (++s.tries > 2) g.current = fresh(own.run);
      else s.due = Date.now() + SEND_BUY;
    }
    // Schutz vor Auto-Klickern wurde von jemand anderem umgeschaltet: offene Schritte neu ausrechnen
    const cur = g.current!;
    if (!!cur.run.guard !== !!own.run.guard && !cur.queue.some((x) => x[0] === "s") && cur.base === own.run.n) {
      cur.run = structuredClone(own.run);
      cur.queue = cur.queue.filter((x) => clickerStep(cur.run, view.seed, x));
    }
    draw();
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  const beat = () => {
    const s = g.current;
    if (!s || !active) return;
    if (s.clicks && Date.now() - s.since >= CLICKS_MS) flush(s);
    const now = clock();
    if (s.run.start && !s.over) {
      const live = { ...s.run };
      clickerTo(live, now);
      if (now >= endAt(s.run)) {
        flush(s);
        s.queue.push(["h", endAt(s.run)]);
        Object.assign(s, { over: true, due: 0 });
      } else if (now - s.run.t > BEAT_MS || (view.goal && live.total >= view.goal)) apply(s, "h");
    }
    // Ohne Verbindung in immer größeren Abständen weiter versuchen
    if (!busy && s.sent && s.due === Infinity && s.queue.length) {
      wait.current = Math.min(15_000, wait.current * 2 || 2_000);
      s.due = Date.now() + wait.current;
    }
    if (!busy && Date.now() >= s.due) post(s);
    draw();
  };
  const live = useRef({ beat, flush, post });
  live.current = { beat, flush, post };
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => live.current.beat(), 100);
    const save = () => {
      const s = g.current;
      if (!s || s.over) return;
      live.current.flush(s);
      live.current.post(s);
    };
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
  let run: ClickerRun | null = null;
  if (s) {
    run = { ...s.run };
    if (active) clickerTo(run, Math.min(now, endAt(run)));
  }
  return {
    /** Stand jetzt, mit laufender Produktion */
    run,
    now,
    /** vergangene Spielzeit und Rest in ms */
    left: run && view.limit ? (run.start ? Math.max(0, endAt(run) - now) : view.limit) : null,
    away: away.current,
    over: !!s?.over,
    fan: s?.run.hot ? clickerFan(s.run, view.seed) : null,
    /** at = Uhrzeit des Ereignisses, real = von einem Eingabegerät und nicht von einem Skript */
    click: (at: number, real: boolean) => {
      if (!s || !active || s.over) return false;
      if (s.run.guard) {
        if (!real || s.run.hot) return false;
        const gap = at - lastClick.current;
        lastClick.current = at;
        // Nach einer Pause von vorn beobachten
        gaps.current = gap < 2_000 ? [...gaps.current.slice(1 - CLICKER_GAPS), gap] : [];
        if (clickerRobotic(gaps.current)) {
          gaps.current = [];
          flush(s);
          apply(s, "o");
          draw();
          return false;
        }
      }
      if (!s.clicks) s.since = Date.now();
      s.clicks++;
      return true;
    },
    /** Alles sofort an den Server schicken, z. B. vor dem Speichern */
    sync: () => {
      if (!s || !active || s.over) return;
      flush(s);
      if (busy) s.due = 0;
      else post(s);
    },
    act: (kind: ClickerStep[0], a?: number, b?: number) => {
      if (!s || !active) return false;
      flush(s);
      const ok = apply(s, kind, a, b);
      draw();
      return ok;
    },
  };
}
