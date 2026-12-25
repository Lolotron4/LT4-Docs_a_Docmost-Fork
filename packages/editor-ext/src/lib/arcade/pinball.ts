// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Flipper-Physik mit fester Schrittweite. Die Tische stehen in pinball-tables.ts.
//
// Der Browser spielt eine Kugel und merkt sich nur, wann welche Taste gedrückt war. Der Server
// spielt dieselben Eingaben noch einmal ab und kommt auf dieselben Punkte. Damit das in jedem
// Browser gleich ausgeht, rechnet der Tisch nur mit + - * / und Wurzel; Winkel stehen in einer
// gerundeten Tabelle.
import { PinballGoal, PinballLayout, pinballLayout, PinballSeg } from "./pinball-tables";

export const PINBALL_H = 700;
/** Schritte je Sekunde */
export const PINBALL_HZ = 240;
export const BALL_R = 9;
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

/** Klappe, die die Abschussbahn schließt */
export const PINBALL_GATE: PinballSeg = [352, 190, 375, 140];
const SPIN_POINTS = 50;
/** Mindesttempo in Pfadrichtung für eine Rampe und Tempo darauf */
const RAMP_SPEED = 260;
const RIDE = 430;
const HOLD = 0.6 * PINBALL_HZ;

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
  /** Tisch; fehlt in alten Spielständen = Polarstation */
  layout?: string;
  score: number;
  /** Punktefaktor 1–5 */
  mult: number;
  lanes: boolean[];
  targets: boolean[];
  /** Nummer des laufenden Auftrags und Fortschritt */
  mission?: number;
  progress?: number;
}
export const newPinballTable = (layout: string): PinballTable => {
  const l = pinballLayout(layout);
  return { layout, score: 0, mult: 1, lanes: l.lanes.map(() => false), targets: l.banks.flatMap((b) => b.segs.map(() => false)), mission: 0, progress: 0 };
};

export interface PinballBall extends PinballTable {
  mission: number;
  progress: number;
  tick: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** noch in der Abschussbahn */
  lane: boolean;
  charge: number;
  /** Stufe je Flipper */
  arm: number[];
  /** Rampe, auf der die Kugel fährt (-1 = keine), und Strecke darauf */
  ramp: number;
  rode: number;
  /** Loch, in dem sie liegt (-1 = keins), Schritte bis zum Auswurf, danach Schonzeit */
  hole: number;
  hold: number;
  /** Schritte seit dem Abschuss, für den Kugelretter */
  live: number;
  saved: boolean;
  slow: number;
  over: boolean;
  /** Treffer dieses Schritts für die Anzeige: Buchstabe und Nummer (b Bumper, s Schleuder, t Ziel, l Bahn, r Rampe, h Loch, w Drehkreuz) sowie save, bonus, mult, mission */
  hits: string[];
}
const START = { x: 366, y: 640 };
/** So lange rettet der Kugelretter nach dem Abschuss */
export const PINBALL_SAVE_TICKS = 12 * PINBALL_HZ;
export const PINBALL_CHARGE_TICKS = 220;

export const newPinballBall = (t: PinballTable): PinballBall => ({
  layout: t.layout, score: t.score, mult: t.mult, lanes: [...t.lanes], targets: [...t.targets], mission: t.mission ?? 0, progress: t.progress ?? 0,
  tick: 0, ...START, vx: 0, vy: 0, lane: true, charge: 0, arm: pinballLayout(t.layout).flippers.map(() => 0), ramp: -1, rode: 0, hole: -1, hold: 0,
  live: 0, saved: false, slow: 0, over: false, hits: [],
});
/** Was nach der Kugel auf dem Tisch bleibt */
export const pinballTableOf = ({ layout, score, mult, lanes, targets, mission, progress }: PinballBall): PinballTable => ({ layout, score, mult, lanes, targets, mission, progress });
export const flipperTip = (b: PinballBall, i: number): [number, number] => {
  const f = pinballLayout(b.layout).flippers[i];
  const [c, s] = TABLE[b.arm[i]];
  return [f.x + (f.side ? -c : c) * f.len, f.y + s * f.len];
};
/** Bumper, auch wandernde, zum Zeitpunkt tick */
export function bumperAt(b: PinballLayout["bumpers"][number], tick: number): [number, number] {
  if (!b.move) return [b.x, b.y];
  const k = (tick % b.move.ticks) / b.move.ticks;
  return [b.x + b.move.dx * (k < 0.5 ? 2 * k : 2 - 2 * k), b.y];
}
/** Punkt auf dem Rampenpfad nach der Strecke at; null = am Ende */
export function rampPoint(path: [number, number][], at: number): [number, number] | null {
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1];
    const dx = path[i][0] - ax;
    const dy = path[i][1] - ay;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (at < d) return [ax + (dx * at) / d, ay + (dy * at) / d];
    at -= d;
  }
  return null;
}
export const pinballMission = (t: { layout?: string; mission?: number }): [PinballGoal, number] => {
  const m = pinballLayout(t.layout).missions;
  return m[(t.mission ?? 0) % m.length];
};
const GOALS: Record<string, PinballGoal> = { b: "bumper", t: "target", l: "lane", r: "ramp", h: "hole", w: "spinner" };

