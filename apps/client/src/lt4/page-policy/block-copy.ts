// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Seitenschutz "nicht kopieren": Kopieren, Ausschneiden und Ziehen unterbinden.
import { useEffect, useRef } from "react";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";

/** Kopieren (Strg+C, Ausschneiden, Ziehen) auf der Seite unterbinden. */
export function useBlockCopy(active: boolean) {
  const { t } = useTranslation();
  const lastShown = useRef(0);
  useEffect(() => {
    if (!active) return;
    const block = (e: Event) => {
      const target = e.target as HTMLElement | null;
      // Eingabefelder (Suche, Kommentare, Aufgaben-Antworten) bleiben frei
      if (target?.closest?.("input, textarea, [data-lt4-allow-copy]")) return;
      e.preventDefault();
      if (Date.now() - lastShown.current > 3000) {
        lastShown.current = Date.now();
        notifications.show({ message: t("This page is protected and cannot be copied.") });
      }
    };
    document.addEventListener("copy", block, true);
    document.addEventListener("cut", block, true);
    document.addEventListener("dragstart", block, true);
    document.body.classList.add("lt4-no-copy");
    return () => {
      document.removeEventListener("copy", block, true);
      document.removeEventListener("cut", block, true);
      document.removeEventListener("dragstart", block, true);
      document.body.classList.remove("lt4-no-copy");
    };
  }, [active, t]);
}

