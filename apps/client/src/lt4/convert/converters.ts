// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Die eigentlichen Umwandlungen. Laufen komplett im Browser, die Dateien
// verlassen das Gerät nicht (außer Word -> PDF über den optionalen Office-Dienst).
import {
  baseName,
  ConvertResultFile,
  dpiScale,
  layoutImagePage,
  MarginSize,
  MIME,
  Orientation,
  pageFileName,
  PaperSize,
  parsePageRange,
} from "./convert-types";
import { canvasToBlob, getPdfjs, openPdf, releaseCanvas, renderPage } from "./pdfjs";
import { extractRects, makeCharWidth, PageShapes, pageShapes, splitByStyle, StyledPart } from "./pdf-shapes";
import { buildBlocks, PdfTextItem, TextRunOut } from "./pdf-layout";

export type Progress = (done: number, total: number) => void;

export class ConvertAbortedError extends Error {
  constructor() {
    super("aborted");
    this.name = "ConvertAbortedError";
  }
}

function checkAbort(signal?: AbortSignal) {
  if (signal?.aborted) throw new ConvertAbortedError();
}

/* ------------------------------------------------------------------ */
/* PDF -> Bilder                                                        */
/* ------------------------------------------------------------------ */

export interface PdfToImagesOptions {
  format: "png" | "jpeg";
  dpi: number;
  /** z. B. "1-3, 5"; leer = alle */
  pages?: string;
  quality?: number;
  password?: string;
}

export async function pdfToImages(
  file: File,
  opts: PdfToImagesOptions,
  onProgress?: Progress,
  signal?: AbortSignal,
): Promise<ConvertResultFile[]> {
  const doc = await openPdf(await file.arrayBuffer(), opts.password);
  try {
    const pages = parsePageRange(opts.pages ?? "", doc.numPages);
    if (!pages.length) throw new Error("No pages selected");
    const base = baseName(file.name);
    const ext = opts.format === "jpeg" ? "jpg" : "png";
    const mime = opts.format === "jpeg" ? MIME.jpeg : MIME.png;
    const out: ConvertResultFile[] = [];
    for (let i = 0; i < pages.length; i++) {
      checkAbort(signal);
      onProgress?.(i, pages.length);
      const canvas = await renderPage(doc, pages[i], dpiScale(opts.dpi));
      const blob = await canvasToBlob(canvas, mime, opts.format === "jpeg" ? (opts.quality ?? 0.9) : undefined);
      releaseCanvas(canvas);
      out.push({ name: pageFileName(base, pages[i], doc.numPages, ext), mime, blob });
    }
    onProgress?.(pages.length, pages.length);
    return out;
  } finally {
    await doc.loadingTask.destroy();
  }
}

/* ------------------------------------------------------------------ */
/* Bilder -> PDF                                                        */
/* ------------------------------------------------------------------ */

export interface ImagesToPdfOptions {
  paper: PaperSize;
  orientation: Orientation;
  margin: MarginSize;
  /** Name der PDF ohne Endung */
  name?: string;
}

/** Bild laden und als JPEG oder PNG für pdf-lib aufbereiten. */
async function prepareImage(file: File): Promise<{ bytes: Uint8Array; type: "jpg" | "png"; w: number; h: number }> {
  const type = (file.type || "").toLowerCase();
  const name = file.name.toLowerCase();
  const isJpeg = type === "image/jpeg" || /\.(jpe?g|jfif)$/.test(name);
  const isPng = type === "image/png" || name.endsWith(".png");

  // Bild dekodieren (Größe + EXIF-Drehung wie im Browser angezeigt)
  let bitmap: ImageBitmap | HTMLImageElement;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error(`Image could not be read: ${file.name}`));
      };
      img.src = url;
    });
  }
  const w = "naturalWidth" in bitmap ? bitmap.naturalWidth || 1000 : bitmap.width;
  const h = "naturalHeight" in bitmap ? bitmap.naturalHeight || 1000 : bitmap.height;

  // PNG direkt übernehmen (verlustfrei). JPEG nur ohne EXIF-Drehung direkt,
  // sonst würde das Foto im PDF gekippt erscheinen.
  if (isPng) {
    if ("close" in bitmap) bitmap.close();
    return { bytes: new Uint8Array(await file.arrayBuffer()), type: "png", w, h };
  }
  if (isJpeg) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (jpegOrientation(bytes) <= 1) {
      if ("close" in bitmap) bitmap.close();
      return { bytes, type: "jpg", w, h };
    }
  }

  // Alles andere (WebP, GIF, BMP, SVG, AVIF, gedrehte JPEGs) über ein Canvas
  const canvas = document.createElement("canvas");
  // SVG ohne feste Größe: auf sinnvolle Größe bringen
  const scale = name.endsWith(".svg") && Math.max(w, h) < 1200 ? 1200 / Math.max(w, h) : 1;
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d")!;
  const transparentCapable = !isJpeg;
  if (!transparentCapable) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(bitmap as CanvasImageSource, 0, 0, canvas.width, canvas.height);
  if ("close" in bitmap) bitmap.close();
  const outType = isJpeg ? MIME.jpeg : MIME.png;
  const blob = await canvasToBlob(canvas, outType, isJpeg ? 0.92 : undefined);
  releaseCanvas(canvas);
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    type: isJpeg ? "jpg" : "png",
    w: canvas.width / scale || w,
    h: canvas.height / scale || h,
  };
}

