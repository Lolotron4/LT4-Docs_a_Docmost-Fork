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
const MAX_SIGNAL_CHARS = 64_000;

/** Was der Dienst von einer Socket.io-Verbindung braucht. */
export interface CallSocket {
  id: string;
  connected: boolean;
}

interface Participant {
  peerId: string;
  userId: string;
  name: string | null;
  avatarUrl: string | null;
  socketId: string;
  muted: boolean;
  deafened: boolean;
  lost: NodeJS.Timeout | null;
}

type Outcome = 'ended' | 'missed' | 'declined';
type LeaveReason = 'ended' | 'declined' | 'missed' | 'moved' | 'noAccess' | 'exam';

interface Call {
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
}

export interface JoinInput {
  conversationId: string;
  /** nur beitreten, keinen neuen Anruf beginnen (Annehmen, Wiederverbinden) */
  existingOnly?: boolean;
  muted?: boolean;
  deafened?: boolean;
}

export function isValidSignal(data: any): boolean {
  if (!data || typeof data !== 'object') return false;
  const { description, candidate } = data;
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
  /** Unterhaltung -> laufender Anruf */
  private calls = new Map<string, Call>();
  private rates = new Map<string, number[]>();
  private timer: NodeJS.Timeout | null = null;
  private examTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly ws: WsGateway,
    private readonly users: UserRepo,
    private readonly friends: FriendsService,
    private readonly chat: ChatService,
    private readonly notifications: ChatNotificationService,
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

  private findBySocket(socketId: string) {
    for (const call of this.calls.values()) {
      for (const p of call.participants.values()) if (p.socketId === socketId) return { call, p };
    }
    return null;
  }

  toDto(call: Call) {
    return {
      id: call.id,
      conversationId: call.conversationId,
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
        lost: !!p.lost,
      })),
    };
  }

  private ringDto(call: Call) {
    return {
      callId: call.id,
      conversationId: call.conversationId,
      kind: call.kind,
      name: call.name,
      caller: call.starter,
    };
  }

  /** Neuer Stand an alle Mitglieder der Unterhaltung (Leiste, "Voice-Chat läuft"). */
  private async announce(call: Call) {
    const ended = this.calls.get(call.conversationId) !== call;
    try {
      const ids = new Set(await this.chat.memberIds(call.conversationId));
      for (const p of call.participants.values()) ids.add(p.userId);
      const open = await filterExamChatOpen(ids);
      // Inzwischen beendet? Dann hat end() den aktuellen Stand schon verschickt.
      if (!ended && this.calls.get(call.conversationId) !== call) return;
      this.toUsers(open, {
        type: 'call',
        conversationId: call.conversationId,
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
    let ring: string[] = [];
    if (!this.calls.has(conv.id) && !input.existingOnly) {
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
    let call = this.calls.get(conv.id);
    if (!call && input.existingOnly) throw new NotFoundException('This call has ended');
    const others = call ? [...call.participants.values()].filter((p) => p.userId !== userId) : [];
    const max = kind === 'direct' ? 2 : settings.callMaxParticipants;
    if (others.length >= max) throw new BadRequestException('This voice chat is full');

    this.leaveElsewhere(userId, conv.id, socket.id);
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
      };
      this.calls.set(conv.id, call);
    }
    // Schon dabei (anderer Tab oder Wiederverbinden): alten Platz ersetzen
    for (const p of [...call.participants.values()]) {
      if (p.userId !== userId) continue;
      if (p.lost) clearTimeout(p.lost);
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
      lost: null,
    };
    call.participants.set(me.peerId, me);
    call.joined.add(userId);
    const answered = call.participants.size > 1 && !call.connectedAt;
    if (answered) call.connectedAt = Date.now();
    this.stopRinging(call, [userId]);
    if (call.kind === 'direct' && answered) {
      this.stopRinging(call, [...call.ringing]);
      void this.notifications.settleCall(conv.id, false);
    }

    if (started) this.startRinging(call, user);
    void this.announce(call);
    return { peerId: me.peerId, call: this.toDto(call), ice: iceConfig(settings) };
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

  private leaveElsewhere(userId: string, conversationId: string, socketId: string) {
    for (const call of [...this.calls.values()]) {
      if (call.conversationId === conversationId) continue;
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
    const call = this.calls.get(conversationId);
    if (!call || call.workspaceId !== workspaceId || !call.ringing.has(userId)) return;
    this.stopRinging(call, [userId]);
    if (call.kind === 'direct' && !call.connectedAt) await this.end(call, 'declined');
  }

  private async end(call: Call, outcome: Outcome) {
    if (this.calls.get(call.conversationId) !== call) return;
    this.calls.delete(call.conversationId);
    this.stopRinging(call, [...call.ringing]);
    for (const p of call.participants.values()) if (p.lost) clearTimeout(p.lost);
    this.toSockets(
      [...call.participants.values()].map((p) => p.socketId),
      { type: 'left', callId: call.id, reason: outcome },
    );
    await this.announce(call);
    if (call.kind === 'direct' && !call.connectedAt) {
      await this.notifications.settleCall(call.conversationId, outcome === 'missed');
    }
    try {
      await this.chat.insertMessage(null, call.conversationId, call.workspaceId, 'system', '', {
        event: 'call',
        outcome,
        actorId: call.starter.id,
        actorName: call.starter.name,
        durationMs: Date.now() - (call.connectedAt ?? call.startedAt),
        participants: call.joined.size,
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

  setState(socketId: string, state: { muted?: unknown; deafened?: unknown }) {
    this.limit(`signal:${socketId}`, SIGNAL_LIMIT);
    const found = this.findBySocket(socketId);
    if (!found) throw new NotFoundException('Not in this call');
    if (typeof state.muted === 'boolean') found.p.muted = state.muted;
    if (typeof state.deafened === 'boolean') found.p.deafened = state.deafened;
    void this.announce(found.call);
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
    return { items, ring };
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
          await this.chat.access(user, call.conversationId);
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
