// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Bildgröße aus dem Dateikopf lesen (PNG, JPEG, GIF, WebP, BMP, SVG), damit
// ein Platzhalter später genau so groß ist wie das Bild.

export interface Size {
  width: number;
  height: number;
}

export function imageSize(buf: Buffer): Size | null {
  try {
    if (buf.length < 24) return null;
    // PNG
    if (buf.readUInt32BE(0) === 0x89504e47) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    // GIF
    if (buf.toString('ascii', 0, 3) === 'GIF') {
      return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
    }
    // BMP
    if (buf.toString('ascii', 0, 2) === 'BM' && buf.length >= 26) {
      return { width: Math.abs(buf.readInt32LE(18)), height: Math.abs(buf.readInt32LE(22)) };
    }
    // WebP
    if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
      const chunk = buf.toString('ascii', 12, 16);
      if (chunk === 'VP8X') {
        return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
      }
      if (chunk === 'VP8L') {
        const b = buf.readUInt32LE(21);
        return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
      }
      if (chunk === 'VP8 ') {
        return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
      }
    }
    // JPEG: SOFn-Segment suchen
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xff) {
          i++;
          continue;
        }
        const marker = buf[i + 1];
        if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
          i += 2;
          continue;
        }
        const len = buf.readUInt16BE(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        }
        i += 2 + len;
      }
      return null;
    }
    // SVG: width/height oder viewBox
    const head = buf.toString('utf8', 0, Math.min(buf.length, 4096));
    if (/<svg[\s>]/i.test(head)) {
      const tag = head.slice(head.search(/<svg[\s>]/i));
      const num = (attr: string) => {
        const m = tag.match(new RegExp(`\\s${attr}\\s*=\\s*["']\\s*([\\d.]+)(px)?\\s*["']`, 'i'));
        return m ? parseFloat(m[1]) : NaN;
      };
      let width = num('width');
      let height = num('height');
      if (!(width > 0 && height > 0)) {
        const vb = tag.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
        if (vb) {
          width = parseFloat(vb[1]);
          height = parseFloat(vb[2]);
        }
      }
      if (width > 0 && height > 0) return { width: Math.round(width), height: Math.round(height) };
    }
  } catch {
    /* kaputter Kopf */
  }
  return null;
}
