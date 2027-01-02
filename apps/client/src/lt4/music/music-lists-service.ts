// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Server-Abfragen für Playlisten (pro Person) und Alben (für alle).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { normalizeMusicTrack, type MusicTrack } from "@docmost/editor-ext";
import api from "@/lib/api-client";
import { getFileUrl } from "@/lib/config.ts";
import i18n from "@/i18n.ts";
import { errorMessage, post } from "@/lt4/common/request";
import { streamNowPlaying } from "./music-api";
import { musicEngine } from "./music-engine";
import { readMusicFileMeta, readMusicUrlMeta } from "./music-file-meta";
import type { MusicLibraryItem } from "./music-library-modal";

export type MusicListType = "playlist" | "album";

export interface IMusicList {
  id: string;
  type: MusicListType;
  title: string;
  /** Nur bei Alben */
  artist: string;
  cover: string | null;
  ownerName: string | null;
  trackCount: number;
  durationSec: number;
  canEdit: boolean;
}

export interface IMusicListTrack {
  id: string;
  kind: "file" | "stream";
  src: string;
  attachmentId: string | null;
  fileName: string;
  name: string;
  artist: string;
  durationSec: number;
}

export interface IMusicListInfo extends IMusicList {
  tracks: IMusicListTrack[];
}

/** Titel zum Hinzufügen: aus einer Liste, von einer Seite oder ein Web-Stream. */
export interface MusicTrackInput {
  trackId?: string;
  /** Musik eines Mini-Games */
  game?: string;
  attachmentId?: string;
  url?: string;
  name?: string;
  artist?: string;
  durationSec?: number;
}

const KEY = "lt4-music-lists";

/* ---------- Mitgeliefertes Album: Musik der Mini-Games ---------- */

export const GAME_ALBUM_ID = "mini-games";
/** So stehen die Stücke auch in Playlisten (src), siehe music-lists.rules.ts */
const GAME_SRC = "lt4-game:";
// Spieleliste und Klangerzeugung erst laden, wenn der Musik-Bereich sie braucht
const loadGameAlbum = () => import("../games/game-album");

async function gameAlbum(): Promise<IMusicListInfo> {
  const tracks = (await loadGameAlbum()).gameTunes().map(({ game, name, durationSec }) => ({
    id: game,
    kind: "file" as const,
    src: GAME_SRC + game,
    attachmentId: null,
    fileName: "",
    name,
    artist: "",
    durationSec,
  }));
  return {
    id: GAME_ALBUM_ID,
    type: "album",
    title: i18n.t("Mini-game music"),
    artist: "LT4-Docs",
    cover: "/icons/lt4-game-music.svg",
    ownerName: null,
    trackCount: tracks.length,
    durationSec: tracks.reduce((sum, t) => sum + t.durationSec, 0),
    canEdit: false,
    tracks,
  };
}

/** Titel einer Liste, um ihn in eine andere zu legen */
export const listTrackInput = (listId: string, t: IMusicListTrack): MusicTrackInput =>
  listId === GAME_ALBUM_ID ? { game: t.id, name: t.name, durationSec: t.durationSec } : { trackId: t.id, name: t.name };

export const showMusicError = (err: unknown) => {
  const status = (err as any)?.response?.status;
  notifications.show({
    color: "red",
    message:
      status === 403 && errorMessage(err) === "Forbidden"
        ? i18n.t("You are not allowed to change this list.")
        : i18n.t(errorMessage(err) || "The change could not be saved."),
  });
};

export function useMusicLists() {
  return useQuery({
    queryKey: [KEY, "overview", i18n.language],
    queryFn: async () => {
      const [lists, games] = await Promise.all([
        post<{ playlists: IMusicList[]; albums: IMusicList[]; saved: string[]; canCreateAlbums: boolean }>("/music/lists"),
        gameAlbum(),
      ]);
      return { ...lists, albums: [games as IMusicList, ...lists.albums] };
    },
  });
}

export const fetchMusicList = (id: string) =>
  id === GAME_ALBUM_ID ? gameAlbum() : post<IMusicListInfo>("/music/lists/info", { id });

export function useMusicList(id: string) {
  return useQuery({
    queryKey: [KEY, "info", id, i18n.language],
    queryFn: () => fetchMusicList(id),
    retry: false,
  });
}

