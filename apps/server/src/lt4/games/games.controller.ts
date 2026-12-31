// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { BadRequestException, Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { ExamChatGuard } from '../exam/exam-chat.guard';
import { User } from '@docmost/db/types/entity.types';
import { GamesService, MAX_INVITES, TURN_MINUTES } from './games.service';
import { GameSavesService } from './game-saves.service';

/** Entweder in einem Chat oder ohne Chat mit eingeladenen Personen (leer = allein) */
class TargetDto {
  @IsOptional()
  @IsUUID()
  conversationId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_INVITES)
  @IsUUID('all', { each: true })
  invite?: string[];
}

class CreateGameDto extends TargetDto {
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

  /** Design der eigenen Figuren */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  look?: string;

  /** Zu mehreren an diesem Gerät: Namen aller Personen, die erste ist angemeldet. Leer = Standardname */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  local?: string[];

  /** Design der Computer-Figuren, am gemeinsamen Gerät das der zweiten Person */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  botLook?: string;
}

class GameIdDto {
  @IsUUID()
  id: string;
}

class JoinDto extends GameIdDto {
  @IsOptional()
  @IsString()
  @MaxLength(20)
  look?: string;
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

class LookDto extends SeatDto {
  @IsString()
  @MaxLength(20)
  look: string;
}

class SaveGameDto extends GameIdDto {
  @IsString()
  @MaxLength(60)
  name: string;
}

class LoadGameDto extends TargetDto {
  @IsUUID()
  id: string;
}

class SaveListDto {
  @IsString()
  @MaxLength(30)
  game: string;
}

class ConceptDto extends SaveListDto {
  @IsString()
  @MaxLength(60)
  name: string;

  @IsObject()
  data: Record<string, unknown>;
}

@UseGuards(JwtAuthGuard, ExamChatGuard)
@Controller('lt4-games')
export class GamesController {
  constructor(
    private readonly games: GamesService,
    private readonly saves: GameSavesService,
  ) {}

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
  join(@Body() dto: JoinDto, @AuthUser() user: User) {
    return this.games.join(user, dto.id, dto.look);
  }

  @HttpCode(HttpStatus.OK)
  @Post('decline')
  decline(@Body() dto: GameIdDto, @AuthUser() user: User) {
    return this.games.decline(user, dto.id);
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
  @Post('look')
  look(@Body() dto: LookDto, @AuthUser() user: User) {
    return this.games.setLook(user, dto.id, dto.seat, dto.look);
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
    // Züge sind klein; nur beim Flipper kommen die Tastendrücke einer ganzen Kugel auf einmal, in der
    // Runenwerkstatt die eines ganzen Raums
    if (JSON.stringify(dto.move).length > ((dto.move as { t?: string })?.t === 'fight' ? 100_000 : 20_000)) throw new BadRequestException('This move is not allowed');
    return this.games.move(user, dto.id, dto.move);
  }

  // Persönliche Spielstände und Konzepte

  @HttpCode(HttpStatus.OK)
  @Post('saves/list')
  listSaves(@Body() dto: SaveListDto, @AuthUser() user: User) {
    return this.saves.list(user, dto.game);
  }

  @HttpCode(HttpStatus.OK)
  @Post('saves/save')
  save(@Body() dto: SaveGameDto, @AuthUser() user: User) {
    return this.games.save(user, dto.id, dto.name);
  }

  @HttpCode(HttpStatus.OK)
  @Post('saves/load')
  loadSave(@Body() dto: LoadGameDto, @AuthUser() user: User) {
    return this.games.loadSave(user, dto.id, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('saves/concept')
  saveConcept(@Body() dto: ConceptDto, @AuthUser() user: User) {
    return this.saves.saveConcept(user, dto.game, dto.name, dto.data);
  }

  @HttpCode(HttpStatus.OK)
  @Post('saves/delete')
  deleteSave(@Body() dto: GameIdDto, @AuthUser() user: User) {
    return this.saves.remove(user, dto.id);
  }
}
