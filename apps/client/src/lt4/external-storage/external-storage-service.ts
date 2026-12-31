// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { post } from "@/lt4/common/request";
export { errorMessage } from "@/lt4/common/request";

export type StorageType =
  | "webdav"
  | "sftp"
  | "s3"
  | "dropbox"
  | "onedrive"
  | "gdrive"
  | "local";

export type FileKind = "image" | "video" | "audio" | "pdf" | "other";
export const FILE_KINDS: FileKind[] = ["image", "video", "audio", "pdf", "other"];
export const KIND_LABELS: Record<FileKind, string> = {
  image: "Images",
  video: "Videos",
  audio: "Audio",
  pdf: "PDF",
  other: "Other files",
};

export interface StorageTarget {
  id: string;
  name: string;
  type: StorageType;
  enabled: boolean;
  status: "online" | "offline" | "unknown";
  lastError: string | null;
  lastCheckedAt: string | null;
  config: Record<string, any>;
  secrets: Record<string, boolean>;
  connected: boolean;
  files: number;
  bytes: number;
}

export interface StorageSettings {
  autoTargetId: string | null;
  autoKinds: FileKind[];
  autoMinSizeMb: number;
  chatTargetId: string | null;
  /** Sicherungen zusätzlich auf dieses Ziel kopieren */
  backupTargetId: string | null;
}

export interface MoveJob {
  id: string;
  label: string;
  to: string;
  total: number;
  done: number;
  moved: number;
  failed: number;
  errors: string[];
  running: boolean;
  startedAt: string;
  finishedAt: string | null;
  current?: MoveJobFile | null;
  recent?: (MoveJobFile & { ok: boolean; skipped?: boolean })[];
  bytesMoved?: number;
}

export interface MoveJobFile {
  name: string;
  size: number | null;
  /** 'internal' oder Ziel-ID */
  from: string;
  to: string;
}

interface AreaUsage {
  internalFiles: number;
  internalBytes: number;
  externalFiles: number;
  externalBytes: number;
}

export interface StorageOverview {
  targets: StorageTarget[];
  spaces?: { id: string; name: string }[];
  settings: StorageSettings;
  /** Haben neue Sicherungen ein Sicherungspasswort? */
  backupsEncrypted: boolean;
  usage: { pages: AreaUsage; chat: AreaUsage };
  types: StorageType[];
  redirectUri: string;
  mountRoot: string;
  mainDriver: string;
  job: MoveJob | null;
}

export interface StorageFile {
  id: string;
  fileName: string;
  fileSize: number | null;
  mimeType: string | null;
  createdAt: string;
  pageId: string | null;
  pageTitle: string | null;
  pageSlug: string | null;
  spaceName: string | null;
  spaceSlug: string | null;
  targetId: string | null;
  movedAt: string | null;
}

/** Mögliches Ziel beim Verschieben im Datei-Manager. */
export type StorageDestination = Pick<StorageTarget, "id" | "name" | "type" | "status" | "lastError">;

export interface FileFilter {
  q?: string;
  kinds?: FileKind[];
  location?: string;
  spaceId?: string;
  minSizeMb?: number;
  sort?: "size" | "newest" | "name";
}

export const storageApi = {
  overview: () => post<StorageOverview>("/lt4-storage"),
  create: (body: { name: string; type: StorageType; enabled?: boolean; config: Record<string, any> }) =>
    post<StorageTarget>("/lt4-storage/targets/create", body),
  update: (body: { targetId: string; name: string; enabled?: boolean; config: Record<string, any> }) =>
    post<StorageTarget>("/lt4-storage/targets/update", body),
  remove: (targetId: string) => post("/lt4-storage/targets/delete", { targetId }),
  test: (targetId: string) =>
    post<{ ok: boolean; error?: string; ms: number }>("/lt4-storage/targets/test", { targetId }),
  /** Fingerabdruck eines SFTP-Servers (ohne Anmeldung) */
  hostKey: (host: string, port?: number) =>
    post<{ hostKey: string }>("/lt4-storage/targets/host-key", { host, port }),
  oauthStart: (targetId: string) =>
    post<{ url: string }>("/lt4-storage/targets/oauth-start", { targetId }),
  updateSettings: (body: Partial<StorageSettings>) =>
    post<StorageSettings>("/lt4-storage/settings/update", body),
  files: (body: FileFilter & { limit?: number; offset?: number }) =>
    post<{ total: number; items: StorageFile[] }>("/lt4-storage/files", body),
  destinations: () => post<{ targets: StorageDestination[] }>("/lt4-storage/destinations"),
  move: (attachmentIds: string[], to: string) =>
    post<MoveJob>("/lt4-storage/files/move", { attachmentIds, to }),
  moveBulk: (body: FileFilter & { area?: "pages" | "chat" | "all"; to: string }) =>
    post<MoveJob>("/lt4-storage/files/move-bulk", body),
  job: () => post<{ job: MoveJob | null }>("/lt4-storage/job"),
  cancelJob: () => post<{ job: MoveJob | null }>("/lt4-storage/job/cancel"),
};

