// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Notizen auf Seiten (v1.39.0): Klebezettel, sichtbar nur für mich ('private'),
// für alle mit Zugriff auf die Seite ('space') oder auch für Gäste ('public').
// anchor_id/pos_x/pos_y: Block, an dem der Zettel hängt; pos_y NULL = nicht angeheftet.
// pos_top: Höhe auf der ganzen Seite, falls der Block gelöscht wurde.
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('lt4_page_notes')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_uuid_v7()`))
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('page_id', 'uuid', (col) =>
      col.notNull().references('pages.id').onDelete('cascade'),
    )
    .addColumn('creator_id', 'uuid', (col) =>
      col.notNull().references('users.id').onDelete('cascade'),
    )
    .addColumn('visibility', 'varchar(10)', (col) =>
      col.notNull().check(sql`visibility IN ('private', 'space', 'public')`),
    )
    .addColumn('color', 'varchar(10)', (col) => col.notNull())
    .addColumn('text', 'text', (col) => col.notNull())
    .addColumn('anchor_id', 'varchar(64)')
    .addColumn('pos_x', 'double precision')
    .addColumn('pos_y', 'double precision')
    .addColumn('pos_top', 'double precision')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createIndex('idx_lt4_page_notes_page')
    .on('lt4_page_notes')
    .columns(['page_id', 'creator_id'])
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('lt4_page_notes').ifExists().execute();
}
