// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Redstone-Simulator: Bausteine, Speicherformat und Bauregeln.
 *
 * Koordinaten: x nach Osten, y nach oben (Ebene), z nach Süden. Unter
 * Ebene 0 liegt ein fester Boden, auf dem alles stehen kann; er leitet
 * keinen Strom.
 */

export type RsDir = 0 | 1 | 2 | 3 | 4 | 5;
export const RS_DOWN: RsDir = 0;
export const RS_UP: RsDir = 1;
export const RS_NORTH: RsDir = 2;
export const RS_SOUTH: RsDir = 3;
export const RS_WEST: RsDir = 4;
export const RS_EAST: RsDir = 5;
export const RS_DIRS: readonly RsDir[] = [0, 1, 2, 3, 4, 5];
export const RS_HORIZONTAL: readonly RsDir[] = [2, 3, 4, 5];
/** [dx, dy, dz] je Richtung */
export const RS_VEC: readonly (readonly [number, number, number])[] = [
  [0, -1, 0],
  [0, 1, 0],
  [0, 0, -1],
  [0, 0, 1],
  [-1, 0, 0],
  [1, 0, 0],
];
export const rsOpposite = (d: RsDir): RsDir => (d ^ 1) as RsDir;
/** Im Uhrzeigersinn (von oben gesehen) weiterdrehen; oben/unten bleiben */
export const rsRotateCw = (d: RsDir): RsDir => ([0, 1, 5, 4, 2, 3] as RsDir[])[d];

export const RS_TYPES = [
  'solid',
  'glass',
  'obsidian',
  'dust',
  'torch',
  'repeater',
  'comparator',
  'lever',
  'button',
  'plate',
  'rsblock',
  'lamp',
  'bulb',
  'piston',
  'observer',
  'slime',
  'honey',
  'note',
  'barrel',
  'door',
  'trapdoor',
] as const;
export type RsType = (typeof RS_TYPES)[number];

export interface RsBlock {
  t: RsType;
  /**
   * Richtung: Verstärker/Komparator = Ausgang, Kolben = Schubrichtung,
   * Beobachter = Blickrichtung, Fackel/Hebel/Knopf = Seite, an der sie
   * befestigt sind, Tür/Falltür = Scharnierseite
   */
  d?: RsDir;
  /** Verstärker 1–4, Notenblock 0–24, Fass 0–15 */
  n?: number;
  /** Komparator 1 = subtrahieren, Kolben 1 = klebrig, Knopf 1 = Holz, Staub 1 = Punkt, Tür 1 = obere Hälfte */
  m?: number;
  /** Farbe des festen Blocks */
  c?: number;
  /** Hebel 1 = zu Beginn an */
  s?: number;
}

export interface RsSize {
  w: number;
  h: number;
  l: number;
}

export type RsMap = Map<string, RsBlock>;

export const RS_MAX_W = 64;
export const RS_MAX_H = 32;
export const RS_MAX_BLOCKS = 6000;
export const RS_DEFAULT_SIZE: RsSize = { w: 16, h: 6, l: 12 };
/** Eigene Farbtöne für den festen Block (Index = c) */
export const RS_COLORS = [
  '#9a9da3',
  '#b98a55',
  '#e8eaed',
  '#3b3f46',
  '#c9504b',
  '#d98a3d',
  '#d9bf4a',
  '#5da35a',
  '#4a83c4',
  '#8a63b5',
] as const;

export const rsKey = (x: number, y: number, z: number) => `${x},${y},${z}`;
export const rsPos = (key: string): [number, number, number] => key.split(',').map(Number) as [number, number, number];
export const rsStep = (x: number, y: number, z: number, d: RsDir): [number, number, number] => [
  x + RS_VEC[d][0],
  y + RS_VEC[d][1],
  z + RS_VEC[d][2],
];

