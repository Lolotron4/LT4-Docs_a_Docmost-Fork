// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Wiedergabe für den Musik-Player. Es gibt genau ein Audio-Element für die
 * ganze App, damit die Musik beim Seitenwechsel weiterläuft (Mini-Player).
 * Wird von der Web-Version und der LT4-Docs-App genutzt: nur relative Importe.
 */
import { useSyncExternalStore } from "react";
import {
  isHlsUrl,
  musicListTracks,
  nextPosition,
  prevPosition,
  shuffledOrder,
  type MusicPlaylist,
  type MusicRepeat,
  type MusicTrack,
} from "@docmost/editor-ext";

export type MusicUrlResolver = (track: MusicTrack) => Promise<string | null>;
export type MusicNowPlayingFn = (streamUrl: string) => Promise<string | null>;

export interface MusicSource {
  /** playerId des Blocks */
  id: string;
  title: string;
  /** Link zur Seite mit dem Block (für "Zur Seite") */
  href?: string | null;
  /** Titel der laufenden Liste */
  tracks: MusicTrack[];
  /** Laufende Playlist (leer = alle Titel des Blocks) */
  listId?: string;
  /** Alle Playlisten und Titel des Blocks, damit auch der Mini-Player wechseln kann */
  playlists?: MusicPlaylist[];
  allTracks?: MusicTrack[];
  /** Fertige Bild-Adressen je trackId, "" = Bild der ganzen Liste */
  covers?: Record<string, string>;
  shuffle: boolean;
  repeat: MusicRepeat;
  autoNext: boolean;
  resolveUrl: MusicUrlResolver;
  nowPlaying?: MusicNowPlayingFn | null;
}

/** Bedienung im gemeinsamen Modus: geht an den Block statt an den Player. */
export type MusicAction =
  | { type: "toggle" }
  | { type: "next" }
  | { type: "prev" }
  | { type: "seek"; sec: number }
  | { type: "playIndex"; index: number }
  | { type: "playList"; id: string };
export type MusicController = (action: MusicAction) => void;

export interface MusicState {
  source: Omit<MusicSource, "resolveUrl" | "nowPlaying"> | null;
  /** Abspielreihenfolge (Indizes in source.tracks) */
  order: number[];
  /** Position in `order` */
  pos: number;
  current: MusicTrack | null;
  playing: boolean;
  loading: boolean;
  currentTime: number;
  duration: number;
  error: string | null;
  volume: number;
  muted: boolean;
  /** Titel aus den Stream-Metadaten ("Interpret - Titel") */
  streamTitle: string | null;
  /** Blöcke, die gerade sichtbar sind (dann blendet sich der Mini-Player aus) */
  visibleSources: string[];
  /** Mini-Player eingeklappt */
  collapsed: boolean;
  /** Gemeinsame Wiedergabe: Ablauf kommt vom Block */
  shared: boolean;
  /** Bedienung gesperrt (gemeinsame Wiedergabe, ohne Schreibrecht) */
  locked: boolean;
}

const VOLUME_KEY = "lt4-music-volume";
const COLLAPSED_KEY = "lt4-music-mini-collapsed";

function readNumber(key: string, def: number) {
  try {
    const v = Number(localStorage.getItem(key));
    return localStorage.getItem(key) !== null && Number.isFinite(v) ? v : def;
  } catch {
    return def;
  }
}

function readFlag(key: string) {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* privat/voll – egal */
  }
}

/** Bild zum Titel: eigenes, sonst das der Liste. */
export function musicCoverUrl(covers: Record<string, string> | undefined, trackId?: string | null): string | null {
  return (trackId && covers?.[trackId]) || covers?.[""] || null;
}

