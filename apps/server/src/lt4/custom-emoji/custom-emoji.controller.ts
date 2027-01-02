// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { IsBase64, IsBoolean, IsOptional, IsUUID, Matches, MaxLength } from 'class-validator';
import { FastifyReply } from 'fastify';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { RequireSessionAuth } from '../../common/decorators/require-session-auth.decorator';
import { CustomEmojiService } from './custom-emoji.service';
import { EMOJI_MAX_BYTES } from './emoji-font';

/** Wie im Doppelpunkt-Menü getippt: Buchstaben, Ziffern, _ und - */
const NAME = /^[\p{L}\p{N}_-]{2,32}$/u;
const NAME_HINT = { message: 'Names have 2 to 32 letters, digits, _ or -.' };

export class CreateEmojiDto {
  @Matches(NAME, NAME_HINT)
  name: string;

  /** PNG, 128 x 128, base64 */
  @IsBase64()
  @MaxLength(Math.ceil(EMOJI_MAX_BYTES / 3) * 4)
  image: string;
}

export class EmojiIdDto {
  @IsUUID()
  id: string;
}

export class UpdateEmojiDto extends EmojiIdDto {
  @IsOptional()
  @Matches(NAME, NAME_HINT)
  name?: string;

  @IsOptional()
  @IsBoolean()
  hidden?: boolean;
}

@UseGuards(JwtAuthGuard)
@RequireSessionAuth()
@Controller('lt4-emojis')
export class CustomEmojiController {
  constructor(private readonly emojis: CustomEmojiService) {}

  @HttpCode(HttpStatus.OK)
  @Post('list')
  async list(@AuthUser() user: User) {
    return { items: await this.emojis.list(user) };
  }

  @HttpCode(HttpStatus.OK)
  @Post('create')
  create(@Body() dto: CreateEmojiDto, @AuthUser() user: User) {
    return this.emojis.create(user, dto.name, dto.image);
  }

  @HttpCode(HttpStatus.OK)
  @Post('update')
  update(@Body() dto: UpdateEmojiDto, @AuthUser() user: User) {
    return this.emojis.update(user, dto.id, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete')
  remove(@Body() dto: EmojiIdDto, @AuthUser() user: User) {
    return this.emojis.remove(user, dto.id);
  }

  @Public()
  @Get('font/:id')
  async font(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthWorkspace() workspace: Workspace,
    @Res() res: FastifyReply,
  ) {
    const font = await this.emojis.font(workspace.id, id);
    return res
      .headers({
        'Content-Type': 'font/ttf',
        'Cache-Control': 'private, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      })
      .send(font);
  }
}
