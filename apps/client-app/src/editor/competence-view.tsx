// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Kompetenzraster (Knoten "competence") wie in der Web-Version. In der App
// bleiben die Einschätzungen auf diesem Gerät (verschlüsselt, secure-kv);
// Auswertung und Rückmeldung der Lehrkraft gibt es nur auf dem Server. Das
// Raster selbst wandert mit der Seite (.lt4docs / Server-Import).
import { useMemo, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { normalizeCompetenceAttrs } from "@docmost/editor-ext";
import { secureKv } from "../lib/secure-kv";
import clozeClasses from "../../../client/src/lt4/cloze/cloze.module.css";
import CompetenceBlock from "../../../client/src/lt4/competence/competence-block";
import { localCompetenceBackend } from "../../../client/src/lt4/competence/competence-types";

export default function CompetenceView({ node, editor, updateAttributes, selected }: NodeViewProps) {
  const attrs = useMemo(() => normalizeCompetenceAttrs(node.attrs), [node.attrs]);
  const id = attrs.competenceId || "local";
  const backend = useMemo(
    () =>
      localCompetenceBackend({
        read: () => secureKv.getItem(`lt4-app-competence:${id}`),
        write: (v) => secureKv.setItem(`lt4-app-competence:${id}`, v),
      }),
    [id],
  );
  const [autoOpen] = useState(() => {
    const st = (editor.storage as any)?.competence;
    if (!st?.autoOpenId || st.autoOpenId !== id) return false;
    st.autoOpenId = null;
    return true;
  });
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
        canEdit={editor.isEditable}
        backend={backend}
        autoOpen={autoOpen}
      />
    </NodeViewWrapper>
  );
}
