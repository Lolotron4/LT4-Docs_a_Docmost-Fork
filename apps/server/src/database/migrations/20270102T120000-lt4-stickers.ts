// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Sticker des Arbeitsbereichs für den Freunde-Chat. Verwaltet werden sie mit
// demselben Recht wie die eigenen Emojis ("emojis").
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('lt4_sticker_groups')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_uuid_v7()`))
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('name', 'varchar(40)', (col) => col.notNull())
    .addColumn('position', 'integer', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await sql`
    CREATE UNIQUE INDEX lt4_sticker_groups_name_unique
    ON lt4_sticker_groups (workspace_id, lower(name))
  `.execute(db);

  await db.schema
    .createTable('lt4_stickers')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_uuid_v7()`))
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('creator_id', 'uuid', (col) => col.references('users.id').onDelete('set null'))
    // ohne Gruppe = "Weitere Sticker"
    .addColumn('group_id', 'uuid', (col) =>
      col.references('lt4_sticker_groups.id').onDelete('set null'),
    )
    .addColumn('name', 'varchar(40)', (col) => col.notNull())
    .addColumn('mime', 'varchar(20)', (col) => col.notNull())
    .addColumn('width', 'integer', (col) => col.notNull())
    .addColumn('height', 'integer', (col) => col.notNull())
    .addColumn('image', 'bytea', (col) => col.notNull())
    .addColumn('hidden', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createIndex('lt4_stickers_workspace_idx')
    .on('lt4_stickers')
    .column('workspace_id')
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('lt4_stickers').ifExists().execute();
  await db.schema.dropTable('lt4_sticker_groups').ifExists().execute();
}
