// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Eigene Sounds vorbereiten: beliebige Audiodatei lesen, zuschneiden, als kleine MP3 speichern.
import { convertAudio, encodeWav } from "../audio-convert/audio-convert";
import { MAX_SOUND_SECONDS } from "./call-sounds";

const RATE = 44100;
/** Größere Dateien würden beim Entpacken zu viel Speicher brauchen. */
const MAX_SOURCE_BYTES = 60 * 1024 * 1024;
const FADE = Math.round(RATE * 0.03);

export async function readSoundFile(file: File): Promise<AudioBuffer> {
  if (file.size > MAX_SOURCE_BYTES) throw new Error("File too large");
  try {
    return await new OfflineAudioContext(2, 1, RATE).decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error("The browser cannot read this audio file.");
  }
}

/** Ausschnitt ab `start` (Sekunden), höchstens MAX_SOUND_SECONDS, mit weichem Ende. */
export function cutSound(audio: AudioBuffer, start: number, seconds: number): Float32Array[] {
  const from = Math.round(start * audio.sampleRate);
  const length = Math.round(Math.min(seconds, MAX_SOUND_SECONDS) * audio.sampleRate);
  return Array.from({ length: Math.min(2, audio.numberOfChannels) }, (_, c) => {
    const data = audio.getChannelData(c).slice(from, from + length);
    const fade = Math.min(FADE, data.length);
    for (let i = 0; i < fade; i++) data[data.length - 1 - i] *= i / fade;
    return data;
  });
}

export async function encodeSound(channels: Float32Array[]): Promise<Blob> {
  const wav = new File([encodeWav(channels, RATE) as BlobPart], "sound.wav", { type: "audio/wav" });
  return (await convertAudio(wav, { format: "mp3", quality: "small" })).blob;
}
