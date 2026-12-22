// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Töne (Klingeln, Freizeichen, Beitreten) und Sprech-Erkennung für den Voice-Chat.

let ctx: AudioContext | null = null;

function context(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, at: number, length: number, volume: number) {
  const c = context();
  // Vor dem ersten Klick darf die Seite keinen Ton abspielen: dann still bleiben
  if (!c || c.state !== "running") return;
  const osc = c.createOscillator();
  const gain = c.createGain();
  const start = c.currentTime + at;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.02);
  gain.gain.setValueAtTime(volume, start + length - 0.05);
  gain.gain.linearRampToValueAtTime(0, start + length);
  osc.connect(gain).connect(c.destination);
  osc.start(start);
  osc.stop(start + length);
}

export function playJoin() {
  tone(520, 0, 0.12, 0.06);
  tone(780, 0.1, 0.16, 0.06);
}

export function playLeave() {
  tone(620, 0, 0.12, 0.06);
  tone(410, 0.1, 0.18, 0.06);
}

function loop(play: () => void, everyMs: number) {
  play();
  const id = window.setInterval(play, everyMs);
  return () => window.clearInterval(id);
}

/** Freizeichen für die anrufende Person. */
export function startDialTone() {
  return loop(() => tone(425, 0, 1, 0.04), 4000);
}

/** Klingelton; bei mehreren offenen Tabs klingelt nur einer. */
export function startRingtone() {
  const ring = () => {
    for (const [i, f] of [660, 880, 660, 880].entries()) tone(f, i * 0.2, 0.18, 0.1);
  };
  let stop: (() => void) | null = null;
  let done = false;
  let release: () => void = () => undefined;
  const finished = new Promise<void>((resolve) => (release = resolve));
  const begin = () => {
    if (!done) stop = loop(ring, 2500);
    return finished;
  };
  if (navigator.locks) navigator.locks.request("lt4-ringtone", begin).catch(() => undefined);
  else void begin();
  return () => {
    done = true;
    stop?.();
    release();
  };
}

const SPEAK_LEVEL = 0.015;
const SPEAK_HOLD_MS = 500;

/** Meldet, wer gerade spricht. */
export class SpeechMeter {
  private sources = new Map<
    string,
    { node: MediaStreamAudioSourceNode; analyser: AnalyserNode; last: number }
  >();
  private timer: number | undefined;
  private buffer = new Float32Array(512);
  private current = "";

  constructor(private readonly onChange: (speaking: string[]) => void) {}

  add(id: string, stream: MediaStream) {
    this.remove(id);
    const c = context();
    if (!c || !stream.getAudioTracks().length) return;
    const node = c.createMediaStreamSource(stream);
    const analyser = c.createAnalyser();
    analyser.fftSize = 512;
    node.connect(analyser);
    this.sources.set(id, { node, analyser, last: 0 });
    this.timer ??= window.setInterval(() => this.tick(), 120);
  }

  remove(id: string) {
    this.sources.get(id)?.node.disconnect();
    this.sources.delete(id);
  }

  private tick() {
    const now = Date.now();
    const speaking: string[] = [];
    for (const [id, s] of this.sources) {
      s.analyser.getFloatTimeDomainData(this.buffer);
      let sum = 0;
      for (const v of this.buffer) sum += v * v;
      if (Math.sqrt(sum / this.buffer.length) > SPEAK_LEVEL) s.last = now;
      if (now - s.last < SPEAK_HOLD_MS) speaking.push(id);
    }
    const key = speaking.sort().join();
    if (key !== this.current) {
      this.current = key;
      this.onChange(speaking);
    }
  }

  stop() {
    window.clearInterval(this.timer);
    this.timer = undefined;
    for (const id of [...this.sources.keys()]) this.remove(id);
    this.current = "";
  }
}
