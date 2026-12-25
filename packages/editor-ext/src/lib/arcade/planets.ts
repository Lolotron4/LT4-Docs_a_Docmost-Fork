// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Planetenschwarm": Planeten bauen Schiffe, Schwärme erobern andere Planeten. Alle handeln gleichzeitig;
// über das Netz gehen nur Befehle mit der Nummer des Schritts, in dem sie gelten.
import { arcadeRandom } from "./blocks";

export const PLANETS_W = 1000;
export const PLANETS_H = 620;
/** ms je Schritt */
export const PLANET_TICK = 100;
const FLIGHT = 5.5;
const MAX_TICKS = 6000;
export const PLANET_SHARES = [25, 50, 75, 100];

export interface Planet {
  x: number;
  y: number;
  r: number;
  /** Platz, -1 = neutral */
  s: number;
  /** Schiffe */
  n: number;
}
export interface Fleet {
  s: number;
  n: number;
  from: number;
  to: number;
  /** Abflug und Ankunft */
  a: number;
  b: number;
}
export interface PlanetWorld {
  seed: number;
  tick: number;
  planets: Planet[];
  fleets: Fleet[];
  gone: boolean[];
  /** ab diesem Platz lenkt der Computer */
  humans: number;
  level: string;
}
export interface PlanetOrder {
  k: number;
  s: number;
  from: number[];
  to: number;
  /** Prozent der Schiffe */
  p: number;
}
export const planetTicks = (ms: number) => Math.max(0, Math.floor(ms / PLANET_TICK));
/** Schritte je neuem Schiff */
export const planetEvery = (r: number) => Math.max(6, Math.round(420 / r));
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
export const flightTicks = (a: Planet, b: Planet) => Math.max(3, Math.round((dist(a, b) - a.r - b.r) / FLIGHT));

/** Neue Karte. Alle Mitspielenden haben die gleiche Umgebung, weil sich die Planeten im Kreis wiederholen. */
export function newPlanetWorld(seed: number, humans: number, bots: number, size: string, level: string): PlanetWorld {
  const seats = humans + bots;
  const each = size === "small" ? 2 : size === "large" ? 5 : 3;
  const [cx, cy] = [PLANETS_W / 2, PLANETS_H / 2];
  const rnd = arcadeRandom(seed);
  const planets: Planet[] = [{ x: cx, y: cy, r: 34 + rnd(9), s: -1, n: 25 + rnd(20) }];
  const turn = rnd(628) / 100;
  /** je ein Planet pro Person im selben Abstand; false = kein Platz */
  const ring = (angle: number, far: number, r: number, home: boolean, n: number): boolean => {
    const next = Array.from({ length: seats }, (_, i): Planet => {
      const a = turn + angle + (i * 2 * Math.PI) / seats;
      return { x: Math.round(cx + Math.cos(a) * far * (cx - 50)), y: Math.round(cy + Math.sin(a) * far * (cy - 48)), r, s: home ? i : -1, n };
    });
    const all = [...planets, ...next];
    if (next.some((b) => all.some((a) => a !== b && dist(a, b) < a.r + b.r + 20))) return false;
    planets.push(...next);
    return true;
  };
  ring(0, 0.92, 36, true, 60);
  const count = Math.max(1, Math.min(each, Math.floor(26 / seats)));
  for (let i = 0; i < count; i++) for (let k = 0; k < 80 && !ring(rnd(628) / 100, 0.35 + rnd(66) / 100, 18 + rnd(22), false, 5 + rnd(32)); k++);
  return { seed, tick: 0, planets, fleets: [], gone: Array(seats).fill(false), humans, level };
}
export const copyPlanets = (w: PlanetWorld): PlanetWorld => ({ ...w, planets: w.planets.map((p) => ({ ...p })), fleets: w.fleets.map((f) => ({ ...f })), gone: [...w.gone] });
export const planetTotals = (w: PlanetWorld) =>
  w.gone.map((_, s) => ({
    planets: w.planets.filter((p) => p.s === s).length,
    ships: w.planets.reduce((a, p) => a + (p.s === s ? p.n : 0), 0) + w.fleets.reduce((a, f) => a + (f.s === s ? f.n : 0), 0),
  }));
export const planetAlive = (w: PlanetWorld, s: number) => !w.gone[s] && (w.planets.some((p) => p.s === s) || w.fleets.some((f) => f.s === s));

