// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Karten und Zeilen am Griff ziehen, mit Maus, Finger und Stift. Bewusst per
 * Pointer-Events statt HTML5-Ziehen: das geht auch auf Touch-Geräten und der
 * Editor verwechselt es nicht mit dem Verschieben des ganzen Blocks.
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";

export type FactDragKind = "card" | "row";

export interface FactDrop {
  /** Zeile: Zielkarte */
  cardId: string;
  /** Karte: Zielabschnitt */
  sectionId: string;
  /** Stelle, gezählt ohne das gezogene Element */
  index: number;
  /** Element, an dem die Markierung sitzt, "" = am Ende der Karte bzw. leerer Abschnitt */
  anchorId: string;
  side: "before" | "after";
  /** Karten liegen nebeneinander (Markierung senkrecht) */
  inline: boolean;
}

export interface FactDrag {
  kind: FactDragKind;
  id: string;
  label: string;
  x: number;
  y: number;
  drop: FactDrop | null;
}

const START_PX = 4;
const EDGE_PX = 70;

const distance = (r: DOMRect, x: number, y: number) =>
  Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));

function scrollParent(el: HTMLElement | null): Element | null {
  for (let p = el?.parentElement ?? null; p; p = p.parentElement) {
    if (p.scrollHeight > p.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p;
  }
  return document.scrollingElement;
}

export function findFactDrop(root: HTMLElement, kind: FactDragKind, id: string, x: number, y: number): FactDrop | null {
  const all = [...root.querySelectorAll<HTMLElement>("[data-fact-card]")];
  const nearest = (els: HTMLElement[]) =>
    els
      .map((el) => ({ el, rect: el.getBoundingClientRect() }))
      .reduce<{ el: HTMLElement; rect: DOMRect } | null>(
        (best, c) => (!best || distance(c.rect, x, y) < distance(best.rect, x, y) ? c : best),
        null,
      );
  if (kind === "card") {
    const section = nearest([...root.querySelectorAll<HTMLElement>("[data-fact-section]")])?.el;
    if (!section) return null;
    const sectionId = section.dataset.factSection!;
    const inSection = all.filter((el) => section.contains(el));
    const cards = inSection.filter((el) => el.dataset.factCard !== id);
    const hit = nearest(cards);
    if (!hit) return { cardId: "", sectionId, index: 0, anchorId: "", side: "after", inline: false };
    const { rect, el } = hit;
    const inline = inSection.some((a) => a !== el && Math.abs(a.getBoundingClientRect().top - rect.top) < 4);
    const after = inline ? x > rect.left + rect.width / 2 : y > rect.top + rect.height / 2;
    return {
      cardId: "",
      sectionId,
      index: cards.indexOf(el) + (after ? 1 : 0),
      anchorId: el.dataset.factCard!,
      side: after ? "after" : "before",
      inline,
    };
  }
  const hit = nearest(all);
  if (!hit) return null;
  const rows = [...hit.el.querySelectorAll<HTMLElement>("[data-fact-row]")].filter((el) => el.dataset.factRow !== id);
  const at = rows.findIndex((el) => {
    const r = el.getBoundingClientRect();
    return y < r.top + r.height / 2;
  });
  const index = at < 0 ? rows.length : at;
  return {
    cardId: hit.el.dataset.factCard!,
    sectionId: "",
    index,
    anchorId: rows[index]?.dataset.factRow ?? "",
    side: "before",
    inline: false,
  };
}

export function useFactDrag(
  root: RefObject<HTMLElement | null>,
  onDrop: (kind: FactDragKind, id: string, drop: FactDrop) => void,
) {
  const [drag, setDrag] = useState<FactDrag | null>(null);
  const drop = useRef(onDrop);
  drop.current = onDrop;
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  const start = (e: ReactPointerEvent, kind: FactDragKind, id: string, label: string) => {
    if (e.button !== 0 || !root.current) return;
    stop.current?.();
    const from = { x: e.clientX, y: e.clientY };
    let now: FactDrag | null = null;
    let frame = 0;

    // ProseMirror setzt draggable am Block, sonst zöge der Browser ihn mit
    const locked: HTMLElement[] = [];
    for (let p = (e.target as HTMLElement).parentElement; p && !p.classList.contains("ProseMirror"); p = p.parentElement) {
      if (p.getAttribute("draggable") === "true") {
        p.draggable = false;
        locked.push(p);
      }
    }
    const scroller = scrollParent(root.current);

    const at = (x: number, y: number) => {
      if (!root.current) return;
      now = { kind, id, label, x, y, drop: findFactDrop(root.current, kind, id, x, y) };
      setDrag(now);
    };
    const scroll = () => {
      frame = requestAnimationFrame(scroll);
      if (!now || !scroller) return;
      const by = now.y < EDGE_PX ? -10 : now.y > window.innerHeight - EDGE_PX ? 10 : 0;
      if (!by) return;
      const top = scroller.scrollTop;
      scroller.scrollTop += by;
      if (scroller.scrollTop !== top) at(now.x, now.y);
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      if (!now && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < START_PX) return;
      if (!now) frame = requestAnimationFrame(scroll);
      ev.preventDefault();
      at(ev.clientX, ev.clientY);
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      const last = now;
      stop.current?.();
      if (ev.type === "pointerup" && last?.drop) drop.current(kind, id, last.drop);
    };
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape" || !now) return;
      ev.preventDefault();
      ev.stopPropagation();
      stop.current?.();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("keydown", key, true);
    stop.current = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("keydown", key, true);
      for (const el of locked) el.draggable = true;
      stop.current = null;
      setDrag(null);
    };
  };
  return { drag, start };
}
