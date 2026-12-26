// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { BadRequestException, Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { ExamChatGuard } from '../exam/exam-chat.guard';
import { User } from '@docmost/db/types/entity.types';
import { GamesService, TURN_MINUTES } from './games.service';

class CreateGameDto {
  @IsUUID()
  conversationId: string;

  @IsString()
  @MaxLength(30)
  game: string;

  @IsOptional()
  @IsObject()
  options?: Record<string, unknown>;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(7)
  bots?: number;

  @IsOptional()
  @IsIn(TURN_MINUTES)
  turnMinutes?: number;
}

class GameIdDto {
  @IsUUID()
  id: string;
}

class MoveDto extends GameIdDto {
  @IsObject()
  move: Record<string, unknown>;
}

class SeatDto extends GameIdDto {
  @IsInt()
  @Min(0)
  @Max(7)
  seat: number;
}

@UseGuards(JwtAuthGuard, ExamChatGuard)
@Controller('lt4-games')
export class GamesController {
  constructor(private readonly games: GamesService) {}

  @HttpCode(HttpStatus.OK)
  @Post('create')
  create(@Body() dto: CreateGameDto, @AuthUser() user: User) {
    return this.games.create(user, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('mine')
  mine(@AuthUser() user: User) {
    return this.games.mine(user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('get')
  get(@Body() dto: GameIdDto, @AuthUser() user: User) {
    return this.games.get(user, dto.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('join')
  join(@Body() dto: GameIdDto, @AuthUser() user: User) {
    return this.games.join(user, dto.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('start')
  start(@Body() dto: GameIdDto, @AuthUser() user: User) {
    return this.games.start(user, dto.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('leave')
  leave(@Body() dto: GameIdDto, @AuthUser() user: User) {
    return this.games.leave(user, dto.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('replace')
  replace(@Body() dto: SeatDto, @AuthUser() user: User) {
    return this.games.replace(user, dto.id, dto.seat);
  }

  @HttpCode(HttpStatus.OK)
  @Post('come-back')
  comeBack(@Body() dto: GameIdDto, @AuthUser() user: User) {
    return this.games.comeBack(user, dto.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('undo')
  undo(@Body() dto: GameIdDto, @AuthUser() user: User) {
    return this.games.undo(user, dto.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('move')
  move(@Body() dto: MoveDto, @AuthUser() user: User) {
    // Züge sind klein; nur beim Flipper kommen die Tastendrücke einer ganzen Kugel auf einmal
    if (JSON.stringify(dto.move).length > 20_000) throw new BadRequestException('This move is not allowed');
    return this.games.move(user, dto.id, dto.move);
  }
}
