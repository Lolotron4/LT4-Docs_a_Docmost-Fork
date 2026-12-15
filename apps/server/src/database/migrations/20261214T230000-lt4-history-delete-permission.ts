// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Seitenverläufe löschen: neues Rollenrecht "history_delete" für gespeicherte
// Rollen, die bisher die Arbeitsbereich-Einstellungen verwalten durften
// (u. a. die gespeicherte Admin-Rolle). Keine neue Tabelle.
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    UPDATE lt4_roles
    SET permissions = permissions || '["history_delete"]'::jsonb
    WHERE jsonb_typeof(permissions) = 'array'
      AND permissions ? 'settings'
      AND NOT permissions ? 'history_delete'
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    UPDATE lt4_roles
    SET permissions = permissions - 'history_delete'
    WHERE jsonb_typeof(permissions) = 'array'
  `.execute(db);
}
