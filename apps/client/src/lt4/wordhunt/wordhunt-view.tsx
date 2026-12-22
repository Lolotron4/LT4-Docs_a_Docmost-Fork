// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Wort-Detektiv im Seiten-Editor (Web): Antworten über /cloze/*. */
import { type NodeViewProps, useEditorState } from "@tiptap/react";
import type { WordHuntAttributes } from "@docmost/editor-ext";
import { getClozeGroups } from "../cloze/cloze-service";
import { useSciTaskWeb } from "../science/use-sci-task-web";
import WordHuntBlock from "./wordhunt-block";
import WordHuntResultsModal from "./wordhunt-results-modal";

export default function WordHuntView(props: NodeViewProps) {
  const { editor, node } = props;
  const attrs = node.attrs as WordHuntAttributes;
  const canControl = useEditorState({
    editor,
    selector: (ctx) => !!ctx.editor?.isEditable || !!(ctx.editor?.storage as any)?.lt4CanWrite,
  });
  const { api, resultsOpen, closeResults, pageId } = useSciTaskWeb({
    editor,
    blockId: attrs.wordHuntId || "",
    saveMode: attrs.saveMode,
    groupIds: attrs.groupIds,
    active: !!attrs.text?.trim(),
  });
  return (
    <>
      <WordHuntBlock {...props} canControl={!!canControl} task={api} loadGroups={getClozeGroups} />
      {resultsOpen && pageId && (
        <WordHuntResultsModal
          opened={resultsOpen}
          pageId={pageId}
          blockId={attrs.wordHuntId || ""}
          title={attrs.title}
          onClose={closeResults}
        />
      )}
    </>
  );
}
