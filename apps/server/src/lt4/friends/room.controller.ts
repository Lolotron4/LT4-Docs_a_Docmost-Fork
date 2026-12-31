// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Sprachräume einer Gruppe: anzeigen (alle Mitglieder), verwalten (wem die Gruppe gehört).
import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { IsInt, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ExamChatGuard } from '../exam/exam-chat.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { User } from '@docmost/db/types/entity.types';
import { ChatService } from './chat.service';
import { CallService } from './call.service';
import { RoomService } from './room.service';

class RoomsDto {
  @IsUUID()
  conversationId: string;
}

class SaveRoomDto extends RoomsDto {
  @IsOptional()
  @IsUUID()
  id?: string;

  @IsString()
  @MaxLength(200)
  name: string;

  @IsOptional()
  @IsInt()
  maxPeople?: number | null;

  @IsOptional()
  @IsInt()
  afkMinutes?: number | null;
}

class DeleteRoomDto extends RoomsDto {
  @IsUUID()
  id: string;
}

@UseGuards(JwtAuthGuard, ExamChatGuard)
@Controller('lt4-friends/rooms')
export class RoomController {
  constructor(
    private readonly chat: ChatService,
    private readonly rooms: RoomService,
    private readonly calls: CallService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post()
  async list(@Body() dto: RoomsDto, @AuthUser() user: User) {
    await this.chat.accessGroup(user, dto.conversationId);
    return { items: await this.rooms.list(dto.conversationId) };
  }

  @HttpCode(HttpStatus.OK)
  @Post('save')
  async save(@Body() dto: SaveRoomDto, @AuthUser() user: User) {
    await this.chat.assertOwner(user, dto.conversationId);
    const room = await this.rooms.save(dto.conversationId, dto);
    await this.calls.roomsChanged(dto.conversationId);
    return room;
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete')
  async remove(@Body() dto: DeleteRoomDto, @AuthUser() user: User) {
    await this.chat.assertOwner(user, dto.conversationId);
    await this.rooms.remove(dto.conversationId, dto.id);
    await this.calls.roomsChanged(dto.conversationId);
    return { ok: true };
  }
}
