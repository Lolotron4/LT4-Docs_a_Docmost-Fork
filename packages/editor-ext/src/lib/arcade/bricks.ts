// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Steinbrecher": mit dem Schläger Steine wegschießen. Feste Schrittweite, nur Grundrechenarten und
// Wurzel, damit Browser und Server auf die Stelle genau dasselbe rechnen. Eingabe je Schritt: Ziel des
// Schlägers und ob abgeschossen wird.
import { arcadeRandom } from "./blocks";

export const BRICKS_W = 400;
export const BRICKS_H = 480;
export const BRICKS_COLS = 10;
export const BRICKS_ROWS = 12;
export const BRICK_W = BRICKS_W / BRICKS_COLS;
export const BRICK_H = 18;
export const BRICKS_TOP = 30;
export const PADDLE_Y = 448;
export const BRICKS_HZ = 60;
export const BRICKS_BALL_R = 6;
/** Schritte je Paket, höchstens */
export const BRICKS_MAX_TICKS = 1200;
const PADDLE_SPEED = 14;
/** Ab dieser Stufe wird der Ball nicht mehr schneller (nur im Endlos-Modus erreichbar) */
const TOP_LEVEL = 15;
/** Endlos-Modus: So viele Punkte kostet ein verlorener Ball, so viele bringt ein Herz */
export const BRICKS_BALL_POINTS = 100;
const EFFECT_TICKS = 12 * BRICKS_HZ;

/** 1–3 = so viele Treffer, X = unzerstörbar, * = reißt die Nachbarn mit */
export const BRICKS_LEVELS: string[][] = [
  ["..........", "1111111111", "1111111111", "2222222222", "1111111111"],
  ["....11....", "...1221...", "..122221..", ".12*22*21.", "..122221..", "...1221...", "....11...."],
  ["1.1.1.1.1.", ".1.1.1.1.1", "2.2.2.2.2.", ".2.2.2.2.2", "1.1.1.1.1.", ".1.1.1.1.1", "..*....*.."],
  ["2222222222", "2........2", "2.111111.2", "2.1*33*1.2", "2.111111.2", "2........2", "222....222"],
  ["11X1111X11", "1111111111", "22*2222*22", "X11111111X", "1111111111", "33.3333.33"],
  ["..33..33..", ".31133113.", "3111111113", "311*11*113", ".31111113.", "..311113..", "...3113...", "....33...."],
  ["1X1X11X1X1", "1.1.11.1.1", "2.2.22.2.2", "2.2.22.2.2", "*.3.**.3.*", "2.2.22.2.2", "1.1.11.1.1"],
  ["3333333333", "1111111111", "2*222222*2", "1111111111", "XX.XXXX.XX", "1111111111", "2222222222"],
  ["....XX....", "...X33X...", "..222222..", ".11*11*11.", "2222222222", ".11*11*11.", "..222222..", "...3333..."],
  ["3*3*33*3*3", "3333333333", "X.X.XX.X.X", "2222222222", "2*22**22*2", "1111111111", "X.X.XX.X.X", "1111111111"],
];
/** Extras: breiter, drei Bälle, langsam, Durchschlag, Leben, Laser, schmaler (schlecht) */
export const BRICKS_EXTRAS = ["W", "M", "S", "F", "L", "Z", "N"] as const;
const DROP_BAG = "WWWMMMSSFFZZZNNL";

