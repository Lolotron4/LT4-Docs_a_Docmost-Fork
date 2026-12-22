// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Notizen auf Seiten. Wer was sieht:
//   private = nur die eigene Person (auch Owner/Admins sehen sie nicht)
//   space   = alle angemeldeten Personen, die die Seite öffnen dürfen
//   public  = zusätzlich Gäste über geteilte Links und veröffentlichte Bereiche
// Gäste mit erweitertem Zugriff (lt4/guest-write) schreiben immer öffentliche Notizen.
// Wer darf schreiben: private = Leserecht, space = Kommentarrecht, public = Schreibrecht.
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { FastifyRequest } from 'fastify';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { Page, User, Workspace } from '@docmost/db/types/entity.types';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PagePermissionRepo } from '@docmost/db/repos/page/page-permission.repo';
import SpaceAbilityFactory from '../../core/casl/abilities/space-ability.factory';
import {
  SpaceCaslAction,
  SpaceCaslSubject,
} from '../../core/casl/interfaces/space-ability.type';
import { PageAccessService } from '../../core/page/page-access/page-access.service';
import { ShareService } from '../../core/share/share.service';
import { PublicSpaceService } from '../../core/public-space/public-space.service';
import { WsService } from '../../ws/ws.service';
import { GuestSession, GuestWriteService } from '../guest-write/guest-write.service';
import {
  CreateNoteDto,
  GuestCreateNoteDto,
  GuestNoteIdDto,
  GuestNotesDto,
  GuestUpdateNoteDto,
  NotePositionDto,
  NoteVisibility,
  UpdateNoteDto,
} from './page-notes.dto';

/** Obergrenze pro Person und Seite, damit niemand eine Seite zuspammt */
export const MAX_NOTES_PER_USER = 100;
/** Ein Gast-Passwort gilt oft für eine ganze Klasse, darum pro Passwort und Seite mehr */
export const MAX_NOTES_PER_GUEST_PASSWORD = 300;

type NoteRow = {
  id: string;
  pageId: string;
  creatorId: string | null;
  visibility: string;
  color: string;
  text: string;
  anchorId: string | null;
  posX: number | null;
  posY: number | null;
  posTop: number | null;
  createdAt: Date;
  updatedAt: Date;
  guestName: string | null;
  guestId: string | null;
};

const NOTE_COLUMNS = [
  'lt4PageNotes.id',
  'lt4PageNotes.pageId',
  'lt4PageNotes.creatorId',
  'lt4PageNotes.visibility',
  'lt4PageNotes.color',
  'lt4PageNotes.text',
  'lt4PageNotes.anchorId',
  'lt4PageNotes.posX',
  'lt4PageNotes.posY',
  'lt4PageNotes.posTop',
  'lt4PageNotes.createdAt',
  'lt4PageNotes.updatedAt',
  'lt4PageNotes.guestName',
  'lt4PageNotes.guestId',
] as const;

