// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Dropbox (API v2). Empfohlen: App mit Zugriff "App folder", dann liegt alles
// unter Apps/<App-Name>/.
import { Readable } from 'stream';
import {
  ExternalProvider,
  ExternalStorageError,
  TargetConfig,
  TEST_FILE,
  chunked,
  failOn,
  joinKey,
  nodeStream,
  webBody,
  xfetch,
} from './types';
import { TokenKeeper } from './oauth';

const API = 'https://api.dropboxapi.com/2';
const CONTENT = 'https://content.dropboxapi.com/2';
const SINGLE_MAX = 140 * 1024 * 1024;
const CHUNK = 64 * 1024 * 1024;
const LONG = 6 * 60 * 60 * 1000;

/** Dropbox-API-Arg darf nur ASCII enthalten. */
export function dropboxArg(obj: unknown): string {
  return JSON.stringify(obj).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}

export class DropboxProvider implements ExternalProvider {
  constructor(
    private readonly cfg: TargetConfig,
    private readonly tokens: TokenKeeper,
  ) {}

  private path(ref: string) {
    return '/' + joinKey(this.cfg.basePath, ref);
  }

  private async call(url: string, init: RequestInit & { timeoutMs?: number }, retry = true): Promise<Response> {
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

  private rpc(endpoint: string, body: unknown) {
    return this.call(`${API}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  async account(): Promise<string> {
    const res = await this.call(`${API}/users/get_current_account`, { method: 'POST' });
    if (!res.ok) await failOn(res, 'Konto lesen');
    const j: any = await res.json();
    return j?.email || j?.name?.display_name || 'Dropbox';
  }

  async put(key: string, body: Readable, size: number) {
    const path = this.path(key);
    if (size <= SINGLE_MAX) {
      const res = await this.call(`${CONTENT}/files/upload`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(size),
          'Dropbox-API-Arg': dropboxArg({ path, mode: 'overwrite', mute: true }),
        },
        body: webBody(body),
        duplex: 'half',
        timeoutMs: LONG,
      } as any);
      if (!res.ok) await failOn(res, 'Hochladen');
      return key;
    }
    // Große Dateien: Upload-Sitzung in Stücken
    let sessionId = '';
    let offset = 0;
    for await (const part of chunked(body, CHUNK)) {
      if (!sessionId) {
        const res = await this.call(`${CONTENT}/files/upload_session/start`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream', 'Dropbox-API-Arg': dropboxArg({ close: false }) },
          body: new Uint8Array(part),
          timeoutMs: LONG,
        });
        if (!res.ok) await failOn(res, 'Hochladen (Start)');
        sessionId = ((await res.json()) as any).session_id;
      } else {
        const res = await this.call(`${CONTENT}/files/upload_session/append_v2`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'Dropbox-API-Arg': dropboxArg({ cursor: { session_id: sessionId, offset }, close: false }),
          },
          body: new Uint8Array(part),
          timeoutMs: LONG,
        });
        if (!res.ok) await failOn(res, 'Hochladen (Teil)');
      }
      offset += part.length;
    }
    const res = await this.call(`${CONTENT}/files/upload_session/finish`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'Dropbox-API-Arg': dropboxArg({
          cursor: { session_id: sessionId, offset },
          commit: { path, mode: 'overwrite', mute: true },
        }),
      },
    });
    if (!res.ok) await failOn(res, 'Hochladen (Abschluss)');
    return key;
  }

  private async download(ref: string, range?: string) {
    const res = await this.call(`${CONTENT}/files/download`, {
      method: 'POST',
      headers: {
        'Dropbox-API-Arg': dropboxArg({ path: this.path(ref) }),
        ...(range ? { Range: range } : {}),
      },
      timeoutMs: LONG,
    });
    if (res.status === 409) {
      throw new ExternalStorageError('Lesen: Datei fehlt', false, 404);
    }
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
    const res = await this.rpc('/files/get_metadata', { path: this.path(ref) });
    if (res.status === 409) return false;
    if (!res.ok) await failOn(res, 'Prüfen');
    return true;
  }

  async delete(ref: string) {
    const res = await this.rpc('/files/delete_v2', { path: this.path(ref) });
    if (res.status === 409) return; // gibt es nicht (mehr)
    if (!res.ok) await failOn(res, 'Löschen');
  }

  async copy(ref: string, toKey: string) {
    const res = await this.rpc('/files/copy_v2', {
      from_path: this.path(ref),
      to_path: this.path(toKey),
      autorename: false,
    });
    if (!res.ok) await failOn(res, 'Kopieren');
    return toKey;
  }

  async test() {
    const body = Buffer.from('LT4-Docs Verbindungstest');
    await this.put(TEST_FILE, Readable.from([body]), body.length);
    await this.delete(TEST_FILE);
  }
}
