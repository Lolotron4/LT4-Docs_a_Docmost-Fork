// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Body, Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { FastifyRequest } from 'fastify';
import { Workspace } from '@docmost/db/types/entity.types';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { GuestWriteEndpoint } from '../guest-write/guest-write.decorator';
import { PageNotesService } from './page-notes.service';
import { GuestCreateNoteDto, GuestNoteIdDto, GuestUpdateNoteDto } from './page-notes.dto';

/** Notizen schreiben mit erweitertem Zugriff (Passwort, kein Konto). */
@GuestWriteEndpoint()
@Controller('page-notes/guest')
export class GuestNotesController {
  constructor(private readonly service: PageNotesService) {}

  @HttpCode(HttpStatus.OK)
  @Post('create')
  create(
    @Body() dto: GuestCreateNoteDto,
    @AuthWorkspace() workspace: Workspace,
    @Req() req: FastifyRequest,
  ) {
    return this.service.createAsGuest(dto, workspace, req);
  }

  @HttpCode(HttpStatus.OK)
  @Post('update')
  update(
    @Body() dto: GuestUpdateNoteDto,
    @AuthWorkspace() workspace: Workspace,
    @Req() req: FastifyRequest,
  ) {
    return this.service.updateAsGuest(dto, workspace, req);
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete')
  remove(
    @Body() dto: GuestNoteIdDto,
    @AuthWorkspace() workspace: Workspace,
    @Req() req: FastifyRequest,
  ) {
    return this.service.removeAsGuest(dto, workspace, req);
  }
}
