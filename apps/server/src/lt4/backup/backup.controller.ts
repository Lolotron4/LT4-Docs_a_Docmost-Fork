// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Einstellungen > Sicherungen. Nur mit dem Rollenrecht "backups" (Owner
// immer) und nur mit einer normalen Anmeldung, nicht per API-Schlüssel.
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FastifyReply } from 'fastify';
import * as fs from 'node:fs';
import { basename } from 'node:path';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { FileInterceptor } from '../../common/interceptors/file.interceptor';
import { User } from '@docmost/db/types/entity.types';
import { JwtType } from '../../core/auth/dto/jwt-payload';
import { AUDIT_SERVICE, IAuditService } from '../../integrations/audit/audit.service';
import { AuditEvent, AuditEventType, AuditResource } from '../../common/events/audit-events';
import { hasPermission } from '../roles/role-store';
import { BackupService } from './backup.service';
import { CreateDto, ID_PATTERN, IdDto, PasswordDto, RestoreDto, SettingsDto } from './backup.dto';
import { receiveBackupUpload } from './backup-upload';
import { RequireSessionAuth } from '../../common/decorators/require-session-auth.decorator';

@UseGuards(JwtAuthGuard)
// LT4 (Sicherheitsbericht v1.30.0, Punkt 5): Verwaltung nur mit echter Anmeldung, nicht per API-Schlüssel
@RequireSessionAuth()
@Controller('lt4-backups')
export class BackupController {
  constructor(
    private readonly backups: BackupService,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
  ) {}

  private assertAllowed(req: any): User {
    const user: User = req?.user?.user;
    if (!user || req.user.authType !== JwtType.ACCESS) throw new ForbiddenException();
    if (!hasPermission(user, 'backups')) throw new ForbiddenException();
    return user;
  }

  private async overview() {
    const settings = await this.backups.getSettings();
    const { passwordEnc: _secret, ...visible } = settings;
    return {
      backups: await this.backups.list(),
      settings: visible,
      password: this.backups.passwordState(settings),
      nextRun: this.backups.nextRun(settings),
      status: this.backups.getStatus(),
      filesSupported: this.backups.filesSupported,
      disk: await this.backups.diskInfo(),
    };
  }

  private log(event: AuditEventType, id: string | null, metadata: Record<string, any> = {}) {
    this.auditService.log({
      event,
      resourceType: AuditResource.BACKUP,
      metadata: { ...(id ? { fileName: basename(this.backups.filePath(id)) } : {}), ...metadata },
    });
  }

  @HttpCode(HttpStatus.OK)
  @Post()
  async list(@Req() req: any) {
    this.assertAllowed(req);
    return this.overview();
  }

  @HttpCode(HttpStatus.OK)
  @Post('status')
  async status(@Req() req: any) {
    this.assertAllowed(req);
    return this.backups.getStatus();
  }

  @HttpCode(HttpStatus.OK)
  @Post('create')
  async create(@Body() dto: CreateDto, @Req() req: any) {
    const user = this.assertAllowed(req);
    try {
      const id = this.backups.startBackup({
        kind: 'manual',
        includeFiles: dto.includeFiles ?? true,
        createdBy: user.name || user.email,
      });
      const encrypted = this.backups.passwordState(await this.backups.getSettings()) !== 'none';
      this.log(AuditEvent.BACKUP_CREATED, null, { fileName: basename(this.backups.newFilePath(id, encrypted)) });
      return { id, status: this.backups.getStatus() };
    } catch (err: any) {
      throw new ConflictException(err?.message);
    }
  }

  @HttpCode(HttpStatus.OK)
  @Post('settings')
  async saveSettings(@Body() dto: SettingsDto, @Req() req: any) {
    this.assertAllowed(req);
    if (dto.timeZone) {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: dto.timeZone });
      } catch {
        throw new BadRequestException('Unknown time zone');
      }
    }
    await this.backups.saveSettings({
      ...dto,
      // Zeitplan geändert: heute darf wieder laufen
      lastScheduledKey: null,
    });
    const settings = await this.backups.getSettings();
    if (dto.keep) await this.backups.applyRetention(settings.keep);
    this.log(AuditEvent.BACKUP_SETTINGS_UPDATED, null, {
      enabled: settings.enabled,
      frequency: settings.frequency,
      hour: settings.hour,
      keep: settings.keep,
    });
    return this.overview();
  }

  /** Sicherungspasswort setzen, ändern oder entfernen. Gilt für neue Sicherungen. */
  @HttpCode(HttpStatus.OK)
  @Post('password')
  async setPassword(@Body() dto: PasswordDto, @Req() req: any) {
    this.assertAllowed(req);
    await this.backups.setPassword(dto.password);
    this.log(AuditEvent.BACKUP_SETTINGS_UPDATED, null, { password: dto.password ? 'set' : 'removed' });
    return this.overview();
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete')
  async remove(@Body() dto: IdDto, @Req() req: any) {
    this.assertAllowed(req);
    if (!(await this.backups.find(dto.id))) throw new NotFoundException();
    const fileName = basename(this.backups.filePath(dto.id));
    await this.backups.remove(dto.id);
    this.log(AuditEvent.BACKUP_DELETED, null, { fileName });
    return this.overview();
  }

  @HttpCode(HttpStatus.OK)
  @Post('restore')
  async restore(@Body() dto: RestoreDto, @Req() req: any) {
    const user = this.assertAllowed(req);
    if (!(await this.backups.find(dto.id))) throw new NotFoundException();
    let password: string | null;
    try {
      await this.backups.assertRestorable(dto.id);
      password = await this.backups.unlock(dto.id, dto.password);
    } catch (err: any) {
      throw new BadRequestException(err?.message ?? 'Invalid backup');
    }
    const fileName = basename(this.backups.filePath(dto.id));
    try {
      this.backups.startRestore(
        dto.id,
        { restoreFiles: dto.restoreFiles ?? true, createdBy: user.name || user.email, password },
        // Landet im Audit-Log des wiederhergestellten Stands
        () =>
          this.auditService.logWithContext(
            {
              event: AuditEvent.BACKUP_RESTORED,
              resourceType: AuditResource.BACKUP,
              metadata: { fileName, restoredBy: user.name || user.email },
            },
            { workspaceId: user.workspaceId, actorType: 'system' },
          ),
      );
    } catch (err: any) {
      throw new ConflictException(err?.message);
    }
    return { status: this.backups.getStatus() };
  }

  @Get('download/:id')
  async download(@Param('id') id: string, @Req() req: any, @Res() res: FastifyReply) {
    this.assertAllowed(req);
    if (!ID_PATTERN.test(id)) throw new NotFoundException();
    const info = await this.backups.find(id);
    if (!info) throw new NotFoundException();
    const file = this.backups.filePath(id);
    this.log(AuditEvent.BACKUP_DOWNLOADED, id);
    res.headers({
      'Content-Type': info.encrypted ? 'application/octet-stream' : 'application/gzip',
      'Content-Length': String(info.size),
      'Content-Disposition': `attachment; filename="${info.fileName}"`,
      'Cache-Control': 'no-store',
    });
    return res.send(fs.createReadStream(file));
  }

  @UseInterceptors(FileInterceptor)
  @HttpCode(HttpStatus.OK)
  @Post('upload')
  async upload(@Req() req: any) {
    const user = this.assertAllowed(req);
    const { id } = await receiveBackupUpload(req, this.backups, user.name || user.email);
    this.log(AuditEvent.BACKUP_UPLOADED, id);
    return this.overview();
  }
}
