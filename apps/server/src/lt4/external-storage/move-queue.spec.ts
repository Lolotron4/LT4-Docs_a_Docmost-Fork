// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
jest.mock('../roles/role-store', () => ({ hasPermission: (u: any, p: string) => u.permissions.includes(p) }));
jest.mock('../backup/backup.service', () => ({ BackupService: class {} }));
jest.mock('ssh2-sftp-client', () => class {});
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ExternalStorageService } from './external-storage.service';

const ws = { id: 'ws' } as any;
const owner = { id: 'u1', permissions: ['storage'] } as any;
const member = { id: 'u2', permissions: ['files', 'files_use'] } as any;

function setup() {
  const release: (() => void)[] = [];
  const calls: [string, string][] = [];
  const router = {
    decryptConfig: () => ({}),
    moveToExternal: (p: string, _ws: string, to: string) => {
      calls.push([p, to]);
      return new Promise<boolean>((r) => release.push(() => r(true)));
    },
    moveToInternal: (p: string) => {
      calls.push([p, 'internal']);
      return Promise.resolve(true);
    },
  };
  let paths: string[] = [];
  const query: any = {
    select: () => query,
    where: () => query,
    execute: async () => paths.map((filePath) => ({ filePath })),
  };
  const service = new ExternalStorageService({ selectFrom: () => query } as any, {} as any, router as any, {} as any);
  (service as any).findTarget = async (_: string, id: string) => ({ id, type: 'local', enabled: true });
  (service as any).describeFile = async () => ({ name: 'a', size: 1, from: 'internal' });
  return { service, calls, release, setPaths: (p: string[]) => (paths = p) };
}

const tick = () => new Promise((r) => setTimeout(r, 5));

describe('Verschieben aus dem Datei-Manager', () => {
  it('stellt weitere Dateien hinten an, auch mit anderem Ziel', async () => {
    const { service, calls, release, setPaths } = setup();
    setPaths(['a']);
    await service.move(owner, ws, { attachmentIds: ['1'], to: 't1' });
    await tick();
    setPaths(['b']);
    const job = await service.move(owner, ws, { attachmentIds: ['2'], to: 'internal' });
    expect(job).toMatchObject({ running: true, total: 2 });
    expect(job).not.toHaveProperty('queue');
    release[0]();
    await tick();
    expect(calls).toEqual([['a', 't1'], ['b', 'internal']]);
    expect(service.job(owner, ws)).toMatchObject({ running: false, done: 2, moved: 2, failed: 0 });
  });

  it('lehnt unbekannte Dateien und fehlendes Recht ab', async () => {
    const { service } = setup();
    await expect(service.move(owner, ws, { attachmentIds: ['1'], to: 't1' })).rejects.toThrow(NotFoundException);
    await expect(service.move(member, ws, { attachmentIds: ['1'], to: 't1' })).rejects.toThrow(ForbiddenException);
    await expect(service.destinations(member, ws)).rejects.toThrow(ForbiddenException);
  });
});
