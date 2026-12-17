// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Google Drive (API v3) mit dem Bereich drive.file: LT4-Docs sieht nur die
// Dateien, die es selbst angelegt hat. Ordner werden wie auf den anderen
// Zielen angelegt (basePath/<eigene Ordner>/…); der Verweis ist die Datei-ID.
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
import { TokenKeeper } from './oauth';

const DRIVE = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const LONG = 6 * 60 * 60 * 1000;

export class GoogleDriveProvider implements ExternalProvider {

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

  /** Ordner-IDs nach Pfad ("LT4-Docs-Data/Pages/…"), damit jeder Ordner nur einmal gesucht wird. */
  private readonly folders = new Map<string, Promise<string>>();

  private async childFolder(parentId: string, name: string): Promise<string> {
    const q = `name = '${name.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}' and mimeType = '${FOLDER_MIME}' and trashed = false and '${parentId}' in parents`;
    const res = await this.call(`${DRIVE}/files?fields=files(id)&q=${encodeURIComponent(q)}`);
    if (!res.ok) await failOn(res, 'Ordner suchen');
    const found = ((await res.json()) as any).files?.[0]?.id;
    if (found) return found;
    const created = await this.call(`${DRIVE}/files?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parentId] }),
    });
    if (!created.ok) await failOn(created, 'Ordner anlegen');
    return ((await created.json()) as any).id;
  }

  /** Legt den Ordnerpfad bei Bedarf an und gibt die ID des letzten Ordners zurück. */
  private folderFor(segments: string[]): Promise<string> {
    if (!segments.length) return Promise.resolve('root');
    const key = segments.join('/');
    let p = this.folders.get(key);
    if (!p) {
      p = this.folderFor(segments.slice(0, -1)).then((parent) =>
        this.childFolder(parent, segments[segments.length - 1]),
      );
      p.catch(() => this.folders.delete(key));
      this.folders.set(key, p);
    }
    return p;
  }

  /** Basisordner (Standard "LT4-Docs-Data") + Unterordner des Schlüssels -> Ordner-ID und Dateiname. */
  private async place(key: string): Promise<{ parent: string; name: string }> {
    const segs = joinKey(this.cfg.basePath ?? 'LT4-Docs-Data', key).split('/');
    const name = segs.pop() || 'datei';
    return { parent: await this.folderFor(segs), name };
  }

  private async placeBody(key: string) {
    const { parent, name } = await this.place(key);
    return { name, parents: [parent] };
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
      body: JSON.stringify(await this.placeBody(key)),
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
      body: JSON.stringify(await this.placeBody(toKey)),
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