export interface BricksBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
}
export interface BricksRun {
  seed: number;
  tick: number;
  /** Stufe ab 0 */
  level: number;
  /** übrige Treffer je Feld, 9 = unzerstörbar, 8 = Sprengstein, 0 = leer */
  cells: number[];
  balls: BricksBall[];
  /** Mitte des Schlägers */
  px: number;
  /** Ball klebt auf dem Schläger */
  held: boolean;
  drops: { x: number; y: number; k: string }[];
  shots: { x: number; y: number }[];
  /** Ende der Wirkung je Extra (Schritt) */
  until: Record<string, number>;
  lives: number;
  /** ohne Leben: Ein verlorener Ball kostet Punkte, nach der letzten Stufe geht es von vorn und schneller weiter */
  endless?: boolean;
  score: number;
  /** Steine seit der letzten Berührung mit dem Schläger */
  combo: number;
  /** letzter Schritt mit Treffer oder Schlägerkontakt */
  hit: number;
  /** Zähler für den Zufall */
  n: number;
  fast: number;
  over: boolean;
  won: boolean;
}

function load(r: BricksRun) {
  const rows = BRICKS_LEVELS[r.level % BRICKS_LEVELS.length];
  r.cells = Array(BRICKS_COLS * BRICKS_ROWS).fill(0);
  rows.forEach((row, y) => [...row].forEach((c, x) => (r.cells[y * BRICKS_COLS + x] = c === "X" ? 9 : c === "*" ? 8 : Number(c) || 0)));
  hold(r);
}
function hold(r: BricksRun) {
  r.held = true;
  r.balls = [{ x: r.px, y: PADDLE_Y - BRICKS_BALL_R, vx: 0, vy: 0 }];
  r.drops = [];
  r.shots = [];
  r.until = {};
  r.combo = 0;
  r.hit = r.tick;
}
export function newBricksRun(seed: number, lives: number, speed: string): BricksRun {
  const r: BricksRun = {
    seed, tick: 0, level: 0, cells: [], balls: [], px: BRICKS_W / 2, held: true, drops: [], shots: [], until: {}, lives, score: 0, combo: 0, hit: 0, n: 0,
    fast: speed === "slow" ? 0.75 : speed === "fast" ? 1.3 : 1, over: false, won: false, ...(lives ? {} : { endless: true }),
  };
  load(r);
  return r;
}
export const bricksActive = (r: BricksRun, k: string) => (r.until[k] ?? 0) > r.tick;
export const paddleWidth = (r: BricksRun) => (bricksActive(r, "W") ? 104 : bricksActive(r, "N") ? 44 : 70);
const ballSpeed = (r: BricksRun) => (4 + Math.min(r.level, TOP_LEVEL) * 0.18) * r.fast * (bricksActive(r, "S") ? 0.68 : 1);

