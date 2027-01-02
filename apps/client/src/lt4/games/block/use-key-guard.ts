// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { type RefObject, useEffect, useState } from "react";

const TYPING = "input, textarea, select, [contenteditable='true'], [contenteditable='']";

/**
 * Die Bretter hören Tasten am Fenster ab. Im Spielfenster ist das richtig, auf einer Seite gehören Tasten dem Spiel nur,
 * solange man zuletzt ins Spiel geklickt hat und nicht woanders schreibt. Alles andere hält dieser Wächter am Dokument
 * auf, bevor es das Fenster erreicht. Escape, Tab und Kürzel mit Strg (außer Strg+Z) bleiben für die Seite.
 * @returns ob das Spiel die Tasten gerade bekommt
 */
export function useKeyGuard(ref: RefObject<HTMLElement | null>) {
  const [engaged, setEngaged] = useState(true);
  useEffect(() => {
    let on = true;
    const inside = (t: EventTarget | null) => t instanceof Node && !!ref.current?.contains(t);
    const overlay = (t: EventTarget | null) => t instanceof Element && !!t.closest("[data-portal]");
    const pointer = (e: Event) => {
      if (overlay(e.target)) return;
      on = inside(e.target);
      setEngaged(on);
    };
    const key = (e: KeyboardEvent) => {
      const t = e.target;
      if (inside(t) || overlay(t)) return;
      if (on && !(t instanceof Element && t.closest(TYPING))) return;
      if (e.key === "Escape" || e.key === "Tab") return;
      if ((e.ctrlKey || e.metaKey || e.altKey) && e.key.toLowerCase() !== "z") return;
      e.stopPropagation();
    };
    document.addEventListener("pointerdown", pointer, true);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", pointer, true);
      document.removeEventListener("keydown", key);
    };
  }, [ref]);
  return engaged;
}