const ALL: readonly RsDir[] = RS_DIRS;
const NOT_UP: readonly RsDir[] = [0, 2, 3, 4, 5];
/** Erlaubte Richtungen je Bausteinart (leer = keine Richtung) */
export function rsAllowedDirs(t: RsType): readonly RsDir[] {
  switch (t) {
    case 'repeater':
    case 'comparator':
    case 'door':
    case 'trapdoor':
      return RS_HORIZONTAL;
    case 'piston':
    case 'observer':
    case 'lever':
    case 'button':
      return ALL;
    case 'torch':
      return NOT_UP;
    default:
      return [];
  }
}

const ranges: Partial<Record<RsType, Partial<Record<'n' | 'm' | 'c' | 's', [number, number, number]>>>> = {
  solid: { c: [0, RS_COLORS.length - 1, 0] },
  dust: { m: [0, 1, 0] },
  repeater: { n: [1, 4, 1] },
  comparator: { m: [0, 1, 0] },
  lever: { s: [0, 1, 0] },
  button: { m: [0, 1, 0] },
  piston: { m: [0, 1, 0] },
  note: { n: [0, 24, 0] },
  barrel: { n: [0, 15, 0] },
  door: { m: [0, 1, 0] },
};
export const rsRange = (t: RsType, k: 'n' | 'm' | 'c' | 's') => ranges[t]?.[k] ?? null;

/** Ungültige Werte korrigieren; unbekannte Arten -> null */
export function normalizeRsBlock(raw: any): RsBlock | null {
  if (!raw || !(RS_TYPES as readonly string[]).includes(raw.t)) return null;
  const t = raw.t as RsType;
  const out: RsBlock = { t };
  const dirs = rsAllowedDirs(t);
  if (dirs.length) {
    const fallback = t === 'torch' || t === 'lever' || t === 'button' ? 0 : 2;
    out.d = dirs.includes(raw.d) ? raw.d : fallback;
  }
  for (const k of ['n', 'm', 'c', 's'] as const) {
    const r = rsRange(t, k);
    if (!r) continue;
    const v = Number.isFinite(raw[k]) ? Math.round(raw[k]) : r[2];
    out[k] = Math.max(r[0], Math.min(r[1], v));
  }
  return out;
}

export function normalizeRsSize(w: unknown, h: unknown, l: unknown): RsSize {
  const c = (v: unknown, min: number, max: number, def: number) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n > 0 ? Math.max(min, Math.min(max, n)) : def;
  };
  return {
    w: c(w, 3, RS_MAX_W, RS_DEFAULT_SIZE.w),
    h: c(h, 2, RS_MAX_H, RS_DEFAULT_SIZE.h),
    l: c(l, 3, RS_MAX_W, RS_DEFAULT_SIZE.l),
  };
}

export const rsInside = (s: RsSize, x: number, y: number, z: number) =>
  x >= 0 && y >= 0 && z >= 0 && x < s.w && y < s.h && z < s.l;

// ---- Speicherformat ------------------------------------------------------
// "1;dust:000100;repeater.d5.n2:200" – je Art und Einstellung einmal der Kopf,
// dahinter je Block drei Zeichen (x, y, z). So bleibt das Seiten-Dokument klein.

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_';

