// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Alte Seitenverläufe löschen (Rollenrecht "history_delete").
import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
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
import { User } from '@docmost/db/types/entity.types';
import { PageHistoryCleanupService } from './page-history-cleanup.service';
import { RequireSessionAuth } from '../../common/decorators/require-session-auth.decorator';

class DeleteVersionsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  historyIds: string[];
}

class RuleDto {
  @IsInt()
  @Min(0)
  @Max(3650)
  olderThanDays: number;

  @IsInt()
  @Min(0)
  @Max(1000)
  keepLatest: number;

  @IsIn(['all', 'thin'])
  mode: 'all' | 'thin';

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timeZone?: string;
}

class CleanupDto extends RuleDto {
  @IsOptional()
  @IsUUID()
  spaceId?: string | null;

  @IsOptional()
  @IsUUID()
  pageId?: string | null;
}

class AutoDto extends RuleDto {
  @IsBoolean()
  enabled: boolean;
}

@UseGuards(JwtAuthGuard)
// LT4 (Sicherheitsbericht v1.30.0, Punkt 5): Verwaltung nur mit echter Anmeldung, nicht per API-Schlüssel
@RequireSessionAuth()
@Controller('lt4-page-history')
export class PageHistoryCleanupController {
  constructor(private readonly service: PageHistoryCleanupService) {}

  @HttpCode(HttpStatus.OK)
  @Post('overview')
  overview(@AuthUser() user: User) {
    return this.service.overview(user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete')
  deleteVersions(@Body() dto: DeleteVersionsDto, @AuthUser() user: User) {
    return this.service.deleteVersions(dto.historyIds, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('preview')
  preview(@Body() dto: CleanupDto, @AuthUser() user: User) {
    return this.service.preview({ spaceId: dto.spaceId, pageId: dto.pageId }, dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('purge')
  purge(@Body() dto: CleanupDto, @AuthUser() user: User) {
    return this.service.purge({ spaceId: dto.spaceId, pageId: dto.pageId }, dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('auto')
  updateAuto(@Body() dto: AutoDto, @AuthUser() user: User) {
    return this.service.updateAutoSettings(dto, user);
  }
}
