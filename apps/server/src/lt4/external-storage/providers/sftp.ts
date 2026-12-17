// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// SFTP: Hetzner Storage Box (Port 23), eigener Server …
// Eine Verbindung pro Ziel, die nach 60 s ohne Nutzung geschlossen wird.
import { Readable, PassThrough } from 'stream';
import * as path from 'path';
import type SftpClientType from 'ssh2-sftp-client';
// CommonJS-Modul ohne default-Export (kein esModuleInterop im Server)
// eslint-disable-next-line @typescript-eslint/no-require-imports
const SftpClient: typeof SftpClientType = require('ssh2-sftp-client');
type SftpClient = SftpClientType;
import { ExternalProvider, ExternalStorageError, TargetConfig, TEST_FILE, joinKey } from './types';

function wrap(err: any, what: string): never {
  if (err instanceof ExternalStorageError) throw err;
  const missing = err?.code === 2 || err?.code === 'ENOENT' || /No such file/i.test(err?.message ?? '');
  throw new ExternalStorageError(`${what}: ${err?.message ?? err}`, !missing);
}

export class SftpProvider implements ExternalProvider {
  private client: SftpClient | null = null;
  private connecting: Promise<SftpClient> | null = null;
  private idleTimer: NodeJS.Timeout | null = null;
  private busy = 0;

  constructor(private readonly cfg: TargetConfig) {
    if (!cfg.host) throw new ExternalStorageError('Server fehlt', false);
    if (!cfg.username) throw new ExternalStorageError('Benutzername fehlt', false);
  }

  private remote(ref: string) {
    const rel = joinKey(this.cfg.basePath, ref);
    return rel.startsWith('/') ? rel : `./${rel}`;
  }

  private async conn(): Promise<SftpClient> {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    if (this.client) return this.client;
    if (!this.connecting) {
      const c = new SftpClient('lt4-docs');
      this.connecting = c
        .connect({
          host: this.cfg.host,
          port: this.cfg.port || 22,
          username: this.cfg.username,
          password: this.cfg.password || undefined,
          privateKey: this.cfg.privateKey || undefined,
          readyTimeout: 15_000,
        })
        .then(() => {
          c.on('close', () => {
            if (this.client === c) this.client = null;
          });
          this.client = c;
          return c;
        })
        .catch((err) => {
          throw new ExternalStorageError(`Verbindung fehlgeschlagen: ${err?.message ?? err}`);
        })
        .finally(() => {
          this.connecting = null;
        });
    }
    return this.connecting;
  }

  private release() {
    if (this.busy > 0) return;
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => void this.close(), 60_000);
    this.idleTimer.unref?.();
  }

  private async run<T>(what: string, fn: (c: SftpClient) => Promise<T>): Promise<T> {
    this.busy++;
    try {
      return await fn(await this.conn());
    } catch (err) {
      wrap(err, what);
    } finally {
      this.busy--;
      this.release();
    }
  }

  async put(key: string, body: Readable) {
    const remote = this.remote(key);
    await this.run('Hochladen', async (c) => {
      const dir = path.posix.dirname(remote);
      if (dir && dir !== '.') await c.mkdir(dir, true);
      await c.put(body, remote);
    });
    return key;
  }

  private stream(ref: string, opts?: { start: number; end: number }): Promise<Readable> {
    return this.run('Lesen', async (c) => {
      const remote = this.remote(ref);
      if (!(await c.exists(remote))) {
        throw new ExternalStorageError('Lesen: Datei fehlt', false, 404);
      }
      const out = new PassThrough();
      this.busy++;
      c.get(remote, out, opts ? { readStreamOptions: { start: opts.start, end: opts.end } } : undefined)
        .catch((err) => out.destroy(err))
        .finally(() => {
          this.busy--;
          this.release();
        });
      return out;
    });
  }

  get(ref: string) {
    return this.stream(ref);
  }

  getRange(ref: string, start: number, end: number) {
    return this.stream(ref, { start, end });
  }

  exists(ref: string) {
    return this.run('Prüfen', async (c) => !!(await c.exists(this.remote(ref))));
  }

  async delete(ref: string) {
    await this.run('Löschen', async (c) => {
      const remote = this.remote(ref);
      if (await c.exists(remote)) await c.delete(remote, true);
    });
  }

  async copy(ref: string, toKey: string) {
    const to = this.remote(toKey);
    await this.run('Kopieren', async (c) => {
      const dir = path.posix.dirname(to);
      if (dir && dir !== '.') await c.mkdir(dir, true);
      await c.rcopy(this.remote(ref), to);
    });
    return toKey;
  }

  async test() {
    const body = Buffer.from('LT4-Docs Verbindungstest');
    await this.put(TEST_FILE, Readable.from([body]));
    await this.delete(TEST_FILE);
  }

  async close() {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    const c = this.client;
    this.client = null;
    if (c) await c.end().catch(() => undefined);
  }
}