export function formatBytes(n: number | null | undefined) {
  if (n == null) return "–";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

/** Vorlagen für den "Hinzufügen"-Dialog: Anbieter -> Typ + Vorbelegung. */
export interface StoragePreset {
  key: string;
  label: string;
  type: StorageType;
  defaults?: Record<string, any>;
  hint?: string;
}

export const PRESETS: StoragePreset[] = [
  {
    key: "nextcloud",
    label: "Nextcloud / ownCloud (WebDAV)",
    type: "webdav",
    defaults: { url: "https://cloud.example.com/remote.php/dav/files/USERNAME/", basePath: "LT4-Docs-Data" },
    hint: "In Nextcloud: Settings > Security > create an app password and use it here. The WebDAV address is shown under Files > Settings.",
  },
  {
    key: "storagebox-webdav",
    label: "Hetzner Storage Box (WebDAV)",
    type: "webdav",
    defaults: { url: "https://uXXXXXX.your-storagebox.de", basePath: "LT4-Docs-Data" },
    hint: "Enable WebDAV for the Storage Box in the Hetzner console. For a sub-account use https://uXXXXXX-subN.your-storagebox.de.",
  },
  {
    key: "storagebox-sftp",
    label: "Hetzner Storage Box (SFTP)",
    type: "sftp",
    defaults: { host: "uXXXXXX.your-storagebox.de", port: 23, basePath: "LT4-Docs-Data" },
    hint: "Enable SSH support for the Storage Box. Port 23 is the Storage Box SFTP port.",
  },
  { key: "webdav", label: "Other WebDAV server", type: "webdav", defaults: { basePath: "LT4-Docs-Data" } },
  { key: "sftp", label: "SFTP server", type: "sftp", defaults: { port: 22, basePath: "LT4-Docs-Data" } },
  {
    key: "s3",
    label: "S3-compatible (Hetzner Object Storage, MinIO, Backblaze, R2 …)",
    type: "s3",
    defaults: { basePath: "lt4-docs-data" },
    hint: "Hetzner Object Storage: endpoint https://fsn1.your-objectstorage.com, region fsn1.",
  },
  { key: "dropbox", label: "Dropbox", type: "dropbox", defaults: { basePath: "LT4-Docs-Data" } },
  { key: "onedrive", label: "OneDrive", type: "onedrive", defaults: { basePath: "LT4-Docs-Data" } },
  { key: "gdrive", label: "Google Drive", type: "gdrive", defaults: { basePath: "LT4-Docs-Data" } },
  {
    key: "proton",
    label: "Proton Drive (via rclone)",
    type: "local",
    defaults: { url: "proton", basePath: "LT4-Docs-Data" },
    hint: "Proton Drive has no official API for other apps yet. Mount it on the server with rclone (rclone mount proton: …) into the external storage folder and choose that folder here.",
  },
  {
    key: "local",
    label: "Folder on the server (rclone, NFS, USB disk …)",
    type: "local",
    defaults: { basePath: "LT4-Docs-Data" },
  },
];

export const TYPE_LABELS: Record<StorageType, string> = {
  webdav: "WebDAV",
  sftp: "SFTP",
  s3: "S3",
  dropbox: "Dropbox",
  onedrive: "OneDrive",
  gdrive: "Google Drive",
  local: "Server folder",
};

/** Inhalte, die einem eigenen Ordner auf dem Ziel zugeordnet werden können. */
export type FolderContent = FileKind | "chat" | "backups";
export const FOLDER_CONTENTS: FolderContent[] = ["image", "video", "audio", "pdf", "other", "chat", "backups"];
export const FOLDER_CONTENT_LABELS: Record<FolderContent, string> = {
  image: "Images",
  video: "Videos",
  audio: "Audio and music",
  pdf: "PDF",
  other: "Other files",
  chat: "Direct messages",
  backups: "Backups",
};
/** Ordner, wenn ein Inhalt keinem eigenen Ordner zugeordnet ist (wie auf dem Server). */
export const DEFAULT_FOLDER: Record<FolderContent, string> = {
  image: "Pages",
  video: "Pages",
  pdf: "Pages",
  other: "Pages",
  audio: "Music",
  chat: "DMs",
  backups: "Backups",
};
export interface FolderRule {
  path: string;
  contents: FolderContent[];
}
export const DEFAULT_FOLDER_RULES: FolderRule[] = [
  { path: "Pages", contents: ["image", "video", "pdf", "other"] },
  { path: "Music", contents: ["audio"] },
  { path: "DMs", contents: ["chat"] },
  { path: "Backups", contents: ["backups"] },
];
