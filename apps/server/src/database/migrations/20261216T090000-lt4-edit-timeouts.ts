// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Bearbeitungssperren (Editor-Timeouts) für Personen oder Gruppen.
// Dazu das Rollenrecht "edit_timeouts" für gespeicherte Rollen, die bisher
// Mitglieder verwalten durften (u. a. die gespeicherte Admin-Rolle).
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('lt4_edit_timeouts')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_uuid_v7()`))
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('user_id', 'uuid', (col) => col.references('users.id').onDelete('cascade'))
    .addColumn('group_id', 'uuid', (col) => col.references('groups.id').onDelete('cascade'))
    // NULL = alle Bereiche
    .addColumn('space_id', 'uuid', (col) => col.references('spaces.id').onDelete('cascade'))
    .addColumn('reason', 'text')
    .addColumn('block_comments', 'boolean', (col) => col.notNull().defaultTo(true))
    .addColumn('starts_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    // NULL = bis zur Aufhebung
    .addColumn('ends_at', 'timestamptz')
    .addColumn('created_by_id', 'uuid', (col) => col.references('users.id').onDelete('set null'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('lifted_at', 'timestamptz')
    .addColumn('lifted_by_id', 'uuid', (col) => col.references('users.id').onDelete('set null'))
    .addCheckConstraint(
      'lt4_edit_timeouts_target_check',
      sql`(user_id IS NOT NULL) <> (group_id IS NOT NULL)`,
    )
    .execute();

  await db.schema
    .createIndex('lt4_edit_timeouts_workspace_idx')
    .on('lt4_edit_timeouts')
    .columns(['workspace_id', 'lifted_at', 'ends_at'])
    .execute();

  await sql`
    UPDATE lt4_roles
    SET permissions = permissions || '["edit_timeouts"]'::jsonb
    WHERE jsonb_typeof(permissions) = 'array'
      AND permissions ? 'members'
      AND NOT permissions ? 'edit_timeouts'
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    UPDATE lt4_roles
    SET permissions = permissions - 'edit_timeouts'
    WHERE jsonb_typeof(permissions) = 'array'
  `.execute(db);
  await db.schema.dropTable('lt4_edit_timeouts').execute();
}