/** EXIF-Orientierung eines JPEGs (1 = normal). */
export function jpegOrientation(bytes: Uint8Array): number {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return 1;
  let i = 2;
  while (i + 4 < bytes.length) {
    if (bytes[i] !== 0xff) return 1;
    const marker = bytes[i + 1];
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (marker === 0xe1 && bytes[i + 4] === 0x45 && bytes[i + 5] === 0x78) {
      // "Exif\0\0" + TIFF-Kopf
      const tiff = i + 10;
      const little = bytes[tiff] === 0x49;
      const u16 = (o: number) => (little ? bytes[o] | (bytes[o + 1] << 8) : (bytes[o] << 8) | bytes[o + 1]);
      const u32 = (o: number) =>
        little
          ? (bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24)) >>> 0
          : ((bytes[o] << 24) | (bytes[o + 1] << 16) | (bytes[o + 2] << 8) | bytes[o + 3]) >>> 0;
      const ifd = tiff + u32(tiff + 4);
      const count = u16(ifd);
      for (let e = 0; e < count; e++) {
        const entry = ifd + 2 + e * 12;
        if (entry + 10 > bytes.length) break;
        if (u16(entry) === 0x0112) return u16(entry + 8) || 1;
      }
      return 1;
    }
    if (marker === 0xda) return 1;
    i += 2 + len;
  }
  return 1;
}

export async function imagesToPdf(
  files: File[],
  opts: ImagesToPdfOptions,
  onProgress?: Progress,
  signal?: AbortSignal,
): Promise<ConvertResultFile[]> {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  for (let i = 0; i < files.length; i++) {
    checkAbort(signal);
    onProgress?.(i, files.length);
    const img = await prepareImage(files[i]);
    const embedded = img.type === "jpg" ? await pdf.embedJpg(img.bytes) : await pdf.embedPng(img.bytes);
    const l = layoutImagePage(img.w, img.h, opts.paper, opts.orientation, opts.margin);
    const page = pdf.addPage([l.pageW, l.pageH]);
    // pdf-lib zählt y von unten
    page.drawImage(embedded, { x: l.x, y: l.pageH - l.y - l.h, width: l.w, height: l.h });
  }
  const name = (opts.name?.trim() || (files.length === 1 ? baseName(files[0].name) : "bilder")) + ".pdf";
  pdf.setTitle(name.replace(/\.pdf$/, ""));
  pdf.setCreator("LT4-Docs");
  pdf.setProducer("LT4-Docs (pdf-lib)");
  const bytes = await pdf.save();
  onProgress?.(files.length, files.length);
  return [{ name, mime: MIME.pdf, blob: new Blob([bytes as BlobPart], { type: MIME.pdf }) }];
}

/* ------------------------------------------------------------------ */
/* PDF -> Word                                                          */
/* ------------------------------------------------------------------ */

export interface PdfToWordOptions {
  /** text = bearbeitbarer Text, pages = jede Seite als Bild (sieht aus wie das Original) */
  mode: "text" | "pages";
  password?: string;
}

const PT_TO_TWIP = 20;

let charWidthFn: ((ch: string) => number) | null | undefined;

