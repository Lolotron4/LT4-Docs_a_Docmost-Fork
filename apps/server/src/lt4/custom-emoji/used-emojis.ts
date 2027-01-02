// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { customEmojiCodes } from '@docmost/editor-ext';
import { KyselyDB } from '@docmost/db/types/kysely.types';

/** Eigene Emojis, die in einem Text vorkommen. Ohne Treffer keine Abfrage. */
export async function customEmojisIn(db: KyselyDB, workspaceId: string, text: string) {
  const codes = customEmojiCodes(text);
  if (!codes.length || !workspaceId) return [];
  return db
    .selectFrom('lt4CustomEmojis')
    .select(['id', 'code', 'name'])
    .where('workspaceId', '=', workspaceId)
    .where('code', 'in', codes)
    .where('deletedAt', 'is', null)
    .execute();
}

/** Zeichen -> Name, für den Export */
export async function customEmojiNames(db: KyselyDB, workspaceId: string, text: string) {
  return new Map((await customEmojisIn(db, workspaceId, text)).map((e) => [e.code, e.name]));
}
