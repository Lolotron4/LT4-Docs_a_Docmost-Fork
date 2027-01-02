// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { sendExternalPlaceholder } from '../external-storage/placeholder-response';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  PayloadTooLargeException,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { FastifyReply, FastifyRequest } from 'fastify';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AllowedInExam, ExamChatGuard } from '../exam/exam-chat.guard';
import { FileInterceptor } from '../../common/interceptors/file.interceptor';
import { User } from '@docmost/db/types/entity.types';
import { CALL_POLICIES, CallPolicy, FriendsService, MAX_NOTE_LENGTH, MESSAGE_POLICIES, MessagePolicy } from './friends.service';
import { ChatService, MAX_GROUP_NAME, MAX_MESSAGE_LENGTH } from './chat.service';
import { CallService } from './call.service';
import { ChatFilesService } from './chat-files.service';
import { GifService } from './gif.service';
import { ChatLinksService, MAX_PAGE_LINKS } from './chat-links.service';
import {
  FileSizeUnit,
  GIF_PROVIDERS,
  GIF_RATINGS,
  GifProvider,
  GifRating,
  MAX_CALL_PEOPLE,
  MAX_FILE_MB,
  MAX_FILE_RULES,
  MIN_CALL_PEOPLE,
  MIN_FILE_MB,
} from './chat-settings';

class SearchDto {
  @IsString()
  @MaxLength(100)
  query: string;
}

class UserIdDto {
  @IsUUID()
  userId: string;
}

class HiddenDto {
  @IsBoolean()
  hidden: boolean;
}

class ConversationDto {
  @IsUUID()
  conversationId: string;
}

class HistoryDto extends ConversationDto {
  @IsOptional()
  @IsUUID()
  before?: string;
}

class SendDto extends ConversationDto {
  @IsOptional()
  @IsString()
  @MaxLength(MAX_MESSAGE_LENGTH + 200)
  body?: string;

  @IsOptional()
  @IsIn(['text', 'gif', 'sticker', 'poll'])
  kind?: 'text' | 'gif' | 'sticker' | 'poll';

  @IsOptional()
  @IsUUID()
  stickerId?: string;

  @IsOptional()
  @IsObject()
  gif?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  poll?: Record<string, unknown>;
}

class MessageIdDto {
  @IsUUID()
  id: string;
}

class VoteDto {
  @IsUUID()
  id: string;

  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(10, { each: true })
  optionIds: string[];
}

class CreateGroupDto {
  @IsString()
  @MaxLength(MAX_GROUP_NAME + 20)
  name: string;

  @IsArray()
  @ArrayMaxSize(60)
  @IsUUID('all', { each: true })
  memberIds: string[];
}

class RenameGroupDto extends ConversationDto {
  @IsString()
  @MaxLength(MAX_GROUP_NAME + 20)
  name: string;
}

class MembersDto extends ConversationDto {
  @IsArray()
  @ArrayMaxSize(60)
  @IsUUID('all', { each: true })
  memberIds: string[];
}

class MemberDto extends ConversationDto {
  @IsUUID()
  userId: string;
}

class GifFavoriteDto {
  @IsString()
  @MaxLength(1000)
  url: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  previewUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  title?: string;

  @IsOptional()
  @IsNumber()
  width?: number;

  @IsOptional()
  @IsNumber()
  height?: number;

  @IsBoolean()
  favorite: boolean;
}

class GifSearchDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  query?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(500)
  offset?: number;
}

class ChatSettingsDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1095)
  retentionDays?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1095)
  fileRetentionDays?: number;

  @IsOptional()
  @IsBoolean()
  filesEnabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(MIN_FILE_MB)
  @Max(MAX_FILE_MB)
  maxFileSizeMb?: number;

  @IsOptional()
  @IsIn(['MB', 'GB'])
  fileSizeUnit?: FileSizeUnit;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_FILE_RULES)
  @ValidateNested({ each: true })
  @Type(() => FileRuleDto)
  fileRetentionRules?: FileRuleDto[];

  @IsOptional()
  @IsBoolean()
  voiceEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  pollsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  stickersEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  gamesEnabled?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(30, { each: true })
  disabledGames?: string[];

  @IsOptional()
  @IsBoolean()
  groupsEnabled?: boolean;

  @IsOptional()
  @IsIn(GIF_PROVIDERS)
  gifProvider?: GifProvider;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  gifApiKey?: string;

  @IsOptional()
  @IsIn(GIF_RATINGS)
  gifRating?: GifRating;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  blockExemptRoles?: string[];

  @IsOptional()
  @IsBoolean()
  callsEnabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(MIN_CALL_PEOPLE)
  @Max(MAX_CALL_PEOPLE)
  callMaxParticipants?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  callStunUrls?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  callTurnUrls?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  callTurnSecret?: string;

  @IsOptional()
  @IsBoolean()
  callRelayOnly?: boolean;

  @IsOptional()
  @IsBoolean()
  soundboardEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  screenShareEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  callMusicEnabled?: boolean;
}