class MusicEngine {
  private audio: HTMLAudioElement | null = null;
  private hls: any = null;
  private resolveUrl: MusicUrlResolver | null = null;
  private nowPlayingFn: MusicNowPlayingFn | null = null;
  private nowPlayingTimer: number | null = null;
  private listeners = new Set<() => void>();
  private loadToken = 0;
  private errorsInRow = 0;
  private currentUrl: string | null = null;
  private visible = new Map<string, number>();
  private controller: MusicController | null = null;
  private onTrackEnd: ((trackId: string) => void) | null = null;
  private pendingSeek: number | null = null;

  state: MusicState = {
    source: null,
    order: [],
    pos: -1,
    current: null,
    playing: false,
    loading: false,
    currentTime: 0,
    duration: 0,
    error: null,
    volume: Math.min(1, Math.max(0, readNumber(VOLUME_KEY, 0.8))),
    muted: false,
    streamTitle: null,
    visibleSources: [],
    collapsed: readFlag(COLLAPSED_KEY),
    shared: false,
    locked: false,
  };

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getSnapshot = () => this.state;

  private set(patch: Partial<MusicState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  }

  private el(): HTMLAudioElement {
    if (this.audio) return this.audio;
    const a = new Audio();
    a.preload = "auto";
    a.volume = this.state.volume;
    a.addEventListener("play", () => this.set({ playing: true }));
    a.addEventListener("playing", () => {
      this.errorsInRow = 0;
      this.set({ playing: true, loading: false, error: null });
    });
    a.addEventListener("pause", () => this.set({ playing: false }));
    a.addEventListener("waiting", () => this.set({ loading: true }));
    a.addEventListener("canplay", () => this.set({ loading: false }));
    a.addEventListener("timeupdate", () => this.set({ currentTime: a.currentTime }));
    a.addEventListener("durationchange", () => this.set({ duration: a.duration }));
    a.addEventListener("loadedmetadata", () => {
      if (this.pendingSeek !== null && this.state.current?.kind === "file") {
        try {
          a.currentTime = this.pendingSeek;
        } catch {
          /* egal */
        }
      }
      this.pendingSeek = null;
      this.set({ duration: a.duration });
    });
    a.addEventListener("ended", () => this.onEnded());
    a.addEventListener("error", () => {
      if (!a.getAttribute("src")) return;
      this.onError("The file or stream could not be loaded.");
    });
    this.audio = a;
    this.setupMediaSession();
    return a;
  }

  /** Startet eine Wiedergabeliste ab Titel `index` (Index in tracks). */
  playSource(src: MusicSource, index = 0) {
    const { resolveUrl, nowPlaying, ...source } = src;
    const n = source.tracks.length;
    if (!n) return;
    // Die gemeinsame Bedienung gehört zur bisherigen Quelle
    if (this.controller && this.state.source?.id !== source.id) this.setController(null);
    this.resolveUrl = resolveUrl;
    this.nowPlayingFn = nowPlaying ?? null;
    const start = Math.min(Math.max(0, index), n - 1);
    const order = source.shuffle ? shuffledOrder(n, start) : Array.from({ length: n }, (_, i) => i);
    const pos = order.indexOf(start);
    this.errorsInRow = 0;
    this.set({ source, order, pos, collapsed: this.state.collapsed });
    void this.loadCurrent(true);
  }

