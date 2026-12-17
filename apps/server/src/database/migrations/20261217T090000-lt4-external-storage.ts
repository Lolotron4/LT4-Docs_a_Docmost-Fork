// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Externer Speicher:
//  - lt4_storage_targets: Speicherziele eines Arbeitsbereichs (WebDAV, SFTP, S3,
//    Dropbox, OneDrive, Google Drive, Server-Ordner). Zugangsdaten verschlüsselt.
//  - lt4_external_files: welche Datei (Pfad im Hauptspeicher) auf welchem Ziel
//    liegt. Fehlt ein Eintrag, liegt die Datei im Hauptspeicher.
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('lt4_storage_targets')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_uuid_v7()`))
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('name', 'varchar', (col) => col.notNull())
    .addColumn('type', 'varchar', (col) => col.notNull())
    .addColumn('config', 'text', (col) => col.notNull())
    .addColumn('enabled', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('status', 'varchar', (col) => col.notNull().defaultTo('unknown'))
    .addColumn('last_error', 'text')
    .addColumn('last_checked_at', 'timestamptz')
    .addColumn('creator_id', 'uuid', (col) => col.references('users.id').onDelete('set null'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();
  await db.schema
    .createIndex('idx_lt4_storage_targets_workspace')
    .on('lt4_storage_targets')
    .column('workspace_id')
    .execute();

  await db.schema
    .createTable('lt4_external_files')
    .addColumn('file_path', 'text', (col) => col.primaryKey())
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    // Ein Ziel mit Dateien lässt sich erst löschen, wenn alles zurückgeholt ist
    .addColumn('target_id', 'uuid', (col) =>
      col.notNull().references('lt4_storage_targets.id').onDelete('restrict'),
    )
    .addColumn('remote_ref', 'text', (col) => col.notNull())
    .addColumn('size', 'int8')
    .addColumn('mime_type', 'varchar')
    .addColumn('width', 'integer')
    .addColumn('height', 'integer')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();
  await db.schema
    .createIndex('idx_lt4_external_files_target')
    .on('lt4_external_files')
    .column('target_id')
    .execute();
  await db.schema
    .createIndex('idx_lt4_external_files_workspace')
    .on('lt4_external_files')
    .column('workspace_id')
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('lt4_external_files').ifExists().execute();
  await db.schema.dropTable('lt4_storage_targets').ifExists().execute();
}
