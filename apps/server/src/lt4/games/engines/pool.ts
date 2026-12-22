// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Billard (8-Ball) mit eigener Physik auf dem Server. Der Client spielt nur die
// berechneten Bilder ab, deshalb sehen alle denselben Stoß.
import { fail, GameEngine, log, LogEntry, pick, range, Rng } from '../types';

export const TABLE = { w: 1000, h: 500, r: 12, corner: 27, side: 24 };
const { w: W, h: H, r: R } = TABLE;
const POCKETS = [[0, 0], [W / 2, -6], [W, 0], [0, H], [W / 2, H + 6], [W, H]].map(([x, y], i) => ({
  x, y, r: i % 3 === 1 ? TABLE.side : TABLE.corner,
}));
const MAX_SPEED = 2600;
const FRICTION = 430;
const DT = 1 / 400;
const FRAME_STEPS = 20; // 20 Bilder pro Sekunde
export const FRAME_MS = DT * FRAME_STEPS * 1000;

export interface Ball {
  x: number;
  y: number;
  on: boolean;
}
export interface Shot {
  frames: number[][];
  first: number | null;
  pocketed: number[];
  cushion: boolean;
}
export interface PoolState {
  balls: Ball[]; // 0 = weiße Kugel, 1–7 volle, 8 schwarz, 9–15 halbe
  turn: 0 | 1;
  /** Gruppe je Platz: 0 = volle, 1 = halbe, null = offen */
  group: (0 | 1 | null)[];
  hand: boolean;
  breaking: boolean;
  shot: { seat: number; frames: number[][]; id: number } | null;
  foul: string | null;
  over: { winners: number[]; reason: string } | null;
  log: LogEntry[];
}
const groupOf = (i: number) => (i < 8 ? 0 : 1);

export function simulate(start: Ball[], angle: number, power: number, record = true): Shot & { balls: Ball[] } {
  const b = start.map((x) => ({ ...x, vx: 0, vy: 0 }));
  b[0].vx = Math.cos(angle) * power * MAX_SPEED;
  b[0].vy = Math.sin(angle) * power * MAX_SPEED;
  const out: Shot = { frames: [], first: null, pocketed: [], cushion: false };
  const snap = () => out.frames.push(b.flatMap((x) => (x.on ? [Math.round(x.x), Math.round(x.y)] : [-99, -99])));
  if (record) snap();
  for (let step = 1; step < 400 * 20; step++) {
    let moving = false;
    for (let i = 0; i < 16; i++) {
      const p = b[i];
      if (!p.on || (!p.vx && !p.vy)) continue;
      const v = Math.hypot(p.vx, p.vy);
      const nv = Math.max(0, v - FRICTION * DT * (v > 500 ? 1 : 0.7));
      p.vx *= nv / v;
      p.vy *= nv / v;
      if (!nv) continue;
      moving = true;
      p.x += p.vx * DT;
      p.y += p.vy * DT;
      if (POCKETS.some((k) => Math.hypot(k.x - p.x, k.y - p.y) < k.r)) {
        p.on = false;
        p.vx = p.vy = 0;
        out.pocketed.push(i);
        continue;
      }
      const hit = () => {
        if (out.first !== null) out.cushion = true;
      };
      if (p.x < R) (p.x = R), (p.vx = Math.abs(p.vx) * 0.78), hit();
      if (p.x > W - R) (p.x = W - R), (p.vx = -Math.abs(p.vx) * 0.78), hit();
      if (p.y < R) (p.y = R), (p.vy = Math.abs(p.vy) * 0.78), hit();
      if (p.y > H - R) (p.y = H - R), (p.vy = -Math.abs(p.vy) * 0.78), hit();
    }
    for (let i = 0; i < 16; i++) {
      if (!b[i].on) continue;
      for (let j = i + 1; j < 16; j++) {
        const p = b[i];
        const q = b[j];
        if (!q.on || (!p.vx && !p.vy && !q.vx && !q.vy)) continue;
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= 4 * R * R || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const push = (2 * R - d) / 2;
        p.x -= nx * push;
        p.y -= ny * push;
        q.x += nx * push;
        q.y += ny * push;
        const rel = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
        if (rel <= 0) continue;
        const k = rel * 0.97;
        p.vx -= k * nx;
        p.vy -= k * ny;
        q.vx += k * nx;
        q.vy += k * ny;
        moving = true;
        if (i === 0 && out.first === null) out.first = j;
      }
    }
    if (record && step % FRAME_STEPS === 0) snap();
    if (!moving) break;
  }
  if (record) snap();
  return { ...out, balls: b.map(({ x, y, on }) => ({ x, y, on })) };
}

