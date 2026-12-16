// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Google Drive (API v3) mit dem Bereich drive.file: LT4-Docs sieht nur die
// Dateien, die es selbst angelegt hat. Alles liegt in einem Ordner
// (basePath, Standard "LT4-Docs"); der Verweis ist die Datei-ID.
import { Readable } from 'stream';
import {
  ExternalProvider,
  ExternalStorageError,
  TargetConfig,
  TEST_FILE,
  failOn,
  nodeStream,
  webBody,
  xfetch,
} from './types';
import { TokenKeeper } from './oauth';

const DRIVE = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const LONG = 6 * 60 * 60 * 1000;

export class GoogleDriveProvider implements ExternalProvider {
  private folderId: string | null = null;

  constructor(
    private readonly cfg: TargetConfig,
    private readonly tokens: TokenKeeper,
  ) {}

  private async call(url: string, init: RequestInit & { timeoutMs?: number } = {}, retry = true): Promise<Response> {
    const token = await this.tokens.get();
    const res = await xfetch(url, {
      ...init,
      headers: { ...(init.headers as any), Authorization: `Bearer ${token}` },
    } as any);
    if (res.status === 401 && retry && !(init.body instanceof ReadableStream)) {
      this.tokens.invalidate();
      return this.call(url, init, false);
    }
    return res;
  }

  async account(): Promise<string> {
    const res = await this.call(`${DRIVE}/about?fields=user(displayName,emailAddress)`);
    if (!res.ok) await failOn(res, 'Konto lesen');
    const j: any = await res.json();
    return j?.user?.emailAddress || j?.user?.displayName || 'Google Drive';
  }

  private async folder(): Promise<string> {
    if (this.folderId) return this.folderId;
    const name = (this.cfg.basePath || 'LT4-Docs').replace(/\//g, ' ').trim() || 'LT4-Docs';
    const q = `name = '${name.replace(/'/g, "\\'")}' and mimeType = '${FOLDER_MIME}' and trashed = false and 'root' in parents`;
    const res = await this.call(`${DRIVE}/files?fields=files(id)&q=${encodeURIComponent(q)}`);
    if (!res.ok) await failOn(res, 'Ordner suchen');
    const found = ((await res.json()) as any).files?.[0]?.id;
    if (found) return (this.folderId = found);
    const created = await this.call(`${DRIVE}/files?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, mimeType: FOLDER_MIME }),
    });
    if (!created.ok) await failOn(created, 'Ordner anlegen');
    return (this.folderId = ((await created.json()) as any).id);
  }

  /** Dateiname im (flachen) Ordner: Pfad mit "__" statt "/". */
  private name(key: string) {
    return key.split('/').filter(Boolean).join('__');
  }

  async put(key: string, body: Readable, size: number, mimeType?: string) {
    const type = mimeType || 'application/octet-stream';
    const start = await this.call(`${UPLOAD}/files?uploadType=resumable&fields=id`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': type,
        'X-Upload-Content-Length': String(size),
      },
      body: JSON.stringify({ name: this.name(key), parents: [await this.folder()] }),
    });
    if (!start.ok) await failOn(start, 'Hochladen (Start)');
    const location = start.headers.get('location');
    if (!location) throw new ExternalStorageError('Hochladen: keine Upload-Adresse erhalten');
    const res = await xfetch(location, {
      method: 'PUT',
      headers: { 'Content-Type': type, 'Content-Length': String(size) },
      body: webBody(body),
      duplex: 'half',
      timeoutMs: LONG,
    } as any);
    if (!res.ok) await failOn(res, 'Hochladen');
    return ((await res.json()) as any).id as string;
  }

  private async download(ref: string, range?: string) {
    const res = await this.call(`${DRIVE}/files/${encodeURIComponent(ref)}?alt=media`, {
      headers: range ? { Range: range } : {},
      timeoutMs: LONG,
    });
    if (!res.ok) await failOn(res, 'Lesen');
    return nodeStream(res);
  }

  get(ref: string) {
    return this.download(ref);
  }

  getRange(ref: string, start: number, end: number) {
    return this.download(ref, `bytes=${start}-${end}`);
  }

  async exists(ref: string) {
    const res = await this.call(`${DRIVE}/files/${encodeURIComponent(ref)}?fields=id,trashed`);
    if (res.status === 404) return false;
    if (!res.ok) await failOn(res, 'Prüfen');
    return !((await res.json()) as any).trashed;
  }

  async delete(ref: string) {
    const res = await this.call(`${DRIVE}/files/${encodeURIComponent(ref)}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 404) await failOn(res, 'Löschen');
  }

  async copy(ref: string, toKey: string) {
    const res = await this.call(`${DRIVE}/files/${encodeURIComponent(ref)}/copy?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: this.name(toKey), parents: [await this.folder()] }),
    });
    if (!res.ok) await failOn(res, 'Kopieren');
    return ((await res.json()) as any).id as string;
  }

  async test() {
    const body = Buffer.from('LT4-Docs Verbindungstest');
    const id = await this.put(TEST_FILE, Readable.from([body]), body.length, 'text/plain');
    await this.delete(id);
  }
}
