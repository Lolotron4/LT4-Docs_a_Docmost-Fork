// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { ExamChatGuard } from '../exam/exam-chat.guard';
import { User } from '@docmost/db/types/entity.types';
import {
  assertMoveSize, ConceptDto, CreateGameDto, GameIdDto, JoinDto, LoadGameDto, LookDto, MoveDto, PageKeyDto, PageOpenDto, PageWatchDto, SaveGameDto, SaveListDto, SeatDto, StartDto,
} from './games.dto';
import { GamesService } from './games.service';
import { GameSavesService } from './game-saves.service';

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
  start(@Body() dto: StartDto, @AuthUser() user: User) {
    return this.games.start(user, dto.id, dto.fill);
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
    assertMoveSize(dto.move);
    return this.games.move(user, dto.id, dto.move);
  }

  // Gemeinsames Spiel im Block einer Seite (Gäste: page-games.controller.ts)

  @HttpCode(HttpStatus.OK)
  @Post('page/state')
  pageState(@Body() dto: PageKeyDto, @AuthUser() user: User) {
    return this.games.pageState(user, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('page/watch')
  pageWatch(@Body() dto: PageWatchDto, @AuthUser() user: User) {
    return this.games.pageWatch(user, dto, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('page/open')
  openPage(@Body() dto: PageOpenDto, @AuthUser() user: User) {
    return this.games.openPage(user, dto, dto);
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
