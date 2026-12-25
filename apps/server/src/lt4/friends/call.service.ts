// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Voice-Chat: Anrufe zwischen zwei Personen und Voice-Chats in Gruppen.
//
// - Der Ton läuft per WebRTC direkt zwischen den Browsern (verschlüsselt) und nie
//   über diesen Server; hier wird nur vermittelt: wer ist dabei, wer klingelt,
//   Weitergabe der Verbindungsdaten ("signal") zwischen Teilnehmenden.
// - Teilnehmen darf, wer die Unterhaltung nutzen darf (ChatService.access). Das
//   wird während des Anrufs weiter geprüft (blockiert, entfernt, Recht entzogen).
// - Einzelanruf: klingelt RING_MS, endet, sobald eine Person auflegt.
//   Gruppe: alle bekommen einen Hinweis und können jederzeit dazukommen.
// - Gruppen haben feste Räume (RoomService), pro Raum läuft höchstens ein Gespräch.
//   Wem die Gruppe gehört, kann andere stummschalten, entfernen und verschieben.
// - Jede Person ist höchstens in einem Anruf und dort nur mit einem Tab.
// - Der Zustand liegt im Speicher dieses Prozesses. LT4-Docs läuft als ein
//   Container; bei mehreren App-Instanzen bräuchte es einen gemeinsamen Speicher.
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { randomUUID } from 'crypto';
import { UserRepo } from '@docmost/db/repos/user/user.repo';
import { User } from '@docmost/db/types/entity.types';
import { isUserDisabled } from '../../common/helpers';
import { WsGateway } from '../../ws/ws.gateway';
import { FriendsService, LT4_CHAT_ACCESS_CHANGED } from './friends.service';
import { ChatService } from './chat.service';
import { ChatNotificationService } from './chat-notification.service';
import { iceConfig } from './call-ice';
import { ChatSettings } from './chat-settings';
import { mainRoom, Room, RoomService } from './room.service';
import { assertExamChatOpen, filterExamChatOpen, isExamChatLocked } from '../exam/exam-gate';

export const CALL_WS_EVENT = 'lt4:call';
export const RING_MS = 45_000;
/** So lange bleibt der Platz frei, wenn die Verbindung kurz abreißt. */
export const RECONNECT_MS = 12_000;
const RECHECK_MS = 30_000;
/** So schnell endet ein Gespräch, wenn für jemanden eine Prüfung beginnt */
const EXAM_CHECK_MS = 5_000;
const JOIN_LIMIT = { max: 20, windowMs: 60_000 };
const SIGNAL_LIMIT = { max: 600, windowMs: 10_000 };
const SOUND_LIMIT = { max: 8, windowMs: 10_000 };
const REACTION_LIMIT = { max: 10, windowMs: 10_000 };
const MUSIC_LIMIT = { max: 40, windowMs: 10_000 };
const MODERATION_LIMIT = { max: 60, windowMs: 60_000 };
/** So lange kann eine entfernte Person nicht zurückkommen. */
export const REMOVED_MS = 5 * 60_000;
export const REACTIONS = ['👍', '👎', '😂', '❤️', '👏', '🎉', '😮', '🤔'];
/** Im AFK-Raum fließt kein Ton, dort zählt die Personenzahl kaum. */
const MAX_AFK_PEOPLE = 50;
const MAX_SIGNAL_CHARS = 64_000;

/** Was der Dienst von einer Socket.io-Verbindung braucht. */
export interface CallSocket {
  id: string;
  connected: boolean;
}

/** Sound vom Soundboard; eingebaute haben nur eine Kennung. */
export interface CallSound {
  id: string;
  name?: string;
  emoji?: string;
}

interface Participant {
  peerId: string;
  userId: string;
  name: string | null;
  avatarUrl: string | null;
  socketId: string;
  muted: boolean;
  deafened: boolean;
  /** Besitzer der Gruppe (nur Anzeige, Rechte werden immer neu geprüft) */
  owner: boolean;
  /** Hand gehoben seit */
  hand: number | null;
  /** teilt den Bildschirm */
  screen: boolean;
  lost: NodeJS.Timeout | null;
}

