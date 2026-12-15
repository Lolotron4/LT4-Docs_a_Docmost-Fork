// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { IsBoolean, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { User } from '@docmost/db/types/entity.types';
import { FriendsService } from './friends.service';
import { ChatService, MAX_MESSAGE_LENGTH } from './chat.service';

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

class HistoryDto extends UserIdDto {
  @IsOptional()
  @IsUUID()
  before?: string;
}

class SendDto extends UserIdDto {
  @IsString()
  @MaxLength(MAX_MESSAGE_LENGTH + 200)
  body: string;
}

class ChatSettingsDto {
  @IsInt()
  @Min(1)
  @Max(1095)
  retentionDays: number;
}

class MessageIdDto {
  @IsUUID()
  id: string;
}

@UseGuards(JwtAuthGuard)
@Controller('lt4-friends')
export class FriendsController {
  constructor(
    private readonly friends: FriendsService,
    private readonly chat: ChatService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post('summary')
  summary(@AuthUser() user: User) {
    return this.friends.summary(user);
  }

  @HttpCode(HttpStatus.OK)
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
  @Post('accept')
  accept(@Body() dto: UserIdDto, @AuthUser() user: User) {
    return this.friends.accept(user, dto.userId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('remove')
  remove(@Body() dto: UserIdDto, @AuthUser() user: User) {
    return this.friends.remove(user, dto.userId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('hidden')
  hidden(@Body() dto: HiddenDto, @AuthUser() user: User) {
    return this.friends.setHidden(user, dto.hidden);
  }

  @HttpCode(HttpStatus.OK)
  @Post('settings')
  settings(@AuthUser() user: User) {
    return this.friends.getChatSettings(user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('settings/update')
  async updateSettings(@Body() dto: ChatSettingsDto, @AuthUser() user: User) {
    const result = await this.friends.updateChatSettings(user, dto.retentionDays);
    // Kürzere Dauer sofort anwenden
    await this.chat.cleanup(user.workspaceId);
    return result;
  }

  @HttpCode(HttpStatus.OK)
  @Post('monitor')
  monitor(@AuthUser() user: User) {
    return this.friends.monitor(user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('chat/history')
  history(@Body() dto: HistoryDto, @AuthUser() user: User) {
    return this.chat.history(user, dto.userId, dto.before);
  }

  @HttpCode(HttpStatus.OK)
  @Post('chat/send')
  send(@Body() dto: SendDto, @AuthUser() user: User) {
    return this.chat.send(user, dto.userId, dto.body);
  }

  @HttpCode(HttpStatus.OK)
  @Post('chat/read')
  read(@Body() dto: UserIdDto, @AuthUser() user: User) {
    return this.chat.markRead(user, dto.userId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('chat/delete')
  deleteMessage(@Body() dto: MessageIdDto, @AuthUser() user: User) {
    return this.chat.deleteMessage(user, dto.id);
  }
}
