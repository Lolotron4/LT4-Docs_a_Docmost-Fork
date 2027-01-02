// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Musik für die Mini-Games: Jedes Spiel bekommt ein eigenes Stück. Es sind keine Aufnahmen, die Noten entstehen
// aus Stimmung, Tonart und einem festen Zufallswert je Spiel. Darum klingt ein Spiel immer gleich.
import { composeEpic } from "./music-epic";

export type Voice = "strings" | "spiccato" | "brass" | "choir" | "taiko" | "crash" | "pad" | "pluck" | "bell" | "lead" | "flute" | "keys" | "bass" | "kick" | "snare" | "hat" | "brush" | "rim";
/** t und d in Schlägen, n als MIDI-Nummer, g = Lautstärke 0–1 */
export interface Note {
  v: Voice;
  t: number;
  d: number;
  n: number;
  g: number;
}
export interface Tune {
  bpm: number;
  /** Länge der Schleife in Schlägen */
  beats: number;
  /** Tonart, für den Test */
  scale: number[];
  root: number;
  notes: Note[];
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];

interface Mood {
  bpm: [number, number];
  scale: number[];
  /** Stufen der Akkorde, ein Akkord je Takt */
  a: number[][];
  b: number[][];
  beats: 3 | 4;
  melody: Voice;
  octave: number;
  /** Rhythmen über einen Takt: Längen in Schlägen, negativ = Pause */
  rhythms: number[][];
  bass: "long" | "bounce" | "walk" | "pulse" | "waltz";
  chords: "pad" | "comp" | "arp" | "waltz";
  chordVoice: Voice;
  /** Schläge in Sechzehnteln: x = laut, o = leise */
  drums: Partial<Record<"kick" | "snare" | "hat" | "brush" | "rim", string>>;
  swing: number;
  seventh: boolean;
}
const MOODS: Record<string, Mood> = {
  // Brettspiele zum Nachdenken: ruhig, viel Luft
  calm: {
    bpm: [72, 82], scale: DORIAN, a: [[0, 3, 6, 0], [0, 5, 3, 4], [0, 2, 3, 0]], b: [[2, 6, 3, 4], [5, 2, 3, 4]], beats: 4, melody: "keys", octave: 5,
    rhythms: [[2, 1, 1], [3, 1], [1.5, 0.5, 2], [-1, 1, 2], [2, 2]], bass: "long", chords: "arp", chordVoice: "pluck", drums: {}, swing: 0, seventh: true,
  },
  // Kartentisch: Swing mit Besen
  casino: {
    bpm: [112, 126], scale: MAJOR, a: [[1, 4, 0, 5], [0, 5, 1, 4], [2, 5, 1, 4]], b: [[3, 6, 2, 5], [3, 4, 2, 5]], beats: 4, melody: "keys", octave: 5,
    rhythms: [[1.5, 0.5, 1, 1], [-0.5, 0.5, 1, 1.5, 0.5], [1, 0.5, 0.5, 2], [0.5, 1, 0.5, 2], [-1, 0.5, 0.5, 1.5, 0.5]], bass: "walk", chords: "comp", chordVoice: "keys",
    drums: { brush: "x...x.x.x...x.x.", rim: "....o.......o..." }, swing: 0.33, seventh: true,
  },
  // Gesellige Spiele: hüpfend und fröhlich
  jolly: {
    bpm: [108, 122], scale: MAJOR, a: [[0, 3, 4, 0], [0, 5, 3, 4], [0, 4, 5, 3]], b: [[3, 0, 3, 4], [5, 3, 0, 4]], beats: 4, melody: "flute", octave: 5,
    rhythms: [[1, 0.5, 0.5, 1, 1], [0.5, 0.5, 1, 0.5, 0.5, 1], [1.5, 0.5, 1, 1], [1, 1, 2], [0.5, 0.5, 0.5, 0.5, 2]], bass: "bounce", chords: "comp", chordVoice: "pluck",
    drums: { kick: "x.......x.......", rim: "....x.......x...", hat: "..o...o...o...o." }, swing: 0.12, seventh: false,
  },
  // Schnelle Spiele: Automatenhalle
  arcade: {
    bpm: [126, 140], scale: MINOR, a: [[0, 5, 2, 6], [0, 6, 5, 6], [0, 3, 5, 6]], b: [[5, 6, 0, 0], [3, 5, 6, 4]], beats: 4, melody: "lead", octave: 5,
    rhythms: [[0.5, 0.5, 0.5, 0.5, 1, 1], [0.75, 0.75, 0.5, 1, 1], [1, 0.5, 0.5, 0.5, 0.5, 1], [0.75, 0.75, 0.5, 2], [0.5, 1, 0.5, 1, 1]], bass: "pulse", chords: "arp", chordVoice: "pluck",
    drums: { kick: "x...x...x...x...", snare: "....x.......x...", hat: "..x...x...x...x." }, swing: 0, seventh: false,
  },
  // Netzwerke und Technik: gleichmäßig, elektronisch
  tech: {
    bpm: [106, 118], scale: DORIAN, a: [[0, 0, 3, 6], [0, 6, 3, 3], [0, 2, 6, 3]], b: [[5, 3, 0, 6], [2, 3, 6, 6]], beats: 4, melody: "bell", octave: 5,
    rhythms: [[1.5, 1.5, 1], [-0.5, 0.5, 1, 2], [0.75, 0.75, 1, 1.5], [2, 0.5, 0.5, 1], [-1, 1, 0.5, 1.5]], bass: "pulse", chords: "arp", chordVoice: "pluck",
    drums: { kick: "x.....x.x.......", snare: "....o.......o..o", hat: "x.o.x.o.x.o.x.oo" }, swing: 0, seventh: true,
  },
  // Weltall: weit und schwebend
  space: {
    bpm: [84, 94], scale: LYDIAN, a: [[0, 1, 0, 4], [0, 5, 1, 4], [0, 2, 1, 1]], b: [[5, 1, 2, 4], [2, 5, 1, 1]], beats: 4, melody: "bell", octave: 5,
    rhythms: [[2, 2], [3, 1], [1, 1, 2], [-1, 1.5, 1.5], [4]], bass: "long", chords: "arp", chordVoice: "bell", drums: { kick: "x.........o.....", hat: "....o.......o..." }, swing: 0, seventh: true,
  },
  // Abenteuer und Eroberung: Marsch
  quest: {
    bpm: [98, 110], scale: MINOR, a: [[0, 6, 5, 6], [0, 3, 0, 6], [0, 2, 6, 0]], b: [[2, 6, 5, 4], [5, 2, 6, 6]], beats: 4, melody: "flute", octave: 5,
    rhythms: [[1.5, 0.5, 1, 1], [1, 0.5, 0.5, 2], [1, 1, 1.5, 0.5], [2, 1, 1], [0.5, 0.5, 1, 2]], bass: "bounce", chords: "pad", chordVoice: "pad",
    drums: { kick: "x.......x.....o.", snare: "....o..oo...o.oo" }, swing: 0, seventh: false,
  },
  // Wasser und Blasen: langsamer Walzer
  dream: {
    bpm: [96, 108], scale: MAJOR, a: [[0, 5, 3, 4], [0, 2, 3, 0], [0, 4, 5, 3]], b: [[3, 2, 1, 4], [5, 2, 3, 4]], beats: 3, melody: "bell", octave: 5,
    rhythms: [[2, 1], [1, 1, 1], [1.5, 0.5, 1], [3], [-1, 1, 1]], bass: "waltz", chords: "waltz", chordVoice: "pluck", drums: {}, swing: 0, seventh: true,
  },
  // Rätsel: leise, gezupft, etwas geheimnisvoll
  mystery: {
    bpm: [88, 98], scale: MINOR, a: [[0, 3, 0, 4], [0, 5, 3, 4], [0, 0, 3, 6]], b: [[5, 2, 3, 4], [3, 6, 2, 5]], beats: 4, melody: "pluck", octave: 5,
    rhythms: [[0.5, 0.5, 1, 2], [-0.5, 0.5, 0.5, 0.5, 2], [1, 1, -1, 1], [1.5, 0.5, 2], [-1, 0.5, 0.5, 1, 1]], bass: "bounce", chords: "comp", chordVoice: "keys",
    drums: { rim: "......o.......o.", brush: "o...o...o...o..." }, swing: 0.2, seventh: false,
  },
};
/** Stimmung je Spiel; ein neues Spiel ohne Eintrag klingt fröhlich */
export const GAME_MOOD: Record<string, string> = {
  chess: "calm", checkers: "calm", mill: "calm", reversi: "calm", sudoku: "calm", dots: "calm", solitaire: "calm", pairs: "dream",
  poker: "casino", blackjack: "casino", backgammon: "casino", pool: "casino", fivedice: "casino", estate: "casino", stacks: "casino",
  ludo: "jolly", barricade: "jolly", colors: "jolly", stages: "jolly", elevens: "jolly", connect4: "jolly", tictactoe: "jolly", categories: "jolly", drawing: "jolly", golf: "jolly", quizduel: "jolly", merge: "jolly", gaps: "jolly", scratch: "jolly",
  pinball: "arcade", blocks: "arcade", snake: "arcade", bricks: "arcade", land: "arcade", typing: "arcade", scrap: "arcade", post: "arcade",
  bitbattle: "tech", subnets: "tech", ports: "tech", cables: "tech", defense: "tech", clicker: "tech", dataworks: "tech", coldaisle: "tech", tycoon: "tech", sweep: "arcade", dash: "arcade", patterns: "dream", heap: "tech", vault: "jolly", firewall: "tech",
  planets: "space", starwatch: "space", conquest: "quest", battleship: "quest", craters: "quest", march: "quest", runes: "quest", duel: "quest", feud: "quest",
  water: "dream", bubbles: "dream",
  redphone: "mystery", hangman: "mystery", codebreaker: "mystery", cipher: "mystery", mines: "mystery", crates: "mystery", outbreak: "mystery",
};

