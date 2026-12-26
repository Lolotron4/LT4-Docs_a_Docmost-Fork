// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Städte für "Sperrstunde": Jede Zahl ergibt immer dieselbe ausgedachte Stadt. Straßen teilen das Gelände in
// Blöcke, darauf stehen Häuser, Parks und Plätze. Fluss oder Meer kommen darüber, Brücken bleiben stehen.
import { arcadeRandom } from "./blocks";

/** Geländearten eines Felds */
export const GROUND = { road: 0, plaza: 1, park: 2, house: 3, water: 4, bridge: 5, rock: 6 } as const;
export type CityKind = "river" | "grid" | "village" | "island";
export type CitySize = "small" | "medium" | "large";
export type HouseUse = "home" | "hospital" | "police" | "school" | "market";

export interface CityHouse {
  /** Felder des Hauses */
  cells: number[];
  /** begehbares Feld vor der Tür */
  door: number;
  use: HouseUse;
  /** so viele Menschen passen hinein */
  room: number;
  /** so viel hält die Tür aus */
  hp: number;
}
export interface City {
  w: number;
  h: number;
  ground: Uint8Array;
  /** Nummer des Hauses oder -1 */
  house: Int16Array;
  houses: CityHouse[];
  /** Straßenfelder am Rand: hier kommen neue Ausbrüche herein */
  edge: number[];
}

export const CITY_SIZES: Record<CitySize, { w: number; h: number; people: number }> = {
  small: { w: 56, h: 38, people: 350 },
  medium: { w: 76, h: 50, people: 700 },
  large: { w: 98, h: 64, people: 1200 },
};
export const cityWalkable = (ground: number) => ground < 3 || ground === GROUND.bridge;
export const NEXT4 = (w: number) => [1, -1, w, -w];

