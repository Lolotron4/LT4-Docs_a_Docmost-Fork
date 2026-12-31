// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Musik-Bereich (v1.40.1): Playlisten pro Person und Alben für alle.
// lt4_music_files: hier hochgeladene Musik und Bilder, im normalen Speicher unter
// <workspace>/lt4-music/. lt4_music_tracks verweist auf eine solche Datei, einen
// Seiten-Anhang (nur Playlisten) oder einen Web-Stream.
import { Kysely, sql } from 'kysely';

const NEW_FOR_ALL = 'albums_create';
const NEW_FOR_MANAGERS = 'albums';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('lt4_music_files')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_uuid_v7()`))
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('user_id', 'uuid', (col) => col.references('users.id').onDelete('set null'))
    .addColumn('file_name', 'varchar', (col) => col.notNull())
    .addColumn('mime_type', 'varchar', (col) => col.notNull())
    .addColumn('file_size', 'bigint', (col) => col.notNull())
    .addColumn('storage_path', 'varchar', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('lt4_music_lists')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_uuid_v7()`))
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('type', 'varchar(10)', (col) =>
      col.notNull().check(sql`type IN ('playlist', 'album')`),
    )
    .addColumn('user_id', 'uuid', (col) => col.references('users.id').onDelete('set null'))
    .addColumn('title', 'varchar(120)', (col) => col.notNull())
    .addColumn('artist', 'varchar(120)', (col) => col.notNull().defaultTo(''))
    .addColumn('cover_file_id', 'uuid', (col) =>
      col.references('lt4_music_files.id').onDelete('set null'),
    )
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();
  await db.schema
    .createIndex('idx_lt4_music_lists_type')
    .on('lt4_music_lists')
    .columns(['workspace_id', 'type', 'user_id'])
    .execute();

  await db.schema
    .createTable('lt4_music_tracks')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_uuid_v7()`))
    .addColumn('list_id', 'uuid', (col) =>
      col.notNull().references('lt4_music_lists.id').onDelete('cascade'),
    )
    .addColumn('position', 'integer', (col) => col.notNull())
    .addColumn('file_id', 'uuid', (col) => col.references('lt4_music_files.id').onDelete('cascade'))
    .addColumn('attachment_id', 'uuid', (col) => col.references('attachments.id').onDelete('cascade'))
    .addColumn('stream_url', 'text')
    .addColumn('name', 'varchar(300)', (col) => col.notNull())
    .addColumn('artist', 'varchar(300)', (col) => col.notNull().defaultTo(''))
    .addColumn('duration_sec', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addCheckConstraint(
      'lt4_music_tracks_source_check',
      sql`num_nonnulls(file_id, attachment_id, stream_url) = 1`,
    )
    .execute();
  await db.schema
    .createIndex('idx_lt4_music_tracks_list')
    .on('lt4_music_tracks')
    .columns(['list_id', 'position'])
    .execute();
  await db.schema
    .createIndex('idx_lt4_music_tracks_file')
    .on('lt4_music_tracks')
    .column('file_id')
    .execute();
  await db.schema
    .createIndex('idx_lt4_music_tracks_attachment')
    .on('lt4_music_tracks')
    .column('attachment_id')
    .execute();

  // Alben anlegen darf erst einmal jede Rolle, fremde Alben ändern, wer auch fremde Dateien verwaltet
  await sql`
    UPDATE lt4_roles SET permissions = permissions || ${JSON.stringify([NEW_FOR_ALL])}::text::jsonb
    WHERE jsonb_typeof(permissions) = 'array' AND NOT permissions ? ${NEW_FOR_ALL}
  `.execute(db);
  await sql`
    UPDATE lt4_roles SET permissions = permissions || ${JSON.stringify([NEW_FOR_MANAGERS])}::text::jsonb
    WHERE jsonb_typeof(permissions) = 'array' AND permissions ? 'files'
      AND NOT permissions ? ${NEW_FOR_MANAGERS}
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  for (const perm of [NEW_FOR_ALL, NEW_FOR_MANAGERS]) {
    await sql`
      UPDATE lt4_roles SET permissions = permissions - ${perm}::text
      WHERE jsonb_typeof(permissions) = 'array'
    `.execute(db);
  }
  await db.schema.dropTable('lt4_music_tracks').ifExists().execute();
  await db.schema.dropTable('lt4_music_lists').ifExists().execute();
  await db.schema.dropTable('lt4_music_files').ifExists().execute();
}
