// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Eigene Emojis des Arbeitsbereichs. `code` ist das Schriftzeichen, das auf den
// Seiten gespeichert ist, und wird nie neu vergeben. Darum bleibt die Zeile nach
// dem Löschen ohne Bild stehen (deleted_at). Dazu das Rollenrecht "emojis".
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('lt4_custom_emojis')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_uuid_v7()`))
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('creator_id', 'uuid', (col) => col.references('users.id').onDelete('set null'))
    .addColumn('code', 'integer', (col) => col.notNull())
    .addColumn('name', 'varchar(32)', (col) => col.notNull())
    .addColumn('image', 'bytea')
    .addColumn('hidden', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('deleted_at', 'timestamptz')
    .addUniqueConstraint('lt4_custom_emojis_code_unique', ['workspace_id', 'code'])
    .execute();

  await sql`
    CREATE UNIQUE INDEX lt4_custom_emojis_name_unique
    ON lt4_custom_emojis (workspace_id, lower(name)) WHERE deleted_at IS NULL
  `.execute(db);

  await sql`
    UPDATE lt4_roles
    SET permissions = permissions || '["emojis"]'::jsonb
    WHERE jsonb_typeof(permissions) = 'array'
      AND permissions ? 'settings'
      AND NOT permissions ? 'emojis'
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    UPDATE lt4_roles SET permissions = permissions - 'emojis'
    WHERE jsonb_typeof(permissions) = 'array'
  `.execute(db);
  await db.schema.dropTable('lt4_custom_emojis').ifExists().execute();
}
