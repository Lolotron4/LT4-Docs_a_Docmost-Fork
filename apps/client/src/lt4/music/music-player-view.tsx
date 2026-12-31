// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Musik-Player-Block im Seiten-Editor (Web). Dateien werden als normale
 * Anhänge der Seite hochgeladen (damit gelten Seitenrechte, Freigaben,
 * Export und ein externer Speicher automatisch). Bearbeiten darf, wer die
 * Seite bearbeiten darf – auch im Lesemodus.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { type NodeViewProps, useEditorState } from "@tiptap/react";
import { notifications } from "@mantine/notifications";
import type { MusicCover, MusicTrack } from "@docmost/editor-ext";
import api from "@/lib/api-client";
import { formatBytes } from "@/lib";
import { getFileUploadSizeLimit, getFileUrl } from "@/lib/config.ts";
import { uploadFile } from "@/features/page/services/page-service.ts";
import { getEditorUploadTarget } from "@/features/editor/utils/upload-target";
import i18n from "@/i18n.ts";
import MusicPlayerBlock, { type MusicUploadResult } from "./music-player-block";
import type { MusicLibrary, MusicLibraryItem } from "./music-library-modal";
import { AddToListModal } from "./music-list-modals";
import { pageTrackInputs, type MusicTrackInput } from "./music-lists-service";
import { inspectStream, streamNowPlaying } from "./music-api";
import { serverNow, syncServerClock } from "../timer/server-clock";

export default function MusicPlayerView(props: NodeViewProps) {
  const { editor, extension } = props;
  const shared = !!(extension.options as any)?.shared;

  const canEdit = useEditorState({
    editor,
    selector: (ctx) => !!ctx.editor?.isEditable || !!(ctx.editor?.storage as any)?.lt4CanWrite,
  });

  const resolveUrl = useCallback(async (t: MusicTrack) => {
    if (!t.src) return null;
    return t.kind === "stream" ? t.src : getFileUrl(t.src);
  }, []);

  const resolveCoverUrl = useCallback(async (c: MusicCover) => (c.src ? getFileUrl(c.src) : null), []);

  const downloadUrl = useCallback((t: MusicTrack) => (t.src ? getFileUrl(t.src) : null), []);

  const upload = useMemo(() => {
    if (shared) return null;
    return async (file: File): Promise<MusicUploadResult> => {
      if (file.size > getFileUploadSizeLimit()) {
        throw new Error(
          i18n.t("File exceeds the {{limit}} attachment limit", { limit: formatBytes(getFileUploadSizeLimit()) }),
        );
      }
      const target = getEditorUploadTarget(editor);
      if (!target) throw new Error(i18n.t("Files can only be uploaded on a page."));
      try {
        const att = await uploadFile(file, target);
        return {
          src: `/api/files/${att.id}/${att.fileName}`,
          attachmentId: att.id,
          fileName: att.fileName,
          size: Number(att.fileSize) || file.size,
          mime: att.mimeType || file.type,
        };
      } catch (e: any) {
        throw new Error(e?.response?.data?.message || e?.message || "Upload failed");
      }
    };
  }, [editor, shared]);

  const libraries = useMemo(() => {
    if (!upload) return null;
    const library = (kind: "audio" | "image"): MusicLibrary<MusicUploadResult> => ({
      spaces: async () => ((await api.post("/music/library/spaces", { kind })) as any).data,
      list: async (query, offset, spaceId) => {
        const res: any = await api.post("/music/library", { kind, query, offset, spaceId, limit: 50 });
        return res.data as { items: MusicLibraryItem[]; total: number };
      },
      add: async (item) => {
        const target = getEditorUploadTarget(editor);
        if (target && "pageId" in target && target.pageId) {
          try {
            const res: any = await api.post("/music/library/add", { attachmentId: item.id, pageId: target.pageId });
            return res.data as MusicUploadResult;
          } catch (e: any) {
            throw new Error(e?.response?.data?.message || e?.message);
          }
        }
        // Vorlagen: Kopie über den normalen Upload
        const res = await fetch(getFileUrl(`/api/files/${item.id}/${encodeURIComponent(item.fileName)}`), { credentials: "include" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return upload(new File([await res.blob()], item.fileName, { type: item.mime }));
      },
    });
    return {
      audio: library("audio"),
      image: {
        ...library("image"),
        imageUrl: async (item: MusicLibraryItem) => getFileUrl(`/api/files/${item.id}/${encodeURIComponent(item.fileName)}`),
      },
    };
  }, [editor, upload]);

  // gemeinsame Wiedergabe rechnet mit Server-Zeit
  useEffect(() => {
    void syncServerClock();
  }, []);

  const [adding, setAdding] = useState<MusicTrackInput[] | null>(null);
  const pageHref = typeof window !== "undefined" ? window.location.pathname + window.location.search : null;

  return (
    <>
      <MusicPlayerBlock
        {...props}
        canEdit={!!canEdit && !shared}
        resolveUrl={resolveUrl}
        resolveCoverUrl={resolveCoverUrl}
        downloadUrl={downloadUrl}
        upload={upload}
        library={libraries?.audio}
        imageLibrary={libraries?.image}
        inspect={shared ? null : inspectStream}
        nowPlaying={shared ? null : streamNowPlaying}
        pageHref={pageHref}
        now={serverNow}
        onAddToPlaylist={shared ? undefined : (tracks) => setAdding(pageTrackInputs(tracks))}
        onError={(message) => notifications.show({ color: "red", message })}
      />
      {!shared && <AddToListModal tracks={adding} onClose={() => setAdding(null)} />}
    </>
  );
}
