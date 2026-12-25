// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Bildschirm teilen im Voice-Chat. Wer teilt, schickt das Bild nur an Personen, die
// "Ansehen" geklickt haben: Sie melden sich mit { watch: true }, dann folgt ein Angebot.
import { ScreenPeer } from "./call-peer";
import { ICallParticipant, ISignal, PeerState } from "./call-types";

/** sharp = Text und Seiten, smooth = Spiele und Videos */
export type ScreenMode = "sharp" | "smooth";

export interface ScreenState {
  /** ich teile gerade */
  sharing: boolean;
  /** so viele sehen meinen Bildschirm */
  viewers: number;
  /** wessen Bildschirm ich ansehe (userId) */
  watching: string | null;
  screen: MediaStream | null;
  screenLink: PeerState;
}

export const NO_SCREEN: ScreenState = {
  sharing: false,
  viewers: 0,
  watching: null,
  screen: null,
  screenLink: "connecting",
};

/** Upload insgesamt, wird auf alle Zusehenden verteilt. */
const TOTAL_BITRATE = 8_000_000;
const MAX_BITRATE = 4_000_000;
const MIN_BITRATE = 500_000;

interface Host {
  request: (payload: Record<string, unknown>) => Promise<unknown>;
  signal: (to: string, data: ISignal) => void;
  ice: () => RTCConfiguration;
  me: () => ICallParticipant | undefined;
  others: () => ICallParticipant[];
  set: (patch: Partial<ScreenState>) => void;
  /** Teilen von außen beendet (Gruppenleitung) */
  stopped: () => void;
}

export function canShareScreen() {
  return typeof navigator.mediaDevices?.getDisplayMedia === "function";
}

/** Teilt jemand genau diesen Tab, liefe der Ton des Gesprächs als Echo zurück. */
const TAB_ID = Math.random().toString(36).slice(2);
function isThisTab(track: MediaStreamTrack) {
  const handle = (track as any).getCaptureHandle?.();
  return handle?.handle === TAB_ID;
}

export class CallScreen {
  private stream: MediaStream | null = null;
  private viewers = new Map<string, ScreenPeer>();
  private watching: { userId: string; peerId: string; peer: ScreenPeer } | null = null;
  /** Server weiß noch nicht (wieder), dass ich teile */
  private announcing = false;

  constructor(private readonly host: Host) {}

  // --------------------------------------------------------------- Teilen

