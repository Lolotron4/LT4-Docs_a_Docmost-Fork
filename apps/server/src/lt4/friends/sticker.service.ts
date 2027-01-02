// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Sticker für den Freunde-Chat. Sie gehören dem ganzen Arbeitsbereich und werden
// mit dem Recht "emojis" verwaltet. In der Nachricht steht nur die Id mit Name und
// Größe; nach dem Löschen zeigt der Chat dort einen Hinweis statt des Bildes.
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB, KyselyTransaction } from '@docmost/db/types/kysely.types';
import { User } from '@docmost/db/types/entity.types';
import { hasPermission } from '../roles/role-store';
import { readStickerImage } from './sticker-image';

export const MAX_STICKERS = 200;
/** gilt auch für Gruppen */
export const MAX_STICKER_NAME = 40;
export const MAX_GROUPS = 30;

export function cleanStickerName(raw: string): string {
  return [...raw.replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, MAX_STICKER_NAME).join('').trim();
}

@Injectable()
export class StickerService {
  constructor(@InjectKysely() private readonly db: KyselyDB) {}

  private canManage(user: User) {
    return hasPermission(user as any, 'emojis');
  }

  private assertManage(user: User) {
    if (!this.canManage(user)) throw new ForbiddenException();
  }

  private assertSee(user: User) {
    if (!this.canManage(user) && !hasPermission(user as any, 'friends')) throw new ForbiddenException();
  }

  private name(raw: string) {
    const name = cleanStickerName(raw);
    if (!name) throw new BadRequestException('Please enter a name');
    return name;
  }

  async groups(user: User) {
    this.assertSee(user);
    return this.db
      .selectFrom('lt4StickerGroups')
      .select(['id', 'name'])
      .where('workspaceId', '=', user.workspaceId)
      .orderBy('position')
      .orderBy('createdAt')
      .execute();
  }

  async createGroup(user: User, rawName: string) {
    this.assertManage(user);
    const name = this.name(rawName);
    return this.named(() =>
      this.db.transaction().execute(async (trx) => {
        await this.lock(trx, user.workspaceId);
        const { n, last } = await trx
          .selectFrom('lt4StickerGroups')
          .select([sql<number>`count(*)::int`.as('n'), sql<number>`coalesce(max(position), 0)`.as('last')])
          .where('workspaceId', '=', user.workspaceId)
          .executeTakeFirstOrThrow();
        if (n >= MAX_GROUPS) throw new BadRequestException('There are already too many groups.');
        return trx
          .insertInto('lt4StickerGroups')
          .values({ workspaceId: user.workspaceId, name, position: last + 1 })
          .returning(['id', 'name'])
          .executeTakeFirstOrThrow();
      }),
    );
  }

  async renameGroup(user: User, id: string, rawName: string) {
    this.assertManage(user);
    const name = this.name(rawName);
    const res = await this.named(() =>
      this.db
        .updateTable('lt4StickerGroups')
        .set({ name })
        .where('id', '=', id)
        .where('workspaceId', '=', user.workspaceId)
        .executeTakeFirst(),
    );
    if (!Number(res.numUpdatedRows)) throw new NotFoundException('Group not found');
  }

  /** Neue Reihenfolge; fehlende Gruppen (gerade von anderen angelegt) bleiben hinten. */
  async orderGroups(user: User, ids: string[]) {
    this.assertManage(user);
    await this.db.transaction().execute(async (trx) => {
      await this.lock(trx, user.workspaceId);
      const rows = await trx
        .selectFrom('lt4StickerGroups')
        .select('id')
        .where('workspaceId', '=', user.workspaceId)
        .orderBy('position')
        .execute();
      const known = rows.map((r) => r.id);
      const order = [...new Set([...ids.filter((id) => known.includes(id)), ...known])];
      for (const [i, id] of order.entries()) {
        await trx.updateTable('lt4StickerGroups').set({ position: i + 1 }).where('id', '=', id).execute();
      }
    });
  }

  /** Die Sticker bleiben und stehen danach ohne Gruppe da. */
  async removeGroup(user: User, id: string) {
    this.assertManage(user);
    const res = await this.db
      .deleteFrom('lt4StickerGroups')
      .where('id', '=', id)
      .where('workspaceId', '=', user.workspaceId)
      .executeTakeFirst();
    if (!Number(res.numDeletedRows)) throw new NotFoundException('Group not found');
  }

