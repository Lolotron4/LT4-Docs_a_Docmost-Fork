// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Body, Controller, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { FastifyRequest } from 'fastify';
import { IsIn, IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { StreamService } from './stream.service';

class StreamUrlDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  url: string;
}

class ShareStreamDto {
  @IsUUID()
  pageId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  blockId: string;

  @IsIn(['live', 'videos'])
  what: 'live' | 'videos';
}

@UseGuards(JwtAuthGuard)
@Controller('streams')
export class StreamController {
  constructor(private readonly service: StreamService) {}

  @HttpCode(HttpStatus.OK)
  @Post('live')
  live(@Body() dto: StreamUrlDto, @AuthUser() user: User) {
    return this.service.live(dto.url, `u:${user.id}`);
  }

  @HttpCode(HttpStatus.OK)
  @Post('videos')
  videos(@Body() dto: StreamUrlDto, @AuthUser() user: User) {
    return this.service.videos(dto.url, `u:${user.id}`);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('share')
  share(@Body() dto: ShareStreamDto, @AuthWorkspace() workspace: Workspace, @Req() req: FastifyRequest) {
    return this.service.share(dto, workspace.id, req);
  }
}
