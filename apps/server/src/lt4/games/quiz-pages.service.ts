// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Fragen fürs Quizduell aus Seiten: Auswahlfragen, Lernkarten und Vokabeln.
//
// Es gilt genau das, was die einladende Person auf der Seite selbst sehen darf: kein Zugriff, laufende
// Prüfung oder verborgene Lösungen bedeuten auch hier keine Fragen.
import { BadRequestException, Injectable } from '@nestjs/common';
import { User } from '@docmost/db/types/entity.types';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PageAccessService } from '../../core/page/page-access/page-access.service';
import { readerContent } from '../solution-guard/solution-guard';
import { QuizItem } from './engines/quiz-questions';
import { MAX_QUIZ_ITEMS, quizItemsOf, quizPageIds } from './quiz-items';

@Injectable()
export class QuizPagesService {
  constructor(
    private readonly pageRepo: PageRepo,
    private readonly pageAccess: PageAccessService,
  ) {}

  /** ids: Seiten-Kennungen, durch Kommas getrennt */
  async questions(user: User, ids: string): Promise<QuizItem[]> {
    const list = quizPageIds(ids);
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
    return items.slice(0, MAX_QUIZ_ITEMS);
  }
}
