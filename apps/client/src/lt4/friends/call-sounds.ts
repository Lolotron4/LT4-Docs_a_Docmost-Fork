// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Soundboard: eingebaute Sounds (im Browser erzeugt, keine Audiodateien) und das
// Abspielen. Läuft getrennt von den Stimmen, damit man es einzeln stummschalten kann.
import { ICallSound } from "./call-types";

const RATE = 44100;
/** So lang darf ein eigener Sound sein. */
export const MAX_SOUND_SECONDS = 10;
const DEFAULT_EMOJI = "🔊";

// --------------------------------------------------------- Eingebaute Sounds

/** Kleiner Baukasten für die eingebauten Sounds. */
class Synth {
  constructor(private readonly c: OfflineAudioContext) {}

  private envelope(at: number, length: number, volume: number, attack: number) {
    const g = this.c.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(volume, at + attack);
    g.gain.setValueAtTime(volume, at + Math.max(attack, length * 0.6));
    g.gain.linearRampToValueAtTime(0, at + length);
    g.connect(this.c.destination);
    return g;
  }

  private filter(type: BiquadFilterType, freq: number, q = 0.7) {
    const f = this.c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }

  tone(
    type: OscillatorType,
    freq: number,
    at: number,
    length: number,
    volume: number,
    o: { to?: number; attack?: number; lowpass?: number; vibrato?: [hz: number, depth: number] } = {},
  ) {
    const osc = this.c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + length);
    if (o.vibrato) {
      const lfo = this.c.createOscillator();
      const depth = this.c.createGain();
      lfo.frequency.value = o.vibrato[0];
      depth.gain.value = o.vibrato[1];
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(at);
      lfo.stop(at + length);
    }
    const out = this.envelope(at, length, volume, o.attack ?? 0.01);
    if (o.lowpass) osc.connect(this.filter("lowpass", o.lowpass)).connect(out);
    else osc.connect(out);
    osc.start(at);
    osc.stop(at + length);
  }

  noise(at: number, length: number, volume: number, type: BiquadFilterType, freq: number, to = freq) {
    const buffer = this.c.createBuffer(1, Math.ceil(length * RATE), RATE);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = this.c.createBufferSource();
    src.buffer = buffer;
    const f = this.filter(type, freq);
    f.frequency.setValueAtTime(freq, at);
    f.frequency.exponentialRampToValueAtTime(to, at + length);
    const g = this.c.createGain();
    g.gain.setValueAtTime(volume, at);
    g.gain.exponentialRampToValueAtTime(volume / 200, at + length);
    src.connect(f).connect(g).connect(this.c.destination);
    src.start(at);
  }
}

interface Builtin {
  id: string;
  emoji: string;
  /** Übersetzungsschlüssel */
  label: string;
  seconds: number;
  make: (s: Synth) => void;
}

