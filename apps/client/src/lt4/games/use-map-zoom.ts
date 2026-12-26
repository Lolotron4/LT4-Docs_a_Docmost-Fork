// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Karte vergrößern: Mausrad (zur Mausposition), Ziehen verschiebt, auf dem Handy zwei Finger.
import { MouseEvent, PointerEvent, useCallback, useEffect, useRef, useState } from "react";

/** Ausschnitt wie bei viewBox: links, oben, Breite, Höhe */
export type MapBox = [number, number, number, number];

/** Ab so vielen Pixeln ist es Ziehen und kein Klick */
const DRAG = 5;

/** Schiebt den Ausschnitt so, dass er auf der Karte bleibt */
export function fitBox([x, y, w, h]: MapBox, full: MapBox): MapBox {
  const at = (v: number, size: number, from: number, all: number) => (size >= all ? from + (all - size) / 2 : Math.min(Math.max(v, from), from + all - size));
  return [at(x, w, full[0], full[2]), at(y, h, full[1], full[3]), w, h];
}

/** factor < 1 vergrößert; der Punkt [px, py] der Karte bleibt an seiner Stelle. Ganz herausgezoomt ist wieder alles zu sehen. */
export function zoomBox(box: MapBox, full: MapBox, factor: number, px: number, py: number, most: number): MapBox {
  const w = Math.max(full[2] / most, box[2] * factor);
  if (w >= full[2]) return full;
  const f = w / box[2];
  return fitBox([px - (px - box[0]) * f, py - (py - box[1]) * f, w, box[3] * f], full);
}

export function useMapZoom(full: MapBox, most = 10) {
  const [box, setState] = useState<MapBox>(full);
  const live = useRef(box);
  const setBox = useCallback((next: MapBox) => {
    live.current = next;
    setState(next);
  }, []);
  const [svg, ref] = useState<SVGSVGElement | null>(null);
  const fingers = useRef(new Map<number, [number, number]>());
  const start = useRef<[number, number]>([0, 0]);
  const dragged = useRef(false);

  /** Bildschirmpunkt auf der Karte */
  const point = (el: Element, x: number, y: number): [number, number] => {
    const r = el.getBoundingClientRect();
    const b = live.current;
    return [b[0] + ((x - r.left) / r.width) * b[2], b[1] + ((y - r.top) / r.height) * b[3]];
  };

  useEffect(() => {
    if (!svg) return;
    const wheel = (e: WheelEvent) => {
      // Ist schon alles zu sehen, rollt das Fenster weiter
      if (!e.deltaY || (e.deltaY > 0 && live.current === full)) return;
      e.preventDefault();
      const lines = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
      const step = Math.min(Math.max(e.deltaY * lines, -240), 240);
      setBox(zoomBox(live.current, full, Math.exp(step * 0.002), ...point(svg, e.clientX, e.clientY), most));
    };
    // React meldet das Mausrad passiv an, dann ließe sich das Rollen nicht verhindern
    svg.addEventListener("wheel", wheel, { passive: false });
    return () => svg.removeEventListener("wheel", wheel);
  }, [svg, full, most, setBox]);

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button) return;
    if (!fingers.current.size) {
      dragged.current = false;
      start.current = [e.clientX, e.clientY];
    }
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
  };
  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const old = fingers.current.get(e.pointerId);
    if (!old) return;
    // Losgelassen, während der Zeiger außerhalb war
    if (e.pointerType === "mouse" && !e.buttons) {
      fingers.current.delete(e.pointerId);
      return;
    }
    const el = e.currentTarget;
    if (!dragged.current) {
      if (fingers.current.size < 2 && Math.hypot(e.clientX - start.current[0], e.clientY - start.current[1]) < DRAG) return;
      dragged.current = true;
    }
    // Erst jetzt festhalten, sonst käme ein einfacher Klick nicht bei der Region an
    if (!el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId);
    const before = [...fingers.current.values()];
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const after = [...fingers.current.values()];
    const mid = (list: [number, number][]): [number, number] => [list.reduce((n, p) => n + p[0], 0) / list.length, list.reduce((n, p) => n + p[1], 0) / list.length];
    const a = point(el, ...mid(before));
    const b = point(el, ...mid(after));
    const now = live.current;
    let next = now === full ? now : fitBox([now[0] + a[0] - b[0], now[1] + a[1] - b[1], now[2], now[3]], full);
    if (after.length === 2) {
      const gap = (l: [number, number][]) => Math.max(20, Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]));
      live.current = next;
      next = zoomBox(next, full, gap(before) / gap(after), ...point(el, ...mid(after)), most);
    }
    setBox(next);
  };
  const end = (e: PointerEvent<SVGSVGElement>) => void fingers.current.delete(e.pointerId);
  const onClickCapture = (e: MouseEvent) => {
    if (!dragged.current) return;
    dragged.current = false;
    e.stopPropagation();
  };
  const zoomed = box !== full;
  return {
    box,
    setBox,
    zoomed,
    svg: {
      ref, viewBox: box.join(" "), onPointerDown, onPointerMove, onPointerUp: end, onPointerCancel: end, onClickCapture,
      // Ohne Zoom soll ein Finger weiter das Fenster rollen
      style: { touchAction: zoomed ? "none" : "pan-y", cursor: zoomed ? "grab" : undefined },
    },
  };
}