class FileRuleDto {
  @IsNumber()
  @Min(MIN_FILE_MB)
  @Max(MAX_FILE_MB)
  minSizeMb: number;

  @IsInt()
  @Min(1)
  @Max(1095)
  days: number;
}

class MessagePolicyDto {
  @IsIn(MESSAGE_POLICIES)
  messagePolicy: MessagePolicy;
}

class CallPolicyDto {
  @IsIn(CALL_POLICIES)
  callPolicy: CallPolicy;
}

class ConfirmLinksDto {
  @IsBoolean()
  confirmLinks: boolean;
}

class NoteDto extends UserIdDto {
  @IsString()
  @MaxLength(MAX_NOTE_LENGTH + 200)
  note: string;
}

class PageLinksDto {
  @IsArray()
  @ArrayMaxSize(MAX_PAGE_LINKS)
  @IsString({ each: true })
  @Matches(/^[A-Za-z0-9-]{1,40}$/, { each: true })
  ids: string[];
}

class YoutubeDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{11}$/)
  id: string;
}

@UseGuards(JwtAuthGuard, ExamChatGuard)
@Controller('lt4-friends')
export class FriendsController {
  private readonly logger = new Logger(FriendsController.name);

  constructor(
    private readonly friends: FriendsService,
    private readonly chat: ChatService,
    private readonly files: ChatFilesService,
    private readonly gifs: GifService,
    private readonly links: ChatLinksService,
    private readonly calls: CallService,
  ) {}

  // ------------------------------------------------------------- Freunde

  @HttpCode(HttpStatus.OK)
  @AllowedInExam()
  @Post('summary')
  summary(@AuthUser() user: User) {
    return this.friends.summary(user);
  }

