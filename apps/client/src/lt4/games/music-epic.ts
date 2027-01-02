// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Ausgeschriebenes Stück für "Ewige Feinde": großes Orchester mit treibendem Schlagwerk. Eigene Melodie, keine Vorlage.
// Aufbau in Takten: Auftakt 8, Thema 16, Mittelteil 16, Ruhe 8, Anlauf 8, Höhepunkt 32, Rückkehr 4
import type { Note, Tune, Voice } from "./music-tunes";

const SCALE = [0, 2, 3, 5, 7, 8, 10];
/** D in der tiefen Lage */
const ROOT = 50;
const BAR = 4;
const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 10 }; // B = b, das Stück steht in d-Moll
const CHORDS: Record<string, number[]> = { Dm: [50, 53, 57], Bb: [46, 50, 53], F: [53, 57, 60], C: [48, 52, 55], Gm: [55, 58, 62], Am: [45, 48, 52] };

/** "D5:1.5 A4:.5 | …" in Töne mit Anfang und Länge, "-" = Pause */
const score = (text: string) =>
  text.split("|").flatMap((bar, b) => {
    let t = b * BAR;
    return bar.trim().split(/\s+/).flatMap((x) => {
      const [name, len] = x.split(":");
      const from = t;
      t += Number(len);
      return name === "-" ? [] : [{ t: from, d: Number(len), n: NAMES[name[0]] + 12 * (Number(name[1]) + 1) }];
    });
  });

const THEME = score(
  "D5:1.5 A4:.5 D5:1 E5:.5 F5:.5 | F5:1.5 E5:.5 D5:1 B4:1 | C5:1.5 F5:.5 A5:1.5 G5:.5 | G5:1 E5:.5 F5:.5 E5:1 C5:1 |" +
  "D5:1.5 A4:.5 D5:1 F5:.5 A5:.5 | B5:1.5 A5:.5 F5:2 | G5:1 A5:.5 B5:.5 A5:.5 G5:.5 F5:1 | E5:1 F5:.5 G5:.5 E5:2 |" +
  "D5:1.5 A4:.5 D5:1 E5:.5 F5:.5 | F5:1.5 E5:.5 D5:1 B4:1 | C5:1.5 F5:.5 A5:1.5 G5:.5 | G5:1 E5:.5 F5:.5 G5:1 C6:1 |" +
  "D6:1.5 C6:.5 A5:1 F5:1 | B5:1.5 A5:.5 G5:1 F5:1 | G5:1 F5:.5 G5:.5 A5:1 C6:1 | D6:3 -:1",
);
const THEME_CHORDS = "Dm Bb F C Dm Bb Gm C Dm Bb F C Dm Bb C Dm".split(" ");
const SONG = score(
  "D5:3 F5:1 | E5:3 G5:1 | F5:2 A5:2 | A5:3 G5:.5 F5:.5 | D5:2 F5:1 B5:1 | G5:2 C6:1.5 B5:.5 | A5:3 F5:1 | G5:2 E5:2 |" +
  "D5:3 F5:1 | E5:2 G5:2 | F5:1 A5:1 D6:2 | C6:3 A5:1 | B5:2 A5:1 G5:1 | F5:2 D5:2 | E5:2 F5:1 G5:1 | E5:1 G5:1 C6:2",
);
const SONG_CHORDS = "Bb C Dm Dm Bb C F C Bb C Dm F Gm Bb C C".split(" ");
const CALM = score("A5:2 F5:1 E5:1 | D5:3 -:1 | F5:2 C5:1 A4:1 | E5:3 -:1 | A5:2 B5:1 A5:1 | G5:2 F5:2 | E5:2 D5:1 E5:1 | E5:3 -:1");
const CALM_CHORDS = "Dm Bb F C Dm Gm Am Am".split(" ");

/** Gleicht die Lautstärke an die anderen Stücke an */
const LEVEL = 0.68;

interface Layer {
  /** Achtelkette der Streicher: leise, voll oder aus */
  run: 0 | 1 | 2;
  /** stehende Klänge */
  wide: Voice[];
  bass: "long" | "gallop";
  drums: "none" | "heart" | "war" | "charge";
  horns?: boolean;
}

