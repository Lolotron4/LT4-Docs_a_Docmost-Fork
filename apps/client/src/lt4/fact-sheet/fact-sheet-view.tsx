// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Steckbrief-Block im Seiten-Editor. Braucht keinen Server, darum nutzen Web
 * und LT4-Docs-App dieselbe Ansicht (nur relative Importe).
 */
import { useMemo } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import {
  normalizeFactBaseline,
  normalizeFactCards,
  normalizeFactColumns,
  stopFieldDragStart,
} from "@docmost/editor-ext";
import { useEditable } from "../code-run/use-editable";
import FactEdit, { type FactContent } from "./fact-edit";
import FactRead from "./fact-read";
import classes from "./fact-sheet.module.css";

const readContent = (attrs: Record<string, any>): FactContent => ({
  title: String(attrs.title ?? ""),
  asOf: String(attrs.asOf ?? ""),
  columns: normalizeFactColumns(attrs.columns),
  cards: normalizeFactCards(attrs.cards),
  baseline: normalizeFactBaseline(attrs.baseline),
});

export default function FactSheetView({ node, editor, getPos, updateAttributes, deleteNode }: NodeViewProps) {
  const canEdit = useEditable(editor);
  const content = useMemo(() => readContent(node.attrs), [node.attrs]);

  /**
   * Immer auf dem neuesten Stand des Dokuments ändern, damit gleichzeitiges
   * Arbeiten an verschiedenen Karten nichts überschreibt.
   */
  const change = (fn: (now: FactContent) => Partial<FactContent>) => {
    try {
      const pos = getPos();
      const cur = typeof pos === "number" ? editor.state.doc.nodeAt(pos) : null;
      if (!cur || cur.type.name !== "factSheet" || cur.attrs.blockId !== node.attrs.blockId) return;
      updateAttributes(fn(readContent(cur.attrs)));
    } catch {
      /* Block wurde gerade gelöscht */
    }
  };

  return (
    <NodeViewWrapper
      className={classes.wrapper}
      data-drag-handle
      onDragStartCapture={stopFieldDragStart}
      contentEditable={false}
    >
      {canEdit ? (
        <FactEdit
          content={content}
          change={change}
          onDelete={() => deleteNode()}
          onUndo={() => (editor.commands as any).undo?.()}
        />
      ) : (
        <FactRead {...content} />
      )}
    </NodeViewWrapper>
  );
}
