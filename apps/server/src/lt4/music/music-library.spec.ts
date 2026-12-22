// LT4-Fork: Tests für "Gespeicherte Musik" (Rechte und Kopie auf die Zielseite).
jest.mock('ssh2-sftp-client', () => class {});
import { MusicLibraryService } from './music-library.service';
import * as roleStore from '../roles/role-store';

const user = { id: 'u1' } as any;
const workspace = { id: 'w1' } as any;
const row = {
  id: '0193b1a4-1111-7000-8000-000000000001',
  fileName: 'lied.mp3',
  fileExt: '.mp3',
  filePath: 'w1/files/0193b1a4-1111-7000-8000-000000000001/lied.mp3',
  fileSize: '1234',
  mimeType: 'audio/mpeg',
  kind: 'audio',
  type: 'file',
  status: 'used',
  creatorId: 'u2',
  pageId: 'quelle',
};

function setup(over: { row?: any; canEdit?: boolean; filesUse?: boolean; insertFails?: boolean } = {}) {
  jest.spyOn(roleStore, 'hasPermission').mockReturnValue(over.filesUse ?? true);
  const files = {
    list: jest.fn(async (..._args: any[]) => ({ total: 0, items: [] })),
    spacesWithKind: jest.fn(async (..._args: any[]) => []),
    loadVisible: jest.fn(async () => (over.row === null ? [] : [{ ...row, ...over.row }])),
  };
  const attachments = {
    insertAttachment: jest.fn(async (_a: any) => {
      if (over.insertFails) throw new Error('db');
    }),
  };
  const storage = { copy: jest.fn(async () => undefined), delete: jest.fn(async () => undefined) };
  const access = {
    validateCanEdit: jest.fn(async () => {
      if (over.canEdit === false) throw new Error('forbidden');
    }),
  };
  const pages = { findById: jest.fn(async () => ({ id: 'ziel', workspaceId: 'w1', spaceId: 's1' })) };
  const service = new MusicLibraryService(
    files as any, attachments as any, pages as any, access as any, storage as any, { log: jest.fn() } as any,
  );
  return { service, files, attachments, storage };
}

describe('Gespeicherte Musik', () => {
  afterEach(() => jest.restoreAllMocks());

  it('kopiert eine Datei von einer anderen Seite', async () => {
    const { service, attachments, storage } = setup();
    const res = await service.add(user, workspace, row.id, 'ziel');
    expect(res.attachmentId).not.toBe(row.id);
    expect(res).toMatchObject({ src: `/api/files/${res.attachmentId}/lied.mp3`, size: 1234, mime: 'audio/mpeg' });
    expect(storage.copy).toHaveBeenCalledWith(row.filePath, `w1/files/${res.attachmentId}/lied.mp3`);
    expect(attachments.insertAttachment.mock.calls[0][0]).toMatchObject({ id: res.attachmentId, pageId: 'ziel', spaceId: 's1', creatorId: 'u1' });
  });

  it('nutzt eine Datei derselben Seite ohne Kopie', async () => {
    const { service, storage } = setup({ row: { pageId: 'ziel' } });
    expect((await service.add(user, workspace, row.id, 'ziel')).attachmentId).toBe(row.id);
    expect(storage.copy).not.toHaveBeenCalled();
  });

  it.each([
    ['nicht sichtbar', { row: null }],
    ['keine Audiodatei', { row: { kind: 'pdf' } }],
    ['im Papierkorb', { row: { status: 'trash' } }],
    ['fremde Datei ohne Datei-Manager-Recht', { filesUse: false }],
    ['kein Schreibrecht auf der Zielseite', { canEdit: false }],
  ])('lehnt ab: %s', async (_name, over) => {
    const { service, storage } = setup(over as any);
    await expect(service.add(user, workspace, row.id, 'ziel')).rejects.toThrow();
    expect(storage.copy).not.toHaveBeenCalled();
  });

  it('räumt die Kopie weg, wenn das Speichern scheitert', async () => {
    const { service, storage } = setup({ insertFails: true });
    await expect(service.add(user, workspace, row.id, 'ziel')).rejects.toThrow('db');
    expect(storage.delete).toHaveBeenCalledTimes(1);
  });

  it('listet ohne Datei-Manager-Recht nur eigene Dateien', async () => {
    const { service, files } = setup({ filesUse: false });
    await service.list(user, workspace, {});
    expect(files.list.mock.calls[0][2]).toMatchObject({ kind: 'audio', hideTrash: true, mine: true });
  });

  it('gibt den Bereichsfilter weiter und beschränkt auch die Bereichsliste auf eigene Dateien', async () => {
    const { service, files } = setup({ filesUse: false });
    await service.list(user, workspace, { spaceId: 's2' });
    expect(files.list.mock.calls[0][2]).toMatchObject({ spaceId: 's2', mine: true });
    await service.spaces(user, workspace);
    expect(files.spacesWithKind).toHaveBeenCalledWith(user, workspace, 'audio', true, undefined);
  });

  it('bietet für Albumbilder nur Bildformate ohne SVG an', async () => {
    const { service, files } = setup();
    await service.list(user, workspace, { kind: 'image' });
    expect(files.list.mock.calls[0][2]).toMatchObject({ kind: 'image', sort: 'date', exts: expect.arrayContaining(['.png']) });
    expect(files.list.mock.calls[0][2].exts).not.toContain('.svg');
    const png = { kind: 'image', fileExt: '.PNG', fileName: 'cover.png' };
    await expect(setup({ row: png }).service.add(user, workspace, row.id, 'ziel')).resolves.toBeTruthy();
    await expect(setup({ row: { ...png, fileExt: '.svg' } }).service.add(user, workspace, row.id, 'ziel')).rejects.toThrow();
  });

  it('kopiert das Titelbild der eigenen Seite, weil es beim Wechsel gelöscht wird', async () => {
    const { service, storage } = setup({ row: { kind: 'image', fileExt: '.png', type: 'page-cover', pageId: 'ziel' } });
    expect((await service.add(user, workspace, row.id, 'ziel')).attachmentId).not.toBe(row.id);
    expect(storage.copy).toHaveBeenCalled();
  });
});
