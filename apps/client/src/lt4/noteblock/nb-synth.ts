// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Klänge der Notenblock-Instrumente, vollständig selbst berechnet (keine
 * Tondateien aus dem Spiel). Jedes Instrument wird einmal bei 12 Klicks
 * (Fis) erzeugt; andere Tonhöhen entstehen wie im Spiel über die
 * Abspielgeschwindigkeit 2^((Klicks - 12) / 12).
 */
import { NB_INSTRUMENTS } from "@docmost/editor-ext";

const TAU = Math.PI * 2;

export const pitchRate = (pitch: number) => Math.pow(2, (pitch - 12) / 12);

/** Fester Zufall, damit ein Instrument immer gleich klingt */
function noise(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2147483648 - 1;
  };
}

/** [Vielfaches der Grundfrequenz, Lautstärke, Abklingzeit in s] */
type Partial3 = [number, number, number];

function partials(sr: number, sec: number, f: number, list: Partial3[], attack = 0.002) {
  const out = new Float32Array(Math.floor(sr * sec));
  for (const [mul, amp, decay] of list) {
    if (f * mul > sr / 4) continue; // Reserve für eine Oktave höher
    const w = (TAU * f * mul) / sr;
    for (let k = 0; k < out.length; k++) {
      const t = k / sr;
      out[k] += Math.sin(w * k) * amp * Math.exp(-t / decay) * Math.min(1, t / attack);
    }
  }
  return out;
}

/** Gezupfte Saite (Karplus-Strong); damp nahe 1 = klingt lange */
function pluck(sr: number, sec: number, f: number, damp: number, soft: number, seed: number) {
  const out = new Float32Array(Math.floor(sr * sec));
  // Der Mittelwertfilter verzögert um einen halben Abtastwert
  const period = sr / f - 0.5;
  const size = Math.floor(period);
  const frac = period - size;
  const rnd = noise(seed);
  let low = 0;
  for (let k = 0; k <= size + 1; k++) {
    low += (rnd() - low) * soft;
    out[k] = low;
  }
  for (let k = size + 2; k < out.length; k++) {
    const at = (d: number) => out[k - d] ?? 0;
    const a = at(size) * (1 - frac) + at(size + 1) * frac;
    const b = at(size + 1) * (1 - frac) + at(size + 2) * frac;
    out[k] = damp * 0.5 * (a + b);
  }
  return out;
}

/** Gehaltener Ton aus Obertönen mit weichem Ein- und Ausklang */
function blown(sr: number, sec: number, f: number, harmonics: number[], o: { attack: number; release: number; vibrato?: number; breath?: number; bright?: number }) {
  const out = new Float32Array(Math.floor(sr * sec));
  const rnd = noise(77);
  let phase = 0;
  let low = 0;
  for (let k = 0; k < out.length; k++) {
    const t = k / sr;
    const env = Math.min(1, t / o.attack) * Math.min(1, (sec - t) / o.release);
    phase += (TAU * f * (1 + (o.vibrato ?? 0) * Math.sin(TAU * 5.5 * t))) / sr;
    let v = 0;
    harmonics.forEach((a, h) => {
      if (f * (h + 1) > sr / 4) return;
      // Obertöne setzen etwas später ein als der Grundton
      const open = o.bright ? Math.min(1, t / (o.attack * (1 + h * o.bright))) : 1;
      v += a * open * Math.sin(phase * (h + 1));
    });
    low += (rnd() - low) * 0.25;
    out[k] = env * (v + (o.breath ?? 0) * low);
  }
  return out;
}

function drum(sr: number, kind: string) {
  const sec = kind === "hat" ? 0.12 : kind === "snare" ? 0.28 : 0.4;
  const out = new Float32Array(Math.floor(sr * sec));
  const rnd = noise(kind.length * 991);
  let phase = 0;
  let last = 0;
  for (let k = 0; k < out.length; k++) {
    const t = k / sr;
    const n = rnd();
    const high = n - last;
    last = n;
    if (kind === "basedrum") {
      phase += (TAU * (48 + 110 * Math.exp(-t / 0.035))) / sr;
      out[k] = Math.sin(phase) * Math.exp(-t / 0.11) + n * 0.25 * Math.exp(-t / 0.004);
    } else if (kind === "snare") {
      phase += (TAU * (175 + 60 * Math.exp(-t / 0.02))) / sr;
      out[k] = 0.5 * Math.sin(phase) * Math.exp(-t / 0.05) + (n * 0.35 + high * 0.3) * Math.exp(-t / 0.075);
    } else {
      out[k] = high * Math.exp(-t / 0.022);
    }
  }
  return out;
}

const brass = (n: number, falloff: number) => Array.from({ length: n }, (_, h) => Math.exp(-h * falloff));

