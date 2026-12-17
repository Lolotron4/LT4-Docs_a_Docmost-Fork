// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Regeln für den externen Speicher (workspaces.settings.lt4Storage).

import { FOLDER_CONTENTS, FolderContent, FolderRule } from './providers/types';

export const FILE_KINDS = ['image', 'video', 'audio', 'pdf', 'other'] as const;
export type FileKind = (typeof FILE_KINDS)[number];

export interface StorageSettings {
  /** Neue Anhänge in Seiten automatisch auf dieses Ziel auslagern (null = aus). */
  autoTargetId: string | null;
  /** Nur diese Dateiarten auslagern. */
  autoKinds: FileKind[];
  /** Nur Dateien ab dieser Größe (MB, 0 = alle). */
  autoMinSizeMb: number;
  /** Dateien aus Direktnachrichten/Gruppenchats auf diesem Ziel speichern (null = intern). */
  chatTargetId: string | null;
}

export const DEFAULT_SETTINGS: StorageSettings = {
  autoTargetId: null,
  autoKinds: ['image', 'video', 'audio', 'pdf', 'other'],
  autoMinSizeMb: 0,
  chatTargetId: null,
};

export function readSettings(raw: any): StorageSettings {
  const s = raw && typeof raw === 'object' ? raw : {};
  const kinds = Array.isArray(s.autoKinds)
    ? FILE_KINDS.filter((k) => s.autoKinds.includes(k))
    : DEFAULT_SETTINGS.autoKinds;
  const min = Number(s.autoMinSizeMb);
  return {
    autoTargetId: typeof s.autoTargetId === 'string' ? s.autoTargetId : null,
    autoKinds: kinds,
    autoMinSizeMb: Number.isFinite(min) && min > 0 ? Math.min(1024 * 100, Math.round(min * 100) / 100) : 0,
    chatTargetId: typeof s.chatTargetId === 'string' ? s.chatTargetId : null,
  };
}

const KIND_BY_EXT: Record<string, FileKind> = {};
for (const e of ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif', 'heic', 'ico', 'tif', 'tiff'])
  KIND_BY_EXT[e] = 'image';
for (const e of ['mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v', 'ogv', '3gp']) KIND_BY_EXT[e] = 'video';
for (const e of ['mp3', 'wav', 'ogg', 'oga', 'm4a', 'aac', 'flac', 'opus', 'weba']) KIND_BY_EXT[e] = 'audio';
KIND_BY_EXT.pdf = 'pdf';

export function kindOf(fileNameOrPath: string, mimeType?: string | null): FileKind {
  const m = (mimeType ?? '').toLowerCase();
  if (m.startsWith('image/')) return 'image';
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('audio/')) return 'audio';
  if (m === 'application/pdf') return 'pdf';
  const ext = fileNameOrPath.split('.').pop()?.toLowerCase() ?? '';
  return KIND_BY_EXT[ext] ?? 'other';
}

/** Welche Dateien dürfen überhaupt ausgelagert werden? */
export type FileArea = 'pages' | 'chat';

export function areaOf(filePath: string): { workspaceId: string; area: FileArea } | null {
  const m = filePath.match(/^([0-9a-f-]{36})\/(files|lt4-chat)\//i);
  if (!m) return null;
  return { workspaceId: m[1], area: m[2] === 'files' ? 'pages' : 'chat' };
}

/** Standardordner, wenn eine Inhaltsart keinem eigenen Ordner zugeordnet ist. */
export const DEFAULT_FOLDER: Record<FolderContent, string> = {
  image: 'Pages',
  video: 'Pages',
  pdf: 'Pages',
  other: 'Pages',
  audio: 'Music',
  chat: 'DMs',
  backups: 'Backups',
};

export const MAX_FOLDERS = 30;

/** Ordnerpfad säubern: Schrägstriche vereinheitlichen, ".." und leere Teile verbieten. */
export function cleanFolderPath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const parts = raw
    .replace(/\\/g, '/')
    .split('/')
    .map((p) => p.trim())
    .filter((p) => p !== '' && p !== '.');
  if (!parts.length || parts.length > 10) return null;
  if (parts.some((p) => p === '..' || p.length > 120 || /[\x00-\x1f]/.test(p))) return null;
  return parts.join('/');
}

/** Eingabe aus der Oberfläche prüfen. Wirft bei ungültigen Pfaden. */
export function readFolderRules(raw: unknown): FolderRule[] {
  if (!Array.isArray(raw)) return [];
  if (raw.length > MAX_FOLDERS) throw new Error(`At most ${MAX_FOLDERS} folders`);
  const out: FolderRule[] = [];
  for (const r of raw) {
    const path = cleanFolderPath(r?.path);
    if (!path) throw new Error(`Invalid folder: ${String(r?.path ?? '')}`);
    const contents = Array.isArray(r?.contents)
      ? FOLDER_CONTENTS.filter((c) => r.contents.includes(c))
      : [];
    out.push({ path, contents });
  }
  return out;
}

export function folderFor(cfg: { folders?: FolderRule[] }, content: FolderContent): string {
  for (const r of cfg.folders ?? []) {
    if (r.contents?.includes(content)) {
      const p = cleanFolderPath(r.path);
      if (p) return p;
    }
  }
  return DEFAULT_FOLDER[content];
}

/**
 * Wo eine Datei auf dem Ziel liegt (relativ zum Basisordner):
 *  - Seiten-Anhänge: <Ordner der Dateiart>/<Anhang-ID>/<Name>
 *  - Chat-Dateien:   <Ordner für Direktnachrichten>/<Unterhaltung>/<Datei>
 *  - Sonstiges:      Pfad wie im Hauptspeicher
 */
export function remoteKey(cfg: { folders?: FolderRule[] }, filePath: string, mimeType?: string | null): string {
  const m = filePath.match(/^[0-9a-f-]{36}\/(files|lt4-chat)\/(.+)$/i);
  if (!m) return filePath;
  if (m[1] === 'lt4-chat') return `${folderFor(cfg, 'chat')}/${m[2]}`;
  return `${folderFor(cfg, kindOf(filePath, mimeType))}/${m[2]}`;
}

export function backupKey(cfg: { folders?: FolderRule[] }, fileName: string): string {
  return `${folderFor(cfg, 'backups')}/${fileName}`;
}
