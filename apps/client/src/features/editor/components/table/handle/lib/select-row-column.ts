import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorState } from "@tiptap/pm/state";
import { CellSelection, TableMap } from "@tiptap/pm/tables";

export type Orientation = "col" | "row";

/**
 * LT4: Range of rows a column handle covers (or of columns a row handle covers). Merged cells at
 * either end, like a title row above all columns, would stretch the selection over their
 * neighbours, so they are left out. Merged cells in between still stretch it.
 */
export function getHandleRange(
  map: TableMap,
  orientation: Orientation,
  index: number,
): { from: number; to: number } {
  const isCol = orientation === "col";
  const extents = Array.from({ length: isCol ? map.height : map.width }, (_, i) => {
    const cell = map.findCell(
      map.map[isCol ? i * map.width + index : index * map.width + i],
    );
    return isCol ? [cell.left, cell.right] : [cell.top, cell.bottom];
  });

  // The usual extent of this column or row, the narrower one in a tie
  const counts = new Map<string, number>();
  for (const e of extents) counts.set(e.join(), (counts.get(e.join()) ?? 0) + 1);
  const size = ([start, end]: number[]) => end - start;
  const usual = extents.reduce((best, e) => {
    const diff = counts.get(e.join())! - counts.get(best.join())!;
    return diff > 0 || (diff === 0 && size(e) < size(best)) ? e : best;
  });
  const fits = (i: number) => extents[i][0] >= usual[0] && extents[i][1] <= usual[1];

  let from = 0;
  let to = extents.length;
  while (!fits(from)) from++;
  while (!fits(to - 1)) to--;
  return { from, to };
}

export function buildRowOrColumnSelection(
  state: EditorState,
  tableNode: ProseMirrorNode,
  tablePos: number,
  orientation: Orientation,
  index: number,
): CellSelection | null {
  const map = TableMap.get(tableNode);
  const tableStart = tablePos + 1;

  if (orientation === "col") {
    if (index < 0 || index >= map.width) return null;
    const { from, to } = getHandleRange(map, orientation, index);
    const firstCellPos = tableStart + map.map[from * map.width + index];
    const lastCellPos = tableStart + map.map[(to - 1) * map.width + index];
    const $first = state.doc.resolve(firstCellPos);
    const $last = state.doc.resolve(lastCellPos);
    return from === 0 && to === map.height
      ? CellSelection.colSelection($first, $last)
      : new CellSelection($first, $last);
  }

  if (index < 0 || index >= map.height) return null;
  const { from, to } = getHandleRange(map, orientation, index);
  const firstCellPos = tableStart + map.map[index * map.width + from];
  const lastCellPos = tableStart + map.map[index * map.width + to - 1];
  const $first = state.doc.resolve(firstCellPos);
  const $last = state.doc.resolve(lastCellPos);
  return from === 0 && to === map.width
    ? CellSelection.rowSelection($first, $last)
    : new CellSelection($first, $last);
}
