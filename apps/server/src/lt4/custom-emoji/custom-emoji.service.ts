// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Eigene Emojis des Arbeitsbereichs (Recht "emojis"). Auf den Seiten steht nur
// ein Schriftzeichen; das Bild dazu kommt als kleine Schrift (emoji-font.ts).
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User } from '@docmost/db/types/entity.types';
import { hasPermission } from '../roles/role-store';
import { buildEmojiFont, cleanPng, EMOJI_FIRST, EMOJI_LAST } from './emoji-font';

/** Obergrenze je Arbeitsbereich, damit der Emoji-Wähler flott bleibt */
export const MAX_EMOJIS = 300;

@Injectable()
export class CustomEmojiService {
  constructor(@InjectKysely() private readonly db: KyselyDB) {}

  private assertManage(user: User) {
    if (!hasPermission(user as any, 'emojis')) throw new ForbiddenException();
  }

  async list(user: User) {
    return this.db
      .selectFrom('lt4CustomEmojis as e')
      .leftJoin('users as u', 'u.id', 'e.creatorId')
      .select(['e.id', 'e.code', 'e.name', 'e.hidden', 'u.name as creatorName'])
      .where('e.workspaceId', '=', user.workspaceId)
      .where('e.deletedAt', 'is', null)
      .orderBy(sql`lower(e.name)`)
      .execute();
  }

  async create(user: User, name: string, image: string) {
    this.assertManage(user);
    const png = cleanPng(Buffer.from(image, 'base64'));
    if (!png) throw new BadRequestException('The picture could not be read.');
    return this.named(() =>
      this.db.transaction().execute(async (trx) => {
        // Nacheinander, damit zwei Uploads nicht dasselbe Zeichen bekommen
        await sql`SELECT pg_advisory_xact_lock(hashtext(${'lt4-emoji:' + user.workspaceId}))`.execute(trx);
        const { last, active } = await trx
          .selectFrom('lt4CustomEmojis')
          .select([
            sql<number | null>`max(code)`.as('last'),
            sql<number>`(count(*) FILTER (WHERE deleted_at IS NULL))::int`.as('active'),
          ])
          .where('workspaceId', '=', user.workspaceId)
          .executeTakeFirstOrThrow();
        if (active >= MAX_EMOJIS) throw new BadRequestException('There are already too many emojis.');
        const code = last === null ? EMOJI_FIRST : last + 1;
        if (code > EMOJI_LAST) throw new BadRequestException('There are already too many emojis.');
        return trx
          .insertInto('lt4CustomEmojis')
          .values({ workspaceId: user.workspaceId, creatorId: user.id, code, name, image: png })
          .returning(['id', 'code', 'name'])
          .executeTakeFirstOrThrow();
      }),
    );
  }

  async update(user: User, id: string, data: { name?: string; hidden?: boolean }) {
    this.assertManage(user);
    if (data.name === undefined && data.hidden === undefined) return;
    const res = await this.named(() =>
      this.db
        .updateTable('lt4CustomEmojis')
        .set({
          ...(data.name !== undefined && { name: data.name }),
          ...(data.hidden !== undefined && { hidden: data.hidden }),
        })
        .where('id', '=', id)
        .where('workspaceId', '=', user.workspaceId)
        .where('deletedAt', 'is', null)
        .executeTakeFirst(),
    );
    if (!Number(res.numUpdatedRows)) throw new NotFoundException('Emoji not found');
  }

  /** Bild weg, Zeichen bleibt vergeben: Sonst zeigten alte Seiten später ein fremdes Emoji. */
  async remove(user: User, id: string) {
    this.assertManage(user);
    const res = await this.db
      .updateTable('lt4CustomEmojis')
      .set({ image: null, deletedAt: new Date() })
      .where('id', '=', id)
      .where('workspaceId', '=', user.workspaceId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
    if (!Number(res.numUpdatedRows)) throw new NotFoundException('Emoji not found');
  }

  /** Schrift zu einem Emoji. Ohne Anmeldung abrufbar, die Id ist nicht erratbar. */
  async font(workspaceId: string, id: string): Promise<Buffer> {
    const row = await this.db
      .selectFrom('lt4CustomEmojis')
      .select(['code', 'image'])
      .where('id', '=', id)
      .where('workspaceId', '=', workspaceId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
    if (!row?.image) throw new NotFoundException('Emoji not found');
    return buildEmojiFont(row.image, row.code);
  }

  private async named<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (err: any) {
      if (err?.code === '23505' && err?.constraint_name === 'lt4_custom_emojis_name_unique') {
        throw new BadRequestException('There is already an emoji with this name.');
      }
      throw err;
    }
  }
}
