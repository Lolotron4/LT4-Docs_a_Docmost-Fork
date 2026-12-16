// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Lösungsschutz (Sicherheitsbericht v1.30.0, Punkt 9).
 *
 * Enthält eine Seite bewertete Aufgaben ohne "Prüfen"/"Lösung zeigen", liefert
 * der Server Lesenden ohne Schreibrecht den Inhalt ohne Lösungen
 * (lt4SolutionsHidden) und keine Live-Verbindung. Diese Ansicht zeigt den
 * bereinigten Inhalt und holt ihn regelmäßig neu, damit Änderungen der
 * Lehrkraft trotzdem ankommen. Antworten speichern die Blöcke wie gewohnt
 * über die Server-API.
 */
import { useEffect, useLayoutEffect } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { createDocument } from "@tiptap/core";
import { EditorState } from "@tiptap/pm/state";
import { useTranslation } from "react-i18next";
import { mainExtensions } from "@/features/editor/extensions/extensions";
import { useEditorScroll } from "@/features/editor/hooks/use-editor-scroll";
import { useDestroyEditorBeforeChildren } from "@/features/editor/hooks/use-destroy-editor-before-children";
import { queryClient } from "@/main.tsx";
import useCurrentUser from "@/features/user/hooks/use-current-user";

/** So oft wird der Inhalt neu geholt (Änderungen der Lehrkraft). */
const REFRESH_MS = 30_000;

export function refreshPageQueries(pageId: string, slugId?: string) {
  return queryClient.invalidateQueries({
    predicate: (q) =>
      q.queryKey[0] === "pages" && (q.queryKey[1] === pageId || (!!slugId && q.queryKey[1] === slugId)),
  });
}

export function ProtectedPageEditor({
  pageId,
  slugId,
  content,
}: {
  pageId: string;
  slugId?: string;
  content: any;
}) {
  const { t } = useTranslation();
  const editor = useEditor({
    editable: false,
    immediatelyRender: true,
    shouldRerenderOnTransaction: false,
    textDirection: "auto",
    extensions: mainExtensions,
    // Aufgabenblöcke brauchen die Seite schon beim Erzeugen (Antworten laden)
    onBeforeCreate: ({ editor }) => {
      Object.assign(editor.storage as any, { pageId, lt4CanWrite: false });
    },
    editorProps: {
      attributes: {
        "aria-label": t("Page content"),
      },
    },
  });
  useDestroyEditorBeforeChildren(editor);

  // Inhalt setzen bzw. ersetzen, wenn eine neuere Fassung kommt
  useLayoutEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const doc = createDocument(content, editor.schema, editor.options.parseOptions);
    if (editor.state.doc.eq(doc)) return;
    editor.view.updateState(EditorState.create({ doc, plugins: editor.state.plugins }));
  }, [editor, content]);

  // Früher (vor dem Schutz) zwischengespeichertes Live-Dokument enthält die
  // Lösungen: aus dem Browser-Speicher entfernen
  const { data: session } = useCurrentUser();
  const userId = session?.user?.id;
  useEffect(() => {
    if (!userId || typeof indexedDB === "undefined") return;
    try {
      indexedDB.deleteDatabase(`page.${pageId}.user.${userId}`);
    } catch {
      /* egal */
    }
  }, [pageId, userId]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshPageQueries(pageId, slugId);
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [pageId, slugId]);

  useEditorScroll(editor);
  return <EditorContent editor={editor} />;
}
