// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { FastifyReply, FastifyRequest } from 'fastify';
import { ShareRepo } from '@docmost/db/repos/share/share.repo';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { PageAccessService } from '../../core/page/page-access/page-access.service';
import { AUDIT_SERVICE, IAuditService } from '../../integrations/audit/audit.service';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import { GuestWriteEndpoint } from './guest-write.decorator';
import { GuestWriteService } from './guest-write.service';
import { GuestCommentsService } from './guest-comments.service';
import {
  GuestCommentCreateDto,
  GuestCommentIdDto,
  GuestCommentUpdateDto,
  GuestPageDto,
  GuestPasswordAddDto,
  GuestPasswordDeleteDto,
  GuestUnlockDto,
  GuestWriteShareDto,
  GuestWriteUpdateDto,
} from './guest-write.dto';

/** Verwaltung im Teilen-Dialog: alle, die die Seite bearbeiten dürfen. */
@UseGuards(JwtAuthGuard)
@Controller('lt4-guest-write')
export class GuestWriteController {
  constructor(
    private readonly service: GuestWriteService,
    private readonly shareRepo: ShareRepo,
    private readonly pageRepo: PageRepo,
    private readonly pageAccess: PageAccessService,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
  ) {}

  private async loadShare(shareId: string, user: User) {
    const share = await this.shareRepo.findById(shareId);
    if (!share || share.workspaceId !== user.workspaceId) {
      throw new NotFoundException('Share not found');
    }
    const page = await this.pageRepo.findById(share.pageId);
    if (!page || page.deletedAt) throw new NotFoundException('Page not found');
    await this.pageAccess.validateCanEdit(page, user);
    return share;
  }

  private audit(
    share: { id: string; spaceId: string; pageId: string },
    guestWrite: Record<string, unknown>,
  ) {
    this.auditService.log({
      event: AuditEvent.SHARE_UPDATED,
      resourceType: AuditResource.SHARE,
      resourceId: share.id,
      spaceId: share.spaceId,
      metadata: { pageId: share.pageId, guestWrite },
    });
  }

  @HttpCode(HttpStatus.OK)
  @Post('settings')
  async settings(@Body() dto: GuestWriteShareDto, @AuthUser() user: User) {
    const share = await this.loadShare(dto.shareId, user);
    return this.service.getSettings(share.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('update')
  async update(@Body() dto: GuestWriteUpdateDto, @AuthUser() user: User) {
    const share = await this.loadShare(dto.shareId, user);
    await this.service.setEnabled(share, dto.enabled);
    this.audit(share, { enabled: dto.enabled });
    return this.service.getSettings(share.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('passwords/add')
  async addPassword(@Body() dto: GuestPasswordAddDto, @AuthUser() user: User) {
    const share = await this.loadShare(dto.shareId, user);
    await this.service.addPassword(share, user, dto.label, dto.password);
    this.audit(share, { passwordAdded: dto.label ?? '' });
    return this.service.getSettings(share.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('passwords/delete')
  async deletePassword(@Body() dto: GuestPasswordDeleteDto, @AuthUser() user: User) {
    const share = await this.loadShare(dto.shareId, user);
    const { label } = await this.service.removePassword(
      share,
      dto.passwordId,
      dto.deleteContent === true,
    );
    this.audit(share, { passwordDeleted: label, contentDeleted: dto.deleteContent === true });
    return this.service.getSettings(share.id);
  }
}

/** Öffentlicher Teil für Gäste geteilter Seiten. */
@GuestWriteEndpoint()
@Controller('lt4-guest-write/guest')
export class GuestWritePublicController {
  constructor(
    private readonly service: GuestWriteService,
    private readonly comments: GuestCommentsService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post('session')
  async session(
    @Body() dto: GuestPageDto,
    @AuthWorkspace() workspace: Workspace,
    @Req() req: FastifyRequest,
  ) {
    const { enabled, session } = await this.service.open(dto.pageId, workspace, req);
    return { enabled, name: session?.name ?? null };
  }

  @HttpCode(HttpStatus.OK)
  @Post('unlock')
  unlock(
    @Body() dto: GuestUnlockDto,
    @AuthWorkspace() workspace: Workspace,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) res: FastifyReply,
  ) {
    return this.service.unlock(dto, workspace, req, res);
  }

  @HttpCode(HttpStatus.OK)
  @Post('lock')
  lock(
    @Body() dto: GuestPageDto,
    @AuthWorkspace() workspace: Workspace,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) res: FastifyReply,
  ) {
    return this.service.lock(dto.pageId, workspace, req, res);
  }

  @HttpCode(HttpStatus.OK)
  @Post('comments')
  listComments(
    @Body() dto: GuestPageDto,
    @AuthWorkspace() workspace: Workspace,
    @Req() req: FastifyRequest,
  ) {
    return this.comments.list(dto.pageId, workspace, req);
  }

  @HttpCode(HttpStatus.OK)
  @Post('comments/create')
  createComment(
    @Body() dto: GuestCommentCreateDto,
    @AuthWorkspace() workspace: Workspace,
    @Req() req: FastifyRequest,
  ) {
    return this.comments.create(dto, workspace, req);
  }

  @HttpCode(HttpStatus.OK)
  @Post('comments/update')
  updateComment(
    @Body() dto: GuestCommentUpdateDto,
    @AuthWorkspace() workspace: Workspace,
    @Req() req: FastifyRequest,
  ) {
    return this.comments.update(dto, workspace, req);
  }

  @HttpCode(HttpStatus.OK)
  @Post('comments/delete')
  deleteComment(
    @Body() dto: GuestCommentIdDto,
    @AuthWorkspace() workspace: Workspace,
    @Req() req: FastifyRequest,
  ) {
    return this.comments.remove(dto, workspace, req);
  }
}
