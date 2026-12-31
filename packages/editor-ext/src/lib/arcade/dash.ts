// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Neonläufer": Endlosläufer auf drei Spuren. Ausweichen, springen, rutschen, über Dächer laufen.
//
// Ein Lauf rechnet mit festen Schritten (DASH_HZ). Gespeichert werden nur die Eingaben mit ihrem Zeitpunkt,
// Browser und Server rechnen daraus denselben Lauf aus. Darum hier nur Grundrechenarten, kein Math.random,
// Math.sin oder Math.pow (die runden je nach Browser verschieden).
import { arcadeRandom } from "./blocks";

export const DASH_HZ = 60;
export const DASH_MAX_TICKS = 30 * 60 * DASH_HZ;
/** Abstand der Spuren in Metern */
export const DASH_LANE = 2.2;
/** Höhe der Dächer */
export const DASH_ROOF = 2.4;
export const DASH_RAMP = 6;
export const DASH_FLY = 7.5;
/** So weit voraus steht die Strecke schon */
export const DASH_VIEW = 130;
/** So lange bleibt der Verfolger nach einem Rempler dicht dran */
export const DASH_CHASE = 5 * DASH_HZ;

const GRAVITY = 26;
const JUMP = 8.6;
const BOOTS_JUMP = 12.4;
const ROLL = 36;
const SIDE = 14 / DASH_HZ;
/** halbe Breite von Hindernis und Figur zusammen */
const TOUCH = 1.25;
const DEEP = 0.3;
const STEP_UP = 0.6;
const BUFFER = 9;

export type DashLevel = "easy" | "medium" | "hard";
const SPEED: Record<DashLevel, [number, number]> = { easy: [8, 15], medium: [9.5, 19], hard: [11.5, 24] };
const GAP: Record<DashLevel, number> = { easy: 0.25, medium: 0, hard: -0.08 };
/** Tempo in m/s, hängt nur vom Ort ab: So bleiben Geister auf gleicher Höhe */
export const dashSpeed = (level: DashLevel, z: number) => {
  const [a, b] = SPEED[level] ?? SPEED.medium;
  return a + ((b - a) * z) / (z + 1400);
};

// ---------------------------------------------------------------- Werkstatt

export const DASH_UPGRADES = ["magnet", "double", "boots", "jet", "shield", "start"] as const;
export type DashUpgrade = (typeof DASH_UPGRADES)[number];
export const DASH_COSTS = [200, 500, 1_200, 2_800, 6_000, 12_000] as const;
export const DASH_SKINS = [
  { id: "volt", cost: 0 },
  { id: "ruby", cost: 800 },
  { id: "moss", cost: 2_000 },
  { id: "frost", cost: 4_500 },
  { id: "night", cost: 9_000 },
  { id: "gold", cost: 18_000 },
] as const;
export type DashSkin = (typeof DASH_SKINS)[number]["id"];
export const DASH_SHIELD_COST = 200;
export const DASH_SHIELD_MAX = 9;
export const DASH_MULTI_MAX = 30;

/** Aufgaben: drei gleichzeitig, sind alle geschafft, steigt der Punktefaktor. `once` = in einem einzigen Lauf */
export const DASH_TASKS = [
  { id: "coins", goal: 150 },
  { id: "jumps", goal: 30 },
  { id: "dist", goal: 600, once: true },
  { id: "power", goal: 4 },
  { id: "rolls", goal: 25 },
  { id: "haul", goal: 100, once: true },
  { id: "roof", goal: 150 },
  { id: "travel", goal: 3_000 },
] as const satisfies readonly { id: string; goal: number; once?: boolean }[];
export type DashTask = (typeof DASH_TASKS)[number]["id"];
export type DashStats = Record<DashTask, number>;

