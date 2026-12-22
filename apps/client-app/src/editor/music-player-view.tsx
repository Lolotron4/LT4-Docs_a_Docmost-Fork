// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Musik-Player (Knoten "musicPlayer") in der App. Dateien liegen verschlüsselt
// im lokalen Notizbuch (wie Bilder), Web-Streams brauchen Internet. "Jetzt
// läuft" und Stream-Prüfung gibt es nur auf dem Server.
import { useCallback, useMemo } from "react";
import type { NodeViewProps } from "@tiptap/react";
import { notifications } from "@mantine/notifications";
import type { MusicCover, MusicTrack } from "@docmost/editor-ext";
import MusicPlayerBlock, { type MusicUploadResult } from "../../../client/src/lt4/music/music-player-block";
import { attachmentUrl } from "./attachment-cache";
import { useStore } from "../lib/store";
import { WHITEBOARD_PAGE_KEY } from "./whiteboard-view";

export default function MusicPlayerView(props: NodeViewProps) {
  const { editor } = props;
  const store = useStore();

  const resolveUrl = useCallback(async (t: MusicTrack) => {
    if (t.kind === "stream") return t.src || null;
    if (t.attachmentId) return attachmentUrl(t.attachmentId, t.mime || "audio/mpeg");
    return /^(https?:|blob:|data:)/.test(t.src) ? t.src : null;
  }, []);

  const resolveCoverUrl = useCallback(async (c: MusicCover) => {
    if (c.attachmentId) return attachmentUrl(c.attachmentId);
    return /^(https?:|blob:|data:)/.test(c.src) ? c.src : null;
  }, []);

  const upload = useMemo(
    () => async (file: File): Promise<MusicUploadResult> => {
      const pageId = (editor.storage as any)?.[WHITEBOARD_PAGE_KEY] as string | undefined;
      if (!pageId) throw new Error("Keine Seite geöffnet");
      const { meta, src } = await store.addAttachment(pageId, file);
      return { src, attachmentId: meta.id, fileName: meta.fileName, size: meta.size, mime: meta.mimeType || file.type };
    },
    [editor, store],
  );

  return (
    <MusicPlayerBlock
      {...props}
      canEdit={props.editor.isEditable}
      resolveUrl={resolveUrl}
      resolveCoverUrl={resolveCoverUrl}
      upload={upload}
      onError={(message) => notifications.show({ color: "red", message })}
    />
  );
}
