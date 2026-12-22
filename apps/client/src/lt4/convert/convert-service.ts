// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Server-Teil von "Dateien umwandeln" (optionaler Office-Dienst) und
// gemeinsamer Einstieg für alle Umwandlungen.
import { useQuery } from "@tanstack/react-query";
import api from "@/lib/api-client";
import { getFileUrl } from "@/lib/config.ts";
import {
  baseName,
  ConvertResultFile,
  ConvertTarget,
  extensionOf,
  MIME,
  sourceKind,
} from "./convert-types";
import {
  imagesToPdf,
  ImagesToPdfOptions,
  pdfToImages,
  PdfToImagesOptions,
  pdfToWord,
  PdfToWordOptions,
  Progress,
  wordToPdfBuiltin,
} from "./converters";
import type { AudioConvertOptions } from "../audio-convert/audio-convert";

export function useConvertInfo() {
  return useQuery({
    queryKey: ["lt4-convert-info"],
    queryFn: async () => {
      const req = await api.post<{ office: boolean }>("/lt4-convert/info");
      return req.data;
    },
    staleTime: 5 * 60_000,
  });
}

async function officeToPdf(file: File, signal?: AbortSignal): Promise<ConvertResultFile[]> {
  const form = new FormData();
  form.append("file", file);
  const blob = (await api.post("/lt4-convert/office-to-pdf", form, {
    headers: { "Content-Type": "multipart/form-data" },
    responseType: "blob",
    signal,
    timeout: 200_000,
  })) as unknown as Blob;
  return [{ name: `${baseName(file.name)}.pdf`, mime: MIME.pdf, blob: new Blob([blob], { type: MIME.pdf }) }];
}

export interface ConvertOptions {
  pdfToWord: PdfToWordOptions;
  pdfToImages: PdfToImagesOptions;
  imagesToPdf: ImagesToPdfOptions;
  audio: AudioConvertOptions;
  /** Word -> PDF: "office" = LibreOffice auf dem Server, "builtin" = im Browser */
  wordEngine: "office" | "builtin";
}

/**
 * Umwandlung ausführen. Bei mehreren PDFs/Word-/Audiodateien wird jede einzeln
 * umgewandelt, bei Bildern entsteht eine gemeinsame PDF.
 */
export async function runConversion(
  target: ConvertTarget,
  files: File[],
  options: ConvertOptions,
  onProgress?: (fileIndex: number, done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<ConvertResultFile[]> {
  if (target === "images-to-pdf") {
    return imagesToPdf(files, options.imagesToPdf, (d, t) => onProgress?.(0, d, t), signal);
  }
  const out: ConvertResultFile[] = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const progress: Progress = (d, t) => onProgress?.(i, d, t);
    if (target === "pdf-to-images") out.push(...(await pdfToImages(file, options.pdfToImages, progress, signal)));
    else if (target === "pdf-to-word") out.push(...(await pdfToWord(file, options.pdfToWord, progress, signal)));
    else if (target === "audio-convert") {
      const { convertAudio } = await import("../audio-convert/audio-convert");
      out.push(await convertAudio(file, options.audio, (d, t) => progress(Math.round((d / t) * 100), 100), signal));
    } else if (target === "word-to-pdf") {
      const kind = sourceKind(file.name, file.type);
      if (options.wordEngine === "office" || kind === "office") {
        progress(0, 1);
        out.push(...(await officeToPdf(file, signal)));
        progress(1, 1);
      } else {
        out.push(...(await wordToPdfBuiltin(file, progress, signal)));
      }
    }
  }
  return out;
}

/** Eine Datei aus dem Editor (Anhang, PDF, Bild) als File laden. */
export async function fetchAttachmentFile(url: string, name?: string, mime?: string): Promise<File> {
  const response = await fetch(getFileUrl(url), { credentials: "include" });
  if (!response.ok) throw new Error(`Download failed (${response.status})`);
  const blob = await response.blob();
  let fileName = name;
  if (!fileName) {
    const last = url.split(/[?#]/)[0].split("/").pop() || "datei";
    try {
      fileName = decodeURIComponent(last);
    } catch {
      fileName = last;
    }
  }
  const type = mime || blob.type || guessMime(fileName);
  return new File([blob], fileName, { type });
}

function guessMime(name: string): string {
  const ext = extensionOf(name);
  if (ext === "pdf") return MIME.pdf;
  if (ext === "docx") return MIME.docx;
  if (ext === "png") return MIME.png;
  if (ext === "jpg" || ext === "jpeg") return MIME.jpeg;
  return "application/octet-stream";
}

export async function zipResults(files: ConvertResultFile[], name: string): Promise<ConvertResultFile> {
  const { zipSync } = await import("fflate");
  const entries: Record<string, Uint8Array> = {};
  const used = new Set<string>();
  for (const f of files) {
    let n = f.name;
    let k = 2;
    while (used.has(n)) n = f.name.replace(/(\.[^.]+)?$/, `-${k++}$1`);
    used.add(n);
    entries[n] = [new Uint8Array(await f.blob.arrayBuffer()), { level: 0 }] as any;
  }
  const data = zipSync(entries as any);
  return { name: `${name}.zip`, mime: MIME.zip, blob: new Blob([data as BlobPart], { type: MIME.zip }) };
}

export function downloadResult(file: ConvertResultFile) {
  const url = URL.createObjectURL(file.blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
