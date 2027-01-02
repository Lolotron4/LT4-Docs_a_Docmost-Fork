// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Stream-Player im Seiten-Editor (Web). Ob ein Kanal live ist, fragt der
 * LT4-Server (mit Zwischenspeicher). Auf öffentlichen Freigaben nennt der
 * Browser nur Seite + Block, die Adressen liest der Server selbst.
 */
import { useCallback, useMemo } from "react";
import type { NodeViewProps } from "@tiptap/react";
import type { StreamLiveResult, StreamVideosResult } from "@docmost/editor-ext";
import api from "@/lib/api-client";
import { formatBytes } from "@/lib";
import { getFileUploadSizeLimit, getFileUrl } from "@/lib/config.ts";
import { uploadFile } from "@/features/page/services/page-service.ts";
import { getEditorUploadTarget } from "@/features/editor/utils/upload-target";
import i18n from "@/i18n.ts";
import { useEditable } from "../common/use-editable";
import StreamPlayerBlock, { type StreamFile, type StreamLookups } from "./stream-player-block";

export default function StreamPlayerView(props: NodeViewProps) {
  const { editor, extension } = props;
  const editable = useEditable(editor);
  const { sharePageId, noLookup } = extension.options as { sharePageId: string | null; noLookup: boolean };
  const shared = !!sharePageId || noLookup;

  const lookups = useMemo((): StreamLookups | null => {
    if (noLookup) return null;
    if (sharePageId) {
      const ask = async (what: "live" | "videos", blockId: string | null) =>
        (await api.post<any>("/streams/share", { pageId: sharePageId, blockId, what })).data;
      return { live: (a) => ask("live", a.blockId), videos: (a) => ask("videos", a.blockId) };
    }
    return {
      live: async (a) => (await api.post<StreamLiveResult>("/streams/live", { url: a.source })).data,
      videos: async (a) => (await api.post<StreamVideosResult>("/streams/videos", { url: a.channelUrl || a.source })).data,
    };
  }, [sharePageId, noLookup]);

  const resolveFile = useCallback(async (f: Pick<StreamFile, "src">) => (f.src ? getFileUrl(f.src) : null), []);

  const upload = useCallback(
    async (file: File): Promise<StreamFile> => {
      if (file.size > getFileUploadSizeLimit()) {
        throw new Error(
          i18n.t("File exceeds the {{limit}} attachment limit", { limit: formatBytes(getFileUploadSizeLimit()) }),
        );
      }
      const target = getEditorUploadTarget(editor);
      if (!target) throw new Error(i18n.t("Files can only be uploaded on a page."));
      try {
        const att = await uploadFile(file, target);
        return { src: `/api/files/${att.id}/${att.fileName}`, attachmentId: att.id, fileName: att.fileName };
      } catch (e: any) {
        throw new Error(e?.response?.data?.message || e?.message || "Upload failed");
      }
    },
    [editor],
  );

  return (
    <StreamPlayerBlock
      {...props}
      canEdit={editable && !shared}
      lookups={lookups}
      resolveFile={resolveFile}
      upload={shared ? null : upload}
    />
  );
}
