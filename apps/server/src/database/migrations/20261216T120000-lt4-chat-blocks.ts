// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Chat: Personen blockieren (lt4_user_blocks) und Rollenrecht "chat_all"
// (alle Personen anschreiben, ohne Freundschaft) für gespeicherte Rollen,
// die Mitglieder verwalten dürfen.
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('lt4_user_blocks')
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('blocker_id', 'uuid', (col) =>
      col.notNull().references('users.id').onDelete('cascade'),
    )
    .addColumn('blocked_id', 'uuid', (col) =>
      col.notNull().references('users.id').onDelete('cascade'),
    )
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addPrimaryKeyConstraint('lt4_user_blocks_pkey', ['blocker_id', 'blocked_id'])
    .execute();
  await db.schema
    .createIndex('idx_lt4_user_blocks_blocked')
    .on('lt4_user_blocks')
    .column('blocked_id')
    .execute();

  await sql`
    UPDATE lt4_roles
    SET permissions = permissions || '["chat_all"]'::jsonb
    WHERE jsonb_typeof(permissions) = 'array'
      AND permissions ? 'members'
      AND NOT permissions ? 'chat_all'
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    UPDATE lt4_roles
    SET permissions = permissions - 'chat_all'
    WHERE jsonb_typeof(permissions) = 'array'
  `.execute(db);
  await db.schema.dropTable('lt4_user_blocks').ifExists().execute();
}
