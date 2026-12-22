// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Kompetenzraster im Seiten-Editor. Angemeldete speichern auf dem Server,
 * Gäste (geteilte Seite) nur auf ihrem Gerät. Das Raster ändern darf, wer die
 * Seite bearbeiten darf – auch im Lesemodus.
 */
import { useEffect, useMemo, useState } from "react";
import { NodeViewWrapper, type NodeViewProps, useEditorState } from "@tiptap/react";
import { useAtom } from "jotai";
import { normalizeCompetenceAttrs } from "@docmost/editor-ext";
import { currentUserAtom } from "@/features/user/atoms/current-user-atom.ts";
import clozeClasses from "../cloze/cloze.module.css";
import CompetenceBlock from "./competence-block";
import CompetenceOverviewModal from "./competence-overview-modal";
import { localCompetenceBackend } from "./competence-types";
import { serverCompetenceBackend } from "./competence-service";

const browserStore = (id: string) => ({
  read: () => {
    try {
      return localStorage.getItem(`lt4-competence:${id}`);
    } catch {
      return null;
    }
  },
  write: (v: string) => {
    try {
      localStorage.setItem(`lt4-competence:${id}`, v);
    } catch {
      /* Speicher gesperrt oder voll – gilt dann nur bis zum Neuladen */
    }
  },
});

export default function CompetenceView(props: NodeViewProps) {
  const { node, editor, updateAttributes, selected } = props;
  const attrs = useMemo(() => normalizeCompetenceAttrs(node.attrs), [node.attrs]);
  const id = attrs.competenceId;
  // @ts-ignore – wird vom Seiten-Editor gesetzt
  const pageId: string | null = editor.storage?.pageId ?? null;
  const [currentUser] = useAtom(currentUserAtom);
  const userId = currentUser?.user?.id ?? null;
  const canEdit = useEditorState({
    editor,
    selector: (ctx) => !!ctx.editor?.isEditable || !!(ctx.editor?.storage as any)?.lt4CanWrite,
  });

  const refIds = useMemo(() => (pageId && id ? { pageId, competenceId: id } : null), [pageId, id]);
  const backend = useMemo(
    () =>
      refIds && userId
        ? serverCompetenceBackend(refIds, userId)
        : localCompetenceBackend(browserStore(id || "none")),
    [refIds, userId, id],
  );

  const [autoOpen] = useState(() => {
    const st = (editor.storage as any)?.competence;
    return !!st?.autoOpenId && st.autoOpenId === id;
  });
  useEffect(() => {
    const st = (editor.storage as any)?.competence;
    if (autoOpen && st) st.autoOpenId = null;
  }, []);

  return (
    <NodeViewWrapper
      className={[clozeClasses.wrapper, selected && editor.isEditable && clozeClasses.selected]
        .filter(Boolean)
        .join(" ")}
      contentEditable={false}
    >
      <CompetenceBlock
        attrs={attrs}
        updateAttributes={(a) => updateAttributes(a as any)}
        canEdit={!!canEdit}
        backend={backend}
        autoOpen={autoOpen && !!canEdit}
        renderOverview={
          refIds && userId
            ? (p) => <CompetenceOverviewModal {...p} refIds={refIds} attrs={attrs} />
            : undefined
        }
      />
    </NodeViewWrapper>
  );
}