/** Richtung setzen: k = -1 (links) … 1 (rechts), Geschwindigkeit bleibt */
function aim(b: BricksBall, k: number, speed: number, up: boolean) {
  const x = Math.max(-0.88, Math.min(0.88, k));
  b.vx = x * speed;
  b.vy = Math.sqrt(1 - x * x) * speed * (up ? -1 : 1);
}
function strike(r: BricksRun, i: number, blast = false) {
  const v = r.cells[i];
  if (!v || (v === 9 && !blast)) return;
  r.hit = r.tick;
  if (v > 1 && v < 8 && !blast) {
    r.cells[i] = v - 1;
    r.score += 5;
    return;
  }
  r.cells[i] = 0;
  r.combo++;
  r.score += 10 + Math.min(r.combo, 20) * 2;
  const x = i % BRICKS_COLS;
  const y = Math.floor(i / BRICKS_COLS);
  if (v === 8) {
    for (let b = Math.max(0, y - 1); b <= Math.min(BRICKS_ROWS - 1, y + 1); b++)
      for (let a = Math.max(0, x - 1); a <= Math.min(BRICKS_COLS - 1, x + 1); a++) strike(r, b * BRICKS_COLS + a, true);
  }
  const luck = arcadeRandom(r.seed + ++r.n * 104_729);
  if (luck(6) === 0 && r.drops.length < 4) r.drops.push({ x: (x + 0.5) * BRICK_W, y: BRICKS_TOP + (y + 0.5) * BRICK_H, k: DROP_BAG[luck(DROP_BAG.length)] });
}
/** Stein unter dem Ball, -1 = keiner */
function brickAt(r: BricksRun, x: number, y: number): number {
  let near = -1;
  let far = Infinity;
  const R = BRICKS_BALL_R - 1;
  for (const [ox, oy] of [[-R, -R], [R, -R], [-R, R], [R, R]]) {
    const a = Math.floor((x + ox) / BRICK_W);
    const b = Math.floor((y + oy - BRICKS_TOP) / BRICK_H);
    if (a < 0 || b < 0 || a >= BRICKS_COLS || b >= BRICKS_ROWS || !r.cells[b * BRICKS_COLS + a]) continue;
    const d = Math.abs((a + 0.5) * BRICK_W - x);
    if (d < far) {
      far = d;
      near = b * BRICKS_COLS + a;
    }
  }
  return near;
}
function fly(r: BricksRun, b: BricksBall) {
  const speed = ballSpeed(r);
  const old = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1;
  b.vx = (b.vx / old) * speed;
  b.vy = (b.vy / old) * speed;
  // In kleinen Stücken und Achse für Achse, damit nichts durchrutscht
  const parts = Math.ceil(speed / 2);
  const through = bricksActive(r, "F");
  for (let i = 0; i < parts; i++) {
    b.x += b.vx / parts;
    if (b.x < BRICKS_BALL_R || b.x > BRICKS_W - BRICKS_BALL_R) {
      b.x = b.x < BRICKS_BALL_R ? BRICKS_BALL_R : BRICKS_W - BRICKS_BALL_R;
      b.vx = -b.vx;
    }
    let s = brickAt(r, b.x, b.y);
    if (s >= 0) {
      if (!through || r.cells[s] === 9) {
        b.x -= b.vx / parts;
        b.vx = -b.vx;
      }
      strike(r, s);
    }
    b.y += b.vy / parts;
    if (b.y < BRICKS_BALL_R) {
      b.y = BRICKS_BALL_R;
      b.vy = -b.vy;
    }
    s = brickAt(r, b.x, b.y);
    if (s >= 0) {
      if (!through || r.cells[s] === 9) {
        b.y -= b.vy / parts;
        b.vy = -b.vy;
      }
      strike(r, s);
    }
    const half = paddleWidth(r) / 2;
    if (b.vy > 0 && b.y + BRICKS_BALL_R >= PADDLE_Y && b.y < PADDLE_Y + 8 && Math.abs(b.x - r.px) <= half + BRICKS_BALL_R) {
      b.y = PADDLE_Y - BRICKS_BALL_R;
      aim(b, ((b.x - r.px) / half) * 0.85, speed, true);
      r.combo = 0;
      r.hit = r.tick;
    }
  }
}
/** Ein Schritt. target = gewünschte Mitte des Schlägers */
export function stepBricks(r: BricksRun, target: number, fire: boolean) {
  if (r.over) return;
  r.tick++;
  const half = paddleWidth(r) / 2;
  const goal = Math.max(half, Math.min(BRICKS_W - half, target));
  r.px += Math.max(-PADDLE_SPEED, Math.min(PADDLE_SPEED, goal - r.px));
  if (r.held) {
    r.balls[0].x = r.px;
    r.hit = r.tick;
    if (fire) {
      r.held = false;
      aim(r.balls[0], (arcadeRandom(r.seed + r.tick)(81) - 40) / 100, ballSpeed(r), true);
    }
    return;
  }
  for (const b of r.balls) fly(r, b);
  r.balls = r.balls.filter((b) => b.y < BRICKS_H + 10);
  // Laser: alle 18 Schritte zwei Schüsse
  if (bricksActive(r, "Z") && r.tick % 18 === 0) r.shots.push({ x: r.px - half + 6, y: PADDLE_Y - 4 }, { x: r.px + half - 6, y: PADDLE_Y - 4 });
  for (const s of r.shots) {
    s.y -= 9;
    const a = Math.floor(s.x / BRICK_W);
    const b = Math.floor((s.y - BRICKS_TOP) / BRICK_H);
    if (b >= 0 && b < BRICKS_ROWS && r.cells[b * BRICKS_COLS + a]) {
      strike(r, b * BRICKS_COLS + a);
      s.y = -99;
    }
  }
  r.shots = r.shots.filter((s) => s.y > 0);
  for (const d of r.drops) {
    d.y += 2.2;
    if (d.y > PADDLE_Y - 8 && d.y < PADDLE_Y + 14 && Math.abs(d.x - r.px) < half + 12) {
      take(r, d.k);
      d.y = BRICKS_H + 99;
    }
  }
  r.drops = r.drops.filter((d) => d.y < BRICKS_H + 12);
  // Ball hängt zwischen unzerstörbaren Steinen fest: Richtung ändern
  if (r.tick - r.hit > 10 * BRICKS_HZ) {
    r.hit = r.tick;
    r.balls.forEach((b, i) => aim(b, (arcadeRandom(r.seed + r.tick + i)(121) - 60) / 100, ballSpeed(r), b.vy < 0));
  }
  if (!r.cells.some((v) => v > 0 && v < 9)) {
    r.score += 200 + r.level * 100;
    r.level++;
    if (r.endless || r.level < BRICKS_LEVELS.length) return load(r);
    r.level = BRICKS_LEVELS.length - 1;
    r.score += r.lives * 500;
    r.over = r.won = true;
  } else if (!r.balls.length && r.endless) {
    r.score = Math.max(0, r.score - BRICKS_BALL_POINTS);
    hold(r);
  } else if (!r.balls.length) {
    r.lives--;
    if (r.lives > 0) hold(r);
    else r.over = true;
  }
}
function take(r: BricksRun, k: string) {
  r.score += 20;
  if (k === "L" && r.endless) r.score += BRICKS_BALL_POINTS;
  else if (k === "L") r.lives = Math.min(9, r.lives + 1);
  else if (k === "M") {
    const b = r.balls[0];
    if (!b) return;
    const speed = ballSpeed(r);
    for (const s of [-0.3, 0.3]) {
      const twin = { ...b };
      aim(twin, b.vx / speed + s, speed, b.vy < 0);
      if (r.balls.length < 9) r.balls.push(twin);
    }
  } else {
    if (k === "W") r.until.N = 0;
    if (k === "N") r.until.W = 0;
    r.until[k] = r.tick + (k === "F" ? EFFECT_TICKS / 2 : EFFECT_TICKS);
  }
}