type Outcome = 'ended' | 'missed' | 'declined';
type LeaveReason = Outcome | 'moved' | 'noAccess' | 'removed' | 'roomDeleted' | 'exam';

/** Gilt für alle Räume einer Gruppe, bis niemand mehr in einem Raum sitzt. */
interface Session {
  startedAt: number;
  starter: Call['starter'];
  joined: Set<string>;
  /** von der Gruppenleitung stummgeschaltet */
  silenced: Set<string>;
  /** entfernt, darf erst dann wieder beitreten */
  removed: Map<string, number>;
}

/** Gemeinsame Musik; verwaltet von CallMusicService. */
export interface CallMusic {
  tracks: CallTrack[];
  index: number;
  playing: boolean;
  /** Stelle in Sekunden zum Zeitpunkt `at` */
  pos: number;
  at: number;
}

export interface CallTrack {
  trackId: string;
  kind: 'file' | 'stream';
  /** nur Webradio; Dateien lädt der Browser über CallMusicController */
  src: string;
  attachmentId: string | null;
  name: string;
  artist: string;
  fileName: string;
  durationSec: number;
  addedBy: string | null;
}

export interface Call {
  id: string;
  conversationId: string;
  workspaceId: string;
  kind: 'direct' | 'group';
  name: string | null;
  starter: { id: string; name: string | null; avatarUrl: string | null };
  startedAt: number;
  /** ab der zweiten Person */
  connectedAt: number | null;
  participants: Map<string, Participant>;
  joined: Set<string>;
  ringing: Set<string>;
  ringTimer: NodeJS.Timeout | null;
  /** bei Einzelanrufen ein Platzhalter mit der ID der Unterhaltung */
  room: Room;
  music: CallMusic | null;
}

export interface JoinInput {
  conversationId: string;
  /** Raum der Gruppe, ohne Angabe der erste */
  roomId?: string;
  /** nur beitreten, keinen neuen Anruf beginnen (Annehmen, Wiederverbinden) */
  existingOnly?: boolean;
  muted?: boolean;
  deafened?: boolean;
  /** teilt weiter den Bildschirm (Wiederverbinden) */
  screen?: boolean;
}

export function isValidSignal(data: any): boolean {
  if (!data || typeof data !== 'object') return false;
  const { description, candidate, watch } = data;
  // Bildschirm ansehen bzw. nicht mehr ansehen
  if (typeof watch === 'boolean') return true;
  if (description) {
    return (
      ['offer', 'answer'].includes(description.type) && typeof description.sdp === 'string'
    );
  }
  return !!candidate && typeof candidate === 'object' && typeof candidate.candidate === 'string';
}

