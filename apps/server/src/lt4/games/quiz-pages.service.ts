// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Fragen fürs Quizduell aus Seiten: Auswahlfragen, Lernkarten und Vokabeln.
//
// Es gilt genau das, was die einladende Person auf der Seite selbst sehen darf: kein Zugriff, laufende
// Prüfung oder verborgene Lösungen bedeuten auch hier keine Fragen.
import { BadRequestException, Injectable } from '@nestjs/common';
import {
  Flashcard, flashcardUsableCards, normalizeFlashcards, normalizeQuizQuestions, normalizeVocabEntries, quizVisibleOptions, vocabAsFlashcards,
} from '@docmost/editor-ext';
import { User } from '@docmost/db/types/entity.types';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PageAccessService } from '../../core/page/page-access/page-access.service';
import { readerContent } from '../solution-guard/solution-guard';
import { QuizItem } from './engines/quiz-questions';

export const MAX_QUIZ_PAGES = 5;
const MAX_ITEMS = 300;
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

@Injectable()
export class QuizPagesService {
  constructor(
    private readonly pageRepo: PageRepo,
    private readonly pageAccess: PageAccessService,
  ) {}

  /** ids: Seiten-Kennungen, durch Kommas getrennt */
  async questions(user: User, ids: string): Promise<QuizItem[]> {
    const list = [...new Set(ids.split(',').map((x) => x.trim()).filter((x) => /^[\w-]{4,40}$/.test(x)))].slice(0, MAX_QUIZ_PAGES);
    if (!list.length) throw new BadRequestException('Choose at least one page with questions');
    const items: QuizItem[] = [];
    for (const id of list) {
      const page = await this.pageRepo.findById(id, { includeContent: true });
      if (!page || page.deletedAt || page.workspaceId !== user.workspaceId) throw new BadRequestException('This page cannot be opened');
      let access: { canEdit: boolean; lt4ExamPage?: boolean };
      try {
        access = await this.pageAccess.validateCanViewWithPermissions(page, user);
      } catch {
        throw new BadRequestException('This page cannot be opened');
      }
      if (access.lt4ExamPage) throw new BadRequestException('This page cannot be opened');
      items.push(...quizItemsOf(access.canEdit ? page.content : readerContent(page.content, page.id).content));
    }
    if (!items.length) throw new BadRequestException('No suitable questions were found on these pages');
    return items.slice(0, MAX_ITEMS);
  }
}