function random(text: string) {
  let h = 2166136261;
  for (const x of text) h = Math.imul(h ^ x.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let x = Math.imul(h ^ (h >>> 15), 1 | h);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ausgeschriebene Stücke statt der berechneten */
const WRITTEN: Record<string, () => Tune> = { feud: composeEpic };
/** Frühere Stücke bleiben im Album: eigene Kennung (nur a-z und 0-9, siehe music-lists.rules.ts) und Spiel */
export const OLD_TUNES: Record<string, string> = { feudv1: "feud" };

export function composeTune(id: string): Tune {
  if (WRITTEN[id]) return WRITTEN[id]();
  const game = OLD_TUNES[id] ?? id;
  const mood = MOODS[GAME_MOOD[game] ?? "jolly"];
  const rng = random(`lt4-${game}`);
  const pick = <T,>(list: T[]): T => list[Math.floor(rng() * list.length)];
  const { scale, beats: bar } = mood;
  const root = 55 + Math.floor(rng() * 9) - 7; // tiefe Lage, der Bass liegt noch eine Oktave darunter
  const bpm = Math.round(mood.bpm[0] + rng() * (mood.bpm[1] - mood.bpm[0]));
  const tone = (degree: number) => root + scale[((degree % 7) + 7) % 7] + 12 * Math.floor(degree / 7);
  const inChord = (degree: number, chord: number) => [0, 2, 4].includes((((degree - chord) % 7) + 7) % 7);
  const progA = pick(mood.a);
  const progB = pick(mood.b);

  // Melodie: ein Motiv über zwei Takte, das wiederkehrt und sich an den Akkord anpasst
  type Step = { t: number; d: number; degree: number };
  const phrase = (prog: number[], final: boolean, seed: { rhythm: number[][]; moves: number[]; start: number }): Step[] => {
    const out: Step[] = [];
    let at = seed.start;
    let k = 0;
    prog.forEach((chord, b) => {
      const last = b === prog.length - 1;
      const rhythm = last ? [bar - 1, -1] : seed.rhythm[b % 2];
      let t = 0;
      for (const len of rhythm) {
        if (len > 0) {
          at += seed.moves[k++ % seed.moves.length];
          // im Umfang von gut einer Oktave bleiben
          if (at > 8) at -= 4;
          if (at < -2) at += 4;
          if (last && final) at = [0, 7].reduce((x, y) => (Math.abs(y - at) < Math.abs(x - at) ? y : x));
          const strong = t % 2 === 0 || len >= 1.5;
          if (strong) for (const step of [0, 1, -1, 2, -2]) if (inChord(at + step, chord)) { at += step; break; }
          out.push({ t: b * bar + t, d: len, degree: at });
        }
        t += Math.abs(len);
      }
    });
    return out;
  };
  const seedOf = () => ({ rhythm: [pick(mood.rhythms), pick(mood.rhythms)], moves: Array.from({ length: 7 }, () => pick([-2, -1, -1, 1, 1, 2, 0, 3])), start: pick([0, 2, 4]) });
  const [one, two] = [seedOf(), seedOf()];
  const tuneA = phrase(progA, false, one);
  const tuneEnd = phrase([...progA.slice(0, 3), 0], true, one);
  const tuneB = phrase(progB, false, two);

  const notes: Note[] = [];
  const add = (v: Voice, t: number, d: number, n: number, g: number) => notes.push({ v, t: swing(t), d, n, g });
  const swing = (t: number) => (Math.abs((t % 1) - 0.5) < 0.01 ? t + mood.swing / 2 : t);
  let at = 0;
  const part = (prog: number[], tune: Step[] | null, layer: { chords: boolean; drums: boolean; bass: boolean; high?: boolean }) => {
    prog.forEach((chord, b) => {
      const t0 = at + b * bar;
      const voices = [0, 2, 4, ...(mood.seventh ? [6] : [])].map((x) => tone(chord + x)).map((n) => (n > root + 14 ? n - 12 : n)).sort((x, y) => x - y);
      if (layer.chords) {
        if (mood.chords === "pad") voices.forEach((n) => add("pad", t0, bar, n, 0.5));
        else if (mood.chords === "comp") for (const [t, d] of rng() < 0.5 ? [[1, 0.4], [2.5, 0.4]] : [[1, 0.4], [3, 0.4]]) voices.slice(-3).forEach((n) => add(mood.chordVoice, t0 + t, d, n + 12, 0.32));
        else if (mood.chords === "waltz") for (const t of [1, 2]) voices.slice(-3).forEach((n) => add(mood.chordVoice, t0 + t, 0.7, n + 12, 0.3));
        else {
          const run = [...voices, voices[0] + 12];
          for (let i = 0; i < bar * 2; i++) add(mood.chordVoice, t0 + i / 2, 0.8, run[[0, 2, 1, 3, 2, 4, 3, 1][i % 8] % run.length] + 12, i % 4 ? 0.26 : 0.36);
          voices.forEach((n) => add("pad", t0, bar, n, 0.28));
        }
      }
      if (layer.bass) {
        const low = tone(chord) - (tone(chord) - root >= 7 ? 24 : 12);
        const fifth = low + (tone(chord + 4) - tone(chord));
        const next = tone(prog[(b + 1) % prog.length]) - (tone(prog[(b + 1) % prog.length]) - root >= 7 ? 24 : 12);
        if (mood.bass === "long") add("bass", t0, bar * 0.95, low, 0.6);
        else if (mood.bass === "waltz") add("bass", t0, 1.4, b % 2 ? fifth : low, 0.6);
        else if (mood.bass === "bounce") [low, fifth].forEach((n, i) => add("bass", t0 + i * 2, 0.9, n, 0.65));
        else if (mood.bass === "walk") {
          const third = low + (tone(chord + 2) - tone(chord));
          // Der vierte Schlag führt mit einem Leiterton zum nächsten Grundton
          const steps = scale.flatMap((x) => [x + root - 36, x + root - 24, x + root - 12, x + root]).filter((n) => n !== next);
          const lead = steps.reduce((x, y) => (Math.abs(y - next) < Math.abs(x - next) ? y : x));
          [low, third, fifth, lead].forEach((n, i) => add("bass", t0 + i, 0.92, n, 0.6));
        } else for (let i = 0; i < bar * 2; i++) add("bass", t0 + i / 2, 0.42, i % 8 === 6 ? fifth : low, i % 2 ? 0.45 : 0.62);
      }
      if (layer.drums) {
        for (const [v, line] of Object.entries(mood.drums)) {
          [...line!].forEach((x, i) => x !== "." && add(v as Voice, t0 + i / 4, 0.2, 0, x === "x" ? 0.6 : 0.3));
        }
      }
    });
    tune?.forEach((s) => add(mood.melody, at + s.t, s.d * 0.95, tone(s.degree) + 12 * (mood.octave - 4) + (layer.high ? 12 : 0), layer.high ? 0.4 : 0.55));
    at += prog.length * bar;
  };
  const end = [...progA.slice(0, 3), 0];
  const full = { chords: true, drums: true, bass: true };
  part(progA, null, { chords: true, drums: false, bass: false });
  part(progA, tuneA, { chords: true, drums: false, bass: true });
  part(end, tuneEnd, full);
  part(progB, tuneB, full);
  part(end, tuneEnd, full);
  // Zwischenspiel ohne Melodie
  part(progB, null, { chords: true, drums: false, bass: true });
  part(progA, null, full);
  part(progA, tuneA, { ...full, high: true });
  part(progB, tuneB, full);
  part(end, tuneEnd, full);
  notes.sort((x, y) => x.t - y.t);
  return { bpm, beats: at, scale, root, notes };
}