export interface DashSave {
  /** Schrittzähler: jeder Kauf und jeder Lauf zählt eins hoch */
  n: number;
  runs: number;
  ticks: number;
  coins: number;
  /** insgesamt gesammelt */
  total: number;
  best: number;
  far: number;
  up: Partial<Record<DashUpgrade, number>>;
  skins: DashSkin[];
  skin: DashSkin;
  shields: number;
  /** so viele Aufgabenreihen sind geschafft */
  set: number;
  done: number[];
}
export const newDashSave = (): DashSave => ({
  n: 0, runs: 0, ticks: 0, coins: 0, total: 0, best: 0, far: 0, up: {}, skins: ["volt"], skin: "volt", shields: 0, set: 0, done: [0, 0, 0],
});
export const dashMulti = (s: Pick<DashSave, "set">) => Math.min(DASH_MULTI_MAX, 1 + s.set);
export const dashLevelOf = (s: Pick<DashSave, "up">, id: DashUpgrade) => s.up[id] ?? 0;
export const dashCost = (s: Pick<DashSave, "up">, id: DashUpgrade): number | null => DASH_COSTS[dashLevelOf(s, id)] ?? null;
/** Dauer in Sekunden auf dieser Stufe */
export const dashSeconds = (id: DashUpgrade, level: number) => (id === "start" ? 1.5 * level : id === "jet" ? 5 + 1.5 * level : id === "shield" ? 15 + 5 * level : 6 + 2 * level);

export function dashTasks(set: number) {
  return [0, 1, 2].map((j) => {
    const i = set * 3 + j;
    const task = DASH_TASKS[i % DASH_TASKS.length];
    const round = Math.floor(i / DASH_TASKS.length);
    return { id: task.id as DashTask, goal: Math.round(task.goal * (1 + 0.6 * round)), once: "once" in task };
  });
}

export type DashBuy = ["up", DashUpgrade] | ["skin", DashSkin] | ["wear", DashSkin] | ["shield"];
/** Kauf ausführen; false = geht nicht, dann ist nichts verändert */
export function dashBuy(s: DashSave, b: DashBuy): boolean {
  if (!Array.isArray(b)) return false;
  const pay = (cost: number) => {
    if (s.coins < cost) return false;
    s.coins -= cost;
    return true;
  };
  if (b[0] === "up") {
    if (!DASH_UPGRADES.includes(b[1])) return false;
    const cost = dashCost(s, b[1]);
    if (cost === null || !pay(cost)) return false;
    s.up[b[1]] = dashLevelOf(s, b[1]) + 1;
  } else if (b[0] === "shield") {
    if (s.shields >= DASH_SHIELD_MAX || !pay(DASH_SHIELD_COST)) return false;
    s.shields++;
  } else if (b[0] === "skin") {
    const skin = DASH_SKINS.find((x) => x.id === b[1]);
    if (!skin || s.skins.includes(skin.id) || !pay(skin.cost)) return false;
    s.skins.push(skin.id);
    s.skin = skin.id;
  } else if (b[0] === "wear") {
    if (!s.skins.includes(b[1])) return false;
    s.skin = b[1];
  } else return false;
  s.n++;
  return true;
}

// ---------------------------------------------------------------- Lauf

/** low = drüber springen, high = drunter rutschen, wall = ausweichen, truck = ausweichen oder oben laufen,
 *  ramp = Laster mit Auffahrt, mover = Laster, der entgegenkommt */
export type DashKind = "low" | "high" | "wall" | "truck" | "ramp" | "mover";
export interface DashObject { id: number; k: DashKind; lane: number; z: number; len: number; gone?: boolean }
export interface DashCoin { id: number; lane: number; z: number; y: number }
export const DASH_ITEMS = ["magnet", "double", "boots", "jet", "box"] as const;
export type DashItemKind = (typeof DASH_ITEMS)[number];
export interface DashItem extends DashCoin { k: DashItemKind }
export type DashEvent =
  | { k: "coin"; id: number; lane: number; z: number; y: number }
  | { k: "item"; item: DashItemKind }
  | { k: "jump" | "roll" | "side" | "land" | "bump" | "shield" | "over" }
  | { k: "smash"; id: number };

