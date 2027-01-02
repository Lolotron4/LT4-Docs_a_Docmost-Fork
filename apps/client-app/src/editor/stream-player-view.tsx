// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Stream-Player (Knoten "streamPlayer") in der App. Ob der Kanal live ist, fragt
// die App selbst. Eigene Dateien und direkte Adressen laufen in der Seite; die
// Player von Twitch, YouTube und Odysee lässt die App nicht herein (CSP) und
// öffnet sie im Browser.
import { useCallback, useMemo } from "react";
import type { NodeViewProps } from "@tiptap/react";
import { lookupStreamLive, lookupStreamVideos, parseStreamRef } from "@docmost/editor-ext";
import StreamPlayerBlock, {
  type StreamFile,
  type StreamLookups,
} from "../../../client/src/lt4/stream-player/stream-player-block";
import { localAttachmentSrc } from "../lib/lt4docs";
import { openExternal, streamHttp } from "../lib/native";
import { useStore } from "../lib/store";
import { attachmentUrl } from "./attachment-cache";
import { WHITEBOARD_PAGE_KEY } from "./whiteboard-view";

const lookups: StreamLookups = {
  live: (a) => lookupStreamLive(streamHttp, parseStreamRef(a.source)!),
  videos: (a) => lookupStreamVideos(streamHttp, parseStreamRef(a.channelUrl || a.source)!),
};

export default function StreamPlayerView(props: NodeViewProps) {
  const { editor } = props;
  const store = useStore();

  const resolveFile = useCallback(
    async (f: Pick<StreamFile, "src" | "attachmentId" | "fileName">) => {
      if (!f.attachmentId) return null;
      const mime = store.state.attachments.find((a) => a.id === f.attachmentId)?.mimeType;
      return attachmentUrl(f.attachmentId, mime || "video/mp4");
    },
    [store.state.attachments],
  );

  const upload = useMemo(
    () => async (file: File): Promise<StreamFile> => {
      const pageId = (editor.storage as any)?.[WHITEBOARD_PAGE_KEY] as string | undefined;
      if (!pageId) throw new Error("Keine Seite geöffnet");
      const { meta } = await store.addAttachment(pageId, file);
      return { src: localAttachmentSrc(meta.id, meta.fileName), attachmentId: meta.id, fileName: meta.fileName };
    },
    [editor, store],
  );

  return (
    <StreamPlayerBlock
      {...props}
      canEdit={editor.isEditable}
      lookups={lookups}
      resolveFile={resolveFile}
      upload={upload}
      openExternal={(url) => void openExternal(url)}
    />
  );
}
