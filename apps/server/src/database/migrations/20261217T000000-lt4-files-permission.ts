// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Datei-Manager: neues Rollenrecht "files" (Dateien in allen sichtbaren
// Bereichen löschen, ungenutzte aufräumen) für gespeicherte Rollen, die die
// Arbeitsbereich-Einstellungen verwalten dürfen (u. a. die Admin-Rolle).
// Keine neue Tabelle.
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    UPDATE lt4_roles
    SET permissions = permissions || '["files"]'::jsonb
    WHERE jsonb_typeof(permissions) = 'array'
      AND permissions ? 'settings'
      AND NOT permissions ? 'files'
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    UPDATE lt4_roles
    SET permissions = permissions - 'files'
    WHERE jsonb_typeof(permissions) = 'array'
  `.execute(db);
}
