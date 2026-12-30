// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Vollbild der Mini-Games. Das ganze Dokument geht ins Vollbild, damit Rückfragen, Menüs und Hinweise
// (Portale an <body>) sichtbar bleiben. Ohne Browser-Vollbild (iPhone) füllt das Spiel das Fenster.
import { useCallback, useEffect, useState } from "react";

const leave = () => {
  if (document.fullscreenElement === document.documentElement) document.exitFullscreen?.().catch(() => undefined);
};

/** `available`: nur diese Spiele haben ein Vollbild. `escape`: Escape darf es beenden (kein Menü offen). */
export function useFullScreen(available: boolean, escape: boolean) {
  const [wanted, setWanted] = useState(false);
  const full = wanted && available;
  const toggle = useCallback(() => {
    if (wanted) return setWanted(false);
    setWanted(true);
    document.documentElement.requestFullscreen?.().catch(() => undefined);
  }, [wanted]);
  useEffect(() => {
    if (!full) return;
    const change = () => !document.fullscreenElement && setWanted(false);
    document.addEventListener("fullscreenchange", change);
    return () => {
      document.removeEventListener("fullscreenchange", change);
      setWanted(false);
      leave();
    };
  }, [full]);
  useEffect(() => {
    if (!full || !escape) return;
    // Im Browser-Vollbild behandelt der Browser Escape selbst
    const key = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && !document.fullscreenElement && setWanted(false);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [full, escape]);
  return { full, toggle };
}

/** Bildpunkte je Einheit einer `height` hohen Zeichenfläche: scharf auch dann, wenn sie den Bildschirm füllt */
export function boardPixels(height: number, usual = window.devicePixelRatio || 1, most = 2) {
  const filling = ((window.devicePixelRatio || 1) * window.screen.height * 0.85) / height;
  return Math.min(most, Math.max(usual, filling));
}

/** Fensterhöhe, mit der die Bretter rechnen; im Vollbild wie --game-h in games.module.css */
export function gameHeight(el: Element) {
  const h = parseFloat(getComputedStyle(el).getPropertyValue("--game-room"));
  return window.innerHeight + (h || 0);
}
export const isFull = (el: Element) => !!el.closest("[data-game-full]");