function freeSpot(balls: Ball[], x: number, y: number, self: number): boolean {
  return x >= R && x <= W - R && y >= R && y <= H - R &&
    balls.every((b, i) => i === self || !b.on || Math.hypot(b.x - x, b.y - y) >= 2 * R) &&
    POCKETS.every((k) => Math.hypot(k.x - x, k.y - y) > k.r + 2);
}
const cleared = (s: PoolState, seat: number) =>
  s.group[seat] !== null && range(16).every((i) => i === 0 || i === 8 || groupOf(i) !== s.group[seat] || !s.balls[i].on);
function targets(s: PoolState, seat: number): number[] {
  const on = range(16).filter((i) => i > 0 && s.balls[i].on);
  if (s.group[seat] === null) return on.filter((i) => i !== 8);
  if (cleared(s, seat)) return [8];
  return on.filter((i) => i !== 8 && groupOf(i) === s.group[seat]);
}

export const pool: GameEngine<PoolState> = {
  id: 'pool',
  min: 2,
  max: 2,
  bots: true,
  setup(_n, _o, rng) {
    const balls: Ball[] = range(16).map(() => ({ x: 250, y: H / 2, on: true }));
    // Dreieck: 8 in der Mitte, hinten je eine volle und eine halbe außen
    const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 6, 13, 7, 14, 15];
    let k = 0;
    for (let row = 0; row < 5; row++)
      for (let i = 0; i <= row; i++) {
        balls[order[k++]] = {
          x: 700 + row * (R * 1.76) + rng.int(10) / 40, y: H / 2 + (i - row / 2) * (2 * R + 0.4), on: true,
        };
      }
    return {
      balls, turn: rng.int(2) as 0 | 1, group: [null, null], hand: true, breaking: true,
      shot: null, foul: null, over: null, log: [],
    };
  },
  active: (s) => (s.over ? [] : [s.turn]),
  move(s, seat, m) {
    const angle = Number(m?.angle);
    const power = Number(m?.power);
    if (!Number.isFinite(angle) || !(power > 0 && power <= 1)) fail();
    if (s.hand && m.cue) {
      const x = Number(m.cue.x);
      const y = Number(m.cue.y);
      if (!freeSpot(s.balls, x, y, 0) || (s.breaking && x > 250)) fail('The cue ball cannot be placed here');
      s.balls[0] = { x, y, on: true };
    }
    const wasCleared = cleared(s, seat);
    const allowed = targets(s, seat);
    const r = simulate(s.balls, angle, power);
    s.balls = r.balls;
    s.shot = { seat, frames: r.frames, id: (s.shot?.id ?? 0) + 1 };
    const own = r.pocketed.filter((i) => i > 0 && i !== 8);
    const wasBreak = s.breaking;
    s.breaking = false;
    let foul: string | null = null;
    if (r.pocketed.includes(0)) foul = 'Foul: the cue ball was pocketed';
    else if (r.first === null) foul = 'Foul: no ball was hit';
    else if (!wasBreak && !allowed.includes(r.first)) foul = 'Foul: wrong ball hit first';
    else if (!r.cushion && !r.pocketed.length) foul = 'Foul: no ball reached a cushion';
    s.foul = foul;
    if (own.length) log(s, seat, 'pockets {{balls}}', { balls: own.join(', ') });
    if (foul) log(s, seat, foul);
    if (r.pocketed.includes(8)) {
      if (wasBreak) {
        let x = 700;
        while (!freeSpot(s.balls, x, H / 2, 8)) x += 3;
        s.balls[8] = { x, y: H / 2, on: true };
      } else {
        const win = wasCleared && !foul;
        s.over = { winners: [win ? seat : 1 - seat], reason: win ? 'Black ball pocketed' : 'Black ball pocketed too early or with a foul' };
        return;
      }
    }
    if (s.group[seat] === null && own.length && !foul && !wasBreak) {
      s.group[seat] = groupOf(own[0]) as 0 | 1;
      s.group[1 - seat] = (1 - groupOf(own[0])) as 0 | 1;
      log(s, seat, s.group[seat] === 0 ? 'plays the solid balls' : 'plays the striped balls');
    }
    const again = !foul && own.some((i) => s.group[seat] === null || groupOf(i) === s.group[seat]);
    if (!again) s.turn = (1 - seat) as 0 | 1;
    s.hand = !!foul;
    if (!s.balls[0].on) {
      let x = 250;
      while (!freeSpot(s.balls, x, H / 2, 0)) x -= 3;
      s.balls[0] = { x, y: H / 2, on: true };
    }
  },
  view: (s, seat) => ({
    table: TABLE, pockets: POCKETS, balls: s.balls, turn: s.turn, group: s.group, hand: s.hand, breaking: s.breaking,
    shot: s.shot, frameMs: FRAME_MS, foul: s.foul, log: s.log,
    targets: s.over || seat === null ? [] : targets(s, seat),
  }),
  result: (s) => s.over,
  botDelay: (s) => 1200 + (s.shot?.frames.length ?? 0) * FRAME_MS,
  auto(s, seat, rng: Rng) {
    if (s.breaking) return { angle: (rng.int(100) - 50) / 3000, power: 0.95 };
    const cue = s.balls[0];
    const cands: { angle: number; power: number }[] = [];
    for (const t of targets(s, seat)) {
      const b = s.balls[t];
      for (const p of POCKETS) {
        const d = Math.hypot(p.x - b.x, p.y - b.y);
        const gx = b.x - ((p.x - b.x) / d) * 2 * R;
        const gy = b.y - ((p.y - b.y) / d) * 2 * R;
        const c = Math.hypot(gx - cue.x, gy - cue.y);
        const cos = ((gx - cue.x) * (p.x - b.x) + (gy - cue.y) * (p.y - b.y)) / (c * d);
        if (cos > 0.25) cands.push({ angle: Math.atan2(gy - cue.y, gx - cue.x), power: Math.min(0.9, 0.3 + (c + d / cos) / 2600) });
      }
      cands.push({ angle: Math.atan2(b.y - cue.y, b.x - cue.x), power: 0.4 });
    }
    const scored = cands.slice(0, 40).map((c) => {
      const r = simulate(s.balls, c.angle, c.power, false);
      const ok = r.first !== null && targets(s, seat).includes(r.first) && !r.pocketed.includes(0);
      const black = r.pocketed.includes(8) ? (cleared(s, seat) && ok ? 100 : -100) : 0;
      const good = r.pocketed.filter((i) => i > 0 && i !== 8 && (s.group[seat] === null || groupOf(i) === s.group[seat])).length;
      return { c, v: (ok ? 5 : -10) + good * 10 + black };
    });
    const top = Math.max(...scored.map((x) => x.v));
    const { angle, power } = pick(scored.filter((x) => x.v === top), rng).c;
    // kleine Ungenauigkeit, damit der Computer schlagbar bleibt
    return { angle: angle + (rng.int(201) - 100) / 14000, power };
  },
};
