// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { readStickerImage, STICKER_MAX_BYTES } from './sticker-image';

const png = (w: number, h: number) => {
  const b = Buffer.alloc(40);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'latin1');
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
};
const webp = (type: string, fill: (b: Buffer) => void) => {
  const b = Buffer.alloc(40);
  b.write('RIFF', 0, 'latin1');
  b.write('WEBP' + type, 8, 'latin1');
  fill(b);
  return b;
};

describe('readStickerImage', () => {
  it('liest PNG, GIF und alle WebP-Arten', () => {
    expect(readStickerImage(png(320, 200))).toEqual({ mime: 'image/png', width: 320, height: 200 });
    const gif = Buffer.alloc(40);
    gif.write('GIF89a', 0, 'latin1');
    gif.writeUInt16LE(120, 6);
    gif.writeUInt16LE(90, 8);
    expect(readStickerImage(gif)).toEqual({ mime: 'image/gif', width: 120, height: 90 });
    const size = { mime: 'image/webp', width: 320, height: 200 };
    expect(readStickerImage(webp('VP8X', (b) => {
      b.writeUIntLE(319, 24, 3);
      b.writeUIntLE(199, 27, 3);
    }))).toEqual(size);
    expect(readStickerImage(webp('VP8L', (b) => {
      b[20] = 0x2f;
      b.writeUInt32LE(319 | (199 << 14), 21);
    }))).toEqual(size);
    expect(readStickerImage(webp('VP8 ', (b) => {
      b.writeUInt16LE(320, 26);
      b.writeUInt16LE(200, 28);
    }))).toEqual(size);
  });

  it('lehnt alles andere ab', () => {
    expect(readStickerImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="x()"/>'))).toBeNull();
    expect(readStickerImage(Buffer.from('GIF89a'))).toBeNull();
    expect(readStickerImage(png(0, 10))).toBeNull();
    expect(readStickerImage(png(2000, 10))).toBeNull();
    expect(readStickerImage(Buffer.concat([png(10, 10), Buffer.alloc(STICKER_MAX_BYTES)]))).toBeNull();
  });
});