@Injectable()
export class CallService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CallService.name);
  /** Raum -> laufendes Gespräch; bei Einzelanrufen steht die Unterhaltung für den Raum */
  private calls = new Map<string, Call>();
  /** Gruppe -> was für alle ihre Räume gilt */
  private sessions = new Map<string, Session>();
  private rates = new Map<string, number[]>();
  private timer: NodeJS.Timeout | null = null;
  private examTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly ws: WsGateway,
    private readonly users: UserRepo,
    private readonly friends: FriendsService,
    private readonly chat: ChatService,
    private readonly notifications: ChatNotificationService,
    private readonly rooms: RoomService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      void this.recheck();
      for (const [key, log] of this.rates) {
        if (Date.now() - log[log.length - 1] > JOIN_LIMIT.windowMs) this.rates.delete(key);
      }
    }, RECHECK_MS);
    this.timer.unref?.();
    this.examTimer = setInterval(() => void this.checkExams(), EXAM_CHECK_MS);
    this.examTimer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    if (this.examTimer) clearInterval(this.examTimer);
    for (const call of this.calls.values()) {
      if (call.ringTimer) clearTimeout(call.ringTimer);
      for (const p of call.participants.values()) if (p.lost) clearTimeout(p.lost);
    }
    this.calls.clear();
    this.sessions.clear();
  }

  // ------------------------------------------------------------- Helfer

  private limit(key: string, { max, windowMs }: { max: number; windowMs: number }) {
    const now = Date.now();
    const log = (this.rates.get(key) ?? []).filter((t) => now - t < windowMs);
    if (log.length >= max) throw new BadRequestException('Too many attempts. Please wait a moment.');
    log.push(now);
    this.rates.set(key, log);
  }

  private toUsers(userIds: Iterable<string>, payload: Record<string, unknown>) {
    const rooms = [...userIds].map((id) => `user-${id}`);
    if (rooms.length) this.ws.server?.to(rooms).emit(CALL_WS_EVENT, payload);
  }

  private toSockets(socketIds: string[], payload: Record<string, unknown>) {
    if (socketIds.length) this.ws.server?.to(socketIds).emit(CALL_WS_EVENT, payload);
  }

  private async loadUser(userId: string, workspaceId: string): Promise<User> {
    const user = await this.users.findById(userId, workspaceId);
    if (!user || isUserDisabled(user)) throw new ForbiddenException();
    return user;
  }

  findBySocket(socketId: string) {
    for (const call of this.calls.values()) {
      for (const p of call.participants.values()) if (p.socketId === socketId) return { call, p };
    }
    return null;
  }

  /** Alle Gespräche einer Unterhaltung (Gruppe: eines pro besetztem Raum). */
  private callsOf(conversationId: string) {
    return [...this.calls.values()].filter((c) => c.conversationId === conversationId);
  }

  isSilenced(call: Call, userId: string) {
    return !!this.sessions.get(call.conversationId)?.silenced.has(userId);
  }

  /** An alle, die gerade im Gespräch sind. */
  toCall(call: Call, payload: Record<string, unknown>) {
    this.toSockets(
      [...call.participants.values()].map((p) => p.socketId),
      { callId: call.id, ...payload },
    );
  }

  private maxPeople(room: Room, kind: Call['kind'], settings: ChatSettings) {
    if (kind === 'direct') return 2;
    const max = room.afkMinutes !== null ? MAX_AFK_PEOPLE : settings.callMaxParticipants;
    return Math.min(max, room.maxPeople ?? max);
  }

  toDto(call: Call) {
    return {
      id: call.id,
      conversationId: call.conversationId,
      roomId: call.room.id,
      roomName: call.room.name,
      afk: call.room.afkMinutes !== null,
      kind: call.kind,
      name: call.name,
      startedAt: new Date(call.startedAt).toISOString(),
      connectedAt: call.connectedAt ? new Date(call.connectedAt).toISOString() : null,
      participants: [...call.participants.values()].map((p) => ({
        peerId: p.peerId,
        userId: p.userId,
        name: p.name,
        avatarUrl: p.avatarUrl,
        muted: p.muted,
        deafened: p.deafened,
        silenced: this.isSilenced(call, p.userId),
        owner: p.owner,
        hand: p.hand,
        screen: p.screen,
        lost: !!p.lost,
      })),
    };
  }

  private ringDto(call: Call) {
    return {
      callId: call.id,
      conversationId: call.conversationId,
      roomId: call.room.id,
      kind: call.kind,
      name: call.name,
      caller: call.starter,
    };
  }

  /** Neuer Stand an alle Mitglieder der Unterhaltung (Leiste, "Voice-Chat läuft"). */
  private async announce(call: Call) {
    const ended = this.calls.get(call.room.id) !== call;
    try {
      const ids = new Set(await this.chat.memberIds(call.conversationId));
      for (const p of call.participants.values()) ids.add(p.userId);
      const open = await filterExamChatOpen(ids);
      // Inzwischen beendet? Dann hat end() den aktuellen Stand schon verschickt.
      if (!ended && this.calls.get(call.room.id) !== call) return;
      this.toUsers(open, {
        type: 'call',
        conversationId: call.conversationId,
        roomId: call.room.id,
        callId: call.id,
        call: ended ? null : this.toDto(call),
      });
    } catch (err) {
      this.logger.warn(`Call update failed: ${(err as Error).message}`);
    }
  }

  // ------------------------------------------------------------ Beitreten

  /** Anruf beginnen, annehmen oder einem laufenden Voice-Chat beitreten. */
  async join(userId: string, workspaceId: string, socket: CallSocket, input: JoinInput) {
    this.limit(`join:${userId}`, JOIN_LIMIT);
    const user = await this.loadUser(userId, workspaceId);
    await assertExamChatOpen(userId);
    const conv = await this.chat.access(user, input.conversationId);
    const settings = await this.friends.chatSettings(workspaceId);
    if (!settings.callsEnabled) throw new ForbiddenException('Voice calls are turned off');

    const kind = conv.kind as 'direct' | 'group';
    const rooms = kind === 'group' ? await this.rooms.list(conv.id) : [mainRoom(conv.id)];
    const room = rooms.find((r) => r.id === (input.roomId ?? conv.id));
    if (!room) throw new NotFoundException('Room not found');
    if ((this.sessions.get(conv.id)?.removed.get(userId) ?? 0) > Date.now()) {
      throw new ForbiddenException('You were removed from this voice chat. Please wait a few minutes.');
    }
    const afk = room.afkMinutes !== null;
    let ring: string[] = [];
    // Hinweis nur, wenn in der Gruppe noch nirgends gesprochen wird
    if (!this.callsOf(conv.id).length && !input.existingOnly && !afk) {
      const others = (await this.chat.memberIds(conv.id)).filter((id) => id !== userId);
      ring = await this.friends.callable(user, others, kind);
      if (kind === 'direct' && !ring.length) {
        throw new ForbiddenException('This person does not accept calls');
      }
      ring = await filterExamChatOpen(ring);
      if (kind === 'direct' && !ring.length) {
        throw new ForbiddenException('This person is taking an exam right now');
      }
    }

    // Ab hier ohne await, damit gleichzeitige Beitritte sich nicht überholen
    if (!socket.connected) throw new BadRequestException('Connection lost');
    let call = this.calls.get(room.id);
    if (!call && input.existingOnly) throw new NotFoundException('This call has ended');
    const others = call ? [...call.participants.values()].filter((p) => p.userId !== userId) : [];
    if (others.length >= this.maxPeople(room, kind, settings)) {
      throw new BadRequestException('This voice chat is full');
    }

    const started = !call;
    if (!call) {
      call = {
        id: randomUUID(),
        conversationId: conv.id,
        workspaceId,
        kind,
        name: kind === 'group' ? conv.name : null,
        starter: { id: user.id, name: user.name, avatarUrl: user.avatarUrl },
        startedAt: Date.now(),
        connectedAt: null,
        participants: new Map(),
        joined: new Set(),
        ringing: new Set(ring),
        ringTimer: null,
        room,
        music: null,
      };
      this.calls.set(room.id, call);
    }
    let session = this.sessions.get(conv.id);
    if (!session && kind === 'group') {
      session = {
        startedAt: Date.now(),
        starter: call.starter,
        joined: new Set(),
        silenced: new Set(),
        removed: new Map(),
      };
      this.sessions.set(conv.id, session);
    }
    session?.joined.add(userId);
    let hand: number | null = null;
    let screen = false;
    // Schon dabei (anderer Tab oder Wiederverbinden): alten Platz ersetzen
    for (const p of [...call.participants.values()]) {
      if (p.userId !== userId) continue;
      if (p.lost) clearTimeout(p.lost);
      hand = p.hand;
      screen = p.screen && input.screen === true;
      call.participants.delete(p.peerId);
      if (p.socketId !== socket.id) {
        this.toSockets([p.socketId], { type: 'left', callId: call.id, reason: 'moved' });
      }
    }
    const me: Participant = {
      peerId: randomUUID(),
      userId,
      name: user.name,
      avatarUrl: user.avatarUrl,
      socketId: socket.id,
      muted: input.muted === true,
      deafened: input.deafened === true,
      owner: conv.role === 'owner' && kind === 'group',
      hand,
      screen,
      lost: null,
    };
    call.participants.set(me.peerId, me);
    call.joined.add(userId);
    // Erst jetzt den alten Raum verlassen: sonst gälte die Gruppe kurz als leer
    this.leaveElsewhere(userId, call, socket.id);
    const answered = call.participants.size > 1 && !call.connectedAt;
    if (answered) call.connectedAt = Date.now();
    this.stopRinging(call, [userId]);
    if (call.kind === 'direct' && answered) {
      this.stopRinging(call, [...call.ringing]);
      void this.notifications.settleCall(conv.id, false);
    }

    if (started) this.startRinging(call, user);
    void this.announce(call);
    return {
      peerId: me.peerId,
      call: this.toDto(call),
      ice: iceConfig(settings),
      soundboard: settings.soundboardEnabled && !afk,
      screenShare: settings.screenShareEnabled && !afk,
      musicTogether: settings.callMusicEnabled && !afk,
      music: musicDto(call.music),
      rooms,
    };
  }

  private startRinging(call: Call, starter: User) {
    if (!call.ringing.size) return;
    this.toUsers(call.ringing, { type: 'ring', ring: this.ringDto(call) });
    call.ringTimer = setTimeout(() => {
      call.ringTimer = null;
      if (call.kind === 'direct' && !call.connectedAt) void this.end(call, 'missed');
      else this.stopRinging(call, [...call.ringing]);
    }, RING_MS);
    call.ringTimer.unref?.();
    if (call.kind === 'direct') {
      // Glocke und Push: erreicht auch, wer LT4-Docs gerade nicht offen hat
      void this.notifications.incomingCall(starter, [...call.ringing][0], call.conversationId);
    }
  }

  private stopRinging(call: Call, userIds: string[]) {
    const ids = userIds.filter((id) => call.ringing.delete(id));
    this.toUsers(ids, { type: 'ringEnd', callId: call.id });
    if (!call.ringing.size && call.ringTimer) {
      clearTimeout(call.ringTimer);
      call.ringTimer = null;
    }
  }

  // ------------------------------------------------------------ Verlassen

  private leaveElsewhere(userId: string, current: Call, socketId: string) {
    for (const call of [...this.calls.values()]) {
      if (call === current) continue;
      for (const p of [...call.participants.values()]) {
        if (p.userId !== userId) continue;
        this.removeParticipant(call, p, p.socketId === socketId ? null : 'moved');
      }
    }
  }

  /** Entfernt eine Person; reason = Hinweis an ihren Tab (null = sie ist selbst gegangen). */
  private removeParticipant(call: Call, p: Participant, reason: LeaveReason | null) {
    if (!call.participants.delete(p.peerId)) return;
    if (p.lost) clearTimeout(p.lost);
    if (reason) this.toSockets([p.socketId], { type: 'left', callId: call.id, reason });
    if (!call.participants.size || call.kind === 'direct') {
      void this.end(call, call.connectedAt || call.kind === 'group' ? 'ended' : 'missed');
    } else {
      void this.announce(call);
    }
  }

  leave(socketId: string) {
    const found = this.findBySocket(socketId);
    if (found) this.removeParticipant(found.call, found.p, null);
  }

  /** Verbindung abgerissen: Platz kurz freihalten, der Browser verbindet sich neu. */
  onSocketGone(socketId: string) {
    const found = this.findBySocket(socketId);
    if (!found || found.p.lost) return;
    const { call, p } = found;
    p.lost = setTimeout(() => this.removeParticipant(call, p, null), RECONNECT_MS);
    p.lost.unref?.();
    void this.announce(call);
  }

  async decline(userId: string, workspaceId: string, conversationId: string) {
    const call = this.callsOf(conversationId).find((c) => c.ringing.has(userId));
    if (!call || call.workspaceId !== workspaceId) return;
    this.stopRinging(call, [userId]);
    if (call.kind === 'direct' && !call.connectedAt) await this.end(call, 'declined');
  }

  private async end(call: Call, outcome: Outcome, reason: LeaveReason = outcome) {
    if (this.calls.get(call.room.id) !== call) return;
    this.calls.delete(call.room.id);
    const endedAt = Date.now();
    this.stopRinging(call, [...call.ringing]);
    for (const p of call.participants.values()) if (p.lost) clearTimeout(p.lost);
    this.toSockets(
      [...call.participants.values()].map((p) => p.socketId),
      { type: 'left', callId: call.id, reason },
    );
    // In Gruppen gibt es einen Eintrag im Chat, sobald alle Räume leer sind
    const session = this.sessions.get(call.conversationId);
    const last = call.kind === 'direct' || !this.callsOf(call.conversationId).length;
    if (last) this.sessions.delete(call.conversationId);
    await this.announce(call);
    if (!last) return;
    if (call.kind === 'direct' && !call.connectedAt) {
      await this.notifications.settleCall(call.conversationId, outcome === 'missed');
    }
    try {
      await this.chat.insertMessage(null, call.conversationId, call.workspaceId, 'system', '', {
        event: 'call',
        outcome,
        actorId: (session ?? call).starter.id,
        actorName: (session ?? call).starter.name,
        durationMs: endedAt - (session?.startedAt ?? call.connectedAt ?? call.startedAt),
        participants: (session ?? call).joined.size,
      });
    } catch (err) {
      // z. B. Gruppe inzwischen aufgelöst
      this.logger.debug(`Call entry not stored: ${(err as Error).message}`);
    }
  }

  // ------------------------------------------------------------ Vermitteln

  signal(socketId: string, to: string, data: unknown) {
    this.limit(`signal:${socketId}`, SIGNAL_LIMIT);
    const found = this.findBySocket(socketId);
    const target = found?.call.participants.get(to);
    if (!found || !target || target === found.p) throw new NotFoundException('Not in this call');
    if (!isValidSignal(data) || JSON.stringify(data).length > MAX_SIGNAL_CHARS) {
      throw new BadRequestException('Invalid signal');
    }
    this.toSockets([target.socketId], { type: 'signal', callId: found.call.id, from: found.p.peerId, data });
  }

  setState(socketId: string, state: { muted?: unknown; deafened?: unknown; hand?: unknown }) {
    this.limit(`signal:${socketId}`, SIGNAL_LIMIT);
    const found = this.findBySocket(socketId);
    if (!found) throw new NotFoundException('Not in this call');
    if (typeof state.muted === 'boolean') found.p.muted = state.muted;
    if (typeof state.deafened === 'boolean') found.p.deafened = state.deafened;
    if (typeof state.hand === 'boolean') found.p.hand = state.hand ? (found.p.hand ?? Date.now()) : null;
    void this.announce(found.call);
  }

  /** Darf die Person gerade etwas an alle geben (Sound, Musik, Bildschirm)? */
  assertCanShare(found: { call: Call; p: Participant }) {
    if (found.call.room.afkMinutes !== null) throw new ForbiddenException('This does not work in the AFK room');
    if (this.isSilenced(found.call, found.p.userId)) {
      throw new ForbiddenException('The group owner has muted you');
    }
  }

  /** Emoji neben dem Namen, ohne Ton. */
  react(socketId: string, emoji: string) {
    const found = this.findBySocket(socketId);
    if (!found) throw new NotFoundException('Not in this call');
    this.limit(`react:${found.p.userId}`, REACTION_LIMIT);
    if (!REACTIONS.includes(emoji)) throw new BadRequestException('Unknown reaction');
    this.toCall(found.call, { type: 'reaction', from: found.p.peerId, emoji });
  }

  /** Bildschirm teilen beginnen/beenden; das Bild selbst geht von Browser zu Browser. */
  async setScreen(socketId: string, workspaceId: string, on: boolean) {
    this.limit(`signal:${socketId}`, SIGNAL_LIMIT);
    const settings = await this.friends.chatSettings(workspaceId);
    const found = this.findBySocket(socketId);
    if (!found) throw new NotFoundException('Not in this call');
    const { call, p } = found;
    if (on) {
      if (!settings.screenShareEnabled) throw new ForbiddenException('Screen sharing is turned off');
      this.assertCanShare(found);
      if ([...call.participants.values()].some((o) => o !== p && o.screen)) {
        throw new BadRequestException('Someone else is already sharing their screen');
      }
    }
    if (p.screen === on) return;
    p.screen = on;
    void this.announce(call);
  }

  // ---------------------------------------------------------- Moderation

  /** Nur für die Person, der die Gruppe gehört; sie muss dafür nicht im Gespräch sein. */
  async moderate(
    userId: string,
    workspaceId: string,
    input: { conversationId: string; action: string; userId?: string; roomId?: string },
  ) {
    this.limit(`moderate:${userId}`, MODERATION_LIMIT);
    const user = await this.loadUser(userId, workspaceId);
    await assertExamChatOpen(userId);
    await this.chat.assertOwner(user, input.conversationId);
    const { conversationId, action } = input;
    const toRoom = ['move', 'gather'].includes(action)
      ? await this.rooms.get(conversationId, String(input.roomId))
      : null;
    const settings = await this.friends.chatSettings(workspaceId);
    const calls = this.callsOf(conversationId);
    const everyone = calls.flatMap((call) => [...call.participants.values()].map((p) => ({ call, p })));

    if (toRoom) {
      const moving = everyone.filter(
        ({ call, p }) => call.room.id !== toRoom.id && (action === 'gather' || p.userId === input.userId),
      );
      const there = this.calls.get(toRoom.id)?.participants.size ?? 0;
      if (there + moving.length > this.maxPeople(toRoom, 'group', settings)) {
        throw new BadRequestException('There is not enough space in this room');
      }
      // Der Browser wechselt selbst, dabei bleibt sein Mikrofon offen
      for (const { call, p } of moving) {
        this.toSockets([p.socketId], { type: 'move', callId: call.id, roomId: toRoom.id });
      }
      return;
    }

    const found = everyone.find(({ p }) => p.userId === input.userId);
    const session = this.sessions.get(conversationId);
    if (!found || !session) throw new NotFoundException('This person is not in the voice chat');
    const { call, p } = found;
    if (p.userId === userId) throw new BadRequestException('This does not work for yourself');
    switch (action) {
      case 'silence':
        session.silenced.add(p.userId);
        p.screen = false;
        break;
      case 'unsilence':
        session.silenced.delete(p.userId);
        break;
      case 'lowerHand':
        p.hand = null;
        break;
      case 'stopScreen':
        p.screen = false;
        break;
      case 'remove':
        session.removed.set(p.userId, Date.now() + REMOVED_MS);
        this.removeParticipant(call, p, 'removed');
        return;
      default:
        throw new BadRequestException('Unknown command');
    }
    void this.announce(call);
  }

  /** Räume geändert: laufende Gespräche anpassen und alle Mitglieder informieren. */
  async roomsChanged(conversationId: string) {
    const rooms = await this.rooms.list(conversationId);
    for (const call of this.callsOf(conversationId)) {
      const room = rooms.find((r) => r.id === call.room.id);
      if (!room) {
        void this.end(call, 'ended', 'roomDeleted');
        continue;
      }
      call.room = room;
      void this.announce(call);
    }
    this.toUsers(await filterExamChatOpen(await this.chat.memberIds(conversationId)), { type: 'rooms', conversationId, rooms });
  }

  limitMusic(userId: string) {
    this.limit(`music:${userId}`, MUSIC_LIMIT);
  }

  limitSound(userId: string) {
    this.limit(`sound:${userId}`, SOUND_LIMIT);
  }

  /** Soundboard: jeder Browser im Gespräch spielt den Sound selbst ab. */
  playSound(socketId: string, sound: CallSound) {
    const found = this.findBySocket(socketId);
    if (!found) throw new NotFoundException('Not in this call');
    this.assertCanShare(found);
    this.toCall(found.call, { type: 'sound', from: found.p.peerId, sound });
  }

  callOfUser(userId: string): Call | null {
    return (
      [...this.calls.values()].find((c) => [...c.participants.values()].some((p) => p.userId === userId)) ?? null
    );
  }

  inSameCall(a: string, b: string): boolean {
    return [...this.calls.values()].some((call) => {
      const ids = [...call.participants.values()].map((p) => p.userId);
      return ids.includes(a) && ids.includes(b);
    });
  }

  /** Laufende Anrufe in eigenen Unterhaltungen (nach dem Laden der Seite). */
  async active(user: User) {
    this.friends.assertCanUse(user);
    const items = [];
    let ring = null;
    for (const call of this.calls.values()) {
      if (call.workspaceId !== user.workspaceId) continue;
      if (!(await this.chat.memberIds(call.conversationId)).includes(user.id)) continue;
      items.push(this.toDto(call));
      if (call.ringing.has(user.id)) ring = this.ringDto(call);
    }
    return { items, ring, rooms: await this.rooms.listFor(await this.chat.groupIds(user.id)) };
  }

  // -------------------------------------------------------- Rechte prüfen

  /** Beginnt für jemanden eine Prüfung mit gesperrtem Chat, endet das Gespräch für die Person. */
  private async checkExams() {
    for (const call of [...this.calls.values()]) {
      const ids = new Set([...[...call.participants.values()].map((p) => p.userId), ...call.ringing]);
      for (const id of ids) {
        try {
          if (await isExamChatLocked(id)) this.kick(call, id, 'exam');
        } catch (err) {
          this.logger.warn(`Exam check failed: ${(err as Error).message}`);
        }
      }
    }
  }

  private kick(call: Call, userId: string, reason: LeaveReason) {
    this.stopRinging(call, [userId]);
    for (const p of [...call.participants.values()]) {
      if (p.userId === userId) this.removeParticipant(call, p, reason);
    }
  }

  /** Wer die Unterhaltung nicht mehr nutzen darf, fliegt aus dem Anruf. */
  @OnEvent(LT4_CHAT_ACCESS_CHANGED)
  async recheck(e?: { workspaceId?: string }) {
    for (const call of [...this.calls.values()]) {
      if (e?.workspaceId && call.workspaceId !== e.workspaceId) continue;
      const ids = new Set([...call.participants.values()].map((p) => p.userId));
      for (const id of [...ids, ...call.ringing]) {
        try {
          const user = await this.loadUser(id, call.workspaceId);
          const { role } = await this.chat.access(user, call.conversationId);
          for (const p of call.participants.values()) {
            if (p.userId === id) p.owner = call.kind === 'group' && role === 'owner';
          }
          if (!(await this.friends.chatSettings(call.workspaceId)).callsEnabled) {
            throw new ForbiddenException();
          }
        } catch (err) {
          // Nur klare Absagen zählen, kein kurzer Datenbankfehler
          if (!(err instanceof ForbiddenException || err instanceof NotFoundException)) continue;
          this.kick(call, id, 'noAccess');
        }
      }
    }
  }
}

/** Stelle, an der die Musik jetzt gerade sein müsste. */
export function musicPosition(m: CallMusic, now = Date.now()): number {
  return m.playing ? m.pos + (now - m.at) / 1000 : m.pos;
}

export function musicDto(m: CallMusic | null) {
  if (!m?.tracks.length) return null;
  return { tracks: m.tracks, index: m.index, playing: m.playing, pos: musicPosition(m) };
}