export const BUILTIN_SOUNDS: Builtin[] = [
  {
    id: "b:airhorn",
    emoji: "📯",
    label: "Air horn",
    seconds: 1.7,
    make: (s) => {
      for (const [at, len] of [[0, 0.18], [0.25, 0.18], [0.5, 1.1]]) {
        for (const f of [466, 470, 587, 700]) s.tone("sawtooth", f, at, len, 0.2, { lowpass: 3800 });
      }
    },
  },
  {
    id: "b:rimshot",
    emoji: "🥁",
    label: "Ba dum tss",
    seconds: 1.8,
    make: (s) => {
      for (const at of [0, 0.17]) {
        s.tone("sine", at ? 150 : 200, at, 0.2, 0.9, { to: 70, attack: 0.002 });
        s.noise(at, 0.12, 0.4, "bandpass", 1800);
      }
      s.tone("sine", 120, 0.48, 0.25, 0.8, { to: 50, attack: 0.002 });
      s.noise(0.48, 1.3, 0.6, "highpass", 6000);
    },
  },
  {
    id: "b:applause",
    emoji: "👏",
    label: "Applause",
    seconds: 3.2,
    make: (s) => {
      for (let i = 0; i < 260; i++) {
        const at = Math.random() * 3;
        const fade = Math.min(1, at * 3, (3.1 - at) * 1.2);
        s.noise(at, 0.04, 0.35 * fade * (0.4 + Math.random()), "bandpass", 900 + Math.random() * 1600);
      }
    },
  },
  {
    id: "b:crickets",
    emoji: "🦗",
    label: "Crickets",
    seconds: 3,
    make: (s) => {
      for (const at of [0.1, 0.85, 1.6, 2.35]) {
        for (let i = 0; i < 5; i++) {
          s.tone("sine", 4300, at + i * 0.07, 0.05, 0.4, { attack: 0.01 });
          s.tone("sine", 4650, at + 0.3 + i * 0.05, 0.035, 0.12, { attack: 0.01 });
        }
      }
    },
  },
  {
    id: "b:correct",
    emoji: "✅",
    label: "Correct",
    seconds: 1,
    make: (s) => {
      s.tone("triangle", 988, 0, 0.14, 0.5);
      s.tone("triangle", 1319, 0.12, 0.8, 0.5);
      s.tone("sine", 2637, 0.12, 0.6, 0.12);
    },
  },
  {
    id: "b:wrong",
    emoji: "❌",
    label: "Wrong",
    seconds: 1,
    make: (s) => {
      for (const f of [98, 104, 147]) s.tone("sawtooth", f, 0, 0.9, 0.35, { lowpass: 1600 });
    },
  },
  {
    id: "b:trombone",
    emoji: "🎺",
    label: "Sad trombone",
    seconds: 3.1,
    make: (s) => {
      [311, 294, 277].forEach((f, i) =>
        s.tone("sawtooth", f, i * 0.45, 0.42, 0.4, { lowpass: 1300, attack: 0.04 }),
      );
      s.tone("sawtooth", 262, 1.35, 1.6, 0.4, { to: 245, lowpass: 1200, attack: 0.04, vibrato: [5.5, 9] });
    },
  },
  {
    id: "b:tada",
    emoji: "🎉",
    label: "Ta-da",
    seconds: 1.7,
    make: (s) => {
      for (const f of [392, 494, 587]) s.tone("sawtooth", f, 0, 0.14, 0.25, { lowpass: 3000 });
      for (const f of [523, 659, 784, 1047]) s.tone("sawtooth", f, 0.2, 1.3, 0.22, { lowpass: 3200, vibrato: [6, 3] });
      s.noise(0.2, 1.2, 0.15, "highpass", 7000);
    },
  },
  {
    id: "b:explosion",
    emoji: "💥",
    label: "Explosion",
    seconds: 2.2,
    make: (s) => {
      s.noise(0, 2.1, 1, "lowpass", 2600, 90);
      s.tone("sine", 110, 0, 1.2, 0.9, { to: 28, attack: 0.003 });
    },
  },
  {
    id: "b:fart",
    emoji: "💨",
    label: "Fart",
    seconds: 0.9,
    make: (s) => {
      s.tone("sawtooth", 105, 0, 0.75, 0.6, { to: 62, lowpass: 600, vibrato: [23, 26] });
      s.noise(0, 0.7, 0.12, "bandpass", 420);
    },
  },
  {
    id: "b:boing",
    emoji: "🐸",
    label: "Boing",
    seconds: 1,
    make: (s) => s.tone("triangle", 150, 0, 0.9, 0.7, { to: 420, attack: 0.005, vibrato: [13, 60] }),
  },
  {
    id: "b:laser",
    emoji: "⚡",
    label: "Laser",
    seconds: 0.75,
    make: (s) => {
      for (const at of [0, 0.2, 0.4]) s.tone("square", 1900, at, 0.17, 0.3, { to: 170, attack: 0.003 });
    },
  },
];

export function soundEmoji(sound: ICallSound) {
  return sound.emoji ?? BUILTIN_SOUNDS.find((b) => b.id === sound.id)?.emoji ?? DEFAULT_EMOJI;
}

