// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Kompetenzraster & Selbsteinschätzung.
//
// Jede Person mit Leserecht schätzt sich selbst ein und sieht nur ihre eigenen
// Einträge. Wer die Seite bearbeiten darf, sieht alle und gibt eine eigene
// Einschätzung dazu. Ob und wann Lernende diese sehen, steht im Block
// (teacherVisibility) und wird hier am gespeicherten Seiteninhalt geprüft.
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { Page, User } from '@docmost/db/types/entity.types';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import {
  COMPETENCE_MAX_COMMENT,
  COMPETENCE_MAX_ROWS,
  cleanCompetenceId,
  latestCompetenceRatings,
  normalizeCompetenceAttrs,
  type CompetenceAttributes,
  type CompetenceEntry,
  type CompetenceRating,
  type CompetenceRatingKind,
} from '@docmost/editor-ext';
import { PageAccessService } from '../../core/page/page-access/page-access.service';
import { NotificationService } from '../../core/notification/notification.service';
import { ReadConfirmationService } from '../read-confirmation/read-confirmation.service';
import { assertExamAnswersOpen } from '../exam/exam-gate';

export const COMPETENCE_FEEDBACK_NOTIFICATION = 'lt4.competence_feedback';

type Ref = { pageId: string; competenceId: string };

/** Kompetenzraster mit dieser ID im (gespeicherten) Seiteninhalt. */
export function findCompetence(content: any, competenceId: string): CompetenceAttributes | null {
  if (!content || typeof content !== 'object') return null;
  if (content.type === 'competence' && content.attrs?.competenceId === competenceId) {
    return normalizeCompetenceAttrs(content.attrs);
  }
  if (Array.isArray(content.content)) {
    for (const child of content.content) {
      const found = findCompetence(child, competenceId);
      if (found) return found;
    }
  }
  return null;
}

/** Einträge prüfen und bereinigen (ohne Datenbank, testbar). */
export function cleanCompetenceEntries(
  entries: unknown,
  block: CompetenceAttributes,
  opts: { allowComment: boolean },
): CompetenceEntry[] {
  if (!Array.isArray(entries)) throw new BadRequestException('entries must be a list');
  if (entries.length > COMPETENCE_MAX_ROWS) throw new BadRequestException('Too many entries');
  const rows = new Set(block.rows.map((r) => r.id));
  const levels = new Set(block.levels.map((l) => l.id));
  const out = new Map<string, CompetenceEntry>();
  for (const raw of entries) {
    const rowId = cleanCompetenceId((raw as any)?.rowId);
    if (!rows.has(rowId)) throw new BadRequestException('Unknown competence');
    const levelId = cleanCompetenceId((raw as any)?.levelId) || null;
    if (levelId && !levels.has(levelId)) throw new BadRequestException('Unknown level');
    const c = (raw as any)?.comment;
    const comment =
      opts.allowComment && typeof c === 'string' ? c.trim().slice(0, COMPETENCE_MAX_COMMENT) : '';
    out.set(rowId, { rowId, levelId, comment });
  }
  return [...out.values()];
}

/** Welche Einschätzungen der Lehrkraft darf die Person sehen? */
export function visibleTeacherRatings(
  block: CompetenceAttributes,
  own: CompetenceRating[],
  teacher: CompetenceRating[],
): CompetenceRating[] {
  if (block.teacherVisibility === 'never') return [];
  if (block.teacherVisibility === 'always') return teacher;
  const levels = new Set(block.levels.map((l) => l.id));
  const rated = new Set(
    [...latestCompetenceRatings(own).values()]
      .filter((r) => r.kind === 'self' && r.levelId && levels.has(r.levelId))
      .map((r) => r.rowId),
  );
  return teacher.filter((r) => rated.has(r.rowId));
}

