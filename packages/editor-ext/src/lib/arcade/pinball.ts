// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Flipper: eigener Tisch "Polarstation" mit fester Schrittweite.
//
// Der Browser spielt eine Kugel und merkt sich nur, wann welche Taste gedrückt war. Der Server
// spielt dieselben Eingaben noch einmal ab und kommt auf dieselben Punkte. Damit das in jedem
// Browser gleich ausgeht, rechnet der Tisch nur mit + - * / und Wurzel; Winkel stehen in einer
// gerundeten Tabelle.
export const PINBALL_W = 372;
export const PINBALL_H = 700;
/** Schritte je Sekunde */
export const PINBALL_HZ = 240;
export const BALL_R = 9;
export const FLIPPER_LEN = 52;
export const FLIPPER_R = 6;
/** Tasten als Bits */
export const KEY_LEFT = 1;
export const KEY_RIGHT = 2;
export const KEY_PLUNGER = 4;
/** Höchstdauer einer Kugel (10 Minuten) */
const MAX_TICKS = 10 * 60 * PINBALL_HZ;

const DT = 1 / PINBALL_HZ;
const GRAVITY = 620;
const MAX_SPEED = 1300;
const round = (v: number) => Math.round(v * 1e6) / 1e6;

type Seg = [number, number, number, number];
/** Spiegelachse des Spielfelds ohne Abschussbahn: links 20, rechts 352 */
const flip = (x: number) => PINBALL_W - x;
const both = (s: Seg[]): Seg[] => [...s, ...s.map(([a, b, c, d]): Seg => [flip(a), b, flip(c), d])];

const ARC: Seg[] = (() => {
  const pts = Array.from({ length: 25 }, (_, i) => {
    const a = Math.PI + (Math.PI * i) / 24;
    return [round(200 + 180 * Math.cos(a)), round(190 + 180 * Math.sin(a))];
  });
  return pts.slice(1).map((p, i): Seg => [pts[i][0], pts[i][1], p[0], p[1]]);
})();
/** Feste Wände */
export const PINBALL_WALLS: Seg[] = [
  ...ARC,
  [20, 190, 20, 700],
  [380, 190, 380, 700],
  [352, 190, 352, 700],
  // Trenner der drei Bahnen oben
  [111, 88, 111, 118], [161, 78, 161, 112], [211, 78, 211, 112], [261, 88, 261, 118],
  // Führung zu den Flipperfingern
  ...both([[52, 520, 52, 578], [52, 578, 116, 616]]),
  // Rückseiten der Schleudern
  ...both([[84, 490, 84, 552], [84, 552, 124, 580]]),
];
/** Schleudern: stoßen die Kugel ab */
export const PINBALL_SLINGS: Seg[] = both([[84, 490, 124, 580]]);
/** Klappe, die die Abschussbahn schließt */
export const PINBALL_GATE: Seg = [352, 190, 375, 140];
export const PINBALL_BUMPERS: [number, number, number][] = [[126, 205, 22], [246, 205, 22], [186, 280, 24]];
/** Zielscheiben: links drei, rechts drei */
export const PINBALL_TARGETS: Seg[] = both([[26, 330, 26, 358], [26, 366, 26, 394], [26, 402, 26, 430]]);
/** Bahnen oben: x von, x bis, y */
export const PINBALL_LANES: [number, number, number][] = [[111, 161, 100], [161, 211, 100], [211, 261, 100]];
export const PINBALL_PIVOTS: [number, number][] = [[122, 620], [flip(122), 620]];

/** Flipperwinkel in Stufen: 0 = Ruhe (unten), STEPS = ganz oben */
const STEPS = 14;
const REST = 0.49;
const UP = -0.52;
const TABLE = Array.from({ length: STEPS + 1 }, (_, i) => {
  const a = REST + ((UP - REST) * i) / STEPS;
  return [round(Math.cos(a)), round(Math.sin(a))];
});
/** Winkelgeschwindigkeit beim Hochschlagen; eine Stufe je Schritt */
const OMEGA = ((REST - UP) / STEPS) * PINBALL_HZ;

export interface PinballTable {
  score: number;
  /** Punktefaktor 1–5 */
  mult: number;
  lanes: boolean[];
  targets: boolean[];
}
export const newPinballTable = (): PinballTable => ({ score: 0, mult: 1, lanes: [false, false, false], targets: Array(6).fill(false) });