export const DASH_ACTIONS = ["left", "right", "jump", "roll", "shield"] as const;
export type DashAction = (typeof DASH_ACTIONS)[number];

export interface DashRun {
  seed: number;
  level: DashLevel;
  multi: number;
  seconds: Record<DashUpgrade, number>;
  shields: number;
  used: number;
  t: number;
  dist: number;
  score: number;
  lane: number;
  x: number;
  y: number;
  vy: number;
  roll: number;
  /** gemerkter Sprung oder Rutscher kurz vor der Landung */
  soon: "" | "jump" | "roll";
  soonAt: number;
  onRoof: boolean;
  chase: number;
  safe: number;
  power: { magnet: number; double: number; boots: number; jet: number; shield: number };
  stats: DashStats;
  objects: DashObject[];
  coins: DashCoin[];
  items: DashItem[];
  next: number;
  chunk: number;
  path: number;
  lastItem: number;
  ids: number;
  over: "" | "crash" | "caught" | "time";
  events: DashEvent[];
}

/** Was vom Spielstand in den Lauf eingeht. Reicht auch, um den Lauf einer anderen Person als Geist zu zeigen */
export type DashGear = Pick<DashSave, "up" | "shields" | "set">;
export const dashSeed = (seed: number, run: number) => (seed + run * 15_485_863) % 2_147_483_647;

export function newDashRun(gear: DashGear, seed: number, level: string): DashRun {
  const seconds = Object.fromEntries(DASH_UPGRADES.map((u) => [u, dashSeconds(u, dashLevelOf(gear, u))])) as Record<DashUpgrade, number>;
  const r: DashRun = {
    seed, level: level as DashLevel, multi: dashMulti(gear), seconds, shields: gear.shields, used: 0,
    t: 0, dist: 0, score: 0, lane: 1, x: 0, y: 0, vy: 0, roll: 0, soon: "", soonAt: 0, onRoof: false, chase: 0, safe: 0,
    power: { magnet: 0, double: 0, boots: 0, jet: 0, shield: 0 },
    stats: { coins: 0, jumps: 0, dist: 0, power: 0, rolls: 0, haul: 0, roof: 0, travel: 0 },
    objects: [], coins: [], items: [], next: 38, chunk: 0, path: 1, lastItem: 0, ids: 0, over: "", events: [],
  };
  if (seconds.start) fly(r, seconds.start);
  while (r.next < DASH_VIEW) build(r);
  return r;
}

