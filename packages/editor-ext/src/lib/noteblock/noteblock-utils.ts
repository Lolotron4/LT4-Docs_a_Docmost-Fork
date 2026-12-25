// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Rechenkern des Notenblock-Blocks: Instrumente, Speicherformat der Noten,
 * Redstone-Takt und Materialliste. Ohne DOM, läuft auch auf dem Server.
 *
 * Eine Note hat einen Schritt (t), ein Instrument (i) und eine Tonhöhe (p,
 * 0–24 = Anzahl Rechtsklicks auf den Notenblock). Pro Schritt darf jedes
 * Instrument mehrere Tonhöhen gleichzeitig spielen.
 */

export interface NbNote {
  t: number;
  i: number;
  p: number;
}

export interface NbInstrument {
  /** Name des Klangs im Spiel (note_block.<id>) */
  id: string;
  name: string;
  /** Englischer Name = Übersetzungsschlüssel in der Oberfläche */
  nameKey: string;
  block: string;
  blockKey: string;
  /** Verschiebung in Oktaven gegenüber der Harfe (F♯3–F♯5) */
  octave: number;
  drum?: boolean;
  /** Farbe der Noten im Raster */
  color: string;
}

/** Reihenfolge wie in Note Block Studio (IDs 0–19 im .nbs-Format v6). */
export const NB_INSTRUMENTS: NbInstrument[] = [
  { id: 'harp', name: 'Harfe', nameKey: 'Harp', block: 'Erde (oder anderer Block)', blockKey: 'Dirt (or any other block)', octave: 0, color: '#3b82f6' },
  { id: 'bass', name: 'Bass', nameKey: 'Bass', block: 'Holz', blockKey: 'Wood', octave: -2, color: '#7c3aed' },
  { id: 'basedrum', name: 'Große Trommel', nameKey: 'Bass drum', block: 'Stein', blockKey: 'Stone', octave: 0, drum: true, color: '#dc2626' },
  { id: 'snare', name: 'Kleine Trommel', nameKey: 'Snare drum', block: 'Sand', blockKey: 'Sand', octave: 0, drum: true, color: '#ca8a04' },
  { id: 'hat', name: 'Hi-Hat', nameKey: 'Hi-hat', block: 'Glas', blockKey: 'Glass', octave: 0, drum: true, color: '#7c8aa0' },
  { id: 'guitar', name: 'Gitarre', nameKey: 'Guitar', block: 'Wolle', blockKey: 'Wool', octave: -1, color: '#92522a' },
  { id: 'flute', name: 'Flöte', nameKey: 'Flute', block: 'Ton', blockKey: 'Clay', octave: 1, color: '#0d9488' },
  { id: 'bell', name: 'Glocke', nameKey: 'Bell', block: 'Goldblock', blockKey: 'Gold block', octave: 2, color: '#eab308' },
  { id: 'chime', name: 'Glockenspiel', nameKey: 'Chime', block: 'Packeis', blockKey: 'Packed ice', octave: 2, color: '#38bdf8' },
  { id: 'xylophone', name: 'Xylofon', nameKey: 'Xylophone', block: 'Knochenblock', blockKey: 'Bone block', octave: 2, color: '#c2a878' },
  { id: 'iron_xylophone', name: 'Eisen-Xylofon', nameKey: 'Iron xylophone', block: 'Eisenblock', blockKey: 'Iron block', octave: 0, color: '#64748b' },
  { id: 'cow_bell', name: 'Kuhglocke', nameKey: 'Cow bell', block: 'Seelensand', blockKey: 'Soul sand', octave: 1, color: '#6b4f3a' },
  { id: 'didgeridoo', name: 'Didgeridoo', nameKey: 'Didgeridoo', block: 'Kürbis', blockKey: 'Pumpkin', octave: -2, color: '#ea7317' },
  { id: 'bit', name: '8-Bit', nameKey: 'Bit', block: 'Smaragdblock', blockKey: 'Emerald block', octave: 0, color: '#22c55e' },
  { id: 'banjo', name: 'Banjo', nameKey: 'Banjo', block: 'Strohballen', blockKey: 'Hay bale', octave: 0, color: '#a3a312' },
  { id: 'pling', name: 'Pling (E-Piano)', nameKey: 'Pling', block: 'Leuchtstein', blockKey: 'Glowstone', octave: 0, color: '#d946ef' },
  { id: 'trumpet', name: 'Trompete', nameKey: 'Trumpet', block: 'Kupferblock', blockKey: 'Copper block', octave: 0, color: '#e2725b' },
  { id: 'trumpet_exposed', name: 'Trompete (angelaufen)', nameKey: 'Trumpet (exposed)', block: 'Angelaufener Kupferblock', blockKey: 'Exposed copper', octave: 0, color: '#b9836b' },
  { id: 'trumpet_weathered', name: 'Trompete (verwittert)', nameKey: 'Trumpet (weathered)', block: 'Verwitterter Kupferblock', blockKey: 'Weathered copper', octave: -1, color: '#6a9a74' },
  { id: 'trumpet_oxidized', name: 'Trompete (oxidiert)', nameKey: 'Trumpet (oxidized)', block: 'Oxidierter Kupferblock', blockKey: 'Oxidized copper', octave: -1, color: '#3f9e8a' },
];

