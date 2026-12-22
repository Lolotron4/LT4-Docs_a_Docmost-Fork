// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Notenraster: waagerecht die Schritte, senkrecht die 25 Tonhöhen eines
 * Notenblocks. Gezeichnet wird nur der sichtbare Ausschnitt (Canvas), damit
 * auch lange importierte Stücke flüssig bleiben.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  NB_INSTRUMENTS,
  NB_MAX_NOTES,
  NB_MAX_TICKS,
  NB_PITCHES,
  nbFromKey,
  nbIsSharp,
  nbKey,
  nbNoteName,
  nbPitchColor,
  type NbNote,
} from "@docmost/editor-ext";
import { prepareCanvas, readTheme } from "./nb-draw";
import classes from "./noteblock.module.css";

const KEYS_W = 62;
const RULER_H = 20;

export type NbTool = "draw" | "select";

interface Props {
  notes: NbNote[];
  byTick: Map<number, NbNote[]>;
  instrument: number;
  muted: Set<number>;
  bar: number;
  length: number;
  colW: number;
  rowH: number;
  tool: NbTool;
  canDraw: boolean;
  german: boolean;
  selection: Set<number>;
  cursor: number;
  playing: boolean;
  /** Aktuelle Stelle der Wiedergabe, null = steht */
  position: () => number | null;
  onSelect: (keys: Set<number>) => void;
  onCommit: (notes: NbNote[]) => void;
  onMove: (dt: number, dp: number) => void;
  onSeek: (tick: number) => void;
  onPreview: (instrument: number, pitch: number) => void;
  redrawKey: string;
}

type Gesture =
  | { kind: "paint"; add: boolean; any: boolean; last: number }
  | { kind: "rect"; t0: number; p0: number; t1: number; p1: number; base: Set<number> }
  | { kind: "move"; t0: number; p0: number; dt: number; dp: number }
  | { kind: "seek" }
  | { kind: "tap"; x: number; y: number };

