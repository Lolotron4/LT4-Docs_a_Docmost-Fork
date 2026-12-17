// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Ordner auf dem Server: z. B. ein rclone-Mount (Proton Drive, pCloud, Mega …),
// eine NFS-Freigabe oder eine USB-Platte. Erlaubt sind nur Ordner unter
// LT4_EXTERNAL_MOUNT_ROOT (Standard /mnt/external), damit niemand über die
// Oberfläche in beliebige Server-Ordner schreiben kann.
import { createReadStream, createWriteStream, promises as fs } from 'fs';
import * as path from 'path';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import { ExternalProvider, ExternalStorageError, TargetConfig, TEST_FILE, joinKey } from './types';

export function mountRoot(): string {
  return path.resolve(process.env.LT4_EXTERNAL_MOUNT_ROOT || '/mnt/external');
}

export function resolveMountDir(dir: string | undefined): string {
  const root = mountRoot();
  const resolved = path.resolve(root, dir || '.');
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new ExternalStorageError(`Der Ordner muss unter ${root} liegen`, false);
  }
  return resolved;
}

function wrap(err: any, what: string): never {
  if (err instanceof ExternalStorageError) throw err;
  const missing = err?.code === 'ENOENT';
  throw new ExternalStorageError(`${what}: ${err?.code ?? err?.message ?? err}`, !missing);
}

export class LocalFolderProvider implements ExternalProvider {
  private readonly dir: string;

  constructor(private readonly cfg: TargetConfig) {
    this.dir = resolveMountDir(cfg.url);
  }

  private file(ref: string) {
    return path.join(this.dir, joinKey(this.cfg.basePath, ref));
  }

  /** Ist der Ordner (bzw. Mount) überhaupt da? */
  private async ensureMounted() {
    try {
      await fs.access(this.dir);
    } catch (err) {
      wrap(err, 'Ordner nicht erreichbar');
    }
  }

  async put(key: string, body: Readable) {
    await this.ensureMounted();
    const file = this.file(key);
    try {
      await fs.mkdir(path.dirname(file), { recursive: true });
      await pipeline(body, createWriteStream(file));
    } catch (err) {
      wrap(err, 'Schreiben');
    }
    return key;
  }

  private async open(ref: string, opts?: { start: number; end: number }) {
    await this.ensureMounted();
    const file = this.file(ref);
    try {
      await fs.access(file);
    } catch (err) {
      wrap(err, 'Lesen');
    }
    return createReadStream(file, opts);
  }

  get(ref: string) {
    return this.open(ref);
  }

  getRange(ref: string, start: number, end: number) {
    return this.open(ref, { start, end });
  }

  async exists(ref: string) {
    await this.ensureMounted();
    try {
      await fs.access(this.file(ref));
      return true;
    } catch {
      return false;
    }
  }

  async delete(ref: string) {
    try {
      await fs.rm(this.file(ref), { force: true });
    } catch (err) {
      wrap(err, 'Löschen');
    }
  }

  async copy(ref: string, toKey: string) {
    const to = this.file(toKey);
    try {
      await fs.mkdir(path.dirname(to), { recursive: true });
      await fs.copyFile(this.file(ref), to);
    } catch (err) {
      wrap(err, 'Kopieren');
    }
    return toKey;
  }

  async test() {
    await this.ensureMounted();
    const body = Buffer.from('LT4-Docs Verbindungstest');
    await this.put(TEST_FILE, Readable.from([body]));
    await this.delete(TEST_FILE);
  }
}
