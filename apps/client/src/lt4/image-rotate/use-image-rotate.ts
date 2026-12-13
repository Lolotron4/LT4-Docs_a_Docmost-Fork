// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { useCallback, useState } from "react";
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import type { Node as PMNode } from "@tiptap/pm/model";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import { getFileUrl, getFileUploadSizeLimit } from "@/lib/config.ts";
import { uploadFile } from "@/features/page/services/page-service.ts";
import { getEditorUploadTarget } from "@/features/editor/utils/upload-target";
import {
  baseNameOf,
  fileExtensionFor,
  normalizeRotation,
  rotateImage,
  rotatedDisplaySize,
  rotatedMimeType,
} from "./rotate-image";

type Original = {
  src: string;
  attachmentId?: string;
  size?: number;
  width?: number;
  height?: number;
  aspectRatio?: number;
};

function selectedImage(editor: Editor): { node: PMNode; pos: number } | null {
  const sel = editor.state.selection;
  if (sel instanceof NodeSelection && sel.node.type.name === "image") {
    return { node: sel.node, pos: sel.from };
  }
  return null;
}

/** Sucht das Bild nach dem Hochladen wieder (die Position kann sich verschoben haben). */
function findImage(editor: Editor, src: string, near: number): number | null {
  let best: number | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "image" && node.attrs.src === src) {
      if (best === null || Math.abs(pos - near) < Math.abs(best - near)) best = pos;
    }
    return true;
  });
  return best;
}

export function useImageRotate(editor: Editor) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  const rotate = useCallback(
    async (delta: 90 | -90) => {
      if (busy || !editor.isEditable) return;
      const found = selectedImage(editor);
      if (!found) return;
      const { node, pos } = found;
      const attrs = node.attrs;
      if (!attrs.src) return;

      const original: Original = attrs.lt4Original?.src
        ? attrs.lt4Original
        : {
            src: attrs.src,
            attachmentId: attrs.attachmentId,
            size: attrs.size,
            width: attrs.width,
            height: attrs.height,
            aspectRatio: attrs.aspectRatio,
          };
      const target = normalizeRotation((attrs.lt4Rotation || 0) + delta);
      const mime = rotatedMimeType(original.src);
      if (!mime) {
        notifications.show({
          color: "yellow",
          message: t("GIF and SVG images can't be rotated"),
        });
        return;
      }

      // Angezeigte Größe vor dem Drehen (für die neue Breite).
      const dom = editor.view.nodeDOM(pos) as HTMLElement | null;
      const img = dom?.querySelector?.("img") ?? (dom instanceof HTMLImageElement ? dom : null);
      const shown = img
        ? { width: img.offsetWidth, height: img.offsetHeight }
        : null;
      const maxWidth =
        (editor.view.dom as HTMLElement).clientWidth || null;

      const apply = (next: Record<string, unknown>, oldSrc: string) => {
        const at = findImage(editor, oldSrc, pos);
        if (at === null) return;
        const current = editor.state.doc.nodeAt(at);
        if (!current) return;
        const tr = editor.state.tr.setNodeMarkup(at, undefined, {
          ...current.attrs,
          ...next,
        });
        tr.setSelection(NodeSelection.create(tr.doc, at));
        editor.view.dispatch(tr.scrollIntoView());
        // Fokus zurück in den Editor, damit die Bild-Symbolleiste sichtbar bleibt.
        editor.commands.focus(undefined, { scrollIntoView: false });
      };

      // Zurück auf 0°: einfach wieder das Original verwenden.
      if (target === 0) {
        const natural = {
          width: original.width || 1,
          height: original.height || 1,
        };
        const size =
          original.width && original.height
            ? rotatedDisplaySize(shown, natural, maxWidth)
            : null;
        apply(
          {
            src: original.src,
            attachmentId: original.attachmentId,
            size: original.size,
            width: size?.width ?? original.width ?? null,
            height: size?.height ?? original.height ?? null,
            aspectRatio: original.aspectRatio ?? null,
            lt4Rotation: 0,
            lt4Original: null,
          },
          attrs.src,
        );
        return;
      }

      const uploadTarget = getEditorUploadTarget(editor);
      if (!uploadTarget) return;

      setBusy(true);
      try {
        let source = original;
        let rotation = target;
        let result;
        try {
          result = await rotateImage(getFileUrl(original.src), rotation, mime);
        } catch (err) {
          // Original nicht mehr erreichbar (z. B. Seite kopiert): vom aktuellen Bild aus drehen.
          if (original.src === attrs.src) throw err;
          source = {
            src: attrs.src,
            attachmentId: attrs.attachmentId,
            size: attrs.size,
            width: attrs.width,
            height: attrs.height,
            aspectRatio: attrs.aspectRatio,
          };
          rotation = normalizeRotation(delta);
          result = await rotateImage(getFileUrl(attrs.src), rotation, mime);
        }

        if (result.blob.size > getFileUploadSizeLimit()) {
          throw new Error(t("The rotated image is larger than the upload limit"));
        }

        const file = new File(
          [result.blob],
          `${baseNameOf(source.src)}-gedreht.${fileExtensionFor(mime)}`,
          { type: mime },
        );
        const attachment = await uploadFile(file, uploadTarget);
        const size = rotatedDisplaySize(
          shown,
          { width: result.width, height: result.height },
          maxWidth,
        );

        apply(
          {
            src: `/api/files/${attachment.id}/${attachment.fileName}`,
            attachmentId: attachment.id,
            size: attachment.fileSize,
            width: size?.width ?? result.width,
            height: size?.height ?? result.height,
            aspectRatio: result.width / result.height,
            lt4Rotation: rotation,
            lt4Original: source,
          },
          attrs.src,
        );
      } catch (err: any) {
        notifications.show({
          color: "red",
          title: t("Image could not be rotated"),
          message: err?.response?.data?.message || err?.message || undefined,
        });
      } finally {
        setBusy(false);
      }
    },
    [busy, editor, t],
  );

  return {
    busy,
    rotateLeft: useCallback(() => rotate(-90), [rotate]),
    rotateRight: useCallback(() => rotate(90), [rotate]),
  };
}
