// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Ersatz für apps/client/src/lib/time.ts (nur, was die übernommenen Teile brauchen).
import dayjs from "dayjs";

export function formattedDate(date: Date) {
  const d = dayjs(date);
  const days = dayjs().startOf("day").diff(d.startOf("day"), "day");
  return `${days === 0 ? "Heute" : days === 1 ? "Gestern" : d.format("DD.MM.YYYY")}, ${d.format("HH:mm")}`;
}
export const shortTimeAgo = formattedDate;