export function encodeRsMap(map: RsMap): string {
  const groups = new Map<string, string[]>();
  for (const [key, b] of map) {
    const [x, y, z] = rsPos(key);
    let head: string = b.t;
    if (b.d !== undefined) head += `.d${b.d}`;
    for (const k of ['n', 'm', 'c', 's'] as const) {
      const r = rsRange(b.t, k);
      if (r && b[k] !== undefined && b[k] !== r[2]) head += `.${k}${b[k]}`;
    }
    const list = groups.get(head) ?? [];
    list.push(DIGITS[x] + DIGITS[y] + DIGITS[z]);
    groups.set(head, list);
  }
  const parts = [...groups.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return ['1', ...parts.map(([h, l]) => `${h}:${l.sort().join('')}`)].join(';');
}

export function decodeRsMap(raw: unknown, size?: RsSize): RsMap {
  const map: RsMap = new Map();
  if (typeof raw !== 'string' || !raw.startsWith('1')) return map;
  const box = size ?? { w: RS_MAX_W, h: RS_MAX_H, l: RS_MAX_W };
  for (const part of raw.split(';').slice(1)) {
    const i = part.indexOf(':');
    if (i <= 0) continue;
    const [t, ...props] = part.slice(0, i).split('.');
    const obj: any = { t };
    for (const p of props) obj[p[0]] = Number(p.slice(1));
    const block = normalizeRsBlock(obj);
    if (!block) continue;
    const pos = part.slice(i + 1);
    for (let k = 0; k + 2 < pos.length; k += 3) {
      const x = DIGITS.indexOf(pos[k]);
      const y = DIGITS.indexOf(pos[k + 1]);
      const z = DIGITS.indexOf(pos[k + 2]);
      if (!rsInside(box, x, y, z)) continue;
      if (map.size >= RS_MAX_BLOCKS) return map;
      map.set(rsKey(x, y, z), { ...block });
    }
  }
  return map;
}

// ---- Bauregeln -----------------------------------------------------------

/** Volle Blöcke, die Strom weiterleiten (und Staub-Treppen abschneiden) */
export const rsConducts = (t: string) =>
  t === 'solid' || t === 'obsidian' || t === 'lamp' || t === 'note' || t === 'barrel' || t === 'slime';

/** Kann auf/an der Seite `face` dieses Blocks etwas befestigt werden? */
export const rsSturdy = (t: string) =>
  rsConducts(t) || t === 'glass' || t === 'rsblock' || t === 'bulb' || t === 'piston' || t === 'observer' || t === 'honey';

/** Richtung, in der dieser Block einen Halt braucht (null = schwebt) */
export function rsSupportDir(b: { t: string; d?: RsDir; m?: number }): RsDir | null {
  switch (b.t) {
    case 'dust':
    case 'repeater':
    case 'comparator':
    case 'plate':
    case 'door':
      return RS_DOWN;
    case 'torch':
    case 'lever':
    case 'button':
      return b.d ?? RS_DOWN;
    default:
      return null;
  }
}

function hasSupport(map: RsMap, x: number, y: number, z: number, b: RsBlock): boolean {
  const s = rsSupportDir(b);
  if (s === null) return true;
  const [nx, ny, nz] = rsStep(x, y, z, s);
  if (b.t === 'door' && b.m) return map.get(rsKey(nx, ny, nz))?.t === 'door';
  if (ny < 0) return true;
  const n = map.get(rsKey(nx, ny, nz));
  return !!n && rsSturdy(n.t);
}

/** Blöcke ohne Halt rund um eine geänderte Stelle entfernen */
function dropUnsupported(map: RsMap, from: [number, number, number]) {
  const queue = [from];
  while (queue.length) {
    const [x, y, z] = queue.pop()!;
    for (const d of RS_DIRS) {
      const n = rsStep(x, y, z, d);
      const key = rsKey(...n);
      const b = map.get(key);
      if (!b) continue;
      const lonelyDoor =
        b.t === 'door' && !b.m && map.get(rsKey(n[0], n[1] + 1, n[2]))?.t !== 'door';
      if (lonelyDoor || !hasSupport(map, ...n, b)) {
        map.delete(key);
        queue.push(n);
      }
    }
  }
}

/** Fackel, Hebel, Knopf: passende Seite zum Befestigen suchen */
export function rsAutoAttach(map: RsMap, x: number, y: number, z: number, t: RsType, prefer?: RsDir): RsDir | null {
  const dirs = rsAllowedDirs(t);
  const order = [...(prefer !== undefined && dirs.includes(prefer) ? [prefer] : []), ...dirs];
  for (const d of order) if (hasSupport(map, x, y, z, { t, d })) return d;
  return null;
}

/**
 * Block setzen (neue Map). Fehlt der Halt nach unten, kommt automatisch ein
 * fester Block darunter. null = hier nicht möglich.
 */
export function rsPlace(map: RsMap, size: RsSize, x: number, y: number, z: number, raw: RsBlock): RsMap | null {
  const block = normalizeRsBlock(raw);
  if (!block || !rsInside(size, x, y, z)) return null;
  const next = new Map(map);
  removeInto(next, x, y, z);
  if (block.t === 'door') {
    if (!rsInside(size, x, y + 1, z)) return null;
    removeInto(next, x, y + 1, z);
    block.m = 0;
  }
  if (!hasSupport(next, x, y, z, block)) {
    const s = rsSupportDir(block)!;
    if (s !== RS_DOWN) return null;
    if (next.has(rsKey(x, y - 1, z))) return null;
    next.set(rsKey(x, y - 1, z), { t: 'solid', c: 0 });
  }
  next.set(rsKey(x, y, z), block);
  if (block.t === 'door') next.set(rsKey(x, y + 1, z), { ...block, m: 1 });
  dropUnsupported(next, [x, y, z]);
  return next.size > RS_MAX_BLOCKS ? null : next;
}

function removeInto(map: RsMap, x: number, y: number, z: number) {
  const b = map.get(rsKey(x, y, z));
  if (!b) return;
  map.delete(rsKey(x, y, z));
  if (b.t === 'door') map.delete(rsKey(x, b.m ? y - 1 : y + 1, z));
}

export function rsRemove(map: RsMap, x: number, y: number, z: number): RsMap {
  if (!map.has(rsKey(x, y, z))) return map;
  const next = new Map(map);
  const door = next.get(rsKey(x, y, z))!.t === 'door';
  removeInto(next, x, y, z);
  dropUnsupported(next, [x, y, z]);
  if (door) dropUnsupported(next, [x, y + 1, z]);
  return next;
}

/** Einstellungen eines Blocks ändern (Tür: beide Hälften) */
export function rsPatch(map: RsMap, x: number, y: number, z: number, patch: Partial<RsBlock>): RsMap {
  const b = map.get(rsKey(x, y, z));
  if (!b) return map;
  const block = normalizeRsBlock({ ...b, ...patch, t: b.t, ...(b.t === 'door' ? { m: b.m } : {}) });
  if (!block || !hasSupport(map, x, y, z, block)) return map;
  const next = new Map(map);
  next.set(rsKey(x, y, z), block);
  if (b.t === 'door') {
    const oy = b.m ? y - 1 : y + 1;
    const o = next.get(rsKey(x, oy, z));
    if (o?.t === 'door') next.set(rsKey(x, oy, z), { ...o, d: block.d });
  }
  return next;
}

/** Weiterdrehen: nächste erlaubte Richtung, bei Fackel & Co. nur mit Halt */
export function rsRotateBlock(map: RsMap, x: number, y: number, z: number): RsMap {
  const b = map.get(rsKey(x, y, z));
  if (!b || b.d === undefined) return map;
  let cycle: readonly RsDir[] = [2, 5, 3, 4, 1, 0];
  const dirs = rsAllowedDirs(b.t);
  cycle = cycle.filter((d) => dirs.includes(d));
  const at = cycle.indexOf(b.d);
  for (let i = 1; i < cycle.length; i++) {
    const d = cycle[(at + i) % cycle.length];
    if (hasSupport(map, x, y, z, { ...b, d })) return rsPatch(map, x, y, z, { d });
  }
  return map;
}

/** Ausschnitt um 90° im Uhrzeigersinn drehen (Koordinaten ab 0) */
export function rsRotateClip(blocks: RsMap, l: number): RsMap {
  const out: RsMap = new Map();
  for (const [key, b] of blocks) {
    const [x, y, z] = rsPos(key);
    out.set(rsKey(l - 1 - z, y, x), b.d === undefined ? b : { ...b, d: rsRotateCw(b.d) });
  }
  return out;
}

/** Bereich aus einer Map ausschneiden, Koordinaten ab 0 */
export function rsCopyArea(map: RsMap, a: [number, number, number], b: [number, number, number]): RsMap {
  const out: RsMap = new Map();
  for (const [key, block] of map) {
    const p = rsPos(key);
    if (p.every((v, i) => v >= Math.min(a[i], b[i]) && v <= Math.max(a[i], b[i])))
      out.set(rsKey(p[0] - Math.min(a[0], b[0]), p[1] - Math.min(a[1], b[1]), p[2] - Math.min(a[2], b[2])), block);
  }
  return out;
}

export function rsPasteArea(map: RsMap, size: RsSize, clip: RsMap, x: number, y: number, z: number): RsMap | null {
  const next = new Map(map);
  for (const key of clip.keys()) {
    const [cx, cy, cz] = rsPos(key);
    if (rsInside(size, x + cx, y + cy, z + cz)) removeInto(next, x + cx, y + cy, z + cz);
  }
  for (const [key, b] of clip) {
    const [cx, cy, cz] = rsPos(key);
    if (rsInside(size, x + cx, y + cy, z + cz)) next.set(rsKey(x + cx, y + cy, z + cz), { ...b });
  }
  rsCleanup(next);
  return next.size > RS_MAX_BLOCKS ? null : next;
}

/** Alles ohne Halt entfernen (verändert die Map) */
export function rsCleanup(map: RsMap) {
  let changed = true;
  while (changed) {
    changed = false;
    for (const [key, b] of [...map]) {
      const [x, y, z] = rsPos(key);
      const lonely = b.t === 'door' && !b.m && map.get(rsKey(x, y + 1, z))?.t !== 'door';
      if (lonely || !hasSupport(map, x, y, z, b)) {
        map.delete(key);
        changed = true;
      }
    }
  }
}

/** Materialliste: Anzahl je Art (klebrige Kolben, Holzknöpfe getrennt, Tür einmal) */
export function rsMaterials(map: RsMap): { t: RsType; m: number; count: number }[] {
  const counts = new Map<string, number>();
  for (const b of map.values()) {
    if (b.t === 'door' && b.m) continue;
    const variant = b.t === 'piston' || b.t === 'button' ? (b.m ?? 0) : 0;
    const k = `${b.t}|${variant}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([k, count]) => ({ t: k.split('|')[0] as RsType, m: Number(k.split('|')[1]), count }))
    .sort((a, b) => b.count - a.count || RS_TYPES.indexOf(a.t) - RS_TYPES.indexOf(b.t));
}

const PLAIN_NAMES: Record<RsType, string> = {
  solid: 'Fester Block',
  glass: 'Glas',
  obsidian: 'Obsidian',
  dust: 'Redstone-Staub',
  torch: 'Redstone-Fackel',
  repeater: 'Verstärker',
  comparator: 'Komparator',
  lever: 'Hebel',
  button: 'Knopf',
  plate: 'Druckplatte',
  rsblock: 'Redstone-Block',
  lamp: 'Redstone-Lampe',
  bulb: 'Kupferbirne',
  piston: 'Kolben',
  observer: 'Beobachter',
  slime: 'Schleimblock',
  honey: 'Honigblock',
  note: 'Notenblock',
  barrel: 'Fass',
  door: 'Eisentür',
  trapdoor: 'Eisenfalltür',
};

/** Kurztext für Export, Suche und Markdown */
export function redstoneToPlainText(attrs: { title?: string; prompt?: string; blocks?: unknown }): string {
  const list = rsMaterials(decodeRsMap(attrs.blocks))
    .map((m) => `${m.count}× ${m.t === 'piston' && m.m ? 'Klebriger Kolben' : PLAIN_NAMES[m.t]}`)
    .join(', ');
  const head = attrs.title ? `Redstone-Schaltung: ${attrs.title}` : 'Redstone-Schaltung';
  return [head, attrs.prompt?.trim(), list && `Material: ${list}`].filter(Boolean).join('. ');
}