/** Ein Stück Strecke. Hängt nur von Startzahl und Nummer ab. Eine Spur ist immer zu schaffen */
function build(r: DashRun) {
  const i = r.chunk++;
  const rnd = arcadeRandom(r.seed + i * 7919);
  rnd(2);
  const z = r.next;
  const s = dashSpeed(r.level, z);
  const hard = Math.min(1, z / 4000);
  const gap = s * (1.35 - 0.5 * hard + (GAP[r.level] ?? 0));
  const safe = Math.max(0, Math.min(2, r.path + rnd(3) - 1));
  r.path = safe;
  const others = [0, 1, 2].filter((l) => l !== safe);
  if (rnd(2)) others.reverse();
  const put = (k: DashKind, lane: number, at: number, len = 0.5) => r.objects.push({ id: r.ids++, k, lane, z: at, len });
  const coin = (lane: number, at: number, y = 0) => r.coins.push({ id: r.ids++, lane, z: at, y });
  const line = (lane: number, from: number, to: number, y = 0, not: number[] = []) => {
    for (let c = from; c <= to; c += 2.2) if (!not.some((n) => Math.abs(n - c) < 3)) coin(lane, c, y);
  };
  const arc = (lane: number, at: number) => {
    for (let j = -2; j <= 2; j++) coin(lane, at + j * s * 0.11, Math.max(0, 1.35 * (1 - (j * j) / 6.8)));
  };
  let len = 0.5;
  let roof = -1;
  const kind = i < 3 ? 0 : rnd(100);
  if (kind < 48) {
    // Eine Reihe quer über die Straße
    const gate = i > 4 && rnd(100) < 22 ? (rnd(2) ? "low" : "high") : null;
    if (gate) {
      for (let l = 0; l < 3; l++) put(gate, l, z);
      if (gate === "low") arc(safe, z);
      else line(safe, z - 4.4, z + 4.4);
    } else {
      const pick = (list: ("low" | "high" | "wall" | null)[]) => list[rnd(list.length)];
      const first = pick(["wall", "wall", "low", "high"])!;
      put(first, others[0], z);
      const second = pick(hard > 0.3 ? ["wall", "low", "high", null] : ["wall", "low", null, null]);
      if (second) put(second, others[1], z);
      const mine = i < 2 ? null : pick([null, null, "low", "low", "high"]);
      if (mine) put(mine, safe, z);
      if (mine === "low") arc(safe, z);
      else if (rnd(3)) line(safe, z - 4.4, z + 6.6);
    }
  } else {
    // Laster am Straßenrand, manche mit Auffahrt, manche fahren einem entgegen
    const T = 12 + rnd(3) * 5;
    len = T;
    const ramp = rnd(100) < 45;
    if (ramp) {
      const lane = others[0];
      roof = lane;
      put("ramp", lane, z, T);
      line(lane, z + DASH_RAMP + 1, z + T - 1, DASH_ROOF);
      if (rnd(2)) {
        const back = z + T + s * 0.38;
        put("truck", lane, back, T);
        arc3(coin, lane, z + T + s * 0.19, s);
        line(lane, back + 2, back + T - 1, DASH_ROOF);
        len = back + T - z;
      }
    } else put("truck", others[0], z, T);
    const second = rnd(100);
    if (second < 25 + 25 * hard && z > 250) {
      put("mover", others[1], z, 12);
      len = Math.max(len, 28);
    } else if (second < 75) put("truck", others[1], z + rnd(2) * 3, Math.max(10, T - 3));
    // In der freien Spur steht auf langen Stücken etwas im Weg
    const mid: number[] = [];
    if (len > s * 1.5 && rnd(100) < 60) {
      mid.push(z + s * 0.9);
      put(rnd(2) ? "low" : "high", safe, mid[0]);
    }
    if (rnd(100) < 75) line(safe, z, z + Math.min(len, 24), 0, mid);
  }
  if (i > 4 && i - r.lastItem > 4 && rnd(100) < 30) {
    r.lastItem = i;
    const what = rnd(100);
    const k: DashItemKind = what < 24 ? "magnet" : what < 48 ? "double" : what < 66 ? "boots" : what < 82 ? "jet" : "box";
    const up = roof >= 0 && rnd(2) === 1;
    r.items.push({ id: r.ids++, k, lane: up ? roof : safe, z: up ? z + 10 : z - gap * 0.35, y: up ? DASH_ROOF : 0 });
  }
  r.next = z + len + gap;
}
/** Bogen von Dach zu Dach */
function arc3(coin: (lane: number, z: number, y: number) => void, lane: number, at: number, s: number) {
  for (let j = -1; j <= 1; j++) coin(lane, at + j * s * 0.12, DASH_ROOF + 1.2 - 0.35 * j * j);
}

/** Wo der Anfang eines Hindernisses gerade ist: Entgegenkommende fahren die letzten 30 Meter auf einen zu */
export function dashObjectZ(o: DashObject, dist: number): number {
  return o.k === "mover" ? o.z + 0.5 * Math.max(-30, Math.min(30, o.z - dist)) : o.z;
}
const laneX = (lane: number) => (lane - 1) * DASH_LANE;
/** Oberkante eines Lasters an dieser Stelle, sonst null */
function roofOf(o: DashObject, at: number): number | null {
  if (o.k === "truck" || o.k === "mover") return DASH_ROOF;
  if (o.k === "ramp") return DASH_ROOF * Math.max(0, Math.min(1, at / DASH_RAMP));
  return null;
}
const SPAN: Partial<Record<DashKind, [number, number]>> = { low: [0, 0.9], high: [1.15, 2.7], wall: [0, 3.4] };

