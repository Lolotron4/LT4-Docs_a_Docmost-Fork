// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Baut aus einem PNG eine kleine Farbschrift mit genau einem Zeichen (Tabelle
// "sbix"). So lässt sich ein eigenes Emoji überall als Text verwenden, auch im
// Seitenbaum, in Titeln und im Chat, ohne jede Ausgabestelle anzupassen.

/** Kantenlänge der Bilder, quadratisch */
export const EMOJI_SIZE = 128;
export const EMOJI_MAX_BYTES = 100 * 1024;
/** Zeichenbereich der eigenen Emojis (privater Unicode-Bereich, Ebene 15) */
export const EMOJI_FIRST = 0xf8000;
export const EMOJI_LAST = 0xffffd;

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** Nur was für das Bild nötig ist: kein APNG, keine eingebetteten Texte */
const PNG_CHUNKS = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'sRGB', 'gAMA', 'cHRM', 'sBIT', 'pHYs', 'bKGD']);

/** Prüft Aufbau und Größe und lässt überflüssige Blöcke weg; null = ungültig. */
export function cleanPng(data: Buffer): Buffer | null {
  if (data.length > EMOJI_MAX_BYTES || !data.subarray(0, 8).equals(PNG_SIGNATURE)) return null;
  const parts: Uint8Array[] = [PNG_SIGNATURE];
  let at = 8;
  let first = true;
  let hasData = false;
  while (at + 12 <= data.length) {
    const length = data.readUInt32BE(at);
    const end = at + 12 + length;
    if (end > data.length) return null;
    const type = data.toString('latin1', at + 4, at + 8);
    if (first) {
      if (type !== 'IHDR' || length !== 13) return null;
      if (data.readUInt32BE(at + 8) !== EMOJI_SIZE || data.readUInt32BE(at + 12) !== EMOJI_SIZE) return null;
      first = false;
    }
    if (type === 'IDAT') hasData = true;
    if (PNG_CHUNKS.has(type)) parts.push(data.subarray(at, end));
    if (type === 'IEND') return hasData ? Buffer.concat(parts) : null;
    at = end;
  }
  return null;
}

const UPEM = 1000;
const ADVANCE = 1240;
const ART = 1120;
const TOP = 930;
const BOTTOM = TOP - ART;

const u16 = (...v: number[]) => {
  const b = Buffer.alloc(v.length * 2);
  v.forEach((n, i) => b.writeUInt16BE(n & 0xffff, i * 2));
  return b;
};
const u32 = (...v: number[]) => {
  const b = Buffer.alloc(v.length * 4);
  v.forEach((n, i) => b.writeUInt32BE(n >>> 0, i * 4));
  return b;
};

function checksum(table: Buffer): number {
  const padded = Buffer.concat([table, Buffer.alloc((4 - (table.length % 4)) % 4)]);
  let sum = 0;
  for (let i = 0; i < padded.length; i += 4) sum = (sum + padded.readUInt32BE(i)) >>> 0;
  return sum;
}

function nameTable(): Buffer {
  const names: [number, string][] = [
    [1, 'LT4 Emoji'],
    [2, 'Regular'],
    [4, 'LT4 Emoji'],
    [6, 'LT4Emoji'],
  ];
  const texts = names.map(([, s]) => Buffer.from(s, 'utf16le').swap16());
  let offset = 0;
  const records = names.map(([id], i) => {
    const r = u16(3, 1, 0x409, id, texts[i].length, offset);
    offset += texts[i].length;
    return r;
  });
  return Buffer.concat([u16(0, names.length, 6 + names.length * 12), ...records, ...texts]);
}

/** TrueType-Schrift: Zeichen `code` zeigt das (geprüfte) PNG. */
export function buildEmojiFont(png: Buffer, code: number): Buffer {
  // Unsichtbarer Umriss (Fläche null), legt nur die Ausmaße des Bildes fest
  const left = (ADVANCE - ART) / 2;
  const glyph = Buffer.concat([
    u16(1, left, BOTTOM, left + ART, TOP), // eine Kontur, Ausmaße
    u16(1, 0), // letzter Punkt, keine Anweisungen
    Buffer.from([0x01, 0x01]), // beide Punkte auf der Linie, 16-Bit-Abstände
    u16(left, ART, BOTTOM, ART),
  ]);
  const glyf = Buffer.concat([glyph, Buffer.alloc((4 - (glyph.length % 4)) % 4)]);

  // sbix: ein Satz Bilder, Zeichen 0 leer, Zeichen 1 = PNG
  const ppem = Math.round((EMOJI_SIZE * UPEM) / ART);
  const header = 4 + 3 * 4;
  const bitmap = Buffer.concat([
    u16(0, 0), // Versatz zählt ab der linken unteren Ecke des Umrisses
    Buffer.from('png '),
    png,
  ]);
  const strike = Buffer.concat([u16(ppem, 72), u32(header, header, header + bitmap.length), bitmap]);

  const tables: Record<string, Buffer> = {
    'OS/2': Buffer.concat([
      u16(4, ADVANCE, 400, 5, 0),
      u16(650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0),
      Buffer.alloc(10),
      u32(0, 0x02000000, 0, 0), // Bit 57: Zeichen außerhalb der Ebene 0
      Buffer.from('LT4 '),
      u16(0x40, 0xffff, 0xffff, 950, -250, 0, 950, 250),
      u32(0, 0),
      u16(500, 700, 0, 32, 1),
    ]),
    cmap: Buffer.concat([u16(0, 1, 3, 10), u32(12), u16(12, 0), u32(28, 0, 1, code, code, 1)]),
    glyf,
    head: Buffer.concat([
      u32(0x00010000, 0x00010000, 0, 0x5f0f3cf5),
      u16(0x000b, UPEM),
      Buffer.alloc(16),
      u16(0, BOTTOM, left + ART, TOP, 0, 8, 2, 1, 0),
    ]),
    hhea: Buffer.concat([
      u32(0x00010000),
      u16(950, -250, 0, ADVANCE, 0, ADVANCE - left - ART, left + ART, 1, 0, 0, 0, 0, 0, 0, 0, 2),
    ]),
    hmtx: u16(ADVANCE, 0, ADVANCE, left),
    loca: u32(0, 0, glyf.length),
    maxp: Buffer.concat([u32(0x00010000), u16(2, 2, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0)]),
    name: nameTable(),
    post: Buffer.concat([u32(0x00030000, 0), u16(-100, 50), u32(0, 0, 0, 0, 0)]),
    sbix: Buffer.concat([u16(1, 1), u32(1, 12), strike]),
  };

  const tags = Object.keys(tables).sort();
  const power = Math.floor(Math.log2(tags.length));
  const range = 2 ** power * 16;
  const directory = [u32(0x00010000), u16(tags.length, range, power, tags.length * 16 - range)];
  const body: Buffer[] = [];
  let offset = 12 + tags.length * 16;
  let headAt = 0;
  for (const tag of tags) {
    const table = tables[tag];
    if (tag === 'head') headAt = offset;
    directory.push(Buffer.from(tag), u32(checksum(table), offset, table.length));
    const padding = (4 - (table.length % 4)) % 4;
    body.push(table, Buffer.alloc(padding));
    offset += table.length + padding;
  }
  const font = Buffer.concat([...directory, ...body]);
  font.writeUInt32BE((0xb1b0afba - checksum(font)) >>> 0, headAt + 8);
  return font;
}
