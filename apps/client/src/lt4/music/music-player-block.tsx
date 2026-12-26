// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Darstellung des Musik-Player-Blocks: Wiedergabeliste mit Dateien vom Server
 * und Web-Streams. Abgespielt wird über den gemeinsamen Player
 * (music-engine), damit die Musik beim Seitenwechsel im Mini-Player
 * weiterläuft. Bearbeiten (Titel hinzufügen, sortieren, löschen) darf, wer die
 * Seite bearbeiten darf. Web-Version und App nutzen diese Datei: nur relative
 * Importe; Hochladen, Adressen und Stream-Infos kommen als Props.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { ActionIcon, Badge, Button, Group, Loader, Menu, Text, Tooltip } from "@mantine/core";
import {
  IconArrowDown,
  IconArrowUp,
  IconDotsVertical,
  IconDownload,
  IconFileZip,
  IconFolder,
  IconMusic,
  IconPencil,
  IconPhoto,
  IconPhotoOff,
  IconPhotoSearch,
  IconPhotoStar,
  IconPlayerPlayFilled,
  IconPlaylistAdd,
  IconPlaylistX,
  IconPlus,
  IconRadio,
  IconSettings,
  IconTrash,
  IconUpload,
  IconUsers,
  IconHeadphones,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  createMusicId,
  formatMusicTime,
  getMusicCovers,
  getMusicPlaylists,
  getMusicTracks,
  isMusicCoverFile,
  isMusicFile,
  MUSIC_MAX_PLAYLISTS,
  musicListTracks,
  musicTotalSec,
  pruneMusicPlaylists,
  setMusicTracks,
  sharedExpected,
  titleFromFileName,
  withMusicCover,
  type MusicCover,
  type MusicPlaylist,
  type MusicSharedState,
  type MusicPlayerSettings,
  type MusicTrack,
} from "@docmost/editor-ext";
import {
  musicCoverUrl,
  musicEngine,
  useMusicState,
  type MusicAction,
  type MusicNowPlayingFn,
  type MusicUrlResolver,
} from "./music-engine";
import { MusicSettingsModal, MusicStreamModal, MusicTrackModal, type MusicStreamInspector } from "./music-dialogs";
import { CoverArt, SeekBar, TransportButtons, VolumeControl } from "./music-controls";
import { PlaylistChips, PlaylistHeader, PlaylistModal, TrackPlaylistsModal, type PlaylistDraft } from "./music-playlists";
import { useCallMusicPlay } from "./music-call-bridge";
import { MusicCompressModal } from "./music-compress-modal";
import { MusicLibraryModal, type MusicLibrary, type MusicLibraryItem } from "./music-library-modal";
import { readMusicFileMeta, readMusicUrlMeta, type MusicFileMeta } from "./music-file-meta";
import classes from "./music.module.css";

const clsx = (...c: unknown[]) => c.filter(Boolean).join(" ");

export interface MusicUploadResult {
  src: string;
  attachmentId: string;
  fileName: string;
  size: number;
  mime: string;
}

export type MusicBlockProps = NodeViewProps & {
  canEdit: boolean;
  resolveUrl: MusicUrlResolver;
  /** Adresse zum Anzeigen eines Albumbilds */
  resolveCoverUrl: (cover: MusicCover) => Promise<string | null>;
  /** Link zum Herunterladen (null = kein Knopf) */
  downloadUrl?: (track: MusicTrack) => string | null;
  /** Lädt eine Datei als Anhang der Seite hoch (wirft bei Fehlern) */
  upload?: ((file: File) => Promise<MusicUploadResult>) | null;
  /** Bereits gespeicherte Audiodateien (null = nicht anbieten) */
  library?: MusicLibrary<MusicUploadResult> | null;
  /** Bereits gespeicherte Bilder für Album- und Titelbilder */
  imageLibrary?: MusicLibrary<MusicUploadResult> | null;
  inspect?: MusicStreamInspector | null;
  nowPlaying?: MusicNowPlayingFn | null;
  pageHref?: string | null;
  onError?: (message: string) => void;
  /** Uhrzeit für die gemeinsame Wiedergabe (Web: Server-Zeit) */
  now?: () => number;
};

/**
 * So viele Titel zeigt der Block sofort, längere Listen klappen per Knopf auf.
 * Die Liste scrollt bewusst nicht in sich: Beim Scrollen der Seite verschwanden
 * sonst die ersten Titel scheinbar unter der Anzeige des laufenden Titels.
 */
const VISIBLE_TRACKS = 30;

const titleOnly = (fileName: string): MusicFileMeta => ({ ...titleFromFileName(fileName), durationSec: 0 });

/** Tauscht den Eintrag an `index` mit seinem Nachbarn. */
function swap<T>(list: T[], index: number, dir: -1 | 1): T[] {
  const j = index + dir;
  if (index < 0 || j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[index], next[j]] = [next[j], next[index]];
  return next;
}

type Pending = { id: string; name: string };

