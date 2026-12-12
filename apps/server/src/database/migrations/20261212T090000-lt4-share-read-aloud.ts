// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Geteilte Seiten: Vorlesen für Gäste pro Freigabe erlauben (Standard aus).
import { Kysely } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('lt4_share_settings')
    .addColumn('read_aloud', 'boolean', (col) => col.notNull().defaultTo(false))
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('lt4_share_settings')
    .dropColumn('read_aloud')
    .execute();
}
