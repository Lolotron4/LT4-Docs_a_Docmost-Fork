// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Lädt die Ansicht eines LT4-Blocks erst, wenn eine Seite ihn enthält. Angemeldete
 * laden alle Blöcke zusätzlich kurz nach dem Start im Hintergrund vor
 * (lazy-prefetch), damit neu eingefügte Blöcke sofort da sind und offline klappen.
 */
import { type ComponentType, Suspense } from "react";
import { type NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import { ErrorBoundary } from "react-error-boundary";
import { lazyWithPrefetch } from "@/lib/lazy-prefetch.ts";
import { LoadError } from "./load-error";

export function lazyBlockView(load: () => Promise<{ default: ComponentType<NodeViewProps> }>) {
  const View = lazyWithPrefetch(load);
  return function LazyBlockView(props: NodeViewProps) {
    return (
      // Fällt ein Block aus, bleibt der Rest der Seite benutzbar
      <ErrorBoundary
        fallback={
          <NodeViewWrapper contentEditable={false}>
            <LoadError />
          </NodeViewWrapper>
        }
      >
        <Suspense fallback={<NodeViewWrapper style={{ minHeight: 48 }} />}>
          <View {...props} />
        </Suspense>
      </ErrorBoundary>
    );
  };
}
