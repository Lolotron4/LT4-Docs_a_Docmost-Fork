// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Eine einzelne Tabellenzelle unterteilen, auch wenn sie nie verbunden wurde. Die Nachbarzellen
// werden dafür über die neue Spalte oder Zeile gespannt und sehen danach aus wie vorher.
import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { CellSelection, TableMap, cellAround } from "@tiptap/pm/tables";
import { MIN_COLUMN_WIDTH } from "./table-size";
import { getTableColumnWidths } from "./utils/column-widths";

/** Seite, auf der die neue leere Zelle entsteht. */
export type DivideSide = "left" | "right" | "up" | "down";

/** Leere Zelle mit Farbe und Ausrichtung der geteilten Zelle. */
function emptyCellLike(cell: Node, attrs: Record<string, unknown>): Node | null {
  const first = cell.firstChild;
  const content =
    first?.type.name === "paragraph" && first.attrs.textAlign
      ? first.type.create({ textAlign: first.attrs.textAlign })
      : null;
  return cell.type.createAndFill({ ...cell.attrs, ...attrs }, content);
}

/**
 * Spaltenbreiten nach dem Halbieren von `col`. Automatische Spalten teilen sich den Platz
 * gleichmäßig, eine Spalte mehr würde also alle verschieben. Darum bekommen sie ihre gemessene
 * Breite, nur die breiteste andere bleibt automatisch und füllt weiter den Rest der Seite.
 */
export function halveColumn(
  widths: number[],
  col: number,
  measured?: number[] | null,
): number[] {
  const result = [...widths];
  const halves = (width: number) => [
    Math.max(MIN_COLUMN_WIDTH, Math.ceil(width / 2)),
    Math.max(MIN_COLUMN_WIDTH, Math.floor(width / 2)),
  ];
  if (widths[col]) {
    result.splice(col, 1, ...halves(widths[col]));
    return result;
  }
  const others = widths.map((w, i) => (!w && i !== col ? i : -1)).filter((i) => i >= 0);
  if (!others.length || !measured?.every((w) => w > 0)) {
    result.splice(col, 1, 0, 0);
    return result;
  }
  const widest = others.reduce((a, b) => (measured[b] > measured[a] ? b : a));
  for (const i of others) if (i !== widest) result[i] = Math.round(measured[i]);
  result.splice(col, 1, ...halves(measured[col]));
  return result;
}

/** Position der Zelle am Cursor, null außerhalb einer Tabelle oder bei mehreren Zellen. */
export function currentCellPos(state: EditorState): number | null {
  const { selection } = state;
  if (selection instanceof CellSelection) {
    const { $anchorCell, $headCell } = selection;
    return $anchorCell.pos === $headCell.pos ? $anchorCell.pos : null;
  }
  return cellAround(selection.$from)?.pos ?? null;
}

