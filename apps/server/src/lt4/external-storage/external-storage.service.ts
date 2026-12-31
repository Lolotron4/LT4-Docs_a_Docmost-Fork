// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Externer Speicher verwalten (Rollenrecht "storage"): Ziele anlegen, testen,
// mit Dropbox/OneDrive/Google Drive verbinden, Regeln, Dateien verschieben.
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { randomBytes } from 'node:crypto';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { EnvironmentService } from '../../integrations/environment/environment.service';
import { hasPermission } from '../roles/role-store';
import {
  OAUTH_TYPES,
  STORAGE_TYPES,
  StorageType,
  TargetConfig,
  createProvider,
} from './providers';
import { OAuthType, buildAuthorizeUrl, exchangeCode } from './providers/oauth';
import { mountRoot, resolveMountDir } from './providers/local';
import { fetchHostKey } from './providers/sftp';
import { ExternalStorageRouter, TargetRow } from './external-storage.router';
import { BackupService } from '../backup/backup.service';
import { FILE_KINDS, FileKind, cleanFolderPath, readFolderRules, readSettings } from './storage-settings';
import {
  BulkMoveDto,
  HostKeyDto,
  ListFilesDto,
  MoveFilesDto,
  SaveTargetDto,
  UpdateStorageSettingsDto,
} from './external-storage.dto';

const MAX_TARGETS = 20;
/** Felder, die nie an den Browser zurückgehen. */
const SECRET_FIELDS: (keyof TargetConfig)[] = [
  'password',
  'privateKey',
  'secretAccessKey',
  'clientSecret',
  'refreshToken',
];
/** Wie `ssh-keygen -l` den Schlüssel eines Servers anzeigt. */
const HOST_KEY_RE = /^SHA256:[A-Za-z0-9+/]{43}$/;
const PUBLIC_FIELDS: (keyof TargetConfig)[] = [
  'url',
  'username',
  'host',
  'port',
  'hostKey',
  'endpoint',
  'region',
  'bucket',
  'accessKeyId',
  'forcePathStyle',
  'clientId',
  'accountName',
  'basePath',
  'folders',
];

export interface MoveJob {
  id: string;
  label: string;
  to: string;
  total: number;
  done: number;
  moved: number;
  failed: number;
  errors: string[];
  running: boolean;
  cancel: boolean;
  /** Noch nicht begonnene Dateien (wird nicht mitgeschickt) */
  queue?: { path: string; to: string }[];
  startedAt: string;
  finishedAt: string | null;
  /** Datei, die gerade verschoben wird (from/to: 'internal' oder Ziel-ID) */
  current: MoveJobFile | null;
  /** Zuletzt bearbeitete Dateien, neueste zuerst (höchstens 8) */
  recent: (MoveJobFile & { ok: boolean; skipped?: boolean })[];
  bytesMoved: number;
}

export interface MoveJobFile {
  name: string;
  size: number | null;
  from: string;
  to: string;
}

export interface OAuthState {
  targetId: string;
  workspaceId: string;
  expires: number;
  /** Darf die Person auch Sicherungen verwalten? */
  mayBackup: boolean;
}

const KIND_SQL: Record<FileKind, string> = {
  image: "(a.mime_type ILIKE 'image/%')",
  video: "(a.mime_type ILIKE 'video/%')",
  audio: "(a.mime_type ILIKE 'audio/%')",
  pdf: "(a.mime_type = 'application/pdf' OR lower(a.file_ext) = '.pdf')",
  other:
    "(coalesce(a.mime_type,'') NOT ILIKE 'image/%' AND coalesce(a.mime_type,'') NOT ILIKE 'video/%' AND coalesce(a.mime_type,'') NOT ILIKE 'audio/%' AND coalesce(a.mime_type,'') <> 'application/pdf' AND lower(coalesce(a.file_ext,'')) <> '.pdf')",
};

