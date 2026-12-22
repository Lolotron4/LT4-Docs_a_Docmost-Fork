import { describe, expect, it } from "vitest";
import { NB_INSTRUMENTS } from "@docmost/editor-ext";
import { pitchRate, renderInstrument } from "./nb-synth";
import { encodeWav } from "./nb-player";

const SR = 44100;

/** Stärke einer Frequenz (Goertzel) */
function level(data: Float32Array, f: number) {
  const n = Math.min(data.length, 16384);
  const w = 2 * Math.cos((2 * Math.PI * f) / SR);
  let a = 0;
  let b = 0;
  for (let k = 0; k < n; k++) [a, b] = [data[k] + w * a - b, a];
  return a * a + b * b - w * a * b;
}

describe("Notenblock-Klänge", () => {
  NB_INSTRUMENTS.forEach((ins, i) => {
    it(`${ins.id} ist hörbar, übersteuert nicht und endet leise`, () => {
      const data = renderInstrument(i, SR);
      const peak = data.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      expect(peak).toBeGreaterThan(0.2);
      expect(peak).toBeLessThanOrEqual(1);
      expect(Math.abs(data[data.length - 1])).toBeLessThan(0.001);
    });

    if (!ins.drum) {
      it(`${ins.id} ist sauber gestimmt`, () => {
        const f = 369.994 * 2 ** ins.octave;
        const data = renderInstrument(i, SR);
        const cent = (c: number) => level(data, f * 2 ** (c / 1200));
        // Der Grundton muss klar stärker sein als ein Halbton daneben
        expect(cent(0)).toBeGreaterThan(cent(100) * 2);
        expect(cent(0)).toBeGreaterThan(cent(-100) * 2);
      });
    }
  });

  it("stimmt wie im Spiel: 12 Klicks = eine Oktave", () => {
    expect(pitchRate(12)).toBe(1);
    expect(pitchRate(24)).toBe(2);
    expect(pitchRate(0)).toBe(0.5);
  });

  it("schreibt gültige WAV-Dateien", () => {
    const v = new DataView(encodeWav(Float32Array.from([0, 1, -1, 2]), SR));
    expect(v.byteLength).toBe(52);
    expect(v.getUint32(40, true)).toBe(8);
    expect([0, 2, 4, 6].map((o) => v.getInt16(44 + o, true))).toEqual([0, 32767, -32767, 32767]);
  });
});
