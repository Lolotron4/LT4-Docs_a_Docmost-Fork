// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Einstellungen des Chats pro Arbeitsbereich (workspaces.settings.lt4Chat).

import { cleanIceUrls, defaultStunUrls } from './call-ice';
import { GAME_IDS } from '../games/registry';

export const MIN_RETENTION_DAYS = 1;
/** Höchstens 3 Jahre. */
export const MAX_RETENTION_DAYS = 1095;
/** Kein Minimum (nur > 0); kleinster speicherbarer Wert 0,01 MB. */
export const MIN_FILE_MB = 0.01;
/** Höchstens 100 GB. */
export const MAX_FILE_MB = 100 * 1024;
export const DEFAULT_FILE_MB = 20;
export const MAX_FILE_RULES = 8;
/** Voice-Chat: jeder Browser verbindet sich mit jedem, darum begrenzt. */
export const MIN_CALL_PEOPLE = 2;
export const MAX_CALL_PEOPLE = 16;
export const DEFAULT_CALL_PEOPLE = 8;
export type FileSizeUnit = 'MB' | 'GB';

/** Eigene Regel: Dateien größer als minSizeMb nur `days` Tage speichern. */
export interface FileRetentionRule {
  minSizeMb: number;
  days: number;
}

/** MB-Wert auf 2 Nachkommastellen, innerhalb der Grenzen. */
export function clampMb(n: number): number {
  return Math.min(MAX_FILE_MB, Math.max(MIN_FILE_MB, Math.round(n * 100) / 100));
}

export type GifProvider = 'none' | 'giphy' | 'klipy';
export const GIF_PROVIDERS: GifProvider[] = ['none', 'giphy', 'klipy'];
export type GifRating = 'g' | 'pg' | 'pg-13';
export const GIF_RATINGS: GifRating[] = ['g', 'pg', 'pg-13'];

export interface ChatSettings {
  /** Nachrichten löschen nach … Tagen */
  retentionDays: number;
  /** Dateien und Sprachnachrichten löschen nach … Tagen (höchstens retentionDays) */
  fileRetentionDays: number;
  /** Eigene Regeln je nach Dateigröße (höchstens 8) */
  fileRetentionRules: FileRetentionRule[];
  /** Anzeige-Einheit der Dateigrößen in den Einstellungen */
  fileSizeUnit: FileSizeUnit;
  /** Datei-Anhänge erlaubt? */
  filesEnabled: boolean;
  /** Maximale Dateigröße in MB (gilt auch für Sprachnachrichten) */
  maxFileSizeMb: number;
  voiceEnabled: boolean;
  pollsEnabled: boolean;
  stickersEnabled: boolean;
  gamesEnabled: boolean;
  /** Einzelne abgeschaltete Mini-Games (IDs aus lt4/games/registry.ts) */
  disabledGames: string[];
  groupsEnabled: boolean;
  gifProvider: GifProvider;
  gifApiKey: string;
  gifRating: GifRating;
  /** Rollen, die nicht blockiert werden können (Lehrkräfte, Admins …) */
  blockExemptRoles: string[];
  /** Voice-Chat (Anrufe und Gruppen) erlaubt? */
  callsEnabled: boolean;
  /** Höchstzahl pro Gruppen-Voice-Chat */
  callMaxParticipants: number;
  /** Soundboard im Voice-Chat erlaubt? */
  soundboardEnabled: boolean;
  /** Bildschirm teilen im Voice-Chat erlaubt? */
  screenShareEnabled: boolean;
  /** Gemeinsam Musik hören im Voice-Chat erlaubt? */
  callMusicEnabled: boolean;
  /** STUN-Adressen; null = Standard, '' = keine */
  callStunUrls: string | null;
  /** TURN-Adressen und Geheimnis; '' = Umgebungsvariablen */
  callTurnUrls: string;
  callTurnSecret: string;
  /** Ton immer über TURN leiten (Teilnehmende sehen die IP der anderen nicht) */
  callRelayOnly: boolean;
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
  const people = num(s.callMaxParticipants);
  const stun = typeof s.callStunUrls === 'string' ? cleanIceUrls(s.callStunUrls, 'stun') : null;
  const rating = GIF_RATINGS.includes(s.gifRating as GifRating) ? (s.gifRating as GifRating) : 'g';
  return {
    retentionDays,
    fileRetentionDays,
    filesEnabled: s.filesEnabled !== false,
    maxFileSizeMb: mb !== null && mb > 0 ? clampMb(mb) : DEFAULT_FILE_MB,
    fileRetentionRules: normalizeRules(s.fileRetentionRules),
    fileSizeUnit: s.fileSizeUnit === 'GB' ? 'GB' : 'MB',
    voiceEnabled: s.voiceEnabled !== false,
    pollsEnabled: s.pollsEnabled !== false,
    stickersEnabled: s.stickersEnabled !== false,
    gamesEnabled: s.gamesEnabled !== false,
    disabledGames: Array.isArray(s.disabledGames) ? GAME_IDS.filter((id) => (s.disabledGames as unknown[]).includes(id)) : [],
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
    callsEnabled: s.callsEnabled !== false,
    callMaxParticipants:
      people === null
        ? DEFAULT_CALL_PEOPLE
        : Math.min(MAX_CALL_PEOPLE, Math.max(MIN_CALL_PEOPLE, Math.round(people))),
    soundboardEnabled: s.soundboardEnabled !== false,
    screenShareEnabled: s.screenShareEnabled !== false,
    callMusicEnabled: s.callMusicEnabled !== false,
    // Standardwert nicht festschreiben, damit LT4_STUN_URLS weiter wirkt
    callStunUrls: stun === defaultStunUrls() ? null : stun,
    callTurnUrls: cleanIceUrls(s.callTurnUrls, 'turn'),
    callTurnSecret: typeof s.callTurnSecret === 'string' ? s.callTurnSecret.slice(0, 200) : '',
    callRelayOnly: s.callRelayOnly === true,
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
    stickersEnabled: s.stickersEnabled,
    gamesEnabled: s.gamesEnabled,
    disabledGames: s.disabledGames,
    groupsEnabled: s.groupsEnabled,
    callsEnabled: s.callsEnabled,
    callMaxParticipants: s.callMaxParticipants,
    soundboardEnabled: s.soundboardEnabled,
    gifEnabled: s.gifProvider !== 'none' && !!s.gifApiKey,
  };
}

export function normalizeRules(raw: unknown): FileRetentionRule[] {
  if (!Array.isArray(raw)) return [];
  const rules: FileRetentionRule[] = [];
  for (const r of raw.slice(0, MAX_FILE_RULES)) {
    const size = num((r as any)?.minSizeMb);
    const days = num((r as any)?.days);
    if (size === null || size <= 0 || days === null || days < 1) continue;
    rules.push({ minSizeMb: clampMb(size), days: clampDays(days) });
  }
  return rules.sort((a, b) => a.minSizeMb - b.minSizeMb);
}

/** Speicherdauer einer Datei in Tagen (allgemein, Regeln, höchstens wie Nachrichten). */
export function fileRetentionFor(s: ChatSettings, sizeBytes: number): number {
  let days = Math.min(s.fileRetentionDays, s.retentionDays);
  for (const r of s.fileRetentionRules) {
    if (sizeBytes > r.minSizeMb * 1024 * 1024) days = Math.min(days, r.days);
  }
  return days;
}
