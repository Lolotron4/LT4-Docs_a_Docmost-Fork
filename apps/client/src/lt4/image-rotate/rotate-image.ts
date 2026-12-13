// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Bilder um 90°-Schritte drehen. Wird auch von der Client-App importiert:
// hier nur relative Importe verwenden.

/** Dateiformate, die beim Drehen verlustfrei bzw. sinnvoll neu gespeichert werden können. */
const ROTATABLE: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  jfif: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  bmp: "image/png",
  avif: "image/png",
  heic: "image/jpeg",
  heif: "image/jpeg",
};

function extensionOf(name: string): string {
  const clean = decodeURIComponent((name || "").split(/[?#]/)[0]);
  const file = clean.split("/").pop() || "";
  const dot = file.lastIndexOf(".");
  return dot >= 0 ? file.slice(dot + 1).toLowerCase() : "";
}

/** Dateiname ohne Pfad und Endung, z. B. "foto" aus "/api/files/<id>/foto.jpg". */
export function baseNameOf(src: string): string {
  const clean = decodeURIComponent((src || "").split(/[?#]/)[0]);
  const file = clean.split("/").pop() || "bild";
  const dot = file.lastIndexOf(".");
  const base = dot > 0 ? file.slice(0, dot) : file;
  return base.replace(/-gedreht(-\d+)?$/, "") || "bild";
}

/**
 * Zielformat für das gedrehte Bild, oder null, wenn sich das Bild nicht drehen
 * lässt (GIF würde die Animation verlieren, SVG die Vektorgrafik).
 */
export function rotatedMimeType(src: string): string | null {
  const ext = extensionOf(src);
  if (ext === "gif" || ext === "svg") return null;
  return ROTATABLE[ext] ?? "image/png";
}

export function fileExtensionFor(mime: string): string {
  if (mime === "image/jpeg") return "jpg";
  if (mime === "image/webp") return "webp";
  return "png";
}

/** Normalisiert einen Winkel auf 0, 90, 180 oder 270. */
export function normalizeRotation(deg: number): number {
  const r = Math.round((Number(deg) || 0) / 90) * 90;
  return ((r % 360) + 360) % 360;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "use-credentials";
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Bild konnte nicht geladen werden"));
    img.src = url;
  });
}

export type RotatedImage = {
  blob: Blob;
  width: number;
  height: number;
};

/**
 * Lädt das Bild und zeichnet es um `rotation` Grad im Uhrzeigersinn gedreht neu.
 * Browser wenden dabei die EXIF-Ausrichtung an, das Ergebnis entspricht also dem,
 * was man auf der Seite sieht.
 */
export async function rotateImage(
  url: string,
  rotation: number,
  mime: string,
): Promise<RotatedImage> {
  const img = await loadImage(url);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (!w || !h) throw new Error("Bild hat keine Größe");

  const deg = normalizeRotation(rotation);
  const swap = deg === 90 || deg === 270;
  const canvas = document.createElement("canvas");
  canvas.width = swap ? h : w;
  canvas.height = swap ? w : h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas nicht verfügbar");

  if (mime === "image/jpeg") {
    // JPEG kennt keine Transparenz: weiß statt schwarz hinterlegen.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, mime, mime === "image/png" ? undefined : 0.92),
  );
  if (!blob) throw new Error("Bild konnte nicht erzeugt werden");
  return { blob, width: canvas.width, height: canvas.height };
}

/**
 * Neue Anzeigegröße nach einer Drehung um 90°/270°: das Bild bekommt die
 * bisherige Höhe als Breite (wie ein gedrehtes Foto), höchstens so breit wie
 * der verfügbare Platz.
 */
export function rotatedDisplaySize(
  shown: { width: number; height: number } | null,
  natural: { width: number; height: number },
  maxWidth: number | null,
): { width: number; height: number } | null {
  if (!shown || !shown.width || !shown.height) return null;
  const aspect = natural.width / natural.height;
  const turnedFromShown = Math.abs(shown.width / shown.height - aspect) > 0.01;
  let width = turnedFromShown ? shown.height : shown.width;
  if (maxWidth && maxWidth > 0) width = Math.min(width, maxWidth);
  width = Math.max(32, Math.round(width));
  return { width, height: Math.round(width / aspect) };
}
