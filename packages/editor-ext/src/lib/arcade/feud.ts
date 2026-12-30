// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Ewige Feinde": zwei Festungen, ein Weg dazwischen, sechs Zeitalter. Browser und Server rechnen aus demselben Stand und
// denselben Befehlen Schritt für Schritt dasselbe aus. Darum nur Grundrechenarten, kein Math.random, Math.sin oder Math.pow.
// Orte zählen je Seite von der eigenen Mauer aus: 0 = eigenes Tor, FEUD_W = Tor der Gegenseite.

/** Schritte je Sekunde */
export const FEUD_HZ = 10;
export const FEUD_W = 1600;
export const FEUD_AGES = 6;
export const FEUD_SLOTS = 4;
export const FEUD_QUEUE = 5;
/** Einheiten einer Seite auf dem Feld */
export const FEUD_CROWD = 26;
export const FEUD_MAX_PLAYERS = 4;
export const FEUD_ROLES = ["light", "ranged", "breaker", "heavy", "giant"] as const;
export type FeudRole = (typeof FEUD_ROLES)[number];
/** Auszahlung beim Verkauf eines Turms */
export const FEUD_SELL = 0.5;
/** Pause zwischen zwei Spezialangriffen einer Person */
export const FEUD_SPECIAL_REST = 75 * FEUD_HZ;
const FIRST_SPECIAL = 40 * FEUD_HZ;

// Werte je Zeitalter
const PRICE = [1, 2.4, 5.6, 13, 30, 68];
const POWER = [1, 1.8, 3.2, 5.7, 10, 17.5];
/** Erfahrung, ab der das nächste Zeitalter möglich ist */
export const FEUD_XP = [0, 700, 2900, 9000, 25000, 66000];
export const FEUD_SLOT_COST = [0, 300, 1300, 5500];
const BASE_HP = [1500, 2700, 4800, 8600, 15000, 26000];

export interface FeudUnitInfo {
  role: FeudRole;
  age: number;
  cost: number;
  hp: number;
  dmg: number;
  /** Schritte zwischen zwei Angriffen */
  every: number;
  range: number;
  speed: number;
  size: number;
  /** Schritte Ausbildung */
  time: number;
}
const UNITS: Record<FeudRole, Omit<FeudUnitInfo, "age">> = {
  light: { role: "light", cost: 15, hp: 62, dmg: 9, every: 10, range: 14, speed: 5.4, size: 40, time: 15 },
  ranged: { role: "ranged", cost: 25, hp: 44, dmg: 8, every: 12, range: 200, speed: 4.8, size: 40, time: 20 },
  breaker: { role: "breaker", cost: 38, hp: 80, dmg: 11, every: 13, range: 64, speed: 4.6, size: 40, time: 25 },
  heavy: { role: "heavy", cost: 100, hp: 290, dmg: 25, every: 15, range: 22, speed: 3.6, size: 92, time: 45 },
  giant: { role: "giant", cost: 420, hp: 1500, dmg: 95, every: 18, range: 60, speed: 2.8, size: 120, time: 120 },
};
/** Wer gegen wen stärker ist */
const BONUS: Partial<Record<FeudRole, Partial<Record<FeudRole, number>>>> = {
  light: { breaker: 1.5, ranged: 1.4 },
  ranged: { light: 1.15 },
  breaker: { heavy: 2.6, giant: 2 },
  heavy: { light: 1.3 },
};
const nice = (n: number) => (n < 100 ? Math.round(n) : n < 1000 ? Math.round(n / 5) * 5 : Math.round(n / 50) * 50);
const unitTable: FeudUnitInfo[] = [];
for (let age = 0; age < FEUD_AGES; age++) {
  for (const role of FEUD_ROLES) {
    const u = UNITS[role];
    unitTable.push({ ...u, age, cost: nice(u.cost * PRICE[age]), hp: Math.round(u.hp * POWER[age]), dmg: Math.round(u.dmg * POWER[age] * 10) / 10 });
  }
}
/** Art einer Einheit = Zeitalter × 5 + Rolle */
export const feudKind = (age: number, role: number) => age * FEUD_ROLES.length + role;
export const feudUnit = (k: number) => unitTable[k];
/** Der Koloss kommt erst im letzten Zeitalter */
export const feudRoles = (age: number) => (age === FEUD_AGES - 1 ? 5 : 4);

