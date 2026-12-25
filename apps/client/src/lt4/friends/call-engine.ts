// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Voice-Chat im Browser: hält Mikrofon, Verbindungen und Zustand außerhalb von
// React, damit ein Gespräch beim Seitenwechsel weiterläuft.
import { useSyncExternalStore } from "react";
import type { Socket } from "socket.io-client";
import api from "@/lib/api-client";
import type { NoiseFilter } from "./call-noise";
import { CallPeer } from "./call-peer";
import { playJoin, playLeave, SpeechMeter, startDialTone, startRingtone } from "./call-audio";
import { CallSounds, soundEmoji } from "./call-sounds";
import { CallMusicClient } from "./call-music";
import { CallScreen, NO_SCREEN, ScreenMode, ScreenState } from "./call-screen";
import {
  CallEvent,
  ICall,
  ICallMusic,
  ICallSound,
  IRing,
  IRoom,
  JoinReply,
  LeftReason,
  PeerState,
} from "./call-types";

const EVENT = "lt4:call";
const PREFS_KEY = "lt4-call-prefs";
/** So lange ohne Server-Verbindung, dann endet das Gespräch auch hier. */
const OFFLINE_LIMIT_MS = 20_000;
/** So lange steht eine Reaktion neben dem Namen. */
const REACTION_SHOWN_MS = 4000;
const AFK_CHECK_MS = 15_000;
/** So lange steht das Emoji eines Sounds neben dem Namen. */
const SOUND_SHOWN_MS = 2500;

