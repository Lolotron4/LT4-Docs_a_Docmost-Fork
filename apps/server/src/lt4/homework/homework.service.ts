// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Hausaufgaben-Kalender: Hausaufgaben, Klassenarbeiten und Termine.
//
// Sehen: Einträge für eigene Gruppen und Bereiche, selbst angelegte und private.
// Eintragen: nur für sich immer; für einen Bereich mit Schreibrecht im Bereich;
//   für eine Gruppe mit dem Rollenrecht "homework".
// Ändern: die Person, die ihn angelegt hat (solange sie dort noch eintragen darf),
//   Admins des Bereichs und das Rollenrecht "homework".
// Abhaken gilt immer nur für die eigene Person. Wer erledigt hat, sehen nur
//   Admins des Bereichs und Personen mit dem Rollenrecht "homework".
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { ExpressionBuilder, sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { DB } from '@docmost/db/types/db';
import { User } from '@docmost/db/types/entity.types';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PagePermissionRepo } from '@docmost/db/repos/page/page-permission.repo';
import { SpaceMemberRepo } from '@docmost/db/repos/space/space-member.repo';
import SpaceAbilityFactory from '../../core/casl/abilities/space-ability.factory';
import {
  SpaceCaslAction,
  SpaceCaslSubject,
} from '../../core/casl/interfaces/space-ability.type';
import { NotificationService } from '../../core/notification/notification.service';
import { PageAccessService } from '../../core/page/page-access/page-access.service';
import { WsService } from '../../ws/ws.service';
import { assertNotEditTimedOut } from '../edit-timeout/edit-timeout-gate';
import { hasPermission } from '../roles/role-store';
import { localDay } from '../tasks/task-reminder.service';
import { HomeworkInputDto, HomeworkListDto, HomeworkSettingsDto, HomeworkUpdateDto } from './homework.dto';
import { addDays, daysBetween, isValidDay, normalizeHomeworkSettings } from './homework-rules';

export const HOMEWORK_NOTIFICATION = 'lt4.homework';

const MAX_RANGE_DAYS = 400;
const MAX_ITEMS = 2000;

type Target = { groupId: string | null; spaceId: string | null };

type HomeworkRow = Target & {
  id: string;
  workspaceId: string;
  kind: string;
  title: string;
  subject: string | null;
  dueDate: string;
  pageId: string | null;
  creatorId: string | null;
};

/** Rechte pro Bereich nur einmal je Anfrage nachschlagen. */
type SpaceRights = Map<string, { create: boolean; manage: boolean }>;

