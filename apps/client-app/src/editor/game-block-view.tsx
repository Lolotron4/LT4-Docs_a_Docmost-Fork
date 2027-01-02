// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Spiel-Block: dieselbe Ansicht wie im Web. Sie lädt erst, wenn eine Seite einen Spiel-Block enthält.
import { lazy, Suspense } from "react";
import { type NodeViewProps, NodeViewWrapper } from "@tiptap/react";

const View = lazy(() => import("../../../client/src/lt4/games/block/game-block-view"));

export default function GameBlockView(props: NodeViewProps) {
  return (
    <Suspense fallback={<NodeViewWrapper style={{ minHeight: 48 }} />}>
      <View {...props} />
    </Suspense>
  );
}
