// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Persönliche Ablage zu den Mini-Games: Spielstände und Konzepte (Entwürfe im Hardware-Tycoon, Decks bei Karten-Wesen).
//
// - Jede Person sieht nur ihre eigenen Einträge. Der Inhalt eines Spielstands geht nie an den Browser, weil
//   darin auch Verdecktes der Mitspielenden steht; die Liste zeigt nur die Kurzangaben (info).
// - Anders als das Spiel selbst hängt ein Eintrag nicht an der Chat-Nachricht und bleibt deshalb erhalten,
//   wenn die Speicherdauer des Chats abläuft.
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User } from '@docmost/db/types/entity.types';
import { FriendsService } from '../friends/friends.service';
import { GameRow, Seat } from './game-summary';
import { engineOf } from './registry';
import { GameOptions } from './types';

const MAX_SAVES = 20;
const MAX_AUTO = 5;
/** Spiele mit eigenen Entwürfen: Geräte im Hardware-Tycoon, Decks bei Karten-Wesen */
const CONCEPT_GAMES = ['tycoon', 'duel'];
const MAX_CONCEPTS = 100;
const MAX_CONCEPT_SIZE = 4000;
const json = (v: unknown) => sql`${JSON.stringify(v)}::text::jsonb` as any;
// eslint-disable-next-line no-control-regex
const clean = (name: string) => name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 60);

export interface SaveData {
  options: GameOptions;
  seats: Seat[];
  turnMinutes: number;
  state: any;
  /** Zeitpunkt des Speicherns in ms */
  at?: number;
}

@Injectable()
export class GameSavesService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly friends: FriendsService,
  ) {}

  async list(user: User, game: string) {
    this.friends.assertCanUse(user);
    const rows = await this.db
      .selectFrom('lt4GameSaves')
      .select(['id', 'kind', 'name', 'info', 'updatedAt'])
      .select(sql<unknown>`case when kind = 'concept' then data end`.as('data'))
      .where('userId', '=', user.id)
      .where('workspaceId', '=', user.workspaceId)
      .where('game', '=', game)
      .orderBy('updatedAt', 'desc')
      .execute();
    return { saves: rows.filter((r) => r.kind !== 'concept').map(({ data: _, ...r }) => r), concepts: rows.filter((r) => r.kind === 'concept') };
  }

  private snapshot(g: GameRow, userId: string): { data: SaveData; info: Record<string, unknown> } {
    const { undoLog: _, ...state } = g.state;
    return {
      data: { options: g.options, seats: g.seats, turnMinutes: g.turnMinutes, state, at: Date.now() },
      info: { ...engineOf(g.game).info?.(g.state, g.seats.findIndex((s) => s.u === userId)), players: g.seats.length },
    };
  }

  async save(user: User, g: GameRow, rawName: string) {
    const name = clean(rawName);
    if (!name) throw new BadRequestException('Please enter a name');
    if (g.status !== 'running' || !engineOf(g.game).saves) throw new BadRequestException('This game cannot be saved');
    await this.assertRoom(user, g.game, 'save', name, MAX_SAVES, 'You can keep at most 20 saved games. Delete an old one first.');
    const { data, info } = this.snapshot(g, user.id);
    await this.put(user.id, user.workspaceId, g.game, 'save', name, info, data, g.id);
    return { ok: true };
  }

  /** Automatischer Stand für alle, die mitspielen: einer pro Spiel, die neuesten fünf bleiben. */
  async auto(g: GameRow) {
    const people = g.seats.filter((s) => s.u && !s.left && s.guest === undefined).map((s) => s.u!);
    if (!people.length || !engineOf(g.game).saves) return;
    for (const userId of people) {
      const { data, info } = this.snapshot(g, userId);
      await this.put(userId, g.workspaceId, g.game, 'auto', g.id, info, data, g.id);
      await this.db
        .deleteFrom('lt4GameSaves')
        .where('userId', '=', userId)
        .where('game', '=', g.game)
        .where('kind', '=', 'auto')
        .where('id', 'not in', (q) =>
          q.selectFrom('lt4GameSaves').select('id').where('userId', '=', userId).where('game', '=', g.game).where('kind', '=', 'auto').orderBy('updatedAt', 'desc').limit(MAX_AUTO),
        )
        .execute();
    }
  }

  async saveConcept(user: User, game: string, rawName: string, data: Record<string, unknown>) {
    this.friends.assertCanUse(user);
    const name = clean(rawName);
    if (!name) throw new BadRequestException('Please enter a name');
    if (!CONCEPT_GAMES.includes(game) || JSON.stringify(data).length > MAX_CONCEPT_SIZE) throw new BadRequestException('This concept cannot be saved');
    await this.assertRoom(user, game, 'concept', name, MAX_CONCEPTS, 'You can keep at most 100 concepts. Delete an old one first.');
    await this.put(user.id, user.workspaceId, game, 'concept', name, {}, data, null);
    return { ok: true };
  }

  async open(user: User, id: string): Promise<{ game: string; data: SaveData }> {
    this.friends.assertCanUse(user);
    const row = await this.db
      .selectFrom('lt4GameSaves')
      .select(['game', 'data'])
      .where('id', '=', id)
      .where('userId', '=', user.id)
      .where('workspaceId', '=', user.workspaceId)
      .where('kind', 'in', ['save', 'auto'])
      .executeTakeFirst();
    if (!row) throw new NotFoundException('Saved game not found');
    return { game: row.game, data: row.data as unknown as SaveData };
  }

  async remove(user: User, id: string) {
    await this.db.deleteFrom('lt4GameSaves').where('id', '=', id).where('userId', '=', user.id).execute();
    return { ok: true };
  }

  private async assertRoom(user: User, game: string, kind: string, name: string, max: number, message: string) {
    const rows = await this.db.selectFrom('lt4GameSaves').select('name').where('userId', '=', user.id).where('game', '=', game).where('kind', '=', kind).execute();
    if (rows.length >= max && !rows.some((r) => r.name === name)) throw new BadRequestException(message);
  }

  /** Gleicher Name = überschreiben */
  private async put(userId: string, workspaceId: string, game: string, kind: string, name: string, info: unknown, data: unknown, sourceId: string | null) {
    await this.db
      .insertInto('lt4GameSaves')
      .values({ userId, workspaceId, game, kind, name, info: json(info), data: json(data), sourceId })
      .onConflict((c) => c.columns(['userId', 'game', 'kind', 'name']).doUpdateSet({ info: json(info), data: json(data), sourceId, updatedAt: new Date() }))
      .execute();
  }
}
