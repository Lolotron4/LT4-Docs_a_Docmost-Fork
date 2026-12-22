// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Hausaufgaben-Kalender (v1.40.0).
// lt4_homework: ein Eintrag für eine Gruppe, einen Bereich oder (beides NULL) nur
// für die Person selbst. lt4_homework_state: pro Person erledigt/erinnert.
// Das neue Rollenrecht "homework" bekommen Rollen, die schon alle Abgaben verwalten.
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('lt4_homework')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_uuid_v7()`))
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('kind', 'varchar(10)', (col) =>
      col.notNull().check(sql`kind IN ('homework', 'exam', 'event')`),
    )
    .addColumn('title', 'varchar(200)', (col) => col.notNull())
    .addColumn('subject', 'varchar(60)')
    .addColumn('color', 'varchar(10)', (col) => col.notNull())
    .addColumn('description', 'text')
    .addColumn('due_date', 'date', (col) => col.notNull())
    .addColumn('due_time', 'varchar(5)')
    .addColumn('group_id', 'uuid', (col) => col.references('groups.id').onDelete('cascade'))
    .addColumn('space_id', 'uuid', (col) => col.references('spaces.id').onDelete('cascade'))
    .addColumn('page_id', 'uuid', (col) => col.references('pages.id').onDelete('set null'))
    .addColumn('creator_id', 'uuid', (col) => col.references('users.id').onDelete('set null'))
    // Zuletzt angekündigt (neu/verschoben): dann keine Erinnerung direkt hinterher
    .addColumn('announced_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addCheckConstraint('lt4_homework_target_check', sql`group_id IS NULL OR space_id IS NULL`)
    .execute();

  await db.schema
    .createIndex('idx_lt4_homework_due')
    .on('lt4_homework')
    .columns(['workspace_id', 'due_date'])
    .execute();

  await db.schema
    .createTable('lt4_homework_state')
    .addColumn('homework_id', 'uuid', (col) =>
      col.notNull().references('lt4_homework.id').onDelete('cascade'),
    )
    .addColumn('user_id', 'uuid', (col) =>
      col.notNull().references('users.id').onDelete('cascade'),
    )
    .addColumn('done_at', 'timestamptz')
    .addColumn('reminded_at', 'timestamptz')
    .addPrimaryKeyConstraint('lt4_homework_state_pkey', ['homework_id', 'user_id'])
    .execute();

  await sql`
    UPDATE lt4_roles
    SET permissions = permissions || '["homework"]'::jsonb
    WHERE jsonb_typeof(permissions) = 'array'
      AND permissions ? 'assignments'
      AND NOT permissions ? 'homework'
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    UPDATE lt4_roles SET permissions = permissions - 'homework'
    WHERE jsonb_typeof(permissions) = 'array'
  `.execute(db);
  await db.schema.dropTable('lt4_homework_state').ifExists().execute();
  await db.schema.dropTable('lt4_homework').ifExists().execute();
}