/** Nächster Punkt der Strecke zur Kugel; Rückgabe: Normale, Abstand, Lage 0–1 */
function near(b: PinballBall, [ax, ay, bx, by]: PinballSeg) {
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
function wall(b: PinballBall, s: PinballSeg, e: number): boolean {
  const h = near(b, s);
  return h.d < BALL_R && bounce(b, h.nx, h.ny, BALL_R - h.d, e);
}

/** Rechnet einen Schritt weiter (verändert b). */
export function stepPinball(b: PinballBall, keys: number): void {
  if (b.over) return;
  const l = pinballLayout(b.layout);
  b.tick++;
  b.hits = [];
  const goal = (g: PinballGoal) => {
    const [want, n] = pinballMission(b);
    if (want !== g || ++b.progress < n) return;
    b.mission++;
    b.progress = 0;
    b.score += 3000 * Math.min(b.mission, 10) * b.mult;
    b.hits.push("mission");
  };
  const add = (points: number, hit: string) => {
    b.score += points * b.mult;
    b.hits.push(hit);
    const g = GOALS[hit[0]];
    if (g && hit.length < 4 && hit !== "bonus") goal(g);
  };
  const spin = l.flippers.map((f, i) => {
    const want = keys & (f.side ? KEY_RIGHT : KEY_LEFT) ? STEPS : 0;
    if (b.arm[i] === want) return 0;
    b.arm[i] += b.arm[i] < want ? 1 : -1;
    return want ? -OMEGA : OMEGA;
  });
  if (b.tick >= MAX_TICKS) b.over = true;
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
    if (!b.vy) return;
  }
  if (b.ramp >= 0) {
    const ramp = l.ramps[b.ramp];
    b.rode += RIDE * DT;
    const p = rampPoint(ramp.path, b.rode);
    [b.x, b.y] = p ?? ramp.path[ramp.path.length - 1];
    if (p) return;
    [b.vx, b.vy] = ramp.out;
    b.ramp = -1;
    b.hold = -60;
    return;
  }
  if (b.hole >= 0) {
    if (--b.hold > 0) return;
    const h = l.holes[b.hole];
    [b.x, b.y] = h.to ?? [h.x, h.y];
    b.vx = h.out[0] + (h.spread ?? 0) * ((b.tick % 4) - 1.5) / 1.5;
    b.vy = h.out[1];
    b.hole = -1;
    b.hold = -120;
    return;
  }
  if (b.hold < 0) b.hold++;
  b.vy += GRAVITY * DT;
  for (const w of l.wells) {
    const dx = w.x - b.x;
    const dy = w.y - b.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d >= w.r || d < 1 || b.hold < 0) continue;
    const k = ((1 - d / w.r) * DT) / d;
    b.vx += (dx * w.pull - dy * w.swirl) * k;
    b.vy += (dy * w.pull + dx * w.swirl) * k;
  }
  const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
  if (speed > MAX_SPEED) {
    b.vx *= MAX_SPEED / speed;
    b.vy *= MAX_SPEED / speed;
  }
  const x0 = b.x;
  const y0 = b.y;
  b.x += b.vx * DT;
  b.y += b.vy * DT;

  for (const s of l.walls) wall(b, s, 0.45);
  if (b.lane && b.x < 335) b.lane = false;
  if (!b.lane) {
    wall(b, PINBALL_GATE, 0.5);
    b.live++;
  }
  l.slings.forEach((s, i) => {
    const h = near(b, s);
    if (h.d >= BALL_R) return;
    if (bounce(b, h.nx, h.ny, BALL_R - h.d, 0.6) && h.k > 0.1 && h.k < 0.9) {
      b.vx += h.nx * 330;
      b.vy += h.ny * 330;
      add(20, "s" + i);
    }
  });
  l.bumpers.forEach((o, i) => {
    const [x, y] = bumperAt(o, b.tick);
    const dx = b.x - x;
    const dy = b.y - y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d >= o.r + BALL_R || !d) return;
    bounce(b, dx / d, dy / d, o.r + BALL_R - d, 0.7);
    b.vx += (dx / d) * 260;
    b.vy += (dy / d) * 260;
    add(100, "b" + i);
  });
  let first = 0;
  for (const bank of l.banks) {
    const at = first;
    first += bank.segs.length;
    bank.segs.forEach((s, j) => {
      const i = at + j;
      if (bank.drop && b.targets[i]) return;
      if (!wall(b, s, 0.6) || b.targets[i]) return;
      b.targets[i] = true;
      add(500, "t" + i);
      if (!bank.segs.every((_, k) => b.targets[at + k])) return;
      if (!bank.drop) bank.segs.forEach((_, k) => (b.targets[at + k] = false));
      add(bank.bonus, "bonus");
      goal("bank");
    });
  }
  l.lanes.forEach(([ax, bx, y], i) => {
    if (b.x <= ax || b.x >= bx || (y0 - y) * (b.y - y) >= 0) return;
    if (!b.lanes[i]) {
      b.lanes[i] = true;
      add(250, "l" + i);
    }
    if (b.lanes.every(Boolean)) {
      b.lanes = b.lanes.map(() => false);
      if (b.mult < 5) b.mult++;
      add(1000, "mult");
    }
  });
  l.spinners.forEach(([ax, ay, bx, by], i) => {
    const side = (x: number, y: number) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    if (side(x0, y0) * side(b.x, b.y) >= 0 || near(b, [ax, ay, bx, by]).d > BALL_R) return;
    add(SPIN_POINTS * (1 + Math.floor(speed / 100)), "w" + i);
  });
  l.ramps.forEach((o, i) => {
    const h = near(b, o.mouth);
    if (h.d >= BALL_R || b.ramp >= 0) return;
    const dx = o.path[1][0] - o.path[0][0];
    const dy = o.path[1][1] - o.path[0][1];
    if ((b.vx * dx + b.vy * dy) / Math.sqrt(dx * dx + dy * dy) < RAMP_SPEED) return void bounce(b, h.nx, h.ny, BALL_R - h.d, 0.4);
    b.ramp = i;
    b.rode = 0;
    add(o.points, "r" + i);
  });
  l.holes.forEach((o, i) => {
    const dx = b.x - o.x;
    const dy = b.y - o.y;
    if (b.hold < 0 || b.hole >= 0 || b.ramp >= 0 || dx * dx + dy * dy >= o.r * o.r) return;
    b.hole = i;
    b.hold = HOLD;
    b.x = o.x;
    b.y = o.y;
    b.vx = b.vy = 0;
    let at = 0;
    for (const bank of l.banks) {
      if (bank.drop) bank.segs.forEach((_, k) => (b.targets[at + k] = false));
      at += bank.segs.length;
    }
    add(o.points, "h" + i);
  });
  l.flippers.forEach((f, i) => {
    const [tx, ty] = flipperTip(b, i);
    const h = near(b, [f.x, f.y, tx, ty]);
    if (h.d >= BALL_R + FLIPPER_R) return;
    // Geschwindigkeit der Fläche an der Trefferstelle (rechts gespiegelt)
    const w = f.side ? -spin[i] : spin[i];
    bounce(b, h.nx, h.ny, BALL_R + FLIPPER_R - h.d, spin[i] < 0 ? 0.25 : 0.35, -w * (ty - f.y) * h.k, w * (tx - f.x) * h.k);
  });
  if (b.ramp >= 0 || b.hole >= 0) return;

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