/** Album für sich merken; die Anzeige ändert sich sofort. */
export function useSaveAlbum() {
  const qc = useQueryClient();
  const { data } = useMusicLists();
  const save = useMusicListAction((v: { id: string; saved: boolean }) => post("/music/lists/save", v));
  return {
    isSaved: (id: string) => !!data?.saved.includes(id),
    toggle: (id: string) => {
      const saved = !data?.saved.includes(id);
      qc.setQueriesData<typeof data>({ queryKey: [KEY, "overview"] }, (d) =>
        d && { ...d, saved: saved ? [id, ...d.saved] : d.saved.filter((x) => x !== id) },
      );
      save.mutate({ id, saved });
    },
  };
}

/** Führt eine Änderung aus, zeigt Fehler an und lädt die Listen neu. */
export function useMusicListAction<T, R = unknown>(mutationFn: (input: T) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onError: showMusicError,
    onSettled: () => qc.invalidateQueries({ queryKey: [KEY] }),
  });
}

export const createMusicList = (input: { type: MusicListType; title: string; artist?: string }) =>
  post<{ id: string }>("/music/lists/create", input);

export const addMusicTracks = (id: string, tracks: MusicTrackInput[]) =>
  post<{ added: number }>("/music/lists/tracks/add", { id, tracks });

const multipart = { headers: { "Content-Type": "multipart/form-data" } };

export async function uploadMusicTrack(listId: string, file: File) {
  const meta = await readMusicFileMeta(file);
  const fd = new FormData();
  // Der Server liest die Felder, bevor die Datei kommt
  fd.append("name", meta.name);
  fd.append("artist", meta.artist);
  fd.append("durationSec", String(Math.round(meta.durationSec)));
  fd.append("file", file, file.name);
  await api.post(`/music/lists/${listId}/upload`, fd, multipart);
}

export async function uploadMusicCover(listId: string, file: File) {
  const fd = new FormData();
  fd.append("file", file, file.name);
  await api.post(`/music/lists/${listId}/cover`, fd, multipart);
}

/** Gespeicherte Dateien hinzufügen; Titel, Interpret und Dauer kommen aus der Datei. */
export async function addSavedMusic(listId: string, items: MusicLibraryItem[]) {
  const tracks: MusicTrackInput[] = [];
  for (const f of items) {
    const meta = await readMusicUrlMeta(getFileUrl(`/api/files/${f.id}/${encodeURIComponent(f.fileName)}`), f.fileName);
    tracks.push({ attachmentId: f.id, ...meta });
  }
  return addMusicTracks(listId, tracks);
}

/** Titel eines Musik-Players auf einer Seite; Dateien ohne Anhang entfallen. */
export function pageTrackInputs(tracks: MusicTrack[]): MusicTrackInput[] {
  return tracks.flatMap((t): MusicTrackInput[] => {
    const base = { name: t.name || t.fileName, artist: t.artist, durationSec: Math.round(t.durationSec) };
    if (t.kind === "stream") return t.src ? [{ ...base, url: t.src }] : [];
    return t.attachmentId ? [{ ...base, attachmentId: t.attachmentId }] : [];
  });
}

/* ---------- Wiedergabe ---------- */

export const musicListHref = (id: string) => `/music?list=${id}`;
export const musicListSourceId = (id: string) => `list:${id}`;

const resolveUrl = async (t: MusicTrack) => {
  if (t.src.startsWith(GAME_SRC)) return (await loadGameAlbum()).gameTuneUrl(t.src.slice(GAME_SRC.length));
  return t.kind === "stream" ? t.src : t.src ? getFileUrl(t.src) : null;
};

function toSource(list: IMusicListInfo, shuffle: boolean) {
  return {
    id: musicListSourceId(list.id),
    title: list.title,
    href: musicListHref(list.id),
    tracks: list.tracks.map(({ id, ...t }) => normalizeMusicTrack({ ...t, trackId: id })),
    covers: list.cover ? { "": getFileUrl(list.cover) } : {},
    shuffle,
    repeat: "off" as const,
    autoNext: true,
    resolveUrl,
    nowPlaying: streamNowPlaying,
  };
}

export function playMusicList(list: IMusicListInfo, index = 0, shuffle = false) {
  musicEngine.playSource(toSource(list, shuffle), index);
}

/** Änderungen an der gerade laufenden Liste übernehmen, ohne die Musik zu unterbrechen. */
export function syncPlayingList(list: IMusicListInfo) {
  if (musicEngine.isSource(musicListSourceId(list.id))) musicEngine.updateSource(toSource(list, false));
}
