// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Hardware Defence": Schadsoftware läuft über die Leiterbahn zum Server, Geräte am Rand halten sie auf.
// Eine Welle hängt nur vom Stand davor und den Eingaben ab; der Server spielt sie nach.
export const DEFENSE_W = 16;
export const DEFENSE_H = 9;
/** Schritte je Sekunde */
export const DEFENSE_HZ = 20;
export const DEFENSE_LIVES = 20;
export const DEFENSE_LEVELS = 3;
type XY = [number, number];
/** Ecken der Leiterbahn; der letzte Punkt ist der Server */
export const DEFENSE_MAPS: Record<string, XY[]> = {
  board: [[-1, 1], [4, 1], [4, 5], [8, 5], [8, 1], [12, 1], [12, 6], [15, 6]],
  rack: [[-1, 1], [13, 1], [13, 4], [2, 4], [2, 7], [15, 7]],
  spiral: [[-1, 7], [14, 7], [14, 1], [2, 1], [2, 5], [11, 5], [11, 3], [5, 3]],
};
const between = (a: XY, b: XY) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
export const defenseLength = (map: string) => DEFENSE_MAPS[map].reduce((n, p, i, l) => (i ? n + between(l[i - 1], p) : 0), 0);
/** Ort nach d Feldern auf der Leiterbahn */
export function defenseAt(map: string, d: number): XY {
  const line = DEFENSE_MAPS[map];
  let left = Math.max(0, d);
  for (let i = 1; i < line.length; i++) {
    const n = between(line[i - 1], line[i]);
    if (left <= n || i === line.length - 1) {
      const f = Math.min(1, left / n);
      return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * f, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * f];
    }
    left -= n;
  }
  return line[line.length - 1];
}
export const defenseRoad = (map: string): Set<number> => {
  const out = new Set<number>();
  for (let d = 1; d <= defenseLength(map); d++) {
    const [x, y] = defenseAt(map, d);
    out.add(Math.round(y) * DEFENSE_W + Math.round(x));
  }
  return out;
};

export type TowerKind = "firewall" | "fan" | "scanner" | "antenna" | "psu";
export interface TowerInfo {
  cost: number;
  range: number;
  damage: number;
  /** Schritte zwischen zwei Schüssen */
  every: number;
}
export const TOWERS: Record<TowerKind, TowerInfo> = {
  firewall: { cost: 50, range: 2.4, damage: 10, every: 10 },
  fan: { cost: 60, range: 1.8, damage: 0, every: 5 },
  scanner: { cost: 110, range: 2.3, damage: 15, every: 24 },
  antenna: { cost: 130, range: 4.6, damage: 48, every: 36 },
  psu: { cost: 160, range: 2, damage: 15, every: 16 },
};
export const TOWER_KINDS = Object.keys(TOWERS) as TowerKind[];
/** Werte auf Stufe 1–3 */
export const towerStats = (kind: TowerKind, level: number) => {
  const t = TOWERS[kind];
  return { range: t.range + (level - 1) * 0.3, damage: Math.round(t.damage * [1, 1.8, 3.2][level - 1]), every: t.every, slow: [0.6, 0.48, 0.36][level - 1] };
};
export const upgradeCost = (kind: TowerKind, level: number) => Math.round((TOWERS[kind].cost * [0.9, 1.6][level - 1]) / 5) * 5;
const SPLASH = 1.1;
const CHAIN = 4;

