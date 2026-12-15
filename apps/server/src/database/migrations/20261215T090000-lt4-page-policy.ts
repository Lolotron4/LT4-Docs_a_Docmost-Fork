// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Seitenregeln im Rollensystem:
//  - neue Rollenrechte "pages_root" (Hauptseiten erstellen) und "pages_delete"
//    (Seiten direkt löschen). Bisher durfte das jede Person mit Schreibrecht,
//    darum bekommen alle vorhandenen Rollen beide Rechte.
//  - Seitenschutz pro Seite (nicht kopieren / offline / anderer Bereich / Export)
//  - Löschanfragen: Seiten zum Löschen markieren, ein Admin bestätigt
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  for (const perm of ['pages_root', 'pages_delete']) {
    await sql`
      UPDATE lt4_roles
      SET permissions = permissions || ${JSON.stringify([perm])}::text::jsonb
      WHERE jsonb_typeof(permissions) = 'array'
        AND NOT permissions ? ${perm}
    `.execute(db);
  }

  await db.schema
    .createTable('lt4_page_protection')
    .addColumn('page_id', 'uuid', (col) =>
      col.primaryKey().references('pages.id').onDelete('cascade'),
    )
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('no_copy', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('no_offline', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('no_other_space', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('no_export', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('include_children', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('updated_by_id', 'uuid', (col) =>
      col.references('users.id').onDelete('set null'),
    )
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('lt4_page_delete_requests')
    .addColumn('id', 'uuid', (col) =>
      col.primaryKey().defaultTo(sql`gen_uuid_v7()`),
    )
    .addColumn('page_id', 'uuid', (col) =>
      col.notNull().unique().references('pages.id').onDelete('cascade'),
    )
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('requested_by_id', 'uuid', (col) =>
      col.references('users.id').onDelete('set null'),
    )
    .addColumn('reason', 'text')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createIndex('idx_lt4_page_delete_requests_workspace')
    .on('lt4_page_delete_requests')
    .column('workspace_id')
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('lt4_page_delete_requests').execute();
  await db.schema.dropTable('lt4_page_protection').execute();
}
