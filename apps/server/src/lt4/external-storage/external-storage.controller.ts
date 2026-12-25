// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query, Res, UseGuards } from '@nestjs/common';
import { FastifyReply } from 'fastify';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { RequireSessionAuth } from '../../common/decorators/require-session-auth.decorator';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { ExternalStorageService } from './external-storage.service';
import {
  BulkMoveDto,
  HostKeyDto,
  ListFilesDto,
  MoveFilesDto,
  SaveTargetDto,
  TargetIdDto,
  UpdateStorageSettingsDto,
} from './external-storage.dto';

@Controller('lt4-storage')
export class ExternalStorageController {
  constructor(private readonly storage: ExternalStorageService) {}

  /** Rückkehr von Dropbox/Microsoft/Google (ohne Anmeldung, geprüft über state). */
  @Get('oauth/callback')
  async oauthCallback(
    @Query() query: { state?: string; code?: string; error?: string; error_description?: string },
    @Res() res: FastifyReply,
  ) {
    const url = await this.storage.oauthCallback(query);
    return res.status(302).redirect(url);
  }

  @UseGuards(JwtAuthGuard)
  @RequireSessionAuth()
  @HttpCode(HttpStatus.OK)
  @Post()
  overview(@AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.storage.overview(user, workspace);
  }

  @UseGuards(JwtAuthGuard)
  @RequireSessionAuth()
  @HttpCode(HttpStatus.OK)
  @Post('targets/create')
  create(@AuthUser() user: User, @AuthWorkspace() workspace: Workspace, @Body() dto: SaveTargetDto) {
    return this.storage.create(user, workspace, dto);
  }

  @UseGuards(JwtAuthGuard)
  @RequireSessionAuth()
  @HttpCode(HttpStatus.OK)
  @Post('targets/update')
  update(@AuthUser() user: User, @AuthWorkspace() workspace: Workspace, @Body() dto: SaveTargetDto) {
    return this.storage.update(user, workspace, dto);
  }

  @UseGuards(JwtAuthGuard)
  @RequireSessionAuth()
  @HttpCode(HttpStatus.OK)
  @Post('targets/delete')
  remove(@AuthUser() user: User, @AuthWorkspace() workspace: Workspace, @Body() dto: TargetIdDto) {
    return this.storage.remove(user, workspace, dto.targetId);
  }

  @UseGuards(JwtAuthGuard)
  @RequireSessionAuth()
  @HttpCode(HttpStatus.OK)
  @Post('targets/test')
  test(@AuthUser() user: User, @AuthWorkspace() workspace: Workspace, @Body() dto: TargetIdDto) {
    return this.storage.test(user, workspace, dto.targetId);
  }

  /** Fingerabdruck eines SFTP-Servers, damit ihn die Person vor dem Speichern bestätigt. */
  @UseGuards(JwtAuthGuard)
  @RequireSessionAuth()
  @HttpCode(HttpStatus.OK)
  @Post('targets/host-key')
  hostKey(@AuthUser() user: User, @Body() dto: HostKeyDto) {
    return this.storage.hostKey(user, dto);
  }

  @UseGuards(JwtAuthGuard)
  @RequireSessionAuth()
  @HttpCode(HttpStatus.OK)
  @Post('targets/oauth-start')
  oauthStart(@AuthUser() user: User, @AuthWorkspace() workspace: Workspace, @Body() dto: TargetIdDto) {
    return this.storage.oauthStart(user, workspace, dto.targetId);
  }

  @UseGuards(JwtAuthGuard)
  @RequireSessionAuth()
  @HttpCode(HttpStatus.OK)
  @Post('settings/update')
  updateSettings(
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
    @Body() dto: UpdateStorageSettingsDto,
  ) {
    return this.storage.updateSettings(user, workspace, dto);
  }

  @UseGuards(JwtAuthGuard)
  @RequireSessionAuth()
  @HttpCode(HttpStatus.OK)
  @Post('files')
  files(@AuthUser() user: User, @AuthWorkspace() workspace: Workspace, @Body() dto: ListFilesDto) {
    return this.storage.listFiles(user, workspace, dto);
  }

  /** Mögliche Ziele für "Auf externen Speicher verschieben" im Datei-Manager. */
  @UseGuards(JwtAuthGuard)
  @RequireSessionAuth()
  @HttpCode(HttpStatus.OK)
  @Post('destinations')
  destinations(@AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.storage.destinations(user, workspace);
  }

  @UseGuards(JwtAuthGuard)
  @RequireSessionAuth()
  @HttpCode(HttpStatus.OK)
  @Post('files/move')
  move(@AuthUser() user: User, @AuthWorkspace() workspace: Workspace, @Body() dto: MoveFilesDto) {
    return this.storage.move(user, workspace, dto);
  }

  @UseGuards(JwtAuthGuard)
  @RequireSessionAuth()
  @HttpCode(HttpStatus.OK)
  @Post('files/move-bulk')
  moveBulk(@AuthUser() user: User, @AuthWorkspace() workspace: Workspace, @Body() dto: BulkMoveDto) {
    return this.storage.moveBulk(user, workspace, dto);
  }

  @UseGuards(JwtAuthGuard)
  @RequireSessionAuth()
  @HttpCode(HttpStatus.OK)
  @Post('job')
  job(@AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return { job: this.storage.job(user, workspace) };
  }

  @UseGuards(JwtAuthGuard)
  @RequireSessionAuth()
  @HttpCode(HttpStatus.OK)
  @Post('job/cancel')
  cancel(@AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return { job: this.storage.cancelJob(user, workspace) };
  }
}
