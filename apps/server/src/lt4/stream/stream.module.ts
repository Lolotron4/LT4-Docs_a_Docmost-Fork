// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { Module } from '@nestjs/common';
import { ShareModule } from '../../core/share/share.module';
import { Lt4ShareGuardModule } from '../share-guard/share-guard.module';
import { StreamController } from './stream.controller';
import { StreamService } from './stream.service';

@Module({
  imports: [ShareModule, Lt4ShareGuardModule],
  controllers: [StreamController],
  providers: [StreamService],
})
export class Lt4StreamModule {}