export function composeEpic(): Tune {
  const notes: Note[] = [];
  const add = (v: Voice, t: number, d: number, n: number, g: number) => notes.push({ v, t, d, n, g: g * LEVEL });
  let at = 0;
  const hits = (v: Voice, t0: number, line: string, loud: number) => [...line].forEach((x, i) => x !== "." && add(v, t0 + i / 4, 0.25, 0, x === "x" ? loud : loud * 0.45));
  const part = (chords: string[], layer: Layer) => {
    chords.forEach((name, b) => {
      const t0 = at + b * BAR;
      const chord = CHORDS[name];
      const low = chord[0] - (chord[0] >= 53 ? 24 : 12);
      if (layer.run) {
        const steps = [chord[0], chord[2], chord[0] + 12, chord[2], chord[1] + 12, chord[2], chord[0] + 12, chord[2]];
        steps.forEach((n, i) => {
          add("spiccato", t0 + i / 2, 0.3, n, i % 4 ? 0.42 : 0.62);
          if (layer.run === 2) {
            add("spiccato", t0 + i / 2, 0.3, n + 12, i % 4 ? 0.28 : 0.42);
            // Sechzehntel dazwischen treiben voran
            if (i % 2) add("spiccato", t0 + i / 2 + 0.25, 0.2, n + 12, 0.24);
          }
        });
      }
      for (const v of layer.wide) chord.forEach((n) => add(v, t0, BAR, v === "choir" ? n + 12 : n, v === "choir" ? 0.5 : 0.2));
      if (layer.horns) for (const [t, d] of [[0, 1.4], [1.5, 0.4], [2, 1.8]]) [chord[0], chord[2]].forEach((n) => add("brass", t0 + t, d, n, 0.34));
      if (layer.bass === "long") add("bass", t0, BAR * 0.96, low, 0.42);
      else for (let i = 0; i < 4; i++) for (const [t, g] of [[0, 0.44], [0.5, 0.3], [0.75, 0.32]]) add("bass", t0 + i + t, t ? 0.22 : 0.42, low, g);
      const last = b % 4 === 3;
      if (layer.drums === "heart") hits("taiko", t0, last ? "x..o....x.o.x.xx" : "x..o....x..o....", 0.55);
      if (layer.drums === "war" || layer.drums === "charge") {
        hits("taiko", t0, last ? "x..x..x.x.xxx.xx" : "x..x..x.x..x..o.", 0.7);
        hits("snare", t0, last ? "....x..o....xoxx" : "....x..o....x.oo", 1.1);
      }
      if (layer.drums === "charge") {
        hits("kick", t0, "x...x...x...x...", 0.5);
        hits("hat", t0, "..x...x...x...x.", 0.6);
      }
    });
  };
  const sing = (tune: ReturnType<typeof score>, v: Voice, up: number, g: number) => tune.forEach((x) => add(v, at + x.t, x.d * 0.95, x.n + up, g));
  const crash = (bar = 0, g = 0.6) => add("crash", at + bar * BAR, 2, 0, g);

  // Auftakt: Trommeln und tiefe Streicher, Hörner melden sich
  const call = "Dm Dm Bb C".split(" ");
  part(call, { run: 1, wide: [], bass: "long", drums: "heart" });
  at += 16;
  part(call, { run: 1, wide: ["strings"], bass: "long", drums: "heart" });
  sing(score("D4:3 F4:1 | A4:4 | B4:2 A4:1 F4:1 | G4:2 C5:2"), "brass", 0, 0.6);
  at += 16;
  // Thema
  crash();
  part(THEME_CHORDS, { run: 1, wide: ["strings"], bass: "gallop", drums: "war" });
  sing(THEME, "brass", 0, 0.72);
  sing(THEME, "brass", -12, 0.4);
  crash(8, 0.45);
  at += 64;
  // Mittelteil: weite Streicher und Chor
  crash();
  part(SONG_CHORDS, { run: 2, wide: ["choir"], bass: "gallop", drums: "war" });
  sing(SONG, "strings", 0, 0.85);
  sing(SONG, "strings", 12, 0.4);
  crash(8, 0.45);
  at += 64;
  // Ruhe
  crash(0, 0.35);
  part(CALM_CHORDS, { run: 0, wide: ["choir", "strings"], bass: "long", drums: "none" });
  sing(CALM, "bell", 0, 0.6);
  at += 32;
  // Anlauf: jede Trommel dichter und lauter
  const climb = "Dm Bb Gm Am Bb C C C".split(" ");
  part(climb, { run: 1, wide: ["strings"], bass: "long", drums: "none" });
  sing(score("D4:2 E4:2 | F4:4 | G4:2 A4:1 B4:1 | A4:4 | D5:2 E5:1 F5:1 | E5:2 F5:1 G5:1 | G5:4 | G5:2 C6:2"), "brass", 0, 0.6);
  for (let i = 0; i < 8 * BAR; i++) {
    const loud = 0.25 + (0.45 * i) / (8 * BAR);
    add("taiko", at + i, 0.25, 0, loud);
    const fast = i < 16 ? 2 : 4;
    for (let k = 0; k < fast; k++) add("snare", at + i + k / fast, 0.2, 0, loud * (k ? 0.9 : 1.4));
  }
  at += 32;
  // Höhepunkt: alles zusammen
  const full: Layer = { run: 2, wide: ["choir"], bass: "gallop", drums: "charge", horns: true };
  crash(0, 0.8);
  part(THEME_CHORDS, full);
  sing(THEME, "brass", 0, 0.8);
  sing(THEME, "strings", 12, 0.6);
  for (const b of [4, 8, 12]) crash(b, 0.5);
  at += 64;
  crash(0, 0.8);
  part(SONG_CHORDS, full);
  sing(SONG, "strings", 12, 0.6);
  sing(SONG, "brass", 0, 0.72);
  for (const b of [4, 8, 12]) crash(b, 0.5);
  at += 64;
  // Rückkehr zum Anfang
  crash(0, 0.8);
  part(["Dm", "Dm", "Dm", "Dm"], { run: 0, wide: ["choir", "strings"], bass: "long", drums: "heart" });
  sing(score("D5:4 | A4:4 | D4:6"), "brass", 0, 0.6);
  at += 16;
  notes.sort((x, y) => x.t - y.t);
  return { bpm: 146, beats: at, scale: SCALE, root: ROOT, notes };
}
