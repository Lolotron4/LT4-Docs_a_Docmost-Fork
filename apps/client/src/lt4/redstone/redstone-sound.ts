// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Töne der Notenblöcke, selbst erzeugt (keine Klangdateien). */
import type { RsSound } from "@docmost/editor-ext";

let ctx: AudioContext | null = null;

const VOICE: Record<RsSound["tone"], { type: OscillatorType; shift: number; length: number }> = {
  harp: { type: "triangle", shift: 0, length: 0.7 },
  bass: { type: "sawtooth", shift: -24, length: 0.5 },
  bell: { type: "sine", shift: 24, length: 1.2 },
  click: { type: "square", shift: 12, length: 0.05 },
};

export function playRedstoneSounds(sounds: RsSound[]) {
  if (!sounds.length || typeof AudioContext === "undefined") return;
  try {
    ctx ??= new AudioContext();
    // Ohne vorherigen Klick auf die Seite bleibt der Ton gesperrt
    if (ctx.state === "suspended") void ctx.resume();
    const now = ctx.currentTime;
    for (const s of sounds.slice(0, 12)) {
      const v = VOICE[s.tone];
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = v.type;
      // Note 0 = Fis3 (185 Hz), je Stufe ein Halbton
      osc.frequency.value = 184.997 * 2 ** ((s.note + v.shift) / 12);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.18, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + v.length);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + v.length + 0.02);
    }
  } catch {
    // Kein Ton verfügbar
  }
}
