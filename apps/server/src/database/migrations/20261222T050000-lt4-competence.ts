// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Kompetenzraster & Selbsteinschätzung: eine Einschätzung pro Tag, Person,
// Kompetenz und Art (self = selbst, teacher = Lehrkraft). Mehrere Tage ergeben
// den Verlauf, der neueste Eintrag gilt. row_id und level_id sind die IDs aus
// dem Block im Seiteninhalt.
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('lt4_competence_ratings')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_uuid_v7()`))
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('page_id', 'uuid', (col) =>
      col.notNull().references('pages.id').onDelete('cascade'),
    )
    .addColumn('competence_id', 'varchar', (col) => col.notNull())
    .addColumn('user_id', 'uuid', (col) =>
      col.notNull().references('users.id').onDelete('cascade'),
    )
    .addColumn('kind', 'varchar', (col) => col.notNull())
    .addColumn('row_id', 'varchar', (col) => col.notNull())
    .addColumn('level_id', 'varchar')
    .addColumn('comment', 'text')
    .addColumn('rated_on', 'date', (col) => col.notNull())
    .addColumn('rated_by', 'uuid', (col) => col.references('users.id').onDelete('set null'))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addUniqueConstraint('lt4_competence_ratings_unique', [
      'page_id',
      'competence_id',
      'user_id',
      'kind',
      'row_id',
      'rated_on',
    ])
    .execute();

  await db.schema
    .createIndex('idx_lt4_competence_ratings_user')
    .on('lt4_competence_ratings')
    .column('user_id')
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('lt4_competence_ratings').ifExists().execute();
}
