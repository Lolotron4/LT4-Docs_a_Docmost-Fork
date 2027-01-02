// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Spielt die Stücke aus music-tunes mit Web Audio. Alle Klänge entstehen im Browser.
import { composeTune, Note, Tune } from "./music-tunes";

const hertz = (n: number) => 440 * 2 ** ((n - 69) / 12);
let noise: AudioBuffer | null = null;
export function noiseOf(ctx: BaseAudioContext) {
  if (noise && noise.sampleRate === ctx.sampleRate) return noise;
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}
/** Ausgang mit leichtem Hall und Begrenzer */
export function musicOut(ctx: BaseAudioContext) {
  const input = ctx.createGain();
  const master = ctx.createGain();
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -14;
  limit.ratio.value = 5;
  const wet = ctx.createGain();
  wet.gain.value = 0.22;
  for (const [time, back] of [[0.19, 0.38], [0.31, 0.32]]) {
    const delay = ctx.createDelay(1);
    delay.delayTime.value = time;
    const loop = ctx.createGain();
    loop.gain.value = back;
    const soft = ctx.createBiquadFilter();
    soft.type = "lowpass";
    soft.frequency.value = 2200;
    input.connect(delay).connect(soft).connect(loop).connect(delay);
    soft.connect(wet);
  }
  input.connect(limit);
  wet.connect(limit);
  limit.connect(master).connect(ctx.destination);
  return { input, master };
}
/** Teiltöne [Vielfaches, Lautstärke], Anschlag und Ausklang in Sekunden */
const TONES: Record<string, { wave: OscillatorType; parts: [number, number][]; attack: number; decay: number; hold: number; cut: number; gain: number }> = {
  strings: { wave: "sawtooth", parts: [[0.995, 0.5], [1.005, 0.5]], attack: 0.11, decay: 0.45, hold: 0.9, cut: 3000, gain: 0.34 },
  spiccato: { wave: "sawtooth", parts: [[0.997, 0.5], [1.004, 0.5]], attack: 0.006, decay: 0.2, hold: 0, cut: 2300, gain: 0.38 },
  brass: { wave: "sawtooth", parts: [[0.997, 0.5], [1.004, 0.5]], attack: 0.045, decay: 0.22, hold: 0.8, cut: 1900, gain: 0.42 },
  choir: { wave: "triangle", parts: [[0.992, 0.5], [1.008, 0.5], [2.003, 0.3]], attack: 0.3, decay: 0.8, hold: 0.95, cut: 1500, gain: 0.13 },
  pad: { wave: "sawtooth", parts: [[0.997, 0.5], [1.004, 0.5]], attack: 0.45, decay: 0.7, hold: 1, cut: 850, gain: 0.1 },
  pluck: { wave: "triangle", parts: [[1, 1]], attack: 0.004, decay: 0.32, hold: 0, cut: 3200, gain: 0.3 },
  bell: { wave: "sine", parts: [[1, 1], [3, 0.16], [5.02, 0.06]], attack: 0.005, decay: 1.1, hold: 0, cut: 7000, gain: 0.26 },
  keys: { wave: "sine", parts: [[1, 1], [2, 0.32], [4, 0.08]], attack: 0.006, decay: 0.75, hold: 0.25, cut: 4200, gain: 0.27 },
  lead: { wave: "square", parts: [[1, 1]], attack: 0.008, decay: 0.12, hold: 0.75, cut: 2100, gain: 0.12 },
  flute: { wave: "triangle", parts: [[1, 1], [2, 0.12]], attack: 0.045, decay: 0.14, hold: 0.85, cut: 2600, gain: 0.24 },
  bass: { wave: "triangle", parts: [[1, 1], [2, 0.2]], attack: 0.008, decay: 0.12, hold: 0.7, cut: 620, gain: 0.5 },
};
export function playNote(ctx: BaseAudioContext, out: AudioNode, note: Note, at: number, length: number) {
  const env = ctx.createGain();
  env.connect(out);
  const tone = TONES[note.v];
  if (!tone) {
    // Schlagzeug
    if (note.v === "taiko") {
      // Große Trommel: tiefer Ton mit langem Ausklang und der Schlag des Stocks
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(98, at);
      osc.frequency.exponentialRampToValueAtTime(52, at + 0.16);
      env.gain.setValueAtTime(note.g * 0.42, at);
      env.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
      osc.connect(env);
      osc.start(at);
      osc.stop(at + 0.52);
      playNote(ctx, out, { ...note, v: "rim", g: note.g * 0.6 }, at, length);
      return;
    }
    if (note.v === "kick") {
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(125, at);
      osc.frequency.exponentialRampToValueAtTime(44, at + 0.11);
      env.gain.setValueAtTime(note.g * 0.75, at);
      env.gain.exponentialRampToValueAtTime(0.001, at + 0.24);
      osc.connect(env);
      osc.start(at);
      osc.stop(at + 0.26);
      return;
    }
    const [type, freq, time, gain] = ({ snare: ["bandpass", 1900, 0.15, 0.42], hat: ["highpass", 7500, 0.045, 0.16], crash: ["highpass", 4200, 1.7, 0.4], brush: ["bandpass", 5200, 0.11, 0.17], rim: ["bandpass", 2600, 0.035, 0.6] } as const)[note.v as "snare" | "hat" | "crash" | "brush" | "rim"];
    const src = ctx.createBufferSource();
    src.buffer = noiseOf(ctx);
    // Das Rauschen ist eine Sekunde lang, ein Becken klingt länger
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = note.v === "rim" ? 6 : 0.8;
    env.gain.setValueAtTime(note.g * gain, at);
    env.gain.exponentialRampToValueAtTime(0.001, at + time);
    src.connect(filter).connect(env);
    src.start(at, Math.random() * 0.7);
    src.stop(at + time + 0.02);
    return;
  }
  const peak = note.g * tone.gain;
  const end = at + Math.max(length, tone.attack + 0.03);
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(peak, at + tone.attack);
  let stop: number;
  if (tone.hold) {
    env.gain.setTargetAtTime(peak * tone.hold, at + tone.attack, 0.12);
    env.gain.setTargetAtTime(0, end, tone.decay / 4);
    stop = end + tone.decay * 1.3;
  } else {
    env.gain.setTargetAtTime(0, at + tone.attack, tone.decay / 3);
    stop = at + tone.decay * 2.2;
  }
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = tone.cut;
  filter.connect(env);
  for (const [times, loud] of tone.parts) {
    const osc = ctx.createOscillator();
    osc.type = tone.wave;
    osc.frequency.value = hertz(note.n) * times;
    const part = ctx.createGain();
    part.gain.value = loud;
    osc.connect(part).connect(filter);
    osc.start(at);
    osc.stop(stop);
  }
}

