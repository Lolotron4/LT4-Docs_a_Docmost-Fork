// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Zählt nur falsche Passwörter pro Schlüssel. So sperrt sich eine ganze Klasse hinter
 * derselben IP nicht aus, wenn alle gleichzeitig das richtige Passwort eingeben.
 */
export class FailedAttempts {
  private readonly entries = new Map<string, { count: number; until: number }>();

  constructor(
    private readonly limit = 15,
    private readonly windowMs = 60_000,
  ) {}

  isBlocked(key: string, now = Date.now()) {
    const entry = this.entries.get(key);
    return !!entry && entry.until > now && entry.count >= this.limit;
  }

  add(key: string, now = Date.now()) {
    const entry = this.entries.get(key);
    if (entry && entry.until > now) {
      entry.count += 1;
      return;
    }
    if (this.entries.size > 1000) {
      for (const [k, e] of this.entries) if (e.until <= now) this.entries.delete(k);
    }
    this.entries.set(key, { count: 1, until: now + this.windowMs });
  }
}
