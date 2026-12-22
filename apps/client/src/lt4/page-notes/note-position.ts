// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Wo ein Zettel auf der Seite liegt. Er hängt an einem Absatz oder einer
// Überschrift (data-id) und wandert mit, wenn darüber etwas eingefügt wird.
import type { INotePosition } from "./page-notes-service";

export const NOTE_WIDTH = 220;
export const NOTE_ICON_SIZE = 32;
export const NOTES_LAYER_ATTR = "data-lt4-notes-layer";
/** Kennzeichnet Zettel und eingeklappte Zettel auf der Seite */
export const NOTE_ATTR = "data-lt4-note";
/** Neue Zettel liegen knapp neben dem Text (die Ebene enthält den Innenabstand des Editors) */
const MARGIN_X = 0.955;
/** Unterhalb der festen Kopfzeilen */
const VISIBLE_TOP = 140;
const NEW_NOTE_HEIGHT = 110;
const STACK_GAP = 10;
/** Ab dieser Verschiebung gilt der vorgesehene Platz als nicht vorhanden */
const CROWDED_PX = 24;

export interface AnchorBox {
  id: string;
  top: number;
}

export interface PlacedNote {
  left: number;
  top: number;
  /** Am Rand ist kein Platz: der Zettel würde Text verdecken */
  crowded: boolean;
}

/** Grenzen und Werte relativ zur linken oberen Ecke der Ebene. */
export function placeNote(
  position: INotePosition,
  anchorTop: number | null,
  layerWidth: number,
  bounds: { left: number; right: number },
): PlacedNote {
  const wanted = position.x * layerWidth;
  const left = clamp(wanted, bounds.left, bounds.right - NOTE_WIDTH);
  return {
    left: Math.round(left),
    top: Math.max(0, anchorTop === null ? position.top : anchorTop + position.y),
    crowded: Math.abs(left - wanted) > CROWDED_PX,
  };
}

/** Umgekehrt: Pixel in der Ebene -> Block + Abstand. Nimmt den letzten Block darüber. */
export function positionFromPixels(
  left: number,
  top: number,
  layerWidth: number,
  anchors: AnchorBox[],
): INotePosition {
  let best: AnchorBox | null = null;
  for (const a of anchors) {
    if (a.top <= top && (!best || a.top >= best.top)) best = a;
  }
  best ??= anchors[0] ?? null;
  return {
    anchorId: best?.id ?? null,
    x: round(clamp(layerWidth ? left / layerWidth : 0, -3, 4), 4),
    y: Math.round(top - (best?.top ?? 0)),
    top: Math.round(top),
  };
}

export function readAnchors(layer: HTMLElement): AnchorBox[] {
  const origin = layer.getBoundingClientRect().top;
  const boxes: AnchorBox[] = [];
  layer.querySelectorAll<HTMLElement>(".ProseMirror [data-id]").forEach((el) => {
    const rect = el.getBoundingClientRect();
    // Eingeklappte Blöcke haben keine Höhe und taugen nicht als Anker
    if (el.dataset.id && rect.height > 0) {
      boxes.push({ id: el.dataset.id, top: rect.top - origin });
    }
  });
  return boxes;
}

/** Platz zwischen den Seitenleisten, relativ zur Ebene. */
export function readBounds(layer: HTMLElement) {
  const origin = layer.getBoundingClientRect().left;
  const main = layer.closest("main") ?? document.documentElement;
  const rect = main.getBoundingClientRect();
  const style = getComputedStyle(main);
  // Der normale Innenabstand (16px) darf mitbenutzt werden, der Platz der Seitenleisten nicht
  const inset = (padding: string) => Math.max(4, (parseFloat(padding) || 0) - 12);
  return {
    left: rect.left + inset(style.paddingLeft) - origin,
    right: rect.right - inset(style.paddingRight) - origin,
  };
}

/** Erste freie Höhe ab `from`, an der ein neuer Zettel keinen anderen verdeckt. */
export function freeTop(from: number, taken: { top: number; bottom: number }[]): number {
  let top = from;
  for (const t of [...taken].sort((a, b) => a.top - b.top)) {
    if (t.top < top + NEW_NOTE_HEIGHT && t.bottom + STACK_GAP > top) top = t.bottom + STACK_GAP;
  }
  return top;
}

/** Neuer Zettel: rechter Rand, auf Höhe des sichtbaren Ausschnitts, unter vorhandenen Zetteln. */
export function defaultPosition(): INotePosition {
  const layer = document.querySelector<HTMLElement>(`[${NOTES_LAYER_ATTR}]`);
  if (!layer) return { anchorId: null, x: MARGIN_X, y: 0, top: 0 };
  const rect = layer.getBoundingClientRect();
  const taken = [...layer.querySelectorAll<HTMLElement>(`[${NOTE_ATTR}]`)]
    .map((el) => el.getBoundingClientRect())
    // Zettel weiter links stören nicht
    .filter((r) => r.right > rect.right - NOTE_WIDTH / 2)
    .map((r) => ({ top: r.top - rect.top, bottom: r.bottom - rect.top }));
  const top = freeTop(Math.max(0, VISIBLE_TOP - rect.top), taken);
  return positionFromPixels(rect.width * MARGIN_X, top, rect.width, readAnchors(layer));
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, Math.max(min, max)));
const round = (v: number, digits: number) => Number(v.toFixed(digits));
