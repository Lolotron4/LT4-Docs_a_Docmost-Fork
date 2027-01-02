// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { gameIconsToEmoji, gameIconsToText } from '@docmost/editor-ext';
import { buildEmojiFont, cleanPng, EMOJI_FIRST, EMOJI_SIZE } from './emoji-font';

const chunk = (type: string, data: Buffer) => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  return Buffer.concat([length, Buffer.from(type), data, Buffer.alloc(4)]);
};
const ihdr = (w: number, h: number) => {
  const b = Buffer.alloc(13);
  b.writeUInt32BE(w, 0);
  b.writeUInt32BE(h, 4);
  b.set([8, 6], 8);
  return chunk('IHDR', b);
};
const SIGNATURE = Buffer.from('89504e470d0a1a0a', 'hex');
const png = (...chunks: Buffer[]) => Buffer.concat([SIGNATURE, ...chunks]);
const IDAT = chunk('IDAT', Buffer.from([1, 2, 3]));
const IEND = chunk('IEND', Buffer.alloc(0));
const good = png(ihdr(EMOJI_SIZE, EMOJI_SIZE), IDAT, IEND);

describe('Eigene Emojis', () => {
  it('nimmt nur vollständige PNGs in der richtigen Größe', () => {
    expect(cleanPng(good)?.equals(good)).toBe(true);
    expect(cleanPng(png(ihdr(64, 64), IDAT, IEND))).toBeNull();
    expect(cleanPng(png(ihdr(EMOJI_SIZE, EMOJI_SIZE), IEND))).toBeNull();
    expect(cleanPng(good.subarray(0, good.length - 12))).toBeNull();
    expect(cleanPng(Buffer.from('<svg onload="alert(1)"/>'))).toBeNull();
    expect(cleanPng(Buffer.alloc(0))).toBeNull();
  });

  it('lässt Texte, Animationen und Angehängtes weg', () => {
    const dirty = Buffer.concat([
      png(ihdr(EMOJI_SIZE, EMOJI_SIZE), chunk('tEXt', Buffer.from('geheim')), chunk('acTL', Buffer.alloc(8)), IDAT, IEND),
      Buffer.from('<script>'),
    ]);
    expect(cleanPng(dirty)?.equals(good)).toBe(true);
  });

  it('baut eine Schrift mit gültiger Prüfsumme', () => {
    const font = buildEmojiFont(good, EMOJI_FIRST + 5);
    expect(font.length % 4).toBe(0);
    let sum = 0;
    for (let i = 0; i < font.length; i += 4) sum = (sum + font.readUInt32BE(i)) >>> 0;
    expect(sum).toBe(0xb1b0afba);
    expect(font.includes(good)).toBe(true);
  });

  it('ersetzt Zeichen außerhalb von LT4-Docs', () => {
    const text = `Hallo ${String.fromCodePoint(EMOJI_FIRST + 1)}`;
    expect(gameIconsToText(text, new Map([[EMOJI_FIRST + 1, 'logo']]))).toBe('Hallo :logo:');
    expect(gameIconsToText(text)).toBe('Hallo 🙂');
    expect(gameIconsToEmoji(text)).toBe('Hallo 🙂');
  });
});
