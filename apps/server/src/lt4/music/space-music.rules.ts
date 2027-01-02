// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.

/** Schlüssel in spaces.settings (für alle) und users.settings (nur für die Person) */
export const EXCLUDED_KEY = 'musicExcluded';

export type ExcludeScope = 'all' | 'me';

export const excludedIds = (settings: unknown): Set<string> => {
  const ids = (settings as any)?.[EXCLUDED_KEY];
  return new Set(Array.isArray(ids) ? ids.filter((x) => typeof x === 'string') : []);
};

/**
 * Wo der Titel fehlt: für alle, nur für die Person oder gar nicht (null).
 * `visible: false` = gar nicht erst ausliefern, die Person kann daran nichts ändern.
 */
export function exclusion(id: string, all: Set<string>, me: Set<string>, canEdit: boolean) {
  const excluded: ExcludeScope | null = all.has(id) ? 'all' : me.has(id) ? 'me' : null;
  return { excluded, visible: excluded !== 'all' || canEdit };
}
