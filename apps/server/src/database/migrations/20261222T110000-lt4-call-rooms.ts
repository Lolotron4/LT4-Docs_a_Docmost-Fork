// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Feste Sprachräume in Gruppen (v1.40.0). Der erste Raum einer Gruppe hat die ID der
// Gruppe; er existiert immer und steht hier nur, wenn er umbenannt oder begrenzt wurde.
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('lt4_call_rooms')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_uuid_v7()`))
    .addColumn('conversation_id', 'uuid', (col) =>
      col.notNull().references('lt4_chat_conversations.id').onDelete('cascade'),
    )
    .addColumn('name', 'varchar', (col) => col.notNull())
    .addColumn('max_people', 'integer')
    // gesetzt = AFK-Raum; 0 = niemand wird von selbst dorthin verschoben
    .addColumn('afk_minutes', 'integer')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();
  await db.schema
    .createIndex('idx_lt4_call_rooms_conversation')
    .on('lt4_call_rooms')
    .columns(['conversation_id', 'created_at'])
    .execute();
  // Höchstens ein AFK-Raum pro Gruppe
  await sql`CREATE UNIQUE INDEX idx_lt4_call_rooms_afk ON lt4_call_rooms (conversation_id)
    WHERE afk_minutes IS NOT NULL`.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('lt4_call_rooms').ifExists().execute();
}