@Injectable()
export class ExternalStorageService {
  private readonly logger = new Logger('LT4 Externer Speicher');
  private readonly jobs = new Map<string, MoveJob>();
  private readonly oauthStates = new Map<string, OAuthState>();

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly env: EnvironmentService,
    private readonly router: ExternalStorageRouter,
    private readonly backups: BackupService,
  ) {}

  private assertAllowed(user: User) {
    if (!hasPermission(user, 'storage')) throw new ForbiddenException();
  }

  private async isBackupTarget(targetId: string) {
    return (await this.backups.getSettings()).externalTargetId === targetId;
  }

  /**
   * Auf dem Ziel für Sicherungen landen Kopien aller Daten. Wer es ändert,
   * bestimmt, wohin sie gehen, und braucht darum auch das Recht "backups".
   */
  private async assertMayChange(user: User, targetId: string) {
    if (!hasPermission(user, 'backups') && (await this.isBackupTarget(targetId))) {
      throw new ForbiddenException('Backup permission required');
    }
  }

  redirectUri() {
    return `${this.env.getAppUrl().replace(/\/+$/, '')}/api/lt4-storage/oauth/callback`;
  }

  private toClient(row: TargetRow, stats?: { files: number; bytes: number }) {
    const cfg = this.router.decryptConfig(row);
    const config: Record<string, unknown> = {};
    for (const f of PUBLIC_FIELDS) if (cfg[f] !== undefined && cfg[f] !== '') config[f] = cfg[f];
    const secrets: Record<string, boolean> = {};
    for (const f of SECRET_FIELDS) secrets[f] = !!cfg[f];
    return {
      id: row.id,
      name: row.name,
      type: row.type,
      enabled: row.enabled,
      status: row.status,
      lastError: row.lastError,
      lastCheckedAt: row.lastCheckedAt,
      config,
      secrets,
      connected: OAUTH_TYPES.includes(row.type as StorageType) ? !!cfg.refreshToken : true,
      files: stats?.files ?? 0,
      bytes: stats?.bytes ?? 0,
    };
  }

  private async findTarget(workspaceId: string, id: string): Promise<TargetRow> {
    const row = await this.db
      .selectFrom('lt4StorageTargets')
      .selectAll()
      .where('id', '=', id)
      .where('workspaceId', '=', workspaceId)
      .executeTakeFirst();
    if (!row) throw new NotFoundException('Storage target not found');
    return row as TargetRow;
  }

  // ---------------------------------------------------------------- Übersicht

  async overview(user: User, workspace: Workspace) {
    this.assertAllowed(user);
    const rows = (await this.db
      .selectFrom('lt4StorageTargets')
      .selectAll()
      .where('workspaceId', '=', workspace.id)
      .orderBy('createdAt', 'asc')
      .execute()) as TargetRow[];
    const stats = await this.db
      .selectFrom('lt4ExternalFiles')
      .select([
        'targetId',
        (eb) => eb.fn.countAll<string>().as('files'),
        (eb) => eb.fn.sum<string>('size').as('bytes'),
      ])
      .where('workspaceId', '=', workspace.id)
      .groupBy('targetId')
      .execute();
    const byTarget = new Map(stats.map((s) => [s.targetId, { files: Number(s.files), bytes: Number(s.bytes ?? 0) }]));

    const usage = await sql<{ area: string; location: string; files: string; bytes: string }>`
      SELECT 'pages' AS area, CASE WHEN e.file_path IS NULL THEN 'internal' ELSE 'external' END AS location,
             count(*) AS files, coalesce(sum(a.file_size), 0) AS bytes
      FROM attachments a LEFT JOIN lt4_external_files e ON e.file_path = a.file_path
      WHERE a.workspace_id = ${workspace.id} AND a.file_path LIKE ${workspace.id + '/files/%'} AND a.deleted_at IS NULL
      GROUP BY 2
      UNION ALL
      SELECT 'chat' AS area, CASE WHEN e.file_path IS NULL THEN 'internal' ELSE 'external' END AS location,
             count(*) AS files, coalesce(sum(c.file_size), 0) AS bytes
      FROM lt4_chat_files c LEFT JOIN lt4_external_files e ON e.file_path = c.storage_path
      WHERE c.workspace_id = ${workspace.id}
      GROUP BY 2
    `.execute(this.db);
    const u = { pages: { internal: [0, 0], external: [0, 0] }, chat: { internal: [0, 0], external: [0, 0] } } as any;
    for (const r of usage.rows) u[r.area][r.location] = [Number(r.files), Number(r.bytes)];

    const ws = await this.db
      .selectFrom('workspaces')
      .select(['settings'])
      .where('id', '=', workspace.id)
      .executeTakeFirst();

    const backups = await this.backups.getSettings();

    // Bereiche für den Bereichsfilter der Dateiliste
    const spaces = await this.db
      .selectFrom('spaces')
      .select(['id', 'name'])
      .where('workspaceId', '=', workspace.id)
      .where('deletedAt', 'is', null)
      .orderBy('name', 'asc')
      .execute();

    return {
      targets: rows.map((r) => this.toClient(r, byTarget.get(r.id))),
      spaces,
      settings: {
        ...readSettings((ws?.settings as any)?.lt4Storage),
        // Sicherungen gelten für die ganze Installation (Einstellungen der Sicherungen)
        backupTargetId: backups.externalTargetId ?? null,
      },
      backupsEncrypted: !!backups.passwordEnc,
      usage: {
        pages: { internalFiles: u.pages.internal[0], internalBytes: u.pages.internal[1], externalFiles: u.pages.external[0], externalBytes: u.pages.external[1] },
        chat: { internalFiles: u.chat.internal[0], internalBytes: u.chat.internal[1], externalFiles: u.chat.external[0], externalBytes: u.chat.external[1] },
      },
      types: STORAGE_TYPES,
      redirectUri: this.redirectUri(),
      mountRoot: mountRoot(),
      mainDriver: this.env.getStorageDriver(),
      job: this.publicJob(this.jobs.get(workspace.id)),
    };
  }

  // ---------------------------------------------------------------- Ziele

  private buildConfig(type: StorageType, dto: SaveTargetDto, existing: TargetConfig = {}): TargetConfig {
    const input = (dto.config ?? {}) as Record<string, unknown>;
    const cfg: TargetConfig = {};
    const str = (k: keyof TargetConfig) => {
      const v = input[k];
      if (typeof v === 'string' && v.trim() !== '') (cfg as any)[k] = v.trim();
    };
    for (const f of PUBLIC_FIELDS)
      if (f !== 'port' && f !== 'hostKey' && f !== 'forcePathStyle' && f !== 'accountName' && f !== 'folders') str(f);
    if (input.folders !== undefined) {
      try {
        cfg.folders = readFolderRules(input.folders);
      } catch (e: any) {
        throw new BadRequestException(e?.message ?? 'Invalid folders');
      }
    } else if (existing.folders) cfg.folders = existing.folders;
    if (cfg.basePath !== undefined) {
      const bp = cleanFolderPath(cfg.basePath);
      if (!bp) throw new BadRequestException('Invalid main folder');
      cfg.basePath = bp;
    }
    if (input.port !== undefined && input.port !== null && input.port !== '') {
      const port = Number(input.port);
      if (!Number.isInteger(port) || port < 1 || port > 65535) throw new BadRequestException('Invalid port');
      cfg.port = port;
    }
    if (type === 'sftp') {
      if (typeof input.hostKey === 'string' && input.hostKey !== '') {
        if (!HOST_KEY_RE.test(input.hostKey)) throw new BadRequestException('Invalid server key');
        cfg.hostKey = input.hostKey;
      } else if (existing.host === cfg.host && (existing.port || 22) === (cfg.port || 22)) {
        cfg.hostKey = existing.hostKey;
      }
    }
    if (typeof input.forcePathStyle === 'boolean') cfg.forcePathStyle = input.forcePathStyle;
    // Geheimnisse: leer = altes behalten
    for (const f of SECRET_FIELDS) {
      if (f === 'refreshToken') continue;
      const v = input[f];
      if (typeof v === 'string' && v !== '') (cfg as any)[f] = f === 'privateKey' ? v : v.trim();
      else if (existing[f]) (cfg as any)[f] = existing[f];
    }
    if (input.clearPassword === true) delete cfg.password;
    if (input.clearPrivateKey === true) delete cfg.privateKey;
    // Verbindung bleibt, solange App-Schlüssel gleich bleiben
    if (existing.refreshToken && existing.clientId === cfg.clientId) {
      cfg.refreshToken = existing.refreshToken;
      cfg.accountName = existing.accountName;
    }

    switch (type) {
      case 'webdav':
        if (!cfg.url) throw new BadRequestException('WebDAV URL is required');
        if (!/^https?:\/\//i.test(cfg.url)) throw new BadRequestException('WebDAV URL must start with https://');
        break;
      case 'sftp':
        if (!cfg.host || !cfg.username) throw new BadRequestException('Server and user name are required');
        if (!cfg.password && !cfg.privateKey) throw new BadRequestException('Password or private key is required');
        break;
      case 's3':
        if (!cfg.bucket || !cfg.accessKeyId || !cfg.secretAccessKey) {
          throw new BadRequestException('Bucket and access keys are required');
        }
        if (cfg.endpoint && !/^https?:\/\//i.test(cfg.endpoint)) {
          throw new BadRequestException('Endpoint must start with https://');
        }
        break;
      case 'local':
        try {
          resolveMountDir(cfg.url);
        } catch (err: any) {
          throw new BadRequestException(err.message);
        }
        break;
      default:
        if (!cfg.clientId || !cfg.clientSecret) throw new BadRequestException('App key and secret are required');
    }
    return cfg;
  }

  async create(user: User, workspace: Workspace, dto: SaveTargetDto) {
    this.assertAllowed(user);
    const type = dto.type as StorageType;
    if (!STORAGE_TYPES.includes(type)) throw new BadRequestException('Unknown type');
    const count = await this.db
      .selectFrom('lt4StorageTargets')
      .select((eb) => eb.fn.countAll<string>().as('n'))
      .where('workspaceId', '=', workspace.id)
      .executeTakeFirst();
    if (Number(count?.n ?? 0) >= MAX_TARGETS) throw new BadRequestException('Too many storage targets');
    const cfg = this.buildConfig(type, dto);
    const row = await this.db
      .insertInto('lt4StorageTargets')
      .values({
        workspaceId: workspace.id,
        name: dto.name.trim().slice(0, 80),
        type,
        config: this.router.encryptConfig(cfg),
        enabled: dto.enabled ?? true,
        creatorId: user.id,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return this.toClient(row as TargetRow);
  }

  async update(user: User, workspace: Workspace, dto: SaveTargetDto) {
    this.assertAllowed(user);
    if (!dto.targetId) throw new BadRequestException('targetId missing');
    const row = await this.findTarget(workspace.id, dto.targetId);
    await this.assertMayChange(user, row.id);
    const type = row.type as StorageType;
    const old = this.router.decryptConfig(row);
    const cfg = this.buildConfig(type, dto, old);
    // Gespeicherte Verweise sind relativ zum Hauptordner: ändern nur, wenn das Ziel leer ist.
    if ((old.basePath ?? '') !== (cfg.basePath ?? '')) {
      const used = await this.db
        .selectFrom('lt4ExternalFiles')
        .select((eb) => eb.fn.countAll<string>().as('n'))
        .where('targetId', '=', row.id)
        .executeTakeFirst();
      if (Number(used?.n ?? 0) > 0) {
        throw new BadRequestException(
          'The main folder can only be changed while the target holds no files. Move them back first.',
        );
      }
    }
    const updated = await this.db
      .updateTable('lt4StorageTargets')
      .set({
        name: dto.name.trim().slice(0, 80),
        config: this.router.encryptConfig(cfg),
        enabled: dto.enabled ?? row.enabled,
        status: 'unknown',
        lastError: null,
        updatedAt: new Date(),
      })
      .where('id', '=', row.id)
      .returningAll()
      .executeTakeFirstOrThrow();
    this.router.forgetTarget(row.id);
    return this.toClient(updated as TargetRow);
  }

  async remove(user: User, workspace: Workspace, targetId: string) {
    this.assertAllowed(user);
    const row = await this.findTarget(workspace.id, targetId);
    await this.assertMayChange(user, row.id);
    const used = await this.db
      .selectFrom('lt4ExternalFiles')
      .select((eb) => eb.fn.countAll<string>().as('n'))
      .where('targetId', '=', row.id)
      .executeTakeFirst();
    if (Number(used?.n ?? 0) > 0) {
      throw new BadRequestException('This target still holds files. Move them back first.');
    }
    await this.db.deleteFrom('lt4StorageTargets').where('id', '=', row.id).execute();
    this.router.forgetTarget(row.id);
    const b = await this.backups.getSettings();
    if (b.externalTargetId === row.id) await this.backups.saveSettings({ externalTargetId: null });
    // Regeln, die auf das Ziel zeigen, ausschalten
    const s = await this.router.getSettings(workspace.id);
    if (s.autoTargetId === row.id || s.chatTargetId === row.id) {
      await this.saveSettings(workspace.id, {
        ...s,
        autoTargetId: s.autoTargetId === row.id ? null : s.autoTargetId,
        chatTargetId: s.chatTargetId === row.id ? null : s.chatTargetId,
      });
    }
    return { ok: true };
  }

  async test(user: User, workspace: Workspace, targetId: string) {
    this.assertAllowed(user);
    const row = await this.findTarget(workspace.id, targetId);
    const cfg = this.router.decryptConfig(row);
    const started = Date.now();
    try {
      const provider = createProvider(row.type as StorageType, cfg, undefined, (hostKey) =>
        void this.router.pinHostKey(row, cfg, hostKey),
      );
      try {
        await provider.test();
      } finally {
        await provider.close?.().catch(() => undefined);
      }
    } catch (err: any) {
      await this.router.check(row.id).catch(() => undefined);
      return { ok: false, error: err?.message ?? String(err), ms: Date.now() - started };
    }
    this.router.forgetTarget(row.id);
    await this.router.check(row.id);
    return { ok: true, ms: Date.now() - started };
  }

  async hostKey(user: User, dto: HostKeyDto) {
    this.assertAllowed(user);
    try {
      return { hostKey: await fetchHostKey(dto.host.trim(), dto.port) };
    } catch (err: any) {
      throw new BadRequestException(err?.message ?? 'Server not reachable');
    }
  }

  // ---------------------------------------------------------------- OAuth

  async oauthStart(user: User, workspace: Workspace, targetId: string) {
    this.assertAllowed(user);
    const row = await this.findTarget(workspace.id, targetId);
    if (!OAUTH_TYPES.includes(row.type as StorageType)) throw new BadRequestException('No OAuth for this type');
    await this.assertMayChange(user, row.id);
    const cfg = this.router.decryptConfig(row);
    if (!cfg.clientId) throw new BadRequestException('App key missing');
    const now = Date.now();
    for (const [k, v] of this.oauthStates) if (v.expires < now) this.oauthStates.delete(k);
    const state = randomBytes(24).toString('base64url');
    this.oauthStates.set(state, {
      targetId: row.id,
      workspaceId: workspace.id,
      expires: now + 15 * 60 * 1000,
      mayBackup: hasPermission(user, 'backups'),
    });
    return { url: buildAuthorizeUrl(row.type as OAuthType, cfg.clientId, this.redirectUri(), state) };
  }

  /** Rückkehr vom Anbieter. Liefert die Adresse, auf die der Browser weitergeleitet wird. */
  async oauthCallback(query: { state?: string; code?: string; error?: string; error_description?: string }) {
    const back = (params: Record<string, string>) =>
      `${this.env.getAppUrl().replace(/\/+$/, '')}/settings/external-storage?${new URLSearchParams(params)}`;
    const st = query.state ? this.oauthStates.get(query.state) : undefined;
    if (query.state) this.oauthStates.delete(query.state);
    if (!st || st.expires < Date.now()) return back({ oauth: 'error', reason: 'state' });
    if (query.error || !query.code) {
      return back({ oauth: 'error', reason: (query.error_description || query.error || 'denied').slice(0, 200) });
    }
    try {
      const row = await this.findTarget(st.workspaceId, st.targetId);
      if (!st.mayBackup && (await this.isBackupTarget(row.id))) throw new Error('Backup permission required');
      const cfg = this.router.decryptConfig(row);
      const tokens = await exchangeCode(row.type as OAuthType, cfg, query.code, this.redirectUri());
      if (!tokens.refresh_token) throw new Error('Kein Refresh-Token erhalten (Offline-Zugriff erlauben)');
      cfg.refreshToken = tokens.refresh_token;
      try {
        const provider: any = createProvider(row.type as StorageType, cfg);
        cfg.accountName = await provider.account();
      } catch {
        /* Name ist nur Anzeige */
      }
      await this.db
        .updateTable('lt4StorageTargets')
        .set({ config: this.router.encryptConfig(cfg), status: 'unknown', lastError: null, updatedAt: new Date() })
        .where('id', '=', row.id)
        .execute();
      this.router.forgetTarget(row.id);
      void this.router.check(row.id).catch(() => undefined);
      return back({ oauth: 'ok', target: row.id });
    } catch (err: any) {
      this.logger.warn(`OAuth fehlgeschlagen: ${err?.message ?? err}`);
      return back({ oauth: 'error', reason: String(err?.message ?? err).slice(0, 200) });
    }
  }

  // ---------------------------------------------------------------- Regeln

  private async saveSettings(workspaceId: string, next: ReturnType<typeof readSettings>) {
    await this.db
      .updateTable('workspaces')
      .set({
        settings: sql`jsonb_set(coalesce(settings, '{}'::jsonb), '{lt4Storage}', ${JSON.stringify(next)}::text::jsonb)`,
      } as any)
      .where('id', '=', workspaceId)
      .execute();
    this.router.forgetSettings(workspaceId);
  }

  async updateSettings(user: User, workspace: Workspace, dto: UpdateStorageSettingsDto) {
    this.assertAllowed(user);
    // Kopien von Sicherungen enthalten alle Daten: nur wer Sicherungen verwalten darf
    if (dto.backupTargetId !== undefined && !hasPermission(user, 'backups')) {
      throw new ForbiddenException('Backup permission required');
    }
    const current = await this.router.getSettings(workspace.id);
    const next = readSettings({ ...current, ...dto });
    for (const id of [next.autoTargetId, next.chatTargetId, dto.backupTargetId]) {
      if (id) await this.findTarget(workspace.id, id);
    }
    await this.saveSettings(workspace.id, next);
    if (dto.backupTargetId !== undefined) {
      await this.backups.saveSettings({ externalTargetId: dto.backupTargetId ?? null });
    }
    return {
      ...next,
      backupTargetId: (await this.backups.getSettings()).externalTargetId ?? null,
    };
  }

  // ---------------------------------------------------------------- Dateien

  async listFiles(user: User, workspace: Workspace, dto: ListFilesDto) {
    this.assertAllowed(user);
    const limit = Math.min(100, Math.max(1, dto.limit ?? 50));
    const offset = Math.max(0, dto.offset ?? 0);
    const where = this.fileWhere(workspace.id, dto);
    const order =
      dto.sort === 'name'
        ? sql`a.file_name ASC`
        : dto.sort === 'newest'
          ? sql`a.created_at DESC`
          : sql`a.file_size DESC NULLS LAST`;
    const rows = await sql<any>`
      SELECT a.id, a.file_name, a.file_size, a.mime_type, a.created_at, a.page_id,
             p.title AS page_title, p.slug_id AS page_slug, s.name AS space_name, s.slug AS space_slug,
             e.target_id, e.created_at AS moved_at, count(*) OVER () AS total
      FROM attachments a
      LEFT JOIN lt4_external_files e ON e.file_path = a.file_path
      LEFT JOIN pages p ON p.id = a.page_id
      LEFT JOIN spaces s ON s.id = a.space_id
      WHERE ${where}
      ORDER BY ${order}
      LIMIT ${limit} OFFSET ${offset}
    `.execute(this.db);
    return {
      total: Number(rows.rows[0]?.total ?? 0),
      items: rows.rows.map((r) => ({
        // Kysely wandelt Spaltennamen in camelCase um
        id: r.id,
        fileName: r.fileName,
        fileSize: r.fileSize != null ? Number(r.fileSize) : null,
        mimeType: r.mimeType,
        createdAt: r.createdAt,
        pageId: r.pageId,
        pageTitle: r.pageTitle,
        pageSlug: r.pageSlug,
        spaceName: r.spaceName,
        spaceSlug: r.spaceSlug,
        targetId: r.targetId ?? null,
        movedAt: r.movedAt ?? null,
      })),
    };
  }

  private fileWhere(
    workspaceId: string,
    f: { q?: string; kinds?: string[]; location?: string; minSizeMb?: number; spaceId?: string },
  ) {
    const parts = [
      sql`a.workspace_id = ${workspaceId}`,
      sql`a.file_path LIKE ${workspaceId + '/files/%'}`,
      sql`a.deleted_at IS NULL`,
    ];
    if (f.q?.trim()) parts.push(sql`a.file_name ILIKE ${'%' + f.q.trim().replace(/[%_\\]/g, '\\$&') + '%'}`);
    const kinds = (f.kinds ?? []).filter((k): k is FileKind => (FILE_KINDS as readonly string[]).includes(k));
    if (kinds.length && kinds.length < FILE_KINDS.length) {
      parts.push(sql`(${sql.join(kinds.map((k) => sql.raw(KIND_SQL[k])), sql` OR `)})`);
    }
    if (f.spaceId) parts.push(sql`a.space_id = ${f.spaceId}`);
    if (f.minSizeMb && f.minSizeMb > 0) parts.push(sql`a.file_size >= ${Math.round(f.minSizeMb * 1024 * 1024)}`);
    if (f.location === 'internal') parts.push(sql`e.file_path IS NULL`);
    else if (f.location === 'external') parts.push(sql`e.file_path IS NOT NULL`);
    else if (f.location && f.location !== 'all') parts.push(sql`e.target_id = ${f.location}`);
    return sql.join(parts, sql` AND `);
  }

  /**
   * Kurze Zielliste für den Datei-Manager: nur Name, Art und Zustand, keine
   * Zugangsdaten. Ausgeschaltete und noch nicht verbundene Ziele fehlen.
   */
  async destinations(user: User, workspace: Workspace) {
    this.assertAllowed(user);
    const rows = (await this.db
      .selectFrom('lt4StorageTargets')
      .selectAll()
      .where('workspaceId', '=', workspace.id)
      .where('enabled', '=', true)
      .orderBy('createdAt', 'asc')
      .execute()) as TargetRow[];
    return {
      targets: rows
        .filter((r) => this.isConnected(r))
        .map((r) => ({ id: r.id, name: r.name, type: r.type, status: r.status, lastError: r.lastError })),
    };
  }

  async move(user: User, workspace: Workspace, dto: MoveFilesDto) {
    this.assertAllowed(user);
    await this.checkDestination(workspace.id, dto.to);
    const rows = await this.db
      .selectFrom('attachments')
      .select(['filePath'])
      .where('workspaceId', '=', workspace.id)
      .where('id', 'in', dto.attachmentIds)
      .where('filePath', 'like', `${workspace.id}/files/%`)
      .where('deletedAt', 'is', null)
      .execute();
    if (rows.length === 0) throw new NotFoundException('File not found');
    // Läuft schon ein Auftrag, werden einzeln gewählte Dateien hinten angestellt
    const running = this.jobs.get(workspace.id);
    if (running?.running && !running.cancel) {
      running.queue!.push(...rows.map((r) => ({ path: r.filePath, to: dto.to })));
      running.total += rows.length;
      return this.publicJob(running);
    }
    return this.startJob(workspace.id, rows.map((r) => r.filePath), dto.to, `${rows.length}`);
  }

  async moveBulk(user: User, workspace: Workspace, dto: BulkMoveDto) {
    this.assertAllowed(user);
    await this.checkDestination(workspace.id, dto.to);
    let paths: string[] = [];
    if (dto.area === 'chat' || dto.area === 'all') {
      const from = dto.location ?? 'all';
      const res = await sql<{ p: string }>`
        SELECT c.storage_path AS p FROM lt4_chat_files c
        LEFT JOIN lt4_external_files e ON e.file_path = c.storage_path
        WHERE c.workspace_id = ${workspace.id}
          ${from === 'internal' ? sql`AND e.file_path IS NULL` : from === 'external' ? sql`AND e.file_path IS NOT NULL` : from !== 'all' ? sql`AND e.target_id = ${from}` : sql``}
      `.execute(this.db);
      paths = res.rows.map((r) => r.p);
    }
    if (dto.area !== 'chat') {
      const res = await sql<{ p: string }>`
        SELECT a.file_path AS p FROM attachments a
        LEFT JOIN lt4_external_files e ON e.file_path = a.file_path
        WHERE ${this.fileWhere(workspace.id, dto)}
      `.execute(this.db);
      paths.push(...res.rows.map((r) => r.p));
    }
    return this.startJob(workspace.id, paths, dto.to, dto.area ?? 'pages');
  }

  private async checkDestination(workspaceId: string, to: string) {
    if (to === 'internal') return;
    const row = await this.findTarget(workspaceId, to);
    if (!row.enabled) throw new BadRequestException('Target is disabled');
    if (!this.isConnected(row)) throw new BadRequestException('Target is not connected yet');
  }

  private isConnected(row: TargetRow) {
    return !OAUTH_TYPES.includes(row.type as StorageType) || !!this.router.decryptConfig(row).refreshToken;
  }

  private publicJob(job: MoveJob | undefined): MoveJob | null {
    if (!job) return null;
    const { queue: _queue, ...rest } = job;
    return rest;
  }

  /** Name, Größe und aktueller Ort einer Datei für die Fortschrittsanzeige. */
  private async describeFile(filePath: string) {
    const { rows } = await sql<{ name: string | null; size: string | null; targetId: string | null }>`
      SELECT coalesce(a.file_name, c.file_name) AS name,
             coalesce(a.file_size, c.file_size)::text AS size,
             e.target_id
      FROM (SELECT ${filePath}::text AS p) x
      LEFT JOIN attachments a ON a.file_path = x.p
      LEFT JOIN lt4_chat_files c ON c.storage_path = x.p
      LEFT JOIN lt4_external_files e ON e.file_path = x.p
      LIMIT 1
    `.execute(this.db);
    const r = rows[0];
    return {
      name: r?.name ?? null,
      size: r?.size != null ? Number(r.size) : null,
      from: r?.targetId ?? 'internal',
    };
  }

  private startJob(workspaceId: string, paths: string[], to: string, label: string) {
    const running = this.jobs.get(workspaceId);
    if (running?.running) throw new BadRequestException('A move is already running');
    const queue = paths.map((path) => ({ path, to }));
    const job: MoveJob = {
      queue,
      id: randomBytes(8).toString('hex'),
      label,
      to,
      total: paths.length,
      done: 0,
      moved: 0,
      failed: 0,
      errors: [],
      running: true,
      cancel: false,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      current: null,
      recent: [],
      bytesMoved: 0,
    };
    this.jobs.set(workspaceId, job);
    void (async () => {
      while (queue.length > 0 && !job.cancel) {
        const { path: p, to } = queue.shift()!;
        job.to = to;
        const info = await this.describeFile(p).catch(() => null);
        const cur: MoveJobFile = {
          name: info?.name ?? p.split('/').pop() ?? p,
          size: info?.size ?? null,
          from: info?.from ?? 'internal',
          to,
        };
        job.current = cur;
        let ok = true;
        let skipped = false;
        try {
          const moved =
            to === 'internal'
              ? await this.router.moveToInternal(p)
              : await this.router.moveToExternal(p, workspaceId, to);
          if (moved) {
            job.moved++;
            job.bytesMoved += cur.size ?? 0;
          } else skipped = true;
        } catch (err: any) {
          ok = false;
          job.failed++;
          if (job.errors.length < 20) job.errors.push(`${cur.name}: ${err?.message ?? err}`);
        }
        job.recent.unshift({ ...cur, ok, ...(skipped ? { skipped } : {}) });
        if (job.recent.length > 8) job.recent.length = 8;
        job.done++;
      }
      job.current = null;
      job.running = false;
      job.finishedAt = new Date().toISOString();
    })();
    return this.publicJob(job);
  }

  job(user: User, workspace: Workspace) {
    this.assertAllowed(user);
    return this.publicJob(this.jobs.get(workspace.id));
  }

  cancelJob(user: User, workspace: Workspace) {
    this.assertAllowed(user);
    const job = this.jobs.get(workspace.id);
    if (job?.running) job.cancel = true;
    return this.publicJob(job);
  }
}
