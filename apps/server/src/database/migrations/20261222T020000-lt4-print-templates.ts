// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Druckvorlagen. scope: private = nur creator_id, workspace = alle, page = an
// einer Seite hinterlegt (page_id). Mit attachment_id ist es eine fertige
// PDF-Druckdatei, sonst eine Vorlage, mit der die Seite gedruckt wird.
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('lt4_print_templates')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_uuid_v7()`))
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('creator_id', 'uuid', (col) => col.references('users.id').onDelete('set null'))
    .addColumn('scope', 'varchar(16)', (col) => col.notNull())
    .addColumn('page_id', 'uuid', (col) => col.references('pages.id').onDelete('cascade'))
    .addColumn('attachment_id', 'uuid', (col) =>
      col.references('attachments.id').onDelete('cascade'),
    )
    .addColumn('name', 'varchar', (col) => col.notNull())
    .addColumn('config', 'jsonb', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addCheckConstraint(
      'lt4_print_templates_scope_check',
      sql`scope IN ('private', 'workspace', 'page')
        AND (scope = 'page') = (page_id IS NOT NULL)
        AND (attachment_id IS NULL OR scope = 'page')`,
    )
    .execute();

  await db.schema
    .createIndex('idx_lt4_print_templates_workspace')
    .on('lt4_print_templates')
    .columns(['workspace_id', 'scope'])
    .execute();
  await db.schema
    .createIndex('idx_lt4_print_templates_page')
    .on('lt4_print_templates')
    .column('page_id')
    .execute();
  await db.schema
    .createIndex('idx_lt4_print_templates_attachment')
    .on('lt4_print_templates')
    .column('attachment_id')
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('lt4_print_templates').ifExists().execute();
}
