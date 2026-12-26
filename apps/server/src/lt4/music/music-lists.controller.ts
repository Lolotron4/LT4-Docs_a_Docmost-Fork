// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Musik-Bereich: Playlisten pro Person und Alben für alle.
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  PayloadTooLargeException,
  Post,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { FastifyReply, FastifyRequest } from 'fastify';
import * as bytes from 'bytes';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { FileInterceptor } from '../../common/interceptors/file.interceptor';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { EnvironmentService } from '../../integrations/environment/environment.service';
import { StorageService } from '../../integrations/storage/storage.service';
import { parseRange } from '../friends/call-music';
import { MAX_COVER_BYTES, MAX_LIST_TRACKS, MusicListsService, MusicListType } from './music-lists.service';

class IdDto {
  @IsUUID()
  id: string;
}

class SaveAlbumDto {
  @IsString()
  @MaxLength(36)
  id: string;

  @IsBoolean()
  saved: boolean;
}

class CreateListDto {
  @IsIn(['playlist', 'album'])
  type: MusicListType;

  @IsString()
  @MaxLength(500)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  artist?: string;
}

class UpdateListDto extends IdDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  artist?: string;
}

class TrackDto {
  @IsOptional()
  @IsUUID()
  trackId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  game?: string;

  @IsOptional()
  @IsUUID()
  attachmentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  url?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  artist?: string;

  @IsOptional()
  @IsNumber()
  durationSec?: number;
}

class AddTracksDto extends IdDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_LIST_TRACKS)
  @ValidateNested({ each: true })
  @Type(() => TrackDto)
  tracks: TrackDto[];
}

class UpdateTrackDto extends IdDto {
  @IsString()
  @MaxLength(1000)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  artist?: string;
}

class ReorderDto extends IdDto {
  @IsArray()
  @ArrayMaxSize(MAX_LIST_TRACKS)
  @IsUUID('all', { each: true })
  trackIds: string[];
}

@UseGuards(JwtAuthGuard)
@Controller('music')
export class MusicListsController {
  constructor(
    private readonly lists: MusicListsService,
    private readonly storage: StorageService,
    private readonly env: EnvironmentService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post('lists')
  overview(@AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.lists.overview(user, workspace);
  }

  @HttpCode(HttpStatus.OK)
  @Post('lists/info')
  info(@Body() dto: IdDto, @AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.lists.info(user, workspace, dto.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('lists/save')
  save(@Body() dto: SaveAlbumDto, @AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.lists.saveAlbum(user, workspace, dto.id, dto.saved);
  }

  @HttpCode(HttpStatus.OK)
  @Post('lists/create')
  create(@Body() dto: CreateListDto, @AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.lists.create(user, workspace, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('lists/update')
  update(@Body() dto: UpdateListDto, @AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.lists.update(user, workspace, dto.id, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('lists/delete')
  remove(@Body() dto: IdDto, @AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.lists.remove(user, workspace, dto.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('lists/reorder')
  reorder(@Body() dto: ReorderDto, @AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.lists.reorder(user, workspace, dto.id, dto.trackIds);
  }

  @HttpCode(HttpStatus.OK)
  @Post('lists/tracks/add')
  addTracks(@Body() dto: AddTracksDto, @AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.lists.addTracks(user, workspace, dto.id, dto.tracks);
  }

  @HttpCode(HttpStatus.OK)
  @Post('lists/tracks/update')
  updateTrack(@Body() dto: UpdateTrackDto, @AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.lists.updateTrack(user, workspace, dto.id, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('lists/tracks/delete')
  removeTrack(@Body() dto: IdDto, @AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.lists.removeTrack(user, workspace, dto.id);
  }

  /** multipart/form-data: name, artist, durationSec, file (in dieser Reihenfolge) */
  @HttpCode(HttpStatus.OK)
  @Post('lists/:id/upload')
  @UseInterceptors(FileInterceptor)
  async upload(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const limit = this.env.getFileUploadSizeLimit();
    const max = bytes(limit) ?? 50 * 1024 * 1024;
    return this.receive(req, max, (file) => this.lists.uploadTrack(user, workspace, id, file, max));
  }

  /** multipart/form-data: file (Bild) */
  @HttpCode(HttpStatus.OK)
  @Post('lists/:id/cover')
  @UseInterceptors(FileInterceptor)
  async cover(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    return this.receive(req, MAX_COVER_BYTES, (file) => this.lists.setCover(user, workspace, id, file));
  }

  @HttpCode(HttpStatus.OK)
  @Post('lists/cover/delete')
  removeCover(@Body() dto: IdDto, @AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.lists.setCover(user, workspace, dto.id, null);
  }

  private async receive(req: any, maxBytes: number, save: (file: any) => Promise<void>) {
    try {
      const file = await req.file({ limits: { fileSize: maxBytes, fields: 4, files: 1 } });
      if (!file) throw new BadRequestException('No file');
      await save(file);
    } catch (err: any) {
      if (err?.statusCode === 413) throw new PayloadTooLargeException('File too large');
      throw err;
    }
  }

  /** Musik oder Albumbild, mit Range, damit Spulen geht. */
  @Get('files/:id')
  async file(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
    @Req() req: FastifyRequest,
    @Res() res: FastifyReply,
  ) {
    const file = await this.lists.file(user, workspace, id);
    const size = Number(file.fileSize);
    res.headers({
      'Content-Type': file.mimeType,
      'Accept-Ranges': 'bytes',
      // Bilder ändern sich unter ihrer Adresse nie; Musik wegen der Rechte immer neu fragen
      'Cache-Control': file.mimeType.startsWith('image/') ? 'private, max-age=3600' : 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
    });
    const range = size ? parseRange(req.headers.range, size) : null;
    if (range === 'invalid') {
      return res.status(416).header('Content-Range', `bytes */${size}`).send();
    }
    if (!range) {
      if (size) res.header('Content-Length', size);
      return res.send(await this.storage.readStream(file.storagePath));
    }
    res.status(206).headers({
      'Content-Range': `bytes ${range.start}-${range.end}/${size}`,
      'Content-Length': range.end - range.start + 1,
    });
    return res.send(await this.storage.readRangeStream(file.storagePath, range));
  }
}
