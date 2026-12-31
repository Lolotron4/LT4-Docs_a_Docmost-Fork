// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Eigene Sounds fürs Soundboard: anzeigen, hinzufügen, löschen, laden.
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  PayloadTooLargeException,
  Post,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { IsUUID } from 'class-validator';
import { FastifyReply } from 'fastify';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ExamChatGuard } from '../exam/exam-chat.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { FileInterceptor } from '../../common/interceptors/file.interceptor';
import { User } from '@docmost/db/types/entity.types';
import { MAX_SOUND_BYTES, SoundService } from './sound.service';

class SoundIdDto {
  @IsUUID()
  id: string;
}

@UseGuards(JwtAuthGuard, ExamChatGuard)
@Controller('lt4-friends/sounds')
export class SoundController {
  constructor(private readonly sounds: SoundService) {}

  @HttpCode(HttpStatus.OK)
  @Post()
  list(@AuthUser() user: User) {
    return this.sounds.list(user);
  }

  /** multipart/form-data: name, emoji, file (MP3) */
  @HttpCode(HttpStatus.OK)
  @Post('add')
  @UseInterceptors(FileInterceptor)
  async add(@Req() req: any, @AuthUser() user: User) {
    let file: any = null;
    let data: Buffer;
    try {
      file = await req.file({ limits: { fileSize: MAX_SOUND_BYTES, fields: 4, files: 1 } });
      data = await file?.toBuffer();
    } catch (err: any) {
      if (err?.statusCode === 413) throw new PayloadTooLargeException('File too large');
      throw new BadRequestException('Upload failed');
    }
    if (!file || !data?.length) throw new BadRequestException('No file');
    const field = (name: string) => {
      const v = file.fields?.[name]?.value;
      return typeof v === 'string' ? v : '';
    };
    return this.sounds.add(user, { name: field('name'), emoji: field('emoji'), data });
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete')
  remove(@Body() dto: SoundIdDto, @AuthUser() user: User) {
    return this.sounds.remove(user, dto.id);
  }

  @Get(':id')
  async file(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthUser() user: User,
    @Res() res: FastifyReply,
  ) {
    const data = await this.sounds.file(user, id);
    res.headers({
      'Content-Type': 'audio/mpeg',
      'Content-Length': data.length,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
    });
    return res.send(data);
  }
}
