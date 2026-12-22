// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Mini-Games im Chat (v1.40.0). Ein Spiel gehört zu einer Chat-Nachricht (kind 'game')
// und verschwindet mit ihr (Speicherdauer, Löschen).
//   seats   Plätze in Zugreihenfolge: [{ u: Personen-ID oder null, bot, left, away }]
//   state   Spielstand als JSON (Aufbau je Spiel, lt4/games/engines)
//   turn_at seit wann die Person am Zug ist
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('lt4_chat_games')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_uuid_v7()`))
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('conversation_id', 'uuid', (col) =>
      col.notNull().references('lt4_chat_conversations.id').onDelete('cascade'),
    )
    .addColumn('message_id', 'uuid', (col) =>
      col.references('lt4_chat_messages.id').onDelete('cascade'),
    )
    .addColumn('game', 'varchar(30)', (col) => col.notNull())
    .addColumn('options', 'jsonb', (col) => col.notNull())
    .addColumn('status', 'varchar(12)', (col) => col.notNull().defaultTo('open'))
    .addColumn('seats', 'jsonb', (col) => col.notNull())
    .addColumn('state', 'jsonb')
    .addColumn('seq', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('turn_minutes', 'integer', (col) => col.notNull().defaultTo(1440))
    .addColumn('result', 'jsonb')
    .addColumn('created_by', 'uuid', (col) => col.references('users.id').onDelete('set null'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('turn_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();
  await db.schema
    .createIndex('idx_lt4_chat_games_message')
    .on('lt4_chat_games')
    .column('message_id')
    .execute();
  await db.schema
    .createIndex('idx_lt4_chat_games_conversation')
    .on('lt4_chat_games')
    .columns(['conversation_id', 'status'])
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('lt4_chat_games').ifExists().execute();
  await sql`DELETE FROM lt4_chat_messages WHERE kind = 'game'`.execute(db);
  await sql`DELETE FROM notifications WHERE type = 'lt4.game_turn'`.execute(db);
}
