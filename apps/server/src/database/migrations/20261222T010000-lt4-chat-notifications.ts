// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Chat (v1.38.1): private Notizen über Freunde (lt4_friend_notes) und Reiter
// "Chat" in der Glocke. Pro Person und Unterhaltung gibt es höchstens eine
// ungelesene Chat-Benachrichtigung, weitere Nachrichten erhöhen deren Zähler.
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('lt4_friend_notes')
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('owner_id', 'uuid', (col) =>
      col.notNull().references('users.id').onDelete('cascade'),
    )
    .addColumn('about_id', 'uuid', (col) =>
      col.notNull().references('users.id').onDelete('cascade'),
    )
    .addColumn('note', 'text', (col) => col.notNull())
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addPrimaryKeyConstraint('lt4_friend_notes_pkey', ['owner_id', 'about_id'])
    .execute();

  await sql`
    CREATE UNIQUE INDEX idx_lt4_chat_notification_unread
    ON notifications (user_id, (data->>'conversationId'))
    WHERE type = 'lt4.chat_message' AND read_at IS NULL
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP INDEX IF EXISTS idx_lt4_chat_notification_unread`.execute(db);
  await sql`
    DELETE FROM notifications
    WHERE type IN ('lt4.chat_message', 'lt4.friend_request', 'lt4.friend_accepted')
  `.execute(db);
  await db.schema.dropTable('lt4_friend_notes').ifExists().execute();
}