export interface FeudTowerInfo {
  cost: number;
  dmg: number;
  every: number;
  range: number;
  /** Umkreis des Treffers, 0 = nur ein Ziel */
  splash: number;
}
const TOWERS: FeudTowerInfo[] = [
  { cost: 110, dmg: 6, every: 7, range: 330, splash: 0 },
  { cost: 170, dmg: 17, every: 20, range: 560, splash: 0 },
  { cost: 300, dmg: 20, every: 26, range: 420, splash: 75 },
];
const towerTable: FeudTowerInfo[] = [];
for (let age = 0; age < FEUD_AGES; age++) for (const x of TOWERS) towerTable.push({ ...x, cost: nice(x.cost * PRICE[age]), dmg: Math.round(x.dmg * POWER[age] * 10) / 10 });
export const FEUD_TOWERS = TOWERS.length;
export const feudTower = (k: number) => towerTable[k];

/** Spezialangriffe: Dauer in Schritten */
export const FEUD_SPECIAL_TIME = [80, 60, 50, 66, 60, 50];
const STAMPEDE = 0;
const ARROWS = 1;
const FEAST = 2;
const MORTAR = 3;
const RAID = 4;
const BEAM = 5;

export interface FeudSetup {
  seed: number;
  /** Seite je Platz; erst die Menschen, dann die Computer */
  sides: number[];
  humans: number;
  level: "easy" | "medium" | "hard";
  /** 2 = doppelt so viel Gold und Erfahrung */
  pace: number;
  minutes: number;
}
export interface FeudPlayer {
  gold: number;
  xp: number;
  age: number;
  /** Rollen in Ausbildung; die erste läuft seit work Schritten */
  queue: number[];
  work: number;
  /** Spezialangriff wieder bereit ab */
  rest: number;
  /** lenkt der Computer */
  auto: boolean;
  killed: number;
  sent: number;
  /** worauf der Computer spart: 0–4 Einheit, 10–12 Turm, 20 Turmplatz, -1 = nichts */
  plan: number;
}
export interface FeudUnit {
  id: number;
  s: number;
  d: number;
  k: number;
  p: number;
  hp: number;
  /** nächster Angriff frühestens */
  at: number;
  /** letzter Angriff, für die Bewegung im Bild */
  hit: number;
}
export interface FeudTower {
  k: number;
  s: number;
  at: number;
  hit: number;
}
export interface FeudSide {
  hp: number;
  max: number;
  slots: number;
  towers: (FeudTower | null)[];
  /** zuletzt beschädigt */
  hurt: number;
}
/** Fliegendes Geschoss; Orte aus Sicht der schießenden Seite */
export interface FeudShot {
  id: number;
  d: number;
  /** Einheit, bei Türmen 100 + Turmart */
  k: number;
  from: number;
  /** Zieleinheit, -1 = Festung */
  to: number;
  goal: number;
  t: number;
  end: number;
  dmg: number;
  splash: number;
  /** Turmplatz */
  i: number;
}
export interface FeudFx {
  a: number;
  d: number;
  t: number;
}
export type FeudEvent =
  | { t: number; e: "die"; d: number; k: number; p: number }
  | { t: number; e: "melee"; d: number; k: number; p: number }
  | { t: number; e: "shoot"; d: number; k: number }
  | { t: number; e: "land"; d: number; k: number; p: number; splash: number }
  /** Einschlag eines Spezialangriffs, p aus Sicht von d */
  | { t: number; e: "strike"; d: number; a: number; p: number; r: number }
  | { t: number; e: "special" | "age"; d: number; s: number; a: number }
  | { t: number; e: "spawn" | "tower" | "sell"; d: number; s: number }
  | { t: number; e: "base"; d: number };
export interface FeudWorld {
  set: FeudSetup;
  tick: number;
  rnd: number;
  id: number;
  pl: FeudPlayer[];
  sides: FeudSide[];
  units: FeudUnit[];
  shots: FeudShot[];
  fx: FeudFx[];
  over: boolean;
  /** Seite, die gewonnen hat, -1 = unentschieden */
  best: number;
  events: FeudEvent[];
}
export type FeudCommand =
  | { c: "train"; r: number }
  /** Ausbildung abbrechen, Platz in der Schlange */
  | { c: "cancel"; i: number }
  | { c: "tower"; i: number; b: number }
  | { c: "sell"; i: number }
  | { c: "slot" | "age" | "special" };
