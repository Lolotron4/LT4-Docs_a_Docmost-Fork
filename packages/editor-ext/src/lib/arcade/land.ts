// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Grenzgänger": Wer sein Gebiet verlässt und wieder zurückkommt, bekommt alles, was er umrundet hat.
// Wie bei der Schlange rechnen Browser und Server dieselben Schritte, über das Netz gehen nur Richtungen.
import { arcadeRandom } from "./blocks";

export const LAND_W = 44;
export const LAND_H = 28;
const SIZE = LAND_W * LAND_H;
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
const SPEED: Record<string, number> = { slow: 170, normal: 130, fast: 95 };
/** Schritte bis zum Wiedereinstieg */
export const LAND_BACK = 20;

export interface LandRunner {
  p: number;
  /** Richtung; -1 = steht noch */
  d: number;
  /** offene Spur vom eigenen Gebiet weg */
  trail: number[];
  alive: boolean;
  /** Schritt, in dem es weitergeht */
  back: number;
  /** ausgestiegen */
  gone: boolean;
  kills: number;
  bot: boolean;
}
export interface LandWorld {
  seed: number;
  tick: number;
  /** letzter Schritt */
  end: number;
  speed: string;
  /** Gebiet je Feld: 0 = frei, sonst Platz + 1 */
  own: number[];
  runners: LandRunner[];
  n: number;
}
export interface LandTurn {
  k: number;
  s: number;
  d: number;
}
export const landTicks = (speed: string, ms: number) => Math.max(0, Math.floor(ms / (SPEED[speed] ?? SPEED.normal)));
export const landTime = (speed: string, tick: number) => tick * (SPEED[speed] ?? SPEED.normal);
const step = (p: number, d: number): number => {
  const x = (p % LAND_W) + DX[d];
  const y = Math.floor(p / LAND_W) + DY[d];
  return x < 0 || y < 0 || x >= LAND_W || y >= LAND_H ? -1 : y * LAND_W + x;
};
/** Setzt jemanden mit 3 × 3 Feldern auf einen möglichst freien Platz */
function place(w: LandWorld, s: number) {
  let best = -1;
  let top = -Infinity;
  for (let k = 0; k < 24; k++) {
    const rnd = arcadeRandom(w.seed + ++w.n * 6007);
    const [x, y] = [2 + rnd(LAND_W - 4), 2 + rnd(LAND_H - 4)];
    let taken = 0;
    for (let i = 0; i < 9; i++) if (w.own[(y - 1 + Math.floor(i / 3)) * LAND_W + x - 1 + (i % 3)]) taken++;
    const near = Math.min(20, ...w.runners.flatMap((r, i) => (i !== s && r.alive ? [Math.abs((r.p % LAND_W) - x) + Math.abs(Math.floor(r.p / LAND_W) - y)] : [])));
    if (near - taken * 5 > top) {
      top = near - taken * 5;
      best = y * LAND_W + x;
    }
  }
  const r = w.runners[s];
  Object.assign(r, { p: best, d: -1, trail: [], alive: true });
  for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) w.own[best + dy * LAND_W + dx] = s + 1;
}
export function newLandWorld(seed: number, players: number, bots: number, speed: string, seconds: number): LandWorld {
  const w: LandWorld = {
    seed, tick: 0, end: landTicks(speed, seconds * 1000), speed, own: Array(SIZE).fill(0), n: 0,
    runners: Array.from({ length: players + bots }, (_, i) => ({ p: 0, d: -1, trail: [], alive: false, back: 0, gone: false, kills: 0, bot: i >= players })),
  };
  w.runners.forEach((_, i) => place(w, i));
  return w;
}
export const landCounts = (w: LandWorld): number[] => {
  const c = w.runners.map(() => 0);
  for (const o of w.own) if (o) c[o - 1]++;
  return c;
};
export const landPercent = (cells: number) => Math.round((cells * 1000) / SIZE) / 10;

