// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Neue Rollenrechte für Sichtbarkeit (Mitglieder, E-Mail-Adressen, Einladungen,
// Gruppen), API-Schlüssel und Datei-Manager. Bisher durfte das jede Person,
// darum bekommen alle gespeicherten Rollen die Rechte. Keine neue Tabelle.
import { Kysely, sql } from 'kysely';

const GRANTED = [
  'members_all',
  'members_email',
  'members_invites',
  'groups_all',
  'api_use',
  'files_use',
];

export async function up(db: Kysely<any>): Promise<void> {
  for (const perm of GRANTED) {
    await sql`
      UPDATE lt4_roles
      SET permissions = permissions || ${JSON.stringify([perm])}::text::jsonb
      WHERE jsonb_typeof(permissions) = 'array'
        AND NOT permissions ? ${perm}
    `.execute(db);
  }
}

export async function down(db: Kysely<any>): Promise<void> {
  for (const perm of [...GRANTED, 'members_lower', 'members_same', 'groups_own']) {
    await sql`
      UPDATE lt4_roles
      SET permissions = permissions - ${perm}::text
      WHERE jsonb_typeof(permissions) = 'array'
    `.execute(db);
  }
}
