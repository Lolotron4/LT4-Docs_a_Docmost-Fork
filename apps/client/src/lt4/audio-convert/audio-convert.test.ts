import { describe, expect, it } from "vitest";
import { parseId3 } from "../music/music-file-meta";
import { buildId3, encodeWav, isLosslessAudio, mp3Bitrate } from "./audio-convert";

describe("Audio umwandeln", () => {
  it("schreibt gültiges WAV (16 Bit, Stereo, begrenzt)", () => {
    const wav = encodeWav([new Float32Array([0, 1, 2]), new Float32Array([-1, 0.5, -2])], 44100);
    const v = new DataView(wav.buffer);
    expect(new TextDecoder().decode(wav.subarray(0, 4))).toBe("RIFF");
    expect(v.getUint16(22, true)).toBe(2);
    expect(v.getUint32(24, true)).toBe(44100);
    expect(v.getUint32(40, true)).toBe(12);
    expect([0, 1, 2, 3, 4, 5].map((i) => v.getInt16(44 + i * 2, true))).toEqual([0, -32768, 32767, 16383, 32767, -32768]);
  });

  it("Titel und Interpret überstehen das Schreiben und Lesen", () => {
    expect(parseId3(buildId3("Quarantäne, Quarantäne", "Keim Life"))).toEqual({ title: "Quarantäne, Quarantäne", artist: "Keim Life" });
    expect(buildId3("", "")).toHaveLength(0);
  });

  it("halbiert die Bitrate bei Mono, außer bei Sprache", () => {
    expect(mp3Bitrate("standard", 2)).toBe(192);
    expect(mp3Bitrate("standard", 1)).toBe(96);
    expect(mp3Bitrate("speech", 1)).toBe(64);
  });

  it("erkennt unkomprimierte Dateien", () => {
    expect(isLosslessAudio("01_-_Intro.WAV")).toBe(true);
    expect(isLosslessAudio("lied.mp3")).toBe(false);
  });
});
