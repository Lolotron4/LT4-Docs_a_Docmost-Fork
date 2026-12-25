// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Datumsrechnung und gemeinsames Format für alles, was im Kalender steht.
// Tage sind immer "YYYY-MM-DD", damit Zeitzonen nichts verschieben.
import type { IHomework, HomeworkKind } from "./homework-service";

export type CalendarKind = HomeworkKind | "task" | "assignment";

export interface CalendarItem {
  key: string;
  kind: CalendarKind;
  day: string;
  time: string | null;
  title: string;
  subject: string | null;
  /** Gruppe, Bereich oder Seite; null = nur für mich */
  context: string | null;
  color: string;
  done: boolean;
  /** Aufgaben und Abgaben führen auf ihre Seite */
  href?: string;
  homework?: IHomework;
}

export const HOMEWORK_COLORS = [
  "blue",
  "red",
  "green",
  "orange",
  "grape",
  "teal",
  "pink",
  "yellow",
  "indigo",
  "cyan",
  "lime",
  "gray",
];

const pad = (n: number) => String(n).padStart(2, "0");

export function dayOf(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toDate(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function isDay(value: string | null | undefined): value is string {
  return !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && dayOf(toDate(value)) === value;
}

export function shiftDays(day: string, n: number): string {
  const d = toDate(day);
  d.setDate(d.getDate() + n);
  return dayOf(d);
}

/** Erster Tag des Monats, n Monate weiter. */
export function shiftMonth(day: string, n: number): string {
  const d = toDate(day);
  return dayOf(new Date(d.getFullYear(), d.getMonth() + n, 1));
}

export function weekDays(day: string, firstDayOfWeek: number): string[] {
  const start = shiftDays(day, -((toDate(day).getDay() - firstDayOfWeek + 7) % 7));
  return Array.from({ length: 7 }, (_, i) => shiftDays(start, i));
}

/** Alle Tage der Monatsansicht (ganze Wochen). */
export function monthDays(day: string, firstDayOfWeek: number): string[] {
  const first = shiftMonth(day, 0);
  const next = shiftMonth(day, 1);
  const days: string[] = [];
  let week = weekDays(first, firstDayOfWeek);
  while (week[0] < next) {
    days.push(...week);
    week = weekDays(shiftDays(week[0], 7), firstDayOfWeek);
  }
  return days;
}

export function byDay(items: CalendarItem[]): Map<string, CalendarItem[]> {
  const map = new Map<string, CalendarItem[]>();
  for (const item of items) map.set(item.day, [...(map.get(item.day) ?? []), item]);
  // Ganztägig zuerst, dann nach Uhrzeit; Erledigtes nach unten
  for (const list of map.values()) {
    list.sort(
      (a, b) =>
        Number(a.done) - Number(b.done) ||
        (a.time ?? "").localeCompare(b.time ?? "") ||
        a.title.localeCompare(b.title),
    );
  }
  return map;
}

/** Farbe eines Fachs: wie bisher, sonst die erste noch freie. */
export function subjectColor(name: string, subjects: { name: string; color: string }[]): string {
  const wanted = name.trim().toLowerCase();
  const known = subjects.find((s) => s.name.toLowerCase() === wanted);
  if (known) return known.color;
  const used = new Set(subjects.map((s) => s.color));
  return HOMEWORK_COLORS.find((c) => !used.has(c)) ?? HOMEWORK_COLORS[subjects.length % HOMEWORK_COLORS.length];
}