export function makeCity(seed: number, kind: CityKind, size: CitySize): City {
  const { w, h } = CITY_SIZES[size];
  const rnd = arcadeRandom(seed);
  const n = w * h;
  const ground = new Uint8Array(n);
  const house = new Int16Array(n).fill(-1);
  const at = (x: number, y: number) => y * w + x;
  const village = kind === "village";
  const lots: { x: number; y: number; w: number; h: number }[] = [];

  // Gelände in Blöcke teilen; zwischen den Hälften bleibt eine Straße
  const split = (x: number, y: number, bw: number, bh: number, depth: number) => {
    const most = village ? 11 : kind === "grid" ? 8 : 9;
    if (bw <= most && bh <= most) return void lots.push({ x, y, w: bw, h: bh });
    const across = bw === bh ? rnd(2) === 0 : bw > bh;
    const len = across ? bw : bh;
    const road = depth < 3 ? 2 : 1;
    const low = 4;
    const free = len - road - 2 * low;
    if (free < 0) return void lots.push({ x, y, w: bw, h: bh });
    const cut = kind === "grid" ? low + Math.floor(free / 2) : low + Math.floor(free / 4) + rnd(Math.floor(free / 2) + 1);
    if (across) {
      split(x, y, cut, bh, depth + 1);
      split(x + cut + road, y, bw - cut - road, bh, depth + 1);
    } else {
      split(x, y, bw, cut, depth + 1);
      split(x, y + cut + road, bw, bh - cut - road, depth + 1);
    }
  };
  split(1, 1, w - 2, h - 2, 0);

  // Blöcke füllen
  const plots: number[][] = [];
  const build = (x: number, y: number, bw: number, bh: number) => {
    const cells: number[] = [];
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) cells.push(at(x + i, y + j));
    plots.push(cells);
  };
  const fill = (x: number, y: number, bw: number, bh: number, to: number) => {
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) ground[at(x + i, y + j)] = to;
  };
  for (const b of lots) {
    const what = rnd(100);
    if (what < (village ? 30 : 13)) {
      fill(b.x, b.y, b.w, b.h, GROUND.park);
      // Teich oder Felsen im Park
      if (b.w > 5 && b.h > 5 && rnd(2) === 0) fill(b.x + 2, b.y + 2, b.w - 4, b.h - 4, rnd(3) ? GROUND.water : GROUND.rock);
    } else if (what < (village ? 34 : 20)) {
      fill(b.x, b.y, b.w, b.h, GROUND.plaza);
      if (b.w > 5 && b.h > 5) build(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
    } else if (village) {
      // Einzelne Häuser mit Garten
      fill(b.x, b.y, b.w, b.h, GROUND.park);
      for (let y = b.y; y + 3 <= b.y + b.h; y += 5) for (let x = b.x; x + 3 <= b.x + b.w; x += 5) if (rnd(4)) build(x, y, 3 + rnd(b.x + b.w - x > 3 ? 2 : 1), 3);
    } else {
      // Geschlossene Bebauung: zwei bis vier Häuser, dazwischen manchmal eine Gasse
      const alley = b.w > 6 && rnd(3) === 0 ? 1 : 0;
      const alleyY = b.h > 6 && rnd(3) === 0 ? 1 : 0;
      const cx = b.w >= 6 ? 3 + rnd(b.w - 5 - alley) : b.w;
      const cy = b.h >= 6 ? 3 + rnd(b.h - 5 - alleyY) : b.h;
      if (alley || alleyY) fill(b.x, b.y, b.w, b.h, GROUND.plaza);
      const xs = cx < b.w ? [[b.x, cx], [b.x + cx + alley, b.w - cx - alley]] : [[b.x, b.w]];
      const ys = cy < b.h ? [[b.y, cy], [b.y + cy + alleyY, b.h - cy - alleyY]] : [[b.y, b.h]];
      for (const [x, bw] of xs) for (const [y, bh] of ys) if (bw > 1 && bh > 1) build(x, y, bw, bh);
    }
  }
  for (const cells of plots) for (const c of cells) ground[c] = GROUND.house;

  // Wasser mit Brücken
  const wet = new Uint8Array(n);
  if (kind === "river") {
    const down = w > h;
    const [len, wide] = down ? [h, w] : [w, h];
    let mid = Math.floor(wide / 2) - 6 + rnd(12);
    const line: number[] = [];
    for (let i = 0; i < len; i++) {
      if (i % 3 === 0) mid = Math.max(10, Math.min(wide - 11, mid + rnd(3) - 1));
      line.push(mid);
      for (let k = -2; k <= 2; k++) wet[down ? at(mid + k, i) : at(i, mid + k)] = 1;
    }
    // Brücken dort, wo auf beiden Ufern Straße liegt, mit Abstand
    const isRoad = (i: number, k: number) => ground[down ? at(k, i) : at(i, k)] === GROUND.road;
    const spots: number[] = [];
    for (let i = 3; i < len - 3; i++) if (isRoad(i, line[i] - 3) && isRoad(i, line[i] + 3)) spots.push(i);
    const want = size === "small" ? 2 : 3;
    const used: number[] = [];
    for (let b = 0; b < want; b++) {
      const goal = Math.floor(((b + 0.5) * len) / want);
      const near = (list: number[]) => list.filter((i) => used.every((u) => Math.abs(u - i) > 6)).sort((p, q) => Math.abs(p - goal) - Math.abs(q - goal))[0];
      const i = near(spots) ?? near(Array.from({ length: len - 6 }, (_, k) => k + 3));
      if (i === undefined) continue;
      used.push(i);
      for (const row of [i, i + 1]) for (let k = -4; k <= 4; k++) {
        const c = down ? at(line[i] + k, row) : at(row, line[i] + k);
        if (wet[c]) wet[c] = 2;
        else ground[c] = GROUND.road;
      }
    }
  }
  if (kind === "island") {
    const [mx, my] = [5, 4];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < mx || y < my || x >= w - mx || y >= h - my) wet[at(x, y)] = 1;
    // Uferstraße, damit jede Brücke Anschluss hat
    for (let y = my; y < h - my; y++) for (let x = mx; x < w - mx; x++) if (x === mx || y === my || x === w - mx - 1 || y === h - my - 1) ground[at(x, y)] = GROUND.road;
    const x1 = Math.floor(w * 0.25) + rnd(Math.floor(w * 0.5));
    const y1 = Math.floor(h * 0.3) + rnd(Math.floor(h * 0.4));
    const y2 = Math.floor(h * 0.3) + rnd(Math.floor(h * 0.4));
    for (const k of [0, 1]) {
      for (let x = 0; x < mx; x++) wet[at(x, y1 + k)] = 2;
      for (let x = w - mx; x < w; x++) wet[at(x, y2 + k)] = 2;
      for (let y = 0; y < my; y++) wet[at(x1 + k, y)] = 2;
    }
  }
  for (let c = 0; c < n; c++) if (wet[c]) ground[c] = wet[c] === 2 ? GROUND.bridge : GROUND.water;

  // Was von keinem Weg aus zu erreichen ist, wird Felsen
  const seen = new Uint8Array(n);
  let main: number[] = [];
  for (let c = 0; c < n; c++) {
    if (seen[c] || !cityWalkable(ground[c])) continue;
    const list = [c];
    seen[c] = 1;
    for (let k = 0; k < list.length; k++) {
      const x = list[k] % w;
      for (const d of NEXT4(w)) {
        const to = list[k] + d;
        if (to < 0 || to >= n || (d === 1 && x === w - 1) || (d === -1 && x === 0) || seen[to] || !cityWalkable(ground[to])) continue;
        seen[to] = 1;
        list.push(to);
      }
    }
    if (list.length > main.length) main = list;
  }
  const open = new Uint8Array(n);
  for (const c of main) open[c] = 1;
  for (let c = 0; c < n; c++) if (cityWalkable(ground[c]) && !open[c]) ground[c] = GROUND.rock;

  // Häuser: übrig gebliebene Felder, Tür an einem begehbaren Nachbarfeld
  const houses: CityHouse[] = [];
  for (const plot of plots) {
    const cells = plot.filter((c) => ground[c] === GROUND.house);
    const doors = cells.flatMap((c) => NEXT4(w).map((d) => c + d).filter((to) => to >= 0 && to < n && open[to] && cityWalkable(ground[to])));
    if (cells.length < 4 || !doors.length) {
      for (const c of cells) ground[c] = GROUND.rock;
      continue;
    }
    // Türen lieber zur Straße als zum Park
    const street = doors.filter((c) => ground[c] === GROUND.road);
    const list = street.length ? street : doors;
    for (const c of cells) house[c] = houses.length;
    houses.push({ cells, door: list[rnd(list.length)], use: "home", room: Math.min(40, 4 + Math.floor(cells.length * 0.8)), hp: 70 + cells.length * 4 });
  }
  // Besondere Häuser: große Gebäude, weit verteilt
  const big = houses.map((_, i) => i).sort((a, b) => houses[b].cells.length - houses[a].cells.length || a - b).slice(0, Math.max(6, Math.floor(houses.length / 3)));
  const taken: number[] = [];
  const far = (i: number) => Math.min(99, ...taken.map((k) => Math.abs((houses[k].door % w) - (houses[i].door % w)) + Math.abs(Math.floor(houses[k].door / w) - Math.floor(houses[i].door / w))));
  const uses: HouseUse[] = size === "small" ? ["hospital", "police", "school"] : size === "medium" ? ["hospital", "police", "school", "market"] : ["hospital", "police", "school", "market", "hospital", "school"];
  for (const use of uses) {
    const free = big.filter((i) => !taken.includes(i));
    if (!free.length) break;
    const from = free[rnd(Math.min(4, free.length))];
    const i = taken.length ? free.reduce((a, b) => (far(b) > far(a) ? b : a)) : from;
    taken.push(i);
    const b = houses[i];
    b.use = use;
    if (use === "school") Object.assign(b, { room: b.room * 2, hp: b.hp + 120 });
    if (use === "police") b.hp += 150;
    if (use === "market") b.room = Math.floor(b.room * 1.5);
  }
  // Nicht alle passen in die Häuser: Platz für rund vier von fünf Menschen
  const fit = (CITY_SIZES[size].people * 0.8) / houses.reduce((a, b) => a + b.room, 0);
  for (const b of houses) b.room = Math.max(3, Math.round(b.room * fit));
  const edge = main.filter((c) => {
    const x = c % w;
    const y = Math.floor(c / w);
    return (x === 0 || y === 0 || x === w - 1 || y === h - 1) && (ground[c] === GROUND.road || ground[c] === GROUND.bridge);
  }).sort((a, b) => a - b);
  return { w, h, ground, house, houses, edge };
}
