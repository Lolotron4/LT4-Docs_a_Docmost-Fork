// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// WebRTC-Verbindungen zu einer anderen Person im Voice-Chat: CallPeer für den Ton,
// ScreenPeer für einen geteilten Bildschirm (eigene Verbindung, damit das Bild den
// Ton nie stört und nur bekommt, wer es ansieht).
//
// Beim Ton: Wer dazukommt, ruft alle an, die schon da sind ("caller"). Nur diese Seite
// schickt Angebote, auch bei Neustarts; dadurch kreuzen sich nie zwei Angebote.
import { ISignal, PeerState } from "./call-types";

const MAX_RESTARTS = 4;
/** Kurze Aussetzer heilen von selbst, erst danach wird neu verhandelt. */
const DISCONNECT_GRACE_MS = 4000;
const CONNECT_TIMEOUT_MS = 15_000;

interface LinkEvents {
  signal: (data: ISignal) => void;
  state: (state: PeerState) => void;
}

abstract class PeerLink {
  protected pc: RTCPeerConnection;
  private pending: RTCIceCandidateInit[] = [];
  private restarts = 0;
  private timer: number | undefined;
  protected closed = false;
  /** Signale nacheinander abarbeiten */
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly caller: boolean,
    config: RTCConfiguration,
    protected readonly on: LinkEvents,
  ) {
    this.pc = new RTCPeerConnection(config);
    this.pc.onicecandidate = (e) => {
      if (e.candidate) this.on.signal({ candidate: e.candidate.toJSON() });
    };
    this.pc.onconnectionstatechange = () => this.onState();
    this.watch(CONNECT_TIMEOUT_MS);
  }

  /** Vor jeder Antwort auf ein Angebot: eigene Spuren einsetzen. */
  protected async beforeAnswer() {}

  /** Als anrufende Seite, sobald die eigenen Spuren angelegt sind. */
  protected start() {
    this.run(() => this.offer(false));
  }

  protected run(job: () => Promise<void>) {
    this.queue = this.queue.then(async () => {
      if (this.closed) return;
      try {
        await job();
      } catch (err) {
        if (!this.closed) console.warn("[lt4-call]", err);
      }
    });
  }

  private async offer(iceRestart: boolean) {
    await this.pc.setLocalDescription(await this.pc.createOffer({ iceRestart }));
    this.on.signal({ description: this.pc.localDescription!.toJSON() });
  }

  private onState() {
    const s = this.pc.connectionState;
    if (s === "connected") {
      this.restarts = 0;
      window.clearTimeout(this.timer);
      this.on.state("connected");
    } else if (s === "disconnected") {
      this.on.state("connecting");
      this.watch(DISCONNECT_GRACE_MS);
    } else if (s === "failed") {
      this.watch(0);
    }
  }

  /** Nach der Frist noch nicht verbunden? Dann neu verhandeln, irgendwann aufgeben. */
  private watch(ms: number) {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      if (this.closed || this.pc.connectionState === "connected") return;
      if (this.restarts >= MAX_RESTARTS) {
        this.on.state("failed");
        return;
      }
      this.restarts += 1;
      this.on.state("connecting");
      if (this.caller) this.run(() => this.offer(true));
      this.watch(CONNECT_TIMEOUT_MS);
    }, ms);
  }

  receive(data: ISignal) {
    this.run(async () => {
      if (data.description) {
        await this.pc.setRemoteDescription(data.description);
        for (const c of this.pending.splice(0)) await this.pc.addIceCandidate(c).catch(() => undefined);
        if (data.description.type === "offer") {
          await this.beforeAnswer();
          await this.pc.setLocalDescription(await this.pc.createAnswer());
          this.on.signal({ description: this.pc.localDescription!.toJSON() });
        }
      } else if (data.candidate) {
        if (!this.pc.remoteDescription) this.pending.push(data.candidate);
        else await this.pc.addIceCandidate(data.candidate).catch(() => undefined);
      }
    });
  }

  close() {
    this.closed = true;
    window.clearTimeout(this.timer);
    this.pc.onicecandidate = this.pc.ontrack = this.pc.onconnectionstatechange = null;
    this.pc.close();
  }
}

export class CallPeer extends PeerLink {
  readonly audio = new Audio();

  constructor(
    caller: boolean,
    config: RTCConfiguration,
    private track: MediaStreamTrack | null,
    on: LinkEvents & { stream: (stream: MediaStream) => void },
  ) {
    super(caller, config, on);
    this.audio.autoplay = true;
    this.pc.ontrack = (e) => {
      const stream = new MediaStream([e.track]);
      this.audio.srcObject = stream;
      on.stream(stream);
    };
    if (caller) {
      const t = this.pc.addTransceiver("audio", { direction: "sendrecv" });
      void t.sender.replaceTrack(track);
      this.start();
    }
  }

  protected async beforeAnswer() {
    const t = this.pc.getTransceivers()[0];
    if (!t) return;
    t.direction = "sendrecv";
    await t.sender.replaceTrack(this.track);
  }

  /** Anderes Mikrofon, ohne neu zu verbinden. */
  setTrack(track: MediaStreamTrack | null) {
    this.track = track;
    this.run(async () => {
      await this.pc.getTransceivers()[0]?.sender.replaceTrack(track);
    });
  }

  close() {
    super.close();
    this.audio.pause();
    this.audio.srcObject = null;
  }
}

/** Geteilter Bildschirm: wer teilt, ruft an; wer zusieht, empfängt nur. */
export class ScreenPeer extends PeerLink {
  constructor(
    config: RTCConfiguration,
    /** null = zusehen */
    source: MediaStream | null,
    on: LinkEvents & { stream?: (stream: MediaStream) => void },
  ) {
    super(!!source, config, on);
    if (source) {
      for (const track of source.getTracks()) {
        this.pc.addTransceiver(track, { direction: "sendonly", streams: [source] });
      }
      this.start();
    } else {
      this.pc.ontrack = (e) => on.stream?.(e.streams[0] ?? new MediaStream([e.track]));
    }
  }

  setBitrate(maxBitrate: number) {
    this.run(async () => {
      const sender = this.pc.getSenders().find((s) => s.track?.kind === "video");
      const params = sender?.getParameters();
      if (!sender || !params?.encodings?.length) return;
      params.encodings[0].maxBitrate = maxBitrate;
      await sender.setParameters(params);
    });
  }
}