export function sendShips(w: PlanetWorld, s: number, from: number[], to: number, p: number) {
  for (const i of new Set(from)) {
    const a = w.planets[i];
    if (!a || i === to || a.s !== s || w.gone[s]) continue;
    const n = Math.floor((a.n * p) / 100);
    if (n < 1) continue;
    a.n -= n;
    w.fleets.push({ s, n, from: i, to, a: w.tick, b: w.tick + flightTicks(a, w.planets[to]) });
  }
}
const EVERY: Record<string, number> = { easy: 60, medium: 30, hard: 15 };
/** Computer: sucht das Ziel, das am meisten bringt. Hängt nur vom Stand ab. */
function think(w: PlanetWorld, s: number) {
  const mine = w.planets.map((p, i) => ({ p, i })).filter((x) => x.p.s === s);
  if (!mine.length) return;
  const rnd = arcadeRandom(w.seed + w.tick * 17 + s * 101);
  // Unterwegs befindliche Schiffe schon einrechnen
  const need = w.planets.map((p, i) => {
    const coming = w.fleets.filter((f) => f.to === i);
    const own = coming.filter((f) => f.s === s).reduce((a, f) => a + f.n, 0);
    const other = coming.filter((f) => f.s !== s && (p.s === s || f.s === p.s)).reduce((a, f) => a + f.n, 0);
    return p.s === s ? other - own - p.n : p.n + other - own;
  });
  let best: { from: number; to: number; value: number } | null = null;
  for (const { p: a, i } of mine) {
    if (a.n < 12) continue;
    w.planets.forEach((b, j) => {
      if (j === i || need[j] < 0) return;
      const t = flightTicks(a, b);
      const cost = need[j] + 2 + (b.s >= 0 && b.s !== s ? t / planetEvery(b.r) : 0);
      if (cost > a.n * 0.8) return;
      const value = (b.r * (b.s >= 0 ? 1.5 : 1)) / (cost + 8 + t * 0.5) + rnd(10) / 200;
      if (!best || value > best.value) best = { from: i, to: j, value };
    });
  }
  const b = best as { from: number; to: number; value: number } | null;
  if (b) {
    const a = w.planets[b.from];
    const cost = need[b.to] + 3 + (w.planets[b.to].s >= 0 ? flightTicks(a, w.planets[b.to]) / planetEvery(w.planets[b.to].r) : 0);
    return sendShips(w, s, [b.from], b.to, Math.max(25, Math.min(100, Math.ceil((cost / a.n) * 100) + 5)));
  }
  // Nichts allein zu schaffen: gemeinsam auf den schwächsten Gegner
  const total = mine.reduce((a, x) => a + x.p.n, 0);
  const foe = w.planets.map((p, i) => ({ p, i })).filter((x) => x.p.s !== s && need[x.i] >= 0).sort((x, y) => need[x.i] - need[y.i] || x.i - y.i)[0];
  if (foe && total * 0.6 > need[foe.i] + 15) sendShips(w, s, mine.filter((x) => x.p.n > 10).map((x) => x.i), foe.i, 75);
}

export function stepPlanets(w: PlanetWorld, orders: PlanetOrder[]) {
  for (const o of orders) sendShips(w, o.s, o.from, o.to, o.p);
  for (let s = w.humans; s < w.gone.length; s++) if (w.tick > 10 && (w.tick + s * 7) % (EVERY[w.level] ?? 30) === 0) think(w, s);
  w.tick++;
  for (const p of w.planets) if (p.s >= 0 && p.n < 999 && w.tick % planetEvery(p.r) === 0) p.n++;
  if (!w.fleets.some((f) => f.b <= w.tick)) return;
  for (const f of w.fleets) {
    if (f.b > w.tick) continue;
    const p = w.planets[f.to];
    if (p.s === f.s) p.n += f.n;
    else if (p.n >= f.n) p.n -= f.n;
    else {
      p.n = f.n - p.n;
      p.s = f.s;
    }
  }
  w.fleets = w.fleets.filter((f) => f.b > w.tick);
}
export function planetsGone(w: PlanetWorld, s: number) {
  w.gone[s] = true;
  w.planets.forEach((p) => p.s === s && (p.s = -1));
  w.fleets = w.fleets.filter((f) => f.s !== s);
}
export function planetsOver(w: PlanetWorld): boolean {
  const alive = w.gone.map((_, s) => planetAlive(w, s));
  return alive.filter(Boolean).length < 2 || !alive.slice(0, w.humans).some(Boolean) || w.tick >= MAX_TICKS;
}
export function runPlanets(w: PlanetWorld, orders: PlanetOrder[], tick: number) {
  while (w.tick < tick && !planetsOver(w)) stepPlanets(w, orders.filter((o) => o.k === w.tick));
}
/** Plätze mit den meisten Planeten, dann Schiffen */
export function planetsBest(w: PlanetWorld): number[] {
  const t = planetTotals(w);
  const value = t.map((x) => x.planets * 1e6 + x.ships);
  const top = Math.max(...value);
  return top ? value.flatMap((v, i) => (v === top ? [i] : [])) : [];
}