/** Alle Sounds ähnlich laut machen: weder kaum hörbar noch erschreckend. */
export function levelGain(channels: Float32Array[]): number {
  let peak = 0;
  let sum = 0;
  let count = 0;
  for (const data of channels) {
    for (const v of data) {
      const a = Math.abs(v);
      if (a > peak) peak = a;
      // Stille Stellen zählen nicht, sonst würden kurze Knaller zu laut
      if (a > 0.01) {
        sum += v * v;
        count += 1;
      }
    }
  }
  if (!count) return 1;
  return Math.min(0.14 / Math.sqrt(sum / count), 0.9 / peak, 8);
}

export async function renderBuiltin(id: string): Promise<AudioBuffer> {
  const sound = BUILTIN_SOUNDS.find((b) => b.id === id);
  if (!sound) throw new Error("Sound not found");
  const c = new OfflineAudioContext(1, Math.ceil(sound.seconds * RATE), RATE);
  sound.make(new Synth(c));
  return c.startRendering();
}

async function loadCustom(id: string): Promise<AudioBuffer> {
  const res = await fetch(`/api/lt4-friends/sounds/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error("Sound not found");
  return new OfflineAudioContext(2, 1, RATE).decodeAudioData(await res.arrayBuffer());
}

// ---------------------------------------------------------------- Abspielen

export class CallSounds {
  /** eigenes Audio-Element: nur so lässt sich der Lautsprecher wählen */
  readonly audio = new Audio();
  private ctx: AudioContext | null = null;
  private out: MediaStreamAudioDestinationNode | null = null;
  private cache = new Map<string, Promise<AudioBuffer>>();
  private playing = new Map<string, AudioBufferSourceNode>();
  private turns = new Map<string, number>();

  private output() {
    if (!this.ctx || !this.out) {
      this.ctx = new AudioContext();
      this.out = this.ctx.createMediaStreamDestination();
      this.audio.srcObject = this.out.stream;
    }
    if (this.ctx.state !== "running") void this.ctx.resume().catch(() => undefined);
    if (this.audio.paused) void this.audio.play().catch(() => undefined);
    return { ctx: this.ctx, out: this.out };
  }

  private load(id: string) {
    let sound = this.cache.get(id);
    if (!sound) {
      sound = id.startsWith("b:") ? renderBuiltin(id) : loadCustom(id);
      sound.catch(() => this.cache.delete(id));
      this.cache.set(id, sound);
    }
    return sound;
  }

  /** Pro Person läuft höchstens ein Sound; ein neuer löst den alten ab. */
  async play(id: string, who: string, volume = 1) {
    const turn = (this.turns.get(who) ?? 0) + 1;
    this.turns.set(who, turn);
    try {
      const buffer = await this.load(id);
      if (this.turns.get(who) === turn) this.start(buffer, who, volume);
    } catch (err) {
      console.warn("[lt4-call] sound", err);
    }
  }

  private start(buffer: AudioBuffer, who: string, volume: number) {
    const { ctx, out } = this.output();
    this.halt(who);
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buffer;
    gain.gain.value = levelGain(channels) * volume;
    src.connect(gain).connect(out);
    src.onended = () => {
      if (this.playing.get(who) === src) this.playing.delete(who);
    };
    this.playing.set(who, src);
    // Länge auch hier begrenzen, falls eine Datei am Zuschneiden vorbei hochgeladen wurde
    src.start(0, 0, MAX_SOUND_SECONDS + 0.5);
  }

  private halt(who: string) {
    const src = this.playing.get(who);
    this.playing.delete(who);
    src?.stop();
  }

  stop(who: string) {
    this.turns.set(who, (this.turns.get(who) ?? 0) + 1);
    this.halt(who);
  }

  /** Gespräch zu Ende: alles anhalten und den Ton freigeben. */
  stopAll() {
    for (const who of this.turns.keys()) this.stop(who);
    this.turns.clear();
    this.cache.clear();
    this.audio.pause();
    this.audio.srcObject = null;
    void this.ctx?.close().catch(() => undefined);
    this.ctx = this.out = null;
  }

  setVolume(volume: number) {
    this.audio.volume = volume;
    this.audio.muted = volume === 0;
  }
}