export const NB_PITCHES = 25;
export const NB_MAX_TICKS = 12000;
export const NB_MAX_NOTES = 10000;
export const NB_MIN_TEMPO = 1;
export const NB_MAX_TEMPO = 20;
export const NB_DEFAULT_TEMPO = 5;
export const NB_BAR_OPTIONS = [8, 12, 16, 24, 32];
export const NB_DEFAULT_BAR = 16;

const KEY_T = NB_INSTRUMENTS.length * NB_PITCHES;

/** Eindeutige, sortierbare Zahl pro Note */
export const nbKey = (n: NbNote) => n.t * KEY_T + n.i * NB_PITCHES + n.p;
export const nbFromKey = (k: number): NbNote => ({
  t: Math.floor(k / KEY_T),
  i: Math.floor((k % KEY_T) / NB_PITCHES),
  p: k % NB_PITCHES,
});

const isInt = (v: number, min: number, max: number) => Number.isInteger(v) && v >= min && v <= max;
export const nbValid = (n: NbNote) =>
  isInt(n.t, 0, NB_MAX_TICKS - 1) && isInt(n.i, 0, NB_INSTRUMENTS.length - 1) && isInt(n.p, 0, NB_PITCHES - 1);

/** Sortiert, ohne Doppelte und Ungültige, auf die Höchstzahl begrenzt */
export function normalizeNbNotes(notes: NbNote[]): NbNote[] {
  const keys = new Set<number>();
  for (const n of notes) if (nbValid(n)) keys.add(nbKey(n));
  return [...keys]
    .sort((a, b) => a - b)
    .slice(0, NB_MAX_NOTES)
    .map(nbFromKey);
}

/** "0:0c1c;4:0e" = Schritt : (Instrument, Tonhöhe je ein Zeichen zur Basis 36) */
export function encodeNbNotes(notes: NbNote[]): string {
  const parts: string[] = [];
  let tick = -1;
  for (const n of normalizeNbNotes(notes)) {
    const code = n.i.toString(36) + n.p.toString(36);
    if (n.t === tick) parts[parts.length - 1] += code;
    else {
      tick = n.t;
      parts.push(`${tick}:${code}`);
    }
  }
  return parts.join(';');
}

export function decodeNbNotes(raw: unknown): NbNote[] {
  if (typeof raw !== 'string' || !raw) return [];
  const out: NbNote[] = [];
  for (const part of raw.split(';')) {
    const m = /^(\d{1,5}):((?:[0-9a-z]{2})+)$/.exec(part);
    if (!m) continue;
    const t = Number(m[1]);
    for (let k = 0; k < m[2].length; k += 2) {
      out.push({ t, i: parseInt(m[2][k], 36), p: parseInt(m[2][k + 1], 36) });
    }
    if (out.length > NB_MAX_NOTES * 2) break;
  }
  return normalizeNbNotes(out);
}

export function clampNbTempo(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return NB_DEFAULT_TEMPO;
  return Math.round(Math.min(NB_MAX_TEMPO, Math.max(NB_MIN_TEMPO, n)) * 1000) / 1000;
}

export function clampNbBar(v: unknown): number {
  const n = Number(v);
  return NB_BAR_OPTIONS.includes(n) ? n : NB_DEFAULT_BAR;
}

/** Lautstärke je Instrument in Prozent; nur Abweichungen von 100 werden gespeichert */
export type NbVolumes = Record<string, number>;

export function normalizeNbVolumes(raw: unknown): NbVolumes {
  const out: NbVolumes = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const ins of NB_INSTRUMENTS) {
    const v = Number((raw as any)[ins.id] ?? 100);
    if (Number.isFinite(v) && v !== 100) out[ins.id] = Math.round(Math.min(100, Math.max(0, v)));
  }
  return out;
}

