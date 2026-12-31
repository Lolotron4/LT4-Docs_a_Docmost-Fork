// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Zeilenhöhe und Spaltenbreite der ausgewählten Zellen lesen und setzen (null = automatisch).
import type { Editor } from "@tiptap/core";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { isInTable, selectedRect } from "@tiptap/pm/tables";
import { getTableColumnWidths } from "./utils/column-widths";

export const MIN_ROW_HEIGHT = 20;
export const MIN_COLUMN_WIDTH = 49;
export const MAX_TABLE_SIZE = 2000;

const clamp = (value: number, min: number) =>
  Math.min(MAX_TABLE_SIZE, Math.max(min, Math.round(value)));
export const clampRowHeight = (value: number) => clamp(value, MIN_ROW_HEIGHT);

export type TableSizeKind = "row" | "column";

/**
 * Betroffene Zeilen oder Spalten. Eine Auswahl wächst um verbundene Zellen: Mit einer Titelzeile
 * über alle Spalten wäre jede Spalte gemeint. Die Griffe geben darum ihren Index an.
 */
export function targetRange(
  state: EditorState,
  kind: TableSizeKind,
  index?: number,
): { from: number; to: number } {
  if (index !== undefined) return { from: index, to: index + 1 };
  const { left, right, top, bottom } = selectedRect(state);
  return kind === "row" ? { from: top, to: bottom } : { from: left, to: right };
}

/** Schreibt die Breiten aller Spalten in die Zellen. */
function applyColumnWidths(state: EditorState, widths: number[]): Transaction {
  const { map, table, tableStart } = selectedRect(state);
  const tr = state.tr;
  for (const pos of new Set(map.map)) {
    const node = table.nodeAt(pos)!;
    const { left, right } = map.findCell(pos);
    const part = widths.slice(left, right);
    const colwidth = part.some((w) => w > 0) ? part : null;
    if (JSON.stringify(colwidth) !== JSON.stringify(node.attrs.colwidth ?? null)) {
      tr.setNodeMarkup(tableStart + pos, null, { ...node.attrs, colwidth });
    }
  }
  return tr;
}

export function tableSizeTransaction(
  state: EditorState,
  kind: TableSizeKind,
  size: number | null,
  index?: number,
): Transaction | null {
  if (!isInTable(state)) return null;
  const { table, tableStart } = selectedRect(state);
  const { from, to } = targetRange(state, kind, index);
  if (kind === "column") {
    const widths = getTableColumnWidths(table);
    const width = size === null ? 0 : clamp(size, MIN_COLUMN_WIDTH);
    for (let col = from; col < to; col++) widths[col] = width;
    return applyColumnWidths(state, widths);
  }
  const tr = state.tr;
  const rowHeight = size === null ? null : clampRowHeight(size);
  table.forEach((row, offset, i) => {
    if (i < from || i >= to) return;
    tr.setNodeMarkup(tableStart + offset, null, { ...row.attrs, rowHeight });
  });
  return tr;
}

export function setTableSize(
  editor: Editor,
  kind: TableSizeKind,
  size: number | null,
  index?: number,
): boolean {
  const tr = editor.isEditable ? tableSizeTransaction(editor.state, kind, size, index) : null;
  if (!tr) return false;
  editor.view.dispatch(tr);
  return true;
}

/** Eingestellte Größe der ersten ausgewählten Zeile bzw. Spalte und die Größe am Bildschirm. */
export function getTableSize(
  editor: Editor,
  kind: TableSizeKind,
  index?: number,
): { size: number | null; shown: number | null } {
  const { state, view } = editor;
  if (!isInTable(state)) return { size: null, shown: null };
  const { table, tableStart, map } = selectedRect(state);
  const { from } = targetRange(state, kind, index);
  if (kind === "row") {
    let pos = tableStart;
    for (let i = 0; i < from; i++) pos += table.child(i).nodeSize;
    const dom = view.nodeDOM(pos) as HTMLElement | null;
    return {
      size: table.child(from).attrs.rowHeight ?? null,
      shown: dom?.offsetHeight || null,
    };
  }
  const pos = map.map.find((p) => {
    const cell = map.findCell(p);
    return cell.left === from && cell.right === from + 1;
  });
  const dom =
    pos === undefined ? null : (view.nodeDOM(tableStart + pos) as HTMLElement | null);
  return {
    size: getTableColumnWidths(table)[from] || null,
    shown: dom?.offsetWidth || null,
  };
}
