// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Kraterschlacht": Fahrzeuge schießen reihum über ein Gelände, das bei jedem Treffer Löcher bekommt.
// Ein Schuss ist eine ganzzahlige Richtung und eine Stärke. Der Server rechnet ihn aus, der Browser
// rechnet denselben Weg nach und spielt ihn ab.
import { arcadeRandom } from "./blocks";

export const CRATER_W = 1000;
export const CRATER_H = 560;
/** Das Gelände ist eine Höhenlinie mit einem Wert alle CRATER_STEP Pixel (y von oben) */
export const CRATER_STEP = 5;
const COLS = CRATER_W / CRATER_STEP + 1;
const FLOOR = CRATER_H - 14;
export const CRATER_HZ = 60;
export const CRATER_HP = 100;
/** So weit darf man pro Zug fahren */
export const CRATER_FUEL = 90;
const GRAVITY = 0.11;
const TOP_SPEED = 13.5;
const BODY = 13;

export type CraterWeapon = "shell" | "heavy" | "triple" | "bouncer" | "drill" | "dirt";
interface WeaponInfo {
  /** Vorrat je Runde, -1 = unbegrenzt */
  ammo: number;
  r: number;
  damage: number;
}
export const CRATER_WEAPONS: Record<CraterWeapon, WeaponInfo> = {
  shell: { ammo: -1, r: 38, damage: 34 },
  heavy: { ammo: 2, r: 66, damage: 52 },
  triple: { ammo: 2, r: 28, damage: 22 },
  bouncer: { ammo: 2, r: 44, damage: 40 },
  drill: { ammo: 2, r: 30, damage: 58 },
  dirt: { ammo: 2, r: 52, damage: 0 },
};
export const CRATER_KEYS = Object.keys(CRATER_WEAPONS) as CraterWeapon[];

export interface CraterTank {
  x: number;
  y: number;
  hp: number;
}
export interface CraterWorld {
  ground: number[];
  tanks: CraterTank[];
  /** Beschleunigung nach rechts je Schritt, in Tausendsteln */
  wind: number;
}
export interface CraterShot {
  s: number;
  dx: number;
  dy: number;
  /** 1–100 */
  p: number;
  w: CraterWeapon;
  /** Schaden in Prozent, steigt in langen Runden */
  boost: number;
}
export interface CraterBlast {
  x: number;
  y: number;
  r: number;
  /** Schritt, in dem es knallt */
  t: number;
  dirt: boolean;
}
export interface CraterResult {
  paths: [number, number][][];
  blasts: CraterBlast[];
  /** Gelände nach jedem Einschlag */
  grounds: number[][];
  /** verlorene Lebenspunkte je Fahrzeug */
  hurt: number[];
}

