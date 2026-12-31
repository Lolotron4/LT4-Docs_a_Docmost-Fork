// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Formate übertragen (Format-Pinsel): merkt sich das Aussehen einer Stelle und
 * überträgt es auf die nächste angeklickte oder markierte.
 *
 * - Schrift: fett, kursiv, Farben usw. Links, Kommentare und Text bleiben, wie sie sind.
 * - Absatz: Überschrift, Ausrichtung, Einzug, wenn ganze Absätze getroffen werden.
 * - Tabellenzelle: Farbe und senkrechte Ausrichtung, bei Klick in eine Zelle oder
 *   bei markierten Zellen.
 */
import { Extension, type Editor } from '@tiptap/core';
import type { Mark, Node as ProseMirrorNode, ResolvedPos } from '@tiptap/pm/model';
import {
  NodeSelection,
  Plugin,
  PluginKey,
  type EditorState,
  type Selection,
  type Transaction,
} from '@tiptap/pm/state';
import { CellSelection } from '@tiptap/pm/tables';

const FORMAT_MARKS = [
  'bold',
  'italic',
  'underline',
  'strike',
  'code',
  'subscript',
  'superscript',
  'textStyle',
  'highlight',
];
const BLOCK_ATTRS = ['level', 'textAlign', 'indent'];
const CELL_ATTRS = ['backgroundColor', 'backgroundColorName', 'verticalAlign'];
const CELL_TYPES = ['tableCell', 'tableHeader'];
/** So lange wird nach einem Klick auf einen Doppel- oder Dreifachklick gewartet. */
const MULTI_CLICK_MS = 280;

type Attrs = Record<string, unknown>;

/** Reine Daten ohne Bezug zum Schema, damit das Format auch auf einer anderen Seite passt. */
export type CopiedFormat = {
  marks: { type: string; attrs: Attrs }[];
  block: { type: string; attrs: Attrs } | null;
  cell: Attrs | null;
};

type PainterState = { format: CopiedFormat; sticky: boolean } | null;

const painterKey = new PluginKey<PainterState>('lt4FormatPainter');
let lastFormat: CopiedFormat | null = null;

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    formatPainter: {
      /** Merkt sich das Format und wartet auf das Ziel; sticky = für mehrere Ziele. */
      startFormatPainter: (options?: { sticky?: boolean }) => ReturnType;
      stopFormatPainter: () => ReturnType;
      copyFormat: () => ReturnType;
      pasteFormat: () => ReturnType;
    };
  }
}

const pick = (attrs: Attrs, names: string[]): Attrs =>
  Object.fromEntries(names.filter((n) => n in attrs).map((n) => [n, attrs[n]]));

const isFormatBlock = (node: ProseMirrorNode) =>
  node.type.name === 'paragraph' || node.type.name === 'heading';

function findCell($pos: ResolvedPos): { node: ProseMirrorNode; pos: number } | null {
  for (let depth = $pos.depth; depth > 0; depth--) {
    const node = $pos.node(depth);
    if (CELL_TYPES.includes(node.type.name)) return { node, pos: $pos.before(depth) };
  }
  return null;
}

export function readFormat(state: EditorState): CopiedFormat {
  const { selection, doc } = state;
  const { $from } = selection;
  let marks: readonly Mark[] | null = null;
  let block: ProseMirrorNode | null = null;
  let cell = findCell($from)?.node ?? null;

  if (selection.empty) {
    marks = state.storedMarks ?? $from.marks();
    block = $from.parent;
  } else {
    let { from, to } = selection;
    if (selection instanceof CellSelection) {
      // Zuerst angeklickte Zelle; from/to decken nur diese eine Zelle ab
      const { $anchorCell } = selection;
      cell = $anchorCell.nodeAfter;
      from = $anchorCell.pos;
      to = from + (cell?.nodeSize ?? 0);
    }
    doc.nodesBetween(from, to, (node, pos) => {
      if (marks) return false;
      if (node.isTextblock && !block) block = node;
      if (node.isText && pos + node.nodeSize > from && pos < to) {
        marks = node.marks;
        block = doc.resolve(pos).parent;
      }
      return true;
    });
  }

  const source = block as ProseMirrorNode | null;
  return {
    marks: (marks ?? [])
      .filter((mark) => FORMAT_MARKS.includes(mark.type.name))
      .map((mark) => ({ type: mark.type.name, attrs: { ...mark.attrs } })),
    block:
      source && isFormatBlock(source)
        ? { type: source.type.name, attrs: pick(source.attrs, BLOCK_ATTRS) }
        : null,
    cell: cell ? pick(cell.attrs, CELL_ATTRS) : null,
  };
}

