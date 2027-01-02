// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Die Musik der Mini-Games als Titel für den Musik-Bereich. Es liegen keine Dateien bereit: Ein Stück wird erst
// beim Abspielen in diesem Browser berechnet. Neue Spiele sind dadurch von selbst dabei.
import i18n from "@/i18n.ts";
import { GAMES } from "./catalog";
import { musicOut, playNote } from "./music-player";
import { composeTune, OLD_TUNES } from "./music-tunes";

const RATE = 32000;
/** Nachhall nach der letzten Note, in Sekunden */
const TAIL = 2.5;

const tuneSeconds = (game: string) => {
  const { beats, bpm } = composeTune(game);
  return (beats * 60) / bpm + TAIL;
};

let durations: Map<string, number> | null = null;
export function gameTunes() {
  const list = GAMES.flatMap((g) => [
    { game: g.id, name: i18n.t(g.name) },
    ...Object.keys(OLD_TUNES).filter((id) => OLD_TUNES[id] === g.id).map((id, i) => ({ game: id, name: `${i18n.t(g.name)} v${i + 1}` })),
  ]);
  durations ??= new Map(list.map(({ game }) => [game, Math.round(tuneSeconds(game))]));
  return list.map((x) => ({ ...x, durationSec: durations!.get(x.game)! }));
}

/** Einkanaliges WAV mit 16 Bit, auf gleiche Spitzenlautstärke gebracht */
export function encodeWav(samples: Float32Array, rate: number) {
  let peak = 0;
  for (const x of samples) peak = Math.max(peak, Math.abs(x));
  const gain = peak ? (0.89 * 32767) / peak : 0;
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((x, i) => view.setInt16(44 + i * 2, Math.round(x * gain), true));
  return view.buffer;
}

/** Abschnitt in Sekunden und Platz für Noten, die über sein Ende hinaus klingen */
const PART = 6;
const RING = 6;

/**
 * Alle Noten auf einmal wären sehr langsam, weil der Browser jeden Klangerzeuger über die ganze Länge mitrechnet.
 * Darum entstehen die Noten in kurzen Abschnitten gleichzeitig, Hall und Begrenzer kommen danach über alles.
 */
async function render(game: string) {
  const { notes, bpm } = composeTune(game);
  const beat = 60 / bpm;
  const length = Math.ceil(tuneSeconds(game) * RATE);
  const ctx = new OfflineAudioContext(1, length, RATE);
  const dry = ctx.createBuffer(1, length, RATE);
  const sum = dry.getChannelData(0);
  const parts = Array.from({ length: Math.ceil(length / RATE / PART) }, (_, i) => i * PART);
  await Promise.all(
    parts.map(async (from) => {
      const own = notes.filter((n) => n.t * beat >= from && n.t * beat < from + PART);
      if (!own.length) return;
      const part = new OfflineAudioContext(1, (PART + RING) * RATE, RATE);
      for (const n of own) playNote(part, part.destination, n, n.t * beat - from, n.d * beat);
      const data = (await part.startRendering()).getChannelData(0);
      const at = from * RATE;
      for (let i = 0; i < data.length && at + i < length; i++) sum[at + i] += data[i];
    }),
  );
  const source = ctx.createBufferSource();
  source.buffer = dry;
  source.connect(musicOut(ctx).input);
  source.start();
  const audio = await ctx.startRendering();
  return URL.createObjectURL(new Blob([encodeWav(audio.getChannelData(0), RATE)], { type: "audio/wav" }));
}

/** Zuletzt gespielte Stücke; ein Stück braucht rund 7 MB, darum nur wenige behalten */
const KEEP = 4;
const cache = new Map<string, Promise<string>>();
export function gameTuneUrl(game: string) {
  const url = cache.get(game) ?? render(game);
  cache.delete(game);
  cache.set(game, url);
  url.catch(() => cache.delete(game));
  for (const [old, oldUrl] of cache) {
    if (cache.size <= KEEP) break;
    cache.delete(old);
    void oldUrl.then((x) => URL.revokeObjectURL(x), () => undefined);
  }
  return url;
}