  /** Nacheinander, damit gleichzeitige Änderungen Obergrenzen und Reihenfolge einhalten */
  private async lock(trx: KyselyTransaction, workspaceId: string) {
    await sql`SELECT pg_advisory_xact_lock(hashtext(${'lt4-sticker:' + workspaceId}))`.execute(trx);
  }

  private async named<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (err: any) {
      if (err?.code === '23505' && err?.constraint_name === 'lt4_sticker_groups_name_unique') {
        throw new BadRequestException('There is already a group with this name.');
      }
      throw err;
    }
  }

  private async assertGroup(workspaceId: string, id: string | null | undefined) {
    if (!id) return;
    const row = await this.db
      .selectFrom('lt4StickerGroups')
      .select('id')
      .where('id', '=', id)
      .where('workspaceId', '=', workspaceId)
      .executeTakeFirst();
    if (!row) throw new NotFoundException('Group not found');
  }

  /** Ausgeblendete sieht nur, wer Sticker verwaltet. */
  async list(user: User) {
    this.assertSee(user);
    let q = this.db
      .selectFrom('lt4Stickers as s')
      .leftJoin('users as u', 'u.id', 's.creatorId')
      .select(['s.id', 's.name', 's.width', 's.height', 's.hidden', 's.groupId', 'u.name as creatorName'])
      .where('s.workspaceId', '=', user.workspaceId)
      .orderBy(sql`lower(s.name)`)
      .orderBy('s.id');
    if (!this.canManage(user)) q = q.where('s.hidden', '=', false);
    return q.execute();
  }

  async create(user: User, rawName: string, data: Buffer, groupId: string | null) {
    this.assertManage(user);
    const name = this.name(rawName);
    const img = readStickerImage(data);
    if (!img) throw new BadRequestException('The picture could not be read.');
    await this.assertGroup(user.workspaceId, groupId);
    return this.db.transaction().execute(async (trx) => {
      await this.lock(trx, user.workspaceId);
      const { n } = await trx
        .selectFrom('lt4Stickers')
        .select(sql<number>`count(*)::int`.as('n'))
        .where('workspaceId', '=', user.workspaceId)
        .executeTakeFirstOrThrow();
      if (n >= MAX_STICKERS) throw new BadRequestException('There are already too many stickers.');
      return trx
        .insertInto('lt4Stickers')
        .values({ workspaceId: user.workspaceId, creatorId: user.id, groupId, name, ...img, image: data })
        .returning(['id', 'name', 'width', 'height', 'hidden', 'groupId'])
        .executeTakeFirstOrThrow();
    });
  }

  async update(user: User, id: string, data: { name?: string; hidden?: boolean; groupId?: string | null }) {
    this.assertManage(user);
    if (data.name === undefined && data.hidden === undefined && data.groupId === undefined) return;
    await this.assertGroup(user.workspaceId, data.groupId);
    const res = await this.db
      .updateTable('lt4Stickers')
      .set({
        ...(data.name !== undefined && { name: this.name(data.name) }),
        ...(data.hidden !== undefined && { hidden: data.hidden }),
        ...(data.groupId !== undefined && { groupId: data.groupId }),
      })
      .where('id', '=', id)
      .where('workspaceId', '=', user.workspaceId)
      .executeTakeFirst();
    if (!Number(res.numUpdatedRows)) throw new NotFoundException('Sticker not found');
  }

  async remove(user: User, id: string) {
    this.assertManage(user);
    const res = await this.db
      .deleteFrom('lt4Stickers')
      .where('id', '=', id)
      .where('workspaceId', '=', user.workspaceId)
      .executeTakeFirst();
    if (!Number(res.numDeletedRows)) throw new NotFoundException('Sticker not found');
  }

  async image(user: User, id: string) {
    this.assertSee(user);
    const row = await this.db
      .selectFrom('lt4Stickers')
      .select(['mime', 'image'])
      .where('id', '=', id)
      .where('workspaceId', '=', user.workspaceId)
      .executeTakeFirst();
    if (!row) throw new NotFoundException('Sticker not found');
    return row;
  }

  /** Was in der Chat-Nachricht steht. */
  async forMessage(workspaceId: string, id: string) {
    const row = await this.db
      .selectFrom('lt4Stickers')
      .select(['id as stickerId', 'name', 'width', 'height'])
      .where('id', '=', id)
      .where('workspaceId', '=', workspaceId)
      .where('hidden', '=', false)
      .executeTakeFirst();
    if (!row) throw new NotFoundException('Sticker not found');
    return row;
  }
}
