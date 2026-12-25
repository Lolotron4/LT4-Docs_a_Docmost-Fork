// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Aufbau der Datenbank (Tabellen, Funktionen, Trigger …) auf dem Stand einer
// bestimmten Migration. Dafür laufen die eigenen Migrationen in einer leeren
// Datenbank, die danach wieder verschwindet. So muss beim Einspielen einer
// fremden Sicherung kein Programmcode aus der Sicherung übernommen werden.
import { randomBytes } from 'node:crypto';
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { CamelCasePlugin, FileMigrationProvider, Kysely, Migrator, sql } from 'kysely';
import { PostgresJSDialect } from 'kysely-postgres-js';
import * as postgres from 'postgres';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { normalizePostgresUrl } from '../../common/helpers';

export const MIGRATION_FOLDER = path.join(__dirname, '..', '..', 'database', 'migrations');

/** Namen aller Migrationen dieser Version, in der Reihenfolge der Ausführung. */
export async function knownMigrations(): Promise<string[]> {
  return (await fs.readdir(MIGRATION_FOLDER))
    .filter((f) => /\.(js|ts)$/.test(f) && !f.endsWith('.d.ts'))
    .map((f) => f.replace(/\.(js|ts)$/, ''))
    .sort();
}

/**
 * Letzte Migration der Sicherung. Kysely startet später nur, wenn alle
 * Migrationen davor lückenlos eingetragen sind; das fällt lieber hier auf.
 */
export function targetMigration(known: string[], applied: string[]): string {
  const done = [...new Set(applied)].sort();
  if (!done.length) throw new Error('This file is not an LT4 backup');
  if (done.some((m) => !known.includes(m))) {
    throw new Error('This backup was made by a newer LT4 version. Please update first.');
  }
  if (known.slice(0, done.length).join() !== done.join()) {
    throw new Error('The list of database updates in this backup has gaps');
  }
  return done[done.length - 1];
}

/** Legt die Hilfsdatenbank an, führt die Migrationen aus und ruft `use` mit ihrem Namen auf. */
export async function withFreshSchema<T>(
  db: KyselyDB,
  databaseUrl: string,
  migration: string,
  use: (database: string) => Promise<T>,
): Promise<T> {
  const name = `lt4_restore_${randomBytes(6).toString('hex')}`;
  try {
    await sql`create database ${sql.id(name)} template template0 encoding 'UTF8'`.execute(db);
  } catch (err: any) {
    throw new Error(
      `The database user may not create a temporary database, which is needed to check this backup: ${err?.message ?? err}`,
    );
  }
  try {
    const url = new URL(normalizePostgresUrl(databaseUrl));
    url.pathname = `/${name}`;
    const fresh = new Kysely<any>({
      dialect: new PostgresJSDialect({ postgres: postgres(url.toString(), { max: 2, onnotice: () => {} }) }),
      plugins: [new CamelCasePlugin()],
    });
    try {
      const migrator = new Migrator({
        db: fresh,
        provider: new FileMigrationProvider({ fs, path, migrationFolder: MIGRATION_FOLDER }),
      });
      const { error } = await migrator.migrateTo(migration);
      if (error) throw error;
    } finally {
      await fresh.destroy();
    }
    return await use(name);
  } finally {
    await sql`drop database if exists ${sql.id(name)} with (force)`.execute(db).catch(() => undefined);
  }
}
