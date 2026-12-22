// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Erweiterter Zugriff für Gäste geteilter Links (v1.39.1): Mit einem zusätzlichen
// Passwort dürfen Gäste Kommentare und Notizen schreiben. Mehrere Passwörter pro Freigabe.
// Kommentare und Notizen von Gästen haben kein Konto (creator_id NULL), dafür:
//   guest_name        selbst gewählter Name
//   guest_id          Zufalls-ID des Browsers (für "meine eigenen" Einträge)
//   guest_password_id Passwort, mit dem geschrieben wurde (NULL = gelöscht)
import { Kysely, sql } from 'kysely';

const TABLES = ['comments', 'lt4_page_notes'];

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('lt4_share_settings')
    .addColumn('guest_write', 'boolean', (col) => col.notNull().defaultTo(false))
    .execute();

  await db.schema
    .createTable('lt4_share_guest_passwords')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_uuid_v7()`))
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('share_id', 'uuid', (col) =>
      col.notNull().references('shares.id').onDelete('cascade'),
    )
    .addColumn('label', 'varchar(60)', (col) => col.notNull())
    .addColumn('password_hash', 'text', (col) => col.notNull())
    .addColumn('creator_id', 'uuid', (col) => col.references('users.id').onDelete('set null'))
    .addColumn('last_used_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();
  await db.schema
    .createIndex('idx_lt4_share_guest_passwords_share')
    .on('lt4_share_guest_passwords')
    .column('share_id')
    .execute();

  for (const table of TABLES) {
    await db.schema
      .alterTable(table)
      .addColumn('guest_name', 'varchar(60)')
      .addColumn('guest_id', 'uuid')
      .addColumn('guest_password_id', 'uuid', (col) =>
        col.references('lt4_share_guest_passwords.id').onDelete('set null'),
      )
      .execute();
    await db.schema
      .createIndex(`idx_${table}_guest_password`)
      .on(table)
      .column('guest_password_id')
      .where('guest_password_id', 'is not', null)
      .execute();
  }

  await sql`ALTER TABLE lt4_page_notes ALTER COLUMN creator_id DROP NOT NULL`.execute(db);
  await sql`ALTER TABLE lt4_page_notes ADD CONSTRAINT lt4_page_notes_author_check
    CHECK (creator_id IS NOT NULL OR guest_name IS NOT NULL)`.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DELETE FROM lt4_page_notes WHERE creator_id IS NULL`.execute(db);
  await sql`ALTER TABLE lt4_page_notes DROP CONSTRAINT lt4_page_notes_author_check`.execute(db);
  await sql`ALTER TABLE lt4_page_notes ALTER COLUMN creator_id SET NOT NULL`.execute(db);
  await sql`DELETE FROM comments WHERE guest_name IS NOT NULL`.execute(db);
  for (const table of TABLES) {
    await db.schema
      .alterTable(table)
      .dropColumn('guest_password_id')
      .dropColumn('guest_id')
      .dropColumn('guest_name')
      .execute();
  }
  await db.schema.dropTable('lt4_share_guest_passwords').ifExists().execute();
  await db.schema.alterTable('lt4_share_settings').dropColumn('guest_write').execute();
}
