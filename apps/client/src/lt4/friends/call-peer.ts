// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Eine WebRTC-Verbindung zu einer anderen Person im Voice-Chat.
//
// Wer dazukommt, ruft alle an, die schon da sind ("caller"). Nur diese Seite
// schickt Angebote, auch bei Neustarts; dadurch kreuzen sich nie zwei Angebote.
import { ISignal, PeerState } from "./call-types";

const MAX_RESTARTS = 4;
/** Kurze Aussetzer heilen von selbst, erst danach wird neu verhandelt. */
const DISCONNECT_GRACE_MS = 4000;
const CONNECT_TIMEOUT_MS = 15_000;

export class CallPeer {
  readonly audio = new Audio();
  stream: MediaStream | null = null;
  private pc: RTCPeerConnection;
  private pending: RTCIceCandidateInit[] = [];
  private restarts = 0;
  private timer: number | undefined;
  private closed = false;
  /** Signale nacheinander abarbeiten */
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly caller: boolean,
    config: RTCConfiguration,
    private track: MediaStreamTrack | null,
    private readonly on: {
      signal: (data: ISignal) => void;
      state: (state: PeerState) => void;
      stream: (stream: MediaStream) => void;
    },
  ) {
    this.audio.autoplay = true;
    this.pc = new RTCPeerConnection(config);
    this.pc.onicecandidate = (e) => {
      if (e.candidate) this.on.signal({ candidate: e.candidate.toJSON() });
    };
    this.pc.ontrack = (e) => {
      this.stream = new MediaStream([e.track]);
      this.audio.srcObject = this.stream;
      this.on.stream(this.stream);
    };
    this.pc.onconnectionstatechange = () => this.onState();
    if (caller) {
      const t = this.pc.addTransceiver("audio", { direction: "sendrecv" });
      void t.sender.replaceTrack(track);
      this.run(() => this.offer(false));
    }
    this.watch(CONNECT_TIMEOUT_MS);
  }

  private run(job: () => Promise<void>) {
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
          const t = this.pc.getTransceivers()[0];
          if (t) {
            t.direction = "sendrecv";
            await t.sender.replaceTrack(this.track);
          }
          await this.pc.setLocalDescription(await this.pc.createAnswer());
          this.on.signal({ description: this.pc.localDescription!.toJSON() });
        }
      } else if (data.candidate) {
        if (!this.pc.remoteDescription) this.pending.push(data.candidate);
        else await this.pc.addIceCandidate(data.candidate).catch(() => undefined);
      }
    });
  }

  /** Anderes Mikrofon, ohne neu zu verbinden. */
  setTrack(track: MediaStreamTrack | null) {
    this.track = track;
    this.run(async () => {
      await this.pc.getTransceivers()[0]?.sender.replaceTrack(track);
    });
  }

  close() {
    this.closed = true;
    window.clearTimeout(this.timer);
    this.pc.onicecandidate = this.pc.ontrack = this.pc.onconnectionstatechange = null;
    this.pc.close();
    this.audio.pause();
    this.audio.srcObject = null;
  }
}
