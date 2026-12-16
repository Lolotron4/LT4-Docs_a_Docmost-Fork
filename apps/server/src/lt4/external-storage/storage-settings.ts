// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Regeln für den externen Speicher (workspaces.settings.lt4Storage).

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
