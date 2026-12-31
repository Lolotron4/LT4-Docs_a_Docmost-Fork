// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Daten des Voice-Chats (Gegenstück: apps/server/src/lt4/friends/call.service.ts).

export interface ICallParticipant {
  peerId: string;
  userId: string;
  name: string | null;
  avatarUrl: string | null;
  muted: boolean;
  deafened: boolean;
  /** von der Gruppenleitung stummgeschaltet */
  silenced: boolean;
  /** besitzt die Gruppe */
  owner: boolean;
  /** Hand gehoben seit (Zeitstempel) */
  hand: number | null;
  /** teilt den Bildschirm */
  screen: boolean;
  /** Verbindung gerade abgerissen, kommt evtl. gleich wieder */
  lost: boolean;
}

export interface ICall {
  id: string;
  conversationId: string;
  /** Raum der Gruppe; der erste Raum trägt die ID der Gruppe */
  roomId: string;
  roomName: string | null;
  /** AFK-Raum: alle stumm, keine Verbindungen */
  afk: boolean;
  kind: "direct" | "group";
  name: string | null;
  startedAt: string;
  connectedAt: string | null;
  participants: ICallParticipant[];
}

export interface IRoom {
  id: string;
  conversationId: string;
  /** null = erster Raum ohne eigenen Namen */
  name: string | null;
  maxPeople: number | null;
  /** null = normaler Raum, sonst AFK-Raum (0 = nur von Hand) */
  afkMinutes: number | null;
}

export interface ICallTrack {
  trackId: string;
  kind: "file" | "stream";
  src: string;
  attachmentId: string | null;
  name: string;
  artist: string;
  fileName: string;
  durationSec: number;
  addedBy: string | null;
}

export interface ICallMusic {
  tracks: ICallTrack[];
  index: number;
  playing: boolean;
  /** Stelle in Sekunden, als der Server das verschickt hat */
  pos: number;
}

export interface IRing {
  callId: string;
  conversationId: string;
  roomId: string;
  kind: "direct" | "group";
  name: string | null;
  caller: { id: string; name: string | null; avatarUrl: string | null };
}

export type LeftReason = "ended" | "declined" | "missed" | "moved" | "noAccess" | "removed" | "roomDeleted" | "exam";

export interface ISignal {
  /** gehört zur Bildschirm-Verbindung, nicht zum Ton */
  screen?: boolean;
  /** Bildschirm ansehen bzw. nicht mehr ansehen */
  watch?: boolean;
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

/** Sound vom Soundboard; eingebaute (Kennung "b:…") haben keinen Namen dabei. */
export interface ICallSound {
  id: string;
  name?: string;
  emoji?: string;
}

export type CallEvent =
  | { type: "ring"; ring: IRing }
  | { type: "ringEnd"; callId: string }
  | { type: "call"; conversationId: string; roomId: string; callId: string; call: ICall | null }
  | { type: "left"; callId: string; reason: LeftReason }
  | { type: "signal"; callId: string; from: string; data: ISignal }
  | { type: "sound"; callId: string; from: string; sound: ICallSound }
  | { type: "reaction"; callId: string; from: string; emoji: string }
  | { type: "music"; callId: string; music: ICallMusic | null }
  | { type: "move"; callId: string; roomId: string }
  | { type: "rooms"; conversationId: string; rooms: IRoom[] };

export interface JoinReply {
  soundboard: boolean;
  screenShare: boolean;
  musicTogether: boolean;
  music: ICallMusic | null;
  rooms: IRoom[];
  peerId: string;
  call: ICall;
  ice: { iceServers: RTCIceServer[]; iceTransportPolicy: RTCIceTransportPolicy };
}

export type PeerState = "connecting" | "connected" | "failed";
