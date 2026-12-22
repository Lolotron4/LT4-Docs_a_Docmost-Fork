// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Gespeicherte Musik für den Musik-Player: Audiodateien auflisten, die schon
// auf dem Server liegen, und in eine Seite übernehmen.
//
// Rechte und Freigaben einer Datei hängen an der Seite, zu der sie gehört, und
// sie verschwindet mit dieser Seite. Liegt die gewählte Datei auf einer anderen
// Seite, bekommt die Zielseite deshalb eine eigene Kopie (wie beim Einfügen
// kopierter Bilder), sonst könnten Lesende sie dort nicht abspielen.
import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { v7 as uuid7 } from 'uuid';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { AttachmentRepo } from '@docmost/db/repos/attachment/attachment.repo';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PageAccessService } from '../../core/page/page-access/page-access.service';
import { AttachmentType } from '../../core/attachment/attachment.constants';
import { StorageService } from '../../integrations/storage/storage.service';
import { AUDIT_SERVICE, IAuditService } from '../../integrations/audit/audit.service';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import { FileManagerService } from '../file-manager/file-manager.service';
import { hasPermission } from '../roles/role-store';

@Injectable()
export class MusicLibraryService {
  private readonly logger = new Logger(MusicLibraryService.name);

  constructor(
    private readonly files: FileManagerService,
    private readonly attachmentRepo: AttachmentRepo,
    private readonly pageRepo: PageRepo,
    private readonly pageAccessService: PageAccessService,
    private readonly storageService: StorageService,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
  ) {}

  /** Ohne das Rollenrecht "Datei-Manager nutzen" nur selbst hochgeladene Dateien. */
  private onlyOwn(user: User) {
    return !hasPermission(user, 'files_use');
  }

  async list(user: User, workspace: Workspace, opts: { query?: string; spaceId?: string | null; limit?: number; offset?: number }) {
    const res = await this.files.list(user, workspace, {
      query: opts.query,
      spaceId: opts.spaceId,
      limit: opts.limit,
      offset: opts.offset,
      kind: 'audio',
      hideTrash: true,
      mine: this.onlyOwn(user),
      sort: 'name',
      order: 'asc',
    });
    return {
      total: res.total,
      items: res.items.map((f) => ({
        id: f.id,
        fileName: f.fileName,
        size: f.fileSize ?? 0,
        mime: f.mimeType ?? '',
        pageTitle: f.page.title,
        spaceName: f.space.name,
      })),
    };
  }

  /** Bereiche für den Filter, nur solche mit Audiodateien. */
  spaces(user: User, workspace: Workspace) {
    return this.files.spacesWithKind(user, workspace, 'audio', this.onlyOwn(user));
  }

  /** Datei für die Seite bereitstellen: dieselbe, wenn sie schon dort liegt, sonst eine Kopie. */
  async add(user: User, workspace: Workspace, attachmentId: string, pageId: string) {
    const page = await this.pageRepo.findById(pageId);
    if (!page || page.workspaceId !== workspace.id) throw new NotFoundException('Page not found');
    await this.pageAccessService.validateCanEdit(page, user);

    const [row] = await this.files.loadVisible(user, workspace.id, [attachmentId]);
    if (!row || row.kind !== 'audio' || row.status === 'trash' || (this.onlyOwn(user) && row.creatorId !== user.id)) {
      throw new NotFoundException('File not found');
    }
    if (row.pageId === page.id) return this.toResult(row);

    const newId = uuid7();
    const newPath = row.filePath.replace(row.id, newId);
    if (newPath === row.filePath) throw new BadRequestException('File could not be copied');
    await this.storageService.copy(row.filePath, newPath);
    try {
      await this.attachmentRepo.insertAttachment({
        id: newId,
        type: AttachmentType.File,
        filePath: newPath,
        fileName: row.fileName,
        fileSize: row.fileSize as any,
        mimeType: row.mimeType,
        fileExt: row.fileExt,
        creatorId: user.id,
        workspaceId: workspace.id,
        pageId: page.id,
        spaceId: page.spaceId,
      });
    } catch (err) {
      await this.storageService
        .delete(newPath)
        .catch((e) => this.logger.warn(`Kopie ${newPath} nicht gelöscht: ${e?.message ?? e}`));
      throw err;
    }
    this.auditService.log({
      event: AuditEvent.ATTACHMENT_UPLOADED,
      resourceType: AuditResource.ATTACHMENT,
      resourceId: newId,
      spaceId: page.spaceId,
      metadata: { fileName: row.fileName, pageId: page.id, spaceId: page.spaceId, source: 'music-library', copiedFrom: row.id },
    });
    return this.toResult({ ...row, id: newId });
  }

  private toResult(f: { id: string; fileName: string; fileSize: string | number | null; mimeType: string | null }) {
    return {
      attachmentId: f.id,
      src: `/api/files/${f.id}/${f.fileName}`,
      fileName: f.fileName,
      size: Number(f.fileSize ?? 0),
      mime: f.mimeType ?? '',
    };
  }
}
