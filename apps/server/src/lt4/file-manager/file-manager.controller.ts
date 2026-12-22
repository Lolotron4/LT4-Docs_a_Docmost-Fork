// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Datei-Manager: Liste, Übersicht, Löschen und ZIP-Download von Dateien.
import {
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  HttpStatus,
  BadRequestException,
  Param,
  ParseUUIDPipe,
  PayloadTooLargeException,
  Post,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FastifyReply } from 'fastify';
import * as bytes from 'bytes';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { FileInterceptor } from '../../common/interceptors/file.interceptor';
import { EnvironmentService } from '../../integrations/environment/environment.service';
import { hasPermission } from '../roles/role-store';
import {
  FILE_KINDS,
  FileManagerService,
  ZIP_MAX_FILES,
} from './file-manager.service';

class SpaceScopeDto {
  @IsOptional()
  @IsUUID()
  spaceId?: string | null;
}

class ListFilesDto extends SpaceScopeDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  query?: string;

  @IsOptional()
  @IsIn(['all', ...FILE_KINDS])
  kind?: any;

  @IsOptional()
  @IsIn(['all', 'used', 'unused', 'trash'])
  status?: any;

  @IsOptional()
  @IsBoolean()
  mine?: boolean;

  @IsOptional()
  @IsIn(['date', 'name', 'size'])
  sort?: 'date' | 'name' | 'size';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  order?: 'asc' | 'desc';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number;
}

class FileIdsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @IsUUID('all', { each: true })
  ids: string[];
}

class ZipDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(ZIP_MAX_FILES)
  @IsUUID('all', { each: true })
  ids: string[];
}

class DeleteUnusedDto extends SpaceScopeDto {
  @IsOptional()
  @IsBoolean()
  includeTrash?: boolean;

  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}

/** Rollenrecht "Datei-Manager nutzen". Dateien auf Seiten bleiben davon unberührt. */
function assertCanUse(user: User) {
  if (!hasPermission(user, 'files_use')) {
    throw new ForbiddenException('Your role is not allowed to use the file manager');
  }
}

@UseGuards(JwtAuthGuard)
@Controller('lt4-files')
export class FileManagerController {
  constructor(
    private readonly files: FileManagerService,
    private readonly env: EnvironmentService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post('list')
  list(
    @Body() dto: ListFilesDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    assertCanUse(user);
    return this.files.list(user, workspace, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('stats')
  stats(
    @Body() dto: SpaceScopeDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    assertCanUse(user);
    return this.files.stats(user, workspace, dto.spaceId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete')
  delete(
    @Body() dto: FileIdsDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    assertCanUse(user);
    return this.files.deleteFiles(user, workspace, dto.ids);
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete-unused')
  deleteUnused(
    @Body() dto: DeleteUnusedDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    assertCanUse(user);
    return this.files.deleteUnused(user, workspace, dto);
  }

  /** Umgewandelte Audiodatei anstelle des Originals speichern (multipart, Feld "file"). */
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor)
  @Post('replace-audio/:id')
  async replaceAudio(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    assertCanUse(user);
    const limit = this.env.getFileUploadSizeLimit();
    const file = await req.file({ limits: { fileSize: bytes(limit), fields: 1, files: 1 } });
    if (!file) throw new BadRequestException('Failed to upload file');
    try {
      return await this.files.replaceAudio(user, workspace, id, file);
    } catch (err: any) {
      if (err?.statusCode === 413) {
        throw new PayloadTooLargeException(`File too large. Exceeds the ${limit} limit`);
      }
      throw err;
    }
  }

  @HttpCode(HttpStatus.OK)
  @Post('zip')
  async zip(
    @Body() dto: ZipDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
    @Res() res: FastifyReply,
  ) {
    assertCanUse(user);
    const stream = await this.files.zip(user, workspace, dto.ids);
    const stamp = new Date().toISOString().slice(0, 10);
    res.headers({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${encodeURIComponent(`lt4-dateien-${stamp}.zip`)}"`,
    });
    return res.send(stream);
  }
}
