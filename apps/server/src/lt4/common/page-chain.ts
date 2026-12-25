// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';

export type PageChainLoader = (pageId: string) => Promise<string[]>;

/** Je Seite: sie selbst und alle Vorfahren, von unten nach oben – in einer Abfrage. */
export async function loadPageChains(db: KyselyDB, pageIds: string[]): Promise<Map<string, string[]>> {
  const chains = new Map<string, string[]>();
  if (!pageIds.length) return chains;
  const rows = await sql<{ startId: string; id: string }>`
    WITH RECURSIVE chain AS (
      SELECT id AS start_id, id, parent_page_id, 0 AS depth FROM pages WHERE id IN (${sql.join(pageIds)})
      UNION ALL
      SELECT c.start_id, p.id, p.parent_page_id, c.depth + 1
      FROM pages p JOIN chain c ON p.id = c.parent_page_id
      WHERE c.depth < 50
    )
    SELECT start_id AS "startId", id FROM chain ORDER BY start_id, depth
  `.execute(db);
  for (const r of rows.rows) {
    const chain = chains.get(r.startId);
    if (chain) chain.push(r.id);
    else chains.set(r.startId, [r.id]);
  }
  return chains;
}

/** Lädt die Ketten aller Seiten gesammelt, sobald die erste gebraucht wird. */
export function pageChainLoader(db: KyselyDB, pageIds: string[]): PageChainLoader {
  let chains: Promise<Map<string, string[]>> | null = null;
  return async (pageId) => (await (chains ??= loadPageChains(db, pageIds))).get(pageId) ?? [];
}
