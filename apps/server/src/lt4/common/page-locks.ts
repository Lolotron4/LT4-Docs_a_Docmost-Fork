// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Prüfungen und Lernpfade zusammen: Seiten, deren Inhalt die Person gerade
// nicht sehen darf.
import { filterExamLocked } from '../exam/exam-gate';
import { filterLearningPathLocked } from '../learning-path/learning-path-gate';

/** Entfernt Seiten, die für die Person durch Prüfung oder Lernpfad gesperrt sind. */
export async function filterLockedPages<T extends { id: string }>(items: T[], userId: string | undefined): Promise<T[]> {
  return filterLearningPathLocked(await filterExamLocked(items, userId), userId);
}

/** IDs der gesperrten Seiten aus der Liste. */
export async function lockedPageIds(pageIds: string[], userId: string | undefined): Promise<string[]> {
  const items = [...new Set(pageIds)].map((id) => ({ id }));
  const open = new Set((await filterLockedPages(items, userId)).map((i) => i.id));
  return items.filter((i) => !open.has(i.id)).map((i) => i.id);
}
