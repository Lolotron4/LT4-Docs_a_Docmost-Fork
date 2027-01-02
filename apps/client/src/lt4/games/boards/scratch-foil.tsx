// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Rubbelschicht über den Feldern eines Loses. Ob ein Feld offen ist, entscheiden Messpunkte im Feld:
// Sind genug davon freigerubbelt, meldet onOpen es und der Rest der Schicht verschwindet.
import { useEffect, useLayoutEffect, useRef } from "react";
import { playSound } from "../game-sound";
import classes from "./scratch.module.css";

/** Messpunkte je Feld und Richtung */
const GRID = 9;
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Crumb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
}
/** Die Hand fährt über den ganzen Tisch: Der Tisch meldet jeder Schicht, wo sie gerade ist */
export interface ScratchHand {
  move: (e: { clientX: number; clientY: number }) => void;
  lift: () => void;
}
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function ScratchFoil({ boxes, open, over, disabled, size, need, instant, colors, hand, onOpen }: {
  /** Felder in Prozent der Fläche */
  boxes: Box[];
  open: number[];
  /** nichts mehr zu öffnen: die Schicht wird durchsichtig */
  over: boolean;
  disabled: boolean;
  /** Radius im Verhältnis zur Feldbreite und nötiger Anteil */
  size: number;
  need: number;
  /** Felder springen beim ersten Rubbeln ganz auf, Hineinspähen geht nicht */
  instant: boolean;
  colors: [string, string];
  hand: (h: ScratchHand | null) => void;
  onOpen: (cell: number) => boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const dust = useRef<HTMLCanvasElement>(null);
  /** Freigerubbelte Messpunkte je Feld */
  const seen = useRef<Set<number>[]>(boxes.map(() => new Set()));
  const crumbs = useRef<Crumb[]>([]);
  const frame = useRef(0);
  const last = useRef<{ x: number; y: number } | null>(null);
  const live = useRef({ open, over, disabled, size, need, instant, onOpen });
  live.current = { open, over, disabled, size, need, instant, onOpen };

  const rect = (c: number, w: number, h: number) => ({ x: (boxes[c].x / 100) * w, y: (boxes[c].y / 100) * h, w: (boxes[c].w / 100) * w, h: (boxes[c].h / 100) * h });
  const wipe = (g: CanvasRenderingContext2D, c: number, w: number, h: number) => {
    const b = rect(c, w, h);
    g.clearRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2);
  };
  const paint = () => {
    const el = canvas.current;
    const g = el?.getContext("2d");
    if (!el || !g) return;
    const { clientWidth: w, clientHeight: h } = el;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    for (const x of [el, dust.current!]) Object.assign(x, { width: w * ratio, height: h * ratio });
    dust.current!.getContext("2d")!.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    boxes.forEach((_, c) => {
      if (live.current.open.includes(c)) return;
      const b = rect(c, w, h);
      const fill = g.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
      fill.addColorStop(0, colors[0]);
      fill.addColorStop(0.5, colors[1]);
      fill.addColorStop(1, colors[0]);
      g.save();
      g.beginPath();
      g.roundRect(b.x, b.y, b.w, b.h, Math.min(b.w, b.h) * 0.16);
      g.fillStyle = fill;
      g.fill();
      g.clip();
      // Feines Muster, damit man die Schicht erkennt
      g.strokeStyle = "#ffffff55";
      g.lineWidth = 1.2;
      for (let d = -b.h; d < b.w; d += 7) {
        g.beginPath();
        g.moveTo(b.x + d, b.y + b.h);
        g.lineTo(b.x + d + b.h, b.y);
        g.stroke();
      }
      // Nach einer Größenänderung: schon Freigerubbeltes wieder freilegen
      g.globalCompositeOperation = "destination-out";
      for (const p of seen.current[c]) {
        g.beginPath();
        g.arc(b.x + (((p % GRID) + 0.5) / GRID) * b.w, b.y + ((Math.floor(p / GRID) + 0.5) / GRID) * b.h, b.w / GRID, 0, 7);
        g.fill();
      }
      g.restore();
    });
  };
  useLayoutEffect(() => {
    paint();
    const el = canvas.current!;
    let width = el.clientWidth;
    const watch = new ResizeObserver(() => {
      if (Math.abs(el.clientWidth - width) < 1) return;
      width = el.clientWidth;
      paint();
    });
    watch.observe(el);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Felder, die anders aufgingen: Laubbläser oder Tastatur
  const key = open.join();
  useEffect(() => {
    const el = canvas.current;
    const g = el?.getContext("2d");
    if (el && g) for (const c of open) wipe(g, c, el.clientWidth, el.clientHeight);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const fall = () => {
    const el = dust.current;
    const g = el?.getContext("2d");
    if (!el || !g) return;
    g.clearRect(0, 0, el.clientWidth, el.clientHeight);
    crumbs.current = crumbs.current.filter((p) => p.y < el.clientHeight + 8);
    for (const p of crumbs.current) {
      p.vy += 0.35;
      p.x += p.vx;
      p.y += p.vy;
      g.fillStyle = p.color;
      g.fillRect(p.x, p.y, p.size, p.size * 0.6);
    }
    frame.current = crumbs.current.length ? requestAnimationFrame(fall) : 0;
  };

  const scratch = (to: { x: number; y: number }) => {
    const el = canvas.current!;
    const g = el.getContext("2d")!;
    const { clientWidth: w, clientHeight: h } = el;
    const from = last.current ?? to;
    last.current = to;
    const now = live.current;
    if (now.disabled || now.over) return;
    const edge = Math.max(w, h);
    if (Math.max(from.x, to.x) < -edge || Math.min(from.x, to.x) > w + edge || Math.max(from.y, to.y) < -edge || Math.min(from.y, to.y) > h + edge) return;
    const boxesNow = boxes.map((_, c) => rect(c, w, h));
    const inside = boxesNow.findIndex((b) => to.x >= b.x && to.x <= b.x + b.w && to.y >= b.y && to.y <= b.y + b.h);
    const r = Math.max(7, now.size * boxesNow[0].w);
    const done = new Set(now.open);
    let fresh = 0;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = dx * dx + dy * dy;
    boxesNow.forEach((b, c) => {
      if (done.has(c) || (now.instant && c !== inside)) return;
      for (let p = 0; p < GRID * GRID; p++) {
        if (seen.current[c].has(p)) continue;
        const x = b.x + (((p % GRID) + 0.5) / GRID) * b.w;
        const y = b.y + ((Math.floor(p / GRID) + 0.5) / GRID) * b.h;
        const t = length ? Math.max(0, Math.min(1, ((x - from.x) * dx + (y - from.y) * dy) / length)) : 0;
        if ((x - from.x - t * dx) ** 2 + (y - from.y - t * dy) ** 2 <= r * r) {
          seen.current[c].add(p);
          fresh++;
        }
      }
    });
    g.save();
    if (now.instant) {
      g.beginPath();
      if (inside >= 0) g.rect(boxesNow[inside].x, boxesNow[inside].y, boxesNow[inside].w, boxesNow[inside].h);
      g.clip();
    }
    g.globalCompositeOperation = "destination-out";
    g.lineCap = g.lineJoin = "round";
    g.lineWidth = r * 2;
    g.beginPath();
    g.moveTo(from.x, from.y);
    g.lineTo(to.x + 0.01, to.y);
    g.stroke();
    g.restore();
    if (fresh) {
      playSound("scratch", 0.85 + Math.random() * 0.4, 0.8);
      if (!calm()) {
        for (let i = 0; i < Math.min(6, fresh); i++) {
          crumbs.current.push({ x: to.x + (Math.random() - 0.5) * r, y: to.y + (Math.random() - 0.5) * r, vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 3, size: 2 + Math.random() * 4, color: colors[i % 2] });
        }
        crumbs.current = crumbs.current.slice(-160);
        frame.current ||= requestAnimationFrame(fall);
      }
    }
    const share = now.instant ? 0.1 : now.need;
    seen.current.forEach((s, c) => {
      if (done.has(c) || s.size < share * GRID * GRID) return;
      if (now.onOpen(c)) {
        done.add(c);
        wipe(g, c, w, h);
      }
    });
  };
  const at = (e: { clientX: number; clientY: number }) => {
    const b = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  };
  const reach = useRef<ScratchHand>({ move: () => {}, lift: () => {} });
  reach.current = { move: (e) => scratch(at(e)), lift: () => (last.current = null) };
  useEffect(() => {
    hand({ move: (e) => reach.current.move(e), lift: () => reach.current.lift() });
    return () => hand(null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <canvas ref={canvas} className={classes.foil} data-over={over || undefined} data-foil />
      <canvas ref={dust} className={classes.dust} aria-hidden />
    </>
  );
}
