// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// OneDrive (Microsoft Graph). Dateien liegen im Ordner basePath (Standard "LT4-Docs-Data").
import { Readable } from 'stream';
import {
  ExternalProvider,
  TargetConfig,
  TEST_FILE,
  chunked,
  failOn,
  joinKey,
  nodeStream,
  readAll,
  webBody,
  xfetch,
} from './types';
import { TokenKeeper } from './oauth';

const GRAPH = 'https://graph.microsoft.com/v1.0';
const SINGLE_MAX = 200 * 1024 * 1024;
/** Teilstücke müssen ein Vielfaches von 320 KiB sein. */
const CHUNK = 32 * 320 * 1024;
const LONG = 6 * 60 * 60 * 1000;

export class OneDriveProvider implements ExternalProvider {
  constructor(
    private readonly cfg: TargetConfig,
    private readonly tokens: TokenKeeper,
  ) {}

  private item(ref: string) {
    const path = joinKey(this.cfg.basePath ?? 'LT4-Docs-Data', ref);
    return `${GRAPH}/me/drive/root:/${path.split('/').map(encodeURIComponent).join('/')}:`;
  }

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
    const res = await this.call(`${GRAPH}/me`);
    if (!res.ok) await failOn(res, 'Konto lesen');
    const j: any = await res.json();
    return j?.userPrincipalName || j?.mail || j?.displayName || 'OneDrive';
  }

  async put(key: string, body: Readable, size: number, mimeType?: string) {
    if (size <= SINGLE_MAX) {
      const res = await this.call(`${this.item(key)}/content`, {
        method: 'PUT',
        headers: {
          'Content-Type': mimeType || 'application/octet-stream',
          'Content-Length': String(size),
        },
        body: webBody(body),
        duplex: 'half',
        timeoutMs: LONG,
      } as any);
      if (!res.ok) await failOn(res, 'Hochladen');
      return key;
    }
    const s = await this.call(`${this.item(key)}/createUploadSession`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item: { '@microsoft.graph.conflictBehavior': 'replace' } }),
    });
    if (!s.ok) await failOn(s, 'Hochladen (Sitzung)');
    const uploadUrl = ((await s.json()) as any).uploadUrl as string;
    let offset = 0;
    for await (const part of chunked(body, CHUNK)) {
      const end = offset + part.length - 1;
      // Die Upload-Adresse ist vorab berechtigt: kein Authorization-Header
      const res = await xfetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Length': String(part.length),
          'Content-Range': `bytes ${offset}-${end}/${size}`,
        },
        body: new Uint8Array(part),
        timeoutMs: LONG,
      });
      if (!res.ok) await failOn(res, 'Hochladen (Teil)');
      offset += part.length;
    }
    return key;
  }

  private async download(ref: string, range?: string) {
    const res = await this.call(`${this.item(ref)}/content`, {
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
    const res = await this.call(`${this.item(ref)}?select=id`);
    if (res.status === 404) return false;
    if (!res.ok) await failOn(res, 'Prüfen');
    return true;
  }

  async delete(ref: string) {
    const res = await this.call(this.item(ref), { method: 'DELETE' });
    if (!res.ok && res.status !== 404) await failOn(res, 'Löschen');
  }

  async copy(ref: string, toKey: string, size: number, mimeType?: string) {
    // Graph kopiert nur asynchron; Dateien sind meist klein genug für den Umweg
    const data = await readAll(await this.get(ref));
    return this.put(toKey, Readable.from([data]), size || data.length, mimeType);
  }

  async test() {
    const body = Buffer.from('LT4-Docs Verbindungstest');
    await this.put(TEST_FILE, Readable.from([body]), body.length, 'text/plain');
    await this.delete(TEST_FILE);
  }
}