/** Musik eines Spiels, läuft in einer Schleife bis stop() */
export class GameMusic {
  private ctx = new AudioContext();
  private out = musicOut(this.ctx);
  private tune: Tune;
  private next = 0;
  private start: number;
  private timer: number;
  private wake = () => {
    if (!document.hidden && this.ctx.state === "suspended") void this.ctx.resume().catch(() => {});
  };
  /** Im Hintergrund ist Pause */
  private hide = () => (document.hidden ? void this.ctx.suspend().catch(() => {}) : this.wake());

  constructor(game: string, volume: number) {
    this.tune = composeTune(game);
    this.start = this.ctx.currentTime + 0.15;
    this.out.master.gain.value = 0;
    this.volume(volume);
    this.timer = window.setInterval(() => this.fill(), 150);
    // Browser erlauben Ton erst nach einem Klick oder Tastendruck
    window.addEventListener("pointerup", this.wake, true);
    window.addEventListener("keydown", this.wake, true);
    document.addEventListener("visibilitychange", this.hide);
    this.wake();
    this.fill();
  }
  volume(v: number) {
    // Das Ohr hört Lautstärke nicht linear
    this.out.master.gain.setTargetAtTime((v / 100) ** 2, this.ctx.currentTime, 0.08);
  }
  private fill() {
    if (this.ctx.state !== "running") return;
    const beat = 60 / this.tune.bpm;
    const until = this.ctx.currentTime + 0.7;
    for (;;) {
      const note = this.tune.notes[this.next];
      const at = this.start + note.t * beat;
      if (at > until) return;
      // Nach einem Hänger Verpasstes auslassen statt alles auf einmal zu spielen
      if (at >= this.ctx.currentTime - 0.02) playNote(this.ctx, this.out.input, note, Math.max(at, this.ctx.currentTime), note.d * beat);
      if (++this.next === this.tune.notes.length) {
        this.next = 0;
        this.start += this.tune.beats * beat;
      }
    }
  }
  stop() {
    window.clearInterval(this.timer);
    window.removeEventListener("pointerup", this.wake, true);
    window.removeEventListener("keydown", this.wake, true);
    document.removeEventListener("visibilitychange", this.hide);
    this.out.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
    window.setTimeout(() => void this.ctx.close().catch(() => {}), 300);
  }
}