function applyMarks(tr: Transaction, from: number, to: number, format: CopiedFormat) {
  if (from >= to) return;
  const { marks } = tr.doc.type.schema;
  for (const name of FORMAT_MARKS) {
    if (marks[name]) tr.removeMark(from, to, marks[name]);
  }
  for (const { type, attrs } of format.marks) {
    if (marks[type]) tr.addMark(from, to, marks[type].create(attrs));
  }
}

function applyBlock(tr: Transaction, pos: number, format: CopiedFormat) {
  const node = tr.doc.nodeAt(pos);
  if (!node || !format.block || !isFormatBlock(node)) return;
  const wanted = tr.doc.type.schema.nodes[format.block.type];
  const $pos = tr.doc.resolve(pos);
  const index = $pos.index();
  // In Listen muss der erste Absatz ein Absatz bleiben
  const type =
    wanted && $pos.parent.canReplaceWith(index, index + 1, wanted) ? wanted : node.type;
  tr.setNodeMarkup(pos, type, { ...node.attrs, ...format.block.attrs }, node.marks);
}

function applyCell(tr: Transaction, pos: number, format: CopiedFormat) {
  const node = tr.doc.nodeAt(pos);
  if (!node || !format.cell) return;
  tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...format.cell }, node.marks);
}

/** Alle Absätze und Texte zwischen from und to. Die Positionen verschieben sich dabei nicht. */
function applyRange(
  tr: Transaction,
  from: number,
  to: number,
  format: CopiedFormat,
  blocks: 'covered' | 'all',
) {
  applyMarks(tr, from, to, format);
  const touched: { pos: number; covered: boolean }[] = [];
  tr.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return true;
    const start = pos + 1;
    const end = start + node.content.size;
    // Beim Dreifachklick endet die Markierung oft am Anfang des nächsten Absatzes
    if (node.content.size > 0 && (to <= start || from >= end)) return false;
    touched.push({ pos, covered: from <= start && to >= end });
    return false;
  });
  const all = blocks === 'all' || touched.length > 1;
  for (const { pos, covered } of touched) {
    if (all || covered) applyBlock(tr, pos, format);
  }
}

