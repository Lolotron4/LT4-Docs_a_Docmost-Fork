// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Umwandlung aus dem Editor heraus starten und Ergebnisse hinter dem Block einfügen.
import type { Editor } from "@tiptap/core";
import { uploadFile } from "@/features/page/services/page-service.ts";
import { getEditorUploadTarget } from "@/features/editor/utils/upload-target";
import type { ConvertResultFile, ConvertTarget } from "./convert-types";
import { openConvert, ConvertSourceRef } from "./convert-store";

async function imageSize(blob: Blob): Promise<{ width: number; height: number } | null> {
  try {
    const bmp = await createImageBitmap(blob);
    const size = { width: bmp.width, height: bmp.height };
    bmp.close();
    return size;
  } catch {
    return null;
  }
}

/**
 * Ergebnisdateien hochladen und an Position pos einfügen (Bilder als Bild-Blöcke,
 * Audio als Audio-Block, alles andere als Datei-Anhang).
 */
export async function insertResults(editor: Editor, pos: number, results: ConvertResultFile[]) {
  const target = getEditorUploadTarget(editor);
  if (!target) throw new Error("No page");
  const nodes: any[] = [];
  for (const r of results) {
    const file = new File([r.blob], r.name, { type: r.mime });
    const attachment: any = await uploadFile(file, target);
    const src = `/api/files/${attachment.id}/${attachment.fileName}`;
    if (r.mime.startsWith("image/")) {
      const size = await imageSize(r.blob);
      // Anzeigebreite wie beim normalen Hochladen begrenzen
      const maxW = 800;
      const width = size ? Math.min(size.width, maxW) : undefined;
      const height = size && width ? Math.round((size.height * width) / size.width) : undefined;
      nodes.push({
        type: "image",
        attrs: {
          src,
          attachmentId: attachment.id,
          size: attachment.fileSize,
          width,
          height,
          aspectRatio: size ? size.width / size.height : undefined,
        },
      });
    } else if (r.mime.startsWith("audio/")) {
      nodes.push({
        type: "audio",
        attrs: { src, name: attachment.fileName ?? r.name, attachmentId: attachment.id, size: attachment.fileSize },
      });
    } else {
      nodes.push({
        type: "attachment",
        attrs: {
          url: src,
          name: attachment.fileName ?? r.name,
          attachmentId: attachment.id,
          size: attachment.fileSize,
          mime: r.mime,
        },
      });
    }
  }
  if (!nodes.length || editor.isDestroyed) return;
  const at = Math.min(pos, editor.state.doc.content.size);
  editor.chain().insertContentAt(at, nodes).run();
}

/** Alle Bilder der Seite (für "Bilder -> PDF"). */
export function collectPageImages(editor: Editor): ConvertSourceRef[] {
  const out: ConvertSourceRef[] = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name === "image" && node.attrs.src) {
      out.push({ url: node.attrs.src });
    }
    return true;
  });
  return out;
}

/**
 * Dialog für einen Block öffnen. getPos liefert die Position des Blocks,
 * Ergebnisse landen direkt dahinter.
 */
export function openConvertForNode(
  editor: Editor,
  getPos: () => number | undefined,
  source: ConvertSourceRef,
  target?: ConvertTarget,
) {
  const canInsert = editor.isEditable && !!getEditorUploadTarget(editor);
  openConvert({
    sources: [source],
    target,
    onInsert: canInsert
      ? async (results) => {
          const pos = getPos();
          const node = pos !== undefined ? editor.state.doc.nodeAt(pos) : null;
          const after = pos !== undefined && node ? pos + node.nodeSize : editor.state.selection.to;
          await insertResults(editor, after, results);
        }
      : undefined,
    collectMore:
      target === "images-to-pdf"
        ? { label: "Add all images of this page", load: () => collectPageImages(editor) }
        : undefined,
  });
}

/** Slash-Befehl: leerer Dialog, Ergebnisse an der Schreibmarke einfügen. */
export function openConvertAtCursor(editor: Editor) {
  const canInsert = editor.isEditable && !!getEditorUploadTarget(editor);
  const pos = editor.state.selection.from;
  openConvert({
    onInsert: canInsert ? (results) => insertResults(editor, pos, results) : undefined,
    collectMore: { label: "Add all images of this page", load: () => collectPageImages(editor) },
  });
}
