// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { User } from '@docmost/db/types/entity.types';
import { MusicService } from './music.service';

class StreamUrlDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  url: string;
}

/** Nur für angemeldete Personen (Freigaben zeigen keinen "Jetzt läuft"-Titel). */
@UseGuards(JwtAuthGuard)
@Controller('music')
export class MusicController {
  constructor(private readonly service: MusicService) {}

  @HttpCode(HttpStatus.OK)
  @Post('inspect')
  inspect(@Body() dto: StreamUrlDto, @AuthUser() user: User) {
    return this.service.inspect(dto.url, `u:${user.id}`);
  }

  @HttpCode(HttpStatus.OK)
  @Post('now-playing')
  nowPlaying(@Body() dto: StreamUrlDto, @AuthUser() user: User) {
    return this.service.nowPlaying(dto.url, `u:${user.id}`);
  }
}
