// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { IsArray, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { User } from '@docmost/db/types/entity.types';
import { CompetenceService } from './competence.service';

class CompetenceRefDto {
  @IsUUID()
  pageId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  competenceId: string;
}

class SaveDto extends CompetenceRefDto {
  @IsArray()
  entries: unknown[];
}

class PersonDto extends CompetenceRefDto {
  @IsUUID()
  userId: string;
}

class RateDto extends PersonDto {
  @IsArray()
  entries: unknown[];
}

class ResetDto extends CompetenceRefDto {
  /** leer = alle Personen */
  @IsOptional()
  @IsUUID()
  userId?: string;
}

@UseGuards(JwtAuthGuard)
@Controller('competence')
export class CompetenceController {
  constructor(private readonly service: CompetenceService) {}

  @HttpCode(HttpStatus.OK)
  @Post('state')
  state(@Body() dto: CompetenceRefDto, @AuthUser() user: User) {
    return this.service.state(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('save')
  save(@Body() dto: SaveDto, @AuthUser() user: User) {
    return this.service.saveSelf(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('overview')
  overview(@Body() dto: CompetenceRefDto, @AuthUser() user: User) {
    return this.service.overview(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('rate')
  rate(@Body() dto: RateDto, @AuthUser() user: User) {
    return this.service.rate(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('notify')
  notify(@Body() dto: PersonDto, @AuthUser() user: User) {
    return this.service.notify(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('reset')
  reset(@Body() dto: ResetDto, @AuthUser() user: User) {
    return this.service.reset(dto, user);
  }
}
