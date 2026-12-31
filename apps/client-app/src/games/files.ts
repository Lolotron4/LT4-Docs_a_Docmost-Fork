// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Dateien im Tresor mit verzögertem Schreiben: Ein Spiel ändert sich oft mehrmals pro Sekunde, geschrieben wird
// höchstens zweimal pro Sekunde. Gelesen wird immer der neueste Stand, auch wenn er noch nicht geschrieben ist.
export interface Backend {
  read: (name: string) => Promise<string | null>;
  write: (name: string, content: string) => Promise<void>;
  remove: (name: string) => Promise<void>;
}
const DELAY_MS = 500;

export class Files {
  /** noch nicht geschrieben, null = löschen */
  private pending = new Map<string, string | null>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private writing: Promise<void> = Promise.resolve();
  constructor(private readonly backend: Backend) {}

  async read(name: string): Promise<string | null> {
    if (this.pending.has(name)) return this.pending.get(name)!;
    await this.writing.catch(() => undefined);
    return this.pending.has(name) ? this.pending.get(name)! : this.backend.read(name);
  }
  write(name: string, content: string | null) {
    this.pending.set(name, content);
    this.timer ??= setTimeout(() => this.flush().catch((e) => console.error("Spielstand nicht gespeichert", e)), DELAY_MS);
  }
  flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const run = this.writing.catch(() => undefined).then(async () => {
      for (const [name, content] of [...this.pending]) {
        await (content === null ? this.backend.remove(name) : this.backend.write(name, content));
        // Kam inzwischen ein neuerer Stand, bleibt er für den nächsten Durchgang liegen
        if (this.pending.get(name) === content) this.pending.delete(name);
      }
    });
    this.writing = run;
    return run;
  }
  /** Alles Ungeschriebene verwerfen */
  forget() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.pending.clear();
  }
}
