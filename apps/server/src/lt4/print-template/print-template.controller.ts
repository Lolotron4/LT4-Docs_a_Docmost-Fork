// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import {
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PRINT_LIMITS } from '@docmost/editor-ext';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { User } from '@docmost/db/types/entity.types';
import { PrintTemplateScope, PrintTemplateService } from './print-template.service';

export class ListPrintTemplatesDto {
  @IsOptional()
  @IsUUID()
  pageId?: string;
}

export class CreatePrintTemplateDto {
  @IsIn(['private', 'workspace', 'page'])
  scope: PrintTemplateScope;

  @IsString()
  @IsNotEmpty()
  @MaxLength(PRINT_LIMITS.maxName)
  name: string;

  @IsObject()
  config: Record<string, unknown>;

  /** Nur bei scope = "page" */
  @IsOptional()
  @IsUUID()
  pageId?: string;

  /** Fertige Druckdatei (PDF), vorher als Anhang der Seite hochgeladen */
  @IsOptional()
  @IsUUID()
  attachmentId?: string;
}

export class PrintTemplateIdDto {
  @IsUUID()
  id: string;
}

export class UpdatePrintTemplateDto extends PrintTemplateIdDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(PRINT_LIMITS.maxName)
  name?: string;

  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;
}

@UseGuards(JwtAuthGuard)
@Controller('lt4-print-templates')
export class PrintTemplateController {
  constructor(private readonly service: PrintTemplateService) {}

  @HttpCode(HttpStatus.OK)
  @Post('list')
  list(@Body() dto: ListPrintTemplatesDto, @AuthUser() user: User) {
    return this.service.list(user, dto.pageId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('create')
  create(@Body() dto: CreatePrintTemplateDto, @AuthUser() user: User) {
    return this.service.create(user, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('update')
  update(@Body() dto: UpdatePrintTemplateDto, @AuthUser() user: User) {
    return this.service.update(user, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete')
  remove(@Body() dto: PrintTemplateIdDto, @AuthUser() user: User) {
    return this.service.remove(user, dto.id);
  }
}
