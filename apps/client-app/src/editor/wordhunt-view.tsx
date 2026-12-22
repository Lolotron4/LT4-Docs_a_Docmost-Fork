// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Wort-Detektiv wie in der Web-Version. In der App bleiben die Markierungen auf diesem Gerät.
import type { NodeViewProps } from "@tiptap/react";
import WordHuntBlock from "../../../client/src/lt4/wordhunt/wordhunt-block";
import { useLocalTask } from "./science-views";

export default function WordHuntView(props: NodeViewProps) {
  const task = useLocalTask(props.node.attrs.wordHuntId || "", props.node.attrs.saveMode);
  return <WordHuntBlock {...props} canControl={props.editor.isEditable} task={task} />;
}