/** Teilt die Zelle, die neue leere Zelle liegt rechts bzw. unten. */
function divide(
  state: EditorState,
  cellPos: number,
  sideBySide: boolean,
  measured?: number[] | null,
): { tr: Transaction; addedPos: number } | null {
  const $cell = state.doc.resolve(cellPos);
  const cell = $cell.nodeAfter;
  const table = $cell.node(-1);
  if (!cell || table?.type.spec.tableRole !== "table") return null;

  const start = $cell.start(-1);
  const map = TableMap.get(table);
  const target = cellPos - start;
  const rect = map.findCell(target);
  const { colspan, rowspan, colwidth } = cell.attrs;
  const tr = state.tr;
  const insert = (pos: number, node: Node) => ({
    tr: tr.insert(pos, node),
    addedPos: pos,
  });

  if (sideBySide) {
    if (colspan > 1) {
      // Verbundene Zelle: an einer vorhandenen Spaltengrenze teilen
      const left = Math.ceil(colspan / 2);
      const part = (from: number, to?: number) => {
        const widths = colwidth?.slice(from, to);
        return widths?.some((w: number) => w > 0) ? widths : null;
      };
      const added = emptyCellLike(cell, {
        colspan: colspan - left,
        colwidth: part(left),
      });
      if (!added) return null;
      tr.setNodeMarkup(cellPos, null, {
        ...cell.attrs,
        colspan: left,
        colwidth: part(0, left),
      });
      return insert(cellPos + cell.nodeSize, added);
    }

    const widths = halveColumn(getTableColumnWidths(table), rect.left, measured);
    const slice = (from: number, to: number) => {
      const part = widths.slice(from, to);
      return part.some((w) => w > 0) ? part : null;
    };
    const added = emptyCellLike(cell, {
      colspan: 1,
      colwidth: slice(rect.left + 1, rect.left + 2),
    });
    if (!added) return null;
    for (const pos of new Set(map.map)) {
      const node = table.nodeAt(pos)!;
      const { left, right } = map.findCell(pos);
      // Grenzen im neuen Raster, das hinter rect.left eine Spalte mehr hat
      const newLeft = left > rect.left ? left + 1 : left;
      const newRight = right > rect.left && pos !== target ? right + 1 : right;
      tr.setNodeMarkup(start + pos, null, {
        ...node.attrs,
        colspan: newRight - newLeft,
        colwidth: slice(newLeft, newRight),
      });
    }
    return insert(cellPos + cell.nodeSize, added);
  }

  if (rowspan > 1) {
    const top = Math.ceil(rowspan / 2);
    const added = emptyCellLike(cell, { rowspan: rowspan - top });
    if (!added) return null;
    tr.setNodeMarkup(cellPos, null, { ...cell.attrs, rowspan: top });
    return insert(start + map.positionAt(rect.top + top, rect.left, table), added);
  }

  const added = emptyCellLike(cell, { rowspan: 1 });
  if (!added) return null;
  const firstInRow = rect.top * map.width;
  for (const pos of new Set(map.map.slice(firstInRow, firstInRow + map.width))) {
    if (pos === target) continue;
    const node = table.nodeAt(pos)!;
    tr.setNodeMarkup(start + pos, null, {
      ...node.attrs,
      rowspan: node.attrs.rowspan + 1,
    });
  }
  const row = $cell.parent;
  tr.insert($cell.after(), row.type.create(row.attrs, added));
  return { tr, addedPos: $cell.after() + 1 };
}

/** Der Inhalt bleibt zusammen, die neue leere Zelle entsteht auf der Seite `side`. */
export function divideCellTransaction(
  state: EditorState,
  cellPos: number,
  side: DivideSide,
  measured?: number[] | null,
): Transaction | null {
  const sideBySide = side === "left" || side === "right";
  const result = divide(state, cellPos, sideBySide, measured);
  if (!result || side === "right" || side === "down") return result?.tr ?? null;

  // Links und oben: Inhalt in die neue Zelle umziehen, die alte wird die leere
  const { tr, addedPos } = result;
  const cell = tr.doc.nodeAt(cellPos)!;
  const added = tr.doc.nodeAt(addedPos)!;
  const cursor = state.selection.from - cellPos;
  tr.replaceWith(addedPos + 1, addedPos + 1 + added.content.size, cell.content);
  tr.replaceWith(cellPos + 1, cellPos + 1 + cell.content.size, added.content);
  const moved = addedPos + added.content.size - cell.content.size;
  const inside = cursor > 0 && cursor < cell.nodeSize ? cursor : 1;
  return tr.setSelection(TextSelection.near(tr.doc.resolve(moved + inside)));
}

/** Breite jeder Spalte auf dem Bildschirm, null wenn eine nicht messbar ist. */
function measureColumns(editor: Editor, cellPos: number): number[] | null {
  const $cell = editor.state.doc.resolve(cellPos);
  const map = TableMap.get($cell.node(-1));
  const widths: number[] = new Array(map.width).fill(0);
  for (const pos of new Set(map.map)) {
    const { left, right } = map.findCell(pos);
    if (right - left !== 1 || widths[left]) continue;
    const dom = editor.view.nodeDOM($cell.start(-1) + pos) as HTMLElement | null;
    widths[left] = dom?.offsetWidth ?? 0;
  }
  return widths.every((w) => w > 0) ? widths : null;
}

/** Unterteilt die Zelle an `cellPos`, sonst die Zelle mit dem Cursor. */
export function divideCell(
  editor: Editor,
  side: DivideSide,
  cellPos: number | null = currentCellPos(editor.state),
): boolean {
  if (cellPos === null || !editor.isEditable) return false;
  const measured =
    side === "left" || side === "right" ? measureColumns(editor, cellPos) : null;
  const tr = divideCellTransaction(editor.state, cellPos, side, measured);
  if (!tr) return false;
  editor.view.dispatch(tr);
  editor.commands.focus(undefined, { scrollIntoView: false });
  return true;
}
