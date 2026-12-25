// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { PassThrough, Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { decryptFile, encryptStream, isEncrypted, passwordFits, readEncryptedManifest } from './backup-crypto';
import { targetMigration } from './backup-schema';
import { DataOnlyDump, trustedDump } from './backup-sql';
import { BackupService, removeSpecialFiles } from './backup.service';

// Lädt ssh2-sftp-client (reines ESM), das Jest nicht lesen kann; hier nicht gebraucht
jest.mock('../external-storage/external-storage.router', () => ({ ExternalStorageRouter: class {} }));

const MIB = 1024 * 1024;

async function collect(stream: Readable): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const c of stream) parts.push(Buffer.from(c));
  return Buffer.concat(parts);
}

describe('Verschlüsselte Sicherungen', () => {
  let dir: string;
  beforeEach(() => (dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lt4-crypt-'))));
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  const write = async (data: Buffer, password = 'ein langes Passwort') => {
    const file = path.join(dir, 'b.lt4backup');
    await pipeline(
      Readable.from([data]),
      await encryptStream(password, { app: 'docmost-lt4', format: 1 }),
      fs.createWriteStream(file),
    );
    return file;
  };

  it.each([0, 1, MIB - 1, MIB, MIB + 1, 2 * MIB, 2 * MIB + 77])('liest %d Byte unverändert zurück', async (size) => {
    const data = randomBytes(size);
    const file = await write(data);
    expect(await isEncrypted(file)).toBe(true);
    expect(await readEncryptedManifest(file)).toEqual({ app: 'docmost-lt4', format: 1 });
    expect(await passwordFits(file, 'ein langes Passwort')).toBe(true);
    expect((await collect(await decryptFile(file, 'ein langes Passwort'))).equals(data)).toBe(true);
  });

  it('erkennt falsches Passwort, Änderungen und fehlende Teile', async () => {
    const file = await write(randomBytes(2 * MIB + 100));
    expect(await passwordFits(file, 'falsches Passwort')).toBe(false);
    const good = fs.readFileSync(file);

    const flipped = Buffer.from(good);
    flipped[flipped.length - 50] ^= 1;
    fs.writeFileSync(file, flipped);
    await expect(collect(await decryptFile(file, 'ein langes Passwort'))).rejects.toThrow('damaged');

    // Genau am Blockrand abgeschnitten: der letzte Block ist nicht als letzter gekennzeichnet
    fs.writeFileSync(file, good.subarray(0, good.length - 100 - 16));
    await expect(collect(await decryptFile(file, 'ein langes Passwort'))).rejects.toThrow('damaged');

    // Angaben im lesbaren Kopf geändert
    const head = Buffer.from(good);
    head.write('docmost-lt5', head.indexOf('docmost-lt4'));
    fs.writeFileSync(file, head);
    expect(await passwordFits(file, 'ein langes Passwort')).toBe(false);
  });
});

describe('SQL aus fremden Sicherungen', () => {
  const run = async (text: string, filter = new DataOnlyDump()) => ({
    out: (await collect(Readable.from([Buffer.from(text)]).pipe(filter))).toString(),
    filter,
  });
  const fails = (text: string) =>
    expect(pipeline(Readable.from([Buffer.from(text)]), new DataOnlyDump(), new PassThrough().resume()))
      .rejects.toThrow(/do not belong|incomplete/);

  it('übernimmt nur Daten und Zählerstände', async () => {
    const { out, filter } = await run(
      [
        '--',
        '\\restrict abc123',
        "SET client_encoding = 'UTF8';",
        "SELECT pg_catalog.set_config('search_path', '', false);",
        'COPY public.pages (id, title, "position") FROM stdin;',
        '1\tDROP TABLE users; Grüße\ta0',
        '-- kein Kommentar',
        '\\\\. auch Daten',
        '\\.',
        '',
        'COPY public.kysely_migration (name, "timestamp") FROM stdin;',
        '20240324T085400-uuid_v7_fn\t2026',
        '\\.',
        "SELECT pg_catalog.setval('public.zaehler_id_seq', 12, true);",
        '\\unrestrict abc123',
        '',
      ].join('\n'),
    );
    expect(out).toContain('DROP TABLE users; Grüße');
    expect(out).toContain('-- kein Kommentar');
    expect(out).toContain('setval');
    expect(out).not.toMatch(/restrict|SET client|set_config/);
    expect(filter.migrations).toEqual(['20240324T085400-uuid_v7_fn']);
  });

  it.each([
    'CREATE FUNCTION public.f() RETURNS void LANGUAGE sql AS $$ select 1 $$;',
    "COPY public.pages (id) FROM PROGRAM 'id';",
    'COPY public.pages (id) FROM stdin; SELECT 1;',
    'COPY pg_catalog.pg_authid (rolname) FROM stdin;',
    '\\! id',
    "SELECT pg_catalog.setval('public.x', 1, true); SELECT 1;",
    "SELECT pg_catalog.lo_import('/etc/passwd');",
    "SET client_encoding = 'SQL_ASCII';",
    'SET session_authorization = x;',
    ' SELECT 1;',
    'COPY public.pages (id) FROM stdin;\n\\. \nSELECT 1;\n\\.',
    'COPY public.pages (id) FROM stdin;\n\\.\r\n\\.',
    'COPY public.pages (id) FROM stdin;\nabgeschnitten',
  ])('lehnt ab: %s', async (text) => {
    await fails(text + '\n');
  });

  it('nimmt bei eigenen Sicherungen nur CREATE SCHEMA heraus, nicht aus Daten', async () => {
    const text = 'CREATE SCHEMA public;\nCOPY public.a (b) FROM stdin;\nCREATE SCHEMA public;\n\\.\nCREATE TABLE public.x ();\n';
    const out = (await collect(Readable.from([Buffer.from(text)]).pipe(trustedDump()))).toString();
    expect(out).toBe('-- (LT4) ' + text);
  });
});

describe('Sicherungen prüfen', () => {
  let dir: string;
  beforeEach(() => (dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lt4-check-'))));
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('findet die letzte Migration und lehnt unbekannte oder lückenhafte Listen ab', () => {
    expect(targetMigration(['a', 'b', 'c'], ['b', 'a'])).toBe('b');
    expect(() => targetMigration(['a', 'b'], ['a', 'z'])).toThrow('newer LT4 version');
    expect(() => targetMigration(['a', 'b', 'c'], ['a', 'c'])).toThrow('gaps');
    expect(() => targetMigration(['a'], [])).toThrow('not an LT4 backup');
  });

  it('entfernt Verknüpfungen, behält Dateien', async () => {
    fs.mkdirSync(path.join(dir, 'storage/a'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'storage/a/bild.png'), 'x');
    fs.symlinkSync('/etc/passwd', path.join(dir, 'storage/a/link'));
    fs.symlinkSync('/etc', path.join(dir, 'storage/ordner'));
    execFileSync('mkfifo', [path.join(dir, 'pipe')]);
    expect(await removeSpecialFiles(dir)).toBe(3);
    expect(fs.readdirSync(path.join(dir, 'storage/a'))).toEqual(['bild.png']);
    expect(fs.existsSync('/etc/passwd')).toBe(true);
  });

  it('erkennt eigene Sicherungen an der Unterschrift', async () => {
    const service = (secret: string): any =>
      new BackupService({} as any, { getAppSecret: () => secret } as any, {} as any);
    const mine = service('a'.repeat(32));
    const dump = path.join(dir, 'database.dump');
    fs.writeFileSync(dump, 'inhalt');
    const manifest = { createdAt: 'x', lastMigration: 'y' };
    const hash = createHash('sha256').update('inhalt').digest('hex');
    fs.writeFileSync(
      path.join(dir, 'manifest.json'),
      JSON.stringify({ ...manifest, signature: mine.signature(manifest, hash) }),
    );
    expect(await mine.isOwnBackup(dir)).toBe(true);
    expect(await service('b'.repeat(32)).isOwnBackup(dir)).toBe(false);
    fs.writeFileSync(dump, 'anderer inhalt');
    expect(await mine.isOwnBackup(dir)).toBe(false);
  });

  it('bricht ab, statt ohne Passwort zu sichern, wenn sich APP_SECRET geändert hat', async () => {
    const previous = process.env.LT4_BACKUP_DIR;
    process.env.LT4_BACKUP_DIR = dir;
    try {
      const service = (secret: string): any =>
        new BackupService({} as any, { getAppSecret: () => secret } as any, {} as any);
      await service('a'.repeat(32)).setPassword('ein langes Passwort');
      const other = service('b'.repeat(32));
      expect(other.passwordState(await other.getSettings())).toBe('unreadable');
      await expect(other.savedPassword()).rejects.toThrow('APP_SECRET');
    } finally {
      if (previous === undefined) delete process.env.LT4_BACKUP_DIR;
      else process.env.LT4_BACKUP_DIR = previous;
    }
  });
});
