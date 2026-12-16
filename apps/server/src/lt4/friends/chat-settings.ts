// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Einstellungen des Chats pro Arbeitsbereich (workspaces.settings.lt4Chat).

export const MIN_RETENTION_DAYS = 1;
/** Höchstens 3 Jahre. */
export const MAX_RETENTION_DAYS = 1095;
export const MIN_FILE_MB = 1;
export const MAX_FILE_MB = 500;
export const DEFAULT_FILE_MB = 10;

export type GifProvider = 'none' | 'giphy' | 'klipy';
export const GIF_PROVIDERS: GifProvider[] = ['none', 'giphy', 'klipy'];
export type GifRating = 'g' | 'pg' | 'pg-13';
export const GIF_RATINGS: GifRating[] = ['g', 'pg', 'pg-13'];

export interface ChatSettings {
  /** Nachrichten löschen nach … Tagen */
  retentionDays: number;
  /** Dateien und Sprachnachrichten löschen nach … Tagen (höchstens retentionDays) */
  fileRetentionDays: number;
  /** Datei-Anhänge erlaubt? */
  filesEnabled: boolean;
  /** Maximale Dateigröße in MB (gilt auch für Sprachnachrichten) */
  maxFileSizeMb: number;
  voiceEnabled: boolean;
  pollsEnabled: boolean;
  groupsEnabled: boolean;
  gifProvider: GifProvider;
  gifApiKey: string;
  gifRating: GifRating;
  /** Rollen, die nicht blockiert werden können (Lehrkräfte, Admins …) */
  blockExemptRoles: string[];
}

export const DEFAULT_BLOCK_EXEMPT_ROLES = ['owner', 'admin'];

export function clampDays(n: number): number {
  return Math.min(MAX_RETENTION_DAYS, Math.max(MIN_RETENTION_DAYS, Math.round(n)));
}

/** Standard-Speicherdauer: LT4_CHAT_RETENTION_DAYS oder 30 Tage. */
export function defaultRetentionDays(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number.parseInt(String(env.LT4_CHAT_RETENTION_DAYS ?? ''), 10);
  if (!Number.isFinite(n) || n < 1) return 30;
  return clampDays(n);
}

function num(v: unknown): number | null {
  const n = Number(v);
  return v !== null && v !== undefined && v !== '' && Number.isFinite(n) ? n : null;
}

/** Liest und prüft die gespeicherten Einstellungen (fehlende Werte = Standard). */
export function normalizeChatSettings(raw: unknown): ChatSettings {
  const s = (raw ?? {}) as Record<string, unknown>;
  const retention = num(s.retentionDays);
  const retentionDays = retention !== null && retention >= 1 ? clampDays(retention) : defaultRetentionDays();
  const fileRet = num(s.fileRetentionDays);
  const fileRetentionDays = Math.min(
    retentionDays,
    fileRet !== null && fileRet >= 1 ? clampDays(fileRet) : retentionDays,
  );
  const mb = num(s.maxFileSizeMb);
  const provider = GIF_PROVIDERS.includes(s.gifProvider as GifProvider)
    ? (s.gifProvider as GifProvider)
    : 'none';
  const rating = GIF_RATINGS.includes(s.gifRating as GifRating) ? (s.gifRating as GifRating) : 'g';
  return {
    retentionDays,
    fileRetentionDays,
    filesEnabled: s.filesEnabled !== false,
    maxFileSizeMb:
      mb !== null ? Math.min(MAX_FILE_MB, Math.max(MIN_FILE_MB, Math.round(mb))) : DEFAULT_FILE_MB,
    voiceEnabled: s.voiceEnabled !== false,
    pollsEnabled: s.pollsEnabled !== false,
    groupsEnabled: s.groupsEnabled !== false,
    gifProvider: provider,
    gifApiKey: typeof s.gifApiKey === 'string' ? s.gifApiKey.slice(0, 200) : '',
    gifRating: rating,
    blockExemptRoles: Array.isArray(s.blockExemptRoles)
      ? [
          ...new Set(
            (s.blockExemptRoles as unknown[])
              .filter((r): r is string => typeof r === 'string' && /^[\w-]{1,64}$/.test(r))
              .slice(0, 50),
          ),
        ]
      : DEFAULT_BLOCK_EXEMPT_ROLES,
  };
}

export function chatSettingsFromWorkspace(settings: unknown): ChatSettings {
  return normalizeChatSettings((settings as any)?.lt4Chat);
}

/** Was jede Person (ohne Admin-Recht) über die Einstellungen wissen darf. */
export function publicChatSettings(s: ChatSettings) {
  return {
    retentionDays: s.retentionDays,
    fileRetentionDays: s.fileRetentionDays,
    filesEnabled: s.filesEnabled,
    maxFileSizeMb: s.maxFileSizeMb,
    voiceEnabled: s.voiceEnabled,
    pollsEnabled: s.pollsEnabled,
    groupsEnabled: s.groupsEnabled,
    gifEnabled: s.gifProvider !== 'none' && !!s.gifApiKey,
  };
}
