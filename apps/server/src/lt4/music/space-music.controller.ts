// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { IsBoolean, IsIn, IsUUID } from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { SpaceMusicService } from './space-music.service';
import { ExcludeScope } from './space-music.rules';

class SpaceMusicDto {
  @IsUUID()
  spaceId: string;
}

class ExcludeDto {
  @IsUUID()
  attachmentId: string;

  @IsIn(['all', 'me'])
  scope: ExcludeScope;

  @IsBoolean()
  excluded: boolean;
}

@UseGuards(JwtAuthGuard)
@Controller('music/space')
export class SpaceMusicController {
  constructor(private readonly music: SpaceMusicService) {}

  @HttpCode(HttpStatus.OK)
  @Post()
  list(@Body() dto: SpaceMusicDto, @AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.music.list(user, workspace, dto.spaceId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('exclude')
  exclude(@Body() dto: ExcludeDto, @AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.music.exclude(user, workspace, dto.attachmentId, dto.scope, dto.excluded);
  }
}
