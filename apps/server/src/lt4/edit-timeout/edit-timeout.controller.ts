// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import {
  IsBoolean,
  IsInt,
  IsISO8601,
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
import { EditTimeoutService } from './edit-timeout.service';

class CreateEditTimeoutDto {
  @IsOptional()
  @IsUUID()
  userId?: string | null;

  @IsOptional()
  @IsUUID()
  groupId?: string | null;

  @IsOptional()
  @IsUUID()
  spaceId?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(366 * 24 * 60)
  minutes?: number | null;

  @IsOptional()
  @IsISO8601()
  endsAt?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string | null;

  @IsOptional()
  @IsBoolean()
  blockComments?: boolean;
}

class TimeoutIdDto {
  @IsUUID()
  id: string;
}

@UseGuards(JwtAuthGuard)
@Controller('lt4-edit-timeouts')
export class EditTimeoutController {
  constructor(private readonly service: EditTimeoutService) {}

  /** Eigene wirksame Sperren (Hinweis für Betroffene) */
  @HttpCode(HttpStatus.OK)
  @Post('me')
  mine(@AuthUser() user: User) {
    return this.service.mine(user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('list')
  list(@AuthUser() user: User) {
    return this.service.list(user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('create')
  create(@Body() dto: CreateEditTimeoutDto, @AuthUser() user: User) {
    return this.service.create(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('lift')
  lift(@Body() dto: TimeoutIdDto, @AuthUser() user: User) {
    return this.service.lift(dto.id, user);
  }
}