export default function NbRoll(props: Props) {
  const { notes, byTick, instrument, muted, bar, length, colW, rowH, tool, canDraw, german, selection, cursor, playing } = props;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [width, setWidth] = useState(600);
  const gesture = useRef<Gesture | null>(null);
  /** Noten während des Zeichnens, bevor sie gespeichert werden */
  const live = useRef<Map<number, NbNote> | null>(null);
  const hover = useRef<{ t: number; p: number } | null>(null);
  const latest = useRef(props);
  latest.current = props;

  const height = RULER_H + rowH * NB_PITCHES;
  const visible = Math.ceil((width - KEYS_W) / colW);
  const ticks = Math.min(NB_MAX_TICKS, Math.max(length + bar * 2, visible));

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(200, el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const liveByTick = () => {
    if (!live.current) return byTick;
    const m = new Map<number, NbNote[]>();
    live.current.forEach((n) => {
      const list = m.get(n.t);
      if (list) list.push(n);
      else m.set(n.t, [n]);
    });
    return m;
  };

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const scroll = scrollRef.current;
    if (!canvas || !scroll) return;
    const c = prepareCanvas(canvas, width, height);
    if (!c) return;
    const th = readTheme(canvas);
    const sx = scroll.scrollLeft;
    const from = Math.max(0, Math.floor(sx / colW));
    const to = Math.min(ticks, from + visible + 2);
    const X = (t: number) => KEYS_W + t * colW - sx;
    const Y = (p: number) => RULER_H + (NB_PITCHES - 1 - p) * rowH;

    c.fillStyle = th.bg;
    c.fillRect(0, 0, width, height);
    for (let p = 0; p < NB_PITCHES; p++) {
      if (nbIsSharp(p)) {
        c.fillStyle = th.alt;
        c.fillRect(KEYS_W, Y(p), width, rowH);
      }
    }
    c.lineWidth = 1;
    const beat = bar === 12 || bar === 24 ? 3 : 4;
    c.strokeStyle = th.line;
    c.beginPath();
    for (let p = 0; p <= NB_PITCHES; p++) {
      const y = Math.round(RULER_H + p * rowH) + 0.5;
      c.moveTo(KEYS_W, y);
      c.lineTo(width, y);
    }
    if (colW >= 12) {
      for (let t = from; t <= to; t++) {
        if (t % beat === 0) continue;
        const x = Math.round(X(t)) + 0.5;
        c.moveTo(x, RULER_H);
        c.lineTo(x, height);
      }
    }
    c.stroke();
    c.strokeStyle = th.strong;
    for (let t = Math.ceil(from / beat) * beat; t <= to; t += beat) {
      c.globalAlpha = t % bar === 0 ? 1 : 0.4;
      const x = Math.round(X(t)) + 0.5;
      c.beginPath();
      c.moveTo(x, t % bar === 0 ? 0 : RULER_H);
      c.lineTo(x, height);
      c.stroke();
    }
    c.globalAlpha = 1;

    // Spalte unter dem Mauszeiger
    const g = gesture.current;
    if (hover.current && !g && canDraw && tool === "draw") {
      const { t, p } = hover.current;
      c.globalAlpha = 0.3;
      c.fillStyle = NB_INSTRUMENTS[instrument].color;
      c.beginPath();
      c.roundRect(X(t) + 1.5, Y(p) + 1.5, colW - 3, rowH - 3, 3);
      c.fill();
      c.globalAlpha = 1;
    }

    // Noten: mehrere Instrumente auf demselben Feld teilen es sich
    const map = liveByTick();
    const pos = latest.current.position();
    const nowTick = pos === null ? -1 : Math.floor(pos);
    for (let t = from; t <= to; t++) {
      const list = map.get(t);
      if (!list) continue;
      const cells = new Map<number, NbNote[]>();
      for (const n of list) {
        const cell = cells.get(n.p);
        if (cell) cell.push(n);
        else cells.set(n.p, [n]);
      }
      cells.forEach((cell, p) => {
        const w = (colW - 2) / cell.length;
        cell.forEach((n, k) => {
          const own = n.i === instrument;
          const picked = selection.has(nbKey(n));
          const moved = picked && g?.kind === "move";
          const x = X(t + (moved ? g.dt : 0)) + 1 + k * w;
          const y = Y(p + (moved ? g.dp : 0)) + 1.5;
          c.globalAlpha = muted.has(n.i) ? 0.2 : own || picked || t === nowTick ? 1 : 0.5;
          c.fillStyle = NB_INSTRUMENTS[n.i].color;
          c.beginPath();
          c.roundRect(x + 0.5, y, w - 1, rowH - 3, 3);
          c.fill();
          if (t === nowTick) {
            c.fillStyle = "rgba(255,255,255,.45)";
            c.fill();
          }
          if (picked) {
            c.strokeStyle = th.text;
            c.lineWidth = 2;
            c.stroke();
            c.lineWidth = 1;
          }
        });
      });
    }
    c.globalAlpha = 1;

    if (g?.kind === "rect") {
      const [a, b] = [Math.min(g.t0, g.t1), Math.max(g.t0, g.t1)];
      const [lo, hi] = [Math.min(g.p0, g.p1), Math.max(g.p0, g.p1)];
      c.fillStyle = th.primary;
      c.strokeStyle = th.primary;
      c.globalAlpha = 0.15;
      c.fillRect(X(a), Y(hi), (b - a + 1) * colW, (hi - lo + 1) * rowH);
      c.globalAlpha = 1;
      c.strokeRect(X(a), Y(hi), (b - a + 1) * colW, (hi - lo + 1) * rowH);
    }

    // Lineal mit Taktnummern
    c.fillStyle = th.bg;
    c.fillRect(0, 0, width, RULER_H);
    c.font = "11px sans-serif";
    c.textBaseline = "middle";
    c.textAlign = "left";
    c.fillStyle = th.dim;
    const every = Math.max(1, Math.ceil(26 / (bar * colW)));
    for (let t = Math.floor(from / bar) * bar; t <= to; t += bar) {
      if ((t / bar) % every === 0) c.fillText(String(t / bar + 1), X(t) + 4, RULER_H / 2);
    }
    if (length > 0) {
      c.fillStyle = th.primary;
      c.globalAlpha = 0.35;
      c.fillRect(X(0), RULER_H - 3, length * colW, 3);
      c.globalAlpha = 1;
    }

    // Abspiellinie bzw. Einfügemarke
    const line = pos ?? cursor;
    const lx = X(line);
    if (lx >= KEYS_W - 1) {
      c.fillStyle = th.primary;
      c.fillRect(lx - 1, 0, 2, height);
      c.beginPath();
      c.moveTo(lx - 6, 0);
      c.lineTo(lx + 6, 0);
      c.lineTo(lx, 8);
      c.closePath();
      c.fill();
    }

    // Tasten links: Tonname, Klickzahl und Farbe des Notenblocks
    c.fillStyle = th.bg;
    c.fillRect(0, 0, KEYS_W, height);
    const sounding = new Set((map.get(nowTick) ?? []).filter((n) => n.i === instrument).map((n) => n.p));
    c.font = `${Math.min(12, rowH - 4)}px sans-serif`;
    for (let p = 0; p < NB_PITCHES; p++) {
      const y = Y(p);
      if (nbIsSharp(p)) {
        c.fillStyle = th.alt;
        c.fillRect(0, y, KEYS_W, rowH);
      }
      if (sounding.has(p) || hover.current?.p === p) {
        c.fillStyle = th.primary;
        c.globalAlpha = 0.25;
        c.fillRect(0, y, KEYS_W, rowH);
        c.globalAlpha = 1;
      }
      c.fillStyle = nbPitchColor(p);
      c.fillRect(KEYS_W - 6, y + 1, 5, rowH - 2);
      c.fillStyle = th.text;
      c.textAlign = "left";
      c.fillText(nbNoteName(instrument, p, german), 4, y + rowH / 2 + 0.5);
      c.fillStyle = th.dim;
      c.textAlign = "right";
      c.fillText(String(p), KEYS_W - 9, y + rowH / 2 + 0.5);
    }
    c.fillStyle = th.strong;
    c.fillRect(KEYS_W - 0.5, 0, 1, height);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height, colW, rowH, ticks, visible, bar, length, byTick, instrument, muted, selection, cursor, tool, canDraw, german]);

  useEffect(() => {
    draw();
  }, [draw, playing, props.redrawKey]);

  // Während der Wiedergabe fortlaufend zeichnen und mitblättern
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const loop = () => {
      const el = scrollRef.current;
      const pos = latest.current.position();
      if (el && pos !== null && !gesture.current) {
        const x = pos * colW - el.scrollLeft;
        const space = width - KEYS_W;
        if (x > space - colW || x < 0) el.scrollLeft = Math.max(0, (pos - 1) * colW);
      }
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, draw, colW, width]);

  const cellAt = (e: { clientX: number; clientY: number }, clamp = false) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    let t = Math.floor((x - KEYS_W + scrollRef.current!.scrollLeft) / colW);
    let p = NB_PITCHES - 1 - Math.floor((y - RULER_H) / rowH);
    if (clamp) {
      t = Math.min(ticks - 1, Math.max(0, t));
      p = Math.min(NB_PITCHES - 1, Math.max(0, p));
    }
    return { x, y, t, p, keys: x < KEYS_W, ruler: y < RULER_H };
  };

  const paint = (t: number, p: number, g: Extract<Gesture, { kind: "paint" }>) => {
    const id = t * 100 + p;
    if (g.last === id || t < 0 || t >= ticks || p < 0 || p >= NB_PITCHES) return;
    g.last = id;
    const map = live.current!;
    if (g.add) {
      const n = { t, i: instrument, p };
      if (!map.has(nbKey(n)) && map.size < NB_MAX_NOTES) {
        map.set(nbKey(n), n);
        props.onPreview(instrument, p);
      }
    } else if (g.any) {
      NB_INSTRUMENTS.forEach((_, i) => map.delete(nbKey({ t, i, p })));
    } else {
      map.delete(nbKey({ t, i: instrument, p }));
    }
  };

  const startPaint = (t: number, p: number, erase: boolean) => {
    live.current = new Map(notes.map((n) => [nbKey(n), n]));
    const has = live.current.has(nbKey({ t, i: instrument, p }));
    const g = { kind: "paint" as const, add: !erase && !has, any: erase, last: -1 };
    gesture.current = g;
    paint(t, p, g);
  };

  const finish = () => {
    const g = gesture.current;
    gesture.current = null;
    if (g?.kind === "paint" && live.current) {
      const next = [...live.current.values()];
      live.current = null;
      props.onCommit(next);
    } else if (g?.kind === "rect") {
      const [a, b] = [Math.min(g.t0, g.t1), Math.max(g.t0, g.t1)];
      const [lo, hi] = [Math.min(g.p0, g.p1), Math.max(g.p0, g.p1)];
      const keys = new Set(g.base);
      for (const n of notes) {
        if (n.t >= a && n.t <= b && n.p >= lo && n.p <= hi && !muted.has(n.i)) keys.add(nbKey(n));
      }
      props.onSelect(keys);
    } else if (g?.kind === "move" && (g.dt || g.dp)) {
      props.onMove(g.dt, g.dp);
    }
    draw();
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const c = cellAt(e);
    if (c.keys) {
      if (!c.ruler && c.p >= 0) props.onPreview(instrument, c.p);
      return;
    }
    const capture = () => canvasRef.current?.setPointerCapture(e.pointerId);
    if (c.ruler) {
      capture();
      gesture.current = { kind: "seek" };
      props.onSeek(Math.max(0, c.t));
      return;
    }
    if (!canDraw || c.p < 0) return;
    if (tool === "select") {
      capture();
      const hit = (byTick.get(c.t) ?? []).some((n) => n.p === c.p && selection.has(nbKey(n)));
      if (hit) gesture.current = { kind: "move", t0: c.t, p0: c.p, dt: 0, dp: 0 };
      else {
        gesture.current = { kind: "rect", t0: c.t, p0: c.p, t1: c.t, p1: c.p, base: e.shiftKey ? selection : new Set() };
        if (!e.shiftKey) props.onSelect(new Set());
      }
      draw();
      return;
    }
    if (e.pointerType === "touch") {
      // Wischen scrollt; erst das Antippen setzt eine Note
      gesture.current = { kind: "tap", x: e.clientX, y: e.clientY };
      return;
    }
    if (e.button !== 0 && e.button !== 2) return;
    capture();
    startPaint(c.t, c.p, e.button === 2);
    draw();
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const g = gesture.current;
    const c = cellAt(e, !!g);
    if (!g) {
      const next = c.keys || c.ruler || c.p < 0 || e.pointerType === "touch" ? null : { t: c.t, p: c.p };
      if (next?.t !== hover.current?.t || next?.p !== hover.current?.p) {
        hover.current = next;
        if (!playing) draw();
      }
      return;
    }
    if (g.kind === "paint") paint(c.t, c.p, g);
    else if (g.kind === "rect") {
      g.t1 = c.t;
      g.p1 = c.p;
    } else if (g.kind === "seek") props.onSeek(c.t);
    else if (g.kind === "move") {
      const picked = [...selection].map(nbFromKey);
      const minT = Math.min(...picked.map((n) => n.t));
      const minP = Math.min(...picked.map((n) => n.p));
      const maxP = Math.max(...picked.map((n) => n.p));
      g.dt = Math.max(-minT, c.t - g.t0);
      g.dp = Math.min(NB_PITCHES - 1 - maxP, Math.max(-minP, c.p - g.p0));
    }
    draw();
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (g?.kind === "tap") {
      gesture.current = null;
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 10) return;
      const c = cellAt(e);
      startPaint(c.t, c.p, false);
    }
    if (gesture.current) finish();
  };

  const cancel = () => {
    gesture.current = null;
    live.current = null;
    draw();
  };

  const label = useMemo(() => NB_INSTRUMENTS[instrument].name, [instrument]);

  return (
    <div
      ref={scrollRef}
      className={classes.scroll}
      onScroll={() => {
        if (!playing) draw();
      }}
    >
      <div style={{ width: KEYS_W + ticks * colW, height }}>
        <canvas
          ref={canvasRef}
          className={classes.canvas}
          style={{ touchAction: canDraw && tool === "select" ? "none" : "pan-x pan-y", cursor: canDraw ? "crosshair" : "default" }}
          aria-label={label}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={cancel}
          onPointerLeave={() => {
            if (gesture.current) return;
            hover.current = null;
            if (!playing) draw();
          }}
          onContextMenu={(e) => e.preventDefault()}
        />
      </div>
    </div>
  );
}
