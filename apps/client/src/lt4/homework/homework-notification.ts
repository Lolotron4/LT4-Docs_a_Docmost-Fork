// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Texte der Kalender-Meldungen in der Glocke.
import { formatDue } from "@/lt4/tasks/task-service";

const MESSAGES: Record<string, Record<string, string>> = {
  new: {
    homework: "<bold>{{name}}</bold> added homework",
    exam: "<bold>{{name}}</bold> added a class test",
    event: "<bold>{{name}}</bold> added an appointment",
  },
  moved: {
    homework: "<bold>{{name}}</bold> moved homework to another day",
    exam: "<bold>{{name}}</bold> moved a class test to another day",
    event: "<bold>{{name}}</bold> moved an appointment to another day",
  },
  reminder: {
    homework: "Homework still open",
    exam: "A class test is coming up",
    event: "An appointment is coming up",
  },
};

export function homeworkMessageKey(data: Record<string, unknown> | null): string {
  return MESSAGES[String(data?.event)]?.[String(data?.kind)] ?? "";
}

export function homeworkDetail(data: Record<string, unknown> | null, language: string): string {
  const due = typeof data?.dueDate === "string" ? formatDue(data.dueDate, language) : null;
  return [data?.subject, data?.title, due].filter(Boolean).join(" · ");
}