/** Länge in Schritten, auf ganze Takte aufgerundet (dort springt die Schleife zurück) */
export function nbSongLength(notes: NbNote[], bar: number): number {
  if (!notes.length) return 0;
  const last = notes.reduce((m, n) => Math.max(m, n.t), 0);
  return Math.ceil((last + 1) / bar) * bar;
}

const SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

/** Tonname wie "F♯3"; german = H statt B */
export function nbNoteName(instrument: number, pitch: number, german = false): string {
  const midi = 54 + pitch + 12 * (NB_INSTRUMENTS[instrument]?.octave ?? 0);
  const name = SHARP[midi % 12];
  return `${german && name === 'B' ? 'H' : name}${Math.floor(midi / 12) - 1}`;
}

export const nbIsSharp = (pitch: number) => SHARP[(54 + pitch) % 12].length > 1;

/** Farbe zur Tonhöhe: läuft über die zwei Oktaven einmal durch den Farbkreis (Grün – Rot – Blau – Grün) */
export function nbPitchColor(pitch: number): string {
  const f = pitch / 24;
  const c = (shift: number) =>
    Math.round(Math.min(1, Math.max(0, Math.sin((f + shift) * 2 * Math.PI) * 0.65 + 0.35)) * 255);
  return `rgb(${c(0)}, ${c(1 / 3)}, ${c(2 / 3)})`;
}

// ---------------------------------------------------------------------------
// Bauplan: Redstone-Takt
// ---------------------------------------------------------------------------

/** Tempos, die sich mit Verstärkern genau bauen lassen (1–4 Redstone-Ticks je Schritt) */
export const NB_REDSTONE_TEMPOS = [10, 5, 10 / 3, 2.5];

export interface NbStep {
  t: number;
  notes: NbNote[];
  /** Verzögerung seit dem vorigen Schritt in Redstone-Ticks (0,1 s) */
  delay: number;
  /** Nötige Verstärker mit ihrer Stufe (1–4) */
  repeaters: number[];
}

export function nbRepeaters(delay: number): number[] {
  const out: number[] = [];
  for (let rest = delay; rest > 0; rest -= 4) out.push(Math.min(4, rest));
  return out;
}

export function nbSteps(notes: NbNote[], tempo: number): { steps: NbStep[]; exact: boolean } {
  const per = 10 / tempo;
  const steps: NbStep[] = [];
  let exact = true;
  let prev = 0;
  let first: number | null = null;
  for (const n of notes) {
    const last = steps[steps.length - 1];
    if (last && last.t === n.t) {
      last.notes.push(n);
      continue;
    }
    if (first === null) first = n.t;
    const raw = (n.t - first) * per;
    const at = Math.round(raw);
    if (Math.abs(raw - at) > 0.05 || (last && at === prev)) exact = false;
    steps.push({ t: n.t, notes: [n], delay: at - prev, repeaters: nbRepeaters(at - prev) });
    prev = at;
  }
  return { steps, exact };
}

export interface NbMaterials {
  noteBlocks: number;
  repeaters: number;
  /** Instrument-Nummer -> Anzahl der Blöcke darunter */
  bases: { i: number; count: number }[];
}

export function nbMaterials(notes: NbNote[], tempo: number): NbMaterials {
  const count = new Map<number, number>();
  for (const n of notes) count.set(n.i, (count.get(n.i) ?? 0) + 1);
  const { steps } = nbSteps(notes, tempo);
  return {
    noteBlocks: notes.length,
    repeaters: steps.reduce((s, x) => s + x.repeaters.length, 0),
    bases: [...count.entries()].map(([i, c]) => ({ i, count: c })).sort((a, b) => b.count - a.count || a.i - b.i),
  };
}

export function noteblockToPlainText(attrs: { title?: string; notes?: unknown; tempo?: unknown }): string {
  const notes = decodeNbNotes(attrs.notes);
  const used = nbMaterials(notes, clampNbTempo(attrs.tempo)).bases.map((b) => NB_INSTRUMENTS[b.i].name);
  const tempo = String(Math.round(clampNbTempo(attrs.tempo) * 100) / 100).replace('.', ',');
  const head = `Notenblock-Musik${attrs.title ? `: ${attrs.title}` : ''}`;
  if (!notes.length) return `${head} (leer)`;
  return `${head} (${notes.length} ${notes.length === 1 ? 'Note' : 'Noten'}, ${tempo} Schritte/s; ${used.join(', ')})`;
}

