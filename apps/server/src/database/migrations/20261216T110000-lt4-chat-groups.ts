// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Chat 2: Unterhaltungen (Einzel- und Gruppenchats), Datei-/Sprach-/GIF-/
// Umfrage-Nachrichten.
//  - lt4_chat_conversations: kind 'direct' (zwei Freunde, pair_key eindeutig)
//    oder 'group' (Name, Ersteller).
//  - lt4_chat_members: Mitglieder mit Rolle (owner/member) und last_read_at.
//  - lt4_chat_messages: neue Spalten conversation_id, kind, data (jsonb).
//    Bestehende Nachrichten werden in Einzel-Unterhaltungen übernommen.
//  - lt4_chat_files: hochgeladene Dateien und Sprachnachrichten (eigene
//    Speicherdauer, Datei im Storage).
//  - lt4_chat_poll_votes: Stimmen in Chat-Umfragen.
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('lt4_chat_conversations')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_uuid_v7()`))
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('kind', 'varchar', (col) => col.notNull())
    .addColumn('name', 'varchar')
    .addColumn('pair_key', 'varchar')
    .addColumn('created_by', 'uuid', (col) => col.references('users.id').onDelete('set null'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('last_message_at', 'timestamptz')
    .execute();
  await db.schema
    .createIndex('uq_lt4_chat_conversations_pair')
    .on('lt4_chat_conversations')
    .columns(['workspace_id', 'pair_key'])
    .unique()
    .where(sql.ref('pair_key'), 'is not', null)
    .execute();

  await db.schema
    .createTable('lt4_chat_members')
    .addColumn('conversation_id', 'uuid', (col) =>
      col.notNull().references('lt4_chat_conversations.id').onDelete('cascade'),
    )
    .addColumn('user_id', 'uuid', (col) =>
      col.notNull().references('users.id').onDelete('cascade'),
    )
    .addColumn('role', 'varchar', (col) => col.notNull().defaultTo('member'))
    .addColumn('joined_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('last_read_at', 'timestamptz')
    .addPrimaryKeyConstraint('pk_lt4_chat_members', ['conversation_id', 'user_id'])
    .execute();
  await db.schema
    .createIndex('idx_lt4_chat_members_user')
    .on('lt4_chat_members')
    .column('user_id')
    .execute();

  await db.schema
    .alterTable('lt4_chat_messages')
    .addColumn('conversation_id', 'uuid', (col) =>
      col.references('lt4_chat_conversations.id').onDelete('cascade'),
    )
    .addColumn('kind', 'varchar', (col) => col.notNull().defaultTo('text'))
    .addColumn('data', 'jsonb')
    .execute();
  await sql`ALTER TABLE lt4_chat_messages ALTER COLUMN recipient_id DROP NOT NULL`.execute(db);
  await sql`ALTER TABLE lt4_chat_messages ALTER COLUMN sender_id DROP NOT NULL`.execute(db);

  // Bestehende Nachrichten in Einzel-Unterhaltungen übernehmen
  await sql`
    INSERT INTO lt4_chat_conversations (workspace_id, kind, pair_key, created_at, last_message_at)
    SELECT workspace_id, 'direct',
      LEAST(sender_id, recipient_id)::text || ':' || GREATEST(sender_id, recipient_id)::text,
      min(created_at), max(created_at)
    FROM lt4_chat_messages
    WHERE recipient_id IS NOT NULL
    GROUP BY workspace_id, LEAST(sender_id, recipient_id), GREATEST(sender_id, recipient_id)
  `.execute(db);
  await sql`
    UPDATE lt4_chat_messages m SET conversation_id = c.id
    FROM lt4_chat_conversations c
    WHERE c.workspace_id = m.workspace_id
      AND c.pair_key = LEAST(m.sender_id, m.recipient_id)::text || ':' || GREATEST(m.sender_id, m.recipient_id)::text
  `.execute(db);
  await sql`
    INSERT INTO lt4_chat_members (conversation_id, user_id, last_read_at)
    SELECT c.id, split_part(c.pair_key, ':', n)::uuid,
      -- Ungelesenes bleibt ungelesen: gelesen bis kurz vor der ältesten ungelesenen Nachricht
      -- (eine eigene Antwort danach zählt wie gelesen)
      COALESCE(
        (SELECT min(m.created_at) - interval '1 millisecond' FROM lt4_chat_messages m
          WHERE m.conversation_id = c.id
            AND m.recipient_id = split_part(c.pair_key, ':', n)::uuid
            AND m.read_at IS NULL
            AND NOT EXISTS (
              SELECT 1 FROM lt4_chat_messages r
              WHERE r.conversation_id = c.id
                AND r.sender_id = split_part(c.pair_key, ':', n)::uuid
                AND r.created_at > m.created_at
            )),
        now()
      )
    FROM lt4_chat_conversations c, (VALUES (1), (2)) AS v(n)
    WHERE c.kind = 'direct'
    ON CONFLICT DO NOTHING
  `.execute(db);
  await sql`DELETE FROM lt4_chat_messages WHERE conversation_id IS NULL`.execute(db);
  await sql`ALTER TABLE lt4_chat_messages ALTER COLUMN conversation_id SET NOT NULL`.execute(db);
  await db.schema
    .createIndex('idx_lt4_chat_messages_conv')
    .on('lt4_chat_messages')
    .columns(['conversation_id', 'created_at'])
    .execute();

  await db.schema
    .createTable('lt4_chat_files')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_uuid_v7()`))
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('conversation_id', 'uuid', (col) =>
      col.notNull().references('lt4_chat_conversations.id').onDelete('cascade'),
    )
    .addColumn('message_id', 'uuid')
    .addColumn('uploader_id', 'uuid', (col) => col.references('users.id').onDelete('set null'))
    .addColumn('file_name', 'varchar', (col) => col.notNull())
    .addColumn('mime_type', 'varchar', (col) => col.notNull())
    .addColumn('file_size', 'bigint', (col) => col.notNull())
    .addColumn('storage_path', 'varchar', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();
  await db.schema
    .createIndex('idx_lt4_chat_files_created')
    .on('lt4_chat_files')
    .column('created_at')
    .execute();
  await db.schema
    .createIndex('idx_lt4_chat_files_message')
    .on('lt4_chat_files')
    .column('message_id')
    .execute();

  await db.schema
    .createTable('lt4_chat_poll_votes')
    .addColumn('message_id', 'uuid', (col) =>
      col.notNull().references('lt4_chat_messages.id').onDelete('cascade'),
    )
    .addColumn('user_id', 'uuid', (col) =>
      col.notNull().references('users.id').onDelete('cascade'),
    )
    .addColumn('option_ids', 'jsonb', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addPrimaryKeyConstraint('pk_lt4_chat_poll_votes', ['message_id', 'user_id'])
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('lt4_chat_poll_votes').ifExists().execute();
  await db.schema.dropTable('lt4_chat_files').ifExists().execute();
  await sql`DELETE FROM lt4_chat_messages WHERE recipient_id IS NULL`.execute(db);
  await db.schema
    .alterTable('lt4_chat_messages')
    .dropColumn('conversation_id')
    .dropColumn('kind')
    .dropColumn('data')
    .execute();
  await db.schema.dropTable('lt4_chat_members').ifExists().execute();
  await db.schema.dropTable('lt4_chat_conversations').ifExists().execute();
}
