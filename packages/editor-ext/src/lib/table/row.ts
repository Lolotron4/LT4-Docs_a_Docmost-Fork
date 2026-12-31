import { TableRow as TiptapTableRow } from "@tiptap/extension-table";
import { clampRowHeight } from "./table-size";

export const TableRow = TiptapTableRow.extend({
  content: "(tableCell | tableHeader)*",

  addAttributes() {
    return {
      ...this.parent?.(),
      // LT4: Mindesthöhe in px. Nur das eigene Attribut lesen, Excel schreibt an jede Zeile eine Höhe.
      rowHeight: {
        default: null,
        parseHTML: (element) => {
          const height = Number(element.getAttribute("data-row-height"));
          return height > 0 ? clampRowHeight(height) : null;
        },
        renderHTML: (attributes) => {
          const height = Number(attributes.rowHeight);
          if (!(height > 0)) return {};
          const px = clampRowHeight(height);
          return { style: `height: ${px}px`, "data-row-height": px };
        },
      },
    };
  },
});
