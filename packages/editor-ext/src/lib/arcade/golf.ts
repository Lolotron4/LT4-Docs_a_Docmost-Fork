// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Minigolf: neun eigene Bahnen. Ein Schlag ist eine ganzzahlige Richtung, eine Stärke und der Takt der
// beweglichen Hindernisse; daraus rechnen Browser und Server denselben Weg.
export const GOLF_W = 600;
export const GOLF_H = 400;
export const GOLF_BALL = 7;
export const GOLF_CUP = 11;
export const GOLF_MAX_STROKES = 10;
export const GOLF_HZ = 60;
const TOP_SPEED = 13;
const MAX_TICKS = 1200;
type Box = [number, number, number, number];
export interface GolfHole {
  name: string;
  par: number;
  tee: [number, number];
  cup: [number, number];
  /** Bande als Vieleck */
  edge: [number, number][];
  /** weitere Wände: Linien */
  walls: Box[];
  /** feste Kästen: x, y, Breite, Höhe */
  blocks: Box[];
  sand: Box[];
  water: Box[];
  /** Schräge: Kasten und Beschleunigung */
  slopes: { box: Box; ax: number; ay: number }[];
  /** Kästen, die hin und her fahren: Weg und Takt */
  movers: { box: Box; dx: number; dy: number; period: number }[];
  /** runde Prellböcke: x, y, Radius */
  bumpers: [number, number, number][];
}
const hole = (name: string, par: number, tee: [number, number], cup: [number, number], edge: [number, number][], more: Partial<GolfHole> = {}): GolfHole => ({
  name, par, tee, cup, edge, walls: [], blocks: [], sand: [], water: [], slopes: [], movers: [], bumpers: [], ...more,
});
const RECT: [number, number][] = [[40, 90], [560, 90], [560, 310], [40, 310]];
export const GOLF_HOLES: GolfHole[] = [
  hole("Warm-up", 2, [90, 200], [500, 200], RECT, { blocks: [[290, 150, 24, 100]] }),
  hole("Around the corner", 3, [90, 330], [510, 80], [[40, 290], [440, 290], [440, 30], [570, 30], [570, 370], [40, 370]], { sand: [[455, 150, 100, 50]] }),
  hole("Pond", 3, [90, 200], [510, 200], RECT, { water: [[230, 140, 140, 120]], sand: [[400, 95, 60, 60]] }),
  hole("Bumper field", 3, [90, 200], [510, 200], RECT, { bumpers: [[220, 140, 20], [220, 260, 20], [300, 200, 24], [385, 140, 20], [385, 260, 20]] }),
  hole("Sliding gate", 3, [90, 200], [510, 200], RECT, {
    walls: [[300, 90, 300, 150], [300, 250, 300, 310]], movers: [{ box: [288, 150, 24, 55], dx: 0, dy: 45, period: 150 }],
  }),
  hole("Hill", 3, [90, 200], [500, 140], RECT, { slopes: [{ box: [220, 90, 90, 220], ax: -0.07, ay: 0 }, { box: [310, 90, 90, 220], ax: 0.05, ay: 0 }], blocks: [[430, 170, 100, 16]] }),
  hole("Zigzag", 4, [80, 340], [530, 60], [[40, 30], [570, 30], [570, 370], [40, 370]], { walls: [[170, 370, 170, 130], [300, 30, 300, 270], [430, 370, 430, 130]] }),
  hole("Two bridges", 3, [90, 200], [510, 200], RECT, { water: [[250, 90, 90, 30], [250, 160, 90, 80], [250, 280, 90, 30]], movers: [{ box: [420, 120, 20, 60], dx: 0, dy: 100, period: 180 }] }),
  hole("Whirl", 4, [90, 340], [300, 200], [[40, 30], [560, 30], [560, 370], [40, 370]], {
    walls: [[150, 290, 450, 290], [450, 290, 450, 110], [450, 110, 150, 110], [150, 110, 150, 220]], sand: [[470, 160, 80, 80]], slopes: [{ box: [160, 120, 280, 60], ax: 0, ay: 0.03 }],
  }),
];