export default function MusicPlayerBlock(props: MusicBlockProps) {
  const { node, editor, getPos, updateAttributes, selected, canEdit, resolveUrl, resolveCoverUrl, downloadUrl, upload, library, imageLibrary, inspect, nowPlaying, pageHref, onError } =
    props;
  const now = props.now ?? Date.now;
  const { t } = useTranslation();
  const attrs = node.attrs as MusicPlayerSettings;
  const playerId = attrs.playerId || "";
  const tracks = useMemo(() => getMusicTracks(node), [node]);
  const covers = useMemo(() => getMusicCovers(node), [node]);
  const playlists = useMemo(() => getMusicPlaylists(node), [node]);
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});
  const coverFileRef = useRef<HTMLInputElement | null>(null);
  /** Wofür die Bildauswahl offen ist: trackId oder "" für die ganze Liste */
  const coverTarget = useRef("");
  const [coverBusy, setCoverBusy] = useState(false);
  const state = useMusicState();
  const callMusic = useCallMusicPlay();
  const isCurrent = !!playerId && state.source?.id === playerId;
  const shared = attrs.mode === "shared";
  const sharedState = node.attrs as unknown as MusicSharedState;
  const sharedListId = sharedState.sharedPlaylistId || "";
  const knownList = (id: string | null | undefined) => (id && playlists.some((p) => p.id === id) ? id : "");
  /** Liste, die gerade läuft ("" = alle Titel) */
  const playingList = knownList(shared ? sharedListId : isCurrent ? state.source?.listId : "");
  /** Liste, die der Block anzeigt; jede Person blättert für sich */
  const [selectedList, setSelectedList] = useState(() =>
    shared ? sharedListId : musicEngine.isSource(playerId) ? (musicEngine.state.source?.listId ?? "") : "",
  );
  const viewId = knownList(selectedList);
  const view = playlists.find((p) => p.id === viewId) ?? null;
  const list = useMemo(() => musicListTracks(viewId, playlists, tracks), [viewId, playlists, tracks]);
  const [playlistDraft, setPlaylistDraft] = useState<PlaylistDraft | null>(null);
  const [playlistsFor, setPlaylistsFor] = useState<MusicTrack | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [editTrack, setEditTrack] = useState<MusicTrack | null>(null);
  const [showAll, setShowAll] = useState(false);
  /** Dialog "Komprimieren": für einen Titel (trackId) oder die ganze Liste (null) */
  const [compress, setCompress] = useState<{ trackId: string | null } | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [imagesOpen, setImagesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [streamOpen, setStreamOpen] = useState(() => {
    const s = (editor.storage as any)?.musicPlayer;
    if (s?.autoOpenId && s.autoOpenId === playerId && s.autoOpenMode === "stream") {
      s.autoOpenId = null;
      return true;
    }
    return false;
  });

  // Adressen der Albumbilder auflösen (nur wenn sich die Bilder ändern).
  const coversKey = JSON.stringify(covers);
  useEffect(() => {
    let alive = true;
    void Promise.all(
      covers.map(async (c) => [c.trackId, await resolveCoverUrl(c).catch(() => null)] as const),
    ).then((list) => {
      if (alive) setCoverUrls(Object.fromEntries(list.filter((e): e is readonly [string, string] => !!e[1])));
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coversKey, resolveCoverUrl]);

  // Nach dem Einfügen per "/" gleich die Dateiauswahl öffnen.
  useEffect(() => {
    const s = (editor.storage as any)?.musicPlayer;
    if (s?.autoOpenId && s.autoOpenId === playerId && s.autoOpenMode === "files") {
      s.autoOpenId = null;
      if (upload) window.setTimeout(() => fileRef.current?.click(), 50);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Startet jemand für alle eine andere Playlist, zeigt der Block sie auch an.
  useEffect(() => {
    if (shared) setSelectedList(sharedListId);
  }, [shared, sharedListId]);

  const source = useCallback(
    (listId: string) => ({
      id: playerId,
      title: attrs.title || t("Music"),
      href: pageHref ?? null,
      tracks: musicListTracks(listId, playlists, tracks),
      listId: playlists.some((p) => p.id === listId) ? listId : "",
      playlists,
      allTracks: tracks,
      covers: coverUrls,
      shuffle: attrs.mode === "shared" ? false : !!attrs.shuffle,
      repeat: attrs.repeat || "off",
      autoNext: attrs.autoNext !== false,
      resolveUrl,
      nowPlaying,
    }),
    [playerId, attrs.title, attrs.shuffle, attrs.mode, attrs.repeat, attrs.autoNext, tracks, playlists, coverUrls, resolveUrl, nowPlaying, pageHref, t],
  );

  // Änderungen am Block an den laufenden Player weitergeben.
  useEffect(() => {
    if (!musicEngine.isSource(playerId)) return;
    musicEngine.updateSource(source(shared ? sharedListId : (musicEngine.state.source?.listId ?? "")));
  }, [source, playerId, shared, sharedListId]);

  // Sichtbarkeit melden: solange der Block zu sehen ist, braucht es keinen Mini-Player.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || !playerId || typeof IntersectionObserver === "undefined") return;
    let visible = false;
    const obs = new IntersectionObserver(
      (entries) => {
        const v = entries.some((e) => e.isIntersecting);
        if (v !== visible) {
          visible = v;
          musicEngine.setVisible(playerId, v);
        }
      },
      { threshold: 0.25 },
    );
    obs.observe(el);
    return () => {
      obs.disconnect();
      if (visible) musicEngine.setVisible(playerId, false);
    };
  }, [playerId]);

  const mutate = useCallback(
    (fn: (list: MusicTrack[]) => MusicTrack[]) => {
      const pos = typeof getPos === "function" ? getPos() : undefined;
      if (typeof pos !== "number") return;
      const cur = editor.state.doc.nodeAt(pos);
      if (!cur || cur.type.name !== "musicPlayer") return;
      setMusicTracks(editor, pos, fn(getMusicTracks(cur)));
    },
    [editor, getPos],
  );

  /* ---------- Playlisten ---------- */
  /** Ändert die Playlisten auf Grundlage des aktuellen Stands im Dokument. */
  const changePlaylists = (fn: (list: MusicPlaylist[]) => MusicPlaylist[]) => {
    const pos = typeof getPos === "function" ? getPos() : undefined;
    const cur = typeof pos === "number" ? editor.state.doc.nodeAt(pos) : null;
    if (cur?.type.name !== "musicPlayer") return;
    updateAttributes({ playlists: fn(pruneMusicPlaylists(getMusicPlaylists(cur), getMusicTracks(cur))) });
  };

  const changePlaylist = (id: string, fn: (p: MusicPlaylist) => MusicPlaylist) =>
    changePlaylists((l) => l.map((p) => (p.id === id ? fn(p) : p)));

  /** Hängt neue Titel an; ist eine Playlist offen, kommen sie auch dort hinein. */
  const appendTracks = (added: MusicTrack[], listId: string) => {
    const pos = typeof getPos === "function" ? getPos() : undefined;
    const cur = typeof pos === "number" ? editor.state.doc.nodeAt(pos) : null;
    if (typeof pos !== "number" || cur?.type.name !== "musicPlayer") return;
    const next = listId
      ? getMusicPlaylists(cur).map((p) =>
          p.id === listId ? { ...p, trackIds: [...p.trackIds, ...added.map((x) => x.trackId)] } : p,
        )
      : undefined;
    setMusicTracks(editor, pos, [...getMusicTracks(cur), ...added], undefined, next);
  };

  const savePlaylist = (draft: PlaylistDraft) => {
    if (draft.id) {
      changePlaylist(draft.id, (p) => ({ ...p, name: draft.name, trackIds: draft.trackIds }));
    } else {
      const id = createMusicId();
      changePlaylists((l) => [...l, { id, name: draft.name, trackIds: draft.trackIds }]);
      setSelectedList(id);
    }
    setPlaylistDraft(null);
  };

  const movePlaylist = (id: string, dir: -1 | 1) =>
    changePlaylists((l) => swap(l, l.findIndex((p) => p.id === id), dir));

  /* ---------- Gemeinsame Wiedergabe ---------- */
  const latest = useRef({ attrs: node.attrs as any, tracks, playlists, updateAttributes, now });
  latest.current = { attrs: node.attrs as any, tracks, playlists, updateAttributes, now };

  const expectedNow = useCallback(() => {
    const l = latest.current;
    const running = musicListTracks(l.attrs.sharedPlaylistId, l.playlists, l.tracks);
    return sharedExpected(l.attrs, running, l.attrs.repeat || "off", l.attrs.autoNext !== false, l.now());
  }, []);

  /** `index` zählt in der Liste `listId` (Vorgabe: die laufende). */
  const writeShared = useCallback((index: number, pos: number, playing: boolean, listId?: string) => {
    const l = latest.current;
    const id = listId ?? l.attrs.sharedPlaylistId ?? "";
    const tr = musicListTracks(id, l.playlists, l.tracks)[index];
    if (!tr) return;
    l.updateAttributes({
      sharedPlaylistId: id,
      sharedTrackId: tr.trackId,
      sharedStatus: playing ? "playing" : "paused",
      sharedPos: Math.max(0, pos),
      sharedAt: Math.round(l.now()),
    });
  }, []);

  // Klicks (Block und Mini-Player) schreiben den gemeinsamen Stand.
  const controller = useCallback(
    (a: MusicAction) => {
      const l = latest.current;
      if (a.type === "playList") {
        writeShared(0, 0, true, a.id);
        return;
      }
      const n = musicListTracks(l.attrs.sharedPlaylistId, l.playlists, l.tracks).length;
      if (!n) return;
      const cur = expectedNow();
      const idx = cur?.index ?? 0;
      switch (a.type) {
        case "playIndex":
          writeShared(a.index, 0, true);
          break;
        case "toggle":
          writeShared(idx, cur?.pos ?? 0, !cur?.playing);
          break;
        case "next":
          writeShared((idx + 1) % n, 0, true);
          break;
        case "prev":
          if (cur && cur.pos > 3) writeShared(idx, 0, true);
          else writeShared((idx - 1 + n) % n, 0, true);
          break;
        case "seek":
          writeShared(idx, a.sec, cur?.playing ?? true);
          break;
      }
    },
    [expectedNow, writeShared],
  );

  useEffect(() => {
    if (!isCurrent || !shared) return;
    musicEngine.setController(canEdit ? controller : () => undefined, !canEdit);
    return () => {
      // Läuft inzwischen etwas anderes, gehört die Bedienung schon dazu
      if (musicEngine.isSource(playerId)) musicEngine.setController(null);
    };
  }, [isCurrent, shared, canEdit, controller, playerId]);

  // Dem gemeinsamen Stand folgen (bei Änderungen und jede Sekunde nachstellen).
  useEffect(() => {
    if (!isCurrent || !shared) return;
    const sync = () => {
      const exp = expectedNow();
      if (!exp) musicEngine.pause();
      else musicEngine.syncTo(exp.index, exp.pos, exp.playing);
    };
    sync();
    const id = window.setInterval(sync, 1000);
    return () => window.clearInterval(id);
  }, [
    isCurrent,
    shared,
    expectedNow,
    sharedState.sharedTrackId,
    sharedState.sharedStatus,
    sharedState.sharedAt,
    sharedState.sharedPos,
    sharedListId,
    tracks,
    playlists,
  ]);

  /** Gemeinsam: mithören bzw. (mit Schreibrecht) für alle starten. */
  const joinShared = (index?: number) => {
    const exp = expectedNow();
    if (canEdit && (index !== undefined || !exp)) {
      writeShared(index ?? 0, 0, true, viewId);
      musicEngine.playSource(source(viewId), index ?? 0);
      return;
    }
    if (!exp) return;
    musicEngine.playSource(source(sharedListId), exp.index);
  };

  const playAt = (index: number) => {
    if (shared && !isCurrent) {
      joinShared(canEdit ? index : undefined);
      return;
    }
    if (isCurrent && state.current?.trackId === list[index]?.trackId) {
      musicEngine.toggle();
      return;
    }
    if (isCurrent && viewId === playingList) {
      musicEngine.updateSource(source(viewId));
      musicEngine.playIndex(index);
    } else if (shared) {
      if (canEdit) writeShared(index, 0, true, viewId);
    } else {
      const running = isCurrent ? state.source : null;
      musicEngine.playSource(
        // Zufall/Wiederholen beim Wechsel der Playlist so lassen, wie die Person es eingestellt hat
        { ...source(viewId), ...(running ? { shuffle: running.shuffle, repeat: running.repeat } : {}) },
        index,
      );
    }
  };

  const startAll = () => {
    if (shared && !isCurrent) {
      joinShared();
      return;
    }
    if (isCurrent) {
      musicEngine.toggle();
      return;
    }
    if (!list.length) return;
    const start = attrs.shuffle ? Math.floor(Math.random() * list.length) : 0;
    musicEngine.playSource(source(viewId), start);
  };

  const fileTrack = (res: MusicUploadResult, meta: MusicFileMeta): MusicTrack => ({
    trackId: createMusicId(),
    kind: "file",
    src: res.src,
    attachmentId: res.attachmentId,
    name: meta.name,
    artist: meta.artist,
    fileName: res.fileName,
    mime: res.mime,
    size: res.size,
    durationSec: meta.durationSec,
  });

  const addSaved = async (items: MusicLibraryItem[]) => {
    if (!library) return;
    const target = viewId;
    setShowAll(true);
    for (const item of items) {
      const pid = createMusicId();
      setPending((p) => [...p, { id: pid, name: item.fileName }]);
      try {
        const res = await library.add(item);
        const track = fileTrack(res, titleOnly(res.fileName));
        const url = await resolveUrl(track);
        const meta = url ? await readMusicUrlMeta(url, res.fileName) : null;
        appendTracks([meta ? { ...track, ...meta } : track], target);
      } catch (e: any) {
        onError?.(e?.message ? `${item.fileName}: ${e.message}` : t("{{name}} could not be added.", { name: item.fileName }));
      } finally {
        setPending((p) => p.filter((x) => x.id !== pid));
      }
    }
  };

  const addFiles = async (list: FileList | File[] | null) => {
    if (!list || !upload) return;
    const files = Array.from(list).filter((f) => isMusicFile(f));
    if (!files.length) {
      onError?.(t("Only audio files can be added to the music player."));
      return;
    }
    const target = viewId;
    setShowAll(true); // neue Titel stehen am Ende
    for (const file of files) {
      const pid = `${Date.now()}-${Math.random()}`;
      setPending((p) => [...p, { id: pid, name: file.name }]);
      try {
        const meta = await readMusicFileMeta(file);
        const res = await upload(file);
        const track = fileTrack(
          { ...res, fileName: res.fileName || file.name, mime: res.mime || file.type, size: res.size || file.size },
          meta,
        );
        appendTracks([track], target);
      } catch (e: any) {
        onError?.(e?.message ? `${file.name}: ${e.message}` : t("{{name}} could not be uploaded.", { name: file.name }));
      } finally {
        setPending((p) => p.filter((x) => x.id !== pid));
      }
    }
  };

  const saveCover = (trackId: string, cover: Omit<MusicCover, "trackId"> | null) => {
    const pos = typeof getPos === "function" ? getPos() : undefined;
    const cur = typeof pos === "number" ? editor.state.doc.nodeAt(pos) : null;
    if (typeof pos !== "number" || cur?.type.name !== "musicPlayer") return;
    setMusicTracks(editor, pos, getMusicTracks(cur), withMusicCover(getMusicCovers(cur), trackId, cover));
  };

  const pickCover = (trackId: string) => {
    coverTarget.current = trackId;
    coverFileRef.current?.click();
  };

  const pickSavedCover = (trackId: string) => {
    coverTarget.current = trackId;
    setImagesOpen(true);
  };

  const addSavedCover = async (item: MusicLibraryItem | undefined, trackId: string) => {
    if (!item || !imageLibrary) return;
    setCoverBusy(true);
    try {
      const res = await imageLibrary.add(item);
      saveCover(trackId, { src: res.src, attachmentId: res.attachmentId });
    } catch (e: any) {
      onError?.(e?.message ? `${item.fileName}: ${e.message}` : t("{{name}} could not be added.", { name: item.fileName }));
    } finally {
      setCoverBusy(false);
    }
  };

  const uploadCover = async (file: File | undefined, trackId: string) => {
    if (!file || !upload) return;
    if (!isMusicCoverFile(file)) {
      onError?.(t("Please choose an image (PNG, JPG, WebP, GIF or AVIF)."));
      return;
    }
    setCoverBusy(true);
    try {
      const res = await upload(file);
      saveCover(trackId, { src: res.src, attachmentId: res.attachmentId });
    } catch (e: any) {
      onError?.(e?.message ? `${file.name}: ${e.message}` : t("{{name}} could not be uploaded.", { name: file.name }));
    } finally {
      setCoverBusy(false);
    }
  };

  /** Verschiebt den Titel in der angezeigten Liste (Playlist oder alle Titel). */
  const move = (trackId: string, dir: -1 | 1) => {
    if (view) changePlaylist(view.id, (p) => ({ ...p, trackIds: swap(p.trackIds, p.trackIds.indexOf(trackId), dir) }));
    else mutate((l) => swap(l, l.findIndex((x) => x.trackId === trackId), dir));
  };

  const remove = (trackId: string) => mutate((l) => l.filter((x) => x.trackId !== trackId));

  const total = musicTotalSec(list);
  const fileCount = list.filter((x) => x.kind === "file").length;
  const streamCount = list.length - fileCount;
  const current = isCurrent ? state.current : null;
  const editable = canEdit && !!upload;

  const onDrop = (e: React.DragEvent) => {
    if (!editable || !e.dataTransfer?.files?.length) return;
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    // ein einzelnes Bild auf dem Block = neues Albumbild
    if (files.length === 1 && isMusicCoverFile(files[0]) && !isMusicFile(files[0])) void uploadCover(files[0], "");
    else void addFiles(files);
  };

  const coverOf = (trackId: string) => covers.find((c) => c.trackId === trackId);
  const albumCover = coverOf("");

  /** Menüpunkte für das Albumbild (trackId leer) oder das Bild eines Titels. */
  const coverItems = (trackId: string) => {
    const own = coverOf(trackId);
    return (
      <>
        <Menu.Item leftSection={<IconPhoto size={15} />} onClick={() => pickCover(trackId)}>
          {trackId ? t("Upload track image") : t("Upload album image")}
        </Menu.Item>
        {imageLibrary && (
          <Menu.Item leftSection={<IconPhotoSearch size={15} />} onClick={() => pickSavedCover(trackId)}>
            {t("Choose saved image")}
          </Menu.Item>
        )}
        {trackId && albumCover && albumCover.src !== own?.src && (
          <Menu.Item
            leftSection={<IconPhotoStar size={15} />}
            onClick={() => saveCover(trackId, { src: albumCover.src, attachmentId: albumCover.attachmentId })}
          >
            {t("Use album image as track image")}
          </Menu.Item>
        )}
        {own && (
          <Menu.Item color="red" leftSection={<IconPhotoOff size={15} />} onClick={() => saveCover(trackId, null)}>
            {trackId ? t("Remove track image") : t("Remove album image")}
          </Menu.Item>
        )}
      </>
    );
  };
  const coverArt = (
    <CoverArt
      url={musicCoverUrl(coverUrls, current?.trackId)}
      fallback={current?.kind === "stream" ? <IconRadio size={28} /> : <IconMusic size={28} />}
    />
  );

  return (
    <NodeViewWrapper
      ref={wrapRef}
      className={clsx(classes.wrapper, selected && editor.isEditable && classes.selected, dragOver && classes.dropActive)}
      contentEditable={false}
      data-music-player={playerId}
      onDragOver={(e: React.DragEvent) => {
        if (!editable || !Array.from(e.dataTransfer?.types ?? []).includes("Files")) return;
        e.preventDefault();
        e.stopPropagation();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
    >
      <Group justify="space-between" wrap="nowrap" className={classes.header}>
        <Group gap={8} wrap="nowrap" style={{ minWidth: 0 }}>
          <IconMusic size={18} className={classes.headerIcon} />
          <Text fw={600} truncate="end">
            {attrs.title || t("Music")}
          </Text>
          {shared && (
            <Tooltip
              label={canEdit ? t("Everyone on this page hears the same thing at the same time.") : t("Controlled by those who can edit the page.")}
              withArrow
            >
              <Badge size="sm" variant="light" color="grape" leftSection={<IconUsers size={11} />}>
                {t("Shared playback")}
              </Badge>
            </Tooltip>
          )}
        </Group>
        {canEdit && (
          <Group gap={4} wrap="nowrap" data-music-interactive>
            {upload && (
              <Tooltip label={t("Upload audio files")} withArrow>
                <ActionIcon variant="subtle" color="gray" onClick={() => fileRef.current?.click()} aria-label={t("Upload audio files")}>
                  <IconUpload size={18} />
                </ActionIcon>
              </Tooltip>
            )}
            {library && (
              <Tooltip label={t("Add saved music")} withArrow>
                <ActionIcon variant="subtle" color="gray" onClick={() => setLibraryOpen(true)} aria-label={t("Add saved music")}>
                  <IconFolder size={18} />
                </ActionIcon>
              </Tooltip>
            )}
            <Tooltip label={t("Add web stream")} withArrow>
              <ActionIcon variant="subtle" color="gray" onClick={() => setStreamOpen(true)} aria-label={t("Add web stream")}>
                <IconRadio size={18} />
              </ActionIcon>
            </Tooltip>
            <Tooltip label={t("Music player settings")} withArrow>
              <ActionIcon variant="subtle" color="gray" onClick={() => setSettingsOpen(true)} aria-label={t("Music player settings")}>
                <IconSettings size={18} />
              </ActionIcon>
            </Tooltip>
          </Group>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="audio/*,.mp3,.m4a,.aac,.ogg,.oga,.opus,.wav,.flac,.webm"
          multiple
          hidden
          onChange={(e) => {
            void addFiles(e.currentTarget.files);
            e.currentTarget.value = "";
          }}
        />
        <input
          ref={coverFileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
          hidden
          data-music-cover-input
          onChange={(e) => {
            void uploadCover(e.currentTarget.files?.[0], coverTarget.current);
            e.currentTarget.value = "";
          }}
        />
      </Group>

      {tracks.length > 0 && (
        <div className={classes.now}>
          {editable ? (
            <Menu position="bottom-start" withinPortal shadow="md">
              <Menu.Target>
                <button
                  type="button"
                  className={clsx(classes.cover, classes.coverButton)}
                  aria-label={t("Change album image")}
                  title={t("Change album image")}
                  disabled={coverBusy}
                >
                  {coverArt}
                  <span className={clsx(classes.coverOverlay, coverBusy && classes.coverOverlayBusy)}>
                    {coverBusy ? <Loader size={20} color="white" /> : <IconPhoto size={22} />}
                  </span>
                </button>
              </Menu.Target>
              <Menu.Dropdown>
                {coverItems("")}
                {current && (
                  <>
                    <Menu.Divider />
                    <Menu.Label>{t("Only for “{{name}}”", { name: current.name || current.fileName })}</Menu.Label>
                    {coverItems(current.trackId)}
                  </>
                )}
              </Menu.Dropdown>
            </Menu>
          ) : (
            <div className={classes.cover}>{coverArt}</div>
          )}
          <div className={classes.nowBody}>
            {current ? (
              <>
                <Text fw={600} className={classes.nowTitle}>
                  {current.name || current.fileName}
                </Text>
                <Text size="sm" c="dimmed" className={classes.nowTitle}>
                  {current.kind === "stream" ? current.artist || t("Web stream") : current.artist || "\u00a0"}
                </Text>
                <SeekBar state={state} />
                {state.error && (
                  <Text size="xs" c="red">
                    {t(state.error)}
                  </Text>
                )}
              </>
            ) : (
              <>
                <Text fw={600}>{t("Ready to play")}</Text>
                <Text size="sm" c="dimmed">
                  {[
                    fileCount ? t("{{count}} tracks", { count: fileCount }) : null,
                    streamCount ? t("{{count}} streams", { count: streamCount }) : null,
                    total ? formatMusicTime(total) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </>
            )}
          </div>
          {callMusic && (
            <Tooltip label={t("Play for everyone in the voice chat")} withArrow>
              <ActionIcon
                size={36}
                radius="xl"
                variant="light"
                onClick={() => callMusic(list)}
                disabled={!list.length}
                aria-label={t("Play for everyone in the voice chat")}
                data-music-interactive
              >
                <IconHeadphones size={18} />
              </ActionIcon>
            </Tooltip>
          )}
          {isCurrent ? (
            <div data-music-interactive style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
              <TransportButtons state={state} />
              <VolumeControl state={state} />
            </div>
          ) : (
            <Button
              leftSection={shared ? <IconUsers size={16} /> : <IconPlayerPlayFilled size={16} />}
              radius="xl"
              onClick={startAll}
              data-music-interactive
              disabled={
                shared && sharedState.sharedStatus !== "stopped" ? false : !list.length || (shared && !canEdit)
              }
            >
              {!shared
                ? t("Play")
                : sharedState.sharedStatus !== "stopped"
                  ? t("Listen along")
                  : canEdit
                    ? t("Start for everyone")
                    : t("Waiting for start")}
            </Button>
          )}
        </div>
      )}

      {tracks.length > 0 && (playlists.length > 0 || canEdit) && (
        <PlaylistChips
          playlists={playlists}
          tracks={tracks}
          selected={viewId}
          playing={isCurrent ? playingList : null}
          onSelect={(id) => {
            setSelectedList(id);
            setShowAll(false);
          }}
          onCreate={
            canEdit && playlists.length < MUSIC_MAX_PLAYLISTS
              ? () => setPlaylistDraft({ id: null, name: "", trackIds: [] })
              : undefined
          }
        />
      )}
      {tracks.length > 0 && (view || (isCurrent && viewId !== playingList)) && (
        <PlaylistHeader
          playlist={view}
          tracks={list}
          onPlay={
            isCurrent && viewId !== playingList && list.length > 0 && (!shared || canEdit)
              ? () => musicEngine.playList(viewId)
              : undefined
          }
          edit={
            canEdit && view
              ? {
                  first: playlists[0]?.id === view.id,
                  last: playlists[playlists.length - 1]?.id === view.id,
                  onEdit: () => setPlaylistDraft({ ...view }),
                  onMove: (dir) => movePlaylist(view.id, dir),
                  onDelete: () => {
                    changePlaylists((l) => l.filter((p) => p.id !== view.id));
                    setSelectedList("");
                  },
                }
              : undefined
          }
        />
      )}

      {tracks.length === 0 && pending.length === 0 ? (
        <div className={classes.empty}>
          <Text size="sm" c="dimmed">
            {canEdit
              ? t("No tracks yet. Upload audio files (or drop them here), choose saved music or add a web stream.")
              : t("This music player has no tracks yet.")}
          </Text>
          {canEdit && (
            <Group justify="center" gap="xs" mt="sm" data-music-interactive>
              {upload && (
                <Button size="xs" variant="light" leftSection={<IconUpload size={14} />} onClick={() => fileRef.current?.click()}>
                  {t("Upload audio files")}
                </Button>
              )}
              {library && (
                <Button size="xs" variant="light" leftSection={<IconFolder size={14} />} onClick={() => setLibraryOpen(true)}>
                  {t("Saved music")}
                </Button>
              )}
              <Button size="xs" variant="light" leftSection={<IconRadio size={14} />} onClick={() => setStreamOpen(true)}>
                {t("Add web stream")}
              </Button>
            </Group>
          )}
        </div>
      ) : (
        <div>
          {view && list.length === 0 && pending.length === 0 && (
            <div className={classes.empty}>
              <Text size="sm" c="dimmed">
                {t("This playlist is empty.")}
              </Text>
              {canEdit && (
                <Button
                  size="xs"
                  variant="light"
                  mt="sm"
                  leftSection={<IconPlaylistAdd size={14} />}
                  onClick={() => setPlaylistDraft({ ...view })}
                  data-music-interactive
                >
                  {t("Choose tracks")}
                </Button>
              )}
            </div>
          )}
          {(showAll ? list : list.slice(0, VISIBLE_TRACKS)).map((tr, i) => {
            const active = current?.trackId === tr.trackId;
            const dl = tr.kind === "file" && attrs.allowDownload !== false ? downloadUrl?.(tr) : null;
            return (
              <div
                key={tr.trackId}
                className={clsx(classes.row, active && classes.rowActive)}
                onClick={() => playAt(i)}
                data-music-interactive
                role="button"
                aria-label={t("Play {{name}}", { name: tr.name || tr.fileName })}
              >
                <span className={classes.rowIndex}>
                  {active ? (
                    <span className={clsx(classes.bars, !state.playing && classes.barsPaused)}>
                      <span />
                      <span />
                      <span />
                    </span>
                  ) : (
                    i + 1
                  )}
                </span>
                {coverUrls[tr.trackId] && (
                  <span className={classes.rowCover}>
                    <CoverArt url={coverUrls[tr.trackId]} fallback={null} />
                  </span>
                )}
                <div className={classes.rowBody}>
                  <div className={classes.rowTitle}>{tr.name || tr.fileName || t("Track")}</div>
                  {(tr.artist || tr.kind === "stream") && (
                    <Text component="div" size="xs" c="dimmed" className={classes.rowArtist}>
                      {tr.artist || t("Web stream")}
                    </Text>
                  )}
                </div>
                {tr.kind === "stream" ? (
                  <Badge size="xs" variant="light" color="red" leftSection={<IconRadio size={10} />}>
                    {t("Live")}
                  </Badge>
                ) : (
                  <Text size="xs" c="dimmed" className={classes.rowMeta}>
                    {tr.durationSec ? formatMusicTime(tr.durationSec) : ""}
                  </Text>
                )}
                {(canEdit || dl) && (
                  <div onClick={(e) => e.stopPropagation()}>
                    <Menu position="bottom-end" withinPortal shadow="md">
                      <Menu.Target>
                        <ActionIcon size={26} variant="subtle" color="gray" aria-label={t("Track options")}>
                          <IconDotsVertical size={15} />
                        </ActionIcon>
                      </Menu.Target>
                      <Menu.Dropdown>
                        {dl && (
                          <Menu.Item component="a" href={dl} download={tr.fileName || true} leftSection={<IconDownload size={15} />}>
                            {t("Download")}
                          </Menu.Item>
                        )}
                        {canEdit && (
                          <>
                            <Menu.Item leftSection={<IconPencil size={15} />} onClick={() => setEditTrack(tr)}>
                              {t("Edit")}
                            </Menu.Item>
                            <Menu.Item leftSection={<IconPlaylistAdd size={15} />} onClick={() => setPlaylistsFor(tr)}>
                              {t("Add to playlist…")}
                            </Menu.Item>
                            {editable && tr.kind === "file" && (
                              <Menu.Item leftSection={<IconFileZip size={15} />} onClick={() => setCompress({ trackId: tr.trackId })}>
                                {t("Compress")}
                              </Menu.Item>
                            )}
                            {editable && (
                              <>
                                <Menu.Divider />
                                {coverItems(tr.trackId)}
                                <Menu.Divider />
                              </>
                            )}
                            <Menu.Item leftSection={<IconArrowUp size={15} />} disabled={i === 0} onClick={() => move(tr.trackId, -1)}>
                              {t("Move up")}
                            </Menu.Item>
                            <Menu.Item
                              leftSection={<IconArrowDown size={15} />}
                              disabled={i === list.length - 1}
                              onClick={() => move(tr.trackId, 1)}
                            >
                              {t("Move down")}
                            </Menu.Item>
                            <Menu.Divider />
                            {view ? (
                              <Menu.Item
                                color="red"
                                leftSection={<IconPlaylistX size={15} />}
                                onClick={() =>
                                  changePlaylist(view.id, (p) => ({ ...p, trackIds: p.trackIds.filter((id) => id !== tr.trackId) }))
                                }
                              >
                                {t("Remove from playlist")}
                              </Menu.Item>
                            ) : (
                              <Menu.Item color="red" leftSection={<IconTrash size={15} />} onClick={() => remove(tr.trackId)}>
                                {t("Remove from list")}
                              </Menu.Item>
                            )}
                          </>
                        )}
                      </Menu.Dropdown>
                    </Menu>
                  </div>
                )}
              </div>
            );
          })}
          {list.length > VISIBLE_TRACKS && (
            <Button
              fullWidth
              size="xs"
              variant="subtle"
              radius={0}
              onClick={() => setShowAll((v) => !v)}
              data-music-interactive
            >
              {showAll ? t("Show less") : t("Show all {{count}} tracks", { count: list.length })}
            </Button>
          )}
          {pending.map((p) => (
            <div key={p.id} className={classes.row}>
              <span className={classes.rowIndex}>
                <Loader size={12} />
              </span>
              <div className={classes.rowBody}>
                <div className={classes.rowTitle}>{p.name}</div>
                <Text component="div" size="xs" c="dimmed">
                  {t("Uploading…")}
                </Text>
              </div>
            </div>
          ))}
        </div>
      )}

      {canEdit && tracks.length > 0 && (
        <Group className={classes.footer} justify="space-between" data-music-interactive>
          <Text size="xs" c="dimmed">
            {t("{{count}} entries", { count: list.length })}
            {total ? ` · ${formatMusicTime(total)}` : ""}
          </Text>
          <Group gap={4}>
            {upload && fileCount > 0 && (
              <Button size="compact-xs" variant="subtle" leftSection={<IconFileZip size={12} />} onClick={() => setCompress({ trackId: null })}>
                {t("Compress")}
              </Button>
            )}
            {upload && (
              <Button size="compact-xs" variant="subtle" leftSection={<IconPlus size={12} />} onClick={() => fileRef.current?.click()}>
                {t("Files")}
              </Button>
            )}
            {library && (
              <Button size="compact-xs" variant="subtle" leftSection={<IconPlus size={12} />} onClick={() => setLibraryOpen(true)}>
                {t("Saved music")}
              </Button>
            )}
            <Button size="compact-xs" variant="subtle" leftSection={<IconPlus size={12} />} onClick={() => setStreamOpen(true)}>
              {t("Stream")}
            </Button>
          </Group>
        </Group>
      )}

      {library && (
        <MusicLibraryModal
          opened={libraryOpen}
          onClose={() => setLibraryOpen(false)}
          library={library}
          onAdd={(items) => {
            setLibraryOpen(false);
            void addSaved(items);
          }}
        />
      )}
      {imageLibrary && (
        <MusicLibraryModal
          opened={imagesOpen}
          onClose={() => setImagesOpen(false)}
          library={imageLibrary}
          onAdd={(items) => {
            setImagesOpen(false);
            void addSavedCover(items[0], coverTarget.current);
          }}
        />
      )}
      {upload && (
        <MusicCompressModal
          opened={!!compress}
          tracks={list}
          preselect={compress?.trackId ?? null}
          onClose={() => setCompress(null)}
          resolveUrl={resolveUrl}
          upload={upload}
          onReplace={(trackId, file) =>
            mutate((l) =>
              l.map((x) =>
                x.trackId === trackId
                  ? { ...x, src: file.src, attachmentId: file.attachmentId, fileName: file.fileName, mime: file.mime, size: file.size }
                  : x,
              ),
            )
          }
        />
      )}
      <MusicStreamModal
        opened={streamOpen}
        onClose={() => setStreamOpen(false)}
        inspect={inspect}
        onAdd={(added) => {
          appendTracks(added, viewId);
          setShowAll(true);
          setStreamOpen(false);
        }}
      />
      <MusicTrackModal
        opened={!!editTrack}
        track={editTrack}
        onClose={() => setEditTrack(null)}
        onSave={(tr) => {
          mutate((l) => l.map((x) => (x.trackId === tr.trackId ? tr : x)));
          setEditTrack(null);
        }}
      />
      <PlaylistModal draft={playlistDraft} tracks={tracks} onClose={() => setPlaylistDraft(null)} onSave={savePlaylist} />
      <TrackPlaylistsModal
        track={playlistsFor}
        playlists={playlists}
        onClose={() => setPlaylistsFor(null)}
        onToggle={(id, trackId, on) =>
          changePlaylist(id, (p) => ({
            ...p,
            trackIds: on ? [...p.trackIds.filter((x) => x !== trackId), trackId] : p.trackIds.filter((x) => x !== trackId),
          }))
        }
        onCreate={
          playlists.length < MUSIC_MAX_PLAYLISTS
            ? (trackId) => {
                setPlaylistsFor(null);
                setPlaylistDraft({ id: null, name: "", trackIds: [trackId] });
              }
            : undefined
        }
      />
      <MusicSettingsModal
        opened={settingsOpen}
        settings={attrs}
        onClose={() => setSettingsOpen(false)}
        onSave={(next) => {
          updateAttributes(next);
          setSettingsOpen(false);
        }}
      />
    </NodeViewWrapper>
  );
}