// ---------------------------------------------------------------------------
// Beispiele (gemeinfreie Melodien, eigene Bearbeitung)
// ---------------------------------------------------------------------------

export interface NbSong {
  title: string;
  author: string;
  tempo: number;
  bar: number;
  loop: boolean;
  notes: NbNote[];
}

export type NbExampleId = 'ode' | 'entchen' | 'beat';

const melody = (i: number, step: number, seq: [number | null, number][]): NbNote[] => {
  const out: NbNote[] = [];
  let t = 0;
  for (const [p, len] of seq) {
    if (p !== null) out.push({ t: t * step, i, p });
    t += len;
  }
  return out;
};

export function noteblockExample(id: NbExampleId): NbSong {
  if (id === 'entchen') {
    // G-Dur; g1 = 1 Klick
    const [g, a, h, c, d, e] = [1, 3, 5, 6, 8, 10];
    const line: [number, number][] = [
      [g, 1], [a, 1], [h, 1], [c, 1], [d, 2], [d, 2],
      [e, 1], [e, 1], [e, 1], [e, 1], [d, 4],
      [e, 1], [e, 1], [e, 1], [e, 1], [d, 4],
      [c, 1], [c, 1], [c, 1], [c, 1], [h, 2], [h, 2],
      [a, 1], [a, 1], [a, 1], [a, 1], [g, 4],
    ];
    const bass = [g, g, c, g, c, g, d, g, d, g].flatMap((p, k) => [{ t: k * 8, i: 1, p }]);
    return {
      title: 'Alle meine Entchen', author: 'Volkslied', tempo: 5, bar: 16, loop: false,
      notes: normalizeNbNotes([...melody(0, 2, line), ...bass]),
    };
  }
  if (id === 'beat') {
    const notes: NbNote[] = [];
    for (let bar = 0; bar < 4; bar++) {
      const o = bar * 16;
      for (const t of [0, 6, 8]) notes.push({ t: o + t, i: 2, p: 10 });
      for (const t of [4, 12]) notes.push({ t: o + t, i: 3, p: 12 });
      for (let t = 0; t < 16; t += 2) notes.push({ t: o + t, i: 4, p: 14 });
      const root = [6, 3, 11, 13][bar];
      for (const t of [0, 3, 6, 10]) notes.push({ t: o + t, i: 1, p: root });
      [0, 3, 7, 12, 7, 3].forEach((d, k) => {
        // Moll-Dreiklang auf C und A, Dur auf F und G
        const step = bar > 1 && d === 3 ? 4 : d;
        notes.push({ t: o + k * 2 + 2, i: 13, p: (root + step) % 25 });
      });
    }
    return { title: 'Beat', author: 'LT4-Docs', tempo: 10, bar: 16, loop: true, notes: normalizeNbNotes(notes) };
  }
  // D-Dur; d = 8 Klicks
  const [a0, d, e, fis, g, a] = [3, 8, 10, 12, 13, 15];
  const a1: [number, number][] = [
    [fis, 2], [fis, 2], [g, 2], [a, 2], [a, 2], [g, 2], [fis, 2], [e, 2],
    [d, 2], [d, 2], [e, 2], [fis, 2], [fis, 3], [e, 1], [e, 4],
  ];
  const a2: [number, number][] = [...a1.slice(0, 12), [e, 3], [d, 1], [d, 4]];
  const b: [number, number][] = [
    [e, 2], [e, 2], [fis, 2], [d, 2], [e, 2], [fis, 1], [g, 1], [fis, 2], [d, 2],
    [e, 2], [fis, 1], [g, 1], [fis, 2], [e, 2], [d, 2], [e, 2], [a0, 4],
  ];
  const line = melody(0, 2, [...a1, ...a2, ...b, ...a2]);
  const roots = [d, a0, d, a0, d, a0, d, d, a0, a0, a0, a0, d, a0, d, d];
  const low = roots.flatMap((p, k) => [
    { t: k * 16, i: 1, p },
    { t: k * 16 + 8, i: 1, p: k === 7 || k === 15 ? d : a0 },
    { t: k * 16, i: 7, p: p === d ? 8 : 15 },
  ]);
  return {
    title: 'Ode an die Freude', author: 'Ludwig van Beethoven', tempo: 10, bar: 16, loop: false,
    notes: normalizeNbNotes([...line, ...low]),
  };
}
