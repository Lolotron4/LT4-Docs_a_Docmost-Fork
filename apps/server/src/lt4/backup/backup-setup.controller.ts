// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Sicherung direkt auf der Einrichtungsseite einspielen ("Workspace erstellen").
// Ohne Anmeldung, darum gilt überall derselbe SetupGuard wie beim Erstellen des
// ersten Workspace: Sobald es einen Workspace gibt, antworten diese Adressen mit 403.
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Post,
  Req,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { basename } from 'node:path';
import { WorkspaceRepo } from '@docmost/db/repos/workspace/workspace.repo';
import { FileInterceptor } from '../../common/interceptors/file.interceptor';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import { SetupGuard } from '../../core/auth/guards/setup.guard';
import { AUDIT_SERVICE, IAuditService } from '../../integrations/audit/audit.service';
import { RestoreDto } from './backup.dto';
import { BackupInfo, BackupService } from './backup.service';
import { receiveBackupUpload } from './backup-upload';

/** Nur was die Einrichtungsseite braucht (keine Namen von Personen). */
const publicInfo = (b: BackupInfo) => ({
  id: b.id,
  fileName: b.fileName,
  kind: b.kind,
  createdAt: b.originalCreatedAt ?? b.createdAt,
  size: b.size,
  includesFiles: b.includesFiles,
  encrypted: b.encrypted,
});

@Controller('lt4-backups/setup')
export class BackupSetupController {
  /** Startzeit der von hier ausgelösten Wiederherstellung. */
  private restoreStartedAt: string | null = null;

  constructor(
    private readonly backups: BackupService,
    private readonly workspaceRepo: WorkspaceRepo,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
  ) {}

  @UseGuards(SetupGuard)
  @HttpCode(HttpStatus.OK)
  @Post()
  async list() {
    return {
      backups: (await this.backups.list()).map(publicInfo),
      filesSupported: this.backups.filesSupported,
    };
  }

  @UseGuards(SetupGuard)
  @UseInterceptors(FileInterceptor)
  @HttpCode(HttpStatus.OK)
  @Post('upload')
  async upload(@Req() req: any) {
    return publicInfo(await receiveBackupUpload(req, this.backups, null));
  }

  @UseGuards(SetupGuard)
  @HttpCode(HttpStatus.OK)
  @Post('restore')
  async restore(@Body() dto: RestoreDto) {
    if (!(await this.backups.find(dto.id))) throw new NotFoundException('Backup not found');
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
        { restoreFiles: dto.restoreFiles ?? true, createdBy: null, password },
        async () => {
          const workspace = await this.workspaceRepo.findFirst();
          if (!workspace) return;
          await this.auditService.logWithContext(
            {
              event: AuditEvent.BACKUP_RESTORED,
              resourceType: AuditResource.BACKUP,
              metadata: { fileName, source: 'setup' },
            },
            { workspaceId: workspace.id, actorType: 'system' },
          );
        },
      );
    } catch (err: any) {
      throw new ConflictException(err?.message);
    }
    this.restoreStartedAt = this.backups.getStatus().startedAt;
    return { status: this.backups.getStatus() };
  }

  /**
   * Bewusst ohne SetupGuard: Nach dem Einspielen gibt es schon einen Workspace,
   * die Seite muss das Ergebnis aber noch sehen. Antwortet darum nur zu der
   * Wiederherstellung, die von hier gestartet wurde.
   */
  @HttpCode(HttpStatus.OK)
  @Post('status')
  status() {
    const status = this.backups.getStatus();
    if (!this.restoreStartedAt || status.startedAt !== this.restoreStartedAt) {
      throw new ForbiddenException();
    }
    return status;
  }
}
