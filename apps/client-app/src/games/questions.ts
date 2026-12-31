// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Fragen fürs Quizduell aus Seiten des lokalen Notizbuchs.
import { MAX_QUIZ_ITEMS, quizItemsOf, quizPageIds } from "../../../server/src/lt4/games/quiz-items";
import { loadDoc } from "../lib/store";

export async function pageQuestions(pages: string) {
  const ids = quizPageIds(pages);
  if (!ids.length) throw new Error("Choose at least one page with questions");
  const items = (await Promise.all(ids.map(loadDoc))).flatMap(quizItemsOf);
  if (!items.length) throw new Error("No suitable questions were found on these pages");
  return items.slice(0, MAX_QUIZ_ITEMS);
}
