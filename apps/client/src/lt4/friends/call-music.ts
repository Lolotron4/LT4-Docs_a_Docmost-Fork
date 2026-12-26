// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Zusammen Musik hören: Der Server gibt Titel und Stelle vor, abgespielt wird über den
// normalen Musik-Player (musicEngine). Damit gibt es Mini-Player und eigene Lautstärke
// von selbst, und Bedienen wirkt für alle.
import type { MusicTrack } from "@docmost/editor-ext";
import { getFileUrl } from "@/lib/config.ts";
import { musicEngine, type MusicSource } from "../music/music-engine";
import { setCallMusicPlay } from "../music/music-call-bridge";
import { streamNowPlaying } from "../music/music-api";
import { ICallMusic } from "./call-types";

const SYNC_MS = 2000;

interface Host {
  request: (payload: Record<string, unknown>) => Promise<unknown>;
  error: (err: unknown) => void;
  set: (patch: { music?: ICallMusic | null; hearing?: boolean }) => void;
}

export class CallMusicClient {
  private id: string | null = null;
  private title = "";
  private music: ICallMusic | null = null;
  private receivedAt = 0;
  private hearing = true;
  private silent = false;
  private mutedByUs = false;
  /** Quelle wird gerade gewechselt */
  private starting = false;
  private sink = "";
  private timer: number | undefined;
  private unsubscribe: (() => void) | null = null;

  constructor(private readonly host: Host) {}

  /** Gespräch begonnen bzw. Raum gewechselt. */
  open(callId: string, title: string, enabled: boolean, music: ICallMusic | null) {
    const id = `call:${callId}`;
    if (this.id !== id) {
      this.close();
      this.hearing = true;
    }
    this.id = id;
    this.title = title;
    this.unsubscribe ??= musicEngine.subscribe(this.onPlayer);
    window.clearInterval(this.timer);
    this.timer = window.setInterval(() => this.sync(), SYNC_MS);
    setCallMusicPlay(enabled ? this.playBlock : null);
    this.apply(music);
  }

  close() {
    window.clearInterval(this.timer);
    this.unsubscribe?.();
    this.unsubscribe = null;
    setCallMusicPlay(null);
    this.stopPlayer();
    this.id = null;
    this.music = null;
    this.host.set({ music: null });
  }

  apply(music: ICallMusic | null) {
    const first = !this.music && !!music;
    this.music = music;
    this.receivedAt = performance.now();
    // Wer gerade selbst etwas hört, wird nicht unterbrochen
    const busy = musicEngine.state.playing && !this.mine;
    if (first && busy) this.hearing = false;
    this.host.set({ music, hearing: this.hearing });
    if (!music) this.stopPlayer();
    else this.sync();
  }

  private get mine() {
    return musicEngine.isSource(this.id);
  }

  private source(music: ICallMusic): MusicSource {
    return {
      id: this.id!,
      title: this.title,
      tracks: music.tracks.map((t) => ({ ...t, mime: "", size: 0 })),
      shuffle: false,
      repeat: "off",
      autoNext: false,
      resolveUrl: async (t) => (t.kind === "stream" ? t.src : getFileUrl(`/api/lt4-friends/call-music/${t.trackId}`)),
      nowPlaying: streamNowPlaying,
    };
  }

  private sync() {
    const m = this.music;
    if (!m || !this.hearing) return;
    const track = m.tracks[m.index];
    let pos = m.pos + (m.playing ? (performance.now() - this.receivedAt) / 1000 : 0);
    if (!this.mine) {
      this.starting = true;
      musicEngine.stop();
      musicEngine.playSource(this.source(m), m.index);
      this.starting = false;
      musicEngine.setController(
        (a) => {
          const now = this.music;
          if (!now) return;
          if (a.type === "toggle") this.send({ action: now.playing ? "pause" : "play" });
          else if (a.type === "seek") this.send({ action: "seek", sec: a.sec });
          else if (a.type === "playIndex") this.send({ action: "play", trackId: now.tracks[a.index]?.trackId });
          else if (a.type !== "playList") this.send({ action: a.type }); // im Gespräch gibt es keine Playlisten
        },
        false,
        (trackId) => this.host.request({ op: "music", action: "ended", trackId }).catch(() => undefined),
      );
      this.applySink();
      this.applySilence();
    } else {
      const known = musicEngine.state.source?.tracks ?? [];
      if (known.length !== m.tracks.length || known.some((t, i) => t.trackId !== m.tracks[i].trackId)) {
        musicEngine.updateSource(this.source(m));
      }
      const { duration, current } = musicEngine.state;
      if (current?.trackId === track.trackId && track.kind === "file" && duration > 0 && pos >= duration) {
        // Fertig, der nächste Titel kommt gleich vom Server; nicht noch einmal anspielen
        if (m.playing) return;
        pos = duration;
      }
    }
    musicEngine.syncTo(m.index, pos, m.playing);
  }

  /** Mini-Player geschlossen oder andere Musik gestartet: dann nicht mehr mithören. */
  private onPlayer = () => {
    if (this.starting || !this.music || !this.hearing || this.mine) return;
    this.hearing = false;
    this.restore();
    this.host.set({ hearing: false });
  };

  setHearing(hearing: boolean) {
    this.hearing = hearing;
    this.host.set({ hearing });
    if (hearing) this.sync();
    else this.stopPlayer();
  }

  private stopPlayer() {
    const { mine } = this;
    this.restore();
    if (!mine) return;
    // onPlayer soll das nicht für einen Klick halten
    const { hearing } = this;
    this.hearing = false;
    musicEngine.stop();
    this.hearing = hearing;
  }

  private restore() {
    if (this.mutedByUs && musicEngine.state.muted) musicEngine.toggleMute();
    this.mutedByUs = false;
    musicEngine.setSink("");
  }

  /** "Ton aus" gilt auch für die Musik. */
  setSilent(silent: boolean) {
    this.silent = silent;
    this.applySilence();
  }

  private applySilence() {
    if (!this.mine) return;
    if (this.silent && !musicEngine.state.muted) {
      musicEngine.toggleMute();
      this.mutedByUs = true;
    } else if (!this.silent && this.mutedByUs) {
      if (musicEngine.state.muted) musicEngine.toggleMute();
      this.mutedByUs = false;
    }
  }

  setSink(sink: string) {
    this.sink = sink;
    this.applySink();
  }

  private applySink() {
    if (this.mine) musicEngine.setSink(this.sink);
  }

  /** Titel aus einem Musik-Block sofort für alle. */
  private playBlock = (tracks: MusicTrack[]) => {
    this.hearing = true;
    this.host.set({ hearing: true });
    this.add(tracks, true);
  };

  add(
    tracks: Pick<MusicTrack, "kind" | "src" | "attachmentId" | "name" | "artist" | "durationSec">[],
    now = false,
  ) {
    const list = tracks.map(({ kind, src, attachmentId, name, artist, durationSec }) => ({
      kind,
      src,
      attachmentId,
      name,
      artist,
      durationSec,
    }));
    this.send({ action: "add", tracks: list, now });
  }

  send(cmd: Record<string, unknown>) {
    this.host.request({ op: "music", ...cmd }).catch(this.host.error);
  }
}
