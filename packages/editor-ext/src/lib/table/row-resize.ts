// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Zeilenhöhe durch Ziehen am unteren Rand einer Zeile ändern, so wie die Breite bei Spalten.
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { TableMap } from "@tiptap/pm/tables";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { MIN_ROW_HEIGHT, clampRowHeight } from "./table-size";

interface RowResizeState {
  /** Position der Zeile, deren unterer Rand gegriffen werden kann, sonst -1. */
  row: number;
  /** Höhe während des Ziehens, sonst null. */
  height: number | null;
}

const IDLE: RowResizeState = { row: -1, height: null };
/** Fangbereich ober- und unterhalb der Linie. */
const HANDLE = 4;
/** An den Seitenrändern hat das Ziehen der Spalten Vorrang. */
const COLUMN_HANDLE = 5;

export const rowResizingPluginKey = new PluginKey<RowResizeState>("lt4RowResizing");

function isRow(state: EditorState, pos: number) {
  return state.doc.nodeAt(pos)?.type.spec.tableRole === "row";
}

/** Zeile, deren unterer Rand unter dem Mauszeiger liegt. */
function rowAtEdge(view: EditorView, event: MouseEvent): number {
  const target = event.target instanceof Element ? event.target.closest("td, th") : null;
  if (!target || !view.dom.contains(target)) return -1;
  const rect = target.getBoundingClientRect();
  if (event.clientX - rect.left <= COLUMN_HANDLE) return -1;
  if (rect.right - event.clientX <= COLUMN_HANDLE) return -1;
  const below = rect.bottom - event.clientY <= HANDLE;
  if (!below && event.clientY - rect.top > HANDLE) return -1;

  const $cell = view.state.doc.resolve(view.posAtDOM(target, 0) - 1);
  const table = $cell.node(-1);
  if (table?.type.spec.tableRole !== "table") return -1;
  const { top, bottom } = TableMap.get(table).findCell($cell.pos - $cell.start(-1));
  const index = below ? bottom - 1 : top - 1;
  return index < 0 ? -1 : $cell.posAtIndex(index, -1);
}

function decorate(state: EditorState, { row, height }: RowResizeState) {
  const node = state.doc.nodeAt(row);
  if (!node) return null;
  const $row = state.doc.resolve(row);
  const table = $row.parent;
  const map = TableMap.get(table);
  const start = $row.start();
  const index = $row.index();
  const decorations: Decoration[] = [];
  if (height !== null) {
    decorations.push(
      Decoration.node(row, row + node.nodeSize, { style: `height: ${height}px` }),
    );
  }
  // Linie an allen Zellen, die an diesem Rand enden, auch an verbundenen
  for (const pos of new Set(map.map.slice(index * map.width, (index + 1) * map.width))) {
    if (map.findCell(pos).bottom !== index + 1) continue;
    decorations.push(
      Decoration.node(start + pos, start + pos + table.nodeAt(pos)!.nodeSize, {
        class: "lt4-row-resize-edge",
      }),
    );
  }
  return DecorationSet.create(state.doc, decorations);
}

export function rowResizing(): Plugin<RowResizeState> {
  const set = (view: EditorView, next: RowResizeState) =>
    view.dispatch(view.state.tr.setMeta(rowResizingPluginKey, next));
  const get = (view: EditorView) => rowResizingPluginKey.getState(view.state) ?? IDLE;

  return new Plugin<RowResizeState>({
    key: rowResizingPluginKey,
    state: {
      init: () => IDLE,
      apply(tr, prev, _old, state) {
        const next = tr.getMeta(rowResizingPluginKey) as RowResizeState | undefined;
        if (next) return next;
        if (prev.row < 0 || !tr.docChanged) return prev;
        const { pos, deleted } = tr.mapping.mapResult(prev.row, 1);
        return !deleted && isRow(state, pos) ? { ...prev, row: pos } : IDLE;
      },
    },
    props: {
      attributes: (state): Record<string, string> =>
        (rowResizingPluginKey.getState(state)?.row ?? -1) >= 0
          ? { class: "row-resize-cursor" }
          : {},
      decorations(state) {
        const current = rowResizingPluginKey.getState(state);
        return current && current.row >= 0 ? decorate(state, current) : null;
      },
      handleDOMEvents: {
        mousemove(view, event) {
          const current = get(view);
          if (current.height !== null) return false;
          // Mit gedrückter Taste wird Text oder ein Bereich markiert
          const row = view.editable && !event.buttons ? rowAtEdge(view, event) : -1;
          if (row !== current.row) set(view, { row, height: null });
          return false;
        },
        mouseleave(view) {
          const current = get(view);
          if (current.row >= 0 && current.height === null) set(view, IDLE);
          return false;
        },
        mousedown(view, event) {
          const { row } = get(view);
          if (row < 0 || !view.editable || event.button !== 0) return false;
          const dom = view.nodeDOM(row);
          if (!(dom instanceof HTMLElement)) return false;
          const startY = event.clientY;
          const startHeight = dom.offsetHeight;
          const win = view.dom.ownerDocument.defaultView ?? window;

          const stop = () => {
            win.removeEventListener("mousemove", move);
            win.removeEventListener("mouseup", finish);
          };
          const move = (e: MouseEvent) => {
            if (view.isDestroyed || get(view).height === null) return stop();
            if (!e.buttons) return finish();
            const height = Math.max(MIN_ROW_HEIGHT, startHeight + e.clientY - startY);
            if (height !== get(view).height) set(view, { ...get(view), height });
          };
          const finish = () => {
            stop();
            if (view.isDestroyed) return;
            const { row: pos, height } = get(view);
            const node = pos >= 0 ? view.state.doc.nodeAt(pos) : null;
            const tr = view.state.tr.setMeta(rowResizingPluginKey, IDLE);
            if (node && height !== null && height !== startHeight) {
              // Kleiner als der Inhalt geht nicht, dann ist die Höhe wieder automatisch
              const shown = (view.nodeDOM(pos) as HTMLElement | null)?.offsetHeight ?? height;
              const rowHeight = shown > height + 1 ? null : clampRowHeight(height);
              tr.setNodeMarkup(pos, null, { ...node.attrs, rowHeight });
            }
            view.dispatch(tr);
          };

          set(view, { row, height: startHeight });
          win.addEventListener("mousemove", move);
          win.addEventListener("mouseup", finish);
          event.preventDefault();
          return true;
        },
      },
    },
  });
}
