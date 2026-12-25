// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { User } from '@docmost/db/types/entity.types';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { ApiKeyScope } from '../../common/decorators/api-key-scope.decorator';
import { HomeworkService } from './homework.service';
import {
  HomeworkDoneDto,
  HomeworkIdDto,
  HomeworkInputDto,
  HomeworkListDto,
  HomeworkMoveDto,
  HomeworkSettingsDto,
  HomeworkUpdateDto,
} from './homework.dto';

@UseGuards(JwtAuthGuard)
@Controller('homework')
export class HomeworkController {
  constructor(private readonly service: HomeworkService) {}

  @ApiKeyScope('read')
  @HttpCode(HttpStatus.OK)
  @Post('list')
  list(@Body() dto: HomeworkListDto, @AuthUser() user: User) {
    return this.service.list(user, dto);
  }

  @ApiKeyScope('read')
  @HttpCode(HttpStatus.OK)
  @Post('counts')
  counts(@AuthUser() user: User) {
    return this.service.counts(user);
  }

  @ApiKeyScope('read')
  @HttpCode(HttpStatus.OK)
  @Post('options')
  options(@AuthUser() user: User) {
    return this.service.options(user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('create')
  create(@Body() dto: HomeworkInputDto, @AuthUser() user: User) {
    return this.service.create(user, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('update')
  update(@Body() dto: HomeworkUpdateDto, @AuthUser() user: User) {
    return this.service.update(user, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('move')
  move(@Body() dto: HomeworkMoveDto, @AuthUser() user: User) {
    return this.service.move(user, dto.id, dto.dueDate);
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete')
  remove(@Body() dto: HomeworkIdDto, @AuthUser() user: User) {
    return this.service.remove(user, dto.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('done')
  setDone(@Body() dto: HomeworkDoneDto, @AuthUser() user: User) {
    return this.service.setDone(user, dto.id, dto.done);
  }

  @HttpCode(HttpStatus.OK)
  @Post('progress')
  progress(@Body() dto: HomeworkIdDto, @AuthUser() user: User) {
    return this.service.progress(user, dto.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('settings')
  settings(@Body() dto: HomeworkSettingsDto, @AuthUser() user: User) {
    return this.service.saveSettings(user, dto);
  }
}