/** Ort eines beweglichen Kastens im Takt t (geradliniges Hin und Her) */
export function golfMover(m: GolfHole["movers"][number], t: number): Box {
  const k = (t % m.period) / m.period;
  const f = k < 0.5 ? k * 2 : 2 - k * 2;
  return [m.box[0] + m.dx * f, m.box[1] + m.dy * f, m.box[2], m.box[3]];
}
const inside = (b: Box, x: number, y: number) => x >= b[0] && y >= b[1] && x <= b[0] + b[2] && y <= b[1] + b[3];
const sides = ([x, y, w, h]: Box): Box[] => [[x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]];

export interface GolfShot {
  dx: number;
  dy: number;
  /** 1–100 */
  p: number;
  /** Takt der Hindernisse beim Schlag */
  t: number;
}
export interface GolfResult {
  /** Ort je Schritt */
  path: [number, number][];
  x: number;
  y: number;
  holed: boolean;
  /** ins Wasser: zurück zum Abschlag dieses Schlags, ein Strafschlag */
  wet: boolean;
}
export function golfShot(h: GolfHole, from: [number, number], shot: GolfShot): GolfResult {
  let [x, y] = from;
  const len = Math.sqrt(shot.dx * shot.dx + shot.dy * shot.dy) || 1;
  const speed = 1 + (TOP_SPEED - 1) * (shot.p / 100);
  let vx = (shot.dx / len) * speed;
  let vy = (shot.dy / len) * speed;
  const fixed: Box[] = [...h.edge.map((a, i): Box => [...a, ...h.edge[(i + 1) % h.edge.length]]), ...h.walls, ...h.blocks.flatMap(sides)];
  const path: [number, number][] = [[x, y]];
  const bounce = (px: number, py: number, r: number, gain: number) => {
    const [nx, ny] = [x - px, y - py];
    const d = Math.sqrt(nx * nx + ny * ny);
    if (d >= r || d === 0) return;
    x = px + (nx / d) * r;
    y = py + (ny / d) * r;
    const into = (vx * nx + vy * ny) / d;
    if (into >= 0) return;
    vx -= ((1 + gain) * into * nx) / d;
    vy -= ((1 + gain) * into * ny) / d;
  };
  const wall = ([ax, ay, bx, by]: Box) => {
    const [ex, ey] = [bx - ax, by - ay];
    const k = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)));
    bounce(ax + k * ex, ay + k * ey, GOLF_BALL, 0.82);
  };
  for (let i = 1; i <= MAX_TICKS; i++) {
    const v = Math.sqrt(vx * vx + vy * vy);
    const slope = h.slopes.filter((s) => inside(s.box, x, y));
    if (v < 0.09 && !slope.length) break;
    const drag = h.sand.some((b) => inside(b, x, y)) ? 0.3 : 0.065;
    if (v > 0) {
      const k = Math.max(0, v - drag) / v;
      vx *= k;
      vy *= k;
    }
    for (const s of slope) {
      vx += s.ax;
      vy += s.ay;
    }
    const moving = h.movers.flatMap((m) => sides(golfMover(m, shot.t + i)));
    const parts = Math.max(1, Math.ceil(v / 3));
    for (let k = 0; k < parts; k++) {
      x += vx / parts;
      y += vy / parts;
      fixed.forEach(wall);
      moving.forEach(wall);
      h.bumpers.forEach(([a, b, r]) => bounce(a, b, r + GOLF_BALL, 1.05));
      const [cx, cy] = [x - h.cup[0], y - h.cup[1]];
      if (cx * cx + cy * cy < GOLF_CUP * GOLF_CUP && Math.sqrt(vx * vx + vy * vy) < 6) {
        path.push([...h.cup]);
        return { path, x: h.cup[0], y: h.cup[1], holed: true, wet: false };
      }
      if (h.water.some((b) => inside(b, x, y))) {
        path.push([x, y]);
        return { path, x: from[0], y: from[1], holed: false, wet: true };
      }
    }
    path.push([x, y]);
  }
  return { path, x, y, holed: false, wet: false };
}
