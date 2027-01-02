// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Gemeinsame Spiele auf geteilten Seiten für Gäste ohne Konto. Jede Anfrage nennt die Seite, geprüft wird der Link.
// Allein spielen Gäste ganz im Browser (apps/client/src/lt4/games/guest), dafür braucht es hier nur die Einstellungen.
import { applyDecorators, BadRequestException, Body, Controller, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import { SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { FastifyReply, FastifyRequest } from 'fastify';
import { Workspace } from '@docmost/db/types/entity.types';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { ALL_NAMED_THROTTLERS_SKIPPED, BASE_FORM_SUBMIT_THROTTLER } from '../../integrations/throttle/throttler-names';
import { FriendsService } from '../friends/friends.service';
import { assertMoveSize, GameIdDto, MoveDto, PageOpenDto, PageKeyDto, PageWatchDto, SeatDto, StartDto } from './games.dto';
import { GamesService } from './games.service';
import { PageGameAccessService } from './page-game-access.service';

/** Echtzeitspiele fragen oft nach, und eine ganze Klasse kommt meist über dieselbe IP-Adresse. */
const REQUESTS_PER_MINUTE = 6000;
const GuestPlayEndpoint = () =>
  applyDecorators(
    Public(),
    SkipThrottle({ ...ALL_NAMED_THROTTLERS_SKIPPED, [BASE_FORM_SUBMIT_THROTTLER]: false }),
    Throttle({ [BASE_FORM_SUBMIT_THROTTLER]: { limit: REQUESTS_PER_MINUTE, ttl: 60_000 } }),
    UseGuards(ThrottlerGuard),
  );

class GuestGameDto extends GameIdDto {
  @IsString()
  @MaxLength(60)
  pageId: string;
}
class GuestJoinDto extends GuestGameDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  look?: string;
}
class GuestStartDto extends StartDto {
  @IsString()
  @MaxLength(60)
  pageId: string;
}
class GuestSeatDto extends SeatDto {
  @IsString()
  @MaxLength(60)
  pageId: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  look?: string;
}
class GuestMoveDto extends MoveDto {
  @IsString()
  @MaxLength(60)
  pageId: string;
}
class GuestOpenDto extends PageOpenDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  name?: string;
}

@GuestPlayEndpoint()
@Controller('lt4-page-games/guest')
export class PageGamesController {
  constructor(
    private readonly games: GamesService,
    private readonly access: PageGameAccessService,
    private readonly friends: FriendsService,
  ) {}

  /** Welche Spiele sind erlaubt? */
  @HttpCode(HttpStatus.OK)
  @Post('settings')
  async settings(@AuthWorkspace() workspace: Workspace) {
    const { gamesEnabled, disabledGames } = await this.friends.chatSettings(workspace.id);
    return { gamesEnabled, disabledGames };
  }

  @HttpCode(HttpStatus.OK)
  @Post('state')
  async state(@Body() dto: PageKeyDto, @AuthWorkspace() workspace: Workspace, @Req() req: FastifyRequest) {
    return this.games.pageState(await this.access.guest(dto.pageId, workspace, req), dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('watch')
  async watch(@Body() dto: PageWatchDto, @AuthWorkspace() workspace: Workspace, @Req() req: FastifyRequest) {
    return this.games.pageWatch(await this.access.guest(dto.pageId, workspace, req), dto, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('open')
  async open(@Body() dto: GuestOpenDto, @AuthWorkspace() workspace: Workspace, @Req() req: FastifyRequest, @Res({ passthrough: true }) res: FastifyReply) {
    const guest = this.access.nameGuest(await this.access.guest(dto.pageId, workspace, req), dto.name, res);
    return this.games.openPage(guest, dto, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('get')
  async get(@Body() dto: GuestGameDto, @AuthWorkspace() workspace: Workspace, @Req() req: FastifyRequest) {
    return this.games.get(await this.access.guest(dto.pageId, workspace, req), dto.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('join')
  async join(@Body() dto: GuestJoinDto, @AuthWorkspace() workspace: Workspace, @Req() req: FastifyRequest, @Res({ passthrough: true }) res: FastifyReply) {
    const guest = this.access.nameGuest(await this.access.guest(dto.pageId, workspace, req), dto.name, res);
    return this.games.join(guest, dto.id, dto.look);
  }

  @HttpCode(HttpStatus.OK)
  @Post('start')
  async start(@Body() dto: GuestStartDto, @AuthWorkspace() workspace: Workspace, @Req() req: FastifyRequest) {
    return this.games.start(await this.access.guest(dto.pageId, workspace, req), dto.id, dto.fill);
  }

  @HttpCode(HttpStatus.OK)
  @Post('leave')
  async leave(@Body() dto: GuestGameDto, @AuthWorkspace() workspace: Workspace, @Req() req: FastifyRequest) {
    return this.games.leave(await this.access.guest(dto.pageId, workspace, req), dto.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('replace')
  async replace(@Body() dto: GuestSeatDto, @AuthWorkspace() workspace: Workspace, @Req() req: FastifyRequest) {
    return this.games.replace(await this.access.guest(dto.pageId, workspace, req), dto.id, dto.seat);
  }

  @HttpCode(HttpStatus.OK)
  @Post('look')
  async look(@Body() dto: GuestSeatDto, @AuthWorkspace() workspace: Workspace, @Req() req: FastifyRequest) {
    if (!dto.look) throw new BadRequestException('This is not possible right now');
    return this.games.setLook(await this.access.guest(dto.pageId, workspace, req), dto.id, dto.seat, dto.look);
  }

  @HttpCode(HttpStatus.OK)
  @Post('come-back')
  async comeBack(@Body() dto: GuestGameDto, @AuthWorkspace() workspace: Workspace, @Req() req: FastifyRequest) {
    return this.games.comeBack(await this.access.guest(dto.pageId, workspace, req), dto.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('undo')
  async undo(@Body() dto: GuestGameDto, @AuthWorkspace() workspace: Workspace, @Req() req: FastifyRequest) {
    return this.games.undo(await this.access.guest(dto.pageId, workspace, req), dto.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('move')
  async move(@Body() dto: GuestMoveDto, @AuthWorkspace() workspace: Workspace, @Req() req: FastifyRequest) {
    assertMoveSize(dto.move);
    return this.games.move(await this.access.guest(dto.pageId, workspace, req), dto.id, dto.move);
  }
}
