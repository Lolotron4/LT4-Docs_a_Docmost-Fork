// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Regeln des Hausaufgaben-Kalenders ohne Datenbank (leicht testbar).

export const HOMEWORK_KINDS = ['homework', 'exam', 'event'] as const;
export type HomeworkKind = (typeof HOMEWORK_KINDS)[number];

/** Farbnamen der Oberfläche (Mantine) */
export const HOMEWORK_COLORS = [
  'blue',
  'red',
  'green',
  'orange',
  'grape',
  'teal',
  'pink',
  'yellow',
  'indigo',
  'cyan',
  'lime',
  'gray',
];

export interface HomeworkSettings {
  /** Benachrichtigen, wenn andere etwas eintragen oder verschieben */
  notifyNew: boolean;
  remind: boolean;
  /** So viele Tage vorher erinnern (1-3) */
  remindDays: number;
  /** Ab dieser Stunde in der Zeitzone der Person */
  remindHour: number;
}

export const DEFAULT_HOMEWORK_SETTINGS: HomeworkSettings = {
  notifyNew: true,
  remind: true,
  remindDays: 1,
  remindHour: 15,
};

export function normalizeHomeworkSettings(raw: unknown): HomeworkSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_HOMEWORK_SETTINGS;
  const int = (v: unknown, min: number, max: number, fallback: number) =>
    typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : fallback;
  return {
    notifyNew: typeof r.notifyNew === 'boolean' ? r.notifyNew : d.notifyNew,
    remind: typeof r.remind === 'boolean' ? r.remind : d.remind,
    remindDays: int(r.remindDays, 1, 3, d.remindDays),
    remindHour: int(r.remindHour, 0, 23, d.remindHour),
  };
}

export function isValidDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const d = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === day;
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/**
 * Ist jetzt eine Erinnerung dran? Verpasste Zeitpunkte (Server war aus) werden
 * bis zum Tag vor der Fälligkeit nachgeholt, am Tag selbst nicht mehr.
 */
export function reminderDue(
  settings: HomeworkSettings,
  dueDate: string,
  now: { day: string; hour: number },
): boolean {
  if (!settings.remind) return false;
  const left = daysBetween(now.day, dueDate);
  if (left < 1 || left > settings.remindDays) return false;
  return left < settings.remindDays || now.hour >= settings.remindHour;
}