export async function pdfToWord(
  file: File,
  opts: PdfToWordOptions,
  onProgress?: Progress,
  signal?: AbortSignal,
): Promise<ConvertResultFile[]> {
  const docx = await import("docx");
  const doc = await openPdf(await file.arrayBuffer(), opts.password);
  try {
    const total = doc.numPages;
    const sections: any[] = [];
    let emptyText = true;

    for (let p = 1; p <= total; p++) {
      checkAbort(signal);
      onProgress?.(p - 1, total);
      const page = await doc.getPage(p);
      const vp = page.getViewport({ scale: 1 });
      const pageW = vp.width;
      const pageH = vp.height;
      const pageProps = {
        page: {
          size: {
            width: Math.round(pageW * PT_TO_TWIP),
            height: Math.round(pageH * PT_TO_TWIP),
            orientation: pageW > pageH ? docx.PageOrientation.LANDSCAPE : docx.PageOrientation.PORTRAIT,
          },
          margin:
            opts.mode === "pages"
              ? { top: 0, bottom: 0, left: 0, right: 0, header: 0, footer: 0 }
              : { top: 1000, bottom: 1000, left: 1100, right: 1100 },
        },
      };

      if (opts.mode === "pages") {
        // Seite als Bild, 150 dpi reichen für Druck und halten die Datei klein
        const canvas = await renderPage(doc, p, dpiScale(150));
        const blob = await canvasToBlob(canvas, MIME.jpeg, 0.88);
        releaseCanvas(canvas);
        const data = new Uint8Array(await blob.arrayBuffer());
        sections.push({
          properties: pageProps,
          children: [
            new docx.Paragraph({
              spacing: { before: 0, after: 0, line: 240 },
              children: [
                new docx.ImageRun({
                  type: "jpg",
                  data,
                  // Bildgröße in Pixel bei 96 dpi, knapp unter Seitengröße (sonst neue leere Seite)
                  transformation: {
                    width: Math.floor((pageW * 96) / 72) - 2,
                    height: Math.floor((pageH * 96) / 72) - 4,
                  },
                }),
              ],
            }),
          ],
        });
        page.cleanup();
        continue;
      }

      const content = await page.getTextContent();
      const styles = content.styles as Record<string, { fontFamily?: string }>;
      // Echte Schriftnamen (z. B. "Arial-BoldMT") für fett/kursiv: erst nach getOperatorList bekannt
      const realFont = new Map<string, string>();
      let shapes: PageShapes = { fills: [], hlines: [] };
      try {
        const opList = await page.getOperatorList();
        try {
          shapes = pageShapes(extractRects(opList as any, (await getPdfjs()).OPS as any, vp.transform));
        } catch {
          // ohne Farben/Unterstreichung weiter
        }
        for (const id of Object.keys(styles ?? {})) {
          const objs: any = (page as any).commonObjs;
          if (objs?.has?.(id)) {
            const font = objs.get(id);
            realFont.set(id, `${font?.name ?? ""}${font?.bold ? " bold" : ""}${font?.italic ? " italic" : ""}`);
          }
        }
      } catch {
        // ohne Schriftinfos weiter (dann ohne fett/kursiv)
      }
      charWidthFn ??= makeCharWidth() ?? null;
      const charWidth = charWidthFn ?? undefined;
      const items: PdfTextItem[] = [];
      for (const it of content.items as any[]) {
        if (typeof it.str !== "string") continue;
        const [a, b, , d] = it.transform as number[];
        const size = Math.hypot(b, d) || Math.abs(a) || 10;
        // Seitenkoordinaten (oben links) wie bei den Flächen
        const vt = vp.transform;
        const e = vt[0] * it.transform[4] + vt[2] * it.transform[5] + vt[4];
        const fTop = vt[1] * it.transform[4] + vt[3] * it.transform[5] + vt[5];
        const parts = it.str.trim()
          ? splitByStyle({ x: e, y: fTop, width: it.width ?? 0, fontSize: size }, it.str, shapes, charWidth)
          : [{ text: it.str, dx: 0, width: it.width ?? 0 } as StyledPart];
        for (const part of parts) {
          items.push({
            str: part.text,
            x: e + part.dx,
            // von oben gemessen
            y: fTop,
            highlight: part.highlight,
            underline: part.underline,
            width: part.width,
            height: it.height || size,
            fontSize: size,
            fontName: realFont.get(it.fontName) ?? "",
            hasEOL: it.hasEOL,
          });
        }
      }
      const blocks = buildBlocks(items, pageW);
      if (blocks.length) emptyText = false;

      const toRuns = (list: TextRunOut[], shaded = false) =>
        list.map(
          (r) =>
            new docx.TextRun({
              text: r.text,
              bold: r.bold || undefined,
              italics: r.italic || undefined,
              underline: r.underline ? {} : undefined,
              shading: r.highlight ? { type: docx.ShadingType.CLEAR, color: "auto", fill: r.highlight.slice(1) } : undefined,
              // auf farbigem Grund sonst evtl. automatisch weiße Schrift
              color: r.highlight || shaded ? "000000" : undefined,
              size: Math.max(12, Math.round(r.fontSize * 2)),
              font: r.font,
            }),
        );
      // nutzbare Breite in twip (Seitenbreite minus Ränder 1100 + 1100)
      const usable = Math.max(2000, Math.round(pageW * PT_TO_TWIP) - 2200);
      const border = { style: docx.BorderStyle.SINGLE, size: 4, color: "999999" };
      const children: any[] = [];
      for (const block of blocks) {
        if (block.kind === "table") {
          // zwei Tabellen direkt hintereinander verschmilzt Word sonst zu einer
          if (children[children.length - 1] instanceof docx.Table) {
            children.push(new docx.Paragraph({ spacing: { before: 0, after: 0 }, children: [] }));
          }
          // echte Breite wie im PDF, nur verkleinern, wenn sie nicht passt
          const real = block.columns.map((w) => Math.max(w, 20) * PT_TO_TWIP + 160);
          const total = real.reduce((a, b) => a + b, 0) || 1;
          const scale = total > usable ? usable / total : 1;
          const widths = real.map((w) => Math.round(w * scale));
          const tableW = widths.reduce((a, b) => a + b, 0);
          // gleiche Hintergrundfarbe im ganzen Text einer Zelle = Zellfarbe
          const cellFill = (cell: TextRunOut[]) => {
            const vis = cell.filter((r) => r.text.trim());
            const f = vis[0]?.highlight;
            return f && vis.every((r) => r.highlight === f) ? f : undefined;
          };
          children.push(
            new docx.Table({
              width: { size: tableW, type: docx.WidthType.DXA },
              layout: docx.TableLayoutType.FIXED,
              columnWidths: widths,
              rows: block.rows.map(
                (row, ri) =>
                  new docx.TableRow({
                    tableHeader: ri === 0 && block.header ? true : undefined,
                    children: row.map((cell, ci) => {
                      const fill = cellFill(cell);
                      return new docx.TableCell({
                        width: { size: widths[ci], type: docx.WidthType.DXA },
                        borders: { top: border, bottom: border, left: border, right: border },
                        margins: { top: 20, bottom: 20, left: 80, right: 80 },
                        shading: fill ? { type: docx.ShadingType.CLEAR, color: "auto", fill: fill.slice(1) } : undefined,
                        children: [
                          new docx.Paragraph({
                            children: toRuns(fill ? cell.map((r) => ({ ...r, highlight: undefined })) : cell, !!fill),
                          }),
                        ],
                      });
                    }),
                  }),
              ),
            }),
          );
          continue;
        }
        const para = block;
        children.push(
          new docx.Paragraph({
            heading:
              para.heading === 1
                ? docx.HeadingLevel.HEADING_1
                : para.heading === 2
                  ? docx.HeadingLevel.HEADING_2
                  : para.heading === 3
                    ? docx.HeadingLevel.HEADING_3
                    : undefined,
            alignment: para.align === "center" ? docx.AlignmentType.CENTER : para.align === "right" ? docx.AlignmentType.RIGHT : undefined,
            bullet: para.bullet ? { level: 0 } : undefined,
            indent: !para.bullet && para.indent > 0 ? { left: Math.round(para.indent * PT_TO_TWIP) } : undefined,
            // Abstände wie im PDF (statt immer gleich)
            spacing: { before: Math.round((para.spaceBefore ?? 0) * PT_TO_TWIP), after: 0, line: 252 },
            children: toRuns(para.runs),
          }),
        );
      }
      sections.push({
        properties: pageProps,
        children: children.length ? children : [new docx.Paragraph({ children: [] })],
      });
      page.cleanup();
    }

    if (opts.mode === "text" && emptyText) {
      // Gescanntes PDF ohne Textebene: als Seitenbilder umwandeln, damit nichts verloren geht
      throw new Error("NO_TEXT");
    }

    const wordDoc = new docx.Document({
      creator: "LT4-Docs",
      title: baseName(file.name),
      sections,
    });
    const blob = await docx.Packer.toBlob(wordDoc);
    onProgress?.(total, total);
    return [{ name: `${baseName(file.name)}.docx`, mime: MIME.docx, blob: new Blob([blob], { type: MIME.docx }) }];
  } finally {
    await doc.loadingTask.destroy();
  }
}

