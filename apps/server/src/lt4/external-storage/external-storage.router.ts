// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Externer Speicher: leitet Zugriffe des Speicherdienstes auf das richtige
// Ziel um, verschiebt Dateien zwischen Hauptspeicher und externen Zielen und
// prüft regelmäßig, ob die Ziele erreichbar sind.
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { createReadStream, promises as fs } from 'fs';
import * as path from 'path';
import { Readable } from 'stream';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import {
  Lt4ExternalFile,
  Lt4StorageRouter,
  StorageService,
} from '../../integrations/storage/storage.service';
import { EnvironmentService } from '../../integrations/environment/environment.service';
import { getMimeType, LOCAL_STORAGE_PATH } from '../../common/helpers';
import { decryptSecret, encryptSecret } from '../mfa/mfa.util';
import {
  ExternalProvider,
  ExternalStorageError,
  StorageType,
  TargetConfig,
  TEST_FILE,
  createProvider,
  readAll,
} from './providers';
import { imageSize } from './image-size';
import { StorageSettings, areaOf, backupKey, kindOf, readSettings, remoteKey } from './storage-settings';

/** Datei liegt extern, das Ziel antwortet aber nicht: Platzhalter zeigen. */
export class ExternalFileUnavailableError extends ExternalStorageError {
  constructor(
    message: string,
    readonly meta: {
      filePath: string;
      targetName: string;
      width: number | null;
      height: number | null;
      mimeType: string | null;
      size: number | null;
    },
  ) {
    super(message, true);
    this.name = 'ExternalFileUnavailableError';
  }
}

export interface TargetRow {
  id: string;
  workspaceId: string;
  name: string;
  type: string;
  config: string;
  enabled: boolean;
  status: string;
  lastError: string | null;
  lastCheckedAt: Date | null;
}

interface CachedTarget {
  row: TargetRow;
  provider: ExternalProvider;
  cfg: TargetConfig;
}

const HEALTH_INTERVAL_MS = 5 * 60 * 1000;
/** Nach einem Fehler so lange sofort Platzhalter liefern, statt erneut zu warten. */
const OFFLINE_FAST_FAIL_MS = 30 * 1000;
const SETTINGS_TTL_MS = 60 * 1000;
/** Bilder bis zu dieser Größe vollständig lesen, um die Abmessungen zu bestimmen. */
const IMAGE_HEAD_BYTES = 512 * 1024;

