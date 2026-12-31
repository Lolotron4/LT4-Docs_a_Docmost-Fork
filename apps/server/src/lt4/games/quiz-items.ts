// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Fragen fürs Quizduell aus dem Inhalt einer Seite. Ohne Datenbank, weil auch die Client-App das nutzt.
import {
  Flashcard, flashcardUsableCards, normalizeFlashcards, normalizeQuizQuestions, normalizeVocabEntries, quizVisibleOptions, vocabAsFlashcards,
} from '@docmost/editor-ext';
import { QuizItem } from './engines/quiz-questions';

export const MAX_QUIZ_PAGES = 5;
export const MAX_QUIZ_ITEMS = 300;
const MAX_ANSWERS = 6;
const text = (v: string, max: number) => {
  const s = v.replace(/\s+/g, ' ').trim();
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
};

function cardItems(cards: Flashcard[]): QuizItem[] {
  const usable = flashcardUsableCards(cards);
  return usable.flatMap((c, i) => {
    const right = text(c.back, 200);
    // Falsche Antworten sind Rückseiten benachbarter Karten; das Spiel wählt daraus drei aus
    const wrong: string[] = [];
    for (let k = 1; k < usable.length && wrong.length < 9; k++) {
      const v = text(usable[(i + k) % usable.length].back, 200);
      if (![right, ...wrong].some((x) => x.toLowerCase() === v.toLowerCase())) wrong.push(v);
    }
    return wrong.length ? [{ q: text(c.front, 400), o: [right, ...wrong], c: [0] }] : [];
  });
}
/** Alle Fragen eines Dokuments, auch aus Spalten, Tabellen und Aufklappern. */
export function quizItemsOf(content: unknown): QuizItem[] {
  const out: QuizItem[] = [];
  const walk = (node: any) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'quiz') {
      for (const q of normalizeQuizQuestions(node.attrs?.questions)) {
        const all = quizVisibleOptions(q);
        const right = all.filter((o) => o.correct);
        // Ohne richtige Antwort (auch bei verborgener Lösung) lässt sich nichts werten
        if (!q.text.trim() || !right.length || all.length < 2 || right.length > MAX_ANSWERS) continue;
        const options = [...right, ...all.filter((o) => !o.correct)].slice(0, Math.max(MAX_ANSWERS, right.length));
        out.push({
          q: text(q.text, 400), o: options.map((o) => text(o.text, 200)), c: right.map((_, i) => i),
          ...(q.explanation?.trim() ? { e: text(q.explanation, 400) } : {}),
        });
      }
    } else if (node.type === 'flashcards') out.push(...cardItems(normalizeFlashcards(node.attrs?.cards)));
    else if (node.type === 'vocab') out.push(...cardItems(vocabAsFlashcards(normalizeVocabEntries(node.attrs?.entries))));
    if (Array.isArray(node.content)) node.content.forEach(walk);
  };
  walk(content);
  return out;
}

/** Seiten-Kennungen aus der Einstellung (durch Kommas getrennt) */
export const quizPageIds = (ids: string) =>
  [...new Set(ids.split(',').map((x) => x.trim()).filter((x) => /^[\w-]{4,40}$/.test(x)))].slice(0, MAX_QUIZ_PAGES);
