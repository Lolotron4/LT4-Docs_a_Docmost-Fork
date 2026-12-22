// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Kommentare von Gästen mit erweitertem Zugriff. Sie liegen in der normalen
// Kommentar-Tabelle und erscheinen bei angemeldeten Personen in der Kommentarleiste.
//
// Gäste sehen nur Unterhaltungen, die ein Gast begonnen hat, samt den Antworten darauf.
// Interne Kommentare der Seite bleiben verborgen. Ausgeliefert wird nur Text.
import { InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import { FastifyRequest } from 'fastify';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { Workspace } from '@docmost/db/types/entity.types';
import { CommentRepo } from '@docmost/db/repos/comment/comment.repo';
import { QueueJob, QueueName } from '../../integrations/queue/constants';
import { ICommentNotificationJob } from '../../integrations/queue/constants/queue.interface';
import { AUDIT_SERVICE, IAuditService } from '../../integrations/audit/audit.service';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import { WsService } from '../../ws/ws.service';
import { commentText } from '../webhooks/webhook-dispatcher.service';
import { GuestWriteService } from './guest-write.service';
import { textToCommentDoc } from './guest-comment-text';
import {
  GuestCommentCreateDto,
  GuestCommentIdDto,
  GuestCommentUpdateDto,
} from './guest-write.dto';

/** Pro Passwort und Seite; ein Passwort gilt oft für eine ganze Klasse */
export const MAX_COMMENTS_PER_GUEST_PASSWORD = 2000;

@Injectable()
export class GuestCommentsService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly guestWrite: GuestWriteService,
    private readonly commentRepo: CommentRepo,
    private readonly wsService: WsService,
    @InjectQueue(QueueName.NOTIFICATION_QUEUE) private readonly notificationQueue: Queue,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
  ) {}

  async list(pageId: string, workspace: Workspace, req: FastifyRequest) {
    const { page, session } = await this.guestWrite.openForWriting(pageId, workspace, req);
    const rows = await this.db
      .selectFrom('comments as c')
      .leftJoin('comments as parent', 'parent.id', 'c.parentCommentId')
      .leftJoin('users', 'users.id', 'c.creatorId')
      .select([
        'c.id',
        'c.parentCommentId',
        'c.content',
        'c.selection',
        'c.guestName',
        'c.guestId',
        'c.createdAt',
        'c.editedAt',
        'c.resolvedAt',
        'users.name as userName',
      ])
      .where('c.pageId', '=', page.id)
      .where((eb) =>
        eb.or([
          eb.and([eb('c.parentCommentId', 'is', null), eb('c.guestName', 'is not', null)]),
          eb('parent.guestName', 'is not', null),
        ]),
      )
      .orderBy('c.id')
      .execute();
    return {
      items: rows.map((r) => ({
        id: r.id,
        parentCommentId: r.parentCommentId,
        author: r.guestName ?? r.userName ?? null,
        isGuest: r.guestName !== null,
        isOwn: r.guestId === session.guestId,
        text: commentText(r.content),
        selection: r.selection,
        createdAt: r.createdAt,
        editedAt: r.editedAt,
        resolved: r.resolvedAt !== null,
      })),
    };
  }

  async create(dto: GuestCommentCreateDto, workspace: Workspace, req: FastifyRequest) {
    const { page, session } = await this.guestWrite.openForWriting(dto.pageId, workspace, req);
    const text = cleanText(dto.text);

    if (dto.parentCommentId) {
      const parent = await this.commentRepo.findById(dto.parentCommentId);
      // Interne Kommentare verhalten sich für Gäste wie nicht vorhanden
      if (!parent || parent.pageId !== page.id || parent.parentCommentId || !parent.guestName) {
        throw new NotFoundException('Comment not found');
      }
      if (parent.resolvedAt) throw new BadRequestException('This comment is already resolved');
    }

    const { count } = await this.db
      .selectFrom('comments')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('pageId', '=', page.id)
      .where('guestPasswordId', '=', session.passwordId)
      .executeTakeFirstOrThrow();
    if (Number(count) >= MAX_COMMENTS_PER_GUEST_PASSWORD) {
      throw new BadRequestException('Too many comments on this page');
    }

    const inserted = await this.commentRepo.insertComment({
      pageId: page.id,
      spaceId: page.spaceId,
      workspaceId: page.workspaceId,
      content: textToCommentDoc(text) as any,
      selection: dto.parentCommentId ? null : dto.selection?.trim() || null,
      type: 'page',
      parentCommentId: dto.parentCommentId ?? null,
      creatorId: null,
      guestName: session.name,
      guestId: session.guestId,
      guestPasswordId: session.passwordId,
    });

    const job: ICommentNotificationJob = {
      commentId: inserted.id,
      parentCommentId: dto.parentCommentId,
      pageId: page.id,
      spaceId: page.spaceId,
      workspaceId: page.workspaceId,
      actorId: null,
      guestName: session.name,
      mentionedUserIds: [],
      notifyWatchers: !dto.parentCommentId,
    };
    await this.notificationQueue.add(QueueJob.COMMENT_NOTIFICATION, job);
    await this.emit('commentCreated', inserted.id, page);
    this.auditService.logWithContext(
      {
        event: AuditEvent.COMMENT_CREATED,
        resourceType: AuditResource.COMMENT,
        resourceId: inserted.id,
        spaceId: page.spaceId,
        metadata: { pageId: page.id, guestName: session.name },
      },
      { workspaceId: page.workspaceId },
    );
    return { id: inserted.id };
  }

  async update(dto: GuestCommentUpdateDto, workspace: Workspace, req: FastifyRequest) {
    const text = cleanText(dto.text);
    const { page, comment } = await this.ownComment(dto, workspace, req);
    const now = new Date();
    await this.commentRepo.updateComment(
      { content: textToCommentDoc(text) as any, editedAt: now, updatedAt: now },
      comment.id,
    );
    await this.emit('commentUpdated', comment.id, page);
    return { success: true };
  }

  async remove(dto: GuestCommentIdDto, workspace: Workspace, req: FastifyRequest) {
    const { page, comment } = await this.ownComment(dto, workspace, req);
    // Sonst verschwänden auch die Antworten anderer
    if (await this.commentRepo.hasChildren(comment.id)) {
      throw new BadRequestException('Comments with replies cannot be deleted');
    }
    await this.commentRepo.deleteComment(comment.id);
    void this.wsService.emitCommentEvent(page.spaceId, page.id, {
      operation: 'commentDeleted',
      pageId: page.id,
      commentId: comment.id,
    });
    return { success: true };
  }

  private async ownComment(dto: GuestCommentIdDto, workspace: Workspace, req: FastifyRequest) {
    const { page, session } = await this.guestWrite.openForWriting(dto.pageId, workspace, req);
    const comment = await this.commentRepo.findById(dto.commentId);
    if (!comment || comment.pageId !== page.id || comment.guestId !== session.guestId) {
      throw new NotFoundException('Comment not found');
    }
    return { page, comment };
  }

  /** Offene Kommentarleisten angemeldeter Personen sofort aktualisieren. */
  private async emit(
    operation: 'commentCreated' | 'commentUpdated',
    commentId: string,
    page: { id: string; spaceId: string },
  ) {
    const comment = await this.commentRepo.findById(commentId, {
      includeCreator: true,
      includeResolvedBy: true,
    });
    void this.wsService.emitCommentEvent(page.spaceId, page.id, {
      operation,
      pageId: page.id,
      comment,
    });
  }
}

function cleanText(raw: string) {
  const text = raw.replace(/\u0000/g, '').trim();
  if (!text) throw new BadRequestException('Comment is empty');
  return text;
}
