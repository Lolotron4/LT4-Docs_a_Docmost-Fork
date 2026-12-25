// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Daten des Voice-Chats (Gegenstück: apps/server/src/lt4/friends/call.service.ts).

export interface ICallParticipant {
  peerId: string;
  userId: string;
  name: string | null;
  avatarUrl: string | null;
  muted: boolean;
  deafened: boolean;
  /** Verbindung gerade abgerissen, kommt evtl. gleich wieder */
  lost: boolean;
}

export interface ICall {
  id: string;
  conversationId: string;
  kind: "direct" | "group";
  name: string | null;
  startedAt: string;
  connectedAt: string | null;
  participants: ICallParticipant[];
}

export interface IRing {
  callId: string;
  conversationId: string;
  kind: "direct" | "group";
  name: string | null;
  caller: { id: string; name: string | null; avatarUrl: string | null };
}

export type LeftReason = "ended" | "declined" | "missed" | "moved" | "noAccess";

export interface ISignal {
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
  | { type: "call"; conversationId: string; callId: string; call: ICall | null }
  | { type: "left"; callId: string; reason: LeftReason }
  | { type: "signal"; callId: string; from: string; data: ISignal }
  | { type: "sound"; callId: string; from: string; sound: ICallSound };

export interface JoinReply {
  soundboard: boolean;
  peerId: string;
  call: ICall;
  ice: { iceServers: RTCIceServer[]; iceTransportPolicy: RTCIceTransportPolicy };
}

export type PeerState = "connecting" | "connected" | "failed";