// Eingaben als Text: zwei Zeichen je Schritt (Ziel in Fünftel-Punkten, Abschuss)
const SIGNS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-.";
export function bricksInput(target: number, fire: boolean): string {
  const v = Math.max(0, Math.min(2000, Math.round(target * 5))) * 2 + (fire ? 1 : 0);
  return SIGNS[v >> 6] + SIGNS[v & 63];
}
/** null = ungültig */
export function readBricksInput(keys: string, i: number): { target: number; fire: boolean } | null {
  const a = SIGNS.indexOf(keys[i * 2]);
  const b = SIGNS.indexOf(keys[i * 2 + 1]);
  if (a < 0 || b < 0) return null;
  const v = a * 64 + b;
  return { target: (v >> 1) / 5, fire: (v & 1) === 1 };
}
/** Spielt ein Paket Eingaben nach. false = ungültig */
export function replayBricks(r: BricksRun, keys: string): boolean {
  if (keys.length % 2 || keys.length / 2 > BRICKS_MAX_TICKS) return false;
  for (let i = 0; i < keys.length / 2; i++) {
    const m = readBricksInput(keys, i);
    if (!m) return false;
    stepBricks(r, m.target, m.fire);
  }
  return true;
}
export const copyBricks = (r: BricksRun): BricksRun => JSON.parse(JSON.stringify(r));