export type FeudOrder = { k: number; s: number } & FeudCommand;

function rnd(w: FeudWorld, n: number): number {
  w.rnd = (w.rnd + 0x6d2b79f5) | 0;
  let t = Math.imul(w.rnd ^ (w.rnd >>> 15), 1 | w.rnd);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
}
export const feudEnd = (set: FeudSetup) => set.minutes * 60 * FEUD_HZ;
/** Im letzten Viertel bröckeln die Mauern: Treffer auf Festungen zählen dreifach */
export const feudCrumble = (set: FeudSetup) => (feudEnd(set) * 3) / 4;

export function newFeud(set: FeudSetup): FeudWorld {
  const side = (): FeudSide => ({ hp: BASE_HP[0], max: BASE_HP[0], slots: 1, towers: Array(FEUD_SLOTS).fill(null), hurt: -99 });
  return {
    set, tick: 0, rnd: set.seed | 0, id: 1, sides: [side(), side()], units: [], shots: [], fx: [], over: false, best: -1, events: [],
    pl: set.sides.map((_, s) => ({ gold: 130, xp: 0, age: 0, queue: [], work: 0, rest: FIRST_SPECIAL, auto: s >= set.humans, killed: 0, sent: 0, plan: -1 })),
  };
}
export const copyFeud = (w: FeudWorld): FeudWorld => ({
  ...w, pl: w.pl.map((p) => ({ ...p, queue: [...p.queue] })), sides: w.sides.map((x) => ({ ...x, towers: x.towers.map((t) => t && { ...t }) })), units: w.units.map((u) => ({ ...u })), shots: w.shots.map((x) => ({ ...x })), fx: [...w.fx], events: [],
});

// ------------------------------------------------------------------ Auskünfte
export const feudTeam = (w: FeudWorld, d: number) => w.set.sides.reduce<number[]>((a, x, s) => (x === d ? [...a, s] : a), []);
/** Höchstes Zeitalter einer Seite */
export const feudAge = (w: FeudWorld, d: number) => w.pl.reduce((a, p, s) => (w.set.sides[s] === d ? Math.max(a, p.age) : a), 0);
export const feudSlotCost = (w: FeudWorld, d: number) => FEUD_SLOT_COST[w.sides[d].slots] ?? null;
/** Preis für einen Turm auf Platz i; ein alter eigener Turm wird angerechnet */
export function feudTowerCost(w: FeudWorld, s: number, b: number, i: number): number {
  const old = w.sides[w.set.sides[s]].towers[i];
  return feudTower(w.pl[s].age * FEUD_TOWERS + b).cost - (old && old.s === s ? feudRefund(old) : 0);
}
export const feudRefund = (t: FeudTower) => Math.round(feudTower(t.k).cost * FEUD_SELL);
export const feudCan = {
  train: (w: FeudWorld, s: number, r: number) => r >= 0 && r < feudRoles(w.pl[s].age) && w.pl[s].queue.length < FEUD_QUEUE && w.pl[s].gold >= feudUnit(feudKind(w.pl[s].age, r)).cost,
  age: (w: FeudWorld, s: number) => w.pl[s].age < FEUD_AGES - 1 && w.pl[s].xp >= FEUD_XP[w.pl[s].age + 1],
  special: (w: FeudWorld, s: number) => w.tick >= w.pl[s].rest,
  slot: (w: FeudWorld, s: number) => w.sides[w.set.sides[s]].slots < FEUD_SLOTS && w.pl[s].gold >= FEUD_SLOT_COST[w.sides[w.set.sides[s]].slots],
  tower(w: FeudWorld, s: number, b: number, i: number) {
    const side = w.sides[w.set.sides[s]];
    const old = side.towers[i];
    return i >= 0 && i < side.slots && (!old || old.s === s) && old?.k !== w.pl[s].age * FEUD_TOWERS + b && w.pl[s].gold >= feudTowerCost(w, s, b, i);
  },
};

