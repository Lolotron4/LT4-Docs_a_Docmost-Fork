// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// SQL aus pg_restore, bevor es an psql geht. Zeilenweise, damit auch große
// Datenbanken nicht in den Arbeitsspeicher müssen. Gelesen wird als latin1: Jedes
// Byte bleibt ein Zeichen, UTF-8 kommt unverändert wieder heraus.
//
// - trustedDump(): eigene, unterschriebene Sicherungen. Ein vollständiges Skript.
// - dataOnly(): alle anderen. Übernommen werden nur Tabelleninhalte (COPY … FROM
//   stdin) und Zählerstände. Jede andere Anweisung bricht ab. Tabellen, Funktionen
//   und Trigger kommen aus den eigenen Migrationen (backup-schema.ts).
import { Transform, TransformCallback } from 'node:stream';

abstract class LineTransform extends Transform {
  private rest: string[] = [];
  protected inCopy = false;

  /** Gibt die Zeile zurück, die weitergeht, oder null zum Weglassen. */
  protected abstract line(line: string): string | null;

  private handle(line: string) {
    const out = this.line(line);
    if (out !== null) this.push(out + '\n', 'latin1');
  }

  _transform(data: Buffer, _enc: BufferEncoding, done: TransformCallback) {
    try {
      const lines = data.toString('latin1').split('\n');
      if (lines.length === 1) {
        this.rest.push(lines[0]);
        return done();
      }
      this.handle(this.rest.join('') + lines[0]);
      for (let i = 1; i < lines.length - 1; i++) this.handle(lines[i]);
      this.rest = [lines[lines.length - 1]];
      done();
    } catch (err) {
      done(err as Error);
    }
  }

  _flush(done: TransformCallback) {
    try {
      const last = this.rest.join('');
      if (last) this.handle(last);
      if (this.inCopy) throw new Error('The backup is incomplete');
      done();
    } catch (err) {
      done(err as Error);
    }
  }
}

class TrustedDump extends LineTransform {
  protected line(line: string) {
    if (this.inCopy) {
      if (line === '\\.') this.inCopy = false;
      return line;
    }
    if (/^COPY .* FROM stdin;$/.test(line)) this.inCopy = true;
    // pg_dump legt das Schema nur an, wenn es verändert wurde. Wir erstellen es selbst.
    return /^CREATE SCHEMA public;\s*$/.test(line) ? `-- (LT4) ${line}` : line;
  }
}

const NAME = '(?:[a-z_][a-z0-9_]*|"[a-z_][a-z0-9_]*")';
const COPY_RE = new RegExp(`^COPY public\\.(${NAME}) \\(${NAME}(?:, ${NAME})*\\) FROM stdin;$`);
const SETVAL_RE = new RegExp(`^SELECT pg_catalog\\.setval\\('public\\.${NAME}', \\d+, (?:true|false)\\);$`);
/** Kopfzeilen von pg_restore; das eigene Skript setzt sie selbst. */
const HEADER_RE = [
  /^$/,
  /^--/,
  /^SET (?:statement_timeout|lock_timeout|idle_in_transaction_session_timeout|transaction_timeout) = 0;$/,
  /^SET client_encoding = 'UTF8';$/,
  /^SET standard_conforming_strings = on;$/,
  /^SET check_function_bodies = false;$/,
  /^SET xmloption = content;$/,
  /^SET client_min_messages = warning;$/,
  /^SET row_security = off;$/,
  /^SET default_(?:tablespace = ''|table_access_method = heap|with_oids = false);$/,
  /^SELECT pg_catalog\.set_config\('search_path', '', false\);$/,
  /^\\(?:un)?restrict [A-Za-z0-9]+$/,
];

export class DataOnlyDump extends LineTransform {
  /** Ausgeführte Migrationen laut Sicherung */
  readonly migrations: string[] = [];
  private table = '';

  protected line(line: string) {
    if (this.inCopy) {
      if (line === '\\.') {
        this.inCopy = false;
        return line;
      }
      // In echten Daten steht ein Backslash immer doppelt. "\." mit Anhang oder ein
      // Nullzeichen könnten psql zu einem früheren Ende der Daten bringen.
      if (line.startsWith('\\.') || line.includes('\0')) throw unexpected(line);
      if (this.table === 'kysely_migration') this.migrations.push(line.split('\t')[0]);
      return line;
    }
    const copy = COPY_RE.exec(line);
    if (copy) {
      this.table = copy[1].replace(/"/g, '');
      this.inCopy = true;
      return line;
    }
    if (SETVAL_RE.test(line)) return line;
    if (HEADER_RE.some((re) => re.test(line))) return null;
    throw unexpected(line);
  }
}

function unexpected(line: string) {
  const shown = line.replace(/[^\x20-\x7e]/g, '?').slice(0, 80);
  return new Error(`This backup contains commands that do not belong in a backup and was not restored: ${shown}`);
}

export const trustedDump = () => new TrustedDump();
