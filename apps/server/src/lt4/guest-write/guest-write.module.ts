// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Module } from '@nestjs/common';
import { PageAccessModule } from '../../core/page/page-access/page-access.module';
import { ShareModule } from '../../core/share/share.module';
import { Lt4ShareGuardModule } from '../share-guard/share-guard.module';
import { GuestCommentsService } from './guest-comments.service';
import { GuestWriteController, GuestWritePublicController } from './guest-write.controller';
import { GuestWriteService } from './guest-write.service';

@Module({
  imports: [PageAccessModule, ShareModule, Lt4ShareGuardModule],
  controllers: [GuestWriteController, GuestWritePublicController],
  providers: [GuestWriteService, GuestCommentsService],
  exports: [GuestWriteService],
})
export class Lt4GuestWriteModule {}
