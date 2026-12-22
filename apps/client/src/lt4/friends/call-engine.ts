// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Voice-Chat im Browser: hält Mikrofon, Verbindungen und Zustand außerhalb von
// React, damit ein Gespräch beim Seitenwechsel weiterläuft.
import { useSyncExternalStore } from "react";
import type { Socket } from "socket.io-client";
import api from "@/lib/api-client";
import { CallPeer } from "./call-peer";
import { playJoin, playLeave, SpeechMeter, startDialTone, startRingtone } from "./call-audio";
import { CallEvent, ICall, IRing, JoinReply, LeftReason, PeerState } from "./call-types";

const EVENT = "lt4:call";
const PREFS_KEY = "lt4-call-prefs";
/** So lange ohne Server-Verbindung, dann endet das Gespräch auch hier. */
const OFFLINE_LIMIT_MS = 20_000;

/** Mit wem bzw. in welcher Gruppe gesprochen wird (Anzeige und Rücksprung in den Chat). */
export interface CallTarget {
  conversationId: string;
  kind: "direct" | "group";
  name: string | null;
  avatarUrl: string | null;
  otherUserId: string | null;
}

export type CallNotice =
  | LeftReason
  | "insecure"
  | "noMicrophone"
  | "microphoneDenied"
  | { error: string };

interface Prefs {
  micId: string;
  speakerId: string;
  /** Lautstärke pro Person, 0–1 */
  volumes: Record<string, number>;
}

export interface CallState {
  phase: "idle" | "joining" | "active";
  target: CallTarget | null;
  myPeerId: string | null;
  call: ICall | null;
  muted: boolean;
  deafened: boolean;
  /** ohne Mikrofon dabei, nur zuhören */
  listenOnly: boolean;
  /** Verbindung zum Server gerade weg */
  offline: boolean;
  speaking: string[];
  peers: Record<string, PeerState>;
  ring: IRing | null;
  /** laufende Voice-Chats in eigenen Unterhaltungen */
  calls: Record<string, ICall>;
  prefs: Prefs;
}

