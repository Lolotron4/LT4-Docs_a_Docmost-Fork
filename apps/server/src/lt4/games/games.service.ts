// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Mini-Games im Chat: einladen, beitreten, ziehen, aufgeben, Computer-Mitspieler.
//
// - Aus dem Freunde-Menü geht es auch ohne Chat: Dann bekommt das Spiel eine eigene Unterhaltung der Art
//   'game' ("Spielrunde"). Sie hat nur Mitglieder und keine Nachrichten und taucht in keiner Chatliste auf.
// - Im Spiel-Block einer Seite gibt es mit "Zusammen" eine Partie für alle, auch für Gäste (page-games.ts).
// - Jeder Zug läuft in einer Transaktion mit gesperrter Zeile, der Server prüft die Regeln.
// - Nach jeder Änderung geht "lt4:chat" / type "game" an alle Mitglieder des Chats, nur mit
//   der Kurzfassung. Den Spielstand holt sich jede Person selbst (nur ihre eigene Sicht).
// - Computer-Züge und Zeitlimits laufen über einen Timer pro Spiel. Nach einem Neustart
//   werden sie für laufende Spiele neu gestellt.
import {
  BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit,
} from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User } from '@docmost/db/types/entity.types';
import { NotificationService } from '../../core/notification/notification.service';
import { WsGateway } from '../../ws/ws.gateway';
import { ChatService } from '../friends/chat.service';
import { FriendsService } from '../friends/friends.service';
import { cleanOptions, engineOf, GAME_IDS, hasEngine } from './registry';
import { GameEngine, GameError, GameResult, Rng } from './types';
import { canUndo, forgetUndo, moveWithUndo, undoCount, undoMove, undoRng } from './undo';
import { gameInvitesOf, GameRow, gamesOf, isRound, Seat, summarize } from './game-summary';
import { alsoReady, isShared, moveSeat, ownSeats, sharedSeats, viewSeat } from './shared-seats';
import { QuizPagesService } from './quiz-pages.service';
import { isExamChatLocked } from '../exam/exam-gate';
import { GameSavesService } from './game-saves.service';
import { findGameBlock, isGuest, mayReplace, PageKey, pageKey, Player } from './page-games';
import { PageGameAccessService } from './page-game-access.service';

export const GAME_TURN_TYPE = 'lt4.game_turn';
export const GAME_INVITE_TYPE = 'lt4.game_invite';
export const TURN_MINUTES = [5, 60, 1440];
/** Höchstens so viele Personen lassen sich auf einmal einladen (größtes Spiel: acht Plätze). */
export const MAX_INVITES = 7;
/** Wo gespielt wird: in einem Chat oder ohne Chat mit eingeladenen Personen */
export interface GameTarget {
  conversationId?: string;
  invite?: string[];
}
const MAX_GAMES_PER_CHAT = 20;
/** Bedenkzeit in Partien auf einer Seite: danach darf der Computer vertreten */
const PAGE_TURN_MINUTES = 5;
/** So lange bleibt eine Anfrage offen, wenn sich nichts tut, und so viele höchstens zugleich */
const WATCH_MS = 20_000;
const MAX_WATCHERS = 2000;
const BOT_DELAY_MS = 900;
/** Zeit für letzte Eingaben, die beim Ablauf noch unterwegs sind */
const DEADLINE_GRACE_MS = 1500;
/** So lange nach dem Zug erscheint "Du bist dran" in der Glocke, wenn niemand hinschaut. */
const NOTIFY_DELAY_MS = 20_000;

const rng: Rng = { int: (n) => randomInt(n) };
const json = (v: unknown) => sql`${JSON.stringify(v)}::text::jsonb` as any;
const auto = (s: Seat) => !!(s.bot || s.left || s.away);
const human = (s: Seat) => !s.bot && !s.left;
/** Design für einen Platz; Unbekanntes und Spiele ohne Designs ergeben den Standard. */
const lookOf = (e: GameEngine, look?: string): Pick<Seat, 'look'> => (look && e.looks?.includes(look) ? { look } : {});
/** Spiele, in denen jede Person für sich spielt (Solitär, Sudoku): aufgeben beendet nur das eigene. */
const solo = (e: GameEngine) => e.min === 1 && !e.bots && !e.leave;

