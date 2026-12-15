// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Seitenregeln, Teil 2:
//  - Seitenschutz "Nur Admins dürfen löschen" (no_delete)
//  - Seitenschutz und Löschen pro Bereich (gilt für alle Seiten des Bereichs)
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('lt4_page_protection')
    .addColumn('no_delete', 'boolean', (col) => col.notNull().defaultTo(false))
    .execute();

  await db.schema
    .createTable('lt4_space_page_policy')
    .addColumn('space_id', 'uuid', (col) =>
      col.primaryKey().references('spaces.id').onDelete('cascade'),
    )
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('no_copy', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('no_offline', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('no_other_space', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('no_export', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('no_delete', 'boolean', (col) => col.notNull().defaultTo(false))
    // Alle mit Schreibrecht dürfen in diesem Bereich direkt löschen (auch ohne Rollenrecht)
    .addColumn('direct_delete', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('updated_by_id', 'uuid', (col) =>
      col.references('users.id').onDelete('set null'),
    )
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('lt4_space_page_policy').execute();
  await db.schema.alterTable('lt4_page_protection').dropColumn('no_delete').execute();
}