export interface PinballBall extends PinballTable {
  tick: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** noch in der Abschussbahn */
  lane: boolean;
  charge: number;
  /** Stufe je Flipper */
  arm: [number, number];
  /** Schritte seit dem Abschuss, für den Kugelretter */
  live: number;
  saved: boolean;
  slow: number;
  over: boolean;
  /** Treffer dieses Schritts für Anzeige und Ton: b0–b2, s0–s1, t0–t5, l0–l2, save, bonus */
  hits: string[];
}
const START = { x: 366, y: 640 };
/** So lange rettet der Kugelretter nach dem Abschuss */
export const PINBALL_SAVE_TICKS = 12 * PINBALL_HZ;
export const PINBALL_CHARGE_TICKS = 220;

export const newPinballBall = (t: PinballTable): PinballBall => ({
  score: t.score, mult: t.mult, lanes: [...t.lanes], targets: [...t.targets],
  tick: 0, ...START, vx: 0, vy: 0, lane: true, charge: 0, arm: [0, 0], live: 0, saved: false, slow: 0, over: false, hits: [],
});
export const flipperTip = (b: PinballBall, side: 0 | 1): [number, number] => {
  const [c, s] = TABLE[b.arm[side]];
  const [px, py] = PINBALL_PIVOTS[side];
  return [px + (side ? -c : c) * FLIPPER_LEN, py + s * FLIPPER_LEN];
};

/** Nächster Punkt der Strecke zur Kugel; Rückgabe: Normale, Abstand, Lage 0–1 */
function near(b: PinballBall, [ax, ay, bx, by]: Seg) {
  const dx = bx - ax;
  const dy = by - ay;
  let k = ((b.x - ax) * dx + (b.y - ay) * dy) / (dx * dx + dy * dy);
  k = k < 0 ? 0 : k > 1 ? 1 : k;
  const nx = b.x - (ax + dx * k);
  const ny = b.y - (ay + dy * k);
  const d = Math.sqrt(nx * nx + ny * ny);
  return d > 0 ? { nx: nx / d, ny: ny / d, d, k } : { nx: 0, ny: -1, d: 0, k };
}
/** Abprallen; svx/svy = Geschwindigkeit der Fläche. true = getroffen */
function bounce(b: PinballBall, nx: number, ny: number, depth: number, e: number, svx = 0, svy = 0): boolean {
  b.x += nx * depth;
  b.y += ny * depth;
  const v = (b.vx - svx) * nx + (b.vy - svy) * ny;
  if (v >= 0) return false;
  b.vx -= (1 + e) * v * nx;
  b.vy -= (1 + e) * v * ny;
  return v < -30;
}
function wall(b: PinballBall, s: Seg, e: number): boolean {
  const h = near(b, s);
  return h.d < BALL_R && bounce(b, h.nx, h.ny, BALL_R - h.d, e);
}

