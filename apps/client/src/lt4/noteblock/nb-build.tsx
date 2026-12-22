// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Ansicht "Notenblöcke": das Stück als Reihe von Notenblöcken mit den
 * Verstärkern dazwischen, so wie man es im Spiel nachbaut. Linksklick spielt
 * einen Block an, Rechtsklick stimmt ihn einen Halbton höher (wie im Spiel).
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { nbKey, type NbNote, type NbStep } from "@docmost/editor-ext";
import { drawNoteBlock, drawRepeater, prepareCanvas, readTheme } from "./nb-draw";
import classes from "./noteblock.module.css";

const SIZE = 38;
const CELL_H = SIZE + Math.round(SIZE * 0.36) + 12;
const REP = 24;
const PAD = 14;
const LABEL_H = 20;
/** Höchstens so viele Verstärker einzeln zeichnen, sonst "×n" */
const MAX_REP = 3;

interface Props {
  steps: NbStep[];
  selected: number | null;
  playing: boolean;
  position: () => number | null;
  cursor: number;
  onSelect: (key: number | null) => void;
  onPreview: (n: NbNote) => void;
  /** Einen Halbton höher (nur mit Schreibrecht) */
  onTune?: (n: NbNote) => void;
  onSeek: (tick: number) => void;
  redrawKey: string;
}

export default function NbBuild({ steps, selected, playing, position, cursor, onSelect, onPreview, onTune, onSeek, redrawKey }: Props) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [width, setWidth] = useState(600);

  const layout = useMemo(() => {
    let x = PAD;
    const xs = steps.map((s, k) => {
      const shown = Math.min(MAX_REP, s.repeaters.length);
      if (k > 0) x += shown * (REP + 4) + (s.repeaters.length > MAX_REP ? 22 : 0) + 8;
      const at = x;
      x += SIZE + 8;
      return at;
    });
    const rows = Math.max(1, ...steps.map((s) => s.notes.length));
    return { xs, total: x + PAD, height: LABEL_H + 14 + rows * CELL_H };
  }, [steps]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(200, el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /** Letzter Schritt, der bei x oder davor beginnt */
  const indexAt = useCallback(
    (x: number) => {
      let lo = 0;
      let hi = layout.xs.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (layout.xs[mid] <= x) lo = mid + 1;
        else hi = mid;
      }
      return lo - 1;
    },
    [layout],
  );

  /** Schritt, der an der Stelle t zuletzt geklungen hat */
  const stepAt = useCallback(
    (t: number) => {
      let lo = 0;
      let hi = steps.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (steps[mid].t <= t) lo = mid + 1;
        else hi = mid;
      }
      return lo - 1;
    },
    [steps],
  );

  const blockY = (row: number) => layout.height - (row + 1) * CELL_H;

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const scroll = scrollRef.current;
    if (!canvas || !scroll) return;
    const c = prepareCanvas(canvas, width, layout.height);
    if (!c) return;
    const th = readTheme(canvas);
    const sx = scroll.scrollLeft;
    c.fillStyle = th.bg;
    c.fillRect(0, 0, width, layout.height);
    const pos = position();
    const now = pos === null ? -1 : stepAt(pos);
    const from = Math.max(0, indexAt(sx) - 1);
    for (let k = from; k < steps.length && layout.xs[k] - sx < width + 160; k++) {
      const s = steps[k];
      const x = layout.xs[k] - sx;
      if (k > 0) {
        const many = s.repeaters.length > MAX_REP;
        const start = layout.xs[k - 1] + SIZE + 8 - sx;
        const y = layout.height - CELL_H + (SIZE - REP) / 2 + 8;
        s.repeaters.slice(0, MAX_REP).forEach((lvl, r) => {
          drawRepeater(c, start + r * (REP + 4), y, REP, lvl, now === k - 1);
        });
        if (many) {
          c.fillStyle = th.dim;
          c.font = "600 11px sans-serif";
          c.textAlign = "left";
          c.textBaseline = "middle";
          c.fillText(`+${s.repeaters.length - MAX_REP}`, start + MAX_REP * (REP + 4), y + REP / 2);
        }
      }
      c.fillStyle = th.dim;
      c.font = "11px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(String(s.t + 1), x + SIZE / 2, LABEL_H / 2);
      s.notes.forEach((n, row) => {
        const y = blockY(row);
        const age = pos !== null && now === k ? pos - s.t : 2;
        drawNoteBlock(c, x, y, SIZE, n.i, n.p, Math.max(0, 1 - age / 1.6));
        if (selected === nbKey(n)) {
          c.strokeStyle = th.primary;
          c.lineWidth = 2.5;
          c.strokeRect(x - 2.5, y - 2.5, SIZE + 5, CELL_H - 7);
        }
        // Klickzahl gut lesbar unten rechts im Block
        c.fillStyle = "#fff";
        c.font = "600 11px sans-serif";
        c.textAlign = "right";
        c.fillText(String(n.p), x + SIZE - 4, y + SIZE - 8);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, layout, steps, selected, indexAt, stepAt]);

  useEffect(() => {
    draw();
  }, [draw, playing, redrawKey]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = -1;
    const loop = () => {
      const el = scrollRef.current;
      const pos = position();
      const k = pos === null ? -1 : stepAt(pos);
      if (el && k >= 0 && k !== last) {
        last = k;
        const x = layout.xs[k] - el.scrollLeft;
        if (x < 0 || x > width - SIZE * 2) el.scrollLeft = Math.max(0, layout.xs[k] - PAD);
      }
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, draw, layout, width, stepAt]);

  // Beim Öffnen zur aktuellen Stelle blättern
  useEffect(() => {
    const k = stepAt(cursor);
    if (scrollRef.current && k > 0) scrollRef.current.scrollLeft = Math.max(0, layout.xs[k] - PAD);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hit = (e: { clientX: number; clientY: number }) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left + scrollRef.current!.scrollLeft;
    const y = e.clientY - rect.top;
    const k = indexAt(x);
    if (k < 0 || x > layout.xs[k] + SIZE) return null;
    if (y < LABEL_H) return { step: steps[k], note: null };
    const row = Math.floor((layout.height - y) / CELL_H);
    const note = steps[k].notes[row] ?? null;
    return note ? { step: steps[k], note } : null;
  };

  return (
    <div
      ref={scrollRef}
      className={classes.scroll}
      onScroll={() => {
        if (!playing) draw();
      }}
    >
      <div style={{ width: Math.max(layout.total, width), height: layout.height }}>
        <canvas
          ref={canvasRef}
          className={classes.canvas}
          onClick={(e) => {
            const h = hit(e);
            if (h && !h.note) return onSeek(h.step.t);
            onSelect(h?.note ? nbKey(h.note) : null);
            if (h?.note) onPreview(h.note);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            const h = hit(e);
            if (!h?.note) return;
            if (onTune) onTune(h.note);
            else onPreview(h.note);
          }}
        />
      </div>
    </div>
  );
}