function fly(r: DashRun, seconds: number) {
  r.power.jet = Math.round(seconds * DASH_HZ);
  // Münzen in der Luft, in Schlangenlinien
  const rnd = arcadeRandom(r.seed + Math.floor(r.dist) * 31 + 5);
  const s = dashSpeed(r.level, r.dist);
  let lane = r.lane;
  let n = 0;
  for (let z = r.dist + s * 0.9; z < r.dist + s * (seconds - 0.4); z += 2.4) {
    if (n++ % 9 === 8) lane = Math.max(0, Math.min(2, lane + (rnd(2) ? 1 : -1)));
    r.coins.push({ id: r.ids++, lane, z, y: DASH_FLY });
  }
}
function smash(r: DashRun, o: DashObject) {
  o.gone = true;
  r.events.push({ k: "smash", id: o.id });
}
function jump(r: DashRun) {
  r.vy = r.power.boots ? BOOTS_JUMP : JUMP;
  r.roll = 0;
  r.soon = "";
  r.stats.jumps++;
  r.events.push({ k: "jump" });
}
function roll(r: DashRun) {
  r.roll = ROLL;
  r.soon = "";
  r.stats.rolls++;
  r.events.push({ k: "roll" });
}

function act(r: DashRun, a: DashAction, grounded: boolean) {
  if (a === "left" || a === "right") {
    const lane = r.lane + (a === "left" ? -1 : 1);
    if (lane < 0 || lane > 2) return;
    r.lane = lane;
    r.events.push({ k: "side" });
  } else if (a === "shield") {
    if (!r.shields || r.power.shield || r.power.jet) return;
    r.shields--;
    r.used++;
    r.power.shield = r.seconds.shield * DASH_HZ;
    r.events.push({ k: "shield" });
  } else if (r.power.jet) return;
  else if (a === "jump") {
    if (grounded) jump(r);
    else {
      r.soon = "jump";
      r.soonAt = r.t;
    }
  } else if (grounded) roll(r);
  else {
    // In der Luft: schnell nach unten und dort weiterrutschen
    r.vy = Math.min(r.vy, -18);
    r.soon = "roll";
    r.soonAt = r.t + 60;
  }
}

/** Gegen etwas gelaufen. bump = nur gestreift */
function hit(r: DashRun, o: DashObject, bump: boolean) {
  if (r.safe) return smash(r, o);
  if (r.power.shield && !bump) {
    r.power.shield = 0;
    r.safe = DASH_HZ;
    for (const x of r.objects) if (!x.gone && dashObjectZ(x, r.dist) < r.dist + 14 && dashObjectZ(x, r.dist) + x.len > r.dist - 2) smash(r, x);
    return;
  }
  if (bump && !r.chase) {
    const side = r.x >= laneX(o.lane) ? 1 : -1;
    r.x = laneX(o.lane) + side * (TOUCH + 0.01);
    if (r.lane === o.lane) r.lane = Math.max(0, Math.min(2, r.lane + side));
    r.chase = DASH_CHASE;
    r.events.push({ k: "bump" });
    return;
  }
  r.over = bump ? "caught" : "crash";
  r.events.push({ k: "over" });
}

