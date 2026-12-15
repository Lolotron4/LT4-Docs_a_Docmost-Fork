// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// API für "Alte Seitenverläufe löschen" (Rollenrecht history_delete).
import api from "@/lib/api-client";

export type CleanupMode = "all" | "thin";

export interface CleanupRule {
  olderThanDays: number;
  keepLatest: number;
  mode: CleanupMode;
  timeZone?: string;
}

export interface CleanupScope {
  spaceId?: string | null;
  pageId?: string | null;
}

export interface CleanupResult {
  versions?: number;
  deleted?: number;
  pages: number;
  bytes: number;
}

export interface AutoCleanupSettings extends CleanupRule {
  enabled: boolean;
  lastRunAt: string | null;
  lastDeleted: number | null;
}

export interface HistoryOverview {
  stats: { versions: number; pages: number; bytes: number; oldest: string | null };
  spaces: { spaceId: string; name: string | null; versions: number; bytes: number }[];
  auto: AutoCleanupSettings;
}

export const browserTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

const post = async <T,>(url: string, body?: unknown) =>
  (await api.post<T>(url, body)).data as T;

export const getHistoryOverview = () =>
  post<HistoryOverview>("/lt4-page-history/overview");

export const deleteHistoryVersions = (historyIds: string[]) =>
  post<{ deleted: number }>("/lt4-page-history/delete", { historyIds });

export const previewHistoryCleanup = (scope: CleanupScope, rule: CleanupRule) =>
  post<CleanupResult>("/lt4-page-history/preview", {
    ...scope,
    ...rule,
    timeZone: browserTimeZone(),
  });

export const runHistoryCleanup = (scope: CleanupScope, rule: CleanupRule) =>
  post<CleanupResult>("/lt4-page-history/purge", {
    ...scope,
    ...rule,
    timeZone: browserTimeZone(),
  });

export const updateAutoCleanup = (settings: CleanupRule & { enabled: boolean }) =>
  post<AutoCleanupSettings>("/lt4-page-history/auto", {
    ...settings,
    timeZone: browserTimeZone(),
  });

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
