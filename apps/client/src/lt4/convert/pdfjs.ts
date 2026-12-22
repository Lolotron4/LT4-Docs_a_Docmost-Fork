// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// pdf.js erst bei Bedarf laden (eigener Chunk) und mit eigenem Worker starten.
import type { PDFDocumentProxy } from "pdfjs-dist";

declare const __LT4_PDFJS_ASSETS__: string | undefined;

let loader: Promise<typeof import("pdfjs-dist")> | null = null;

async function loadPdfjs() {
  if (!loader) {
    loader = (async () => {
      const pdfjs = await import("pdfjs-dist");
      const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      return pdfjs;
    })().catch((err) => {
      loader = null;
      throw err;
    });
  }
  return loader;
}

/** pdf.js-Modul (z. B. für OPS) */
export function getPdfjs() {
  return loadPdfjs();
}

function assetBase(): string | null {
  return typeof __LT4_PDFJS_ASSETS__ !== "undefined" ? __LT4_PDFJS_ASSETS__ : null;
}

/** PDF öffnen. Passwortgeschützte PDFs werfen einen Fehler mit name "PasswordException". */
export async function openPdf(data: ArrayBuffer | Uint8Array, password?: string): Promise<PDFDocumentProxy> {
  const pdfjs = await loadPdfjs();
  const base = assetBase();
  const task = pdfjs.getDocument({
    // pdf.js übernimmt den Puffer; Kopie, damit der Aufrufer ihn weiter nutzen kann
    data: data instanceof Uint8Array ? data.slice() : new Uint8Array(data.slice(0)),
    password,
    // echte Schriftnamen (z. B. "Arial,Bold") für fett/kursiv/Schriftart bei PDF -> Word
    fontExtraProperties: true,
    ...(base
      ? {
          cMapUrl: `${base}cmaps/`,
          cMapPacked: true,
          standardFontDataUrl: `${base}standard_fonts/`,
          wasmUrl: `${base}wasm/`,
        }
      : {}),
  });
  return task.promise;
}

/** Seite in ein Canvas zeichnen (weißer Hintergrund, für JPEG wichtig). */
export async function renderPage(
  doc: PDFDocumentProxy,
  pageNumber: number,
  scale: number,
): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  // Sehr große Seiten begrenzen, sonst scheitert das Canvas (Browser-Grenze ~16k px / 268 MP)
  const maxSide = 12000;
  const maxArea = 120_000_000;
  let factor = 1;
  if (viewport.width > maxSide || viewport.height > maxSide) {
    factor = Math.min(maxSide / viewport.width, maxSide / viewport.height);
  }
  if (viewport.width * viewport.height * factor * factor > maxArea) {
    factor = Math.sqrt(maxArea / (viewport.width * viewport.height));
  }
  const vp = factor < 1 ? page.getViewport({ scale: scale * factor }) : viewport;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(vp.width));
  canvas.height = Math.max(1, Math.floor(vp.height));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not available");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
  page.cleanup();
  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Image could not be created"))),
      mime,
      quality,
    );
  });
}

export function releaseCanvas(canvas: HTMLCanvasElement) {
  // Speicher sofort freigeben (Safari/iOS behält Canvas-Speicher sonst lange)
  canvas.width = 0;
  canvas.height = 0;
}