  /**
   * Der Block hat sich geändert (Titel hinzugefügt, umsortiert, Einstellungen).
   * Der laufende Titel spielt weiter, die Reihenfolge wird angepasst.
   */
  updateSource(src: MusicSource) {
    const s = this.state;
    if (!s.source || s.source.id !== src.id) return;
    const { resolveUrl, nowPlaying, ...incoming } = src;
    this.resolveUrl = resolveUrl;
    this.nowPlayingFn = nowPlaying ?? null;
    // Zufall/Wiederholen hat die zuhörende Person evtl. selbst umgestellt
    const source = { ...incoming, shuffle: s.source.shuffle, repeat: s.source.repeat };
    const curId = s.current?.trackId;
    const n = source.tracks.length;
    if (!n) {
      this.stop();
      return;
    }
    const curIndex = source.tracks.findIndex((t) => t.trackId === curId);
    const sameOrder =
      s.source.shuffle === source.shuffle &&
      s.source.tracks.length === n &&
      s.source.tracks.every((t, i) => t.trackId === source.tracks[i]?.trackId);
    let order = s.order;
    if (!sameOrder) {
      order = source.shuffle
        ? shuffledOrder(n, curIndex)
        : Array.from({ length: n }, (_, i) => i);
    }
    let pos = curIndex >= 0 ? order.indexOf(curIndex) : Math.min(s.pos, n - 1);
    if (pos < 0) pos = 0;
    const current = curIndex >= 0 ? source.tracks[curIndex] : s.current;
    this.set({ source, order, pos, current });
    if (curIndex < 0 && s.current) {
      // der laufende Titel wurde gelöscht
      void this.loadCurrent(s.playing);
    } else if (current && s.current && current.src !== s.current.src) {
      // andere Datei für denselben Titel (z. B. komprimiert): an der Stelle weiterspielen
      this.pendingSeek = current.kind === "file" ? this.position() : null;
      void this.loadCurrent(s.playing);
    } else {
      this.updateMediaMetadata();
    }
  }

  isSource(id: string | null | undefined) {
    return !!id && this.state.source?.id === id;
  }

  private trackAt(pos: number): MusicTrack | null {
    const s = this.state;
    const idx = s.order[pos];
    return s.source && idx !== undefined ? s.source.tracks[idx] ?? null : null;
  }

  private destroyHls() {
    if (this.hls) {
      try {
        this.hls.destroy();
      } catch {
        /* egal */
      }
      this.hls = null;
    }
  }

  private async loadCurrent(autoplay: boolean) {
    const track = this.trackAt(this.state.pos);
    const token = ++this.loadToken;
    const a = this.el();
    this.stopNowPlaying();
    this.destroyHls();
    this.set({
      current: track,
      currentTime: 0,
      duration: track?.kind === "file" && track.durationSec ? track.durationSec : 0,
      error: null,
      streamTitle: null,
      loading: !!track,
    });
    if (!track || !this.resolveUrl) return;
    let url: string | null = null;
    try {
      url = await this.resolveUrl(track);
    } catch {
      url = null;
    }
    if (token !== this.loadToken) return;
    if (!url) {
      this.onError("There is no playable file for this track.");
      return;
    }
    this.currentUrl = url;
    a.pause();
    if (track.kind === "stream" && isHlsUrl(url) && !a.canPlayType("application/vnd.apple.mpegurl")) {
      try {
        const mod: any = await import("hls.js");
        if (token !== this.loadToken) return;
        const Hls = mod.default ?? mod;
        if (Hls?.isSupported?.()) {
          const hls = new Hls({ enableWorker: true, lowLatencyMode: false });
          this.hls = hls;
          hls.on(Hls.Events.ERROR, (_e: unknown, data: any) => {
            if (data?.fatal) this.onError("The HLS stream could not be loaded.");
          });
          hls.loadSource(url);
          hls.attachMedia(a);
        } else {
          a.src = url;
        }
      } catch {
        a.src = url;
      }
    } else {
      a.src = url;
    }
    a.playbackRate = 1;
    this.updateMediaMetadata();
    if (track.kind === "stream") this.startNowPlaying(track.src);
    if (autoplay) {
      a.play().catch((err) => {
        if (token !== this.loadToken) return;
        if (err?.name === "NotAllowedError") this.set({ playing: false, loading: false });
        else if (err?.name !== "AbortError") this.onError("Playback is not possible.");
      });
    } else {
      this.set({ loading: false });
    }
  }

