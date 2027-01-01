// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.

export type LockKind = "none" | "pin" | "password" | "pattern";

export interface VaultStatus {
  initialized: boolean;
  unlocked: boolean;
  kind: LockKind;
  failed: number;
  waitSeconds: number;
  unprotected: boolean;
  /** Entsperren per Fingerabdruck / Windows Hello / Touch ID eingerichtet. */
  bio: boolean;
}

export interface BioStatus {
  supported: boolean;
  available: boolean;
  kind: "windows-hello" | "fingerprint" | "face" | "touch-id" | "none";
  reason: string | null;
}

export interface UpdateInfo {
  current: string;
  latest: string | null;
  available: boolean;
  notes: string | null;
  date: string | null;
  /** Die App kann sich selbst aktualisieren (Windows, macOS, AppImage). */
  canInstall: boolean;
  /** Sonst hier herunterladen (APK, .deb, Release-Seite). */
  downloadUrl: string | null;
  channel: string;
}

export interface Space {
  id: string;
  name: string;
  icon?: string | null;
  createdAt: string;
}

export interface PageMeta {
  id: string;
  spaceId: string;
  parentId: string | null;
  title: string;
  icon?: string | null;
  position: number;
  createdAt: string;
  updatedAt: string;
  /** Datenbank (Tabelle/Kanban/Kalender) statt Textseite. */
  isBase?: boolean;
}

export interface AttachmentMeta {
  id: string;
  pageId: string;
  fileName: string;
  mimeType: string;
  size: number;
}

export interface ServerEntry {
  id: string;
  name: string;
  url: string;
  isDefault: boolean;
}

export interface NotebookState {
  version: 1;
  spaces: Space[];
  pages: PageMeta[];
  attachments: AttachmentMeta[];
  servers: ServerEntry[];
  settings: {
    /** Minuten bis zur automatischen Sperre, 0 = nie. */
    autoLockMinutes: number;
    /** Zeitpunkt des letzten Exports (für die Erinnerung). */
    lastExportAt?: string | null;
    /** Beim Start nach neuen Versionen suchen (Standard: an). */
    autoUpdateCheck?: boolean;
    /** Diese Version nicht mehr anbieten ("Später"). */
    skippedVersion?: string | null;
  };
}

export const emptyState = (): NotebookState => ({
  version: 1,
  spaces: [],
  pages: [],
  attachments: [],
  servers: [],
  settings: { autoLockMinutes: 5, lastExportAt: null, autoUpdateCheck: true, skippedVersion: null },
});

export type PmDoc = { type: "doc"; content?: any[] };

export const emptyDoc = (): PmDoc => ({
  type: "doc",
  content: [{ type: "paragraph" }],
});

/** Ergebnis von "App-Daten exportieren" */
export interface TransferResult {
  items: number;
  bytes: number;
  /** Nicht mehr lesbare Einträge, die in der Datei fehlen */
  skipped: number;
  /** Datei wurde nach dem Schreiben noch einmal gelesen und geprüft */
  verified: boolean;
}

/** Angaben zu einer .lt4app-Datei */
export interface TransferInfo {
  appVersion: string;
  /** Unix-Sekunden */
  createdAt: number;
  encrypted: boolean;
  /** Erst mit richtigem Passwort (JSON, siehe lib/transfer.ts) */
  meta: string | null;
}