  @HttpCode(HttpStatus.OK)
  @AllowedInExam()
  @Post('overview')
  overview(@AuthUser() user: User) {
    return this.friends.overview(user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('search')
  search(@Body() dto: SearchDto, @AuthUser() user: User) {
    return this.friends.search(user, dto.query);
  }

  @HttpCode(HttpStatus.OK)
  @Post('request')
  request(@Body() dto: UserIdDto, @AuthUser() user: User) {
    return this.friends.request(user, dto.userId);
  }

  @HttpCode(HttpStatus.OK)
  @AllowedInExam()
  @Post('accept')
  accept(@Body() dto: UserIdDto, @AuthUser() user: User) {
    return this.friends.accept(user, dto.userId);
  }

  @HttpCode(HttpStatus.OK)
  @AllowedInExam()
  @Post('remove')
  remove(@Body() dto: UserIdDto, @AuthUser() user: User) {
    return this.friends.remove(user, dto.userId);
  }

  @HttpCode(HttpStatus.OK)
  @AllowedInExam()
  @Post('hidden')
  hidden(@Body() dto: HiddenDto, @AuthUser() user: User) {
    return this.friends.setHidden(user, dto.hidden);
  }

  @HttpCode(HttpStatus.OK)
  @AllowedInExam()
  @Post('privacy')
  privacy(@AuthUser() user: User) {
    return this.friends.privacy(user);
  }

  @HttpCode(HttpStatus.OK)
  @AllowedInExam()
  @Post('privacy/policy')
  setPolicy(@Body() dto: MessagePolicyDto, @AuthUser() user: User) {
    return this.friends.setMessagePolicy(user, dto.messagePolicy);
  }

  @HttpCode(HttpStatus.OK)
  @AllowedInExam()
  @Post('privacy/calls')
  setCallPolicy(@Body() dto: CallPolicyDto, @AuthUser() user: User) {
    return this.friends.setCallPolicy(user, dto.callPolicy);
  }

  @HttpCode(HttpStatus.OK)
  @AllowedInExam()
  @Post('privacy/links')
  setConfirmLinks(@Body() dto: ConfirmLinksDto, @AuthUser() user: User) {
    return this.friends.setConfirmLinks(user, dto.confirmLinks);
  }

  @HttpCode(HttpStatus.OK)
  @Post('note')
  setNote(@Body() dto: NoteDto, @AuthUser() user: User) {
    return this.friends.setNote(user, dto.userId, dto.note);
  }

  @HttpCode(HttpStatus.OK)
  @AllowedInExam()
  @Post('block')
  block(@Body() dto: UserIdDto, @AuthUser() user: User) {
    return this.friends.block(user, dto.userId);
  }

  @HttpCode(HttpStatus.OK)
  @AllowedInExam()
  @Post('unblock')
  unblock(@Body() dto: UserIdDto, @AuthUser() user: User) {
    return this.friends.unblock(user, dto.userId);
  }

  @HttpCode(HttpStatus.OK)
  @AllowedInExam()
  @Post('monitor')
  monitor(@AuthUser() user: User) {
    return this.friends.monitor(user);
  }

  // --------------------------------------------------------- Einstellungen

  @HttpCode(HttpStatus.OK)
  @AllowedInExam()
  @Post('settings')
  settings(@AuthUser() user: User) {
    return this.friends.getChatSettings(user);
  }

  @HttpCode(HttpStatus.OK)
  @AllowedInExam()
  @Post('settings/update')
  async updateSettings(@Body() dto: ChatSettingsDto, @AuthUser() user: User) {
    const result = await this.friends.updateChatSettings(user, dto);
    // Kürzere Speicherdauer sofort anwenden
    await this.chat.cleanup(user.workspaceId);
    return result;
  }

  @HttpCode(HttpStatus.OK)
  @AllowedInExam()
  @Post('settings/ice')
  testIce(@AuthUser() user: User) {
    return this.friends.testIce(user);
  }

  // ----------------------------------------------------------- Voice-Chat

  /** Laufende Anrufe; alles Weitere läuft über WebSocket (call.gateway.ts). */
  @HttpCode(HttpStatus.OK)
  @Post('call/active')
  activeCalls(@AuthUser() user: User) {
    return this.calls.active(user);
  }

  // ------------------------------------------------------------------ Chat

  @HttpCode(HttpStatus.OK)
  @Post('chat/conversations')
  conversations(@AuthUser() user: User) {
    return this.chat.conversations(user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('chat/direct')
  direct(@Body() dto: UserIdDto, @AuthUser() user: User) {
    return this.chat.openDirect(user, dto.userId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('chat/history')
  history(@Body() dto: HistoryDto, @AuthUser() user: User) {
    return this.chat.history(user, dto.conversationId, dto.before);
  }

  @HttpCode(HttpStatus.OK)
  @Post('chat/send')
  send(@Body() dto: SendDto, @AuthUser() user: User) {
    return this.chat.send(user, dto.conversationId, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('chat/read')
  read(@Body() dto: ConversationDto, @AuthUser() user: User) {
    return this.chat.markRead(user, dto.conversationId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('chat/delete')
  deleteMessage(@Body() dto: MessageIdDto, @AuthUser() user: User) {
    return this.chat.deleteMessage(user, dto.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('chat/poll/vote')
  vote(@Body() dto: VoteDto, @AuthUser() user: User) {
    return this.chat.vote(user, dto.id, dto.optionIds);
  }

  @HttpCode(HttpStatus.OK)
  @Post('chat/poll/close')
  closePoll(@Body() dto: MessageIdDto, @AuthUser() user: User) {
    return this.chat.closePoll(user, dto.id);
  }

  // --------------------------------------------------------------- Gruppen

  @HttpCode(HttpStatus.OK)
  @Post('chat/group/create')
  createGroup(@Body() dto: CreateGroupDto, @AuthUser() user: User) {
    return this.chat.createGroup(user, dto.name, dto.memberIds);
  }

  @HttpCode(HttpStatus.OK)
  @Post('chat/group/rename')
  renameGroup(@Body() dto: RenameGroupDto, @AuthUser() user: User) {
    return this.chat.renameGroup(user, dto.conversationId, dto.name);
  }

  @HttpCode(HttpStatus.OK)
  @Post('chat/group/add')
  addMembers(@Body() dto: MembersDto, @AuthUser() user: User) {
    return this.chat.addMembers(user, dto.conversationId, dto.memberIds);
  }

  @HttpCode(HttpStatus.OK)
  @Post('chat/group/remove')
  removeMember(@Body() dto: MemberDto, @AuthUser() user: User) {
    return this.chat.removeMember(user, dto.conversationId, dto.userId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('chat/group/leave')
  leave(@Body() dto: ConversationDto, @AuthUser() user: User) {
    return this.chat.leave(user, dto.conversationId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('chat/members')
  members(@Body() dto: ConversationDto, @AuthUser() user: User) {
    return this.chat.members(user, dto.conversationId);
  }

  // ------------------------------------------------ Dateien und Sprache

  /** multipart/form-data: conversationId, kind (file|voice), caption?, durationMs?, file */
  @HttpCode(HttpStatus.OK)
  @Post('chat/upload')
  @UseInterceptors(FileInterceptor)
  async upload(@Req() req: any, @AuthUser() user: User) {
    const { maxBytes } = await this.files.limits(user);
    let file: any = null;
    try {
      file = await req.file({ limits: { fileSize: maxBytes, fields: 6, files: 1 } });
    } catch (err: any) {
      if (err?.statusCode === 413) throw new PayloadTooLargeException('File too large');
      this.logger.warn(err?.message);
    }
    if (!file) throw new BadRequestException('No file');
    return this.files.upload(user, file, maxBytes);
  }

  /** Datei/Sprachnachricht abrufen (mit Range, damit Spulen funktioniert). */
  @Get('chat/file')
  async file(
    @Query('id') id: string,
    @Query('download') download: string,
    @AuthUser() user: User,
    @Req() req: FastifyRequest,
    @Res() res: FastifyReply,
  ) {
    if (!/^[0-9a-f-]{36}$/i.test(String(id ?? ''))) throw new BadRequestException();
    const f = await this.files.get(user, id);
    const size = f.fileSize;
    res.header('Accept-Ranges', 'bytes');
    res.header('Cache-Control', 'private, max-age=3600');
    res.header('Content-Security-Policy', "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox");
    res.header('X-Content-Type-Options', 'nosniff');
    const disposition = f.inline && download !== '1' ? 'inline' : 'attachment';
    res.header(
      'Content-Disposition',
      `${disposition}; filename*=UTF-8''${encodeURIComponent(f.fileName)}`,
    );
    const type = f.inline ? f.mimeType : 'application/octet-stream';
    const range = req.headers.range?.match(/bytes=(\d+)-(\d*)/);
    if (range && size) {
      const start = parseInt(range[1], 10);
      const end = range[2] ? Math.min(parseInt(range[2], 10), size - 1) : size - 1;
      if (start >= size || start > end) {
        res.status(416);
        res.header('Content-Range', `bytes */${size}`);
        return res.send();
      }
      let stream: any;
      try {
        stream = await this.files.readRangeStream(f.storagePath, { start, end });
      } catch (err) {
        if (sendExternalPlaceholder(res, err, f.fileName)) return;
        throw err;
      }
      res.status(206);
      res.headers({
        'Content-Type': type,
        'Content-Range': `bytes ${start}-${end}/${size}`,
        'Content-Length': end - start + 1,
      });
      return res.send(stream);
    }
    let stream: any;
    try {
      stream = await this.files.readStream(f.storagePath);
    } catch (err) {
      if (sendExternalPlaceholder(res, err, f.fileName)) return;
      throw err;
    }
    res.headers({ 'Content-Type': type, 'Content-Length': size });
    return res.send(stream);
  }

  // ----------------------------------------------------------------- Links

  /** Titel interner Seiten; null = Seite fehlt oder kein Zugriff. */
  @HttpCode(HttpStatus.OK)
  @Post('chat/page-links')
  pageLinks(@Body() dto: PageLinksDto, @AuthUser() user: User) {
    return this.links.pageLinks(user, dto.ids);
  }

  @HttpCode(HttpStatus.OK)
  @Post('chat/youtube')
  youtube(@Body() dto: YoutubeDto, @AuthUser() user: User) {
    return this.links.youtubeInfo(user, dto.id);
  }

  @Get('chat/youtube/thumb')
  async youtubeThumb(@Query('id') id: string, @AuthUser() user: User, @Res() res: FastifyReply) {
    const { body, type } = await this.links.youtubeThumb(user, id);
    res.headers({
      'Content-Type': type,
      'Cache-Control': 'private, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
    });
    return res.send(body);
  }

  // ------------------------------------------------------------------ GIFs

  @HttpCode(HttpStatus.OK)
  @Post('gif/search')
  gifSearch(@Body() dto: GifSearchDto, @AuthUser() user: User) {
    return this.gifs.search(user, dto.query ?? '', dto.offset ?? 0);
  }

  @HttpCode(HttpStatus.OK)
  @Post('gif/favorites')
  gifFavorites(@AuthUser() user: User) {
    return this.gifs.favorites(user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('gif/favorites/set')
  setGifFavorite(@Body() dto: GifFavoriteDto, @AuthUser() user: User) {
    return this.gifs.setFavorite(user, dto, dto.favorite);
  }

  @Get('gif/media')
  async gifMedia(@Query('u') url: string, @AuthUser() user: User, @Res() res: FastifyReply) {
    const { body, type } = await this.gifs.media(user, String(url ?? ''));
    res.headers({
      'Content-Type': type,
      'Cache-Control': 'private, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
    });
    return res.send(body);
  }
}
