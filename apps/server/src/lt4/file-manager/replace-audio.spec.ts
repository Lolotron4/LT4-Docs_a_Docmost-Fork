// LT4-Fork: Tests für das Ersetzen von Audiodateien im Datei-Manager.
jest.mock('ssh2-sftp-client', () => class {});
import { Readable } from 'stream';
import * as Y from 'yjs';
import * as roleStore from '../roles/role-store';
import { FileManagerService, freeName } from './file-manager.service';
import { updateFileNodes } from './file-node-attrs';

const id = '0193b1a4-1111-7000-8000-000000000001';
const user = { id: 'u1' } as any;
const workspace = { id: 'w1' } as any;

function setup(over: { row?: any; admin?: boolean; edit?: boolean; dbFails?: boolean; target?: string } = {}) {
  jest.spyOn(roleStore, 'hasPermission').mockReturnValue(false);
  const ability = { can: (action: string) => (action === 'manage' ? !!over.admin : over.edit !== false) };
  const attachmentService = {
    uploadToDrive: jest.fn(async (_p: string, s: Readable) => {
      for await (const _ of s);
    }),
  };
  const storage = { delete: jest.fn(async (_p: string) => undefined) };
  const audit = { log: jest.fn() };
  const repo = {
    updateAttachment: jest.fn(async (..._args: any[]) => {
      if (over.dbFails) throw new Error('db');
    }),
  };
  const collab = { handleYjsEvent: jest.fn(async (..._args: any[]) => 1) };
  const external = { moveToExternal: jest.fn().mockResolvedValue(true) };
  const service = new FileManagerService(
    {} as any, {} as any, {} as any, { createForUser: async () => ability } as any,
    attachmentService as any, storage as any, audit as any, repo as any, collab as any,
    external as any,
  );
  jest.spyOn(service as any, 'externalLocations').mockResolvedValue(
    new Map(over.target ? [[`w1/files/${id}/lied.wav`, { id: over.target, name: 'NC' }]] : []),
  );
  jest.spyOn(service, 'loadVisible').mockResolvedValue([
    {
      id, fileName: 'lied.wav', filePath: `w1/files/${id}/lied.wav`, fileSize: '1000', kind: 'audio', type: 'file',
      spaceId: 's1', pageId: 'p1', creatorId: 'u1', pageDeletedAt: null, ...over.row,
    } as any,
  ]);
  jest.spyOn(service as any, 'livePagesWith').mockResolvedValue(['p1', 'p2']);
  return { service, attachmentService, storage, repo, collab, audit, external };
}

const upload = (filename: string, data = 'abc') => ({ filename, file: Readable.from([Buffer.from(data)]) }) as any;

