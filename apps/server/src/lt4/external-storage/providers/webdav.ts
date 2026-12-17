// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// WebDAV: Nextcloud, ownCloud, Hetzner Storage Box, Synology, rclone serve webdav …
import { Readable } from 'stream';
import {
  ExternalProvider,
  ExternalStorageError,
  TargetConfig,
  TEST_FILE,
  failOn,
  joinKey,
  nodeStream,
  webBody,
  xfetch,
} from './types';

export class WebDavProvider implements ExternalProvider {
  private readonly root: string;
  private readonly auth?: string;
  private readonly knownDirs = new Set<string>();

  constructor(private readonly cfg: TargetConfig) {
    if (!cfg.url) throw new ExternalStorageError('WebDAV-Adresse fehlt', false);
    let url: URL;
    try {
      url = new URL(cfg.url);
    } catch {
      throw new ExternalStorageError('WebDAV-Adresse ist ungültig', false);
    }
    if (!['http:', 'https:'].includes(url.protocol)) {
      throw new ExternalStorageError('WebDAV-Adresse muss mit https:// beginnen', false);
    }
    this.root = url.toString().replace(/\/+$/, '');
    if (cfg.username || cfg.password) {
      this.auth =
        'Basic ' + Buffer.from(`${cfg.username ?? ''}:${cfg.password ?? ''}`).toString('base64');
    }
  }

  private url(path: string) {
    return `${this.root}/${path.split('/').map(encodeURIComponent).join('/')}`;
  }

  private headers(extra: Record<string, string> = {}) {
    return { ...(this.auth ? { Authorization: this.auth } : {}), ...extra };
  }

  private async ensureDirs(path: string) {
    const parts = path.split('/').slice(0, -1);
    let cur = '';
    for (const p of parts) {
      cur = cur ? `${cur}/${p}` : p;
      if (this.knownDirs.has(cur)) continue;
      const res = await xfetch(this.url(cur) + '/', { method: 'MKCOL', headers: this.headers() });
      // 201 angelegt, 405 existiert schon, 301/302 je nach Server ebenfalls "gibt es"
      if (![200, 201, 204, 301, 302, 405].includes(res.status)) {
        await failOn(res, `Ordner ${cur} anlegen`);
      }
      this.knownDirs.add(cur);
    }
  }

  async put(key: string, body: Readable, size: number, mimeType?: string) {
    const path = joinKey(this.cfg.basePath, key);
    await this.ensureDirs(path);
    const res = await xfetch(this.url(path), {
      method: 'PUT',
      headers: this.headers({
        'Content-Length': String(size),
        'Content-Type': mimeType || 'application/octet-stream',
      }),
      body: webBody(body),
      duplex: 'half',
      // große Dateien: kein festes Zeitlimit für den ganzen Upload
      timeoutMs: 6 * 60 * 60 * 1000,
    } as any);
    if (!res.ok) await failOn(res, 'Hochladen');
    return key;
  }

  async get(ref: string) {
    const res = await xfetch(this.url(joinKey(this.cfg.basePath, ref)), {
      headers: this.headers(),
      timeoutMs: 6 * 60 * 60 * 1000,
    });
    if (!res.ok) await failOn(res, 'Lesen');
    return nodeStream(res);
  }

  async getRange(ref: string, start: number, end: number) {
    const res = await xfetch(this.url(joinKey(this.cfg.basePath, ref)), {
      headers: this.headers({ Range: `bytes=${start}-${end}` }),
      timeoutMs: 6 * 60 * 60 * 1000,
    });
    if (!res.ok) await failOn(res, 'Lesen');
    const stream = nodeStream(res);
    if (res.status === 200) return sliceStream(stream, start, end);
    return stream;
  }

  async exists(ref: string) {
    const res = await xfetch(this.url(joinKey(this.cfg.basePath, ref)), {
      method: 'HEAD',
      headers: this.headers(),
    });
    if (res.status === 404) return false;
    if (!res.ok) await failOn(res, 'Prüfen');
    return true;
  }

  async delete(ref: string) {
    const res = await xfetch(this.url(joinKey(this.cfg.basePath, ref)), {
      method: 'DELETE',
      headers: this.headers(),
    });
    if (!res.ok && res.status !== 404) await failOn(res, 'Löschen');
  }

  async copy(ref: string, toKey: string) {
    const to = joinKey(this.cfg.basePath, toKey);
    await this.ensureDirs(to);
    const res = await xfetch(this.url(joinKey(this.cfg.basePath, ref)), {
      method: 'COPY',
      headers: this.headers({ Destination: this.url(to), Overwrite: 'T' }),
    });
    if (!res.ok) await failOn(res, 'Kopieren');
    return toKey;
  }

  async test() {
    const body = Buffer.from('LT4-Docs Verbindungstest');
    await this.put(TEST_FILE, Readable.from([body]), body.length, 'text/plain');
    const back = await this.get(TEST_FILE);
    for await (const _ of back) {
      /* lesen */
    }
    await this.delete(TEST_FILE);
  }
}

/** Server ohne Range-Unterstützung: Bereich selbst ausschneiden. */
export function sliceStream(stream: Readable, start: number, end: number): Readable {
  let pos = 0;
  async function* gen() {
    for await (const c of stream) {
      const b: Buffer = Buffer.isBuffer(c) ? c : Buffer.from(c);
      const from = Math.max(0, start - pos);
      const to = Math.min(b.length, end + 1 - pos);
      if (to > from) yield b.subarray(from, to);
      pos += b.length;
      if (pos > end) {
        stream.destroy();
        return;
      }
    }
  }
  return Readable.from(gen());
}