  /** false = Auswahl abgebrochen */
  async start(mode: ScreenMode): Promise<boolean> {
    try {
      (navigator.mediaDevices as any).setCaptureHandleConfig?.({
        handle: TAB_ID,
        permittedOrigins: [window.location.origin],
      });
    } catch {
      // nur für die Echo-Erkennung nötig
    }
    const smooth = mode === "smooth";
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { max: smooth ? 1920 : 2560 },
          height: { max: smooth ? 1080 : 1440 },
          frameRate: { ideal: smooth ? 30 : 15, max: smooth ? 30 : 15 },
        },
        audio: true,
        // Ton des ganzen Computers enthielte die Stimmen der anderen
        systemAudio: "exclude",
        selfBrowserSurface: "include",
        surfaceSwitching: "include",
      } as DisplayMediaStreamOptions);
    } catch (err) {
      if ((err as DOMException)?.name === "NotAllowedError") return false;
      throw err;
    }
    const video = stream.getVideoTracks()[0];
    video.contentHint = smooth ? "motion" : "detail";
    if (isThisTab(video)) {
      for (const t of stream.getAudioTracks()) {
        t.stop();
        stream.removeTrack(t);
      }
    }
    if (!this.host.me()) {
      // Während der Auswahl aufgelegt
      stream.getTracks().forEach((t) => t.stop());
      return false;
    }
    this.stop();
    this.stream = stream;
    video.onended = () => this.stop();
    try {
      await this.announce();
    } catch (err) {
      this.end();
      throw err;
    }
    this.host.set({ sharing: true });
    return true;
  }

  private async announce() {
    this.announcing = true;
    try {
      await this.host.request({ op: "screen", on: true });
    } finally {
      this.announcing = false;
    }
  }

  stop() {
    if (!this.stream) return;
    this.end();
    this.host.request({ op: "screen", on: false }).catch(() => undefined);
  }

  private end() {
    this.stream?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    this.stream = null;
    this.viewers.forEach((v) => v.close());
    this.viewers.clear();
    this.host.set({ sharing: false, viewers: 0 });
  }

  private viewersChanged() {
    const n = this.viewers.size;
    this.host.set({ viewers: n });
    const rate = Math.min(MAX_BITRATE, Math.max(MIN_BITRATE, TOTAL_BITRATE / Math.max(1, n)));
    this.viewers.forEach((v) => v.setBitrate(rate));
  }

  private dropViewer(id: string) {
    this.viewers.get(id)?.close();
    if (this.viewers.delete(id)) this.viewersChanged();
  }

  // -------------------------------------------------------------- Ansehen

  watch(userId: string) {
    const sharer = this.host.others().find((p) => p.userId === userId && p.screen);
    if (!sharer) return;
    this.watching?.peer.close();
    const { peerId } = sharer;
    const peer = new ScreenPeer(this.host.ice(), null, {
      signal: (data) => this.host.signal(peerId, { ...data, screen: true }),
      state: (screenLink) => this.host.set({ screenLink }),
      stream: (screen) => this.host.set({ screen }),
    });
    this.watching = { userId, peerId, peer };
    this.host.set({ watching: userId, screen: null, screenLink: "connecting" });
    this.host.signal(peerId, { screen: true, watch: true });
  }

  unwatch() {
    if (!this.watching) return;
    const { peerId, peer } = this.watching;
    this.watching = null;
    peer.close();
    this.host.set({ watching: null, screen: null });
    if (this.host.others().some((p) => p.peerId === peerId)) {
      this.host.signal(peerId, { screen: true, watch: false });
    }
  }

  // ----------------------------------------------------------- Vermittlung

  receive(from: string, data: ISignal) {
    if (data.watch === false) this.dropViewer(from);
    else if (data.watch) {
      if (!this.stream) return;
      this.viewers.get(from)?.close();
      const peer = new ScreenPeer(this.host.ice(), this.stream, {
        signal: (d) => this.host.signal(from, { ...d, screen: true }),
        state: (s) => {
          if (s === "connected") this.viewersChanged();
          if (s === "failed") this.dropViewer(from);
        },
      });
      this.viewers.set(from, peer);
      this.viewersChanged();
    } else if (this.watching?.peerId === from) this.watching.peer.receive(data);
    else this.viewers.get(from)?.receive(data);
  }

  /** Neuer Stand vom Server: wer ist noch da, wer teilt? */
  sync() {
    const others = this.host.others();
    for (const id of [...this.viewers.keys()]) {
      if (!others.some((p) => p.peerId === id)) this.dropViewer(id);
    }
    if (this.stream && !this.announcing && this.host.me()?.screen === false) {
      this.end();
      this.host.stopped();
    }
    if (!this.watching) return;
    const sharer = others.find((p) => p.userId === this.watching!.userId);
    if (!sharer?.screen) {
      // Kurz weg und gleich wieder da? Dann läuft das Fenster weiter (peerId wechselt)
      if (!sharer?.lost) this.unwatch();
    } else if (sharer.peerId !== this.watching.peerId) this.watch(sharer.userId);
  }

  /** Nach einem Verbindungsabriss mit neuem Platz im selben Raum. */
  async resume() {
    const watched = this.watching?.userId;
    this.viewers.forEach((v) => v.close());
    this.viewers.clear();
    if (watched) {
      this.watch(watched);
      this.sync();
    }
    if (!this.stream) return;
    this.viewersChanged();
    await this.announce().catch(() => {
      this.end();
      this.host.stopped();
    });
  }

  reset() {
    this.end();
    this.watching?.peer.close();
    this.watching = null;
    this.host.set({ ...NO_SCREEN });
  }
}