describe('Audiodatei ersetzen', () => {
  afterEach(() => jest.restoreAllMocks());

  it('speichert unter derselben ID, löscht das Original und aktualisiert die Seiten', async () => {
    const { service, storage, repo, collab, attachmentService } = setup();
    const res = await service.replaceAudio(user, workspace, id, upload('lied.mp3'));
    expect(res).toMatchObject({ id, fileName: 'lied.mp3', fileSize: 3, before: 1000, url: `/api/files/${id}/lied.mp3` });
    expect(attachmentService.uploadToDrive.mock.calls[0][0]).toBe(`w1/files/${id}/lied.mp3`);
    expect(repo.updateAttachment).toHaveBeenCalledWith(expect.objectContaining({ fileExt: '.mp3', mimeType: 'audio/mpeg' }), id);
    expect(storage.delete.mock.calls).toEqual([[`w1/files/${id}/lied.wav`]]);
    expect(collab.handleYjsEvent.mock.calls.map((c) => c[1])).toEqual(['page.p1', 'page.p2']);
  });

  it('lässt eine ausgelagerte Datei auf ihrem externen Speicher', async () => {
    const { service, external } = setup({ target: 't1' });
    await service.replaceAudio(user, workspace, id, upload('lied.mp3'));
    expect(external.moveToExternal).toHaveBeenCalledWith(`w1/files/${id}/lied.mp3`, 'w1', 't1');
    external.moveToExternal.mockRejectedValueOnce(new Error('weg'));
    expect((await service.replaceAudio(user, workspace, id, upload('lied.mp3'))).fileName).toBe('lied.mp3');
    const intern = setup();
    await intern.service.replaceAudio(user, workspace, id, upload('lied.mp3'));
    expect(intern.external.moveToExternal).not.toHaveBeenCalled();
  });

  it('überschreibt bei gleichem Namen nicht das Original', async () => {
    const { service, storage } = setup({ row: { fileName: 'lied.mp3', filePath: `w1/files/${id}/lied.mp3` } });
    expect((await service.replaceAudio(user, workspace, id, upload('lied.mp3'))).fileName).toBe('lied-2.mp3');
    expect(storage.delete.mock.calls).toEqual([[`w1/files/${id}/lied.mp3`]]);
  });

  it('behält das Original, wenn das Speichern scheitert oder nichts ankommt', async () => {
    const a = setup({ dbFails: true });
    await expect(a.service.replaceAudio(user, workspace, id, upload('lied.mp3'))).rejects.toThrow('db');
    expect(a.storage.delete.mock.calls).toEqual([[`w1/files/${id}/lied.mp3`]]);
    const b = setup();
    await expect(b.service.replaceAudio(user, workspace, id, upload('lied.mp3', ''))).rejects.toThrow();
    expect(b.storage.delete.mock.calls).toEqual([[`w1/files/${id}/lied.mp3`]]);
    expect(b.repo.updateAttachment).not.toHaveBeenCalled();
  });

  it.each([
    ['fremde Datei ohne Verwaltungsrecht', { row: { creatorId: 'u2' } }],
    ['eigene Datei ohne Schreibrecht', { edit: false }],
    ['kein Audio', { row: { kind: 'image' } }],
    ['Seite im Papierkorb', { admin: true, row: { pageDeletedAt: new Date() } }],
  ])('verbietet: %s', async (_name, over) => {
    const { service, attachmentService } = setup(over as any);
    await expect(service.replaceAudio(user, workspace, id, upload('lied.mp3'))).rejects.toThrow('Forbidden');
    expect(attachmentService.uploadToDrive).not.toHaveBeenCalled();
  });

  it('erlaubt Bereichs-Admins fremde Dateien, aber nur Audioformate', async () => {
    const { service } = setup({ admin: true, row: { creatorId: 'u2' } });
    await expect(service.replaceAudio(user, workspace, id, upload('lied.html'))).rejects.toThrow('Only MP3');
    await expect(service.replaceAudio(user, workspace, id, upload('lied.ogg'))).resolves.toMatchObject({ fileName: 'lied.ogg' });
  });

  it('freeName zählt weiter', () => {
    expect(freeName('a.mp3', '.mp3', ['a.wav'])).toBe('a.mp3');
    expect(freeName('a-2.mp3', '.mp3', ['a-2.mp3'])).toBe('a-3.mp3');
  });

  it('ändert in der Seite nur Knoten mit dieser Datei', () => {
    const doc = new Y.Doc();
    const root = doc.getXmlFragment('default');
    const player = new Y.XmlElement('musicPlayer');
    root.insert(0, [player]);
    const track = (attachmentId: string) => {
      const el = new Y.XmlElement('musicTrack');
      el.setAttribute('attachmentId', attachmentId);
      el.setAttribute('name', 'Mein Lied');
      el.setAttribute('fileName', 'lied.wav');
      return el;
    };
    player.insert(0, [track(id), track('andere')]);
    expect(updateFileNodes(root, { id, fileName: 'lied 1.mp3', mimeType: 'audio/mpeg', fileSize: 5 })).toBe(1);
    const [a, b] = player.toArray() as Y.XmlElement[];
    expect(a.getAttributes()).toMatchObject({ name: 'Mein Lied', fileName: 'lied 1.mp3', src: `/api/files/${id}/lied%201.mp3`, size: 5 });
    expect(b.getAttribute('fileName')).toBe('lied.wav');
  });
});
