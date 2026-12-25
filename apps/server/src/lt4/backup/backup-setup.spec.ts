// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { ForbiddenException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { SetupGuard } from '../../core/auth/guards/setup.guard';
import { BackupSetupController } from './backup-setup.controller';
import { BackupService } from './backup.service';

// Lädt ssh2-sftp-client (reines ESM), das Jest nicht lesen kann; hier nicht gebraucht
jest.mock('../external-storage/external-storage.router', () => ({ ExternalStorageRouter: class {} }));

const MIGRATIONS = path.join(__dirname, '..', '..', 'database', 'migrations');

describe('Sicherung auf der Einrichtungsseite', () => {
  let dir: string;
  const previousDir = process.env.LT4_BACKUP_DIR;
  const service = new BackupService({} as any, {} as any, {} as any);

  const writeBackup = (id: string, manifest: Record<string, unknown>) => {
    const work = fs.mkdtempSync(path.join(dir, 'w-'));
    const full = { app: 'docmost-lt4', format: 1, includesFiles: true, ...manifest };
    fs.writeFileSync(path.join(work, 'manifest.json'), JSON.stringify(full));
    execFileSync('tar', ['-czf', path.join(dir, `${id}.tar.gz`), '-C', work, 'manifest.json']);
  };

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lt4-backup-'));
    process.env.LT4_BACKUP_DIR = dir;
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    if (previousDir === undefined) delete process.env.LT4_BACKUP_DIR;
    else process.env.LT4_BACKUP_DIR = previousDir;
  });

  it('nimmt Sicherungen mit bekannter letzter Migration an', async () => {
    const known = fs.readdirSync(MIGRATIONS).sort()[0].replace(/\.ts$/, '');
    writeBackup('lt4-backup-alt', { lastMigration: known });
    await expect(service.assertRestorable('lt4-backup-alt')).resolves.toBeUndefined();
  });

  it('lehnt Sicherungen aus einer neueren Version ab', async () => {
    writeBackup('lt4-backup-neu', { lastMigration: '20991231T000000-lt4-zukunft' });
    await expect(service.assertRestorable('lt4-backup-neu')).rejects.toThrow('newer LT4 version');
  });

  it('liest die Angaben von Hand kopierter Sicherungen aus der Datei', async () => {
    writeBackup('lt4-backup-kopie', { createdAt: '2026-12-01T10:00:00.000Z' });
    const [info] = await service.list();
    expect(info).toMatchObject({
      id: 'lt4-backup-kopie',
      includesFiles: true,
      originalCreatedAt: '2026-12-01T10:00:00.000Z',
    });
  });

  it('schützt Liste, Hochladen und Wiederherstellen mit dem SetupGuard', () => {
    for (const name of ['list', 'upload', 'restore'] as const) {
      const guards = Reflect.getMetadata(GUARDS_METADATA, BackupSetupController.prototype[name]);
      expect(guards).toContain(SetupGuard);
    }
  });

  it('zeigt den Status nur für die hier gestartete Wiederherstellung', async () => {
    const status = { startedAt: 'A', state: 'restore' };
    const backups = {
      find: async () => ({ id: 'lt4-backup-x' }),
      assertRestorable: async () => undefined,
      unlock: async () => null as string | null,
      filePath: (id: string) => `/tmp/${id}.tar.gz`,
      startRestore: jest.fn(),
      getStatus: () => ({ ...status }),
    };
    const controller = new BackupSetupController(backups as any, {} as any, {} as any);
    expect(() => controller.status()).toThrow(ForbiddenException);
    await controller.restore({ id: 'lt4-backup-x', confirm: 'RESTORE' });
    expect(controller.status()).toMatchObject({ state: 'restore' });
    status.startedAt = 'B'; // spätere Sicherung aus den Einstellungen
    expect(() => controller.status()).toThrow(ForbiddenException);
  });
});
