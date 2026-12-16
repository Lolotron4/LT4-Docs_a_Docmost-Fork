// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { IsBoolean, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { User } from '@docmost/db/types/entity.types';
import { PagePolicyService } from './page-policy.service';
import { RequireSessionAuth } from '../../common/decorators/require-session-auth.decorator';

class PageIdDto {
  @IsUUID()
  pageId: string;
}

class SpaceIdDto {
  @IsUUID()
  spaceId: string;
}

class ProtectionDto extends PageIdDto {
  @IsBoolean()
  noCopy: boolean;

  @IsBoolean()
  noOffline: boolean;

  @IsBoolean()
  noOtherSpace: boolean;

  @IsBoolean()
  noExport: boolean;

  @IsOptional()
  @IsBoolean()
  noDelete?: boolean;

  @IsOptional()
  @IsBoolean()
  includeChildren?: boolean;
}

class SpacePolicyDto extends SpaceIdDto {
  @IsOptional() @IsBoolean() noCopy?: boolean;
  @IsOptional() @IsBoolean() noOffline?: boolean;
  @IsOptional() @IsBoolean() noOtherSpace?: boolean;
  @IsOptional() @IsBoolean() noExport?: boolean;
  @IsOptional() @IsBoolean() noDelete?: boolean;
  @IsOptional() @IsBoolean() directDelete?: boolean;
}

class DeleteRequestDto extends PageIdDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string | null;
}

@UseGuards(JwtAuthGuard)
@Controller('lt4-page-policy')
export class PagePolicyController {
  constructor(private readonly service: PagePolicyService) {}

  @HttpCode(HttpStatus.OK)
  @Post('info')
  info(@Body() dto: PageIdDto, @AuthUser() user: User) {
    return this.service.info(dto.pageId, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('space-info')
  spaceInfo(@Body() dto: SpaceIdDto, @AuthUser() user: User) {
    return this.service.spaceInfo(dto.spaceId, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('space/get')
  getSpacePolicy(@Body() dto: SpaceIdDto, @AuthUser() user: User) {
    return this.service.getSpacePolicy(dto.spaceId, user);
  }

  @HttpCode(HttpStatus.OK)
  @RequireSessionAuth()
  @Post('space/set')
  setSpacePolicy(@Body() dto: SpacePolicyDto, @AuthUser() user: User) {
    return this.service.setSpacePolicy(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('protection/set')
  setProtection(@Body() dto: ProtectionDto, @AuthUser() user: User) {
    return this.service.setProtection(
      { ...dto, includeChildren: dto.includeChildren !== false },
      user,
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete-requests/create')
  createRequest(@Body() dto: DeleteRequestDto, @AuthUser() user: User) {
    return this.service.createRequest(dto.pageId, dto.reason, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete-requests/cancel')
  cancelRequest(@Body() dto: PageIdDto, @AuthUser() user: User) {
    return this.service.cancelRequest(dto.pageId, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete-requests/approve')
  approve(@Body() dto: PageIdDto, @AuthUser() user: User) {
    return this.service.decide(dto.pageId, true, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete-requests/reject')
  reject(@Body() dto: PageIdDto, @AuthUser() user: User) {
    return this.service.decide(dto.pageId, false, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete-requests/list')
  list(@AuthUser() user: User) {
    return this.service.listRequests(user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete-requests/count')
  count(@AuthUser() user: User) {
    return this.service.countRequests(user);
  }
}
