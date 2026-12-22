// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Lesen und Schreiben von .nbs-Dateien (Note Block Studio, klassisch und
 * Versionen 1–6). Format: https://noteblock.studio/nbs
 */
import {
  clampNbTempo,
  NB_DEFAULT_BAR,
  NB_INSTRUMENTS,
  NB_PITCHES,
  normalizeNbNotes,
  normalizeNbVolumes,
  type NbNote,
  type NbSong,
  type NbVolumes,
} from './noteblock-utils';

/** Taste 33 im .nbs-Format = F♯3 = 0 Klicks */
const KEY_OFFSET = 33;

export interface NbsImport extends NbSong {
  volumes: NbVolumes;
  /** Töne außerhalb der zwei Oktaven, um ganze Oktaven verschoben */
  shifted: number;
  /** Noten mit eigenen Klängen, die jetzt die Harfe spielt */
  custom: number;
  /** Weggelassene Noten (zu lang, zu viele, doppelt) */
  dropped: number;
}

class Reader {
  private pos = 0;
  private readonly view: DataView;
  constructor(private readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  get done() {
    return this.pos >= this.bytes.length;
  }
  u8() {
    return this.view.getUint8(this.pos++);
  }
  u16() {
    const v = this.view.getUint16(this.pos, true);
    this.pos += 2;
    return v;
  }
  skip(n: number) {
    this.pos += n;
    if (this.pos > this.bytes.length) throw new RangeError('nbs');
  }
  str() {
    const len = this.view.getUint32(this.pos, true);
    this.pos += 4;
    const start = this.pos;
    this.skip(len);
    const part = this.bytes.subarray(start, start + len);
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(part);
    } catch {
      return new TextDecoder('windows-1252').decode(part);
    }
  }
}

/** Liest eine .nbs-Datei. Wirft einen Fehler, wenn sie keine ist. */
export function parseNbs(bytes: Uint8Array): NbsImport {
  const r = new Reader(bytes);
  let version = 0;
  let vanilla = 10;
  if (r.u16() === 0) {
    version = r.u8();
    if (version < 1 || version > 20) throw new Error('nbs version');
    vanilla = r.u8();
    if (version >= 3) r.skip(2);
  }
  const layerCount = r.u16();
  const title = r.str();
  const author = r.str();
  const original = r.str();
  r.str();
  const tempo = clampNbTempo(r.u16() / 100);
  r.skip(2);
  const signature = r.u8();
  r.skip(20);
  r.str();
  let loop = false;
  if (version >= 4) {
    loop = r.u8() === 1;
    r.skip(3);
  }

  const raw: { t: number; layer: number; i: number; key: number; vel: number }[] = [];
  let tick = -1;
  for (;;) {
    const jump = r.u16();
    if (!jump) break;
    tick += jump;
    let layer = -1;
    for (;;) {
      const down = r.u16();
      if (!down) break;
      layer += down;
      const i = r.u8();
      const key = r.u8();
      let vel = 100;
      if (version >= 4) {
        vel = r.u8();
        r.skip(3);
      }
      raw.push({ t: tick, layer, i, key, vel });
    }
  }

  // Ebenen sind optional; ohne sie gilt volle Lautstärke
  const layerVolume: number[] = [];
  try {
    for (let k = 0; k < layerCount && !r.done; k++) {
      r.str();
      if (version >= 4) r.skip(1);
      layerVolume.push(r.u8());
      if (version >= 2) r.skip(1);
    }
  } catch {
    // abgeschnittene Datei: Noten sind trotzdem vollständig
  }

  let shifted = 0;
  let custom = 0;
  const notes: NbNote[] = [];
  const loud = new Map<number, { sum: number; n: number }>();
  for (const n of raw) {
    let i = n.i;
    if (i >= vanilla || i >= NB_INSTRUMENTS.length) {
      custom++;
      i = 0;
    }
    let p = n.key - KEY_OFFSET;
    if (p < 0 || p >= NB_PITCHES) {
      shifted++;
      while (p < 0) p += 12;
      while (p >= NB_PITCHES) p -= 12;
    }
    notes.push({ t: n.t, i, p });
    const v = loud.get(i) ?? { sum: 0, n: 0 };
    v.sum += (Math.min(100, n.vel) * Math.min(100, layerVolume[n.layer] ?? 100)) / 100;
    v.n++;
    loud.set(i, v);
  }
  // Lautstärke je Instrument = Durchschnitt seiner Noten
  const volumes: NbVolumes = {};
  loud.forEach((v, i) => {
    volumes[NB_INSTRUMENTS[i].id] = v.sum / v.n;
  });

  const clean = normalizeNbNotes(notes);
  return {
    title: title.slice(0, 200),
    author: (author || original).slice(0, 200),
    tempo,
    bar: signature === 3 || signature === 6 ? 12 : NB_DEFAULT_BAR,
    loop,
    notes: clean,
    volumes: normalizeNbVolumes(volumes),
    shifted,
    custom,
    dropped: notes.length - clean.length,
  };
}