export type EnemyKind = "bug" | "spam" | "worm" | "trojan" | "ransom";
/** speed in Feldern je Schritt, armor zieht jeder Treffer ab */
export const ENEMIES: Record<EnemyKind, { hp: number; speed: number; armor: number; money: number; lives: number }> = {
  bug: { hp: 28, speed: 0.055, armor: 0, money: 5, lives: 1 },
  spam: { hp: 16, speed: 0.1, armor: 0, money: 4, lives: 1 },
  worm: { hp: 55, speed: 0.05, armor: 0, money: 7, lives: 2 },
  trojan: { hp: 130, speed: 0.036, armor: 4, money: 12, lives: 3 },
  ransom: { hp: 700, speed: 0.028, armor: 2, money: 60, lives: 10 },
};
/** Was in Welle n (ab 0) kommt: Schritt und Art */
export function defenseWave(n: number): [number, EnemyKind][] {
  const out: EnemyKind[] = [];
  // Mehr Gegner als in Welle 35 kommen nicht, stärker werden sie weiter
  const size = Math.min(n, 35);
  const add = (k: EnemyKind, count: number) => {
    for (let i = 0; i < count; i++) out.push(k);
  };
  add("bug", 6 + Math.floor(size * 1.1));
  if (n >= 2) add("spam", n % 2 ? 4 + size : 2);
  if (n >= 4) add("worm", Math.floor(size / 2));
  if (n >= 6) add("trojan", Math.floor((size - 3) / 2));
  // Arten abwechselnd, der Boss kommt zuletzt
  const mixed = out.map((k, i) => [(i * 7) % out.length, i, k] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
  if (n % 5 === 4) for (let i = 0; i <= Math.floor(size / 10); i++) mixed.push("ransom");
  const gap = Math.max(8, 18 - Math.floor(n / 2));
  return mixed.map((k, i) => [i * gap, k]);
}
const HARD: Record<string, number> = { easy: 0.8, medium: 1.15, hard: 1.6 };
const health = (k: EnemyKind, wave: number, level: string) => Math.round(ENEMIES[k].hp * (HARD[level] ?? 1) * (1 + wave * 0.15 + wave * wave * 0.02));

/** Endlos-Modus: So viele Punkte kostet ein Ausfall */
export const DEFENSE_FALL_POINTS = 100;

export interface Tower {
  /** Feld */
  c: number;
  k: TowerKind;
  lv: number;
  /** nächster Schuss ab diesem Schritt */
  cd: number;
  /** ausgegeben, für den Verkauf */
  paid: number;
}
export interface Enemy {
  id: number;
  k: EnemyKind;
  hp: number;
  max: number;
  /** zurückgelegte Felder */
  d: number;
  /** Tempo in diesem Schritt */
  slow: number;
}
export interface DefenseRun {
  map: string;
  level: string;
  /** 0 = endlos */
  waves: number;
  /** Endlos-Modus: So oft ist der Server schon ausgefallen */
  falls?: number;
  /** geschaffte Wellen */
  wave: number;
  money: number;
  lives: number;
  score: number;
  towers: Tower[];
  /** nur während einer Welle */
  t: number;
  spawned: number;
  ids: number;
  enemies: Enemy[];
  over: boolean;
}
/** Eingabe: Schritt der Welle (-1 = davor), dann bauen, ausbauen oder verkaufen */
export type DefenseAct = [number, "b", number, TowerKind] | [number, "u" | "s", number];
export interface DefenseShot {
  k: TowerKind;
  c: number;
  to: XY[];
}
export const newDefenseRun = (map: string, level: string, waves: number): DefenseRun => ({
  map, level, waves, wave: 0, money: level === "easy" ? 200 : 160, lives: DEFENSE_LIVES, score: 0, towers: [], t: -1, spawned: 0, ids: 0, enemies: [], over: false,
});
export const sellValue = (t: Tower) => Math.floor(t.paid * 0.7);

export function defenseAct(r: DefenseRun, a: DefenseAct): boolean {
  if (r.over) return false;
  const at = r.towers.findIndex((t) => t.c === a[2]);
  if (a[1] === "b") {
    const info = TOWERS[a[3]];
    if (!TOWER_KINDS.includes(a[3]) || at >= 0 || !Number.isInteger(a[2]) || a[2] < 0 || a[2] >= DEFENSE_W * DEFENSE_H || defenseRoad(r.map).has(a[2]) || r.money < info.cost) return false;
    r.money -= info.cost;
    r.towers.push({ c: a[2], k: a[3], lv: 1, cd: 0, paid: info.cost });
    return true;
  }
  if (at < 0) return false;
  const t = r.towers[at];
  if (a[1] === "s") {
    r.money += sellValue(t);
    r.towers.splice(at, 1);
    return true;
  }
  const cost = t.lv < DEFENSE_LEVELS ? upgradeCost(t.k, t.lv) : Infinity;
  if (r.money < cost) return false;
  r.money -= cost;
  t.lv++;
  t.paid += cost;
  return true;
}
export function startDefenseWave(r: DefenseRun) {
  r.t = 0;
  r.spawned = 0;
  r.enemies = [];
  r.towers.forEach((t) => (t.cd = 0));
}
/** Ein Schritt der Welle. true = Welle vorbei */
export function stepDefense(r: DefenseRun, shots?: DefenseShot[]): boolean {
  const list = defenseWave(r.wave);
  while (r.spawned < list.length && list[r.spawned][0] <= r.t) {
    const k = list[r.spawned++][1];
    const hp = health(k, r.wave, r.level);
    r.enemies.push({ id: r.ids++, k, hp, max: hp, d: 0, slow: 1 });
  }
  const where = new Map(r.enemies.map((e) => [e.id, defenseAt(r.map, e.d)]));
  const far = (t: Tower, e: Enemy) => {
    const [x, y] = where.get(e.id)!;
    return (x - (t.c % DEFENSE_W)) ** 2 + (y - Math.floor(t.c / DEFENSE_W)) ** 2;
  };
  const hit = (e: Enemy, damage: number) => (e.hp -= Math.max(1, damage - ENEMIES[e.k].armor));
  r.enemies.forEach((e) => (e.slow = 1));
  for (const t of r.towers) {
    const s = towerStats(t.k, t.lv);
    const near = r.enemies.filter((e) => e.hp > 0 && far(t, e) <= s.range * s.range);
    if (t.k === "fan") {
      near.forEach((e) => (e.slow = Math.min(e.slow, e.k === "ransom" ? (1 + s.slow) / 2 : s.slow)));
      continue;
    }
    if (t.cd > r.t || !near.length) continue;
    // Wer am weitesten ist, zuerst
    near.sort((a, b) => b.d - a.d || a.id - b.id);
    t.cd = r.t + s.every;
    const [x, y] = where.get(near[0].id)!;
    const targets = t.k === "scanner"
      ? r.enemies.filter((e) => e.hp > 0 && (where.get(e.id)![0] - x) ** 2 + (where.get(e.id)![1] - y) ** 2 <= SPLASH * SPLASH)
      : near.slice(0, t.k === "psu" ? CHAIN : 1);
    targets.forEach((e) => hit(e, s.damage));
    shots?.push({ k: t.k, c: t.c, to: t.k === "scanner" ? [[x, y]] : targets.map((e) => where.get(e.id)!) });
  }
  const end = defenseLength(r.map);
  const next: Enemy[] = [];
  for (const e of r.enemies) {
    if (e.hp <= 0) {
      r.money += ENEMIES[e.k].money;
      r.score += ENEMIES[e.k].money;
      if (e.k === "worm") {
        for (const back of [0, 0.5]) {
          const hp = Math.round(health("bug", r.wave, r.level) * 0.6);
          next.push({ id: r.ids++, k: "bug", hp, max: hp, d: Math.max(0, e.d - back), slow: 1 });
        }
      }
      continue;
    }
    e.d += ENEMIES[e.k].speed * e.slow;
    if (e.d >= end) r.lives = Math.max(0, r.lives - ENEMIES[e.k].lives);
    else next.push(e);
  }
  r.enemies = next;
  r.t++;
  if (!r.lives && !r.waves) {
    // Endlos-Modus: Der Server startet neu und dieselbe Welle kommt noch einmal. Verdientes Geld bleibt
    r.falls = (r.falls ?? 0) + 1;
    r.lives = DEFENSE_LIVES;
    r.score = Math.max(0, r.score - DEFENSE_FALL_POINTS);
  } else if (!r.lives) r.over = true;
  else if (r.spawned === list.length && !next.length) {
    r.wave++;
    r.money += 25 + r.wave * 4;
    r.score += 50 + r.wave * 10;
    if (r.waves && r.wave >= r.waves) {
      r.over = true;
      r.score += r.lives * 25;
    }
  } else return false;
  r.t = -1;
  r.spawned = 0;
  r.enemies = [];
  return true;
}
/** Spielt eine ganze Welle mit ihren Eingaben nach. false = Eingaben passen nicht */
export function playDefenseWave(r: DefenseRun, acts: DefenseAct[]): boolean {
  let i = 0;
  for (; i < acts.length && acts[i][0] === -1; i++) if (!defenseAct(r, acts[i])) return false;
  if (r.over) return false;
  startDefenseWave(r);
  for (let done = false; !done; ) {
    for (; i < acts.length && acts[i][0] === r.t; i++) if (!defenseAct(r, acts[i])) return false;
    done = stepDefense(r);
  }
  return i === acts.length;
}
