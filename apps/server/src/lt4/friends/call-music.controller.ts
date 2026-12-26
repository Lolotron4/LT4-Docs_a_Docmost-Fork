// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Titel der gemeinsamen Musik im Voice-Chat laden (mit Range, damit Spulen geht).
import { Controller, Get, Param, ParseUUIDPipe, Req, Res, UseGuards } from '@nestjs/common';
import { FastifyReply, FastifyRequest } from 'fastify';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ExamChatGuard } from '../exam/exam-chat.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { User } from '@docmost/db/types/entity.types';
import { StorageService } from '../../integrations/storage/storage.service';
import { parseRange } from './call-music';
import { CallMusicService } from './call-music.service';

@UseGuards(JwtAuthGuard, ExamChatGuard)
@Controller('lt4-friends/call-music')
export class CallMusicController {
  constructor(
    private readonly music: CallMusicService,
    private readonly storage: StorageService,
  ) {}

  @Get(':id')
  async file(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthUser() user: User,
    @Req() req: FastifyRequest,
    @Res() res: FastifyReply,
  ) {
    const file = await this.music.file(user, id);
    const size = Number(file.fileSize);
    const mime = file.mimeType ?? '';
    res.headers({
      'Content-Type': /^(audio|video)\//.test(mime) ? mime : 'application/octet-stream',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
    });
    const range = size ? parseRange(req.headers.range, size) : null;
    if (range === 'invalid') {
      return res.status(416).header('Content-Range', `bytes */${size}`).send();
    }
    if (!range) {
      if (size) res.header('Content-Length', size);
      return res.send(await this.storage.readStream(file.filePath));
    }
    res.status(206).headers({
      'Content-Range': `bytes ${range.start}-${range.end}/${size}`,
      'Content-Length': range.end - range.start + 1,
    });
    return res.send(await this.storage.readRangeStream(file.filePath, range));
  }
}