/** Rechnet einen Schritt weiter (verändert b). */
export function stepPinball(b: PinballBall, keys: number): void {
  if (b.over) return;
  b.tick++;
  b.hits = [];
  const add = (points: number, hit: string) => {
    b.score += points * b.mult;
    b.hits.push(hit);
  };
  const spin: [number, number] = [0, 0];
  for (const side of [0, 1] as const) {
    const want = keys & (side ? KEY_RIGHT : KEY_LEFT) ? STEPS : 0;
    if (b.arm[side] < want) (b.arm[side] += 1), (spin[side] = -OMEGA);
    else if (b.arm[side] > want) (b.arm[side] -= 1), (spin[side] = OMEGA);
  }
  if (b.lane && b.y >= START.y && b.vy >= 0) {
    // Kugel liegt auf dem Abschuss
    b.x = START.x;
    b.y = START.y;
    b.vx = b.vy = 0;
    if (keys & KEY_PLUNGER) b.charge = Math.min(PINBALL_CHARGE_TICKS, b.charge + 1);
    else if (b.charge) {
      b.vy = -(520 + (780 * b.charge) / PINBALL_CHARGE_TICKS);
      b.charge = 0;
    }
    if (b.tick >= MAX_TICKS) b.over = true;
    if (!b.vy) return;
  }
  b.vy += GRAVITY * DT;
  const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
  if (speed > MAX_SPEED) {
    b.vx *= MAX_SPEED / speed;
    b.vy *= MAX_SPEED / speed;
  }
  const y0 = b.y;
  b.x += b.vx * DT;
  b.y += b.vy * DT;

  for (const s of PINBALL_WALLS) wall(b, s, 0.45);
  if (b.lane && b.x < 335) b.lane = false;
  if (!b.lane) {
    wall(b, PINBALL_GATE, 0.5);
    b.live++;
  }
  PINBALL_SLINGS.forEach((s, i) => {
    const h = near(b, s);
    if (h.d >= BALL_R) return;
    if (bounce(b, h.nx, h.ny, BALL_R - h.d, 0.6) && h.k > 0.1 && h.k < 0.9) {
      b.vx += h.nx * 330;
      b.vy += h.ny * 330;
      add(20, "s" + i);
    }
  });
  PINBALL_BUMPERS.forEach(([x, y, r], i) => {
    const dx = b.x - x;
    const dy = b.y - y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d >= r + BALL_R || !d) return;
    bounce(b, dx / d, dy / d, r + BALL_R - d, 0.7);
    b.vx += (dx / d) * 260;
    b.vy += (dy / d) * 260;
    add(100, "b" + i);
  });
  PINBALL_TARGETS.forEach((s, i) => {
    if (!wall(b, s, 0.6) || b.targets[i]) return;
    b.targets[i] = true;
    add(500, "t" + i);
    if (b.targets.every(Boolean)) {
      b.targets = b.targets.map(() => false);
      add(5000, "bonus");
    }
  });
  PINBALL_LANES.forEach(([x0, x1, y], i) => {
    if (b.x <= x0 || b.x >= x1 || (y0 - y) * (b.y - y) >= 0) return;
    if (!b.lanes[i]) {
      b.lanes[i] = true;
      add(250, "l" + i);
    }
    if (b.lanes.every(Boolean)) {
      b.lanes = [false, false, false];
      if (b.mult < 5) b.mult++;
      add(1000, "mult");
    }
  });
  for (const side of [0, 1] as const) {
    const [px, py] = PINBALL_PIVOTS[side];
    const [tx, ty] = flipperTip(b, side);
    const h = near(b, [px, py, tx, ty]);
    if (h.d >= BALL_R + FLIPPER_R) continue;
    // Geschwindigkeit der Fläche an der Trefferstelle (rechts gespiegelt)
    const w = side ? -spin[side] : spin[side];
    bounce(b, h.nx, h.ny, BALL_R + FLIPPER_R - h.d, spin[side] < 0 ? 0.25 : 0.35, -w * (ty - py) * h.k, w * (tx - px) * h.k);
  }

  // Liegt die Kugel irgendwo fest, gibt der Tisch einen kleinen Stoß
  b.slow = b.vx * b.vx + b.vy * b.vy < 400 && !(keys & 3) && !b.lane ? b.slow + 1 : 0;
  if (b.slow > 2 * PINBALL_HZ) {
    b.vx += b.x < 186 ? 160 : -160;
    b.vy -= 260;
    b.slow = 0;
  }
  if (b.y > PINBALL_H + 20) {
    if (!b.saved && b.live < PINBALL_SAVE_TICKS) {
      Object.assign(b, START, { vx: 0, vy: 0, lane: true, charge: 0, live: 0, saved: true, slow: 0 });
      b.hits.push("save");
    } else b.over = true;
  }
  if (b.tick >= MAX_TICKS) b.over = true;
}

/** Eingaben als Text: je Änderung die Schritte seit der letzten Änderung (Basis 36) und die Tasten. */
export class PinballRecorder {
  private out: string[] = [];
  private last = 0;
  private keys = 0;
  private size = 0;
  /** Vor jedem Schritt aufrufen; liefert die Tasten, die gelten. */
  push(tick: number, keys: number): number {
    if (keys !== this.keys && this.size < PINBALL_MAX_INPUT - 12) {
      const item = (tick - this.last).toString(36) + "." + keys;
      this.out.push(item);
      this.size += item.length + 1;
      this.last = tick;
      this.keys = keys;
    }
    return this.keys;
  }
  toString() {
    return this.out.join(",");
  }
}
export const PINBALL_MAX_INPUT = 18_000;

/** Spielt eine Kugel mit aufgezeichneten Eingaben ab. null = Eingaben ungültig. */
export function replayPinball(table: PinballTable, input: string): PinballBall | null {
  if (input.length > PINBALL_MAX_INPUT) return null;
  const events: [number, number][] = [];
  let at = 0;
  for (const part of input ? input.split(",") : []) {
    const m = /^([0-9a-z]{1,5})\.([0-7])$/.exec(part);
    if (!m) return null;
    at += parseInt(m[1], 36);
    events.push([at, Number(m[2])]);
  }
  const b = newPinballBall(table);
  let keys = 0;
  let i = 0;
  while (!b.over) {
    while (i < events.length && events[i][0] <= b.tick) keys = events[i++][1];
    // Ohne weitere Eingaben bliebe die Kugel für immer auf dem Abschuss liegen
    if (i >= events.length && b.lane && b.y >= START.y && !b.vy && !(keys & KEY_PLUNGER) && !b.charge) return b;
    stepPinball(b, keys);
  }
  return b;
}
