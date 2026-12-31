// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Senkrechte Ausrichtung (oben/mitte/unten) des Inhalts einer Tabellenzelle.
import type { Attribute, Editor } from "@tiptap/core";

export type CellVerticalAlign = "top" | "middle" | "bottom";

/** Oben ist der Standard und wird nicht gespeichert (null). */
const normalize = (value: unknown): "middle" | "bottom" | null =>
  value === "middle" || value === "bottom" ? value : null;

/**
 * Gelesen wird nur das eigene data-Attribut: Excel und Google Tabellen schreiben an jede
 * Zelle "vertical-align: bottom", eingefügte Tabellen sollen aber oben ausgerichtet bleiben.
 */
export const verticalAlignAttribute: Partial<Attribute> = {
  default: null,
  parseHTML: (element: HTMLElement) =>
    normalize(element.getAttribute("data-vertical-align")),
  renderHTML: (attributes) => {
    const value = normalize(attributes.verticalAlign);
    if (!value) return {};
    return { style: `vertical-align: ${value}`, "data-vertical-align": value };
  },
};

/** Ausrichtung der aktuellen Zelle, null außerhalb einer Tabelle. */
export function getCellVerticalAlign(editor: Editor): CellVerticalAlign | null {
  const type = ["tableCell", "tableHeader"].find((name) => editor.isActive(name));
  if (!type) return null;
  return normalize(editor.getAttributes(type).verticalAlign) ?? "top";
}

/** Richtet die Zelle mit dem Cursor oder alle markierten Zellen aus. */
export function setCellVerticalAlign(
  editor: Editor,
  value: CellVerticalAlign,
): boolean {
  const attrs = { verticalAlign: normalize(value) };
  return editor
    .chain()
    .focus(undefined, { scrollIntoView: false })
    .updateAttributes("tableCell", attrs)
    .updateAttributes("tableHeader", attrs)
    .run();
}
