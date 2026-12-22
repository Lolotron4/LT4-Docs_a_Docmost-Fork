// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Dateien umwandeln: Dateiarten erkennen, mögliche Ziele, Dateinamen.
// Keine Abhängigkeiten zu "@/": wird auch von Tests und später der Client-App genutzt.

export type SourceKind = "pdf" | "word" | "office" | "image" | "audio" | "other";

/** Ziele der Umwandlung. */
export type ConvertTarget = "pdf-to-word" | "pdf-to-images" | "word-to-pdf" | "images-to-pdf" | "audio-convert";

export interface ConvertResultFile {
  name: string;
  mime: string;
  blob: Blob;
}

export const MIME = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  png: "image/png",
  jpeg: "image/jpeg",
  zip: "application/zip",
} as const;

const IMAGE_EXT = ["png", "jpg", "jpeg", "jfif", "webp", "gif", "bmp", "svg", "avif", "ico", "heic", "heif"];
const AUDIO_EXT = ["mp3", "wav", "ogg", "oga", "opus", "m4a", "m4b", "aac", "flac", "aif", "aiff", "weba"];
/** Formate, die nur mit dem Office-Dienst (LibreOffice) in PDF umgewandelt werden. */
export const OFFICE_EXT = ["doc", "odt", "rtf", "txt", "pptx", "ppt", "odp", "xlsx", "xls", "ods", "csv"];

export function extensionOf(name: string): string {
  const clean = (name || "").split(/[?#]/)[0];
  const file = clean.split("/").pop() || "";
  const dot = file.lastIndexOf(".");
  return dot > 0 ? file.slice(dot + 1).toLowerCase() : "";
}

/** Dateiname ohne Endung, z. B. "Arbeitsblatt" aus "Arbeitsblatt.pdf". */
export function baseName(name: string): string {
  let file = (name || "").split(/[?#]/)[0].split("/").pop() || "";
  try {
    file = decodeURIComponent(file);
  } catch {
    // Name war nicht kodiert
  }
  const dot = file.lastIndexOf(".");
  const base = (dot > 0 ? file.slice(0, dot) : file).trim();
  return base || "datei";
}

export function sourceKind(name: string, mime?: string | null): SourceKind {
  const m = (mime || "").toLowerCase();
  const ext = extensionOf(name);
  if (m === MIME.pdf || ext === "pdf") return "pdf";
  if (m === MIME.docx || ext === "docx") return "word";
  if (m.startsWith("image/") || IMAGE_EXT.includes(ext)) return "image";
  if (m.startsWith("audio/") || AUDIO_EXT.includes(ext)) return "audio";
  if (OFFICE_EXT.includes(ext)) return "office";
  return "other";
}

/**
 * Welche Umwandlungen für die gewählten Dateien möglich sind.
 * officeAvailable: der Server hat einen Office-Dienst (LibreOffice) eingerichtet.
 */
export function possibleTargets(kinds: SourceKind[], officeAvailable: boolean): ConvertTarget[] {
  if (!kinds.length) return [];
  const all = (k: SourceKind) => kinds.every((x) => x === k);
  if (all("image")) return ["images-to-pdf"];
  if (all("audio")) return ["audio-convert"];
  if (all("pdf")) return ["pdf-to-word", "pdf-to-images"];
  if (kinds.every((k) => k === "word" || (officeAvailable && k === "office"))) return ["word-to-pdf"];
  return [];
}

/** Bildschirm-Pixel pro PDF-Punkt für eine Auflösung in dpi (PDF: 72 Punkte pro Zoll). */
export function dpiScale(dpi: number): number {
  return Math.max(0.25, Math.min(dpi, 600)) / 72;
}

/**
 * Seitenauswahl wie "1-3, 5, 8-" in 1-basierte Seitennummern umwandeln.
 * Leer = alle Seiten. Ungültige Teile werden übersprungen.
 */
export function parsePageRange(input: string, pageCount: number): number[] {
  const text = (input || "").trim();
  if (!text) return Array.from({ length: pageCount }, (_, i) => i + 1);
  const pages = new Set<number>();
  for (const part of text.split(/[,;\s]+/)) {
    if (!part) continue;
    const m = /^(\d*)\s*[-–]\s*(\d*)$/.exec(part);
    if (m) {
      const from = m[1] ? parseInt(m[1], 10) : 1;
      const to = m[2] ? parseInt(m[2], 10) : pageCount;
      for (let p = Math.max(1, from); p <= Math.min(pageCount, to); p++) pages.add(p);
    } else if (/^\d+$/.test(part)) {
      const p = parseInt(part, 10);
      if (p >= 1 && p <= pageCount) pages.add(p);
    }
  }
  return [...pages].sort((a, b) => a - b);
}

/** Seitennummer mit führenden Nullen, damit die Bilder richtig sortiert werden. */
export function pageFileName(base: string, page: number, pageCount: number, ext: string): string {
  const width = String(pageCount).length;
  return `${base}-seite-${String(page).padStart(Math.max(2, width), "0")}.${ext}`;
}

/** Papierformate in PDF-Punkten (1/72 Zoll). */
export const PAPER: Record<string, [number, number]> = {
  a4: [595.28, 841.89],
  a5: [419.53, 595.28],
  letter: [612, 792],
};

export type PaperSize = "a4" | "a5" | "letter" | "image";
export type Orientation = "auto" | "portrait" | "landscape";
export type MarginSize = "none" | "small" | "normal";

export const MARGIN_PT: Record<MarginSize, number> = { none: 0, small: 18, normal: 36 };

/**
 * Seitengröße und Lage eines Bildes auf einer PDF-Seite.
 * Das Bild wird eingepasst (nie vergrößert über die eigene Größe bei 96 dpi hinaus
 * bei "image"), mittig gesetzt und nicht verzerrt.
 */
export function layoutImagePage(
  imgW: number,
  imgH: number,
  paper: PaperSize,
  orientation: Orientation,
  margin: MarginSize,
): { pageW: number; pageH: number; x: number; y: number; w: number; h: number } {
  const m = MARGIN_PT[margin] ?? 0;
  if (paper === "image") {
    // Bildgröße bei 96 dpi in Punkte umrechnen
    const w = (imgW * 72) / 96;
    const h = (imgH * 72) / 96;
    return { pageW: w + 2 * m, pageH: h + 2 * m, x: m, y: m, w, h };
  }
  let [pw, ph] = PAPER[paper] ?? PAPER.a4;
  const landscape = orientation === "landscape" || (orientation === "auto" && imgW > imgH);
  if (landscape) [pw, ph] = [ph, pw];
  const boxW = Math.max(1, pw - 2 * m);
  const boxH = Math.max(1, ph - 2 * m);
  const scale = Math.min(boxW / imgW, boxH / imgH);
  const w = imgW * scale;
  const h = imgH * scale;
  return { pageW: pw, pageH: ph, x: (pw - w) / 2, y: (ph - h) / 2, w, h };
}
