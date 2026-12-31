// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Gemeinsames für Einstellungen > Sicherungen und "Sicherung einspielen" auf der Einrichtungsseite.
import { useEffect } from "react";

export type BackupKind = "manual" | "scheduled" | "pre-restore" | "uploaded";

export type BackupStatus = {
  state: "idle" | "backup" | "restore";
  step: string | null;
  startedAt: string | null;
  error: string | null;
  finishedAt: string | null;
  lastAction: "backup" | "restore" | null;
  restartPending: boolean;
};

export const KIND_LABEL: Record<BackupKind, { label: string; color: string }> = {
  manual: { label: "Manual", color: "blue" },
  scheduled: { label: "Scheduled", color: "teal" },
  "pre-restore": { label: "Before restore", color: "orange" },
  uploaded: { label: "Uploaded", color: "grape" },
};

export const STEP_LABEL: Record<string, string> = {
  database: "Saving database…",
  files: "Packing attachments…",
  archive: "Packing backup…",
  check: "Checking backup…",
  "safety-backup": "Saving current state first…",
  extract: "Unpacking backup…",
  schema: "Preparing database…",
  external: "Copying to external storage…",
};

/** Endungen für die Dateiauswahl */
export const BACKUP_ACCEPT = ".tar.gz,.tgz,.gz,.lt4backup,application/gzip";

export function formatSize(n: number | null | undefined) {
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

/** Wartet nach dem Wiederherstellen, bis der Server wieder da ist, und öffnet dann `target`. */
export function useReloadAfterRestart(waiting: boolean, target: string) {
  useEffect(() => {
    if (!waiting) return;
    let stopped = false;
    const started = Date.now();
    const tick = async () => {
      if (stopped) return;
      // erst warten, bis der alte Prozess sicher beendet ist
      if (Date.now() - started > 6000) {
        try {
          const res = await fetch("/api/health/live", { cache: "no-store" });
          if (res.ok) {
            window.location.href = target;
            return;
          }
        } catch {
          // Server noch nicht da
        }
      }
      setTimeout(tick, 2000);
    };
    tick();
    return () => {
      stopped = true;
    };
  }, [waiting, target]);
}