// -------------------------------------------------------------------- Befehle
export function feudApply(w: FeudWorld, s: number, o: FeudCommand) {
  const me = w.pl[s];
  const d = w.set.sides[s];
  const side = w.sides[d];
  switch (o.c) {
    case "train":
      if (!feudCan.train(w, s, o.r)) return;
      me.gold -= feudUnit(feudKind(me.age, o.r)).cost;
      // Die Art gilt ab dem Kauf, auch wenn inzwischen ein neues Zeitalter beginnt
      me.queue.push(feudKind(me.age, o.r));
      return;
    case "cancel": {
      const k = me.queue[o.i];
      if (k === undefined) return;
      me.queue.splice(o.i, 1);
      if (!o.i) me.work = 0;
      me.gold += feudUnit(k).cost;
      return;
    }
    case "tower":
      if (!feudCan.tower(w, s, o.b, o.i)) return;
      me.gold -= feudTowerCost(w, s, o.b, o.i);
      side.towers[o.i] = { k: me.age * FEUD_TOWERS + o.b, s, at: w.tick + 10, hit: -99 };
      w.events.push({ t: w.tick, e: "tower", d, s });
      return;
    case "sell": {
      const old = side.towers[o.i];
      if (!old || old.s !== s) return;
      me.gold += feudRefund(old);
      side.towers[o.i] = null;
      w.events.push({ t: w.tick, e: "sell", d, s });
      return;
    }
    case "slot":
      if (!feudCan.slot(w, s)) return;
      me.gold -= FEUD_SLOT_COST[side.slots];
      side.slots++;
      w.events.push({ t: w.tick, e: "tower", d, s });
      return;
    case "age": {
      if (!feudCan.age(w, s)) return;
      me.age++;
      // Die Festung wächst mit; zu mehreren trägt jede Person ihren Teil bei
      const more = (BASE_HP[me.age] - BASE_HP[me.age - 1]) / feudTeam(w, d).length;
      side.max += more;
      side.hp += more;
      w.events.push({ t: w.tick, e: "age", d, s, a: me.age });
      return;
    }
    case "special":
      if (!feudCan.special(w, s)) return;
      me.rest = w.tick + FEUD_SPECIAL_REST;
      w.fx.push({ a: me.age, d, t: w.tick });
      w.events.push({ t: w.tick, e: "special", d, s, a: me.age });
  }
}

// ----------------------------------------------------------------- Einkommen
const RICH = { easy: 0.6, medium: 0.8, hard: 1.1 };
/** Nur die Computer am Tisch bekommen einen Auf- oder Abschlag, nicht die Vertretung für Ausgestiegene */
const rate = (w: FeudWorld, s: number) => w.set.pace * (s >= w.set.humans ? RICH[w.set.level] : 1);
function earn(w: FeudWorld, s: number, gold: number, xp: number) {
  w.pl[s].gold += gold * rate(w, s);
  w.pl[s].xp += xp * rate(w, s);
}
function fallen(w: FeudWorld, u: FeudUnit) {
  const { cost } = feudUnit(u.k);
  const foes = feudTeam(w, 1 - u.d);
  // Die Beute teilt sich die ganze Seite, damit niemand auf den letzten Treffer lauern muss
  for (const s of foes) {
    earn(w, s, (cost * 1.12) / foes.length, cost / foes.length);
    w.pl[s].killed += 1 / foes.length;
  }
  // Auch Verluste bringen Erfahrung, so kommt niemand ganz zum Stehen
  earn(w, u.s, 0, cost * 0.45);
  w.events.push({ t: w.tick, e: "die", d: u.d, k: u.k, p: u.p });
}

// ------------------------------------------------------------------ Schritte
const gap = (a: FeudUnit, b: FeudUnit) => (feudUnit(a.k).size + feudUnit(b.k).size) / 2;
/** Abstand zwischen zwei Gegnern, 0 = sie berühren sich */
const between = (a: FeudUnit, b: FeudUnit) => FEUD_W - a.p - b.p - gap(a, b);
const wall = (u: FeudUnit) => FEUD_W - u.p - feudUnit(u.k).size / 2;
const strength = (a: FeudUnit, b: FeudUnit) => feudUnit(a.k).dmg * (BONUS[feudUnit(a.k).role]?.[feudUnit(b.k).role] ?? 1);