/** Empfundene Lautheit der Instrumente angleichen */
const LEVEL: Record<string, number> = {
  bass: 1, basedrum: 1, snare: 0.6, hat: 0.35, flute: 0.55, bell: 0.45, chime: 0.4, xylophone: 0.6,
  didgeridoo: 0.75, bit: 0.32, banjo: 0.75, cow_bell: 0.5, trumpet: 0.5, trumpet_exposed: 0.5,
  trumpet_weathered: 0.55, trumpet_oxidized: 0.55, pling: 0.65, iron_xylophone: 0.65, guitar: 0.8, harp: 0.75,
};

/** Klang eines Instruments bei 12 Klicks, Spitzenwert = Lautstärke des Instruments */
export function renderInstrument(index: number, sr: number): Float32Array {
  const ins = NB_INSTRUMENTS[index];
  const f = 369.994 * Math.pow(2, ins.octave);
  let out: Float32Array;
  switch (ins.id) {
    case "basedrum":
    case "snare":
    case "hat":
      out = drum(sr, ins.id);
      break;
    case "bass":
      out = pluck(sr, 1.3, f, 0.992, 0.25, 5);
      break;
    case "guitar":
      out = pluck(sr, 1.4, f, 0.994, 0.45, 9);
      break;
    case "banjo":
      out = pluck(sr, 0.8, f, 0.982, 0.95, 13);
      break;
    case "flute":
      out = blown(sr, 0.75, f, [1, 0.22, 0.08], { attack: 0.05, release: 0.35, vibrato: 0.004, breath: 0.12 });
      break;
    case "didgeridoo": {
      out = blown(sr, 0.95, f, [1, 0.75, 0.9, 0.45, 0.55, 0.3, 0.2, 0.15], { attack: 0.06, release: 0.35, breath: 0.1 });
      for (let k = 0; k < out.length; k++) out[k] *= 0.75 + 0.25 * Math.sin((TAU * 7 * k) / sr);
      break;
    }
    case "trumpet":
      out = blown(sr, 0.7, f, brass(12, 0.24), { attack: 0.03, release: 0.25, vibrato: 0.002, bright: 0.25 });
      break;
    case "trumpet_exposed":
      out = blown(sr, 0.7, f, brass(9, 0.42), { attack: 0.035, release: 0.28, vibrato: 0.002, bright: 0.3 });
      break;
    case "trumpet_weathered":
      out = blown(sr, 0.8, f, brass(12, 0.34), { attack: 0.045, release: 0.3, vibrato: 0.002, bright: 0.3 });
      break;
    case "trumpet_oxidized":
      out = blown(sr, 0.85, f, brass(8, 0.6), { attack: 0.055, release: 0.35, vibrato: 0.003, bright: 0.4 });
      break;
    case "bell":
      out = partials(sr, 1.6, f, [[1, 1, 0.55], [2.01, 0.45, 0.35], [2.76, 0.35, 0.22], [5.4, 0.18, 0.08]]);
      break;
    case "chime":
      out = partials(sr, 1.8, f, [[1, 1, 0.7], [1.004, 0.5, 0.7], [2.4, 0.3, 0.3], [4.1, 0.2, 0.12]]);
      break;
    case "xylophone":
      out = partials(sr, 0.45, f, [[1, 1, 0.09], [3.93, 0.4, 0.03], [9.2, 0.15, 0.012]], 0.001);
      break;
    case "iron_xylophone":
      out = partials(sr, 1.4, f, [[1, 1, 0.45], [3.98, 0.32, 0.12], [9.7, 0.14, 0.03]]);
      break;
    case "cow_bell":
      out = partials(sr, 0.5, f, [[1, 1, 0.1], [1.48, 0.8, 0.09], [2.96, 0.35, 0.04], [4.2, 0.2, 0.03]], 0.001);
      break;
    case "bit":
      // Rechteckwelle aus ungeraden Obertönen, ohne Störgeräusche beim Hochstimmen
      out = partials(sr, 0.6, f, Array.from({ length: 12 }, (_, h): Partial3 => [2 * h + 1, 1 / (2 * h + 1), 0.22]), 0.001);
      break;
    case "pling":
      out = partials(sr, 1.4, f, [[1, 1, 0.5], [2, 0.35, 0.35], [3, 0.12, 0.25], [7.02, 0.3, 0.05], [14.1, 0.1, 0.02]]);
      break;
    default:
      out = partials(sr, 1.3, f, [[1, 1, 0.42], [2, 0.42, 0.28], [3, 0.2, 0.18], [4, 0.1, 0.12], [5.02, 0.05, 0.08]]);
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  const gain = (LEVEL[ins.id] ?? 0.7) / (peak || 1);
  const fade = Math.floor(sr * 0.02);
  for (let k = 0; k < out.length; k++) out[k] *= gain * Math.min(1, (out.length - 1 - k) / fade);
  return out;
}
