// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Audiodateien umwandeln und komprimieren, komplett im Browser: Der Browser
 * dekodiert die Datei, LAME (MP3) bzw. libvorbis (OGG) als WebAssembly kodieren
 * sie neu. Für Web-Version und App: nur relative Importe.
 */
import { parseId3 } from "../music/music-file-meta";
import mp3Wasm from "wasm-media-encoders/wasm/mp3?url";
import oggWasm from "wasm-media-encoders/wasm/ogg?url";

export type AudioFormat = "mp3" | "ogg" | "wav";
export type AudioQuality = "high" | "standard" | "small" | "speech";

export interface AudioConvertOptions {
  format: AudioFormat;
  quality: AudioQuality;
}

export interface AudioConvertResult {
  name: string;
  mime: string;
  blob: Blob;
}

/** MP3: feste Bitrate in kbit/s für Stereo. OGG: Vorbis-Qualität mit ähnlicher Größe. */
const QUALITY = {
  high: { mp3: 256, ogg: 8 },
  standard: { mp3: 192, ogg: 6 },
  small: { mp3: 128, ogg: 4 },
  speech: { mp3: 64, ogg: 2 },
} as const;

const MIME: Record<AudioFormat, string> = { mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav" };
const SAMPLE_RATE = 44100;
/** Samples pro Schritt (1 s), danach kommt kurz die Oberfläche dran. */
const CHUNK = SAMPLE_RATE;

const LOSSLESS_EXT = ["wav", "flac", "aif", "aiff"];

/** Unkomprimiert oder verlustfrei, also mit viel Platz zum Sparen? */
export function isLosslessAudio(fileName: string): boolean {
  return LOSSLESS_EXT.includes((fileName.split(".").pop() || "").toLowerCase());
}

/** MP3-Bitrate; Mono braucht nur die Hälfte, Sprache wird immer Mono kodiert. */
export function mp3Bitrate(quality: AudioQuality, channels: number) {
  const full = QUALITY[quality].mp3;
  return (quality === "speech" || channels > 1 ? full : full / 2) as 64 | 96 | 128 | 192 | 256;
}

export function encodeWav(channels: Float32Array[], sampleRate: number): Uint8Array {
  const n = channels[0]?.length ?? 0;
  const block = channels.length * 2;
  const out = new Uint8Array(44 + n * block);
  const v = new DataView(out.buffer);
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  v.setUint32(4, 36 + n * block, true);
  text(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, channels.length, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * block, true);
  v.setUint16(32, block, true);
  v.setUint16(34, 16, true);
  text(36, "data");
  v.setUint32(40, n * block, true);
  let p = 44;
  for (let i = 0; i < n; i++) {
    for (const ch of channels) {
      const s = Math.max(-1, Math.min(1, ch[i]));
      v.setInt16(p, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      p += 2;
    }
  }
  return out;
}

/** ID3v2.4 mit Titel und Interpret (UTF-8); leer, wenn beides fehlt. */
export function buildId3(title: string, artist: string): Uint8Array {
  const syncsafe = (n: number) => [(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f];
  const frame = (id: string, text: string) => {
    if (!text) return [];
    const body = [3, ...new TextEncoder().encode(text)];
    return [...new TextEncoder().encode(id), ...syncsafe(body.length), 0, 0, ...body];
  };
  const frames = [...frame("TIT2", title), ...frame("TPE1", artist)];
  if (!frames.length) return new Uint8Array();
  return new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, ...syncsafe(frames.length), ...frames]);
}

function toMono(channels: Float32Array[]): Float32Array[] {
  if (channels.length < 2) return channels;
  const [l, r] = channels;
  const mono = new Float32Array(l.length);
  for (let i = 0; i < l.length; i++) mono[i] = (l[i] + r[i]) / 2;
  return [mono];
}

async function encodeLossy(
  channels: Float32Array[],
  { format, quality }: AudioConvertOptions,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<Uint8Array[]> {
  const { createEncoder } = await import("wasm-media-encoders");
  const base = { channels: channels.length as 1 | 2, sampleRate: SAMPLE_RATE };
  let encoder: { encode(s: Float32Array[]): Uint8Array; finalize(): Uint8Array };
  if (format === "mp3") {
    const mp3 = await createEncoder("audio/mpeg", mp3Wasm);
    mp3.configure({ ...base, bitrate: mp3Bitrate(quality, channels.length) });
    encoder = mp3;
  } else {
    const ogg = await createEncoder("audio/ogg", oggWasm);
    ogg.configure({ ...base, vbrQuality: QUALITY[quality].ogg });
    encoder = ogg;
  }
  const parts: Uint8Array[] = [];
  const total = channels[0].length;
  for (let at = 0; at < total; at += CHUNK) {
    // der Speicher gehört dem Kodierer, darum jeweils kopieren
    parts.push(encoder.encode(channels.map((c) => c.subarray(at, at + CHUNK))).slice());
    if ((at / CHUNK) % 5 === 0) {
      onProgress?.(at, total);
      await new Promise((r) => setTimeout(r, 0));
      signal?.throwIfAborted();
    }
  }
  parts.push(encoder.finalize().slice());
  return parts;
}

/**
 * Eine Audiodatei umwandeln. Wirft "AUDIO_DECODE", wenn der Browser das Format
 * nicht lesen kann, und einen AbortError beim Abbrechen.
 */
export async function convertAudio(
  file: File,
  opts: AudioConvertOptions,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<AudioConvertResult> {
  const data = await file.arrayBuffer();
  const tags = parseId3(new Uint8Array(data.slice(0, 256 * 1024)));
  let audio: AudioBuffer;
  try {
    audio = await new OfflineAudioContext(2, 1, SAMPLE_RATE).decodeAudioData(data);
  } catch {
    throw new Error("AUDIO_DECODE");
  }
  signal?.throwIfAborted();
  // mehr als zwei Kanäle: nur vorne links/rechts
  let channels: Float32Array[] = Array.from({ length: Math.min(2, audio.numberOfChannels) }, (_, i) => audio.getChannelData(i));
  if (opts.quality === "speech" && opts.format !== "wav") channels = toMono(channels);

  let parts: Uint8Array[];
  if (opts.format === "wav") parts = [encodeWav(channels, SAMPLE_RATE)];
  else parts = await encodeLossy(channels, opts, onProgress, signal);
  if (opts.format === "mp3") parts.unshift(buildId3(tags.title, tags.artist));
  onProgress?.(1, 1);
  const base = file.name.replace(/\.[a-z0-9]{1,5}$/i, "") || "audio";
  return { name: `${base}.${opts.format}`, mime: MIME[opts.format], blob: new Blob(parts as BlobPart[], { type: MIME[opts.format] }) };
}