@Injectable()
export class PageNotesService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly pageRepo: PageRepo,
    private readonly pagePermissionRepo: PagePermissionRepo,
    private readonly pageAccess: PageAccessService,
    private readonly spaceAbility: SpaceAbilityFactory,
    private readonly shareService: ShareService,
    private readonly guestWrite: GuestWriteService,
    private readonly publicSpaceService: PublicSpaceService,
    private readonly wsService: WsService,
  ) {}

  private async loadPage(pageId: string, user: User): Promise<Page> {
    const page = await this.pageRepo.findById(pageId);
    if (!page || page.deletedAt || page.workspaceId !== user.workspaceId) {
      throw new NotFoundException('Page not found');
    }
    await this.pageAccess.validateCanView(page, user);
    return page;
  }

  /** Fremde private Notizen verhalten sich wie nicht vorhanden. */
  private async loadNote(noteId: string, user: User) {
    const note = (await this.db
      .selectFrom('lt4PageNotes')
      .select(NOTE_COLUMNS)
      .where('lt4PageNotes.id', '=', noteId)
      .where('lt4PageNotes.workspaceId', '=', user.workspaceId)
      .executeTakeFirst()) as NoteRow | undefined;
    if (!note || (note.visibility === 'private' && note.creatorId !== user.id)) {
      throw new NotFoundException('Note not found');
    }
    return { note, page: await this.loadPage(note.pageId, user) };
  }

  private async assertMayWrite(page: Page, user: User, visibility: NoteVisibility) {
    if (visibility === 'space') {
      await this.pageAccess.validateCanComment(page, user, user.workspaceId);
    } else if (visibility === 'public') {
      await this.pageAccess.validateCanEdit(page, user);
    }
  }

  private async mayWrite(page: Page, user: User, visibility: NoteVisibility) {
    try {
      await this.assertMayWrite(page, user, visibility);
      return true;
    } catch (err) {
      if (err instanceof ForbiddenException) return false;
      throw err;
    }
  }

  private async canModerate(page: Page, user: User) {
    const ability = await this.spaceAbility.createForUser(user, page.spaceId);
    return ability.can(SpaceCaslAction.Manage, SpaceCaslSubject.Settings);
  }

  private position(row: NoteRow) {
    return row.posY === null || row.posX === null
      ? null
      : { anchorId: row.anchorId, x: row.posX, y: row.posY, top: row.posTop ?? 0 };
  }

  private positionColumns(position: NotePositionDto | null | undefined) {
    return {
      anchorId: position?.anchorId ?? null,
      posX: position?.x ?? null,
      posY: position?.y ?? null,
      posTop: position?.top ?? null,
    };
  }

  private cleanText(text: string) {
    const clean = text.replace(/\u0000/g, '').trim();
    if (!clean) throw new BadRequestException('Note is empty');
    return clean;
  }

  async list(pageId: string, user: User) {
    const page = await this.loadPage(pageId, user);
    const rows = await this.db
      .selectFrom('lt4PageNotes')
      .leftJoin('users', 'users.id', 'lt4PageNotes.creatorId')
      .select([...NOTE_COLUMNS, 'users.name as creatorName', 'users.avatarUrl as creatorAvatar'])
      .where('lt4PageNotes.pageId', '=', page.id)
      .where((eb) =>
        eb.or([
          eb('lt4PageNotes.creatorId', '=', user.id),
          eb('lt4PageNotes.visibility', '!=', 'private'),
        ]),
      )
      .orderBy('lt4PageNotes.createdAt', 'desc')
      .execute();

    const [space, isPublic, moderate] = await Promise.all([
      this.mayWrite(page, user, 'space'),
      this.mayWrite(page, user, 'public'),
      this.canModerate(page, user),
    ]);

    return {
      allowed: { private: true, space, public: isPublic },
      items: rows.map((r) => {
        const isOwn = r.creatorId === user.id;
        return {
          id: r.id,
          visibility: r.visibility,
          color: r.color,
          text: r.text,
          position: this.position(r as NoteRow),
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
          isOwn,
          // Zettel von Gästen räumt auf, wer die Seite bearbeiten darf
          canDelete: isOwn || moderate || (!r.creatorId && isPublic),
          isGuest: !r.creatorId,
          creator: {
            id: r.creatorId,
            name: r.creatorName ?? r.guestName,
            avatarUrl: r.creatorAvatar,
          },
        };
      }),
    };
  }

  async create(dto: CreateNoteDto, user: User) {
    const page = await this.loadPage(dto.pageId, user);
    await this.assertMayWrite(page, user, dto.visibility);
    const text = this.cleanText(dto.text);

    const { count } = await this.db
      .selectFrom('lt4PageNotes')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('pageId', '=', page.id)
      .where('creatorId', '=', user.id)
      .executeTakeFirstOrThrow();
    if (Number(count) >= MAX_NOTES_PER_USER) {
      throw new BadRequestException('Too many notes on this page');
    }

    const row = await this.db
      .insertInto('lt4PageNotes')
      .values({
        workspaceId: page.workspaceId,
        pageId: page.id,
        creatorId: user.id,
        visibility: dto.visibility,
        color: dto.color,
        text,
        ...this.positionColumns(dto.position),
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    await this.notify(page, user, [dto.visibility]);
    return { id: row.id };
  }

  async update(dto: UpdateNoteDto, user: User) {
    const { note, page } = await this.loadNote(dto.noteId, user);
    if (note.creatorId !== user.id) {
      throw new ForbiddenException('You can only edit your own notes');
    }
    // Zurück auf privat geht immer, alles andere braucht das Recht der Zielsichtbarkeit
    const visibility = dto.visibility ?? (note.visibility as NoteVisibility);
    await this.assertMayWrite(page, user, visibility);

    await this.db
      .updateTable('lt4PageNotes')
      .set({
        visibility,
        ...(dto.color ? { color: dto.color } : {}),
        ...(typeof dto.text === 'string' ? { text: this.cleanText(dto.text) } : {}),
        ...(dto.position !== undefined ? this.positionColumns(dto.position) : {}),
        updatedAt: new Date(),
      })
      .where('id', '=', note.id)
      .execute();

    await this.notify(page, user, [note.visibility, visibility]);
    return { success: true };
  }

  async remove(noteId: string, user: User) {
    const { note, page } = await this.loadNote(noteId, user);
    const mayDelete =
      note.creatorId === user.id ||
      (await this.canModerate(page, user)) ||
      (!note.creatorId && (await this.mayWrite(page, user, 'public')));
    if (!mayDelete) {
      throw new ForbiddenException('You can only delete your own notes');
    }
    await this.db.deleteFrom('lt4PageNotes').where('id', '=', note.id).execute();
    await this.notify(page, user, [note.visibility]);
    return { success: true };
  }

  /**
   * Öffentliche Notizen für Gäste. Gleiche Prüfungen wie beim Seiteninhalt, ohne Namen.
   * Mit erweitertem Zugriff kommen die Namen anderer Gäste und "gehört mir" dazu.
   */
  async listForGuests(dto: GuestNotesDto, workspace: Workspace, req: FastifyRequest) {
    let pageId: string;
    let session: GuestSession | null = null;
    if (dto.spaceSlug) {
      pageId = await this.publicSpacePageId(dto.spaceSlug, dto.pageId, workspace);
    } else {
      const access = await this.guestWrite.open(dto.pageId, workspace, req);
      pageId = access.page.id;
      session = access.session;
    }

    const rows = (await this.db
      .selectFrom('lt4PageNotes')
      .select(NOTE_COLUMNS)
      .where('lt4PageNotes.pageId', '=', pageId)
      .where('lt4PageNotes.visibility', '=', 'public')
      .orderBy('lt4PageNotes.createdAt', 'desc')
      .execute()) as NoteRow[];

    return {
      items: rows.map((r) => ({
        id: r.id,
        color: r.color,
        text: r.text,
        position: this.position(r),
        ...(session
          ? { guestName: r.guestName, isOwn: r.guestId === session.guestId }
          : {}),
      })),
    };
  }

  async createAsGuest(dto: GuestCreateNoteDto, workspace: Workspace, req: FastifyRequest) {
    const { page, session } = await this.guestWrite.openForWriting(dto.pageId, workspace, req);
    const text = this.cleanText(dto.text);
    const { count } = await this.db
      .selectFrom('lt4PageNotes')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('pageId', '=', page.id)
      .where('guestPasswordId', '=', session.passwordId)
      .executeTakeFirstOrThrow();
    if (Number(count) >= MAX_NOTES_PER_GUEST_PASSWORD) {
      throw new BadRequestException('Too many notes on this page');
    }
    const row = await this.db
      .insertInto('lt4PageNotes')
      .values({
        workspaceId: page.workspaceId,
        pageId: page.id,
        creatorId: null,
        guestName: session.name,
        guestId: session.guestId,
        guestPasswordId: session.passwordId,
        visibility: 'public',
        color: dto.color,
        text,
        ...this.positionColumns(dto.position),
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    await this.notify(page, null, ['public']);
    return { id: row.id };
  }

  async updateAsGuest(dto: GuestUpdateNoteDto, workspace: Workspace, req: FastifyRequest) {
    const { page, noteId } = await this.ownGuestNote(dto, workspace, req);
    await this.db
      .updateTable('lt4PageNotes')
      .set({
        ...(dto.color ? { color: dto.color } : {}),
        ...(typeof dto.text === 'string' ? { text: this.cleanText(dto.text) } : {}),
        ...(dto.position !== undefined ? this.positionColumns(dto.position) : {}),
        updatedAt: new Date(),
      })
      .where('id', '=', noteId)
      .execute();
    await this.notify(page, null, ['public']);
    return { success: true };
  }

  async removeAsGuest(dto: GuestNoteIdDto, workspace: Workspace, req: FastifyRequest) {
    const { page, noteId } = await this.ownGuestNote(dto, workspace, req);
    await this.db.deleteFrom('lt4PageNotes').where('id', '=', noteId).execute();
    await this.notify(page, null, ['public']);
    return { success: true };
  }

  /** Nur die Notiz desselben Gastes auf genau dieser Seite. */
  private async ownGuestNote(dto: GuestNoteIdDto, workspace: Workspace, req: FastifyRequest) {
    const { page, session } = await this.guestWrite.openForWriting(dto.pageId, workspace, req);
    const note = await this.db
      .selectFrom('lt4PageNotes')
      .select('id')
      .where('id', '=', dto.noteId)
      .where('pageId', '=', page.id)
      .where('creatorId', 'is', null)
      .where('guestId', '=', session.guestId)
      .executeTakeFirst();
    if (!note) throw new NotFoundException('Note not found');
    return { page, noteId: note.id };
  }

  private async publicSpacePageId(spaceSlug: string, pageId: string, workspace: Workspace) {
    const { page } = await this.publicSpaceService.getPublicPage(spaceSlug, pageId, workspace, {
      includeContent: false,
    });
    if (!page) throw new NotFoundException('Page not found');
    return page.id;
  }

  /**
   * Offene Seiten neu laden lassen. Es wird nur "neu laden" gesendet, nie der Text.
   * Geht an die Personen statt an den Bereich: Den Raum eines Bereichs betritt ein
   * Browser nur beim Verbinden, wer später dazukam, würde sonst nichts mitbekommen.
   */
  private async notify(page: Page, user: User | null, visibilities: string[]) {
    const recipients = visibilities.some((v) => v !== 'private')
      ? await this.viewerIds(page)
      : [];
    await this.wsService.emitToUsers([...new Set([...recipients, ...(user ? [user.id] : [])])], {
      operation: 'invalidate',
      spaceId: page.spaceId,
      entity: ['lt4-page-notes', page.id],
    });
  }

  /** Mitglieder des Bereichs (direkt oder über Gruppen), die die Seite öffnen dürfen. */
  private async viewerIds(page: Page): Promise<string[]> {
    const rows = await this.db
      .selectFrom('spaceMembers')
      .select('userId')
      .where('spaceId', '=', page.spaceId)
      .where('userId', 'is not', null)
      .union(
        this.db
          .selectFrom('spaceMembers')
          .innerJoin('groupUsers', 'groupUsers.groupId', 'spaceMembers.groupId')
          .select('groupUsers.userId')
          .where('spaceMembers.spaceId', '=', page.spaceId),
      )
      .execute();
    return this.pagePermissionRepo.getUserIdsWithPageAccess(
      page.id,
      rows.map((r) => r.userId),
    );
  }
}
