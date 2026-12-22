// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Liest vor dem Hochladen Titel, Interpret und Dauer einer Audiodatei aus
 * (ID3v2-Tags bei MP3, sonst Dateiname). Nur relative Importe (auch App).
 */
import { titleFromFileName } from "@docmost/editor-ext";

export interface MusicFileMeta {
  name: string;
  artist: string;
  durationSec: number;
}

function decodeText(bytes: Uint8Array, enc: number): string {
  try {
    if (enc === 0) return new TextDecoder("latin1").decode(bytes);
    if (enc === 1) return new TextDecoder("utf-16").decode(bytes);
    if (enc === 2) return new TextDecoder("utf-16be").decode(bytes);
    return new TextDecoder("utf-8").decode(bytes);
  } catch {
    return "";
  }
}

const syncsafe = (b: Uint8Array, o: number) =>
  ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f);

/** ID3v2.3/2.4: TIT2 (Titel) und TPE1 (Interpret). */
export function parseId3(buf: Uint8Array): { title: string; artist: string } {
  const out = { title: "", artist: "" };
  if (buf.length < 10 || buf[0] !== 0x49 || buf[1] !== 0x44 || buf[2] !== 0x33) return out;
  const ver = buf[3];
  if (ver < 3 || ver > 4) return out;
  const size = syncsafe(buf, 6);
  const end = Math.min(buf.length, 10 + size);
  let p = 10;
  if (buf[5] & 0x40) {
    // erweiterter Kopf überspringen
    const ext = ver === 4 ? syncsafe(buf, 10) : (buf[10] << 24) | (buf[11] << 16) | (buf[12] << 8) | buf[13];
    p += ver === 4 ? ext : ext + 4;
  }
  while (p + 10 <= end) {
    const id = String.fromCharCode(buf[p], buf[p + 1], buf[p + 2], buf[p + 3]);
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const len = ver === 4 ? syncsafe(buf, p + 4) : (buf[p + 4] << 24) | (buf[p + 5] << 16) | (buf[p + 6] << 8) | buf[p + 7];
    const body = p + 10;
    if (len <= 0 || body + len > end) break;
    if (id === "TIT2" || id === "TPE1") {
      const text = decodeText(buf.subarray(body + 1, body + len), buf[body])
        .replace(/\0+$/g, "")
        .split("\0")[0]
        .trim();
      if (id === "TIT2") out.title = text;
      else out.artist = text;
    }
    p = body + len;
  }
  return out;
}

const HEAD_BYTES = 256 * 1024;

function readUrlDuration(url: string): Promise<number> {
  return new Promise((resolve) => {
    const a = new Audio();
    const done = (v: number) => {
      window.clearTimeout(timer);
      a.removeAttribute("src");
      resolve(Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
    };
    const timer = window.setTimeout(() => done(0), 8000);
    a.preload = "metadata";
    a.onloadedmetadata = () => done(a.duration);
    a.onerror = () => done(0);
    a.src = url;
  });
}

async function readDuration(file: File): Promise<number> {
  let url = "";
  try {
    url = URL.createObjectURL(file);
  } catch {
    return 0;
  }
  const sec = await readUrlDuration(url);
  URL.revokeObjectURL(url);
  return sec;
}

function buildMeta(head: Uint8Array | null, fileName: string, durationSec: number): MusicFileMeta {
  const fallback = titleFromFileName(fileName);
  const tags = head ? parseId3(head) : { title: "", artist: "" };
  return {
    name: tags.title || fallback.name,
    artist: tags.title ? tags.artist : tags.artist || fallback.artist,
    durationSec,
  };
}

/** Wie readMusicFileMeta, für eine schon gespeicherte Datei: lädt nur den Anfang. */
export async function readMusicUrlMeta(url: string, fileName: string): Promise<MusicFileMeta> {
  const head = async () => {
    const res = await fetch(url, { headers: { Range: `bytes=0-${HEAD_BYTES - 1}` }, credentials: "include" });
    // ohne Teilabruf käme die ganze Datei; dann reicht der Dateiname
    if (res.status !== 206 && !url.startsWith("blob:")) {
      await res.body?.cancel();
      return null;
    }
    return new Uint8Array(await res.arrayBuffer());
  };
  const [bytes, durationSec] = await Promise.all([head().catch(() => null), readUrlDuration(url)]);
  return buildMeta(bytes, fileName, durationSec);
}

export async function readMusicFileMeta(file: File): Promise<MusicFileMeta> {
  let head: Uint8Array | null = null;
  try {
    head = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer());
  } catch {
    /* keine Tags */
  }
  return buildMeta(head, file.name, await readDuration(file));
}
