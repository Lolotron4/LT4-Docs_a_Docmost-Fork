// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Freunde, Online-Status und Chat:
//  - lt4_friendships: Freundschaftsanfragen und Freundschaften. Ein Eintrag pro
//    Paar (requester -> addressee). status = 'pending' (offen) oder 'accepted'.
//  - lt4_chat_messages: Nachrichten zwischen zwei Freunden. Werden nach der
//    Speicherdauer (Standard 30 Tage) automatisch gelöscht.
//  - Rollenrechte: "friends" (Grundrecht: Freunde und Chat nutzen) für alle
//    gespeicherten Rollen, "presence_all" (Online-Status aller sehen) für
//    gespeicherte Rollen, die Mitglieder verwalten dürfen.
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('lt4_friendships')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_uuid_v7()`))
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('requester_id', 'uuid', (col) =>
      col.notNull().references('users.id').onDelete('cascade'),
    )
    .addColumn('addressee_id', 'uuid', (col) =>
      col.notNull().references('users.id').onDelete('cascade'),
    )
    .addColumn('status', 'varchar', (col) => col.notNull().defaultTo('pending'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('accepted_at', 'timestamptz')
    .execute();

  // Ein Paar nur einmal, egal wer angefragt hat
  await sql`
    CREATE UNIQUE INDEX uq_lt4_friendships_pair ON lt4_friendships
    (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id))
  `.execute(db);
  await db.schema
    .createIndex('idx_lt4_friendships_addressee')
    .on('lt4_friendships')
    .column('addressee_id')
    .execute();
  await db.schema
    .createIndex('idx_lt4_friendships_requester')
    .on('lt4_friendships')
    .column('requester_id')
    .execute();

  await db.schema
    .createTable('lt4_chat_messages')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_uuid_v7()`))
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('sender_id', 'uuid', (col) =>
      col.notNull().references('users.id').onDelete('cascade'),
    )
    .addColumn('recipient_id', 'uuid', (col) =>
      col.notNull().references('users.id').onDelete('cascade'),
    )
    .addColumn('body', 'text', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('read_at', 'timestamptz')
    .execute();

  await sql`
    CREATE INDEX idx_lt4_chat_messages_pair ON lt4_chat_messages
    (LEAST(sender_id, recipient_id), GREATEST(sender_id, recipient_id), created_at DESC)
  `.execute(db);
  await db.schema
    .createIndex('idx_lt4_chat_messages_unread')
    .on('lt4_chat_messages')
    .columns(['recipient_id', 'read_at'])
    .execute();
  await db.schema
    .createIndex('idx_lt4_chat_messages_created')
    .on('lt4_chat_messages')
    .column('created_at')
    .execute();

  await sql`
    UPDATE lt4_roles
    SET permissions = permissions || '["friends"]'::jsonb
    WHERE jsonb_typeof(permissions) = 'array'
      AND NOT permissions ? 'friends'
  `.execute(db);
  await sql`
    UPDATE lt4_roles
    SET permissions = permissions || '["presence_all"]'::jsonb
    WHERE jsonb_typeof(permissions) = 'array'
      AND permissions ? 'members'
      AND NOT permissions ? 'presence_all'
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    UPDATE lt4_roles
    SET permissions = permissions - 'friends' - 'presence_all'
    WHERE jsonb_typeof(permissions) = 'array'
  `.execute(db);
  await db.schema.dropTable('lt4_chat_messages').ifExists().execute();
  await db.schema.dropTable('lt4_friendships').ifExists().execute();
}