export function stepDash(r: DashRun, action: DashAction | null) {
  if (r.over) return;
  r.t++;
  const before = r.dist;
  const dz = dashSpeed(r.level, r.dist) / DASH_HZ;
  r.dist += dz;
  r.score += dz * r.multi * (r.power.double ? 2 : 1);
  if (r.chase) r.chase--;
  if (r.safe) r.safe--;
  if (r.roll) r.roll--;
  const floor = ground(r);
  if (action) act(r, action, r.y <= floor + 0.001 && r.vy <= 0);
  // Zur Seite
  const to = laneX(r.lane) - r.x;
  r.x = Math.abs(to) <= SIDE ? laneX(r.lane) : r.x + (to > 0 ? SIDE : -SIDE);
  // Hoch und runter
  if (r.power.jet) {
    r.vy = 0;
    r.roll = 0;
    r.y += (DASH_FLY - r.y) * 0.09;
    if (--r.power.jet === 0) r.safe = 1.8 * DASH_HZ;
  } else {
    r.vy -= GRAVITY / DASH_HZ;
    const falling = r.vy < -2;
    r.y += r.vy / DASH_HZ;
    const g = ground(r);
    if (r.y <= g) {
      r.y = g;
      r.vy = 0;
      if (falling) r.events.push({ k: "land" });
      if (r.soon === "roll") roll(r);
      else if (r.soon === "jump" && r.t - r.soonAt <= BUFFER) jump(r);
      r.soon = "";
      r.onRoof = g > 1;
      if (r.onRoof) r.stats.roof += dz;
    } else r.onRoof = false;
  }
  // Zusammenstöße
  const tall = r.roll ? 0.75 : 1.75;
  if (!r.power.jet) for (const o of r.objects) {
    if (o.gone || r.over) continue;
    const at = r.dist - dashObjectZ(o, r.dist);
    if (at < -DEEP || at > o.len + DEEP) continue;
    const off = Math.abs(r.x - laneX(o.lane));
    if (off >= TOUCH) continue;
    const top = roofOf(o, at);
    if (top !== null ? r.y >= top - STEP_UP : r.y >= SPAN[o.k]![1] || r.y + tall <= SPAN[o.k]![0]) continue;
    // War die Figur schon daneben, ist es ein Rempler von der Seite, sonst läuft sie vorne dagegen
    const beside = before - dashObjectZ(o, before) >= -DEEP;
    hit(r, o, (beside && (top !== null || o.k === "wall")) || off > 0.8);
  }
  // Einsammeln
  const near = (c: DashCoin) => Math.abs(c.z - r.dist) < 0.8 && Math.abs(laneX(c.lane) - r.x) < 0.9 && Math.abs(c.y - r.y) < 1.15;
  let took = false;
  for (const c of r.coins) {
    if (c.z - r.dist > 10) continue;
    if (!near(c) && !(r.power.magnet && c.z > r.dist - 2 && c.z - r.dist < 9 && Math.abs(c.y - r.y) < 4)) continue;
    r.stats.coins++;
    r.stats.haul++;
    r.events.push({ k: "coin", id: c.id, lane: c.lane, z: c.z, y: c.y });
    c.z = -99;
    took = true;
  }
  if (took || r.t % 30 === 0) r.coins = r.coins.filter((c) => c.z > r.dist - 6);
  for (const c of r.items) if (near(c)) {
    c.z = -99;
    r.stats.power++;
    r.events.push({ k: "item", item: c.k });
    if (c.k === "box") {
      const n = 20 + arcadeRandom(r.seed + c.id)(5) * 10;
      r.stats.coins += n;
      r.stats.haul += n;
    } else if (c.k === "jet") fly(r, r.seconds.jet);
    else r.power[c.k] = r.seconds[c.k] * DASH_HZ;
  }
  if (r.t % 30 === 0) {
    r.items = r.items.filter((c) => c.z > r.dist - 6);
    r.objects = r.objects.filter((o) => !o.gone && dashObjectZ(o, r.dist) + o.len > r.dist - 12);
  }
  for (const k of ["magnet", "double", "boots", "shield"] as const) if (r.power[k]) r.power[k]--;
  while (r.next < r.dist + DASH_VIEW) build(r);
  if (!r.over && r.t >= DASH_MAX_TICKS) {
    r.over = "time";
    r.events.push({ k: "over" });
  }
}
/** Höchster Boden unter der Figur, auf den sie noch passt */
function ground(r: DashRun): number {
  let g = 0;
  for (const o of r.objects) {
    if (o.gone || (o.k !== "truck" && o.k !== "ramp" && o.k !== "mover")) continue;
    const at = r.dist - dashObjectZ(o, r.dist);
    if (at < -DEEP || at > o.len + DEEP || Math.abs(r.x - laneX(o.lane)) >= TOUCH) continue;
    const top = roofOf(o, at)!;
    if (top > g && r.y >= top - STEP_UP) g = top;
  }
  return g;
}

