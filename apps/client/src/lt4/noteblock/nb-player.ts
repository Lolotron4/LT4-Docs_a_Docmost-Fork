// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Wiedergabe der Notenblock-Musik über Web Audio. Töne werden ein Stück im
 * Voraus eingeplant, darum bleibt der Takt auch bei ausgelasteter Seite
 * genau. Es spielt immer nur ein Block; ein zweiter stoppt den ersten.
 */
import { NB_INSTRUMENTS, type NbNote, type NbVolumes } from "@docmost/editor-ext";
import { pitchRate, renderInstrument } from "./nb-synth";

let ctx: AudioContext | null = null;
let out: AudioNode | null = null;
let master: GainNode | null = null;
let volume = 0.8;
const VOLUME_KEY = "lt4-noteblock-volume";
try {
  const saved = Number(localStorage.getItem(VOLUME_KEY) ?? NaN);
  if (saved >= 0 && saved <= 1) volume = saved;
} catch {
  // Speicher gesperrt: Standardlautstärke
}

/** Leiser Grundpegel plus Begrenzer, damit volle Akkorde nicht übersteuern */
function buildOutput(c: BaseAudioContext) {
  const gain = c.createGain();
  const limiter = c.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.knee.value = 12;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.15;
  // Der Kompressor von Web Audio hebt den Pegel selbst an; hier wieder absenken
  const trim = c.createGain();
  trim.gain.value = 0.8;
  gain.connect(limiter).connect(trim).connect(c.destination);
  return gain;
}

function audio(): AudioContext | null {
  if (!ctx) {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return null;
    ctx = new Ctx();
    master = buildOutput(ctx);
    master.gain.value = volume * 0.7;
    out = master;
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => undefined);
  return ctx;
}

export const getVolume = () => volume;
export function setVolume(v: number) {
  volume = Math.min(1, Math.max(0, v));
  if (master) master.gain.value = volume * 0.7;
  try {
    localStorage.setItem(VOLUME_KEY, String(volume));
  } catch {
    // nicht merken
  }
}

const buffers = new Map<string, AudioBuffer>();
function buffer(c: BaseAudioContext, i: number) {
  const key = `${c.sampleRate}:${i}`;
  let b = buffers.get(key);
  if (!b) {
    const data = renderInstrument(i, c.sampleRate);
    b = c.createBuffer(1, data.length, c.sampleRate);
    b.getChannelData(0).set(data);
    buffers.set(key, b);
  }
  return b;
}

function trigger(c: BaseAudioContext, dest: AudioNode, n: { i: number; p: number }, at: number, percent: number) {
  if (percent <= 0) return;
  const src = c.createBufferSource();
  src.buffer = buffer(c, n.i);
  src.playbackRate.value = pitchRate(n.p);
  const gain = c.createGain();
  gain.gain.value = percent / 100;
  src.connect(gain).connect(dest);
  src.start(at);
}

/** Einzelnen Ton sofort anspielen */
export function previewNote(i: number, p: number, percent = 100) {
  const c = audio();
  if (c && out) trigger(c, out, { i, p }, c.currentTime + 0.005, Math.max(percent, 15));
}

export interface PlayerSource {
  /** Vorkommende Instrumente; ihre Klänge werden vor dem ersten Ton berechnet */
  instruments: () => number[];
  /** Wird laufend neu gelesen: Änderungen während der Wiedergabe sind sofort hörbar */
  notesAt: (tick: number) => NbNote[];
  length: () => number;
  tempo: () => number;
  loop: () => boolean;
  percent: (instrument: number) => number;
  onEnd: () => void;
}

const LOOKAHEAD = 0.15;
/** Im Hintergrund drosseln Browser Zeitgeber auf etwa 1 s */
const LOOKAHEAD_HIDDEN = 2.2;

class Session {
  private readonly bus: GainNode;
  private readonly timer: number;
  private nextTick: number;
  private nextTime: number;
  private queue: { tick: number; time: number; step: number }[] = [];
  private current: { tick: number; time: number; step: number };
  private ended = false;