/** Alles, was vom Rand aus nicht erreichbar ist, ohne eigenes Gebiet zu betreten, gehört jetzt dazu */
function enclose(w: LandWorld, s: number) {
  const me = s + 1;
  for (const p of w.runners[s].trail) w.own[p] = me;
  w.runners[s].trail = [];
  const out = new Uint8Array(SIZE);
  const todo: number[] = [];
  const add = (p: number) => {
    if (p < 0 || out[p] || w.own[p] === me) return;
    out[p] = 1;
    todo.push(p);
  };
  for (let x = 0; x < LAND_W; x++) {
    add(x);
    add((LAND_H - 1) * LAND_W + x);
  }
  for (let y = 0; y < LAND_H; y++) {
    add(y * LAND_W);
    add(y * LAND_W + LAND_W - 1);
  }
  while (todo.length) {
    const p = todo.pop()!;
    for (let d = 0; d < 4; d++) add(step(p, d));
  }
  for (let p = 0; p < SIZE; p++) if (!out[p]) w.own[p] = me;
}
function kill(w: LandWorld, s: number) {
  const r = w.runners[s];
  Object.assign(r, { alive: false, trail: [], back: w.tick + LAND_BACK });
  for (let p = 0; p < SIZE; p++) if (w.own[p] === s + 1) w.own[p] = 0;
}
export function landGone(w: LandWorld, s: number) {
  w.runners[s].gone = true;
  if (w.runners[s].alive) kill(w, s);
}
/** Erste Richtung des kürzesten Wegs zu einem Feld, für das goal gilt; -1 = keiner */
function route(w: LandWorld, s: number, goal: (p: number) => boolean, far: number): number {
  const r = w.runners[s];
  const own = new Set(r.trail);
  const seen = new Set([r.p]);
  let edge: [number, number][] = [[r.p, -1]];
  for (let k = 0; k < far && edge.length; k++) {
    const next: [number, number][] = [];
    for (const [p, first] of edge) {
      for (let e = 0; e < 4; e++) {
        // Geradeaus zuerst, Kehrtwende geht nicht
        const d = ((r.d < 0 ? 0 : r.d) + e) % 4;
        if (first < 0 && r.d >= 0 && (d + 2) % 4 === r.d) continue;
        const q = step(p, d);
        if (q < 0 || seen.has(q) || own.has(q)) continue;
        const f = first < 0 ? d : first;
        if (goal(q)) return f;
        seen.add(q);
        next.push([q, f]);
      }
    }
    edge = next;
  }
  return -1;
}
/** Computer: Schleifen ziehen, fremde Spuren in der Nähe kreuzen, bei Gefahr nach Hause. Nur vom Stand abhängig. */
function think(w: LandWorld, s: number): number {
  const r = w.runners[s];
  const me = s + 1;
  const home = w.own[r.p] === me;
  const rnd = arcadeRandom(w.seed + s * 977 + Math.floor(w.tick / 60) * 31);
  const want = 9 + rnd(14);
  const hunt = w.runners.flatMap((q, i) => (i !== s && q.alive ? q.trail : []));
  if (hunt.length && w.tick % 2 === 0) {
    const near = new Set(hunt);
    const d = route(w, s, (p) => near.has(p), home ? 7 : 4);
    if (d >= 0) return d;
  }
  if (home) return route(w, s, (p) => w.own[p] !== me, 60);
  const danger = w.runners.some((q, i) => i !== s && q.alive && r.trail.some((p) => Math.abs((p % LAND_W) - (q.p % LAND_W)) + Math.abs(Math.floor(p / LAND_W) - Math.floor(q.p / LAND_W)) < 5));
  if (danger || r.trail.length >= want) return route(w, s, (p) => w.own[p] === me, 80);
  const side = rnd(2) ? 1 : 3;
  const leg = Math.max(3, Math.floor(want / 3));
  const turnNow = r.trail.length % leg === leg - 1;
  for (const d of turnNow ? [(r.d + side) % 4, r.d, (r.d + 4 - side) % 4] : [r.d, (r.d + side) % 4, (r.d + 4 - side) % 4]) {
    const q = step(r.p, d);
    if (q >= 0 && !r.trail.includes(q)) return d;
  }
  return r.d;
}

export function stepLand(w: LandWorld, turns: Record<number, number> = {}) {
  w.runners.forEach((r, s) => {
    if (!r.alive && !r.gone && w.tick >= r.back) place(w, s);
  });
  const from = w.runners.map((r) => r.p);
  w.runners.forEach((r, s) => {
    if (!r.alive) return;
    const d = r.bot ? think(w, s) : turns[s];
    if (d !== undefined && d >= 0 && (r.d < 0 || (d + 2) % 4 !== r.d || !r.trail.length)) r.d = d;
  });
  w.tick++;
  const dead = new Set<number>();
  const moved = w.runners.map((r) => {
    const q = r.alive && r.d >= 0 ? step(r.p, r.d) : -1;
    if (q < 0) return false;
    r.p = q;
    return true;
  });
  // Spuren kreuzen: Wem die Spur gehört, der fliegt raus
  w.runners.forEach((r, s) => {
    if (!r.alive || !moved[s]) return;
    w.runners.forEach((q, i) => {
      if (!q.alive || !q.trail.includes(r.p)) return;
      dead.add(i);
      if (i !== s) r.kills++;
    });
  });
  // Zusammenstoß: Im eigenen Gebiet ist man sicher
  w.runners.forEach((r, s) => w.runners.forEach((q, i) => {
    if (i <= s || !r.alive || !q.alive || !(r.p === q.p || (r.p === from[i] && q.p === from[s]))) return;
    const [a, b] = [w.own[r.p] === s + 1, w.own[q.p] === i + 1];
    if (!a) dead.add(s);
    if (!b) dead.add(i);
    if (a && !b) r.kills++;
    if (b && !a) q.kills++;
  }));
  dead.forEach((s) => kill(w, s));
  w.runners.forEach((r, s) => {
    if (!r.alive || !moved[s]) return;
    if (w.own[r.p] === s + 1) {
      if (r.trail.length) enclose(w, s);
    } else r.trail.push(r.p);
  });
  // Wer kein Feld mehr hat, fängt neu an
  const left = landCounts(w);
  w.runners.forEach((r, s) => r.alive && !left[s] && kill(w, s));
}
export function runLand(w: LandWorld, turns: LandTurn[], tick: number) {
  while (w.tick < tick && !landOver(w)) {
    const now: Record<number, number> = {};
    for (const t of turns) if (t.k === w.tick) now[t.s] = t.d;
    stepLand(w, now);
  }
}
export const copyLand = (w: LandWorld): LandWorld => ({ ...w, own: [...w.own], runners: w.runners.map((r) => ({ ...r, trail: [...r.trail] })) });
/** Zeit um, alle Menschen weg oder das ganze Feld gehört einer Person */
export const landOver = (w: LandWorld): boolean => w.tick >= w.end || w.runners.every((r) => r.bot || r.gone) || (w.own[0] > 0 && w.own.every((o) => o === w.own[0]));