export interface DashReward {
  score: number;
  dist: number;
  coins: number;
  /** alle drei Aufgaben geschafft */
  up: boolean;
  record: boolean;
}
export function dashFinish(s: DashSave, r: DashRun): DashReward {
  const score = Math.floor(r.score);
  const dist = Math.floor(r.dist);
  const coins = r.stats.coins;
  const got: DashReward = { score, dist, coins, up: false, record: score > s.best && s.runs > 0 };
  const stats: DashStats = { ...r.stats, dist, travel: dist, roof: Math.floor(r.stats.roof) };
  s.n++;
  s.runs++;
  s.ticks += r.t;
  s.coins += coins;
  s.total += coins;
  s.shields -= r.used;
  s.best = Math.max(s.best, score);
  s.far = Math.max(s.far, dist);
  const tasks = dashTasks(s.set);
  s.done = tasks.map((task, i) => Math.min(task.goal, task.once ? Math.max(s.done[i], stats[task.id]) : s.done[i] + stats[task.id]));
  if (tasks.every((task, i) => s.done[i] >= task.goal)) {
    s.set++;
    s.done = [0, 0, 0];
    got.up = true;
  }
  return got;
}

// ---------------------------------------------------------------- Eingaben
// Je Eingabe drei Zeichen: Schritte seit der letzten Eingabe (zwei Stellen zur Basis 64), dann was passiert.
// 5 = nichts, damit endet jede Aufzeichnung (so weit ging der Lauf).
const BASE = 48;
const NOTHING = DASH_ACTIONS.length;
const LONGEST = 64 * 64 - 1;
const triple = (wait: number, a: number) => String.fromCharCode(BASE + (wait >> 6), BASE + (wait & 63), BASE + a);
/** wait = Schritte seit der letzten Eingabe, der mit der Eingabe zählt mit */
export function dashKey(wait: number, action: DashAction | null): string {
  let out = "";
  for (; wait > LONGEST; wait -= LONGEST) out += triple(LONGEST, NOTHING);
  return out + triple(wait, action ? DASH_ACTIONS.indexOf(action) : NOTHING);
}
export const DASH_MAX_KEYS = 60_000;
/** Aufzeichnung als Liste: in Schritt t (ab 1) passiert a. null = ungültig */
export function readDashKeys(keys: string): { t: number; a: DashAction | null }[] | null {
  if (!keys.length || keys.length % 3 || keys.length > DASH_MAX_KEYS) return null;
  const list: { t: number; a: DashAction | null }[] = [];
  let t = 0;
  for (let i = 0; i < keys.length; i += 3) {
    const [hi, lo, a] = [0, 1, 2].map((j) => keys.charCodeAt(i + j) - BASE);
    if (!(hi >= 0 && hi < 64 && lo >= 0 && lo < 64 && a >= 0 && a <= NOTHING) || hi + lo === 0) return null;
    t += hi * 64 + lo;
    list.push({ t, a: DASH_ACTIONS[a] ?? null });
  }
  return t <= DASH_MAX_TICKS ? list : null;
}
/** Spielt die Eingaben nach. false = ungültig (falsche Zeichen oder Schritte nach dem Ende) */
export function replayDash(r: DashRun, keys: string): boolean {
  const list = readDashKeys(keys);
  if (!list) return false;
  for (const { t, a } of list) {
    while (r.t < t) {
      if (r.over) return false;
      stepDash(r, r.t + 1 === t ? a : null);
      r.events.length = 0;
    }
  }
  return true;
}
