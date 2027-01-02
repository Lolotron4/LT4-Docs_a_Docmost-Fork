// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Musik eines Bereichs: Audiodateien von den Seiten, ohne die ausgeschlossenen.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { normalizeMusicTrack, titleFromFileName, type MusicTrack } from "@docmost/editor-ext";
import { getFileUrl } from "@/lib/config.ts";
import { post } from "@/lt4/common/request";
import { musicEngine, type MusicSource } from "./music-engine";
import { showMusicError } from "./music-lists-service";

export type ExcludeScope = "all" | "me";

export interface ISpaceTrack {
  id: string;
  src: string;
  fileName: string;
  mime: string;
  size: number;
  name: string;
  artist: string;
  durationSec: number;
  pageTitle: string | null;
  pageSlugId: string;
  /** Für alle oder nur für mich ausgeschlossen */
  excluded: ExcludeScope | null;
}

interface ISpaceMusic {
  tracks: ISpaceTrack[];
  canExcludeForAll: boolean;
}

const KEY = "lt4-space-music";

export function useSpaceMusic(spaceId: string | undefined) {
  return useQuery({
    queryKey: [KEY, spaceId],
    enabled: !!spaceId,
    // Beim Öffnen frisch: auf den Seiten kann inzwischen Musik dazugekommen sein
    refetchOnMount: "always",
    queryFn: async () => {
      const res = await post<ISpaceMusic>("/music/space", { spaceId });
      // Dateien außerhalb eines Musik-Players haben keinen Titel, da hilft der Dateiname
      return { ...res, tracks: res.tracks.map((x) => (x.name ? x : { ...x, ...titleFromFileName(x.fileName) })) };
    },
  });
}

/** Datei ausschließen oder wieder aufnehmen; die Anzeige ändert sich sofort. */
export function useExcludeTrack(spaceId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; scope: ExcludeScope; excluded: boolean }) =>
      post("/music/space/exclude", { attachmentId: v.id, scope: v.scope, excluded: v.excluded }),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: [KEY, spaceId] });
      qc.setQueryData<ISpaceMusic>([KEY, spaceId], (d) =>
        d && { ...d, tracks: d.tracks.map((x) => (x.id === v.id ? { ...x, excluded: v.excluded ? v.scope : null } : x)) },
      );
    },
    onError: showMusicError,
    onSettled: () => qc.invalidateQueries({ queryKey: [KEY] }),
  });
}

/* ---------- Wiedergabe ---------- */

export const spaceSourceId = (spaceId: string) => `space:${spaceId}`;

const resolveUrl = async (t: MusicTrack) => (t.src ? getFileUrl(t.src) : null);

export function spaceSource(space: { id: string; name: string; slug: string }, tracks: ISpaceTrack[], shuffle = false): MusicSource {
  return {
    id: spaceSourceId(space.id),
    title: space.name,
    href: `/s/${space.slug}`,
    tracks: tracks.map((x) =>
      normalizeMusicTrack({
        trackId: x.id,
        kind: "file",
        src: x.src,
        attachmentId: x.id,
        name: x.name,
        artist: x.artist,
        fileName: x.fileName,
        mime: x.mime,
        size: x.size,
        durationSec: x.durationSec,
      }),
    ),
    shuffle,
    repeat: "off",
    autoNext: true,
    resolveUrl,
  };
}

/** Ausgeschlossene Titel auch aus der laufenden Wiedergabe nehmen; die Musik läuft dabei weiter. */
export function syncSpaceSource(space: { id: string; name: string; slug: string }, tracks: ISpaceTrack[]) {
  if (musicEngine.isSource(spaceSourceId(space.id))) musicEngine.updateSource(spaceSource(space, tracks));
}