  constructor(private readonly c: AudioContext, private readonly src: PlayerSource, from: number) {
    this.bus = c.createGain();
    this.bus.connect(out!);
    for (const i of src.instruments()) buffer(c, i);
    this.nextTick = from;
    this.nextTime = c.currentTime + 0.08;
    this.current = { tick: from, time: this.nextTime, step: 1 / src.tempo() };
    this.schedule();
    this.timer = window.setInterval(() => this.schedule(), 30);
  }

  private schedule() {
    const now = this.c.currentTime;
    // Rechner war im Ruhezustand: nicht alles auf einmal nachholen
    if (this.nextTime < now - 0.5) this.nextTime = now + 0.05;
    const until = now + (document.hidden ? LOOKAHEAD_HIDDEN : LOOKAHEAD);
    while (!this.ended && this.nextTime < until) {
      if (this.nextTick >= this.src.length()) {
        if (!this.src.loop() || this.src.length() === 0) {
          this.ended = true;
          break;
        }
        this.nextTick = 0;
      }
      const step = 1 / this.src.tempo();
      for (const n of this.src.notesAt(this.nextTick)) {
        trigger(this.c, this.bus, n, Math.max(this.nextTime, now), this.src.percent(n.i));
      }
      this.queue.push({ tick: this.nextTick, time: this.nextTime, step });
      this.nextTick++;
      this.nextTime += step;
    }
    if (this.ended && now >= this.nextTime) this.src.onEnd();
  }

  /** Aktuelle Stelle in Schritten (mit Nachkommateil für eine ruhige Linie) */
  position() {
    const now = this.c.currentTime;
    while (this.queue.length && this.queue[0].time <= now) this.current = this.queue.shift()!;
    const { tick, time, step } = this.current;
    return tick + Math.min(0.999, Math.max(0, (now - time) / step));
  }

  stop() {
    window.clearInterval(this.timer);
    const now = this.c.currentTime;
    this.bus.gain.setValueAtTime(1, now);
    this.bus.gain.linearRampToValueAtTime(0, now + 0.04);
    window.setTimeout(() => this.bus.disconnect(), 80);
  }
}

let active: { session: Session; src: PlayerSource } | null = null;

/** Startet die Wiedergabe und beendet eine laufende in einem anderen Block */
export function startPlayback(src: PlayerSource, from: number): Session | null {
  const c = audio();
  if (!c) return null;
  if (active) {
    const old = active;
    active = null;
    old.session.stop();
    if (old.src !== src) old.src.onEnd();
  }
  const session = new Session(c, src, from);
  active = { session, src };
  return session;
}

export function stopPlayback(session: Session) {
  session.stop();
  if (active?.session === session) active = null;
}

export type PlayerSession = Session;

export const NB_WAV_MAX_SECONDS = 600;

/** Rechnet das Stück als WAV-Datei aus (mono, 16 Bit, 44,1 kHz) */
export async function renderWav(notes: NbNote[], tempo: number, percent: (i: number) => number): Promise<Blob> {
  const rate = 44100;
  const last = notes.length ? notes[notes.length - 1].t / tempo : 0;
  const c = new OfflineAudioContext(1, Math.ceil(rate * (Math.min(last, NB_WAV_MAX_SECONDS) + 2)), rate);
  const dest = buildOutput(c);
  dest.gain.value = 0.7;
  for (const n of notes) {
    if (n.t / tempo <= NB_WAV_MAX_SECONDS) trigger(c, dest, n, n.t / tempo, percent(n.i));
  }
  const data = (await c.startRendering()).getChannelData(0);
  return new Blob([encodeWav(data, rate)], { type: "audio/wav" });
}

export function encodeWav(data: Float32Array, rate: number): ArrayBuffer {
  const buf = new ArrayBuffer(44 + data.length * 2);
  const v = new DataView(buf);
  const str = (at: number, s: string) => [...s].forEach((ch, k) => v.setUint8(at + k, ch.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + data.length * 2, true);
  str(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, data.length * 2, true);
  for (let k = 0; k < data.length; k++) {
    v.setInt16(44 + k * 2, Math.round(Math.max(-1, Math.min(1, data[k])) * 32767), true);
  }
  return buf;
}

export const instrumentPercent = (volumes: NbVolumes, muted: Set<number>, i: number) =>
  muted.has(i) ? 0 : (volumes[NB_INSTRUMENTS[i].id] ?? 100);
