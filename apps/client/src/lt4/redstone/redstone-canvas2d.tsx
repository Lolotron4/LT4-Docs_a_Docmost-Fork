// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** 2D-Ansicht: eine Ebene von oben, die Ebene darunter blass. */
import { useEffect, useRef } from "react";
import { useComputedColorScheme } from "@mantine/core";
import { rsInside, type RsSize } from "@docmost/editor-ext";
import { drawAt, drawCell } from "./redstone-draw2d";
import type { RedstoneSimHandle } from "./use-redstone-sim";
import type { RsCellPos, RsCursor, RsPointerEvent, RsSelection } from "./redstone-tools";
import classes from "./redstone.module.css";

export default function RedstoneCanvas2D(props: {
  handle: RedstoneSimHandle;
  size: RsSize;
  layer: number;
  showPower: boolean;
  /** Ziehen verschiebt die Ansicht statt zu bauen */
  panning: boolean;
  cursor: RsCursor;
  selection: RsSelection | null;
  marked: RsCellPos | null;
  onPointer: (e: RsPointerEvent) => void;
  onHover: (p: RsCellPos | null) => void;
  label: string;
}) {
  const { handle, size, panning } = props;
  const ref = useRef<HTMLCanvasElement>(null);
  const view = useRef({ scale: 0, ox: 0, oy: 0, fitted: true });
  const hover = useRef<RsCellPos | null>(null);
  const live = useRef(props);
  live.current = props;
  const dark = useComputedColorScheme("light") === "dark";
  const drawRef = useRef<() => void>(() => undefined);

  drawRef.current = () => {
    const el = ref.current;
    const c = el?.getContext("2d");
    if (!el || !c || !el.clientWidth) return;
    const { layer, showPower, cursor, selection, marked } = live.current;
    const { sim, alpha } = handle.runner.current;
    const dpr = window.devicePixelRatio || 1;
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
    }
    const v = view.current;
    if (v.fitted) {
      v.scale = Math.max(6, Math.min(48, Math.min((w - 16) / size.w, (h - 16) / size.l)));
      v.ox = (w - v.scale * size.w) / 2;
      v.oy = (h - v.scale * size.l) / 2;
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    c.fillStyle = dark ? "#1d2024" : "#eef1f4";
    c.fillRect(v.ox, v.oy, v.scale * size.w, v.scale * size.l);
    c.strokeStyle = dark ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.09)";
    c.lineWidth = 1;
    c.beginPath();
    for (let x = 0; x <= size.w; x++) {
      c.moveTo(v.ox + x * v.scale, v.oy);
      c.lineTo(v.ox + x * v.scale, v.oy + size.l * v.scale);
    }
    for (let z = 0; z <= size.l; z++) {
      c.moveTo(v.ox, v.oy + z * v.scale);
      c.lineTo(v.ox + size.w * v.scale, v.oy + z * v.scale);
    }
    c.stroke();

    for (const y of [layer - 1, layer]) {
      if (y < 0) continue;
      c.globalAlpha = y === layer ? 1 : 0.3;
      for (let z = 0; z < size.l; z++)
        for (let x = 0; x < size.w; x++) {
          const i = sim.idx(x, y, z);
          const cell = sim.cells[i];
          if (!cell) continue;
          drawAt(c, cell, v.ox + x * v.scale, v.oy + z * v.scale, v.scale, alpha, cell.t === "dust" ? sim.dustSides(i) : undefined);
        }
    }
    c.globalAlpha = 1;

    if (showPower && v.scale >= 15) {
      c.font = `600 ${Math.round(v.scale * 0.36)}px system-ui, sans-serif`;
      c.textAlign = "right";
      c.textBaseline = "bottom";
      c.lineWidth = 2.5;
      for (let z = 0; z < size.l; z++)
        for (let x = 0; x < size.w; x++) {
          const cell = sim.at(x, layer, z);
          const n = cell?.t === "dust" || cell?.t === "comparator" ? cell.p : cell?.t === "barrel" ? cell.n : 0;
          if (!n) continue;
          const px = v.ox + (x + 0.97) * v.scale;
          const py = v.oy + (z + 1) * v.scale;
          c.strokeStyle = "rgba(0,0,0,.75)";
          c.strokeText(String(n), px, py);
          c.fillStyle = "#fff";
          c.fillText(String(n), px, py);
        }
    }

    const frame = (x: number, z: number, fw: number, fl: number, color: string, dash: number[] = []) => {
      c.strokeStyle = color;
      c.lineWidth = 2;
      c.setLineDash(dash);
      c.strokeRect(v.ox + x * v.scale + 1, v.oy + z * v.scale + 1, fw * v.scale - 2, fl * v.scale - 2);
      c.setLineDash([]);
    };
    if (marked && marked[1] === layer) frame(marked[0], marked[2], 1, 1, "#339af0");
    if (selection) {
      const [a, b] = [selection.a, selection.b];
      if (layer >= Math.min(a[1], b[1]) && layer <= Math.max(a[1], b[1]))
        frame(Math.min(a[0], b[0]), Math.min(a[2], b[2]), Math.abs(a[0] - b[0]) + 1, Math.abs(a[2] - b[2]) + 1, "#339af0", [5, 4]);
    }
    const hv = hover.current;
    if (hv) {
      if (cursor.kind === "place" || cursor.kind === "paste") {
        c.globalAlpha = 0.55;
        for (const g of cursor.ghost(hv)) {
          if (g.pos[1] !== layer) continue;
          c.save();
          c.translate(v.ox + g.pos[0] * v.scale, v.oy + g.pos[2] * v.scale);
          c.scale(v.scale / 16, v.scale / 16);
          drawCell(c, g.cell);
          c.restore();
        }
        c.globalAlpha = 1;
      }
      frame(hv[0], hv[2], 1, 1, cursor.kind === "erase" ? "#fa5252" : dark ? "#ced4da" : "#495057");
    }
  };

  // Neu zeichnen: nach jedem React-Aufbau, je Simulationsbild, bei neuer Größe
  useEffect(() => drawRef.current());
  useEffect(() => handle.subscribe(() => drawRef.current()), [handle]);
  useEffect(() => {
    view.current.fitted = true;
    drawRef.current();
  }, [size.w, size.l]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => drawRef.current());
    ro.observe(el);
    // Zoomen mit Strg oder nach einem Klick in die Ansicht, sonst scrollt die Seite
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey && document.activeElement !== el) return;
      e.preventDefault();
      const v = view.current;
      const r = el.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      const next = Math.max(6, Math.min(64, v.scale * Math.exp(-e.deltaY * 0.0015)));
      v.ox = mx - ((mx - v.ox) * next) / v.scale;
      v.oy = my - ((my - v.oy) * next) / v.scale;
      v.scale = next;
      v.fitted = false;
      drawRef.current();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      ro.disconnect();
      el.removeEventListener("wheel", onWheel);
    };
  }, []);

  const cellAt = (e: React.PointerEvent): RsCellPos | null => {
    const r = ref.current!.getBoundingClientRect();
    const v = view.current;
    const x = Math.floor((e.clientX - r.left - v.ox) / v.scale);
    const z = Math.floor((e.clientY - r.top - v.oy) / v.scale);
    return rsInside(size, x, live.current.layer, z) ? [x, live.current.layer, z] : null;
  };
  const drag = useRef<{ x: number; y: number; pan: boolean; moved: boolean; last: string } | null>(null);
  const setHover = (p: RsCellPos | null) => {
    if (String(p) === String(hover.current)) return;
    hover.current = p;
    props.onHover(p);
    drawRef.current();
  };

  return (
    <canvas
      ref={ref}
      className={classes.canvas}
      tabIndex={0}
      aria-label={props.label}
      style={{ cursor: panning ? "pointer" : "crosshair" }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        ref.current?.focus({ preventScroll: true });
        if (drag.current) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const pan = panning || e.button !== 0;
        const p = cellAt(e);
        drag.current = { x: e.clientX, y: e.clientY, pan, moved: false, last: String(p) };
        setHover(p);
        if (!pan && p) props.onPointer({ phase: "start", pos: p, hit: p });
      }}
      onPointerMove={(e) => {
        const p = cellAt(e);
        setHover(p);
        const d = drag.current;
        if (!d) return;
        if (d.pan) {
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          if (!d.moved && Math.hypot(dx, dy) < 5) return;
          d.moved = true;
          view.current.ox += dx;
          view.current.oy += dy;
          view.current.fitted = false;
          d.x = e.clientX;
          d.y = e.clientY;
          drawRef.current();
        } else if (p && String(p) !== d.last) {
          d.last = String(p);
          props.onPointer({ phase: "move", pos: p, hit: p });
        }
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        if (!d) return;
        const p = cellAt(e);
        if (d.pan) {
          if (!d.moved && e.button === 0 && p) props.onPointer({ phase: "click", pos: p, hit: p });
        } else props.onPointer({ phase: "end", pos: p, hit: p });
      }}
      onPointerCancel={() => {
        if (drag.current && !drag.current.pan) props.onPointer({ phase: "end", pos: null, hit: null });
        drag.current = null;
      }}
      onPointerLeave={() => !drag.current && setHover(null)}
      onDoubleClick={() => {
        if (!panning) return;
        view.current.fitted = true;
        drawRef.current();
      }}
    />
  );
}
