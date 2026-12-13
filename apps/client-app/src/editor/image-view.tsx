// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useEffect, useState } from "react";
import { ActionIcon, Group, Loader, Tooltip } from "@mantine/core";
import { IconRotate, IconRotateClockwise } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { attachmentUrl } from "./attachment-cache";
import { useStore } from "../lib/store";
import { WHITEBOARD_PAGE_KEY } from "./whiteboard-view";
import {
  baseNameOf,
  fileExtensionFor,
  normalizeRotation,
  rotateImage,
  rotatedMimeType,
} from "../../../client/src/lt4/image-rotate/rotate-image";

export default function ImageView({ node, selected, editor, updateAttributes }: NodeViewProps) {
  const { attachmentId, src, alt, width, align } = node.attrs;
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const store = useStore();

  useEffect(() => {
    let alive = true;
    if (attachmentId) {
      attachmentUrl(attachmentId).then((u) => alive && setUrl(u));
    } else if (src && /^(https?:|data:|blob:)/.test(src)) {
      setUrl(src);
    }
    return () => {
      alive = false;
    };
  }, [attachmentId, src]);

  const justify =
    align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center";

  // LT4: Bild um 90° drehen. Gedreht wird immer vom Original aus (keine Qualitätsverluste).
  const rotate = async (delta: number) => {
    if (busy) return;
    const original = node.attrs.lt4Original?.src
      ? node.attrs.lt4Original
      : { src, attachmentId, width: node.attrs.width ?? null };
    const target = normalizeRotation((node.attrs.lt4Rotation || 0) + delta);
    const swap = Math.abs(delta) === 90;
    const nextWidth = typeof width === "number" && node.attrs.height ? node.attrs.height : width;
    if (target === 0) {
      updateAttributes({
        src: original.src,
        attachmentId: original.attachmentId,
        width: swap ? nextWidth : width,
        height: null,
        lt4Rotation: 0,
        lt4Original: null,
      });
      return;
    }
    const mime = rotatedMimeType(original.src || "");
    if (!mime) {
      notifications.show({ color: "yellow", message: "GIF- und SVG-Bilder lassen sich nicht drehen" });
      return;
    }
    const pageId = (editor.storage as any)?.[WHITEBOARD_PAGE_KEY] as string | undefined;
    if (!pageId) return;
    setBusy(true);
    try {
      const sourceUrl = original.attachmentId
        ? await attachmentUrl(original.attachmentId)
        : original.src;
      if (!sourceUrl) throw new Error("Originalbild nicht gefunden");
      const result = await rotateImage(sourceUrl, target, mime);
      const file = new File(
        [result.blob],
        `${baseNameOf(original.src || "bild")}-gedreht.${fileExtensionFor(mime)}`,
        { type: mime },
      );
      const { meta, src: newSrc } = await store.addAttachment(pageId, file);
      updateAttributes({
        src: newSrc,
        attachmentId: meta.id,
        width: swap ? nextWidth : width,
        height: null,
        aspectRatio: result.width / result.height,
        lt4Rotation: target,
        lt4Original: original,
      });
    } catch (e: any) {
      notifications.show({ color: "red", title: "Bild konnte nicht gedreht werden", message: e?.message });
    } finally {
      setBusy(false);
    }
  };

  const canRotate = selected && editor.isEditable && !!url;

  return (
    <NodeViewWrapper
      className="lt4-image"
      style={{ display: "flex", justifyContent: justify, position: "relative" }}
      data-drag-handle
    >
      {url ? (
        <img
          src={url}
          alt={alt ?? ""}
          style={{
            maxWidth: "100%",
            width: width ? (typeof width === "number" ? `${width}px` : width) : undefined,
            outline: selected ? "2px solid var(--mantine-color-blue-5)" : "none",
            borderRadius: 4,
          }}
        />
      ) : (
        <div className="lt4-image-missing">Bild wird geladen …</div>
      )}
      {canRotate && (
        <Group
          gap={4}
          contentEditable={false}
          style={{
            position: "absolute",
            top: 8,
            ...(align === "right" ? { left: 8 } : { right: 8 }),
            background: "var(--mantine-color-body)",
            borderRadius: 6,
            padding: 2,
            boxShadow: "0 1px 4px rgba(0,0,0,.25)",
          }}
        >
          <Tooltip label="Nach links drehen">
            <ActionIcon variant="subtle" size="md" disabled={busy} onMouseDown={(e) => e.preventDefault()} onClick={() => rotate(-90)} aria-label="Nach links drehen">
              {busy ? <Loader size={14} /> : <IconRotate size={16} />}
            </ActionIcon>
          </Tooltip>
          <Tooltip label="Nach rechts drehen">
            <ActionIcon variant="subtle" size="md" disabled={busy} onMouseDown={(e) => e.preventDefault()} onClick={() => rotate(90)} aria-label="Nach rechts drehen">
              <IconRotateClockwise size={16} />
            </ActionIcon>
          </Tooltip>
        </Group>
      )}
    </NodeViewWrapper>
  );
}
