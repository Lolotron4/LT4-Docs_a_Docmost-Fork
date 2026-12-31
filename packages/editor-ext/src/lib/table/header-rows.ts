// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Beliebige Zeilen als Kopfzeile festlegen. Kopfzeilen am Tabellenanfang bleiben beim Scrollen stehen.
import type { Editor } from "@tiptap/core";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { isInTable, selectedRect } from "@tiptap/pm/tables";
import { targetRange } from "./table-size";

function selectedRowCells(state: EditorState, index?: number) {
  const { map, table, tableStart } = selectedRect(state);
  const { from: top, to: bottom } = targetRange(state, "row", index);
  // Nur Zellen, die in diesen Zeilen beginnen
  return [...new Set(map.map.slice(top * map.width, bottom * map.width))]
    .filter((pos) => map.findCell(pos).top >= top)
    .map((pos) => ({ pos: tableStart + pos, node: table.nodeAt(pos)! }));
}

export function isHeaderRowSelected(state: EditorState, index?: number): boolean {
  if (!isInTable(state)) return false;
  const cells = selectedRowCells(state, index);
  return cells.length > 0 && cells.every(({ node }) => node.type.name === "tableHeader");
}

export function toggleHeaderRowsTransaction(
  state: EditorState,
  index?: number,
): Transaction | null {
  if (!isInTable(state)) return null;
  const { tableHeader, tableCell } = state.schema.nodes;
  const type = isHeaderRowSelected(state, index) ? tableCell : tableHeader;
  const tr = state.tr;
  for (const { pos, node } of selectedRowCells(state, index)) {
    if (node.type !== type) tr.setNodeMarkup(pos, type, node.attrs);
  }
  return tr;
}

/** Macht die ausgewählten Zeilen zu Kopfzeilen, oder zurück, wenn sie es schon alle sind. */
export function toggleSelectedHeaderRows(editor: Editor, index?: number): boolean {
  const tr = editor.isEditable ? toggleHeaderRowsTransaction(editor.state, index) : null;
  if (!tr) return false;
  editor.view.dispatch(tr);
  editor.commands.focus(undefined, { scrollIntoView: false });
  return true;
}