@Injectable()
export class GamesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GamesService.name);
  private timers = new Map<string, NodeJS.Timeout>();
  private notifyTimers = new Map<string, NodeJS.Timeout>();
  /** zuletzt angesehen: "Person:Spiel" -> Zeit */
  private seen = new Map<string, number>();

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly chat: ChatService,
    private readonly friends: FriendsService,
    private readonly notifications: NotificationService,
    private readonly ws: WsGateway,
    private readonly quizPages: QuizPagesService,
    private readonly saves: GameSavesService,
    private readonly pages: PageGameAccessService,
  ) {}

  onModuleInit() {
    setTimeout(() => void this.resume(), 5000).unref?.();
  }

  onModuleDestroy() {
    for (const t of [...this.timers.values(), ...this.notifyTimers.values()]) clearTimeout(t);
    this.timers.clear();
    this.notifyTimers.clear();
  }

  private async resume() {
    try {
      const rows = await this.db.selectFrom('lt4ChatGames').selectAll().where('status', '=', 'running').where('game', 'in', GAME_IDS).execute();
      for (const r of rows) this.schedule(r as unknown as GameRow);
    } catch (err) {
      this.logger.warn(`Could not resume games: ${(err as Error).message}`);
    }
  }

  // ---------------------------------------------------------------- Helfer

  private assertCanUse(user: Player) {
    if (!isGuest(user)) this.friends.assertCanUse(user);
  }

  private async load(user: Player, id: string): Promise<GameRow & { page: PageKey | null }> {
    this.assertCanUse(user);
    const row = await this.db
      .selectFrom('lt4ChatGames')
      .selectAll()
      .where('id', '=', id)
      .where('workspaceId', '=', user.workspaceId)
      .executeTakeFirst();
    if (!row) throw new NotFoundException('Game not found');
    if (!hasEngine(row.game)) throw new BadRequestException('Unknown game');
    const page = row.messageId ? null : await this.pages.keyOf(row.conversationId);
    if (page) await this.pages.assertGame(user, page, row.conversationId);
    else if (isGuest(user)) throw new NotFoundException('Game not found');
    else await this.chat.access(user, row.conversationId, true);
    return { ...(row as unknown as GameRow), page };
  }

  private async assertEnabled(user: Player, game: string) {
    const st = await this.friends.chatSettings(user.workspaceId);
    if (!st.gamesEnabled || st.disabledGames.includes(game)) throw new ForbiddenException('This game is turned off');
  }

  /** Ändert ein Spiel unter Zeilensperre. fn gibt false zurück, wenn nichts zu tun ist. */
  private async change(id: string, fn: (g: GameRow, e: GameEngine) => boolean | void, quiet = false): Promise<GameRow | null> {
    let before: number[] = [];
    let mark: number | null = null;
    let wasOpen = false;
    const next = await this.db.transaction().execute(async (trx) => {
      const g = (await trx.selectFrom('lt4ChatGames').selectAll().where('id', '=', id).forUpdate().executeTakeFirst()) as unknown as GameRow;
      if (!g) return null;
      const e = engineOf(g.game);
      wasOpen = g.status === 'open';
      before = g.status === 'running' ? e.active(g.state) : [];
      mark = g.status === 'running' ? (e.checkpoint?.(g.state) ?? null) : null;
      try {
        if (fn(g, e) === false) return null;
      } catch (err) {
        if (err instanceof GameError) throw new BadRequestException(err.message);
        throw err;
      }
      if (g.status === 'running' && !g.result) {
        const result = e.result(g.state);
        if (result) this.finish(g, result);
      }
      g.turnAt = new Date();
      g.seq++;
      await trx
        .updateTable('lt4ChatGames')
        .set({
          status: g.status, seats: json(g.seats), state: g.state === null ? null : json(g.state), seq: g.seq,
          result: g.result === null ? null : json(g.result), turnAt: g.turnAt as any,
        })
        .where('id', '=', id)
        .execute();
      return g;
    });
    if (!next) return null;
    this.schedule(next);
    if (wasOpen && next.status !== 'open' && isRound(next)) await this.dropInvites(next.id);
    if (!quiet || next.status !== 'running') await this.emit(next);
    this.scheduleNotify(next, before);
    if (mark !== null && next.status === 'running' && engineOf(next.game).checkpoint!(next.state) !== mark) {
      await this.saves.auto(next).catch((err) => this.logger.warn(`Autosave failed: ${(err as Error).message}`));
    }
    return next;
  }

  private finish(g: GameRow, result: GameResult) {
    g.status = 'finished';
    g.result = result;
  }

  private async emit(g: GameRow) {
    const [game] = await summarize(this.db, [g]);
    await this.chat.emit(g.conversationId, { type: 'game', id: g.messageId, game });
    this.wake(g.conversationId);
  }

  /** Nächster Computer-Zug oder Ablauf eines Zeitlimits. */
  private schedule(g: GameRow) {
    const old = this.timers.get(g.id);
    if (old) clearTimeout(old);
    this.timers.delete(g.id);
    if (g.status !== 'running') return;
    const e = engineOf(g.game);
    const present = g.seats.some((s) => human(s) && !s.away);
    const bot = present && e.active(g.state).some((i) => auto(g.seats[i]));
    const deadline = e.deadline?.(g.state) ?? null;
    const waits = [
      ...(bot ? [e.botDelay?.(g.state) ?? BOT_DELAY_MS] : []),
      ...(deadline !== null ? [Math.max(0, deadline + DEADLINE_GRACE_MS - Date.now())] : []),
    ];
    if (!waits.length) return;
    const timer = setTimeout(() => {
      this.timers.delete(g.id);
      this.step(g.id).catch((err) => this.logger.warn(`Game ${g.id} (${g.game}): ${(err as Error).message}`));
    }, Math.min(...waits));
    timer.unref?.();
    this.timers.set(g.id, timer);
  }

  private async step(id: string) {
    await this.change(id, (g, e) => {
      if (g.status !== 'running') return false;
      const now = Date.now();
      const due = e.deadline?.(g.state);
      const chance = () => (canUndo(e, g.seats) ? undoRng(g.state) : rng);
      if (due && now >= due + DEADLINE_GRACE_MS && e.tick?.(g.state, now, chance())) return;
      const seat = e.active(g.state).find((i) => auto(g.seats[i]));
      if (seat === undefined) {
        this.schedule(g);
        return false;
      }
      const r = chance();
      e.move(g.state, seat, e.auto(g.state, seat, r), r, now);
    });
  }

  // ------------------------------------------------- "Du bist dran"-Hinweis

  private scheduleNotify(g: GameRow, before: number[]) {
    // An einem gemeinsamen Gerät sitzen alle davor
    if (isShared(g.seats)) return;
    const e = engineOf(g.game);
    const active = g.status === 'running' ? e.active(g.state) : [];
    if (active.length === 1 && before.length === 1 && active[0] === before[0]) return;
    const old = this.notifyTimers.get(g.id);
    if (old) clearTimeout(old);
    this.notifyTimers.delete(g.id);
    if (active.length !== 1 || auto(g.seats[active[0]]) || e.deadline?.(g.state)) return;
    const seat = active[0];
    const userId = g.seats[seat].u!;
    const since = Date.now();
    const timer = setTimeout(() => {
      this.notifyTimers.delete(g.id);
      this.notifyTurn(g.id, seat, userId, since).catch((err) => this.logger.warn(`Game notification failed: ${(err as Error).message}`));
    }, NOTIFY_DELAY_MS);
    timer.unref?.();
    this.notifyTimers.set(g.id, timer);
  }

  private async notifyTurn(id: string, seat: number, userId: string, since: number) {
    if ((this.seen.get(`${userId}:${id}`) ?? 0) >= since) return;
    const g = (await this.db.selectFrom('lt4ChatGames').selectAll().where('id', '=', id).executeTakeFirst()) as unknown as GameRow;
    if (!g || g.status !== 'running' || engineOf(g.game).active(g.state)[0] !== seat) return;
    const member = await this.db
      .selectFrom('lt4ChatMembers')
      .select('userId')
      .where('conversationId', '=', g.conversationId)
      .where('userId', '=', userId)
      .executeTakeFirst();
    if (!member || (await isExamChatLocked(userId))) return;
    const open = await this.db
      .selectFrom('notifications')
      .select('id')
      .where('userId', '=', userId)
      .where('type', '=', GAME_TURN_TYPE)
      .where('readAt', 'is', null)
      .where(sql<string>`data->>'gameId'`, '=', id)
      .executeTakeFirst();
    if (open) return;
    const prev = [...g.seats].find((s) => s.u && !s.guest && s.u !== userId)?.u ?? null;
    await this.notifications.create({
      userId, workspaceId: g.workspaceId, type: GAME_TURN_TYPE, actorId: prev,
      data: { gameId: id, game: g.game, conversationId: g.conversationId } as any,
    });
  }

  // --------------------------------------------- Einladungen ohne Chat

  private async notifyInvited(user: User, id: string, game: string, conversationId: string) {
    for (const userId of await this.chat.memberIds(conversationId)) {
      if (userId === user.id || (await isExamChatLocked(userId))) continue;
      await this.notifications
        .create({ userId, workspaceId: user.workspaceId, type: GAME_INVITE_TYPE, actorId: user.id, data: { gameId: id, game, conversationId } as any })
        .catch((err) => this.logger.warn(`Game invitation failed: ${(err as Error).message}`));
    }
  }

  /** Einladung erledigt (gestartet, zurückgezogen, abgelehnt): ungelesene Hinweise verschwinden. */
  private async dropInvites(id: string, userId?: string) {
    let q = this.db
      .deleteFrom('notifications')
      .where('type', '=', GAME_INVITE_TYPE)
      .where('readAt', 'is', null)
      .where(sql<string>`data->>'gameId'`, '=', id);
    if (userId) q = q.where('userId', '=', userId);
    const rows = await q.returning('userId').execute();
    if (rows.length) this.ws.server?.to(rows.map((r) => `user-${r.userId}`)).emit('notification', { type: GAME_INVITE_TYPE });
  }

  private async markSeen(userId: string, id: string) {
    const now = Date.now();
    if (this.seen.size > 5000) {
      for (const [k, t] of this.seen) if (now - t > 60 * 60_000) this.seen.delete(k);
    }
    this.seen.set(`${userId}:${id}`, now);
    const res = await this.db
      .updateTable('notifications')
      .set({ readAt: new Date() })
      .where('userId', '=', userId)
      .where('type', 'in', [GAME_TURN_TYPE, GAME_INVITE_TYPE])
      .where('readAt', 'is', null)
      .where(sql<string>`data->>'gameId'`, '=', id)
      .executeTakeFirst();
    if (Number(res.numUpdatedRows)) this.ws.server?.to(`user-${userId}`).emit('notification', { type: GAME_TURN_TYPE });
  }

  // --------------------------------------------------------------- Aktionen

  async create(user: User, input: GameTarget & { game: string; options?: unknown; bots?: number; turnMinutes?: number; look?: string; botLook?: string; local?: string[] }) {
    const e = await this.assertCanCreate(user, input, input.game);
    const options = cleanOptions(e, input.options);
    // Fragen aus Seiten jetzt laden, mit den Rechten der einladenden Person. Bis zum Start liegen sie im Spielstand.
    const extra = e.id === 'quizduel' && options.topic === 'pages' ? await this.quizPages.questions(user, String(options.pages)) : null;
    const people: Seat[] = input.local ? this.sharedSeats(e, user, input.local) : [{ u: user.id }];
    const bots = e.bots ? Math.min(Math.max(0, input.bots ?? 0), e.max - people.length) : 0;
    const seats: Seat[] = [
      ...people.map((s, i) => ({ ...s, ...lookOf(e, i ? input.botLook : input.look) })),
      ...Array.from({ length: bots }, () => ({ u: null, bot: true, ...lookOf(e, input.botLook) })),
    ];
    const row = await this.insert(user, input, e, options, seats, input.turnMinutes, extra);
    const members = row.round ? await this.chat.memberIds(row.conversationId) : null;
    // Voll besetzt (nur mit Computern), an einem Gerät oder niemand eingeladen: gleich starten
    const g = await this.change(row.id, (x, eng) => {
      if (x.seats.length === eng.max || input.local || (members?.length === 1 && x.seats.length >= eng.min)) this.begin(x, eng);
    });
    if (g?.status === 'open' && row.round) await this.notifyInvited(user, row.id, e.id, row.conversationId);
    return { id: row.id, status: g?.status };
  }

  private sharedSeats(e: GameEngine, user: User, names: string[]): Seat[] {
    try {
      return sharedSeats(e, user.id, names);
    } catch (err) {
      throw new BadRequestException((err as Error).message);
    }
  }

  private async assertCanCreate(user: User, target: GameTarget, game: string): Promise<GameEngine> {
    this.friends.assertCanUse(user);
    const conv = target.conversationId ? await this.chat.access(user, target.conversationId, true) : null;
    if (conv?.kind === 'game' && conv.pairKey) throw new ForbiddenException('Start the next round on the page');
    let e: GameEngine;
    try {
      e = engineOf(game);
    } catch {
      throw new BadRequestException('Unknown game');
    }
    await this.assertEnabled(user, e.id);
    this.chat.rateCheck(user.id);
    if (!conv || conv.kind === 'game') {
      await this.assertCanInvite(user, target, conv?.id);
      return e;
    }
    const { n } = await this.db
      .selectFrom('lt4ChatGames')
      .select(sql<string>`count(*)`.as('n'))
      .where('conversationId', '=', conv.id)
      .where('status', 'in', ['open', 'running'])
      .where('game', 'in', GAME_IDS)
      .executeTakeFirstOrThrow();
    if (Number(n) >= MAX_GAMES_PER_CHAT) throw new BadRequestException('Too many open games in this chat');
    return e;
  }

  /** Spiel ohne Chat: Wen darf man einladen, und sind nicht schon zu viele eigene Runden offen? */
  private async assertCanInvite(user: User, target: GameTarget, roundId?: string) {
    if (roundId) {
      // Noch eine Runde mit denselben Leuten: nicht, wenn inzwischen jemand jemanden blockiert hat
      const others = (await this.chat.memberIds(roundId)).filter((id) => id !== user.id);
      const { iBlocked, blockedMe } = await this.friends.blockSets(user.id, others);
      if (iBlocked.size || blockedMe.size) throw new ForbiddenException('You cannot play with everyone from this round anymore. Start a new game from the friends menu.');
    } else {
      const invite = this.inviteIds(user, target);
      const allowed = await this.friends.contactable(user, invite, 'start');
      if (invite.some((id) => !allowed.has(id))) throw new ForbiddenException('You can only invite people you are allowed to message');
    }
    const { n } = await this.db
      .selectFrom('lt4ChatGames')
      .select(sql<string>`count(*)`.as('n'))
      .where('createdBy', '=', user.id)
      .where('messageId', 'is', null)
      .where((eb) => eb.not(eb.exists(eb.selectFrom('lt4ChatConversations as c').select('c.id').whereRef('c.id', '=', 'lt4ChatGames.conversationId').where('c.pairKey', 'is not', null))))
      .where('status', 'in', ['open', 'running'])
      .where('game', 'in', GAME_IDS)
      .executeTakeFirstOrThrow();
    if (Number(n) >= MAX_GAMES_PER_CHAT) throw new BadRequestException('You have too many open games. Finish or give up one first.');
  }

  private inviteIds(user: User, target: GameTarget) {
    return [...new Set(target.invite ?? [])].filter((id) => id !== user.id);
  }

  /** Neue Spielrunde ohne Chat. */
  private async createRound(user: User, invite: string[]) {
    return this.db.transaction().execute(async (trx) => {
      const conv = await trx
        .insertInto('lt4ChatConversations')
        .values({ workspaceId: user.workspaceId, kind: 'game', createdBy: user.id })
        .returning(['id'])
        .executeTakeFirstOrThrow();
      await trx
        .insertInto('lt4ChatMembers')
        .values([user.id, ...invite].map((userId) => ({ conversationId: conv.id, userId, role: userId === user.id ? 'owner' : 'member' })))
        .execute();
      return conv.id;
    });
  }

  /** Legt das Spiel an, noch nicht gestartet: im Chat samt Nachricht, sonst in einer Spielrunde. */
  private async insert(user: User, target: GameTarget, e: GameEngine, options: GameRow['options'], seats: Seat[], turnMinutes?: number, state?: unknown) {
    const round = !target.conversationId || (await this.chat.access(user, target.conversationId, true)).kind === 'game';
    const conversationId = target.conversationId ?? (await this.createRound(user, this.inviteIds(user, target)));
    const row = await this.db
      .insertInto('lt4ChatGames')
      .values({
        workspaceId: user.workspaceId, conversationId, game: e.id, options: json(options), ...(state ? { state: json(state) } : {}),
        seats: json(seats), createdBy: user.id, turnMinutes: TURN_MINUTES.includes(turnMinutes!) ? turnMinutes! : 1440,
      })
      .returning(['id'])
      .executeTakeFirstOrThrow();
    if (round) return { id: row.id, conversationId, round };
    try {
      const message = await this.chat.insertMessage(user, conversationId, user.workspaceId, 'game', e.id, { gameId: row.id, game: e.id });
      await this.db.updateTable('lt4ChatGames').set({ messageId: message.id }).where('id', '=', row.id).execute();
    } catch (err) {
      await this.db.deleteFrom('lt4ChatGames').where('id', '=', row.id).execute();
      throw err;
    }
    return { id: row.id, conversationId, round };
  }

  /** Aktuellen Stand unter einem Namen merken. Nur wer mitspielt, darf das. */
  async save(user: User, id: string, name: string) {
    const g = await this.load(user, id);
    if (!g.seats.some((s) => s.u === user.id && human(s))) throw new ForbiddenException('You are not playing in this game');
    return this.saves.save(user, g, name);
  }

  /**
   * Spielstand fortsetzen. Wer damals mitspielte und in diesem Chat (oder eingeladen) ist, sitzt wieder auf dem
   * alten Platz, für alle anderen übernimmt der Computer.
   */
  async loadSave(user: User, saveId: string, where: GameTarget) {
    const { game, data } = await this.saves.open(user, saveId);
    // Ohne Chat kommen nur Eingeladene mit, die im Spielstand einen Platz haben
    const target: GameTarget = where.conversationId
      ? { conversationId: where.conversationId }
      : { invite: this.inviteIds(user, where).filter((id) => data.seats.some((s) => s.u === id && !s.left)) };
    const e = await this.assertCanCreate(user, target, game);
    const members = target.conversationId ? await this.chat.memberIds(target.conversationId) : [user.id, ...target.invite!];
    const seats: Seat[] = data.seats.map((s) => ({ u: s.u, ...(s.left || !members.includes(s.u!) ? { left: true } : {}) }));
    if (!seats.some((s) => s.u === user.id && human(s))) throw new BadRequestException('You are not playing in this saved game');
    e.reseat?.(data.state, seats.map(human));
    if (data.at) e.shift?.(data.state, Date.now() - data.at);
    const { id, conversationId, round } = await this.insert(user, target, e, data.options, seats, data.turnMinutes, data.state);
    await this.change(id, (g) => {
      g.status = 'running';
    });
    if (round) await this.notifyInvited(user, id, game, conversationId);
    return { id };
  }

  private begin(g: GameRow, e: GameEngine) {
    if (g.seats.length < e.min) throw new GameError('More players are needed');
    g.state = e.setup(g.seats.length, g.options, rng, Date.now(), g.state ?? undefined);
    g.status = 'running';
  }

  async join(user: Player, id: string, look?: string) {
    const row = await this.load(user, id);
    await this.assertEnabled(user, row.game);
    if (row.page) return this.joinPage(user, row, look);
    const { kind } = await this.chat.access(user as User, row.conversationId, true);
    const members = kind === 'game' ? await this.chat.memberIds(row.conversationId) : null;
    await this.change(id, (g, e) => {
      if (g.status !== 'open') throw new GameError('The game has already started');
      if (g.seats.some((s) => s.u === user.id)) return false;
      if (g.seats.length >= e.max) throw new GameError('The game is full');
      g.seats.push({ u: user.id, ...lookOf(e, look) });
      // Voll, oder alle Eingeladenen (im Einzelchat beide) sind da: los geht's
      const all = kind === 'direct' || !!members?.every((m) => g.seats.some((s) => s.u === m));
      if (g.seats.length === e.max || (all && g.seats.length >= e.min)) this.begin(g, e);
    });
    return { ok: true };
  }

  /** Einladung ohne Chat ablehnen: Die Person verlässt die Spielrunde. */
  async decline(user: User, id: string) {
    const row = await this.load(user, id);
    const mine = await gamesOf(this.db, user.id, user.workspaceId);
    if (!isRound(row) || row.status !== 'open' || mine.some((g) => g.conversationId === row.conversationId)) {
      throw new BadRequestException('This is not possible right now');
    }
    await this.db.deleteFrom('lt4ChatMembers').where('conversationId', '=', row.conversationId).where('userId', '=', user.id).execute();
    await this.dropInvites(id, user.id);
    // Neue Folgenummer, damit die anderen die Absage sehen
    await this.change(id, (x) => x.status === 'open');
    return { ok: true };
  }

  async start(user: Player, id: string, fill = false) {
    const { page } = await this.load(user, id);
    await this.change(id, (g, e) => {
      if (g.status !== 'open') throw new GameError('The game has already started');
      // Auf einer Seite gibt es keine einladende Person: Da startet, wer einen Platz hat
      if (page ? !g.seats.some((s) => s.u === user.id) : g.createdBy !== user.id) throw new GameError('Only the creator can start the game');
      if (page && fill && e.bots) while (g.seats.length < e.min) g.seats.push({ u: null, bot: true });
      this.begin(g, e);
    });
    return { ok: true };
  }

  /** Vor dem Start: Platz freigeben oder Einladung zurückziehen. Danach: aufgeben. */
  async leave(user: Player, id: string) {
    const { page } = await this.load(user, id);
    await this.change(id, (g, e) => {
      const own = ownSeats(g.seats, user.id);
      // Am gemeinsamen Gerät gibt auf, wer gerade dran ist
      const seat = (g.status === 'running' ? e.active(g.state).find((i) => own.includes(i)) : undefined) ?? own[0] ?? -1;
      if (g.status === 'open') {
        if (g.createdBy === user.id && !page) g.status = 'cancelled';
        else if (seat >= 0) g.seats.splice(seat, 1);
        else return false;
        if (!g.seats.some((s) => s.u)) g.status = 'cancelled';
        return;
      }
      if (g.status !== 'running' || seat < 0) return false;
      if (solo(e)) {
        if (!e.active(g.state).includes(seat)) return false;
        e.move(g.state, seat, e.auto(g.state, seat, rng), rng, Date.now());
        forgetUndo(g.state);
        return;
      }
      g.seats[seat].left = true;
      if (e.leave && e.leave(g.state, seat, g.seats.filter(human).length) !== false) {
        forgetUndo(g.state);
        return;
      }
      const rest = g.seats.map((s, i) => ({ s, i })).filter((x) => human(x.s));
      if (g.seats.length === 2) this.finish(g, { winners: [1 - seat], reason: 'The other side gave up' });
      else if (!rest.length) g.status = 'cancelled';
      else if (rest.length === 1 && !g.seats.some((s) => s.bot)) {
        this.finish(g, { winners: [rest[0].i], reason: 'All others gave up' });
      }
    });
    return { ok: true };
  }

  /** Abwesende Person vertreten lassen, sobald die Bedenkzeit um ist oder sie nicht mehr im Chat ist. */
  async replace(user: Player, id: string, seat: number) {
    const row = await this.load(user, id);
    const members = await this.db.selectFrom('lt4ChatMembers').select('userId').where('conversationId', '=', row.conversationId).execute();
    await this.change(id, (g, e) => {
      const s = g.seats[seat];
      if (g.status !== 'running' || !s || auto(s) || isShared(g.seats) || !g.seats.some((x) => x.u === user.id && human(x)) || s.u === user.id) {
        throw new GameError('This is not possible right now');
      }
      if (!e.active(g.state).includes(seat)) throw new GameError('This person does not have to move');
      const gone = !s.guest && !members.some((m) => m.userId === s.u);
      if (!gone && e.replaceable?.(g.state) === false) throw new GameError('This is not possible right now');
      if (!gone && Date.now() - new Date(g.turnAt).getTime() < g.turnMinutes * 60_000) {
        throw new GameError('This person still has time to move');
      }
      if (solo(e)) e.move(g.state, seat, e.auto(g.state, seat, rng), rng, Date.now());
      else s.away = true;
    });
    return { ok: true };
  }

  /**
   * Design der eigenen Figuren oder der Figuren des Computers ändern. Das ist kein Zug: Bedenkzeit, Rückgängig
   * und die Timer laufen unverändert weiter.
   */
  async setLook(user: Player, id: string, seat: number, look: string) {
    const row = await this.load(user, id);
    this.chat.rateCheck(user.id);
    if (!engineOf(row.game).looks?.includes(look)) throw new BadRequestException('This is not possible right now');
    const next = await this.db.transaction().execute(async (trx) => {
      const g = (await trx.selectFrom('lt4ChatGames').selectAll().where('id', '=', id).forUpdate().executeTakeFirst()) as unknown as GameRow;
      const s = g?.seats[seat];
      const mine = !!s && ownSeats(g.seats, user.id).includes(seat);
      const computer = !!s?.bot && g.seats.some((x) => x.u === user.id && human(x));
      if (!['open', 'running'].includes(g?.status) || (!mine && !computer)) throw new BadRequestException('This is not possible right now');
      if (s.look === look) return null;
      s.look = look;
      g.seq++;
      await trx.updateTable('lt4ChatGames').set({ seats: json(g.seats), seq: g.seq }).where('id', '=', id).execute();
      return g;
    });
    if (next) await this.emit(next);
    return { ok: true };
  }

  async comeBack(user: Player, id: string) {
    await this.load(user, id);
    await this.change(id, (g) => {
      const s = g.seats.find((x) => x.u === user.id);
      if (g.status !== 'running' || !s?.away) return false;
      s.away = false;
    });
    return { ok: true };
  }

  async move(user: Player, id: string, m: unknown) {
    const row = await this.load(user, id);
    const quiet = engineOf(row.game).quiet?.(m) ?? false;
    await this.change(
      id,
      (g, e) => {
        if (g.status !== 'running') throw new GameError('The game is over');
        const seat = moveSeat(e, g.state, g.seats, user.id);
        g.seats[seat].away = false;
        if (row.page) g.seats[seat].at = Date.now();
        for (const i of [seat, ...alsoReady(e, g.state, g.seats, user.id, seat, m)]) {
          if (canUndo(e, g.seats)) moveWithUndo(e, g.state, i, m, Date.now());
          else e.move(g.state, i, m, rng, Date.now());
        }
      },
      quiet !== false,
    );
    return quiet === true ? { ok: true } : this.get(user, id);
  }

  /** Letzten eigenen Zug zurücknehmen, samt der Computer-Züge danach. Geht auch nach dem Spielende. */
  async undo(user: Player, id: string) {
    await this.load(user, id);
    await this.change(id, (g, e) => {
      const seat = g.seats.findIndex((s) => s.u === user.id);
      const back = seat >= 0 && canUndo(e, g.seats) && ['running', 'finished'].includes(g.status) ? undoMove(g.state) : null;
      if (!back) throw new GameError('Nothing to undo');
      g.state = back;
      g.status = 'running';
      g.result = null;
      g.seats[seat].away = false;
    });
    return this.get(user, id);
  }

  async get(user: Player, id: string) {
    const g = await this.load(user, id);
    if (!isGuest(user)) await this.markSeen(user.id, id);
    const [game] = await summarize(this.db, [g]);
    const seat = viewSeat(engineOf(g.game), g.state, g.status === 'running', g.seats, user.id);
    // Vor dem Start liegen im Spielstand höchstens vorab geladene Fragen: nicht herausgeben
    const started = g.state !== null && g.status !== 'open';
    return {
      game,
      seat,
      now: Date.now(),
      view: !started ? null : engineOf(g.game).view(g.state, seat),
      /** so viele eigene Züge lassen sich zurücknehmen, null = in diesem Spiel nicht möglich */
      undo: seat !== null && started && canUndo(engineOf(g.game), g.seats) ? undoCount(g.state) : null,
    };
  }

  /** Offene und laufende Spiele der Person, zuerst die, in denen sie am Zug ist. */
  async mine(user: User) {
    this.friends.assertCanUse(user);
    const settings = await this.friends.chatSettings(user.workspaceId);
    if (!settings.gamesEnabled) return { items: [], invites: [] };
    const invites = await summarize(this.db, await gameInvitesOf(this.db, user.id, user.workspaceId, settings.disabledGames));
    const all = await summarize(this.db, await gamesOf(this.db, user.id, user.workspaceId));
    const items = all
      .filter((g) => g.seats.some((s) => !s.left && (s.userId === user.id || s.local !== null)))
      // Am gemeinsamen Gerät wartet niemand auf die angemeldete Person
      .map((g) => ({ ...g, myTurn: g.seats.every((s) => s.local === null) && g.active.some((i) => g.seats[i].userId === user.id) }));
    return { items: [...items.filter((g) => g.myTurn), ...items.filter((g) => !g.myTurn)], invites };
  }

  // ------------------------------------------------- Gemeinsames Spiel einer Seite

  /** Wer auf Neuigkeiten einer Partie wartet (Gäste haben keine Live-Verbindung): Unterhaltung -> Wartende */
  private watchers = new Map<string, Set<() => void>>();
  private watching = 0;

  private wake(key: string) {
    const waiting = this.watchers.get(key);
    this.watchers.delete(key);
    for (const fn of waiting ?? []) fn();
  }

  private wait(keys: string[], ms: number) {
    return new Promise<void>((resolve) => {
      this.watching++;
      const done = () => {
        clearTimeout(timer);
        for (const k of keys) {
          const set = this.watchers.get(k);
          if (set?.delete(done) && !set.size) this.watchers.delete(k);
        }
        this.watching--;
        resolve();
      };
      const timer = setTimeout(done, ms);
      timer.unref?.();
      for (const k of keys) {
        if (!this.watchers.has(k)) this.watchers.set(k, new Set());
        this.watchers.get(k)!.add(done);
      }
    });
  }

  private async pageGame(key: PageKey, workspaceId: string): Promise<GameRow | undefined> {
    return (await this.db
      .selectFrom('lt4ChatGames as g')
      .innerJoin('lt4ChatConversations as c', 'c.id', 'g.conversationId')
      .selectAll('g')
      .where('c.workspaceId', '=', workspaceId)
      .where('c.pairKey', '=', pageKey(key))
      .where('g.game', 'in', GAME_IDS)
      .orderBy('g.createdAt', 'desc')
      .limit(1)
      .executeTakeFirst()) as unknown as GameRow | undefined;
  }

  /** Die Partie eines Blocks, auch eine beendete: So sehen alle das Ergebnis, bis jemand neu beginnt. */
  async pageState(user: Player, key: PageKey) {
    this.assertCanUse(user);
    const { page, canEdit } = await this.pages.page(user, key.pageId);
    return this.describe(user, { ...key, pageId: page.id }, canEdit);
  }

  private async describe(user: Player, key: PageKey, canEdit: boolean) {
    const g = await this.pageGame(key, user.workspaceId);
    return {
      game: g ? (await summarize(this.db, [g]))[0] : null,
      meId: user.id,
      /** nur Gäste: zuletzt benutzter Name */
      guestName: isGuest(user) ? user.name : null,
      replace: !!g && mayReplace(g.seats, user.id, canEdit, Date.now()),
    };
  }

  /** Wie pageState, antwortet aber erst, wenn sich etwas geändert hat, spätestens nach ms. */
  async pageWatch(user: Player, key: PageKey, known: { id?: string | null; seq?: number }, ms = WATCH_MS) {
    this.assertCanUse(user);
    const { page, canEdit } = await this.pages.page(user, key.pageId);
    const at = { ...key, pageId: page.id };
    const same = (g?: GameRow) => (g?.id ?? null) === (known.id ?? null) && (!g || g.seq === known.seq);
    // Erst anmelden, dann nachsehen: Sonst ginge eine Änderung dazwischen verloren
    const g = await this.pageGame(at, user.workspaceId);
    if (this.watching >= MAX_WATCHERS) return { ...(await this.describe(user, at, canEdit)), busy: true };
    const change = this.wait([pageKey(at), ...(g ? [g.conversationId] : [])], ms);
    if (same(await this.pageGame(at, user.workspaceId))) await change;
    return this.describe(user, at, canEdit);
  }

  /** Neue Partie im Block anlegen. Läuft schon eine, an der andere noch spielen, bleibt es bei ihr. */
  async openPage(user: Player, key: PageKey, input: { game?: string; options?: unknown; bots?: number; look?: string }) {
    this.assertCanUse(user);
    const { page, canEdit } = await this.pages.page(user, key.pageId);
    const block = findGameBlock(page.content, key.blockId);
    // Wer schreiben darf, hat den Block vielleicht gerade erst eingestellt, und der gespeicherte Stand hinkt nach
    if (!canEdit && block?.mode !== 'together') throw new BadRequestException('The page is still being saved. Please try again in a few seconds.');
    const own = (canEdit || !!block?.choose) && !!input.game;
    const game = own ? input.game! : (block?.game ?? '');
    if (!game || !hasEngine(game)) throw new BadRequestException('Unknown game');
    const e = engineOf(game);
    if (e.max < 2) throw new BadRequestException('This game is for one person only');
    await this.assertEnabled(user, game);
    this.chat.rateCheck(user.id);
    const options = cleanOptions(e, own ? input.options : block!.options);
    let extra: unknown = null;
    if (e.id === 'quizduel' && options.topic === 'pages') {
      if (isGuest(user)) throw new ForbiddenException('The questions come from pages. Someone with an account has to start this game.');
      extra = await this.quizPages.questions(user, String(options.pages));
    }
    const bots = e.bots ? Math.min(Math.max(0, own ? (input.bots ?? 0) : block!.bots), e.max - 1) : 0;
    const seats: Seat[] = [
      { u: user.id, at: Date.now(), ...(isGuest(user) ? { guest: user.name } : {}), ...lookOf(e, input.look) },
      ...Array.from({ length: bots }, () => ({ u: null, bot: true })),
    ];
    const at = { ...key, pageId: page.id };
    const member = isGuest(user) ? null : user.id;
    await this.db.insertInto('lt4ChatConversations').values({ workspaceId: user.workspaceId, kind: 'game', pairKey: pageKey(at) }).onConflict((oc) => oc.doNothing()).execute();
    const made = await this.db.transaction().execute(async (trx) => {
      const conv = await trx
        .selectFrom('lt4ChatConversations')
        .select('id')
        .where('workspaceId', '=', user.workspaceId)
        .where('pairKey', '=', pageKey(at))
        .forUpdate()
        .executeTakeFirstOrThrow();
      const old = (await trx.selectFrom('lt4ChatGames').selectAll().where('conversationId', '=', conv.id).forUpdate().execute()) as unknown as GameRow[];
      const busy = old.find((g) => ['open', 'running'].includes(g.status));
      if (busy && !mayReplace(busy.seats, user.id, canEdit, Date.now())) return null;
      await trx.deleteFrom('lt4ChatGames').where('conversationId', '=', conv.id).execute();
      await trx.deleteFrom('lt4ChatMembers').where('conversationId', '=', conv.id).execute();
      if (member) await trx.insertInto('lt4ChatMembers').values({ conversationId: conv.id, userId: member, role: 'member' }).execute();
      const row = await trx
        .insertInto('lt4ChatGames')
        .values({
          workspaceId: user.workspaceId, conversationId: conv.id, game: e.id, options: json(options), ...(extra ? { state: json(extra) } : {}),
          seats: json(seats), createdBy: member, turnMinutes: PAGE_TURN_MINUTES,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      return { id: row.id, old: old.map((g) => g.id) };
    });
    if (!made) throw new BadRequestException('Others are still playing here. You can watch until they are done.');
    for (const id of made.old) this.forget(id);
    await this.change(made.id, (g, eng) => {
      if (g.seats.length === eng.max) this.begin(g, eng);
    });
    this.wake(pageKey(at));
    return this.describe(user, at, canEdit);
  }

  private forget(id: string) {
    for (const timers of [this.timers, this.notifyTimers]) {
      clearTimeout(timers.get(id));
      timers.delete(id);
    }
  }

  private async joinPage(user: Player, row: GameRow, look?: string) {
    await this.change(row.id, (g, e) => {
      if (g.status !== 'open') throw new GameError('The game has already started');
      if (g.seats.some((s) => s.u === user.id)) return false;
      if (g.seats.length >= e.max) throw new GameError('The game is full');
      g.seats.push({ u: user.id, at: Date.now(), ...(isGuest(user) ? { guest: user.name } : {}), ...lookOf(e, look) });
      if (g.seats.length === e.max) this.begin(g, e);
    });
    if (!isGuest(user)) {
      await this.db
        .insertInto('lt4ChatMembers')
        .values({ conversationId: row.conversationId, userId: user.id, role: 'member' })
        .onConflict((oc) => oc.columns(['conversationId', 'userId']).doNothing())
        .execute();
    }
    return { ok: true };
  }
}
