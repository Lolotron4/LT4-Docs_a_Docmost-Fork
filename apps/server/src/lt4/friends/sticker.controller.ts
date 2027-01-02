// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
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
import { ArrayMaxSize, IsArray, IsBoolean, IsOptional, IsString, isUUID, IsUUID, MaxLength } from 'class-validator';
import { FastifyReply } from 'fastify';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RequireSessionAuth } from '../../common/decorators/require-session-auth.decorator';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { FileInterceptor } from '../../common/interceptors/file.interceptor';
import { User } from '@docmost/db/types/entity.types';
import { ExamChatGuard } from '../exam/exam-chat.guard';
import { STICKER_MAX_BYTES } from './sticker-image';
import { StickerService } from './sticker.service';

class StickerIdDto {
  @IsUUID()
  id: string;
}

class UpdateStickerDto extends StickerIdDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsBoolean()
  hidden?: boolean;

  /** null = keine Gruppe */
  @IsOptional()
  @IsUUID()
  groupId?: string | null;
}

class GroupNameDto {
  @IsString()
  @MaxLength(200)
  name: string;
}

class RenameGroupDto extends GroupNameDto {
  @IsUUID()
  id: string;
}

class OrderGroupsDto {
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  ids: string[];
}

@UseGuards(JwtAuthGuard, ExamChatGuard)
@RequireSessionAuth()
@Controller('lt4-stickers')
export class StickerController {
  constructor(private readonly stickers: StickerService) {}

  @HttpCode(HttpStatus.OK)
  @Post('list')
  async list(@AuthUser() user: User) {
    const [groups, items] = await Promise.all([this.stickers.groups(user), this.stickers.list(user)]);
    return { groups, items };
  }

  /** multipart/form-data: name, groupId?, file (PNG, GIF, WebP) */
  @HttpCode(HttpStatus.OK)
  @Post('create')
  @UseInterceptors(FileInterceptor)
  async create(@Req() req: any, @AuthUser() user: User) {
    let file: any = null;
    let data: Buffer;
    try {
      file = await req.file({ limits: { fileSize: STICKER_MAX_BYTES, fields: 3, files: 1 } });
      data = await file?.toBuffer();
    } catch (err: any) {
      if (err?.statusCode === 413) throw new PayloadTooLargeException('File too large');
      throw new BadRequestException('Upload failed');
    }
    if (!file || !data?.length) throw new BadRequestException('No file');
    const name = file.fields?.name?.value;
    const groupId = file.fields?.groupId?.value;
    if (groupId && !isUUID(groupId)) throw new BadRequestException('Group not found');
    return this.stickers.create(user, typeof name === 'string' ? name : '', data, groupId || null);
  }

  @HttpCode(HttpStatus.OK)
  @Post('update')
  update(@Body() dto: UpdateStickerDto, @AuthUser() user: User) {
    return this.stickers.update(user, dto.id, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete')
  remove(@Body() dto: StickerIdDto, @AuthUser() user: User) {
    return this.stickers.remove(user, dto.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('groups/create')
  createGroup(@Body() dto: GroupNameDto, @AuthUser() user: User) {
    return this.stickers.createGroup(user, dto.name);
  }

  @HttpCode(HttpStatus.OK)
  @Post('groups/rename')
  renameGroup(@Body() dto: RenameGroupDto, @AuthUser() user: User) {
    return this.stickers.renameGroup(user, dto.id, dto.name);
  }

  @HttpCode(HttpStatus.OK)
  @Post('groups/order')
  orderGroups(@Body() dto: OrderGroupsDto, @AuthUser() user: User) {
    return this.stickers.orderGroups(user, dto.ids);
  }

  @HttpCode(HttpStatus.OK)
  @Post('groups/delete')
  removeGroup(@Body() dto: StickerIdDto, @AuthUser() user: User) {
    return this.stickers.removeGroup(user, dto.id);
  }

  @Get('image/:id')
  async image(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthUser() user: User,
    @Res() res: FastifyReply,
  ) {
    const { mime, image } = await this.stickers.image(user, id);
    return res
      .headers({
        'Content-Type': mime,
        'Cache-Control': 'private, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'",
      })
      .send(image);
  }
}
