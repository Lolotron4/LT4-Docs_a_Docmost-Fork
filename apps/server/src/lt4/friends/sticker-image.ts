// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Liest Art und Größe eines Sticker-Bildes aus dem Dateikopf. Dem Browser wird
// dabei nicht geglaubt: Was kein PNG, GIF oder WebP ist, wird abgelehnt.

export const STICKER_MAX_BYTES = 1024 * 1024;
/** Standbilder verkleinert der Browser auf 320, Animationen bleiben, wie sie sind */
export const STICKER_MAX_EDGE = 1024;

export interface StickerImage {
  mime: 'image/png' | 'image/gif' | 'image/webp';
  width: number;
  height: number;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readHeader(d: Buffer): StickerImage | null {
  if (d.length < 30) return null;
  const tag = (at: number, n = 4) => d.toString('latin1', at, at + n);
  if (d.subarray(0, 8).equals(PNG_SIGNATURE)) {
    if (tag(12) !== 'IHDR') return null;
    return { mime: 'image/png', width: d.readUInt32BE(16), height: d.readUInt32BE(20) };
  }
  if (tag(0, 6) === 'GIF89a' || tag(0, 6) === 'GIF87a') {
    return { mime: 'image/gif', width: d.readUInt16LE(6), height: d.readUInt16LE(8) };
  }
  if (tag(0) === 'RIFF' && tag(8) === 'WEBP') {
    const mime = 'image/webp';
    switch (tag(12)) {
      case 'VP8X':
        return { mime, width: d.readUIntLE(24, 3) + 1, height: d.readUIntLE(27, 3) + 1 };
      case 'VP8L': {
        if (d[20] !== 0x2f) return null;
        const bits = d.readUInt32LE(21);
        return { mime, width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
      }
      case 'VP8 ':
        return { mime, width: d.readUInt16LE(26) & 0x3fff, height: d.readUInt16LE(28) & 0x3fff };
    }
  }
  return null;
}

/** null = kein lesbares Bild oder zu groß */
export function readStickerImage(data: Buffer): StickerImage | null {
  if (data.length > STICKER_MAX_BYTES) return null;
  const img = readHeader(data);
  if (!img || !img.width || !img.height) return null;
  if (Math.max(img.width, img.height) > STICKER_MAX_EDGE) return null;
  return img;
}