  private onError(message: string) {
    this.errorsInRow++;
    this.set({ error: message, loading: false, playing: false });
    const s = this.state;
    const n = s.order.length;
    // bei Dateien zum nächsten Titel springen, aber nicht endlos im Kreis
    if (s.source?.autoNext && n > 1 && this.errorsInRow < n) {
      const next = nextPosition(s.pos, n, s.source.repeat === "one" ? "all" : s.source.repeat, true);
      if (next >= 0 && next !== s.pos) {
        const token = this.loadToken;
        window.setTimeout(() => {
          if (token !== this.loadToken) return;
          this.set({ pos: next });
          void this.loadCurrent(true);
        }, 1500);
      }
    }
  }

  private onEnded() {
    const s = this.state;
    if (!s.source) return;
    if (this.controller) {
      // gemeinsame Wiedergabe: der Block rechnet aus, was als Nächstes läuft
      this.set({ playing: false });
      if (s.current) this.onTrackEnd?.(s.current.trackId);
      return;
    }
    if (s.current?.kind === "stream") {
      // Stream abgerissen: neu verbinden
      void this.loadCurrent(true);
      return;
    }
    if (!s.source.autoNext && s.source.repeat !== "one") {
      this.set({ playing: false });
      return;
    }
    const next = nextPosition(s.pos, s.order.length, s.source.repeat, false);
    if (next < 0) {
      this.set({ playing: false, currentTime: 0 });
      if (this.audio) this.audio.currentTime = 0;
      return;
    }
    if (next === s.pos && this.audio) {
      this.audio.currentTime = 0;
      this.audio.play().catch(() => undefined);
      return;
    }
    this.set({ pos: next });
    void this.loadCurrent(true);
  }

  play() {
    if (!this.state.current) return;
    const a = this.el();
    if (!a.getAttribute("src") && !this.hls) {
      void this.loadCurrent(true);
      return;
    }
    if (this.state.current.kind === "stream" && this.state.error) {
      void this.loadCurrent(true);
      return;
    }
    a.play().catch(() => undefined);
  }

  pause() {
    this.audio?.pause();
    // Streams nach Pause nicht weiter puffern (spart Datenvolumen)
    if (this.state.current?.kind === "stream" && this.audio) {
      this.stopNowPlaying();
    }
  }

  toggle() {
    if (this.controller) {
      this.controller({ type: "toggle" });
      return;
    }
    if (this.state.playing) this.pause();
    else if (this.state.current?.kind === "stream") void this.loadCurrent(true);
    else this.play();
  }

  /** Titel per Index in der Liste des Blocks abspielen. */
  playIndex(index: number) {
    if (this.controller) {
      this.controller({ type: "playIndex", index });
      return;
    }
    const pos = this.state.order.indexOf(index);
    if (pos < 0) return;
    this.errorsInRow = 0;
    this.set({ pos });
    void this.loadCurrent(true);
  }

  /** Andere Playlist desselben Blocks starten (leer = alle Titel). */
  playList(id: string) {
    if (this.controller) {
      this.controller({ type: "playList", id });
      return;
    }
    const source = this.state.source;
    if (!source || !this.resolveUrl) return;
    const tracks = musicListTracks(id, source.playlists ?? [], source.allTracks ?? source.tracks);
    if (!tracks.length) return;
    this.playSource(
      { ...source, tracks, listId: id, resolveUrl: this.resolveUrl, nowPlaying: this.nowPlayingFn },
      source.shuffle ? Math.floor(Math.random() * tracks.length) : 0,
    );
  }

  next() {
    if (this.controller) {
      this.controller({ type: "next" });
      return;
    }
    const s = this.state;
    if (!s.source) return;
    const n = nextPosition(s.pos, s.order.length, s.source.repeat === "off" ? "all" : s.source.repeat, true);
    if (n < 0) return;
    this.errorsInRow = 0;
    this.set({ pos: n });
    void this.loadCurrent(true);
  }