/** Grenzen des Worts unter dem Cursor, null zwischen Wörtern. */
function wordAt($pos: ResolvedPos): { from: number; to: number } | null {
  const { parent, parentOffset } = $pos;
  // Knoten im Text (Erwähnung, Formel …) zählen als Trennzeichen
  const text = parent.textBetween(0, parent.content.size, undefined, '\ufffc');
  if (text.length !== parent.content.size) return null;
  const isWord = (char: string | undefined) => !!char && /[\p{L}\p{N}\p{M}_'’-]/u.test(char);
  let from = parentOffset;
  let to = parentOffset;
  while (from > 0 && isWord(text[from - 1])) from--;
  while (to < text.length && isWord(text[to])) to++;
  return from < to ? { from: $pos.start() + from, to: $pos.start() + to } : null;
}

export function applyFormat(
  tr: Transaction,
  selection: Selection,
  format: CopiedFormat,
): boolean {
  if (selection instanceof NodeSelection) return false;

  if (selection instanceof CellSelection) {
    selection.forEachCell((cell, pos) => {
      applyRange(tr, pos + 1, pos + cell.nodeSize - 1, format, 'all');
      applyCell(tr, pos, format);
    });
    return true;
  }

  const { $from, from, to, empty } = selection;
  if (!empty) {
    applyRange(tr, from, to, format, 'covered');
    return true;
  }

  const cell = format.cell && findCell($from);
  if (cell) {
    applyRange(tr, cell.pos + 1, cell.pos + cell.node.nodeSize - 1, format, 'all');
    applyCell(tr, cell.pos, format);
  } else if (!$from.parent.isTextblock) {
    return false;
  } else if (format.block?.type === 'heading' || !$from.parent.content.size) {
    applyRange(tr, $from.start(), $from.end(), format, 'all');
  } else {
    const word = wordAt($from);
    if (word) applyRange(tr, word.from, word.to, format, 'covered');
  }

  // Weiterschreiben im übertragenen Format, auch in einem leeren Absatz
  const { marks } = tr.doc.type.schema;
  const kept = (tr.selection.$from.marks() ?? []).filter(
    (mark) => !FORMAT_MARKS.includes(mark.type.name),
  );
  if ($from.parent.type.spec.marks !== '') {
    tr.setStoredMarks([
      ...kept,
      ...format.marks.filter((m) => marks[m.type]).map((m) => marks[m.type].create(m.attrs)),
    ]);
  }
  return true;
}

export type FormatPainterMode = 'off' | 'once' | 'sticky';

export function getFormatPainterMode(editor: Editor): FormatPainterMode {
  const active = painterKey.getState(editor.state);
  if (!active) return 'off';
  return active.sticky ? 'sticky' : 'once';
}

const BRUSH_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="white" stroke="black" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21v-4a4 4 0 1 1 4 4h-4"/><path d="M21 3a16 16 0 0 0 -12.8 10.2"/><path d="M21 3a16 16 0 0 1 -10.2 12.8"/><path d="M10.6 9a9 9 0 0 1 4.4 4.4"/></svg>';
const BRUSH_CURSOR = `cursor: url("data:image/svg+xml,${encodeURIComponent(BRUSH_SVG)}") 3 21, copy`;

export const FormatPainter = Extension.create({
  name: 'formatPainter',
  // Vor Tabellen und Blöcken, damit Esc zuerst den Pinsel weglegt
  priority: 1100,

  addCommands() {
    return {
      startFormatPainter:
        (options = {}) =>
        ({ state, tr, dispatch }) => {
          if (state.selection instanceof NodeSelection) return false;
          if (dispatch) {
            lastFormat = readFormat(state);
            tr.setMeta(painterKey, { format: lastFormat, sticky: !!options.sticky });
          }
          return true;
        },
      stopFormatPainter:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(painterKey, null);
          return true;
        },
      copyFormat:
        () =>
        ({ state, dispatch }) => {
          if (state.selection instanceof NodeSelection) return false;
          if (dispatch) lastFormat = readFormat(state);
          return true;
        },
      pasteFormat:
        () =>
        ({ tr, dispatch }) => {
          if (!lastFormat || tr.selection instanceof NodeSelection) return false;
          return dispatch ? applyFormat(tr, tr.selection, lastFormat) : true;
        },
    };
  },

  addKeyboardShortcuts() {
    // Strg+Alt+C ist schon der Code-Block. Beide Kürzel nie an den Browser weitergeben.
    return {
      'Mod-Alt-Shift-c': () => {
        this.editor.commands.copyFormat();
        return true;
      },
      'Mod-Alt-Shift-v': () => {
        this.editor.commands.pasteFormat();
        return true;
      },
      Escape: () =>
        getFormatPainterMode(this.editor) !== 'off' &&
        this.editor.commands.stopFormatPainter(),
    };
  },

  addProseMirrorPlugins() {
    const { editor } = this;

    return [
      new Plugin<PainterState>({
        key: painterKey,
        state: {
          init: () => null,
          apply: (tr, value) => {
            const meta = tr.getMeta(painterKey);
            return meta === undefined ? value : meta;
          },
        },
        props: {
          attributes: (state): Record<string, string> =>
            painterKey.getState(state)
              ? { class: 'lt4-format-painter', style: BRUSH_CURSOR }
              : {},
        },
        view: (view) => {
          let timer: ReturnType<typeof setTimeout> | undefined;
          let pressed = false;

          const paint = () => {
            const active = painterKey.getState(view.state);
            if (view.isDestroyed || !active || !editor.isEditable) return;
            const { tr } = view.state;
            if (!applyFormat(tr, tr.selection, active.format)) return;
            if (!active.sticky) tr.setMeta(painterKey, null);
            view.dispatch(tr);
          };

          const onMouseDown = (event: MouseEvent) => {
            clearTimeout(timer);
            pressed = false;
            if (event.button !== 0 || !painterKey.getState(view.state)) return;
            const target = event.target as HTMLElement | null;
            // Knöpfe, Kästchen, Aufgabenblöcke und die Ziehlinie der Spalten normal bedienen
            const own = target?.closest?.(
              'button, input, textarea, select, [contenteditable="false"]',
            );
            if (own && view.dom.contains(own)) return;
            if (view.dom.classList.contains('resize-cursor')) return;
            pressed = true;
          };

          const onMouseUp = (event: MouseEvent) => {
            if (!pressed) return;
            pressed = false;
            const clicks = event.detail;
            // Erst danach steht die neue Markierung im Editor
            timer = setTimeout(() => {
              if (view.isDestroyed) return;
              const dragged = clicks <= 1 && !view.state.selection.empty;
              if (dragged || clicks >= 3) paint();
              else timer = setTimeout(paint, MULTI_CLICK_MS);
            }, 20);
          };

          const { dom } = view;
          const doc = dom.ownerDocument;
          dom.addEventListener('mousedown', onMouseDown, true);
          // Losgelassen wird beim Ziehen oft außerhalb des Editors
          doc.addEventListener('mouseup', onMouseUp, true);
          return {
            destroy: () => {
              clearTimeout(timer);
              dom.removeEventListener('mousedown', onMouseDown, true);
              doc.removeEventListener('mouseup', onMouseUp, true);
            },
          };
        },
      }),
    ];
  },
});
