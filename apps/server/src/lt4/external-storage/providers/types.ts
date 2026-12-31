// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Externer Speicher: gemeinsame Schnittstelle aller Anbieter.
import { Readable } from 'stream';

export const STORAGE_TYPES = [
  'webdav', // Nextcloud, ownCloud, Hetzner Storage Box, Synology, rclone serve webdav …
  'sftp', // Hetzner Storage Box, eigener Server
  's3', // Hetzner Object Storage, MinIO, Backblaze B2, Wasabi, Cloudflare R2, AWS …
  'dropbox',
  'onedrive',
  'gdrive',
  'local', // Ordner auf dem Server (z. B. rclone mount für Proton Drive, NFS, USB-Platte)
] as const;
export type StorageType = (typeof STORAGE_TYPES)[number];

export const OAUTH_TYPES: StorageType[] = ['dropbox', 'onedrive', 'gdrive'];

/** Gespeicherte Konfiguration eines Ziels (verschlüsselt in der Datenbank). */
export interface TargetConfig {
  // webdav
  url?: string;
  username?: string;
  password?: string;
  // sftp
  host?: string;
  port?: number;
  privateKey?: string;
  /** Bestätigter Fingerabdruck des Servers, Form "SHA256:…" wie bei ssh-keygen -l */
  hostKey?: string;
  // s3
  endpoint?: string;
  region?: string;
  bucket?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  forcePathStyle?: boolean;
  // OAuth (Dropbox, OneDrive, Google Drive)
  clientId?: string;
  clientSecret?: string;
  refreshToken?: string;
  accountName?: string;
  // alle
  basePath?: string;
  /** Eigene Ordner im Basisordner; jeder Inhalt geht in den ersten passenden Ordner. */
  folders?: FolderRule[];
}

/** Inhaltsarten, die einem Ordner zugeordnet werden können. */
export const FOLDER_CONTENTS = ['image', 'video', 'audio', 'pdf', 'other', 'chat', 'backups'] as const;
export type FolderContent = (typeof FOLDER_CONTENTS)[number];

export interface FolderRule {
  /** Pfad unterhalb des Basisordners, z. B. "Seiten/Bilder" */
  path: string;
  contents: FolderContent[];
}

/** Fehler eines externen Ziels. unreachable = Netz/Anmeldung, nicht "Datei fehlt". */
export class ExternalStorageError extends Error {
  constructor(
    message: string,
    readonly unreachable = true,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ExternalStorageError';
  }
}

export interface ExternalProvider {
  /**
   * Legt eine Datei ab. key ist der Pfad relativ zum Basisordner
   * (wie im Hauptspeicher). Rückgabe: Verweis zum späteren Lesen
   * (bei Pfad-Anbietern der Pfad, bei Google Drive die Datei-ID).
   */
  put(key: string, body: Readable, size: number, mimeType?: string): Promise<string>;
  get(ref: string): Promise<Readable>;
  getRange(ref: string, start: number, end: number): Promise<Readable>;
  exists(ref: string): Promise<boolean>;
  delete(ref: string): Promise<void>;
  /** Kopie innerhalb des Ziels; Rückgabe wie put. */
  copy(ref: string, toKey: string, size: number, mimeType?: string): Promise<string>;
  /** Verbindung prüfen (schreibt und löscht eine kleine Testdatei). */
  test(): Promise<void>;
  close?(): Promise<void>;
}

export const TIMEOUT_MS = 20_000;

/** fetch mit Zeitlimit; Netzfehler werden zu ExternalStorageError. */
export async function xfetch(url: string, init: RequestInit & { timeoutMs?: number } = {}) {
  const { timeoutMs, ...rest } = init;
  try {
    return await fetch(url, {
      ...rest,
      signal: rest.signal ?? AbortSignal.timeout(timeoutMs ?? TIMEOUT_MS),
    } as any);
  } catch (err: any) {
    throw new ExternalStorageError(
      `Nicht erreichbar: ${err?.cause?.code ?? err?.name ?? ''} ${err?.message ?? err}`.trim(),
    );
  }
}

/** Antwort-Fehler einheitlich melden. 404 = Datei fehlt (nicht "unerreichbar"). */
export async function failOn(res: Response, what: string): Promise<never> {
  let text = '';
  try {
    text = (await res.text()).slice(0, 300);
  } catch {
    /* egal */
  }
  throw new ExternalStorageError(
    `${what}: HTTP ${res.status}${text ? ` – ${text}` : ''}`,
    res.status !== 404,
    res.status,
  );
}

export function webBody(body: Readable): any {
  return Readable.toWeb(body);
}

export function nodeStream(res: Response): Readable {
  if (!res.body) return Readable.from([]);
  return Readable.fromWeb(res.body as any);
}

/** Basisordner + Schlüssel zu einem sauberen Pfad ohne doppelte Schrägstriche. */
export function joinKey(base: string | undefined, key: string): string {
  const parts = [base ?? '', key]
    .join('/')
    .split('/')
    .filter((p) => p && p !== '.');
  if (parts.some((p) => p === '..')) throw new ExternalStorageError('Ungültiger Pfad', false);
  return parts.join('/');
}

/** Liest einen Stream vollständig (für kleine Dateien / Teilstücke). */
export async function readAll(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
  return Buffer.concat(chunks);
}

/** Zerlegt einen Stream in Stücke fester Größe (für Upload-Sitzungen). */
export async function* chunked(stream: Readable, size: number): AsyncGenerator<Buffer> {
  let buf: Buffer[] = [];
  let len = 0;
  for await (const c of stream) {
    const b: Buffer = Buffer.isBuffer(c) ? c : Buffer.from(c);
    buf.push(b);
    len += b.length;
    while (len >= size) {
      const all = Buffer.concat(buf);
      yield all.subarray(0, size);
      const rest = all.subarray(size);
      buf = rest.length ? [rest] : [];
      len = rest.length;
    }
  }
  if (len > 0) yield Buffer.concat(buf);
}

export const TEST_FILE = '.lt4-docs-test';