  prev() {
    if (this.controller) {
      this.controller({ type: "prev" });
      return;
    }
    const s = this.state;
    if (!s.source) return;
    // nach 3 Sekunden springt "zurück" an den Anfang des Titels
    if (this.audio && s.current?.kind === "file" && this.audio.currentTime > 3) {
      this.audio.currentTime = 0;
      return;
    }
    const p = prevPosition(s.pos, s.order.length, s.source.repeat === "off" ? "all" : s.source.repeat);
    if (p < 0) return;
    this.errorsInRow = 0;
    this.set({ pos: p });
    void this.loadCurrent(true);
  }

  seek(sec: number) {
    if (this.controller) {
      this.controller({ type: "seek", sec });
      return;
    }
    if (!this.audio || this.state.current?.kind !== "file") return;
    this.audio.currentTime = Math.max(0, sec);
    this.set({ currentTime: this.audio.currentTime });
  }

  setVolume(v: number) {
    const volume = Math.min(1, Math.max(0, v));
    if (this.audio) {
      this.audio.volume = volume;
      if (volume > 0 && this.audio.muted) this.audio.muted = false;
    }
    write(VOLUME_KEY, String(volume));
    this.set({ volume, muted: volume > 0 ? false : this.state.muted });
  }

  /** Andere Tonausgabe (nur für die gemeinsame Musik im Voice-Chat). */
  setSink(deviceId: string) {
    const a = this.audio as (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }) | null;
    if (a?.setSinkId && (a as any).sinkId !== deviceId) void a.setSinkId(deviceId).catch(() => undefined);
  }

  toggleMute() {
    const muted = !this.state.muted;
    if (this.audio) this.audio.muted = muted;
    this.set({ muted });
  }

  setShuffle(shuffle: boolean) {
    const s = this.state;
    if (!s.source || s.shared) return;
    const n = s.source.tracks.length;
    const curIndex = s.order[s.pos] ?? 0;
    const order = shuffle ? shuffledOrder(n, curIndex) : Array.from({ length: n }, (_, i) => i);
    this.set({ source: { ...s.source, shuffle }, order, pos: order.indexOf(curIndex) });
  }

  setRepeat(repeat: MusicRepeat) {
    const s = this.state;
    if (!s.source) return;
    this.set({ source: { ...s.source, repeat } });
  }

  setCollapsed(collapsed: boolean) {
    write(COLLAPSED_KEY, collapsed ? "1" : "0");
    this.set({ collapsed });
  }

  /**
   * Gemeinsame Wiedergabe ein-/ausschalten. Mit Controller gehen Klicks
   * (auch im Mini-Player) an den Block; `locked` sperrt sie ganz. `onTrackEnd`
   * meldet einen zu Ende gespielten Titel.
   */
  setController(controller: MusicController | null, locked = false, onTrackEnd?: (trackId: string) => void) {
    this.controller = controller;
    this.onTrackEnd = (controller && onTrackEnd) || null;
    this.set({ shared: !!controller, locked: !!controller && locked });
  }

  /** Auf den gemeinsamen Stand bringen: Titel (Index in tracks), Stelle, läuft/pausiert. */
  syncTo(index: number, pos: number, playing: boolean) {
    const s = this.state;
    if (!s.source) return;
    const track = s.source.tracks[index];
    if (!track) return;
    const a = this.el();
    if (s.current?.trackId !== track.trackId || (!a.getAttribute("src") && !this.hls)) {
      const p = s.order.indexOf(index);
      this.set({ pos: p >= 0 ? p : index });
      this.pendingSeek = track.kind === "file" ? pos : null;
      void this.loadCurrent(playing);
      return;
    }
    if (track.kind === "file" && Number.isFinite(a.duration) && Math.abs(a.currentTime - pos) > 2) {
      try {
        a.currentTime = Math.min(pos, Math.max(0, a.duration - 0.25));
      } catch {
        /* egal */
      }
    }
    if (playing && a.paused && !this.state.error) a.play().catch(() => undefined);
    if (!playing && !a.paused) a.pause();
  }

  /** Aktuelle Abspielstelle in Sekunden. */
  position() {
    return this.audio?.currentTime ?? 0;
  }

  /** Alles anhalten und den Mini-Player schließen. */
  stop() {
    this.controller = this.onTrackEnd = null;
    this.loadToken++;
    this.stopNowPlaying();
    this.destroyHls();
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute("src");
      this.audio.load();
    }
    this.currentUrl = null;
    this.set({
      source: null,
      order: [],
      pos: -1,
      current: null,
      playing: false,
      loading: false,
      currentTime: 0,
      duration: 0,
      error: null,
      streamTitle: null,
      shared: false,
      locked: false,
    });
    if (typeof navigator !== "undefined" && (navigator as any).mediaSession) {
      try {
        (navigator as any).mediaSession.metadata = null;
      } catch {
        /* egal */
      }
    }
  }

  /** Block meldet, ob er gerade zu sehen ist (Zähler, ein Block kann mehrfach offen sein). */
  setVisible(id: string, visible: boolean) {
    const n = (this.visible.get(id) ?? 0) + (visible ? 1 : -1);
    if (n > 0) this.visible.set(id, n);
    else this.visible.delete(id);
    this.set({ visibleSources: [...this.visible.keys()] });
  }

  private startNowPlaying(streamUrl: string) {
    this.stopNowPlaying();
    const fn = this.nowPlayingFn;
    if (!fn) return;
    const token = this.loadToken;
    const poll = async () => {
      if (token !== this.loadToken) return;
      try {
        const title = await fn(streamUrl);
        if (token !== this.loadToken) return;
        if ((title || null) !== this.state.streamTitle) {
          this.set({ streamTitle: title || null });
          this.updateMediaMetadata();
        }
      } catch {
        /* kein Titel */
      }
    };
    void poll();
    this.nowPlayingTimer = window.setInterval(() => {
      if (this.state.playing) void poll();
    }, 20_000);
  }

  private stopNowPlaying() {
    if (this.nowPlayingTimer !== null) {
      window.clearInterval(this.nowPlayingTimer);
      this.nowPlayingTimer = null;
    }
  }

  private setupMediaSession() {
    const ms: any = typeof navigator !== "undefined" ? (navigator as any).mediaSession : null;
    if (!ms?.setActionHandler) return;
    const h = (action: string, fn: (d: any) => void) => {
      try {
        ms.setActionHandler(action, fn);
      } catch {
        /* nicht unterstützt */
      }
    };
    h("play", () => this.play());
    h("pause", () => this.pause());
    h("previoustrack", () => this.prev());
    h("nexttrack", () => this.next());
    h("stop", () => this.stop());
    h("seekto", (d) => {
      if (typeof d?.seekTime === "number") this.seek(d.seekTime);
    });
  }

  private updateMediaMetadata() {
    const ms: any = typeof navigator !== "undefined" ? (navigator as any).mediaSession : null;
    const MM: any = typeof window !== "undefined" ? (window as any).MediaMetadata : null;
    const t = this.state.current;
    if (!ms || !MM || !t) return;
    try {
      const cover = musicCoverUrl(this.state.source?.covers, t.trackId);
      const live = t.kind === "stream" ? this.state.streamTitle : null;
      ms.metadata = new MM({
        title: live || t.name || t.fileName || "Musik",
        artist: live ? t.name : t.artist || "",
        album: this.state.source?.title || "LT4-Docs",
        ...(cover ? { artwork: [{ src: new URL(cover, window.location.href).href }] } : {}),
      });
    } catch {
      /* egal */
    }
  }

  /** Nur für Tests */
  get url() {
    return this.currentUrl;
  }
}

export const musicEngine = new MusicEngine();

export function useMusicState(): MusicState {
  return useSyncExternalStore(musicEngine.subscribe, musicEngine.getSnapshot, musicEngine.getSnapshot);
}