/** Mit wem bzw. in welcher Gruppe gesprochen wird (Anzeige und Rücksprung in den Chat). */
export interface CallTarget {
  conversationId: string;
  /** Raum der Gruppe, ohne Angabe der erste */
  roomId?: string;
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
  | "silenced"
  | "unsilenced"
  | "movedRoom"
  | "afk"
  | "screenStopped"
  | { error: string };

/** strong = eigener Filter, browser = Filter des Browsers, off = unverändert */
export type NoiseMode = "strong" | "browser" | "off";

interface Prefs {
  micId: string;
  speakerId: string;
  noise: NoiseMode;
  /** Soundboard: Lautstärke 0–1, für alle stumm, einzelne Personen stumm */
  soundVolume: number;
  soundsMuted: boolean;
  mutedBoards: Record<string, boolean>;
  /** Lautstärke pro Person, 0–1 */
  volumes: Record<string, number>;
}

export interface CallState extends ScreenState {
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
  /** der starke Filter läuft hier nicht, der des Browsers springt ein */
  noiseFallback: boolean;
  /** Soundboard von Admins erlaubt */
  soundboard: boolean;
  /** Bildschirm teilen bzw. gemeinsame Musik hier erlaubt */
  screenShare: boolean;
  musicTogether: boolean;
  music: ICallMusic | null;
  /** ich höre die gemeinsame Musik mit */
  hearing: boolean;
  handRaised: boolean;
  /** gerade gedrückter Sound pro Person (peerId -> Emoji) */
  sounding: Record<string, string>;
  speaking: string[];
  peers: Record<string, PeerState>;
  ring: IRing | null;
  /** laufende Voice-Chats in eigenen Unterhaltungen, nach Raum */
  calls: Record<string, ICall>;
  /** Räume der eigenen Gruppen; fehlt eine Gruppe, hat sie nur den ersten Raum */
  rooms: Record<string, IRoom[]>;
  prefs: Prefs;
}

function loadPrefs(): Prefs {
  const empty: Prefs = {
    micId: "",
    speakerId: "",
    noise: "strong",
    soundVolume: 0.6,
    soundsMuted: false,
    mutedBoards: {},
    volumes: {},
  };
  try {
    return { ...empty, ...JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") };
  } catch {
    return empty;
  }
}

interface OpenedMic {
  mic: MediaStream;
  filter: NoiseFilter | null;
  noiseFallback: boolean;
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
  noiseFallback: false,
  soundboard: false,
  screenShare: false,
  musicTogether: false,
  music: null,
  hearing: true,
  handRaised: false,
  ...NO_SCREEN,
  sounding: {},
  speaking: [],
  peers: {},
} satisfies Partial<CallState>;

class CallEngine {
  private state: CallState = { ...IDLE, ring: null, calls: {}, rooms: {}, prefs: loadPrefs() };
  private listeners = new Set<() => void>();
  private noticeListeners = new Set<(n: CallNotice) => void>();
  private socket: Socket | null = null;
  private peers = new Map<string, CallPeer>();
  private ice: RTCConfiguration = {};
  private mic: MediaStream | null = null;
  private filter: NoiseFilter | null = null;
  /** was die anderen hören: das Mikrofon, ggf. gefiltert */
  private outgoing: MediaStream | null = null;
  /** zählt bei jedem Mikrofonwechsel und beim Auflegen hoch: nur der letzte Stand gilt */
  private micTurn = 0;
  private meter = new SpeechMeter((speaking) => {
    if (speaking.includes("me") || this.state.speaking.includes("me")) this.touch();
    this.set({ speaking });
  });
  private sounds = new CallSounds();
  private soundTimers = new Map<string, number>();
  private music = new CallMusicClient({
    request: (p) => this.request(p),
    error: (err) => this.notice({ error: (err as Error).message }),
    set: (patch) => this.set(patch),
  });
  private screen = new CallScreen({
    request: (p) => this.request(p),
    signal: (to, data) => void this.request({ op: "signal", to, data }).catch(() => undefined),
    ice: () => this.ice,
    me: () => this.myself,
    others: () => this.state.call?.participants.filter((p) => p.peerId !== this.state.myPeerId) ?? [],
    set: (patch) => this.set(patch),
    stopped: () => this.notice("screenStopped"),
  });
  /** zuletzt gesprochen oder etwas bedient (für den AFK-Raum) */
  private lastActive = 0;
  private afkTimer: number | undefined;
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

  /** Laufende Voice-Chats laden (Seite neu geladen, Verbindung war weg, Prüfung vorbei). */
  async refresh() {
    try {
      const { data } = await api.post<{ items: ICall[]; ring: IRing | null; rooms: CallState["rooms"] }>(
        "/lt4-friends/call/active",
      );
      this.set({
        calls: Object.fromEntries(data.items.map((c) => [c.roomId, c])),
        rooms: data.rooms,
      });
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
        this.onCall(e.roomId, e.callId, e.call);
        break;
      case "left":
        if (this.state.call?.id === e.callId) this.finish(e.reason);
        break;
      case "signal":
        if (this.state.call?.id !== e.callId) break;
        if (e.data.screen) {
          this.screen.receive(e.from, e.data);
          break;
        }
        // Nur ein Angebot öffnet eine neue Verbindung, Nachzügler von früher nicht
        if (e.data.description?.type === "offer") this.peer(e.from, false).receive(e.data);
        else this.peers.get(e.from)?.receive(e.data);
        break;
      case "sound":
        if (this.state.call?.id === e.callId) this.onSound(e.from, e.sound);
        break;
      case "reaction":
        if (this.state.call?.id === e.callId) this.showEmoji(e.from, e.emoji, REACTION_SHOWN_MS);
        break;
      case "music":
        if (this.state.call?.id === e.callId) this.music.apply(e.music);
        break;
      case "move":
        if (this.state.call?.id !== e.callId) break;
        this.touch();
        void this.switchRoom(e.roomId).then((ok) => ok && this.notice("movedRoom"));
        break;
      case "rooms":
        this.set({ rooms: { ...this.state.rooms, [e.conversationId]: e.rooms } });
        break;
    }
  };

  // --------------------------------------------------------- Soundboard

  /** Sound an alle; abgespielt wird er überall erst, wenn der Server ihn meldet. */
  async playSound(id: string) {
    try {
      await this.request({ op: "sound", id });
    } catch (err) {
      this.notice({ error: (err as Error).message });
    }
  }

  private onSound(from: string, sound: ICallSound) {
    const userId = this.state.call?.participants.find((p) => p.peerId === from)?.userId;
    if (!userId) return;
    this.showEmoji(from, soundEmoji(sound), SOUND_SHOWN_MS);
    const { deafened, prefs } = this.state;
    if (deafened || prefs.soundsMuted || prefs.mutedBoards[userId]) return;
    void this.sounds.play(sound.id, from, prefs.volumes[userId] ?? 1);
  }

  /** Emoji neben dem Namen: gedrückter Sound oder Reaktion. */
  private showEmoji(peerId: string, emoji: string, ms: number) {
    window.clearTimeout(this.soundTimers.get(peerId));
    this.set({ sounding: { ...this.state.sounding, [peerId]: emoji } });
    this.soundTimers.set(
      peerId,
      window.setTimeout(() => {
        const { [peerId]: _gone, ...sounding } = this.state.sounding;
        this.set({ sounding });
      }, ms),
    );
  }

  setSoundVolume(soundVolume: number) {
    // Am Regler gezogen: dann will man auch etwas hören
    this.savePrefs({ soundVolume, soundsMuted: soundVolume === 0 });
    this.applyVolumes();
  }

  setSoundsMuted(soundsMuted: boolean) {
    const { soundVolume } = this.state.prefs;
    this.savePrefs({ soundsMuted, soundVolume: !soundsMuted && !soundVolume ? 0.6 : soundVolume });
    this.applyVolumes();
  }

  /** Nur das Soundboard einer Person stumm, ihre Stimme bleibt hörbar. */
  setBoardMuted(userId: string, muted: boolean) {
    const { [userId]: _old, ...rest } = this.state.prefs.mutedBoards;
    this.savePrefs({ mutedBoards: muted ? { ...rest, [userId]: true } : rest });
    const peerId = this.state.call?.participants.find((p) => p.userId === userId)?.peerId;
    if (muted && peerId) this.sounds.stop(peerId);
  }

  private onCall(roomId: string, callId: string, call: ICall | null) {
    const known = this.state.calls[roomId];
    const calls = { ...this.state.calls };
    if (call) calls[roomId] = call;
    else if (!known || known.id === callId) delete calls[roomId];
    this.set({ calls });
    if (!call || this.state.call?.id !== call.id || this.state.phase !== "active") return;

    const before = new Set(this.state.call.participants.map((p) => p.userId));
    const after = new Set(call.participants.map((p) => p.userId));
    if ([...after].some((id) => !before.has(id))) playJoin();
    else if ([...before].some((id) => !after.has(id))) playLeave();
    const wasSilenced = this.myself?.silenced;
    this.set({ call });
    const me = this.myself;
    // Die Gruppenleitung kann die Hand herunternehmen
    if (me && this.state.handRaised && me.hand === null) this.set({ handRaised: false });
    if (me && wasSilenced !== undefined && me.silenced !== wasSilenced) {
      this.applyMic();
      this.notice(me.silenced ? "silenced" : "unsilenced");
    }
    this.screen.sync();
    const ids = new Set(call.participants.map((p) => p.peerId));
    for (const id of [...this.peers.keys()]) if (!ids.has(id)) this.dropPeer(id);
    this.applyVolumes();
    this.updateDialTone();
  }

  get myself() {
    const { call, myPeerId } = this.state;
    return call?.participants.find((p) => p.peerId === myPeerId);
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

  /** Mikrofon öffnen, bei Bedarf samt Rauschfilter. */
  async openMic(
    deviceId: string,
    noise = this.state.prefs.noise,
  ): Promise<OpenedMic | "none" | "denied"> {
    const filter = noise === "strong" ? await this.openFilter() : null;
    const audio = {
      echoCancellation: true,
      // Nicht doppelt filtern, das macht Stimmen dumpf
      noiseSuppression: noise !== "off" && !filter,
      autoGainControl: true,
    };
    try {
      const mic = await navigator.mediaDevices.getUserMedia({
        audio: deviceId ? { ...audio, deviceId: { exact: deviceId } } : audio,
      });
      return { mic, filter, noiseFallback: noise === "strong" && !filter };
    } catch (err) {
      filter?.close();
      const name = (err as DOMException)?.name;
      // Gespeichertes Gerät nicht mehr da: Standardmikrofon
      if (deviceId && (name === "OverconstrainedError" || name === "NotFoundError")) {
        return this.openMic("", noise);
      }
      return name === "NotAllowedError" ? "denied" : "none";
    }
  }

  private async openFilter(): Promise<NoiseFilter | null> {
    try {
      const { NoiseFilter } = await import("./call-noise");
      return await NoiseFilter.create();
    } catch (err) {
      console.warn("[lt4-call] noise filter", err);
      return null;
    }
  }

  discard({ mic, filter }: OpenedMic) {
    mic.getTracks().forEach((t) => t.stop());
    filter?.close();
  }

  private useMic(opened: OpenedMic | null) {
    this.mic?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    this.filter?.close();
    this.mic = opened?.mic ?? null;
    this.filter = opened?.filter ?? null;
    this.outgoing = this.mic;
    let noiseFallback = opened?.noiseFallback ?? false;
    if (this.mic && this.filter) {
      try {
        this.outgoing = this.filter.connect(this.mic);
      } catch (err) {
        // Manche Browser können ein Mikrofon mit anderer Abtastrate nicht filtern
        console.warn("[lt4-call] noise filter", err);
        this.filter.close();
        this.filter = null;
        noiseFallback = true;
        void this.mic
          .getAudioTracks()[0]
          ?.applyConstraints({
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          })
          .catch(() => undefined);
      }
    }
    this.set({ noiseFallback });
    this.meter.remove("me");
    const track = this.mic?.getAudioTracks()[0];
    if (track) {
      this.applyMic();
      // Headset abgezogen: mit dem Standardmikrofon weiter
      track.onended = () => void this.setMic("");
      this.meter.add("me", this.outgoing!);
    }
    this.peers.forEach((p) => p.setTrack(this.outgoingTrack));
  }

  /** Von außen stumm: AFK-Raum oder von der Gruppenleitung. */
  private get forcedMute() {
    return !!this.state.call?.afk || !!this.myself?.silenced;
  }

  private applyMic() {
    const on = !this.state.muted && !this.forcedMute;
    this.mic?.getAudioTracks().forEach((t) => (t.enabled = on));
  }

  private get outgoingTrack() {
    return this.outgoing?.getAudioTracks()[0] ?? null;
  }

  async setMic(micId: string) {
    this.savePrefs({ micId });
    if (this.state.phase === "idle") return;
    const turn = ++this.micTurn;
    // Erst schließen: Chrome übernimmt sonst die Filter-Einstellung des noch offenen Mikrofons
    this.useMic(null);
    const res = await this.openMic(micId);
    if (turn !== this.micTurn) {
      if (typeof res !== "string") this.discard(res);
      return;
    }
    const ok = typeof res !== "string";
    this.useMic(ok ? res : null);
    if (!ok) this.notice(res === "denied" ? "microphoneDenied" : "noMicrophone");
    this.set({ listenOnly: !ok });
    if (!ok) this.setMuted(true);
  }

  setNoise(noise: NoiseMode) {
    this.savePrefs({ noise });
    // Zuhörende nicht nach dem Mikrofon fragen
    if (!this.state.listenOnly) void this.setMic(this.state.prefs.micId);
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
      if (roomOf(this.state.target) === roomOf(target)) return;
      if (this.state.phase === "active") {
        await this.moveTo(target, existingOnly);
        return;
      }
      this.leave();
    }
    this.setRing(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === "undefined") {
      this.notice("insecure");
      return;
    }
    const run = ++this.run;
    this.set({ ...IDLE, phase: "joining", target });
    const turn = ++this.micTurn;
    const mic = await this.openMic(this.state.prefs.micId);
    if (run !== this.run) {
      if (typeof mic !== "string") this.discard(mic);
      return;
    }
    if (turn !== this.micTurn) {
      // Schon beim Verbinden umgestellt: der spätere Wechsel setzt das Mikrofon
      if (typeof mic !== "string") this.discard(mic);
    } else if (typeof mic === "string") {
      this.notice(mic === "denied" ? "microphoneDenied" : "noMicrophone");
      this.set({ listenOnly: true, muted: true });
    } else {
      this.useMic(mic);
    }
    try {
      await this.enter(run, target, existingOnly);
      if (run === this.run) playJoin();
    } catch (err) {
      if (run !== this.run) return;
      this.finish(null);
      this.notice({ error: (err as Error).message });
    }
  }

  /** Anderes Gespräch oder anderer Raum, das Mikrofon bleibt dabei offen. */
  private async moveTo(target: CallTarget, existingOnly = false): Promise<boolean> {
    this.setRing(null);
    const run = ++this.run;
    try {
      // Klappt es nicht (Raum voll), läuft das bisherige Gespräch einfach weiter
      await this.enter(run, target, existingOnly);
      if (run === this.run) playJoin();
      return run === this.run;
    } catch (err) {
      if (run === this.run) this.notice({ error: (err as Error).message });
      return false;
    }
  }

  async switchRoom(roomId: string): Promise<boolean> {
    const { target } = this.state;
    return !!target && this.moveTo({ ...target, roomId });
  }

  private async enter(run: number, target: CallTarget, existingOnly: boolean) {
    const { muted, deafened, call: before } = this.state;
    const { conversationId } = target;
    const res = await this.request<JoinReply>({
      op: "join",
      conversationId,
      roomId: target.roomId,
      existingOnly,
      muted,
      deafened,
      screen: this.state.sharing,
    });
    if (run !== this.run) {
      // Inzwischen aufgelegt oder anderswo beigetreten
      if (this.state.phase === "idle") this.request({ op: "leave" }).catch(() => undefined);
      return;
    }
    this.ice = res.ice;
    for (const id of [...this.peers.keys()]) this.dropPeer(id);
    const sameRoom = before?.id === res.call.id;
    if (!sameRoom) this.screen.reset();
    if (this.state.phase !== "active") this.startAfkCheck();
    this.set({
      phase: "active",
      target,
      myPeerId: res.peerId,
      call: res.call,
      soundboard: res.soundboard,
      screenShare: res.screenShare,
      musicTogether: res.musicTogether,
      handRaised: sameRoom && this.state.handRaised,
      sounding: {},
      calls: { ...this.state.calls, [res.call.roomId]: res.call },
      rooms: target.kind === "group" ? { ...this.state.rooms, [conversationId]: res.rooms } : this.state.rooms,
    });
    this.applyMic();
    this.music.open(res.call.id, target.name ?? "", res.musicTogether, res.music);
    void this.screen.resume();
    // Während des Wartens stumm geschaltet? Der Server kennt nur den alten Stand.
    if (this.state.handRaised || this.state.muted !== muted || this.state.deafened !== deafened) this.sendState();
    // Im AFK-Raum hört niemand etwas, dort braucht es keine Verbindungen
    for (const p of res.call.participants) {
      if (p.peerId !== res.peerId && !res.call.afk) this.peer(p.peerId, true);
    }
    this.applyVolumes();
    if (this.state.prefs.speakerId) this.applySpeaker(this.sounds.audio);
    this.music.setSink(this.state.prefs.speakerId);
    this.updateDialTone();
  }

  /** Nach einem Abriss: neuer Platz, alle Verbindungen neu aufbauen. */
  private async rejoin() {
    const { target } = this.state;
    if (!target) return;
    const run = ++this.run;
    for (const id of [...this.peers.keys()]) this.dropPeer(id);
    try {
      await this.enter(run, target, true);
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
    this.micTurn += 1;
    this.useMic(null);
    this.meter.stop();
    this.sounds.stopAll();
    this.screen.reset();
    this.music.close();
    window.clearInterval(this.afkTimer);
    this.forgetInput?.();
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
        roomId: ring.roomId,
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
    const peer: CallPeer = new CallPeer(caller, this.ice, this.outgoingTrack, {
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
    const { muted, deafened, handRaised: hand } = this.state;
    this.request({ op: "state", muted, deafened, hand }).catch(() => undefined);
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
    this.applyMic();
    this.applyVolumes();
    if (this.state.phase === "active") this.sendState();
  }

  /** Ton aus: nichts hören und nicht sprechen. */
  setDeafened(deafened: boolean) {
    const muted = deafened || this.state.listenOnly;
    this.set({ muted, deafened });
    this.applyMic();
    this.applyVolumes();
    if (this.state.phase === "active") this.sendState();
  }

  setHand(handRaised: boolean) {
    this.set({ handRaised });
    this.sendState();
  }

  /** Befehl ohne Antwort; Fehler kommen als Hinweis. */
  private command(payload: Record<string, unknown>) {
    this.request(payload).catch((err) => this.notice({ error: (err as Error).message }));
  }

  react(emoji: string) {
    this.command({ op: "react", emoji });
  }

  // -------------------------------------------------- Räume und Moderation

  moderate(
    conversationId: string,
    action: "silence" | "unsilence" | "remove" | "lowerHand" | "stopScreen" | "move" | "gather",
    where: { userId?: string; roomId?: string },
  ) {
    this.command({ op: "moderate", conversationId, action, ...where });
  }

  /** Beim Öffnen einer Gruppe: vielleicht ist sie seit dem Laden dazugekommen. */
  async loadRooms(conversationId: string) {
    try {
      const { data } = await api.post<{ items: IRoom[] }>("/lt4-friends/rooms", { conversationId });
      this.set({ rooms: { ...this.state.rooms, [conversationId]: data.items } });
    } catch {
      // dann eben nur der erste Raum
    }
  }

  private touch = () => {
    this.lastActive = Date.now();
  };
  private forgetInput: (() => void) | null = null;

  /** Wer lange nicht spricht und nichts bedient, wandert in den AFK-Raum der Gruppe. */
  private startAfkCheck() {
    this.touch();
    this.forgetInput?.();
    window.clearInterval(this.afkTimer);
    const events = ["pointerdown", "keydown", "wheel"] as const;
    events.forEach((e) => window.addEventListener(e, this.touch, { passive: true, capture: true }));
    this.forgetInput = () => {
      events.forEach((e) => window.removeEventListener(e, this.touch, { capture: true }));
      this.forgetInput = null;
    };
    this.afkTimer = window.setInterval(() => {
      const { call, sharing, watching, speaking, phase } = this.state;
      if (phase !== "active" || !call || call.afk || call.kind !== "group") return;
      if (sharing || watching || speaking.includes("me")) return this.touch();
      const room = this.state.rooms[call.conversationId]?.find((r) => r.afkMinutes);
      if (!room || Date.now() - this.lastActive < room.afkMinutes! * 60_000) return;
      this.touch();
      void this.switchRoom(room.id).then((ok) => ok && this.notice("afk"));
    }, AFK_CHECK_MS);
  }

  // ------------------------------------------- Bildschirm und Musik

  async shareScreen(mode: ScreenMode) {
    try {
      await this.screen.start(mode);
    } catch (err) {
      this.notice({ error: (err as Error).message });
    }
  }
  stopSharing() {
    this.screen.stop();
  }
  watchScreen(userId: string) {
    this.screen.watch(userId);
  }
  unwatchScreen() {
    this.screen.unwatch();
  }

  setHearing(hearing: boolean) {
    this.music.setHearing(hearing);
  }
  musicCommand(cmd: Record<string, unknown>) {
    this.music.send(cmd);
  }
  addMusic(tracks: Parameters<CallMusicClient["add"]>[0]) {
    this.music.add(tracks);
  }

  setVolume(userId: string, volume: number) {
    this.savePrefs({ volumes: { ...this.state.prefs.volumes, [userId]: volume } });
    this.applyVolumes();
  }

  private applyVolumes() {
    for (const [id, peer] of this.peers) {
      const p = this.state.call?.participants.find((o) => o.peerId === id);
      peer.audio.volume = (p ? this.state.prefs.volumes[p.userId] : undefined) ?? 1;
      peer.audio.muted = this.state.deafened || !!p?.silenced;
    }
    const { soundVolume, soundsMuted } = this.state.prefs;
    this.music.setSilent(this.state.deafened);
    this.sounds.setVolume(this.state.deafened || soundsMuted ? 0 : soundVolume);
  }

  get canPickSpeaker() {
    return "setSinkId" in HTMLMediaElement.prototype;
  }

  applySpeaker(audio: HTMLMediaElement) {
    if (this.canPickSpeaker) {
      void audio.setSinkId(this.state.prefs.speakerId).catch(() => undefined);
    }
  }

  setSpeaker(speakerId: string) {
    this.savePrefs({ speakerId });
    this.peers.forEach((p) => this.applySpeaker(p.audio));
    this.applySpeaker(this.sounds.audio);
    this.music.setSink(speakerId);
  }
}

function roomOf(target: CallTarget | null) {
  return target?.roomId ?? target?.conversationId;
}

export const callEngine = new CallEngine();

// Tab geschlossen: die anderen sollen nicht auf den Verbindungs-Timeout warten
window.addEventListener("pagehide", () => callEngine.leave());

export function useCallState<T>(select: (s: CallState) => T): T {
  return useSyncExternalStore(callEngine.subscribe, () => select(callEngine.getState()));
}