export function groundAt(g: number[], x: number): number {
  const k = Math.max(0, Math.min(COLS - 1.001, x / CRATER_STEP));
  const i = Math.floor(k);
  return g[i] + (g[i + 1] - g[i]) * (k - i);
}
export function newCraterWorld(seed: number, players: number, land: string): CraterWorld {
  const rnd = arcadeRandom(seed);
  const [rough, middle] = land === "mountains" ? [210, 340] : land === "flat" ? [40, 430] : [120, 390];
  // Glatte Wellen aus wenigen Stützpunkten
  const wave = (every: number, height: number) => {
    const p = Array.from({ length: Math.ceil(COLS / every) + 2 }, () => (rnd(2001) / 1000 - 1) * height);
    return (i: number) => {
      const k = Math.floor(i / every);
      const f = (i % every) / every;
      const s = f * f * (3 - 2 * f);
      return p[k] * (1 - s) + p[k + 1] * s;
    };
  };
  const a = wave(40, rough);
  const b = wave(15, rough / 4);
  const ground = Array.from({ length: COLS }, (_, i) => Math.round(Math.max(130, Math.min(FLOOR - 20, middle + a(i) + b(i)))));
  const gap = (CRATER_W - 120) / Math.max(1, players - 1);
  const order = Array.from({ length: players }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const tanks = order.map((k) => ({ x: Math.round(60 + gap * k + (rnd(41) - 20) * (players > 2 ? 0.6 : 1)), y: 0, hp: CRATER_HP }));
  const w: CraterWorld = { ground, tanks, wind: 0 };
  tanks.forEach((t) => (t.y = Math.round(groundAt(ground, t.x))));
  return w;
}
export const copyCraters = (w: CraterWorld): CraterWorld => ({ ...w, ground: [...w.ground], tanks: w.tanks.map((t) => ({ ...t })) });

/** Weg beim Fahren: hält an Steilhängen, am Rand und vor anderen an. Liefert die neue Stelle. */
export function driveCrater(w: CraterWorld, s: number, by: number): number {
  let { x } = w.tanks[s];
  const d = Math.sign(by);
  for (let k = 0; k < Math.abs(by); k++) {
    const to = x + d;
    if (to < 20 || to > CRATER_W - 20) break;
    if (groundAt(w.ground, x) - groundAt(w.ground, to + d * 4) > 14) break;
    if (w.tanks.some((t, i) => i !== s && t.hp > 0 && Math.abs(t.x - to) < 30 && Math.abs(t.x - to) < Math.abs(t.x - x))) break;
    x = to;
  }
  return x;
}
/** Mündung des Rohrs */
export const craterMuzzle = (t: CraterTank, dx: number, dy: number): [number, number] => {
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  return [t.x + (dx / len) * 24, t.y - 14 + (dy / len) * 24];
};

function blast(w: CraterWorld, b: CraterBlast, deep: boolean) {
  for (let i = Math.max(0, Math.ceil((b.x - b.r) / CRATER_STEP)); i < COLS && i * CRATER_STEP <= b.x + b.r; i++) {
    const h = Math.sqrt(Math.max(0, b.r * b.r - (i * CRATER_STEP - b.x) ** 2));
    const g = w.ground[i];
    if (b.dirt) w.ground[i] = Math.round(Math.max(90, g - h * 1.5));
    // Nur was im Kreis liegt, verschwindet; Erde darüber rutscht nach
    else if (b.y + h > g) w.ground[i] = Math.round(Math.min(FLOOR, g + (b.y + h - Math.max(g, b.y - h)) * (deep ? 1.6 : 1)));
  }
}

/** Führt den Schuss aus und verändert w. */
export function craterShot(w: CraterWorld, shot: CraterShot): CraterResult {
  const info = CRATER_WEAPONS[shot.w];
  const len = Math.sqrt(shot.dx * shot.dx + shot.dy * shot.dy) || 1;
  const [ux, uy] = [shot.dx / len, shot.dy / len];
  const speed = 2.5 + (TOP_SPEED - 2.5) * (shot.p / 100);
  const [mx, my] = craterMuzzle(w.tanks[shot.s], shot.dx, shot.dy);
  const out: CraterResult = { paths: [], blasts: [], grounds: [], hurt: w.tanks.map(() => 0) };
  const balls = (shot.w === "triple" ? [-0.07, 0, 0.07] : [0]).map((k) => {
    const [ax, ay] = [ux - uy * k, uy + ux * k];
    const path: [number, number][] = [[mx, my]];
    out.paths.push(path);
    return { x: mx, y: my, vx: ax * speed, vy: ay * speed, path, fly: true, bounces: shot.w === "bouncer" ? 2 : 0 };
  });
  for (let t = 1; t <= 1500 && balls.some((b) => b.fly); t++) {
    for (const b of balls) {
      if (!b.fly) continue;
      b.vx += w.wind / 1000;
      b.vy += GRAVITY;
      const parts = Math.max(1, Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy)) / 4));
      for (let k = 0; k < parts && b.fly; k++) {
        b.x += b.vx / parts;
        b.y += b.vy / parts;
        if (b.x < -60 || b.x > CRATER_W + 60) {
          b.fly = false;
          break;
        }
        // Das eigene Fahrzeug trifft man nicht gleich beim Abschuss
        const tank = w.tanks.some((q, i) => q.hp > 0 && (i !== shot.s || t > 12) && (q.x - b.x) ** 2 + (q.y - 9 - b.y) ** 2 < BODY * BODY);
        const land = b.x >= 0 && b.x <= CRATER_W && b.y >= groundAt(w.ground, b.x);
        if (!tank && !land) continue;
        if (!tank && b.bounces > 0) {
          b.bounces--;
          // An der Neigung des Bodens abprallen
          const slope = (groundAt(w.ground, b.x + 8) - groundAt(w.ground, b.x - 8)) / 16;
          const n = Math.sqrt(slope * slope + 1);
          const [nx, ny] = [slope / n, -1 / n];
          const into = b.vx * nx + b.vy * ny;
          if (into < 0) {
            b.vx = (b.vx - 2 * into * nx) * 0.72;
            b.vy = (b.vy - 2 * into * ny) * 0.72;
          }
          b.y = groundAt(w.ground, b.x) - 1;
          continue;
        }
        b.fly = false;
        const hit: CraterBlast = { x: Math.round(b.x), y: Math.round(b.y), r: info.r, t, dirt: shot.w === "dirt" };
        out.blasts.push(hit);
        if (!hit.dirt) {
          w.tanks.forEach((q, i) => {
            if (q.hp <= 0) return;
            const d = Math.sqrt((q.x - hit.x) ** 2 + (q.y - 9 - hit.y) ** 2);
            const reach = info.r + BODY;
            if (d < reach) out.hurt[i] += (info.damage * shot.boost * Math.min(1, (1.25 * (reach - d)) / reach)) / 100;
          });
        }
        blast(w, hit, shot.w === "drill");
        out.grounds.push([...w.ground]);
      }
      b.path.push([Math.round(b.x * 10) / 10, Math.round(b.y * 10) / 10]);
    }
  }
  w.tanks.forEach((q, i) => {
    if (q.hp <= 0) return;
    const y = Math.round(groundAt(w.ground, q.x));
    // Tiefer Fall tut weh
    if (y - q.y > 24) out.hurt[i] += (y - q.y - 24) / 4;
    q.y = y;
    out.hurt[i] = Math.min(q.hp, Math.round(out.hurt[i]));
    q.hp -= out.hurt[i];
  });
  return out;
}
/** So lange dauert es, den Schuss anzusehen */
export const craterShotMs = (r: CraterResult): number => (Math.max(0, ...r.paths.map((p) => p.length)) * 1000) / CRATER_HZ + 900;
