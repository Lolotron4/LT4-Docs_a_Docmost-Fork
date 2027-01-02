// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { mergeMap } from 'rxjs';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { customEmojisIn } from './used-emojis';

/**
 * Gäste sehen die Emoji-Liste des Arbeitsbereichs nicht. Antworten für geteilte
 * Seiten bekommen darum genau die eigenen Emojis mit, die darin vorkommen.
 */
@Injectable()
export class ShareEmojisInterceptor implements NestInterceptor {
  constructor(@InjectKysely() private readonly db: KyselyDB) {}

  intercept(ctx: ExecutionContext, next: CallHandler) {
    const req = ctx.switchToHttp().getRequest();
    const workspaceId: string | undefined = req.raw?.workspace?.id ?? req.raw?.workspaceId;
    return next.handle().pipe(
      mergeMap(async (body) => {
        if (!workspaceId || !body || typeof body !== 'object' || Array.isArray(body)) return body;
        const used = await customEmojisIn(this.db, workspaceId, JSON.stringify(body));
        return used.length ? { ...body, lt4Emojis: used.map(({ id, code }) => ({ id, code })) } : body;
      }),
    );
  }
}