class Writer {
  private readonly out: number[] = [];
  u8(v: number) {
    this.out.push(v & 0xff);
  }
  u16(v: number) {
    this.out.push(v & 0xff, (v >> 8) & 0xff);
  }
  u32(v: number) {
    this.u16(v & 0xffff);
    this.u16((v >>> 16) & 0xffff);
  }
  str(s: string) {
    const chars = [...s].map((c) => (c.codePointAt(0)! < 256 ? c.codePointAt(0)! : 63));
    this.u32(chars.length);
    this.out.push(...chars);
  }
  bytes() {
    return Uint8Array.from(this.out);
  }
}

/**
 * Schreibt eine .nbs-Datei. Ohne Trompeten als Version 5, damit auch ältere
 * Ausgaben von Note Block Studio sie öffnen; mit Trompeten als Version 6.
 */
export function buildNbs(song: NbSong, volumes: NbVolumes = {}): Uint8Array {
  const notes = normalizeNbNotes(song.notes);
  const v6 = notes.some((n) => n.i > 15);
  // Jede Ebene enthält nur ein Instrument; Akkorde belegen mehrere Ebenen
  const need = new Map<number, number>();
  const byTick = new Map<number, Map<number, number[]>>();
  for (const n of notes) {
    if (!byTick.has(n.t)) byTick.set(n.t, new Map());
    const m = byTick.get(n.t)!;
    if (!m.has(n.i)) m.set(n.i, []);
    m.get(n.i)!.push(n.p);
    need.set(n.i, Math.max(need.get(n.i) ?? 0, m.get(n.i)!.length));
  }
  const layerStart = new Map<number, number>();
  const layers: number[] = [];
  [...need.keys()].sort((a, b) => a - b).forEach((i) => {
    layerStart.set(i, layers.length);
    for (let k = 0; k < need.get(i)!; k++) layers.push(i);
  });

  const w = new Writer();
  w.u16(0);
  w.u8(v6 ? 6 : 5);
  w.u8(v6 ? 20 : 16);
  w.u16(notes.length ? notes[notes.length - 1].t : 0);
  w.u16(layers.length);
  w.str(song.title);
  w.str(song.author);
  w.str('');
  w.str('LT4-Docs');
  w.u16(Math.round(song.tempo * 100));
  w.u8(0);
  w.u8(10);
  w.u8(song.bar === 12 || song.bar === 24 ? 3 : 4);
  for (let k = 0; k < 5; k++) w.u32(0);
  w.str('');
  w.u8(song.loop ? 1 : 0);
  w.u8(0);
  w.u16(0);

  let prevTick = -1;
  for (const [t, m] of byTick) {
    w.u16(t - prevTick);
    prevTick = t;
    let prevLayer = -1;
    for (const [i, pitches] of m) {
      pitches.forEach((p, k) => {
        const layer = layerStart.get(i)! + k;
        w.u16(layer - prevLayer);
        prevLayer = layer;
        w.u8(i);
        w.u8(p + KEY_OFFSET);
        w.u8(100);
        w.u8(100);
        w.u16(0);
      });
    }
    w.u16(0);
  }
  w.u16(0);
  for (const i of layers) {
    w.str(NB_INSTRUMENTS[i].name);
    w.u8(0);
    w.u8(volumes[NB_INSTRUMENTS[i].id] ?? 100);
    w.u8(100);
  }
  w.u8(0);
  return w.bytes();
}

