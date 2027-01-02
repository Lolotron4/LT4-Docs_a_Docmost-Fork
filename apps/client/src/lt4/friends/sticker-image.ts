// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Bilder für Sticker vorbereiten: Standbilder werden verkleinert, Animationen
// gehen unverändert hoch (ein Canvas könnte nur das erste Bild behalten).

/** Längste Kante in Pixeln, wie bei Discord */
export const STICKER_SIZE = 320;
export const STICKER_MAX_BYTES = 1024 * 1024;

const ascii = (d: Uint8Array, at: number, n: number) => String.fromCharCode(...d.subarray(at, at + n));

/** Mehr als ein Bild? Kennt GIF, WebP und APNG. */
export function isAnimated(d: Uint8Array): boolean {
  const view = new DataView(d.buffer, d.byteOffset, d.byteLength);
  if (ascii(d, 0, 4) === "RIFF" && ascii(d, 8, 8) === "WEBPVP8X") return (d[20] & 0x02) !== 0;
  if (ascii(d, 1, 3) === "PNG") {
    for (let at = 8; at + 12 <= d.length; at += 12 + view.getUint32(at)) {
      const type = ascii(d, at + 4, 4);
      if (type === "acTL") return true;
      if (type === "IDAT") return false;
    }
    return false;
  }
  if (ascii(d, 0, 4) !== "GIF8") return false;
  const table = (flags: number) => (flags & 0x80 ? 3 << ((flags & 7) + 1) : 0);
  let at = 13 + table(d[10]);
  let frames = 0;
  while (at < d.length) {
    if (d[at] === 0x21) at += 2;
    else if (d[at] === 0x2c) {
      if (++frames > 1) return true;
      at += 11 + table(d[at + 9]);
    } else return false;
    // Datenblöcke: Länge, Inhalt, ... bis Länge 0
    while (d[at]) at += d[at] + 1;
    at++;
  }
  return false;
}

/** Dateiname ohne Endung, Trennzeichen als Leerzeichen */
export function stickerNameFrom(fileName: string, max: number): string {
  const name = fileName
    .replace(/\.[^.]+$/, "")
    .normalize("NFC")
    .replace(/[_\s]+/g, " ")
    .trim();
  return [...name].slice(0, max).join("").trim() || "Sticker";
}

export async function toStickerImage(file: Blob): Promise<Blob> {
  if (isAnimated(new Uint8Array(await file.arrayBuffer()))) {
    if (file.size > STICKER_MAX_BYTES) throw new Error("Animated stickers can have at most 1 MB.");
    return file;
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {
      throw new Error("The picture could not be read.");
    });
    // SVG ohne feste Größe meldet 0
    const w = img.naturalWidth || STICKER_SIZE;
    const h = img.naturalHeight || STICKER_SIZE;
    const k = Math.min(file.type === "image/svg+xml" ? Infinity : 1, STICKER_SIZE / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * k));
    canvas.height = Math.max(1, Math.round(h * k));
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    // Safari kann kein WebP schreiben und liefert dann von selbst PNG
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.92));
    if (!blob) throw new Error("The picture could not be read.");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