/* ------------------------------------------------------------------ */
/* Word -> PDF (eingebaut: mammoth -> HTML -> pdfmake)                  */
/* ------------------------------------------------------------------ */

export async function wordToPdfBuiltin(
  file: File,
  onProgress?: Progress,
  signal?: AbortSignal,
): Promise<ConvertResultFile[]> {
  onProgress?.(0, 3);
  const mammoth: any = await import("mammoth/mammoth.browser.js");
  const toHtml = mammoth.convertToHtml ?? mammoth.default?.convertToHtml;
  const imgElement = mammoth.images?.imgElement ?? mammoth.default?.images?.imgElement;
  const result = await toHtml(
    { arrayBuffer: await file.arrayBuffer() },
    imgElement
      ? {
          styleMap: [
            "p[style-name='Title'] => h1:fresh",
            "p[style-name='Titel'] => h1:fresh",
            "p[style-name='Subtitle'] => h2:fresh",
            "p[style-name='Untertitel'] => h2:fresh",
          ],
          convertImage: imgElement(async (image: any) => {
            const b64 = await image.read("base64");
            // pdfmake kann nur JPEG und PNG
            const type = /png/i.test(image.contentType) ? "image/png" : /jpe?g/i.test(image.contentType) ? "image/jpeg" : null;
            if (!type) return { src: "" };
            return { src: `data:${type};base64,${b64}` };
          }),
        }
      : undefined,
  );
  checkAbort(signal);
  onProgress?.(1, 3);
  const html: string = (result.value as string).replace(/<img src=""[^>]*>/g, "");

  const [pdfMakeMod, fontsMod, htmlToPdfmakeMod] = await Promise.all([
    import("pdfmake/build/pdfmake"),
    import("pdfmake/build/vfs_fonts"),
    import("html-to-pdfmake"),
  ]);
  const pdfMake: any = (pdfMakeMod as any).default ?? pdfMakeMod;
  const fonts: any = (fontsMod as any).default ?? fontsMod;
  if (typeof pdfMake.addVirtualFileSystem === "function") pdfMake.addVirtualFileSystem(fonts);
  else pdfMake.vfs = fonts?.pdfMake?.vfs ?? fonts?.vfs ?? fonts;
  const htmlToPdfmake: any = (htmlToPdfmakeMod as any).default ?? htmlToPdfmakeMod;

  const content = htmlToPdfmake(html || "<p></p>", {
    window,
    imagesByReference: false,
    tableAutoSize: true,
    defaultStyles: {
      h1: { fontSize: 22, bold: true, marginBottom: 8, marginTop: 10 },
      h2: { fontSize: 18, bold: true, marginBottom: 6, marginTop: 8 },
      h3: { fontSize: 15, bold: true, marginBottom: 5, marginTop: 6 },
      p: { margin: [0, 2, 0, 6] },
      table: { marginBottom: 8 },
    },
  });
  // Bilder nicht breiter als die Seite
  const fitImages = (node: any) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(fitImages);
    if (node.image) node.fit = [515, 760];
    for (const key of ["stack", "columns", "ul", "ol", "text"]) if (Array.isArray(node[key])) node[key].forEach(fitImages);
    if (node.table?.body) node.table.body.forEach((row: any[]) => row.forEach(fitImages));
  };
  fitImages(content);
  checkAbort(signal);
  onProgress?.(2, 3);

  const definition = {
    info: { title: baseName(file.name), creator: "LT4-Docs", producer: "LT4-Docs (pdfmake)" },
    pageSize: "A4",
    pageMargins: [40, 50, 40, 50],
    defaultStyle: { fontSize: 11, lineHeight: 1.2 },
    content,
  };
  const created = pdfMake.createPdf(definition);
  const blob: Blob = await new Promise((resolve, reject) => {
    try {
      const r = created.getBlob((b: Blob) => resolve(b));
      if (r && typeof r.then === "function") r.then(resolve, reject);
    } catch (err) {
      reject(err);
    }
  });
  onProgress?.(3, 3);
  return [{ name: `${baseName(file.name)}.pdf`, mime: MIME.pdf, blob: new Blob([blob], { type: MIME.pdf }) }];
}
