// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Body, Controller, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { FastifyRequest } from 'fastify';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { ApiKeyScope } from '../../common/decorators/api-key-scope.decorator';
import { PageNotesService } from './page-notes.service';
import {
  CreateNoteDto,
  GuestNotesDto,
  NoteIdDto,
  NotePageDto,
  UpdateNoteDto,
} from './page-notes.dto';

@UseGuards(JwtAuthGuard)
@Controller('page-notes')
export class PageNotesController {
  constructor(private readonly service: PageNotesService) {}

  @ApiKeyScope('read')
  @HttpCode(HttpStatus.OK)
  @Post('/')
  list(@Body() dto: NotePageDto, @AuthUser() user: User) {
    return this.service.list(dto.pageId, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('create')
  create(@Body() dto: CreateNoteDto, @AuthUser() user: User) {
    return this.service.create(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('update')
  update(@Body() dto: UpdateNoteDto, @AuthUser() user: User) {
    return this.service.update(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete')
  remove(@Body() dto: NoteIdDto, @AuthUser() user: User) {
    return this.service.remove(dto.noteId, user);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('guest')
  guest(
    @Body() dto: GuestNotesDto,
    @AuthWorkspace() workspace: Workspace,
    @Req() req: FastifyRequest,
  ) {
    return this.service.listForGuests(dto, workspace, req);
  }
}
