// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { imageSize } from './image-size';
import { placeholderSvg } from './placeholder';
import { areaOf, backupKey, kindOf, readFolderRules, readSettings, remoteKey } from './storage-settings';
import { dropboxArg } from './providers/dropbox';
import { joinKey } from './providers/types';
import { resolveMountDir } from './providers/local';

describe('Externer Speicher', () => {
  it('liest Bildgrößen aus PNG, GIF und SVG', () => {
    const png = Buffer.alloc(24);
    png.writeUInt32BE(0x89504e47, 0);
    png.writeUInt32BE(480, 16);
    png.writeUInt32BE(270, 20);
    expect(imageSize(png)).toEqual({ width: 480, height: 270 });
    const gif = Buffer.alloc(24);
    gif.write('GIF89a', 0, 'ascii');
    gif.writeUInt16LE(32, 6);
    gif.writeUInt16LE(16, 8);
    expect(imageSize(gif)).toEqual({ width: 32, height: 16 });
    expect(imageSize(Buffer.from('<svg xmlns="x" viewBox="0 0 120 80"></svg>   '))).toEqual({ width: 120, height: 80 });
    expect(imageSize(Buffer.from('kein bild, nur text hier drin'))).toBeNull();
  });

  it('baut Platzhalter in Originalgröße und maskiert Namen', () => {
    const svg = placeholderSvg({ width: 300, height: 200, fileName: '<b>.png', targetName: 'NC' });
    expect(svg).toContain('width="300" height="200"');
    expect(svg).toContain('&lt;b&gt;.png');
  });

  it('ordnet Pfade und Dateiarten zu', () => {
    const ws = '01a2812d-aea8-7554-8350-30fc1f33775a';
    expect(areaOf(`${ws}/files/x/a.png`)).toEqual({ workspaceId: ws, area: 'pages' });
    expect(areaOf(`${ws}/lt4-chat/c/a.ogg`)).toEqual({ workspaceId: ws, area: 'chat' });
    expect(areaOf(`${ws}/avatars/a.png`)).toBeNull();
    expect(kindOf('Film.MP4')).toBe('video');
    expect(kindOf('x', 'application/pdf')).toBe('pdf');
    expect(kindOf('a.docx')).toBe('other');
  });

  it('liest Regeln robust', () => {
    expect(readSettings(undefined).autoTargetId).toBeNull();
    expect(readSettings({ autoKinds: ['image', 'quatsch'], autoMinSizeMb: -3 })).toMatchObject({
      autoKinds: ['image'],
      autoMinSizeMb: 0,
    });
  });

  it('schützt Pfade', () => {
    expect(joinKey('LT4-Docs/', '/ws/files/a.png')).toBe('LT4-Docs/ws/files/a.png');
    expect(() => joinKey('', 'a/../../etc')).toThrow();
    process.env.LT4_EXTERNAL_MOUNT_ROOT = '/mnt/external';
    expect(resolveMountDir('proton')).toBe('/mnt/external/proton');
    expect(() => resolveMountDir('../etc')).toThrow();
  });

  it('kodiert Dropbox-Argumente als ASCII', () => {
    expect(dropboxArg({ path: '/Übung.pdf' })).toBe('{"path":"/\\u00dcbung.pdf"}');
  });

  it('legt Dateien in die eigenen Ordner des Ziels', () => {
    const ws = '11111111-2222-3333-4444-555555555555';
    const cfg = {
      folders: readFolderRules([
        { path: '/Seiten/Bilder/', contents: ['image', 'video'] },
        { path: 'Musik', contents: ['audio'] },
        { path: 'Chats\\Dateien', contents: ['chat', 'unbekannt'] },
      ]),
    };
    expect(cfg.folders[2]).toEqual({ path: 'Chats/Dateien', contents: ['chat'] });
    expect(remoteKey(cfg, `${ws}/files/a1/bild.png`)).toBe('Seiten/Bilder/a1/bild.png');
    expect(remoteKey(cfg, `${ws}/files/a2/lied.mp3`)).toBe('Musik/a2/lied.mp3');
    expect(remoteKey(cfg, `${ws}/files/a3/doc.pdf`)).toBe('Pages/a3/doc.pdf');
    expect(remoteKey(cfg, `${ws}/lt4-chat/c1/f.bin`)).toBe('Chats/Dateien/c1/f.bin');
    expect(backupKey(cfg, 'x.tar.gz')).toBe('Backups/x.tar.gz');
    expect(remoteKey({}, `${ws}/files/a2/lied.mp3`)).toBe('Music/a2/lied.mp3');
    expect(() => readFolderRules([{ path: '../raus', contents: [] }])).toThrow();
    expect(() => readFolderRules([{ path: '  ', contents: [] }])).toThrow();
  });
});