function train(w: FeudWorld) {
  w.pl.forEach((p, s) => {
    earn(w, s, 0.22 * PRICE[p.age], 0.16 * PRICE[p.age]);
    if (!p.queue.length) return;
    const info = feudUnit(p.queue[0]);
    p.work++;
    if (p.work < info.time) return;
    const d = w.set.sides[s];
    let last: FeudUnit | undefined;
    let many = 0;
    for (const u of w.units) {
      if (u.d !== d) continue;
      last = u;
      many++;
    }
    // Vor dem Tor ist noch kein Platz
    if (many >= FEUD_CROWD || (last && last.p < (feudUnit(last.k).size + info.size) / 2)) return;
    w.units.push({ id: w.id++, s, d, k: p.queue[0], p: 0, hp: info.hp, at: 0, hit: -99 });
    p.queue.shift();
    p.work = 0;
    p.sent++;
    w.events.push({ t: w.tick, e: "spawn", d, s });
  });
}
function walk(w: FeudWorld, lines: FeudUnit[][]) {
  const front = lines.map((l) => (l[0] ? { ...l[0] } : null));
  for (const d of [0, 1]) {
    const foe = front[1 - d];
    lines[d].forEach((u, i) => {
      const info = feudUnit(u.k);
      const ahead = lines[d][i - 1];
      const free = Math.min(wall(u), ahead ? ahead.p - u.p - gap(ahead, u) : Infinity);
      // Gehen beide Vorderen aufeinander zu, teilen sie sich den Rest des Weges
      const open = foe ? between(u, foe) / 2 : Infinity;
      const aims = info.role === "ranged" && ((foe && between(u, foe) <= info.range) || wall(u) <= info.range);
      u.p += Math.max(0, Math.min(info.speed * (aims ? 0.35 : 1), free, open));
    });
  }
}
function shoot(w: FeudWorld, x: Omit<FeudShot, "id" | "t">) {
  w.shots.push({ ...x, id: w.id++, t: w.tick });
  w.events.push({ t: w.tick, e: "shoot", d: x.d, k: x.k });
}
function strike(w: FeudWorld, lines: FeudUnit[][], hurt: Map<FeudUnit, number>, bases: number[]) {
  const add = (u: FeudUnit, n: number) => hurt.set(u, (hurt.get(u) ?? 0) + n);
  for (const d of [0, 1]) {
    const foe = lines[1 - d][0];
    for (const u of lines[d]) {
      if (w.tick < u.at) continue;
      const info = feudUnit(u.k);
      const near = foe && between(u, foe) <= info.range;
      if (!near && wall(u) > info.range) continue;
      u.at = w.tick + info.every;
      u.hit = w.tick;
      if (info.role === "ranged") {
        const goal = near ? FEUD_W - foe.p : FEUD_W;
        shoot(w, { d, k: u.k, from: u.p, to: near ? foe.id : -1, goal, end: w.tick + 2 + Math.floor((goal - u.p) / 70), dmg: near ? strength(u, foe) : info.dmg, splash: 0, i: 0 });
      } else {
        if (near) add(foe, strength(u, foe));
        else bases[1 - d] += info.dmg;
        w.events.push({ t: w.tick, e: "melee", d, k: u.k, p: u.p });
      }
    }
    w.sides[d].towers.forEach((x, i) => {
      if (!x || w.tick < x.at || !foe) return;
      const info = feudTower(x.k);
      const goal = FEUD_W - foe.p;
      if (goal > info.range) return;
      x.at = w.tick + info.every;
      x.hit = w.tick;
      shoot(w, { d, k: 100 + x.k, from: 0, to: foe.id, goal, end: w.tick + 2 + Math.floor(goal / 90), dmg: info.dmg, splash: info.splash, i });
    });
  }
  const flying: FeudShot[] = [];
  for (const x of w.shots) {
    if (w.tick < x.end) {
      flying.push(x);
      continue;
    }
    const line = lines[1 - x.d];
    // Ist das Ziel schon gefallen, trifft es die nächste Einheit, die dort steht
    const u = x.to < 0 ? undefined : (line.find((y) => y.id === x.to) ?? line.find((y) => Math.abs(FEUD_W - y.p - x.goal) < 60));
    const p = u ? FEUD_W - u.p : x.goal;
    if (x.to < 0) bases[1 - x.d] += x.dmg;
    else if (x.splash) for (const y of line) Math.abs(FEUD_W - y.p - p) <= x.splash + feudUnit(y.k).size / 2 && add(y, y === u ? x.dmg : x.dmg * 0.7);
    else if (u) add(u, x.dmg);
    w.events.push({ t: w.tick, e: "land", d: x.d, k: x.k, p, splash: x.splash });
  }
  w.shots = flying;
}
/** Wie weit ist ein überrollender Angriff (Herde, Strahl), aus Sicht der eigenen Seite */
export const feudSweep = (a: number, age: number) => (FEUD_W * age) / FEUD_SPECIAL_TIME[a];
function specials(w: FeudWorld, lines: FeudUnit[][], hurt: Map<FeudUnit, number>) {
  for (const f of w.fx) {
    const foes = lines[1 - f.d];
    const n = w.tick - f.t;
    const power = POWER[f.a];
    const burst = (p: number, r: number, dmg: number) => {
      for (const u of foes) if (Math.abs(FEUD_W - u.p - p) <= r + feudUnit(u.k).size / 4) hurt.set(u, (hurt.get(u) ?? 0) + dmg * power);
      w.events.push({ t: w.tick, e: "strike", d: f.d, a: f.a, p, r });
    };
    if (f.a === STAMPEDE || f.a === BEAM) {
      const [from, to] = [feudSweep(f.a, n - 1), feudSweep(f.a, n)];
      for (const u of foes) if (FEUD_W - u.p > from && FEUD_W - u.p <= to) hurt.set(u, (hurt.get(u) ?? 0) + (f.a === BEAM ? 170 : 120) * power);
    } else if (f.a === FEAST) {
      for (const u of lines[f.d]) u.hp = Math.min(feudUnit(u.k).hp, u.hp + feudUnit(u.k).hp * 0.03);
    } else if (f.a === ARROWS && n % 2 === 0) burst(180 + rnd(w, FEUD_W - 240), 60, 45);
    else if (f.a === MORTAR && n % 6 === 0) burst(200 + rnd(w, FEUD_W - 300), 110, 105);
    else if (f.a === RAID && n % 4 === 0) burst(120 + ((FEUD_W - 200) * n) / FEUD_SPECIAL_TIME[RAID], 75, 120);
  }
  w.fx = w.fx.filter((f) => w.tick - f.t < FEUD_SPECIAL_TIME[f.a]);
}
/** Während des Festmahls trifft die eigene Seite nur der halbe Schaden */
const guarded = (w: FeudWorld, d: number) => w.fx.some((f) => f.a === FEAST && f.d === d);

