// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Musik-Player (Knoten "musicPlayer") in der App. Dateien liegen verschlüsselt
// im lokalen Notizbuch (wie Bilder), Web-Streams brauchen Internet. "Jetzt
// läuft" und Stream-Prüfung gibt es nur auf dem Server.
import { useCallback, useMemo } from "react";
import type { NodeViewProps } from "@tiptap/react";
import { notifications } from "@mantine/notifications";
import { isMusicCoverFile, isMusicFile, type MusicCover, type MusicTrack } from "@docmost/editor-ext";
import MusicPlayerBlock, { type MusicUploadResult } from "../../../client/src/lt4/music/music-player-block";
import type { MusicLibrary, MusicLibraryItem } from "../../../client/src/lt4/music/music-library-modal";
import { attachmentUrl } from "./attachment-cache";
import { base64ToBytes, files } from "../lib/native";
import { localAttachmentSrc } from "../lib/lt4docs";
import { useStore } from "../lib/store";
import type { NotebookState } from "../lib/types";
import { WHITEBOARD_PAGE_KEY } from "./whiteboard-view";

type FileTest = (file: { name: string; type: string }) => boolean;

/** Alle passenden Dateien des Notizbuchs mit Seite und Bereich. */
function savedFiles({ attachments, pages, spaces }: NotebookState, matches: FileTest) {
  return attachments
    .filter((a) => matches({ name: a.fileName, type: a.mimeType }))
    .flatMap((a) => {
      const page = pages.find((p) => p.id === a.pageId);
      if (!page) return [];
      const spaceName = spaces.find((s) => s.id === page.spaceId)?.name;
      return [{ id: a.id, fileName: a.fileName, size: a.size, mime: a.mimeType, pageTitle: page.title, spaceId: page.spaceId, spaceName }];
    });
}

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

  // Dateien gehören in der App zu einer Seite und verschwinden mit ihr, darum
  // bekommt eine andere Seite eine eigene Kopie.
  const libraries = useMemo(() => {
    const library = (matches: FileTest): MusicLibrary<MusicUploadResult> => ({
      spaces: async () => {
        const count = new Map<string, number>();
        for (const f of savedFiles(store.state, matches)) count.set(f.spaceId, (count.get(f.spaceId) ?? 0) + 1);
        return store.state.spaces
          .filter((s) => count.has(s.id))
          .map((s) => ({ id: s.id, name: s.name, count: count.get(s.id)! }));
      },
      list: async (query, offset, spaceId) => {
        const q = query.toLowerCase();
        const items = savedFiles(store.state, matches)
          .filter((f) => !spaceId || f.spaceId === spaceId)
          .filter((f) => !q || f.fileName.toLowerCase().includes(q) || f.pageTitle.toLowerCase().includes(q))
          .sort((a, b) => a.fileName.localeCompare(b.fileName));
        return { items: items.slice(offset, offset + 50), total: items.length };
      },
      add: async (item) => {
        const pageId = (editor.storage as any)?.[WHITEBOARD_PAGE_KEY] as string | undefined;
        const own = store.state.attachments.find((a) => a.id === item.id && a.pageId === pageId);
        if (own) {
          return {
            src: localAttachmentSrc(own.id, own.fileName),
            attachmentId: own.id,
            fileName: own.fileName,
            size: own.size,
            mime: own.mimeType,
          };
        }
        const b64 = await files.read(item.id);
        if (!b64) throw new Error("Datei nicht gefunden");
        return upload(new File([base64ToBytes(b64) as BlobPart], item.fileName, { type: item.mime }));
      },
    });
    return {
      audio: library(isMusicFile),
      image: { ...library(isMusicCoverFile), imageUrl: (item: MusicLibraryItem) => attachmentUrl(item.id, item.mime) },
    };
  }, [editor, store, upload]);

  return (
    <MusicPlayerBlock
      {...props}
      canEdit={props.editor.isEditable}
      resolveUrl={resolveUrl}
      resolveCoverUrl={resolveCoverUrl}
      upload={upload}
      library={libraries.audio}
      imageLibrary={libraries.image}
      onError={(message) => notifications.show({ color: "red", message })}
    />
  );
}
