// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Blocksturz": fallende Steine zu vollen Reihen stapeln. Eigenes Feld (12 × 18) und eigener
// Steinsatz aus neun Formen. Die Reihenfolge der Steine folgt allein aus dem Startwert.
export const BLOCKS_W = 12;
export const BLOCKS_H = 18;

/** Grundform je Stein als Liste von [x, y]; size = Kantenlänge des Drehquadrats */
const SHAPES: { size: number; cells: [number, number][] }[] = [
  { size: 4, cells: [[0, 1], [1, 1], [2, 1], [3, 1]] },
  { size: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  { size: 3, cells: [[1, 0], [0, 1], [1, 1], [2, 1]] },
  { size: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  { size: 3, cells: [[2, 0], [0, 1], [1, 1], [2, 1]] },
  { size: 3, cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  { size: 3, cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
  { size: 3, cells: [[0, 1], [1, 1], [2, 1]] },
  { size: 2, cells: [[0, 0], [0, 1], [1, 1]] },
];
export const BLOCK_KINDS = SHAPES.length;

/** Felder eines Steins nach rot Vierteldrehungen im Uhrzeigersinn. */
export function blockCells(kind: number, rot: number): [number, number][] {
  const { size, cells } = SHAPES[kind];
  let out = cells;
  for (let i = 0; i < rot; i++) out = out.map(([x, y]) => [size - 1 - y, x]);
  return out;
}

/** Kleiner Zufallsgenerator, der überall dieselbe Folge liefert. */
export function arcadeRandom(seed: number) {
  let a = seed | 0;
  return (n: number): number => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

/** Der n-te Stein: immer alle neun Formen in zufälliger Folge, dann neu gemischt. */
export function blockAt(seed: number, n: number): number {
  const rnd = arcadeRandom(seed + Math.floor(n / BLOCK_KINDS) * 7919);
  const bag = SHAPES.map((_, i) => i);
  for (let i = bag.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag[n % BLOCK_KINDS];
}

export interface BlocksField {
  /** BLOCKS_W * BLOCKS_H Felder, 0 = leer, sonst Form + 1 */
  cells: number[];
  /** Nummer des aktuellen Steins */
  n: number;
  lines: number;
  score: number;
  over: boolean;
}
export const newBlocksField = (): BlocksField => ({
  cells: Array(BLOCKS_W * BLOCKS_H).fill(0),
  n: 0,
  lines: 0,
  score: 0,
  over: false,
});
export const blocksLevel = (lines: number) => 1 + Math.floor(lines / 8);
/** Millisekunden je Feld, die ein Stein von selbst fällt */
export const blocksSpeed = (level: number) => Math.max(70, Math.round(850 * 0.82 ** (level - 1)));
export const BLOCKS_START_X = 4;

/** Passt der Stein? Oberhalb des Feldes (y < 0) ist Platz. */
export function blockFits(f: BlocksField, kind: number, rot: number, x: number, y: number): boolean {
  return blockCells(kind, rot).every(([dx, dy]) => {
    const cx = x + dx;
    const cy = y + dy;
    return cx >= 0 && cx < BLOCKS_W && cy < BLOCKS_H && (cy < 0 || !f.cells[cy * BLOCKS_W + cx]);
  });
}

const POINTS = [0, 100, 250, 450, 700];
/** Legt den aktuellen Stein ab (verändert f). false = dieser Platz ist nicht möglich. */
export function lockBlock(f: BlocksField, seed: number, rot: number, x: number, y: number): boolean {
  const kind = blockAt(seed, f.n);
  if (f.over || !blockFits(f, kind, rot, x, y) || blockFits(f, kind, rot, x, y + 1)) return false;
  let out = false;
  for (const [dx, dy] of blockCells(kind, rot)) {
    if (y + dy < 0) out = true;
    else f.cells[(y + dy) * BLOCKS_W + x + dx] = kind + 1;
  }
  const rows = Array.from({ length: BLOCKS_H }, (_, r) => f.cells.slice(r * BLOCKS_W, (r + 1) * BLOCKS_W));
  const rest = rows.filter((r) => r.some((c) => !c));
  const full = BLOCKS_H - rest.length;
  if (full) f.cells = [...Array(full * BLOCKS_W).fill(0), ...rest.flat()];
  f.score += 5 + POINTS[full] * blocksLevel(f.lines);
  f.lines += full;
  f.n++;
  f.over = out || !blockFits(f, blockAt(seed, f.n), 0, BLOCKS_START_X, 0);
  return true;
}
