// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { LIBRARY_KINDS, LibraryKind, MusicLibraryService } from './music-library.service';

class LibraryKindDto {
  /** "image" für Albumbilder, sonst Audiodateien */
  @IsOptional()
  @IsIn(LIBRARY_KINDS)
  kind?: LibraryKind;
}

class LibraryListDto extends LibraryKindDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  query?: string;

  @IsOptional()
  @IsUUID()
  spaceId?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number;
}

class LibraryAddDto {
  @IsUUID()
  attachmentId: string;

  @IsUUID()
  pageId: string;
}

@UseGuards(JwtAuthGuard)
@Controller('music/library')
export class MusicLibraryController {
  constructor(private readonly library: MusicLibraryService) {}

  @HttpCode(HttpStatus.OK)
  @Post()
  list(@Body() dto: LibraryListDto, @AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.library.list(user, workspace, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('spaces')
  spaces(@Body() dto: LibraryKindDto, @AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.library.spaces(user, workspace, dto?.kind);
  }

  @HttpCode(HttpStatus.OK)
  @Post('add')
  add(@Body() dto: LibraryAddDto, @AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.library.add(user, workspace, dto.attachmentId, dto.pageId);
  }
}