@Injectable()
export class ExternalStorageRouter implements Lt4StorageRouter, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('LT4 Externer Speicher');
  private readonly targets = new Map<string, CachedTarget>();
  private readonly settings = new Map<string, { value: StorageSettings; at: number }>();
  private readonly busyPaths = new Set<string>();
  /** Gibt es überhaupt ausgelagerte Dateien? Spart sonst jede DB-Abfrage. */
  private externalCount = 0;
  private healthTimer: NodeJS.Timeout | null = null;
  private autoQueue: Promise<void> = Promise.resolve();

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly storage: StorageService,
    private readonly env: EnvironmentService,
  ) {}

  async onModuleInit() {
    this.storage.setLt4Router(this);
    try {
      await this.refreshCount();
    } catch (err) {
      // Tabelle evtl. noch nicht migriert: Umleitung bleibt aus, bis es klappt
      this.logger.warn(`Start ohne externen Speicher: ${(err as Error).message}`);
    }
    this.healthTimer = setInterval(() => void this.checkAll(), HEALTH_INTERVAL_MS);
    this.healthTimer.unref?.();
    setTimeout(() => void this.checkAll(), 15_000).unref?.();
  }

  async onModuleDestroy() {
    if (this.healthTimer) clearInterval(this.healthTimer);
    for (const t of this.targets.values()) await t.provider.close?.().catch(() => undefined);
  }

  async refreshCount() {
    const row = await this.db
      .selectFrom('lt4ExternalFiles')
      .select((eb) => eb.fn.countAll<string>().as('n'))
      .executeTakeFirst();
    this.externalCount = Number(row?.n ?? 0);
  }

  // ---------------------------------------------------------------- Ziele

  decryptConfig(row: { config: string }): TargetConfig {
    try {
      return JSON.parse(decryptSecret(row.config, this.env.getAppSecret()));
    } catch {
      return {};
    }
  }

  encryptConfig(cfg: TargetConfig): string {
    return encryptSecret(JSON.stringify(cfg), this.env.getAppSecret());
  }

  /** Nach Änderungen an einem Ziel neu aufbauen. */
  forgetTarget(id: string) {
    const t = this.targets.get(id);
    if (t) void t.provider.close?.().catch(() => undefined);
    this.targets.delete(id);
  }

  forgetSettings(workspaceId: string) {
    this.settings.delete(workspaceId);
  }

  async getTarget(id: string): Promise<CachedTarget | null> {
    const cached = this.targets.get(id);
    if (cached) return cached;
    const row = (await this.db
      .selectFrom('lt4StorageTargets')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst()) as TargetRow | undefined;
    if (!row) return null;
    const cfg = this.decryptConfig(row);
    const provider = createProvider(row.type as StorageType, cfg, (refreshToken) => {
      // neues Refresh-Token (OneDrive) dauerhaft speichern
      cfg.refreshToken = refreshToken;
      void this.db
        .updateTable('lt4StorageTargets')
        .set({ config: this.encryptConfig(cfg) })
        .where('id', '=', id)
        .execute()
        .catch((err) => this.logger.warn(`Token speichern fehlgeschlagen: ${err?.message}`));
    }, (hostKey) => void this.pinHostKey(row, cfg, hostKey));
    const entry = { row, provider, cfg };
    this.targets.set(id, entry);
    return entry;
  }

  /** Schlüssel der ersten Verbindung merken; ab dann muss er gleich bleiben. */
  async pinHostKey(row: TargetRow, used: TargetConfig, hostKey: string) {
    try {
      const current = await this.db
        .selectFrom('lt4StorageTargets')
        .select(['config'])
        .where('id', '=', row.id)
        .executeTakeFirst();
      if (!current) return;
      const cfg = this.decryptConfig(current);
      // Inzwischen geändert oder schon bestätigt: nichts überschreiben
      if (cfg.hostKey || cfg.host !== used.host || (cfg.port || 22) !== (used.port || 22)) return;
      await this.db
        .updateTable('lt4StorageTargets')
        .set({ config: this.encryptConfig({ ...cfg, hostKey }) })
        .where('id', '=', row.id)
        .where('config', '=', current.config)
        .execute();
      this.logger.log(`Server-Schlüssel von "${row.name}" gemerkt: ${hostKey}`);
    } catch (err: any) {
      this.logger.warn(`Server-Schlüssel speichern fehlgeschlagen: ${err?.message ?? err}`);
    }
  }

  private async setStatus(t: CachedTarget, ok: boolean, error?: string) {
    const status = ok ? 'online' : 'offline';
    const changed = t.row.status !== status;
    t.row.status = status;
    t.row.lastError = ok ? null : (error ?? null);
    t.row.lastCheckedAt = new Date();
    if (changed) {
      this.logger[ok ? 'log' : 'warn'](
        `Ziel "${t.row.name}" ist ${ok ? 'wieder erreichbar' : `nicht erreichbar: ${error}`}`,
      );
    }
    await this.db
      .updateTable('lt4StorageTargets')
      .set({ status, lastError: t.row.lastError, lastCheckedAt: t.row.lastCheckedAt })
      .where('id', '=', t.row.id)
      .execute()
      .catch(() => undefined);
  }

  /** Erreichbarkeit prüfen, ohne etwas zu schreiben. */
  async check(id: string): Promise<{ ok: boolean; error?: string }> {
    let t: CachedTarget | null;
    try {
      t = await this.getTarget(id);
    } catch (err: any) {
      return { ok: false, error: err?.message ?? String(err) };
    }
    if (!t) return { ok: false, error: 'not found' };
    try {
      await t.provider.exists(TEST_FILE);
      await this.setStatus(t, true);
      return { ok: true };
    } catch (err: any) {
      await this.setStatus(t, false, err?.message ?? String(err));
      return { ok: false, error: err?.message };
    }
  }

  private async checkAll() {
    try {
      const rows = await this.db
        .selectFrom('lt4StorageTargets')
        .select(['id'])
        .where('enabled', '=', true)
        .execute();
      for (const r of rows) {
        await this.check(r.id).catch(() => undefined);
      }
    } catch {
      /* Tabelle fehlt o. Ä. */
    }
  }

  // ---------------------------------------------------------------- Einstellungen

  async getSettings(workspaceId: string): Promise<StorageSettings> {
    const c = this.settings.get(workspaceId);
    if (c && Date.now() - c.at < SETTINGS_TTL_MS) return c.value;
    const row = await this.db
      .selectFrom('workspaces')
      .select(['settings'])
      .where('id', '=', workspaceId)
      .executeTakeFirst();
    const value = readSettings((row?.settings as any)?.lt4Storage);
    this.settings.set(workspaceId, { value, at: Date.now() });
    return value;
  }

  // ---------------------------------------------------------------- Umleitung

  private async mapping(filePath: string) {
    if (this.externalCount === 0) return null;
    return this.db
      .selectFrom('lt4ExternalFiles')
      .selectAll()
      .where('filePath', '=', filePath)
      .executeTakeFirst();
  }

  async locate(filePath: string): Promise<Lt4ExternalFile | null> {
    let m: Awaited<ReturnType<ExternalStorageRouter['mapping']>>;
    try {
      m = await this.mapping(filePath);
    } catch {
      return null;
    }
    if (!m) return null;
    const target = await this.getTarget(m.targetId);
    if (!target) return null;
    const meta = {
      filePath,
      targetName: target.row.name,
      width: m.width,
      height: m.height,
      mimeType: m.mimeType,
      size: m.size != null ? Number(m.size) : null,
    };

    const guard = async <T>(fn: () => Promise<T>): Promise<T> => {
      const last = target.row.lastCheckedAt ? new Date(target.row.lastCheckedAt).getTime() : 0;
      if (
        !target.row.enabled ||
        (target.row.status === 'offline' && Date.now() - last < OFFLINE_FAST_FAIL_MS)
      ) {
        throw new ExternalFileUnavailableError(
          target.row.lastError ?? 'Externer Speicher nicht erreichbar',
          meta,
        );
      }
      try {
        const out = await fn();
        if (target.row.status !== 'online') void this.setStatus(target, true);
        return out;
      } catch (err: any) {
        if (err instanceof ExternalStorageError && !err.unreachable) throw err;
        await this.setStatus(target, false, err?.message ?? String(err));
        throw new ExternalFileUnavailableError(err?.message ?? String(err), meta);
      }
    };

    return {
      read: () => guard(async () => readAll(await target.provider.get(m.remoteRef))),
      readStream: () => guard(() => target.provider.get(m.remoteRef)),
      readRangeStream: (range) =>
        guard(() => target.provider.getRange(m.remoteRef, range.start, range.end)),
      exists: () => guard(() => target.provider.exists(m.remoteRef)),
      delete: async () => {
        // Datenbank zuerst: die Datei gilt als gelöscht, auch wenn das Ziel gerade fehlt
        await this.db.deleteFrom('lt4ExternalFiles').where('filePath', '=', filePath).execute();
        this.externalCount = Math.max(0, this.externalCount - 1);
        try {
          await target.provider.delete(m.remoteRef);
        } catch (err: any) {
          this.logger.warn(
            `Externe Datei ${m.remoteRef} auf "${target.row.name}" nicht gelöscht: ${err?.message}`,
          );
        }
      },
      copyTo: async (toFilePath) => {
        const ref = await guard(() =>
          target.provider.copy(
            m.remoteRef,
            remoteKey(target.cfg, toFilePath, m.mimeType),
            meta.size ?? 0,
            m.mimeType ?? undefined,
          ),
        );
        await this.insertMapping({
          filePath: toFilePath,
          workspaceId: m.workspaceId,
          targetId: m.targetId,
          remoteRef: ref,
          size: meta.size,
          mimeType: m.mimeType,
          width: m.width,
          height: m.height,
        });
      },
    };
  }

  async beforeWrite(filePath: string) {
    const ext = await this.locate(filePath).catch(() => null);
    if (ext) await ext.delete();
  }

  afterWrite(filePath: string) {
    const area = areaOf(filePath);
    if (!area) return;
    // Hintergrund, nacheinander: das Hochladen selbst wartet nie auf das Ziel
    this.autoQueue = this.autoQueue
      .then(() => this.autoMove(filePath, area.workspaceId, area.area))
      .catch((err) =>
        this.logger.warn(`Automatisches Auslagern von ${filePath} fehlgeschlagen: ${err?.message ?? err}`),
      );
  }

  private async autoMove(filePath: string, workspaceId: string, area: 'pages' | 'chat') {
    const s = await this.getSettings(workspaceId);
    const targetId = area === 'chat' ? s.chatTargetId : s.autoTargetId;
    if (!targetId) return;
    const target = await this.getTarget(targetId);
    if (!target || !target.row.enabled || target.row.workspaceId !== workspaceId) return;
    if (area === 'pages') {
      if (!s.autoKinds.includes(kindOf(filePath))) return;
      if (s.autoMinSizeMb > 0) {
        const size = await this.internalSize(filePath).catch(() => null);
        if (size == null || size < s.autoMinSizeMb * 1024 * 1024) return;
      }
    }
    await this.moveToExternal(filePath, workspaceId, targetId);
  }

  // ---------------------------------------------------------------- Verschieben

  private get internal() {
    return this.storage.getLt4InternalDriver();
  }

  private localFile(filePath: string): string | null {
    if (this.storage.getDriverName() !== 'local') return null;
    return path.join(LOCAL_STORAGE_PATH, filePath);
  }

  async internalSize(filePath: string): Promise<number> {
    const local = this.localFile(filePath);
    if (local) return (await fs.stat(local)).size;
    return (await this.internal.read(filePath)).length;
  }

  private async insertMapping(row: {
    filePath: string;
    workspaceId: string;
    targetId: string;
    remoteRef: string;
    size: number | null;
    mimeType: string | null;
    width: number | null;
    height: number | null;
  }) {
    await this.db
      .insertInto('lt4ExternalFiles')
      .values(row as any)
      .onConflict((oc) =>
        oc.column('filePath').doUpdateSet({
          targetId: row.targetId,
          remoteRef: row.remoteRef,
          size: row.size as any,
          mimeType: row.mimeType,
          width: row.width,
          height: row.height,
          createdAt: sql`now()` as any,
        }),
      )
      .execute();
    await this.refreshCount();
  }

  /** Hauptspeicher -> Ziel. Gibt false zurück, wenn die Datei schon extern liegt. */
  async moveToExternal(filePath: string, workspaceId: string, targetId: string): Promise<boolean> {
    if (this.busyPaths.has(filePath)) return false;
    this.busyPaths.add(filePath);
    try {
      const existing = await this.mapping(filePath);
      if (existing) {
        if (existing.targetId === targetId) return false;
        // Ziel wechseln: erst zurückholen, dann neu auslagern
        await this.moveToInternalUnlocked(filePath);
      }
      const target = await this.getTarget(targetId);
      if (!target || target.row.workspaceId !== workspaceId) throw new Error('Ziel nicht gefunden');
      if (!target.row.enabled) throw new Error(`Ziel "${target.row.name}" ist ausgeschaltet`);

      const mimeType = getMimeType(filePath) || 'application/octet-stream';
      const local = this.localFile(filePath);
      let size: number;
      let body: () => Readable;
      let head: Buffer | null = null;
      const isImage = kindOf(filePath, mimeType) === 'image';
      if (local) {
        size = (await fs.stat(local)).size;
        body = () => createReadStream(local);
        if (isImage) {
          const fh = await fs.open(local, 'r');
          try {
            const buf = Buffer.alloc(Math.min(size, IMAGE_HEAD_BYTES));
            await fh.read(buf, 0, buf.length, 0);
            head = buf;
          } finally {
            await fh.close();
          }
        }
      } else {
        const all = await this.internal.read(filePath);
        size = all.length;
        body = () => Readable.from([all]);
        head = isImage ? all.subarray(0, IMAGE_HEAD_BYTES) : null;
      }
      const dims = head ? imageSize(head) : null;

      let ref: string;
      try {
        ref = await target.provider.put(remoteKey(target.cfg, filePath, mimeType), body(), size, mimeType);
      } catch (err: any) {
        if (!(err instanceof ExternalStorageError) || err.unreachable) {
          await this.setStatus(target, false, err?.message ?? String(err));
        }
        throw err;
      }
      if (target.row.status !== 'online') void this.setStatus(target, true);

      await this.insertMapping({
        filePath,
        workspaceId,
        targetId,
        remoteRef: ref,
        size,
        mimeType,
        width: dims?.width ?? null,
        height: dims?.height ?? null,
      });
      // Erst wenn alles gespeichert ist: Platz im Hauptspeicher freigeben
      await this.internal.delete(filePath).catch((err) =>
        this.logger.warn(`Interne Kopie von ${filePath} nicht gelöscht: ${err?.message}`),
      );
      return true;
    } finally {
      this.busyPaths.delete(filePath);
    }
  }

  /** Ziel -> Hauptspeicher. */
  async moveToInternal(filePath: string): Promise<boolean> {
    if (this.busyPaths.has(filePath)) return false;
    this.busyPaths.add(filePath);
    try {
      return await this.moveToInternalUnlocked(filePath);
    } finally {
      this.busyPaths.delete(filePath);
    }
  }

  private async moveToInternalUnlocked(filePath: string): Promise<boolean> {
    const m = await this.mapping(filePath);
    if (!m) return false;
    const target = await this.getTarget(m.targetId);
    if (!target) throw new Error('Ziel nicht gefunden');
    let stream: Readable;
    try {
      stream = await target.provider.get(m.remoteRef);
    } catch (err: any) {
      if (err instanceof ExternalStorageError && !err.unreachable) {
        // Datei fehlt auf dem Ziel: Eintrag trotzdem entfernen, sonst hängt sie dort fest
        if (await this.internal.exists(filePath).catch(() => false)) {
          await this.db.deleteFrom('lt4ExternalFiles').where('filePath', '=', filePath).execute();
          await this.refreshCount();
          return true;
        }
      } else {
        await this.setStatus(target, false, err?.message ?? String(err));
      }
      throw err;
    }
    await this.internal.uploadStream(filePath, stream);
    await this.db.deleteFrom('lt4ExternalFiles').where('filePath', '=', filePath).execute();
    await this.refreshCount();
    await target.provider.delete(m.remoteRef).catch((err) =>
      this.logger.warn(`Externe Kopie ${m.remoteRef} nicht gelöscht: ${err?.message}`),
    );
    return true;
  }

  // ---------------------------------------------------------------- Sicherungen

  /** Sicherungsdatei auf ein Ziel kopieren (Ordner "Backups"). */
  async uploadBackup(targetId: string, file: string): Promise<{ targetId: string; ref: string; name: string }> {
    const target = await this.getTarget(targetId);
    if (!target) throw new Error('Ziel nicht gefunden');
    if (!target.row.enabled) throw new Error(`Ziel "${target.row.name}" ist ausgeschaltet`);
    const size = (await fs.stat(file)).size;
    const name = path.basename(file);
    try {
      const ref = await target.provider.put(
        backupKey(target.cfg, name),
        createReadStream(file),
        size,
        'application/gzip',
      );
      if (target.row.status !== 'online') void this.setStatus(target, true);
      return { targetId, ref, name: target.row.name };
    } catch (err: any) {
      if (!(err instanceof ExternalStorageError) || err.unreachable) {
        await this.setStatus(target, false, err?.message ?? String(err));
      }
      throw err;
    }
  }

  async deleteBackup(targetId: string, ref: string) {
    const target = await this.getTarget(targetId);
    if (!target) return;
    await target.provider.delete(ref).catch((err) =>
      this.logger.warn(`Sicherung ${ref} auf "${target.row.name}" nicht gelöscht: ${err?.message}`),
    );
  }

  async targetName(targetId: string): Promise<string | null> {
    return (await this.getTarget(targetId).catch(() => null))?.row.name ?? null;
  }
}
