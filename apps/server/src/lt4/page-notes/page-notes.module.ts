// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Module } from '@nestjs/common';
import { PageAccessModule } from '../../core/page/page-access/page-access.module';
import { PublicSpaceModule } from '../../core/public-space/public-space.module';
import { ShareModule } from '../../core/share/share.module';
import { Lt4ShareGuardModule } from '../share-guard/share-guard.module';
import { PageNotesController } from './page-notes.controller';
import { PageNotesService } from './page-notes.service';

@Module({
  imports: [PageAccessModule, ShareModule, Lt4ShareGuardModule, PublicSpaceModule],
  controllers: [PageNotesController],
  providers: [PageNotesService],
})
export class Lt4PageNotesModule {}
