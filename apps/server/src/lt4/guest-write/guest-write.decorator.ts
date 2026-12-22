// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { applyDecorators, UseGuards } from '@nestjs/common';
import { SkipThrottle, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import {
  ALL_NAMED_THROTTLERS_SKIPPED,
  BASE_FORM_SUBMIT_THROTTLER,
} from '../../integrations/throttle/throttler-names';

/** Großzügig, weil eine ganze Klasse oft über dieselbe IP-Adresse kommt. */
const WRITES_PER_MINUTE = 120;

/** Öffentlicher Endpunkt, der selbst den Gast-Zugang prüft; mit Drosselung pro IP. */
export const GuestWriteEndpoint = () =>
  applyDecorators(
    Public(),
    SkipThrottle({ ...ALL_NAMED_THROTTLERS_SKIPPED, [BASE_FORM_SUBMIT_THROTTLER]: false }),
    Throttle({ [BASE_FORM_SUBMIT_THROTTLER]: { limit: WRITES_PER_MINUTE, ttl: 60_000 } }),
    UseGuards(ThrottlerGuard),
  );