function loadPrefs(): Prefs {
  const empty: Prefs = { micId: "", speakerId: "", volumes: {} };
  try {
    return { ...empty, ...JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") };
  } catch {
    return empty;
  }
}

const IDLE = {
  phase: "idle",
  target: null,
  myPeerId: null,
  call: null,
  muted: false,
  deafened: false,
  listenOnly: false,
  offline: false,
  speaking: [],
  peers: {},
} satisfies Partial<CallState>;

class CallEngine {
  private state: CallState = { ...IDLE, ring: null, calls: {}, prefs: loadPrefs() };
  private listeners = new Set<() => void>();
  private noticeListeners = new Set<(n: CallNotice) => void>();
  private socket: Socket | null = null;
  private peers = new Map<string, CallPeer>();
  private ice: RTCConfiguration = {};
  private mic: MediaStream | null = null;
  private meter = new SpeechMeter((speaking) => this.set({ speaking }));
  private stopRing: (() => void) | null = null;
  private stopDial: (() => void) | null = null;
  private offlineTimer: number | undefined;
  /** zählt bei jedem Start/Ende hoch: veraltete asynchrone Schritte brechen ab */
  private run = 0;

  // ------------------------------------------------------------- Zustand

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  getState = () => this.state;
  onNotice(fn: (n: CallNotice) => void) {
    this.noticeListeners.add(fn);
    return () => void this.noticeListeners.delete(fn);
  }
  private notice(n: CallNotice) {
    this.noticeListeners.forEach((fn) => fn(n));
  }
  private set(patch: Partial<CallState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  }

  // ---------------------------------------------------------- Verbindung

  attach(socket: Socket) {
    this.socket = socket;
    const onConnect = () => {
      window.clearTimeout(this.offlineTimer);
      this.set({ offline: false });
      void this.refresh();
      if (this.state.phase === "active") void this.rejoin();
    };
    const onDisconnect = () => this.startOfflineTimer();
    socket.on(EVENT, this.onEvent);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    if (socket.connected) onConnect();
    return () => {
      socket.off(EVENT, this.onEvent);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      if (this.socket === socket) this.socket = null;
      this.setRing(null);
      this.startOfflineTimer();
    };
  }

  private startOfflineTimer() {
    window.clearTimeout(this.offlineTimer);
    if (this.state.phase === "idle") return;
    this.set({ offline: true });
    this.offlineTimer = window.setTimeout(() => this.finish("ended"), OFFLINE_LIMIT_MS);
  }

  private async request<T = object>(payload: Record<string, unknown>): Promise<T> {
    if (!this.socket?.connected) throw new Error("Connection lost");
    const res = await this.socket.timeout(10_000).emitWithAck(EVENT, payload);
    if (!res?.ok) throw new Error(res?.error ?? "Something went wrong");
    return res as T;
  }

  /** Laufende Voice-Chats laden (Seite neu geladen, Verbindung war weg). */
  private async refresh() {
    try {
      const { data } = await api.post<{ items: ICall[]; ring: IRing | null }>(
        "/lt4-friends/call/active",
      );
      this.set({ calls: Object.fromEntries(data.items.map((c) => [c.conversationId, c])) });
      this.setRing(data.ring);
    } catch {
      // Freunde und Chat nicht erlaubt oder kein Netz: dann eben ohne Anzeige
    }
  }

  private onEvent = (e: CallEvent) => {
    switch (e.type) {
      case "ring":
        this.setRing(e.ring);
        break;
      case "ringEnd":
        if (this.state.ring?.callId === e.callId) this.setRing(null);
        break;
      case "call":
        this.onCall(e.conversationId, e.callId, e.call);
        break;
      case "left":
        if (this.state.call?.id === e.callId) this.finish(e.reason);
        break;
      case "signal":
        if (this.state.call?.id !== e.callId) break;
        // Nur ein Angebot öffnet eine neue Verbindung, Nachzügler von früher nicht
        if (e.data.description?.type === "offer") this.peer(e.from, false).receive(e.data);
        else this.peers.get(e.from)?.receive(e.data);
        break;
    }
  };

  private onCall(conversationId: string, callId: string, call: ICall | null) {
    const known = this.state.calls[conversationId];
    const calls = { ...this.state.calls };
    if (call) calls[conversationId] = call;
    else if (!known || known.id === callId) delete calls[conversationId];
    this.set({ calls });
    if (!call || this.state.call?.id !== call.id || this.state.phase !== "active") return;

    const before = new Set(this.state.call.participants.map((p) => p.userId));
    const after = new Set(call.participants.map((p) => p.userId));
    if ([...after].some((id) => !before.has(id))) playJoin();
    else if ([...before].some((id) => !after.has(id))) playLeave();
    this.set({ call });
    const ids = new Set(call.participants.map((p) => p.peerId));
    for (const id of [...this.peers.keys()]) if (!ids.has(id)) this.dropPeer(id);
    this.applyVolumes();
    this.updateDialTone();
  }

  // -------------------------------------------------------------- Töne

  private setRing(ring: IRing | null) {
    if (ring?.callId === this.state.ring?.callId) return;
    this.stopRing?.();
    this.stopRing = null;
    // Gruppen melden sich nur sichtbar; im Gespräch stört der Klingelton
    if (ring?.kind === "direct" && this.state.phase === "idle") this.stopRing = startRingtone();
    this.set({ ring });
  }

  private updateDialTone() {
    const { call, phase } = this.state;
    const waiting = phase === "active" && call?.kind === "direct" && !call.connectedAt;
    if (waiting && !this.stopDial) this.stopDial = startDialTone();
    if (!waiting) {
      this.stopDial?.();
      this.stopDial = null;
    }
  }

  // ----------------------------------------------------------- Mikrofon

  private async openMic(deviceId: string): Promise<MediaStream | "none" | "denied"> {
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: deviceId ? { ...audio, deviceId: { exact: deviceId } } : audio,
      });
    } catch (err) {
      const name = (err as DOMException)?.name;
      // Gespeichertes Gerät nicht mehr da: Standardmikrofon
      if (deviceId && (name === "OverconstrainedError" || name === "NotFoundError")) {
        return this.openMic("");
      }
      return name === "NotAllowedError" ? "denied" : "none";
    }
  }

  private useMic(stream: MediaStream | null) {
    this.mic?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    this.mic = stream;
    this.meter.remove("me");
    const track = stream?.getAudioTracks()[0] ?? null;
    if (track) {
      track.enabled = !this.state.muted;
      // Headset abgezogen: mit dem Standardmikrofon weiter
      track.onended = () => void this.setMic("");
      this.meter.add("me", stream!);
    }
    this.peers.forEach((p) => p.setTrack(track));
  }

  async setMic(micId: string) {
    this.savePrefs({ micId });
    if (this.state.phase === "idle") return;
    const run = this.run;
    const res = await this.openMic(micId);
    if (run !== this.run) {
      if (typeof res !== "string") res.getTracks().forEach((t) => t.stop());
      return;
    }
    const ok = typeof res !== "string";
    this.useMic(ok ? res : null);
    if (!ok) this.notice(res === "denied" ? "microphoneDenied" : "noMicrophone");
    this.set({ listenOnly: !ok });
    if (!ok) this.setMuted(true);
  }

  private savePrefs(patch: Partial<Prefs>) {
    const prefs = { ...this.state.prefs, ...patch };
    this.set({ prefs });
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Speicher voll oder gesperrt: gilt dann nur bis zum Neuladen
    }
  }

  // --------------------------------------------------- Beitreten und Auflegen

  /** Anrufen bzw. Voice-Chat starten; existingOnly = nur annehmen/beitreten. */
  async join(target: CallTarget, existingOnly = false) {
    if (this.state.phase !== "idle") {
      if (this.state.target?.conversationId === target.conversationId) return;
      this.leave();
    }
    this.setRing(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === "undefined") {
      this.notice("insecure");
      return;
    }
    const run = ++this.run;
    this.set({ ...IDLE, phase: "joining", target });
    const mic = await this.openMic(this.state.prefs.micId);
    if (run !== this.run) {
      if (typeof mic !== "string") mic.getTracks().forEach((t) => t.stop());
      return;
    }
    if (typeof mic === "string") {
      this.notice(mic === "denied" ? "microphoneDenied" : "noMicrophone");
      this.set({ listenOnly: true, muted: true });
    } else {
      this.useMic(mic);
    }
    try {
      await this.enter(run, target.conversationId, existingOnly);
      if (run === this.run) playJoin();
    } catch (err) {
      if (run !== this.run) return;
      this.finish(null);
      this.notice({ error: (err as Error).message });
    }
  }

  private async enter(run: number, conversationId: string, existingOnly: boolean) {
    const { muted, deafened } = this.state;
    const res = await this.request<JoinReply>({
      op: "join",
      conversationId,
      existingOnly,
      muted,
      deafened,
    });
    if (run !== this.run) {
      // Inzwischen aufgelegt oder anderswo beigetreten
      if (this.state.phase === "idle") this.request({ op: "leave" }).catch(() => undefined);
      return;
    }
    this.ice = res.ice;
    this.set({
      phase: "active",
      myPeerId: res.peerId,
      call: res.call,
      calls: { ...this.state.calls, [conversationId]: res.call },
    });
    // Während des Wartens stumm geschaltet? Der Server kennt nur den alten Stand.
    if (this.state.muted !== muted || this.state.deafened !== deafened) this.sendState();
    for (const p of res.call.participants) if (p.peerId !== res.peerId) this.peer(p.peerId, true);
    this.updateDialTone();
  }

  /** Nach einem Abriss: neuer Platz, alle Verbindungen neu aufbauen. */
  private async rejoin() {
    const { target } = this.state;
    if (!target) return;
    const run = ++this.run;
    for (const id of [...this.peers.keys()]) this.dropPeer(id);
    try {
      await this.enter(run, target.conversationId, true);
    } catch {
      if (run === this.run) this.finish("ended");
    }
  }

  leave() {
    if (this.state.phase === "idle") return;
    if (this.socket?.connected) this.socket.emit(EVENT, { op: "leave" });
    this.finish(null);
  }

  private finish(reason: LeftReason | null) {
    if (this.state.phase === "idle") return;
    this.run += 1;
    window.clearTimeout(this.offlineTimer);
    for (const id of [...this.peers.keys()]) this.dropPeer(id);
    this.useMic(null);
    this.meter.stop();
    this.set({ ...IDLE });
    this.updateDialTone();
    playLeave();
    if (reason) this.notice(reason);
  }

  accept() {
    const { ring } = this.state;
    if (!ring) return;
    const direct = ring.kind === "direct";
    void this.join(
      {
        conversationId: ring.conversationId,
        kind: ring.kind,
        name: direct ? ring.caller.name : ring.name,
        avatarUrl: direct ? ring.caller.avatarUrl : null,
        otherUserId: direct ? ring.caller.id : null,
      },
      true,
    );
  }

  decline() {
    const { ring } = this.state;
    if (!ring) return;
    this.setRing(null);
    this.request({ op: "decline", conversationId: ring.conversationId }).catch(() => undefined);
  }

  // ------------------------------------------------------------- Personen

  private peer(id: string, caller: boolean): CallPeer {
    const existing = this.peers.get(id);
    if (existing) return existing;
    const peer: CallPeer = new CallPeer(caller, this.ice, this.mic?.getAudioTracks()[0] ?? null, {
      signal: (data) => {
        this.request({ op: "signal", to: id, data }).catch(() => undefined);
      },
      state: (s) => this.set({ peers: { ...this.state.peers, [id]: s } }),
      stream: (stream) => {
        this.meter.add(id, stream);
        this.applyVolumes();
        this.play(peer.audio);
      },
    });
    this.peers.set(id, peer);
    this.set({ peers: { ...this.state.peers, [id]: "connecting" } });
    if (this.state.prefs.speakerId) this.applySpeaker(peer.audio);
    this.applyVolumes();
    return peer;
  }

  private play(audio: HTMLAudioElement) {
    audio.play().catch((err: DOMException) => {
      // Browser verlangt erst einen Klick auf die Seite
      if (err?.name !== "NotAllowedError") return;
      document.addEventListener("click", () => void audio.play().catch(() => undefined), {
        once: true,
      });
    });
  }

  private dropPeer(id: string) {
    this.peers.get(id)?.close();
    this.peers.delete(id);
    this.meter.remove(id);
    const { [id]: _gone, ...peers } = this.state.peers;
    this.set({ peers });
  }

  // ------------------------------------------------------------ Regler

  private sendState() {
    const { muted, deafened } = this.state;
    this.request({ op: "state", muted, deafened }).catch(() => undefined);
  }

  setMuted(muted: boolean) {
    // Ohne Mikrofon: beim Einschalten noch einmal danach fragen
    if (!muted && this.state.listenOnly) {
      this.set({ muted: false, deafened: false });
      this.applyVolumes();
      void this.setMic(this.state.prefs.micId).then(() => this.sendState());
      return;
    }
    // Wer wieder spricht, will auch wieder hören
    const deafened = muted ? this.state.deafened : false;
    this.set({ muted, deafened });
    this.mic?.getAudioTracks().forEach((t) => (t.enabled = !muted));
    this.applyVolumes();
    if (this.state.phase === "active") this.sendState();
  }

  /** Ton aus: nichts hören und nicht sprechen. */
  setDeafened(deafened: boolean) {
    const muted = deafened || this.state.listenOnly;
    this.set({ muted, deafened });
    this.mic?.getAudioTracks().forEach((t) => (t.enabled = !muted));
    this.applyVolumes();
    if (this.state.phase === "active") this.sendState();
  }

  setVolume(userId: string, volume: number) {
    this.savePrefs({ volumes: { ...this.state.prefs.volumes, [userId]: volume } });
    this.applyVolumes();
  }

  private applyVolumes() {
    for (const [id, peer] of this.peers) {
      const userId = this.state.call?.participants.find((p) => p.peerId === id)?.userId;
      peer.audio.volume = (userId ? this.state.prefs.volumes[userId] : undefined) ?? 1;
      peer.audio.muted = this.state.deafened;
    }
  }

  get canPickSpeaker() {
    return "setSinkId" in HTMLMediaElement.prototype;
  }

  private applySpeaker(audio: HTMLAudioElement) {
    if (this.canPickSpeaker) {
      void audio.setSinkId(this.state.prefs.speakerId).catch(() => undefined);
    }
  }

  setSpeaker(speakerId: string) {
    this.savePrefs({ speakerId });
    this.peers.forEach((p) => this.applySpeaker(p.audio));
  }
}

export const callEngine = new CallEngine();

// Tab geschlossen: die anderen sollen nicht auf den Verbindungs-Timeout warten
window.addEventListener("pagehide", () => callEngine.leave());

export function useCallState<T>(select: (s: CallState) => T): T {
  return useSyncExternalStore(callEngine.subscribe, () => select(callEngine.getState()));
}