function step(w: FeudWorld, orders: FeudOrder[]) {
  for (const o of orders) if (o.k === w.tick) feudApply(w, o.s, o);
  w.tick++;
  if (w.tick % 5 === 0) w.pl.forEach((p, s) => p.auto && think(w, s));
  train(w);
  const lines = [0, 1].map((d) => w.units.filter((u) => u.d === d));
  walk(w, lines);
  const hurt = new Map<FeudUnit, number>();
  const bases = [0, 0];
  strike(w, lines, hurt, bases);
  specials(w, lines, hurt);
  hurt.forEach((n, u) => (u.hp -= guarded(w, u.d) ? n / 2 : n));
  if (w.units.some((u) => u.hp <= 0)) {
    for (const u of w.units) if (u.hp <= 0) fallen(w, u);
    w.units = w.units.filter((u) => u.hp > 0);
  }
  bases.forEach((n, d) => {
    if (!n) return;
    w.sides[d].hp -= w.tick > feudCrumble(w.set) ? n * 3 : n;
    w.sides[d].hurt = w.tick;
    w.events.push({ t: w.tick, e: "base", d });
  });
  const part = w.sides.map((x) => Math.max(0, x.hp) / x.max);
  if (part[0] > 0 && part[1] > 0 && w.tick < feudEnd(w.set)) return;
  w.over = true;
  for (const x of w.sides) x.hp = Math.max(0, x.hp);
  w.best = part[0] === part[1] ? -1 : part[0] > part[1] ? 0 : 1;
}
export function runFeud(w: FeudWorld, orders: FeudOrder[], tick: number) {
  while (w.tick < tick && !w.over) step(w, orders);
}

