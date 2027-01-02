// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Hinweis an der Checkbox einer Checkliste. Auch von der Client-App genutzt (nur relative Importe).
import i18n from "i18next";
import type { TaskState } from "@docmost/editor-ext";

export function taskStateHint(state: TaskState): string {
  if (state === "done") return i18n.t("Done. Click again for partly done.");
  if (state === "partial") return i18n.t("Partly done. Click to reopen.");
  return i18n.t("Open. Click for done, right-click for partly done.");
}
