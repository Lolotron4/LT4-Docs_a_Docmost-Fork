// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Module } from '@nestjs/common';
import { PageAccessModule } from '../../core/page/page-access/page-access.module';
import { PublicSpaceModule } from '../../core/public-space/public-space.module';
import { ShareModule } from '../../core/share/share.module';
import { Lt4GuestWriteModule } from '../guest-write/guest-write.module';
import { GuestNotesController } from './guest-notes.controller';
import { PageNotesController } from './page-notes.controller';
import { PageNotesService } from './page-notes.service';

@Module({
  imports: [PageAccessModule, ShareModule, Lt4GuestWriteModule, PublicSpaceModule],
  controllers: [PageNotesController, GuestNotesController],
  providers: [PageNotesService],
})
export class Lt4PageNotesModule {}