// ------------------------------------------------------------------ Computer
/** Wie oft (in Schritten) der Computer nachdenkt und wie oft er dabei klug wählt (von 100) */
const WITS = { easy: { every: 25, smart: 20 }, medium: { every: 20, smart: 45 }, hard: { every: 5, smart: 95 } };
function think(w: FeudWorld, s: number) {
  const wits = WITS[w.set.level];
  if ((w.tick + s * 5) % wits.every !== 0) return;
  const me = w.pl[s];
  const d = w.set.sides[s];
  const side = w.sides[d];
  const mine = w.units.filter((u) => u.d === d);
  const foes = w.units.filter((u) => u.d !== d);
  const worth = (l: FeudUnit[]) => l.reduce((n, u) => n + (feudUnit(u.k).cost * u.hp) / feudUnit(u.k).hp, 0);
  const [ours, theirs] = [worth(mine), worth(foes)];
  const danger = foes.length > 0 && foes[0].p > FEUD_W * 0.72;
  if (feudCan.age(w, s) && (wits.smart > 50 || rnd(w, 100) < 8)) feudApply(w, s, { c: "age" });
  if (feudCan.special(w, s) && !w.fx.some((f) => f.d === d)) {
    const price = feudUnit(feudKind(me.age, 0)).cost;
    const use = me.age === FEAST ? mine.length >= 4 && mine[0].p + (foes[0]?.p ?? 0) > FEUD_W - 150 : theirs > price * (danger ? 8 : 16) && foes.length >= 3;
    if (use && rnd(w, 100) < wits.smart + 5) feudApply(w, s, { c: "special" });
  }
  // Türme aus einer alten Zeit ersetzen, wenn Geld übrig ist
  const free = side.towers.findIndex((x, i) => i < side.slots && !x);
  const old = side.towers.findIndex((x) => x && x.s === s && Math.floor(x.k / FEUD_TOWERS) < me.age - (wits.smart > 80 ? 0 : 1));
  if (me.plan < 0) {
    const calm = ours >= theirs * 0.8 && !danger;
    const roll = rnd(w, 100);
    if (free >= 0 && (roll < 14 || (danger && roll < 40))) me.plan = 10 + rnd(w, FEUD_TOWERS);
    else if (calm && old >= 0 && roll < 20) me.plan = 10 + rnd(w, FEUD_TOWERS);
    else if (calm && free < 0 && roll > 95 && side.slots < Math.min(FEUD_SLOTS, me.age + 1)) me.plan = 20;
    else me.plan = choose(w, s, mine, foes, rnd(w, 100) < wits.smart);
  }
  // Steht der Gegner vor dem Tor, wird nicht gespart
  if (danger && me.plan >= 3) me.plan = [0, 1, 2][rnd(w, 3)];
  if (me.plan === 20) {
    if (side.slots >= FEUD_SLOTS) me.plan = -1;
    else if (feudCan.slot(w, s)) {
      feudApply(w, s, { c: "slot" });
      me.plan = -1;
    }
  } else if (me.plan >= 10) {
    const i = free >= 0 ? free : old;
    if (i < 0) me.plan = -1;
    else if (feudCan.tower(w, s, me.plan - 10, i)) {
      feudApply(w, s, { c: "tower", b: me.plan - 10, i });
      me.plan = -1;
    }
  } else if (me.plan >= feudRoles(me.age)) me.plan = -1;
  else if (me.queue.length < (wits.smart > 80 ? 3 : 2) && feudCan.train(w, s, me.plan)) {
    feudApply(w, s, { c: "train", r: me.plan });
    me.plan = -1;
  }
}
function choose(w: FeudWorld, s: number, mine: FeudUnit[], foes: FeudUnit[], smart: boolean): number {
  const roles = feudRoles(w.pl[s].age);
  if (!smart) return rnd(w, 100) < 45 ? 0 : rnd(w, roles);
  const count = (l: FeudUnit[], r: FeudRole) => l.filter((u) => feudUnit(u.k).role === r).length;
  const heavy = count(foes, "heavy") + 2 * count(foes, "giant");
  if (heavy > count(mine, "breaker")) return 2;
  // Hinter eine Vorderreihe gehören Schützen
  if (mine.length > 1 && count(mine, "ranged") * 2 < mine.length) return 1;
  if (count(foes, "breaker") > count(mine, "light")) return 0;
  const roll = rnd(w, 100);
  if (roles === 5 && roll < 18) return 4;
  return roll < 45 ? 3 : roll < 75 ? 0 : roll < 90 ? 1 : 2;
}