@Injectable()
export class CompetenceService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly pageRepo: PageRepo,
    private readonly pageAccessService: PageAccessService,
    private readonly notificationService: NotificationService,
    private readonly readConfirmationService: ReadConfirmationService,
  ) {}

  private async load(ref: Ref, user: User) {
    const id = cleanCompetenceId(ref.competenceId);
    if (!id) throw new BadRequestException('Invalid competence grid');
    const page = await this.pageRepo.findById(ref.pageId, { includeContent: true });
    if (!page || page.deletedAt || page.workspaceId !== user.workspaceId) {
      throw new NotFoundException('Page not found');
    }
    await this.pageAccessService.validateCanView(page, user, { lt4AllowExam: true });
    return { page, id, block: findCompetence(page.content, id) };
  }

  private async canEdit(page: Page, user: User) {
    try {
      await this.pageAccessService.validateCanEdit(page, user);
      return true;
    } catch {
      return false;
    }
  }

  private async loadForTeacher(ref: Ref, user: User) {
    const loaded = await this.load(ref, user);
    if (!(await this.canEdit(loaded.page, user))) throw new ForbiddenException();
    return loaded;
  }

  private async ratings(
    pageId: string,
    competenceId: string,
    userId?: string,
  ): Promise<CompetenceRating[]> {
    let q = this.db
      .selectFrom('lt4CompetenceRatings')
      .select([
        'userId',
        'kind',
        'rowId',
        'levelId',
        'comment',
        sql<string>`to_char(rated_on, 'YYYY-MM-DD')`.as('date'),
      ])
      .where('pageId', '=', pageId)
      .where('competenceId', '=', competenceId);
    if (userId) q = q.where('userId', '=', userId);
    const rows = await q.orderBy('ratedOn', 'asc').execute();
    return rows.map((r) => ({
      userId: r.userId,
      kind: r.kind === 'teacher' ? 'teacher' : 'self',
      rowId: r.rowId,
      levelId: r.levelId,
      comment: r.comment ?? '',
      date: r.date,
    }));
  }

  private async write(
    page: Page,
    competenceId: string,
    userId: string,
    kind: CompetenceRatingKind,
    entries: CompetenceEntry[],
    actor: User,
  ) {
    if (!entries.length) return;
    await this.db
      .insertInto('lt4CompetenceRatings')
      .values(
        entries.map((e) => ({
          workspaceId: page.workspaceId,
          pageId: page.id,
          competenceId,
          userId,
          kind,
          rowId: e.rowId,
          levelId: e.levelId,
          comment: e.comment || null,
          ratedOn: sql`current_date` as any,
          ratedBy: actor.id,
        })),
      )
      .onConflict((oc) =>
        oc
          .columns(['pageId', 'competenceId', 'userId', 'kind', 'rowId', 'ratedOn'])
          .doUpdateSet((eb) => ({
            levelId: eb.ref('excluded.levelId'),
            comment: eb.ref('excluded.comment'),
            ratedBy: eb.ref('excluded.ratedBy'),
            updatedAt: sql`now()`,
          })),
      )
      .execute();
  }

  private async ownState(page: Page, id: string, block: CompetenceAttributes | null, user: User) {
    const all = await this.ratings(page.id, id, user.id);
    const self = all.filter((r) => r.kind === 'self');
    const teacher = all.filter((r) => r.kind === 'teacher');
    return {
      saved: !!block,
      ratings: [...self, ...(block ? visibleTeacherRatings(block, self, teacher) : [])],
    };
  }

  /** Eigene Einschätzungen und, falls freigegeben, die der Lehrkraft. */
  async state(ref: Ref, user: User) {
    const { page, id, block } = await this.load(ref, user);
    return {
      canManage: await this.canEdit(page, user),
      ...(await this.ownState(page, id, block, user)),
    };
  }

  async saveSelf(dto: Ref & { entries: unknown }, user: User) {
    const { page, id, block } = await this.load(dto, user);
    if (!block) throw new NotFoundException('Competence grid not saved yet');
    await assertExamAnswersOpen(page, user);
    const entries = cleanCompetenceEntries(dto.entries, block, {
      allowComment: block.allowComment,
    });
    await this.write(page, id, user.id, 'self', entries, user);
    return this.ownState(page, id, block, user);
  }

  /** Alle Personen mit Zugriff und alle Einschätzungen (nur mit Schreibrecht). */
  async overview(ref: Ref, user: User) {
    const { page, id } = await this.loadForTeacher(ref, user);
    const ratings = await this.ratings(page.id, id);
    const audience = await this.readConfirmationService.audience(page, user.id);
    const known = new Set(audience.map((u) => u.id));
    // Auch wer keinen Zugriff mehr hat (oder man selbst), aber Einträge hat
    const others = [...new Set(ratings.map((r) => r.userId))].filter((u) => !known.has(u));
    const extra = others.length
      ? await this.db
          .selectFrom('users')
          .select(['id', 'name', 'avatarUrl'])
          .where('id', 'in', others)
          .where('workspaceId', '=', page.workspaceId)
          .where('deletedAt', 'is', null)
          .execute()
      : [];
    const people = [...audience, ...extra]
      .map((u) => ({ id: u.id, name: (u.name || '').trim() || '?', avatarUrl: u.avatarUrl }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' }));
    return { people, ratings };
  }

  /** Nur Personen, die die Seite sehen dürfen (oder schon Einträge haben). */
  private async assertPerson(page: Page, id: string, userId: string) {
    const audience = await this.readConfirmationService.audience(page, null);
    if (audience.some((u) => u.id === userId)) return;
    if ((await this.ratings(page.id, id, userId)).length) return;
    throw new NotFoundException('Person not found');
  }

  async rate(dto: Ref & { userId: string; entries: unknown }, user: User) {
    const { page, id, block } = await this.loadForTeacher(dto, user);
    if (!block) throw new NotFoundException('Competence grid not saved yet');
    const entries = cleanCompetenceEntries(dto.entries, block, { allowComment: true });
    await this.assertPerson(page, id, dto.userId);
    await this.write(page, id, dto.userId, 'teacher', entries, user);
    return { ratings: await this.ratings(page.id, id, dto.userId) };
  }

  /** Person benachrichtigen, dass eine Rückmeldung da ist. */
  async notify(dto: Ref & { userId: string }, user: User) {
    const { page, id, block } = await this.loadForTeacher(dto, user);
    if (!block) throw new NotFoundException('Competence grid not saved yet');
    if (block.teacherVisibility === 'never') {
      throw new BadRequestException('Feedback is hidden from learners');
    }
    const audience = await this.readConfirmationService.audience(page, user.id);
    if (!audience.some((u) => u.id === dto.userId)) throw new NotFoundException('Person not found');
    const own = await this.ratings(page.id, id, dto.userId);
    if (!own.some((r) => r.kind === 'teacher')) throw new BadRequestException('No feedback yet');
    await this.notificationService.create({
      userId: dto.userId,
      workspaceId: page.workspaceId,
      type: COMPETENCE_FEEDBACK_NOTIFICATION,
      actorId: user.id,
      pageId: page.id,
      spaceId: page.spaceId,
      data: { title: block.title || null },
    });
    return { success: true };
  }

  /** Einschätzungen einer Person oder aller löschen. */
  async reset(dto: Ref & { userId?: string }, user: User) {
    const { page, id } = await this.loadForTeacher(dto, user);
    let q = this.db
      .deleteFrom('lt4CompetenceRatings')
      .where('pageId', '=', page.id)
      .where('competenceId', '=', id);
    if (dto.userId) q = q.where('userId', '=', dto.userId);
    const res = await q.executeTakeFirst();
    return { success: true, deleted: Number(res.numDeletedRows ?? 0) };
  }
}