@Injectable()
export class HomeworkService {
  private readonly logger = new Logger(HomeworkService.name);

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly pageRepo: PageRepo,
    private readonly pagePermissionRepo: PagePermissionRepo,
    private readonly pageAccess: PageAccessService,
    private readonly spaceMemberRepo: SpaceMemberRepo,
    private readonly spaceAbility: SpaceAbilityFactory,
    private readonly notificationService: NotificationService,
    private readonly wsService: WsService,
  ) {}

  // ------------------------------------------------------------ Rechte

  private canManageAll(user: User) {
    return hasPermission(user, 'homework');
  }

  private async spaceRights(user: User, spaceId: string, cache?: SpaceRights) {
    const known = cache?.get(spaceId);
    if (known) return known;
    let rights = { create: false, manage: false };
    try {
      const ability = await this.spaceAbility.createForUser(user, spaceId);
      rights = {
        create: ability.can(SpaceCaslAction.Create, SpaceCaslSubject.Page),
        manage: ability.can(SpaceCaslAction.Manage, SpaceCaslSubject.Settings),
      };
    } catch {
      // Kein Mitglied des Bereichs
    }
    cache?.set(spaceId, rights);
    return rights;
  }

  private async canManage(row: Target & { creatorId: string | null }, user: User, cache?: SpaceRights) {
    const own = row.creatorId === user.id;
    if (!row.groupId && !row.spaceId) return own;
    if (row.groupId) return this.canManageAll(user);
    const rights = await this.spaceRights(user, row.spaceId, cache);
    return rights.create && (own || rights.manage || this.canManageAll(user));
  }

  /** Namen/Anzahl der Erledigten: nicht für alle, die etwas eintragen dürfen. */
  private async canSeeProgress(row: Target & { kind: string }, user: User, cache?: SpaceRights) {
    if (row.kind !== 'homework') return false;
    if (row.groupId) return this.canManageAll(user);
    if (!row.spaceId) return false;
    const rights = await this.spaceRights(user, row.spaceId, cache);
    return rights.manage || (this.canManageAll(user) && rights.create);
  }

  private async assertMayTarget(user: User, target: Target) {
    if (target.groupId && target.spaceId) {
      throw new BadRequestException('Choose a group or a space, not both');
    }
    if (target.groupId) {
      if (!this.canManageAll(user)) throw new ForbiddenException();
      await assertNotEditTimedOut(user, null);
      const group = await this.db
        .selectFrom('groups')
        .select('id')
        .where('id', '=', target.groupId)
        .where('workspaceId', '=', user.workspaceId)
        .executeTakeFirst();
      if (!group) throw new NotFoundException('Group not found');
    } else if (target.spaceId) {
      if (!(await this.spaceRights(user, target.spaceId)).create) throw new ForbiddenException();
    }
  }

  /** Bedingung "für mich sichtbar" (Alias h = lt4Homework). */
  private visible(user: User, spaceIds: string[], allGroups: boolean) {
    return (eb: ExpressionBuilder<any, any>) =>
      eb.or([
        eb.and([eb('h.creatorId', '=', user.id), eb('h.spaceId', 'is', null)]),
        ...(spaceIds.length ? [eb('h.spaceId', 'in', spaceIds)] : []),
        ...(allGroups
          ? [eb('h.groupId', 'is not', null)]
          : [
              eb(
                'h.groupId',
                'in',
                this.db.selectFrom('groupUsers').select('groupId').where('userId', '=', user.id) as any,
              ),
            ]),
      ]);
  }

  private async mySpaceIds(user: User): Promise<string[]> {
    const ids = await this.spaceMemberRepo.getUserSpaceIds(user.id);
    if (!ids.length) return [];
    const rows = await this.db
      .selectFrom('spaces')
      .select('id')
      .where('id', 'in', ids)
      .where('deletedAt', 'is', null)
      .execute();
    return rows.map((r) => r.id);
  }

  private async load(id: string, user: User): Promise<HomeworkRow> {
    const row = await this.db
      .selectFrom('lt4Homework as h')
      .select([
        'h.id',
        'h.workspaceId',
        'h.kind',
        'h.title',
        'h.subject',
        'h.groupId',
        'h.spaceId',
        'h.pageId',
        'h.creatorId',
        sql<string>`h.due_date::text`.as('dueDate'),
      ])
      .where('h.id', '=', id)
      .where('h.workspaceId', '=', user.workspaceId)
      .where(this.visible(user, await this.mySpaceIds(user), this.canManageAll(user)) as any)
      .executeTakeFirst();
    // Fremde Einträge verhalten sich wie nicht vorhanden
    if (!row) throw new NotFoundException('Entry not found');
    return row as HomeworkRow;
  }

  private async loadManageable(id: string, user: User) {
    const row = await this.load(id, user);
    if (!(await this.canManage(row, user))) throw new ForbiddenException();
    return row;
  }

  // ------------------------------------------------------------ Lesen

  async list(user: User, dto: HomeworkListDto) {
    if (!isValidDay(dto.from) || !isValidDay(dto.to)) throw new BadRequestException('Invalid date');
    const range = daysBetween(dto.from, dto.to);
    if (range < 0 || range > MAX_RANGE_DAYS) throw new BadRequestException('Invalid date range');

    const allGroups = !!dto.allGroups && this.canManageAll(user);
    const spaceIds = await this.mySpaceIds(user);
    const rows = await this.db
      .selectFrom('lt4Homework as h')
      .leftJoin('groups as g', 'g.id', 'h.groupId')
      .leftJoin('spaces as s', 's.id', 'h.spaceId')
      .leftJoin('users as u', 'u.id', 'h.creatorId')
      .leftJoin('pages as p', (join) =>
        join.onRef('p.id', '=', 'h.pageId').on('p.deletedAt', 'is', null),
      )
      .leftJoin('spaces as ps', 'ps.id', 'p.spaceId')
      .leftJoin('lt4HomeworkState as st', (join) =>
        join.onRef('st.homeworkId', '=', 'h.id').on('st.userId', '=', user.id),
      )
      .select([
        'h.id',
        'h.kind',
        'h.title',
        'h.subject',
        'h.color',
        'h.description',
        sql<string>`h.due_date::text`.as('dueDate'),
        'h.dueTime',
        'h.groupId',
        'h.spaceId',
        'h.creatorId',
        'g.name as groupName',
        's.name as spaceName',
        'u.name as creatorName',
        'p.id as pageId',
        'p.slugId as pageSlugId',
        'p.title as pageTitle',
        'p.icon as pageIcon',
        'ps.slug as pageSpaceSlug',
        'st.doneAt',
      ])
      .where('h.workspaceId', '=', user.workspaceId)
      .where('h.dueDate', '>=', dto.from as any)
      .where('h.dueDate', '<=', dto.to as any)
      .where(this.visible(user, spaceIds, allGroups) as any)
      .orderBy('h.dueDate')
      .orderBy('h.dueTime', (ob) => ob.asc().nullsFirst())
      .orderBy('h.createdAt')
      .limit(MAX_ITEMS)
      .execute();

    const pageIds = [...new Set(rows.map((r) => r.pageId).filter(Boolean))];
    const pages = new Set(
      pageIds.length
        ? await this.pagePermissionRepo.filterAccessiblePageIds({ pageIds, userId: user.id })
        : [],
    );
    // filterAccessiblePageIds prüft nur Seitenrechte, der Bereich zählt extra
    const pageSpaces = new Set(spaceIds);
    const pageSpaceOf = new Map(
      pageIds.length
        ? (
            await this.db.selectFrom('pages').select(['id', 'spaceId']).where('id', 'in', pageIds).execute()
          ).map((p) => [p.id, p.spaceId])
        : [],
    );

    const cache: SpaceRights = new Map();
    const items = [];
    for (const r of rows) {
      const showPage = r.pageId && pages.has(r.pageId) && pageSpaces.has(pageSpaceOf.get(r.pageId));
      items.push({
        id: r.id,
        kind: r.kind,
        title: r.title,
        subject: r.subject,
        color: r.color,
        description: r.description,
        dueDate: r.dueDate,
        dueTime: r.dueTime,
        groupId: r.groupId,
        spaceId: r.spaceId,
        targetName: r.groupName ?? r.spaceName ?? null,
        creatorName: r.creatorName,
        isOwn: r.creatorId === user.id,
        done: !!r.doneAt,
        page: showPage
          ? { id: r.pageId, slugId: r.pageSlugId, title: r.pageTitle, icon: r.pageIcon, spaceSlug: r.pageSpaceSlug }
          : null,
        // Verknüpfte Seite ohne eigenen Zugriff: beim Bearbeiten nicht versehentlich lösen
        hasHiddenPage: !!r.pageId && !showPage,
        canManage: await this.canManage(r, user, cache),
        canSeeProgress: await this.canSeeProgress(r, user, cache),
      });
    }
    return { items, truncated: rows.length >= MAX_ITEMS };
  }

  /** Offene Hausaufgaben ab heute: in den nächsten 7 Tagen, davon bis morgen fällig. */
  async counts(user: User) {
    const { day: today } = localDay(new Date(), user.timezone);
    const rows = await this.db
      .selectFrom('lt4Homework as h')
      .leftJoin('lt4HomeworkState as st', (join) =>
        join.onRef('st.homeworkId', '=', 'h.id').on('st.userId', '=', user.id),
      )
      .leftJoin('groupUsers as gu', (join) =>
        join.onRef('gu.groupId', '=', 'h.groupId').on('gu.userId', '=', user.id),
      )
      .select([sql<string>`h.due_date::text`.as('dueDate')])
      .where('h.workspaceId', '=', user.workspaceId)
      .where('h.kind', '=', 'homework')
      .where('st.doneAt', 'is', null)
      .where('h.dueDate', '>=', today as any)
      .where('h.dueDate', '<=', addDays(today, 7) as any)
      .where(this.visible(user, await this.mySpaceIds(user), false) as any)
      // Selbst für andere eingetragen (z. B. Lehrkraft): nicht als eigene Aufgabe zählen
      .where((eb) => eb.or([eb('h.groupId', 'is', null), eb('gu.userId', 'is not', null)]))
      .where((eb) =>
        this.canManageAll(user)
          ? eb.or([
              eb('h.creatorId', 'is distinct from', user.id),
              eb.and([eb('h.groupId', 'is', null), eb('h.spaceId', 'is', null)]),
            ])
          : eb.lit(true),
      )
      .limit(500)
      .execute();
    return { open: rows.length, due: rows.filter((r) => r.dueDate <= addDays(today, 1)).length };
  }

  /** Wofür darf ich eintragen, welche Fächer gibt es schon, meine Erinnerungen. */
  async options(user: User) {
    const canManageAll = this.canManageAll(user);
    const spaceIds = await this.mySpaceIds(user);
    const allSpaces = spaceIds.length
      ? await this.db.selectFrom('spaces').select(['id', 'name']).where('id', 'in', spaceIds).orderBy('name').execute()
      : [];
    const spaces: { id: string; name: string }[] = [];
    for (const s of allSpaces) {
      if ((await this.spaceRights(user, s.id)).create) spaces.push(s);
    }
    const groups = canManageAll
      ? await this.db
          .selectFrom('groups')
          .select(['id', 'name', 'isDefault'])
          .where('workspaceId', '=', user.workspaceId)
          .orderBy('isDefault', 'desc')
          .orderBy('name')
          .execute()
      : [];
    // Letzte Farbe je Fach, damit "Mathe" überall gleich aussieht
    const subjects = await this.db
      .selectFrom('lt4Homework as h')
      .distinctOn('h.subject')
      .select(['h.subject', 'h.color'])
      .where('h.workspaceId', '=', user.workspaceId)
      .where('h.subject', 'is not', null)
      .where(this.visible(user, spaceIds, canManageAll) as any)
      .orderBy('h.subject')
      .orderBy('h.createdAt', 'desc')
      .limit(200)
      .execute();
    return {
      canManageAll,
      spaces,
      groups,
      subjects: subjects.map((s) => ({ name: s.subject, color: s.color })),
      settings: await this.loadSettings(user.id),
    };
  }

  private async loadSettings(userId: string) {
    const row = await this.db
      .selectFrom('users')
      .select(sql<unknown>`settings->'homework'`.as('homework'))
      .where('id', '=', userId)
      .executeTakeFirst();
    return normalizeHomeworkSettings(row?.homework);
  }

  async saveSettings(user: User, dto: HomeworkSettingsDto) {
    const settings = normalizeHomeworkSettings({ ...(await this.loadSettings(user.id)), ...dto });
    await this.db
      .updateTable('users')
      .set({
        settings: sql`COALESCE(settings, '{}'::jsonb)
          || jsonb_build_object('homework', ${JSON.stringify(settings)}::text::jsonb)` as any,
        updatedAt: new Date(),
      })
      .where('id', '=', user.id)
      .execute();
    return settings;
  }

  async progress(user: User, id: string) {
    const row = await this.load(id, user);
    if (!(await this.canSeeProgress(row, user))) throw new ForbiddenException();
    const ids = (await this.recipientIds(row)).filter((u) => u !== row.creatorId);
    if (!ids.length) return { people: [] };
    const people = await this.db
      .selectFrom('users as u')
      .leftJoin('lt4HomeworkState as st', (join) =>
        join.onRef('st.userId', '=', 'u.id').on('st.homeworkId', '=', row.id),
      )
      .select(['u.id', 'u.name', 'u.avatarUrl', 'st.doneAt'])
      .where('u.id', 'in', ids)
      .where('u.deletedAt', 'is', null)
      .where('u.deactivatedAt', 'is', null)
      .orderBy('u.name')
      .execute();
    return { people };
  }

  // ------------------------------------------------------------ Schreiben

  private async values(dto: HomeworkInputDto, user: User, old?: HomeworkRow) {
    if (!isValidDay(dto.dueDate)) throw new BadRequestException('Invalid date');
    const title = dto.title.trim();
    if (!title) throw new BadRequestException('Title missing');
    // Ohne Angabe bleibt die Seite; sie kann verknüpft sein, ohne dass ich sie sehen darf
    const pageId = dto.pageId === undefined ? (old?.pageId ?? null) : dto.pageId;
    if (pageId && pageId !== old?.pageId) {
      const page = await this.pageRepo.findById(pageId);
      if (!page || page.deletedAt || page.workspaceId !== user.workspaceId) {
        throw new NotFoundException('Page not found');
      }
      await this.pageAccess.validateCanView(page, user);
    }
    return {
      kind: dto.kind,
      title,
      subject: dto.subject?.trim() || null,
      color: dto.color,
      description: dto.description?.trim() || null,
      dueDate: dto.dueDate,
      dueTime: dto.dueTime || null,
      groupId: dto.groupId ?? null,
      spaceId: dto.spaceId ?? null,
      pageId,
    };
  }

  async create(user: User, dto: HomeworkInputDto) {
    const values = await this.values(dto, user);
    await this.assertMayTarget(user, values);
    const row = await this.db
      .insertInto('lt4Homework')
      .values({ ...values, workspaceId: user.workspaceId, creatorId: user.id })
      .returning('id')
      .executeTakeFirstOrThrow();
    await this.changed(user, [values]);
    if (dto.notify) await this.announce({ ...values, ...row }, user, 'new');
    return { id: row.id };
  }

  async update(user: User, dto: HomeworkUpdateDto) {
    const old = await this.loadManageable(dto.id, user);
    const values = await this.values(dto, user, old);
    const retargeted = old.groupId !== values.groupId || old.spaceId !== values.spaceId;
    if (retargeted) {
      // Nur eigene Einträge auf "nur für mich" stellen, sonst wären sie für alle weg
      if (!values.groupId && !values.spaceId && old.creatorId !== user.id) throw new ForbiddenException();
      await this.assertMayTarget(user, values);
    }
    await this.db
      .updateTable('lt4Homework')
      .set({ ...values, updatedAt: new Date() })
      .where('id', '=', old.id)
      .execute();
    const moved = old.dueDate !== values.dueDate;
    if (moved) await this.resetReminders(old.id);
    await this.changed(user, [old, values]);
    if (dto.notify && (retargeted || moved)) {
      await this.announce({ ...values, id: old.id }, user, retargeted ? 'new' : 'moved');
    }
    return { success: true };
  }

  /** Verschieben im Kalender; andere erfahren davon (Hausaufgabe jetzt an anderem Tag). */
  async move(user: User, id: string, dueDate: string) {
    if (!isValidDay(dueDate)) throw new BadRequestException('Invalid date');
    const row = await this.loadManageable(id, user);
    if (row.dueDate === dueDate) return { success: true };
    await this.db
      .updateTable('lt4Homework')
      .set({ dueDate, updatedAt: new Date() })
      .where('id', '=', row.id)
      .execute();
    await this.resetReminders(row.id);
    await this.changed(user, [row]);
    await this.announce({ ...row, dueDate }, user, 'moved');
    return { success: true };
  }

  async remove(user: User, id: string) {
    const row = await this.loadManageable(id, user);
    await this.db.deleteFrom('lt4Homework').where('id', '=', row.id).execute();
    await this.changed(user, [row]);
    return { success: true };
  }

  async setDone(user: User, id: string, done: boolean) {
    const row = await this.load(id, user);
    if (row.kind !== 'homework') throw new BadRequestException('Only homework can be ticked off');
    const doneAt = done ? new Date() : null;
    await this.db
      .insertInto('lt4HomeworkState')
      .values({ homeworkId: row.id, userId: user.id, doneAt })
      .onConflict((oc) => oc.columns(['homeworkId', 'userId']).doUpdateSet({ doneAt }))
      .execute();
    await this.refresh([user.id]);
    return { success: true, done };
  }

  private async resetReminders(homeworkId: string) {
    await this.db
      .updateTable('lt4HomeworkState')
      .set({ remindedAt: null })
      .where('homeworkId', '=', homeworkId)
      .execute();
  }

  // ------------------------------------------------------------ Beteiligte

  /** Für wen gilt der Eintrag? (ohne Rücksicht auf erledigt) */
  private async recipientIds(row: Target & { creatorId?: string | null }): Promise<string[]> {
    if (row.groupId) {
      const rows = await this.db
        .selectFrom('groupUsers')
        .select('userId')
        .where('groupId', '=', row.groupId)
        .execute();
      return rows.map((r) => r.userId);
    }
    if (row.spaceId) {
      const rows = await this.db
        .selectFrom('spaceMembers')
        .select('userId')
        .where('spaceId', '=', row.spaceId)
        .where('userId', 'is not', null)
        .union(
          this.db
            .selectFrom('spaceMembers')
            .innerJoin('groupUsers', 'groupUsers.groupId', 'spaceMembers.groupId')
            .select('groupUsers.userId')
            .where('spaceMembers.spaceId', '=', row.spaceId),
        )
        .execute();
      return rows.map((r) => r.userId);
    }
    return row.creatorId ? [row.creatorId] : [];
  }

  private async changed(user: User, targets: Target[]) {
    const ids = new Set([user.id]);
    for (const t of targets) for (const id of await this.recipientIds(t)) ids.add(id);
    await this.refresh([...ids]);
  }

  /** Offene Kalender neu laden lassen (es geht kein Inhalt über den Kanal). */
  private async refresh(userIds: string[]) {
    await this.wsService.emitToUsers(userIds, { operation: 'invalidate', entity: ['lt4-homework'] });
  }

  private async announce(
    row: Target & { id: string; kind: string; title: string; subject: string | null; dueDate: string },
    actor: User,
    event: 'new' | 'moved',
  ) {
    if (!row.groupId && !row.spaceId) return;
    // Für Vergangenes braucht niemand eine Meldung
    if (row.dueDate < localDay(new Date(), actor.timezone).day) return;
    const ids = (await this.recipientIds(row)).filter((id) => id !== actor.id);
    if (!ids.length) return;
    await this.db
      .updateTable('lt4Homework')
      .set({ announcedAt: new Date() })
      .where('id', '=', row.id)
      .execute();
    const users = await this.db
      .selectFrom('users')
      .select(['id', sql<unknown>`settings->'homework'`.as('homework')])
      .where('id', 'in', ids)
      .execute();
    const targets = users.filter((u) => normalizeHomeworkSettings(u.homework).notifyNew);
    // Nicht auf den Versand warten: bei großen Gruppen dauert er
    void (async () => {
      for (const u of targets) {
        try {
          await this.notificationService.create({
            userId: u.id,
            workspaceId: actor.workspaceId,
            type: HOMEWORK_NOTIFICATION,
            actorId: actor.id,
            data: notificationData(row, event),
          });
        } catch (err) {
          this.logger.warn(`Benachrichtigung fehlgeschlagen: ${err}`);
        }
      }
    })();
  }
}

export function notificationData(
  row: { id: string; kind: string; title: string; subject: string | null; dueDate: string },
  event: 'new' | 'moved' | 'reminder',
) {
  return {
    homeworkId: row.id,
    event,
    kind: row.kind,
    title: row.title,
    subject: row.subject,
    dueDate: row.dueDate,
  };
}
