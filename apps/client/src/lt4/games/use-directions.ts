// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Pfeiltasten, W A S D und Wischen für Spiele mit vier Richtungen.
import { useEffect, useRef } from "react";

const KEYS: Record<string, number> = { arrowup: 0, w: 0, arrowright: 1, d: 1, arrowdown: 2, s: 2, arrowleft: 3, a: 3 };
export const isTyping = (e: Event) => !!(e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable=true]");

/** Ruft go(0–3) = hoch, rechts, runter, links auf; das Ergebnis gehört auf das Spielfeld. */
export function useDirections(active: boolean, go: (d: number) => void, onKey?: (key: string) => boolean) {
  const live = useRef({ go, onKey });
  live.current = { go, onKey };
  const from = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!active) return;
    const down = (e: KeyboardEvent) => {
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k in KEYS) live.current.go(KEYS[k]);
      else if (!live.current.onKey?.(k)) return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [active]);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      from.current = { x: e.clientX, y: e.clientY };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const a = from.current;
      if (!a) return;
      const [dx, dy] = [e.clientX - a.x, e.clientY - a.y];
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
      from.current = null;
      live.current.go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
    },
    onPointerUp: () => {
      from.current = null;
    },
  };
}
