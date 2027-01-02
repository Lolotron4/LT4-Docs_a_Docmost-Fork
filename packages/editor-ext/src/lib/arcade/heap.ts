// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Strippenzieher": In jeder Halle liegt ein Haufen Kabel. Jedes hat zwei Stecker mit Adresse (Schrank und Anschluss).
// Aufbau und Regeln gelten für Browser und Server; Halle und Kabel entstehen aus dem Startwert.

/** Kabel je Halle, Reihen, Schränke je Reihe, Geld je Kabel */
export const HP_HALLS = [
  { cables: 20, rows: 2, per: 2, pay: 1 },
  { cables: 45, rows: 2, per: 3, pay: 2 },
  { cables: 90, rows: 2, per: 6, pay: 3 },
  { cables: 176, rows: 4, per: 4, pay: 5 },
  { cables: 312, rows: 4, per: 6, pay: 8 },
] as const;
/** Grundpreis je Kabelart */
export const HP_KINDS = [4, 6, 9, 14, 22] as const;
/** So viele Dienste gehen je Halle nacheinander wieder ans Netz */
export const HP_SERVICES = 5;
/** Alle so viele Kabel fällt ein Schrank aus (ab der zweiten Halle) */
export const HP_BREAK_EVERY = 15;
export const HP_FIX_MS = 1500;
export const HP_COLS = 4;
/**
 * Spiel mit Uhr: Zeit am Anfang jeder Halle, Zugabe je Kabel und Obergrenze in ms. Eine geübte Person braucht 5 bis 6
 * Sekunden je Kabel, eine gemütliche 8 bis 9.
 */
export const HP_CLOCKS = { timer: { start: 90_000, cable: 10_000, max: 120_000 }, tight: { start: 60_000, cable: 7_000, max: 90_000 } } as const;
export type HpClock = keyof typeof HP_CLOCKS;
/** So oft darf die Zeit ablaufen: die Halle fängt von vorn an, beim letzten Mal ist das Spiel vorbei */
export const HP_LIVES = 3;
/** Wer spielt, meldet sich mindestens so oft; längere Lücken zählen als Pause und kosten keine Zeit */
export const HP_TICK_MS = 2000;
export const HP_PAUSE_MS = 6000;
/** Maße eines Schranks in Metern; Anschlüsse liegen im Raster auf der Vorderseite */
export const HP_RACK = { w: 1.2, h: 2.3, d: 0.8, cellW: 0.27, cellH: 0.25, top: 1.8 } as const;

export interface HpUpgrade {
  id: "gloves" | "belt" | "shoes" | "scanner" | "magnet" | "contract" | "reach";
  max: number;
  cost: number;
  grow: number;
}
/** Reihenfolge nicht ändern: Spielstände merken sich die Stufen nach Nummer */
export const HP_UPGRADES: HpUpgrade[] = [
  { id: "gloves", max: 5, cost: 30, grow: 2.6 },
  { id: "belt", max: 5, cost: 40, grow: 3 },
  { id: "shoes", max: 5, cost: 35, grow: 2.6 },
  { id: "scanner", max: 2, cost: 60, grow: 15 },
  { id: "magnet", max: 3, cost: 250, grow: 5 },
  { id: "contract", max: 5, cost: 50, grow: 3 },
  { id: "reach", max: 3, cost: 80, grow: 4 },
];
const GLOVES = [1, 0.8, 0.62, 0.48, 0.36, 0.27];
const CARRY = [1, 2, 3, 4, 6, 8];
const REACH = [2.4, 2.9, 3.4, 4];
const level = (w: HpWorld, id: HpUpgrade["id"]) => w.up[HP_UPGRADES.findIndex((u) => u.id === id)];
export const hpCost = (i: number, lvl: number) => Math.round(HP_UPGRADES[i].cost * HP_UPGRADES[i].grow ** lvl);
export const hpCarry = (w: HpWorld) => CARRY[level(w, "belt")];
export const hpReach = (w: HpWorld) => REACH[level(w, "reach")];
/** Meter pro Sekunde */
export const hpSpeed = (w: HpWorld) => 3.8 * (1 + 0.15 * level(w, "shoes"));
export const hpScanner = (w: HpWorld) => level(w, "scanner");
export const hpPay = (w: HpWorld, kind: number) => Math.round(HP_KINDS[kind] * HP_HALLS[w.hall].pay * (1 + 0.25 * level(w, "contract")));

export interface HpRack {
  x: number;
  z: number;
  /** 1 = Vorderseite zeigt nach +x, -1 = nach -x */
  dir: number;
  name: string;
}
export interface HpCable {
  kind: number;
  /** Adressen der beiden Stecker: Schrank * 32 + Anschluss (ab 0) */
  ends: [number, number];
  x: number;
  z: number;
  /** Kabel, die im Haufen darüber liegen */
  over: number[];
}
export interface HpHall {
  racks: HpRack[];
  /** Anschlüsse je Schrank */
  ports: number;
  cables: HpCable[];
  /** Halbmesser des Haufens */
  radius: number;
  /** halbe Breite und Tiefe der Halle */
  hx: number;
  hz: number;
}
export interface HpPlayer {
  /** Kabel in der Hand */
  hold: number[];
  /** Ort und Uhrzeit des letzten Schritts */
  x: number;
  z: number;
  t: number;
  /** gemeldeter Standort: x, z, Blickrichtung */
  pos: [number, number, number];
}
export interface HpWorld {
  seed: number;
  hall: number;
  /** so viele Hallen gehören zum Spiel */
  halls: number;
  /** je Kabel eine Ziffer: Bit 1 und 2 = Stecker eingesteckt, 3 = angeschlossen */
  c: string;
  coins: number;
  /** angeschlossene Kabel in allen Hallen */
  total: number;
  up: number[];
  /** ausgefallener Schrank oder -1 */
  broken: number;
  /** Spielzeit in ms */
  time: number;
  last: number;
  players: HpPlayer[];
  /** nur mit Uhr */
  clock?: HpClock;
  /** Restzeit in ms, Stand `last` */
  left?: number;
  lives?: number;
}
/** [Art, Uhrzeit, Halle, Wert]: g = ziehen (Kabel), p = einstecken (Kabel * 2 + Stecker), d = fallen lassen (Kabel),
 *  u = Ausbau (Nummer * 10 + neue Stufe), r = Schrank reparieren, n = nächste Halle,
 *  t = die Uhr läuft weiter (0) */
export type HpStep = ["g" | "p" | "d" | "u" | "r" | "n" | "t", number, number, number];
export type HpEvent = "grab" | "plug" | "done" | "service" | "clear" | "drop" | "buy" | "fix" | "next" | "tick" | "late" | "lost";

/** Zufall mit festem Startwert, nur ganze Zahlen */
export function hpRandom(seed: number) {
  let a = seed | 0;
  return (n: number) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}
const cache = new Map<string, HpHall>();
export function hpHall(seed: number, hall: number): HpHall {
  const key = `${seed}:${hall}`;
  const known = cache.get(key);
  if (known) return known;
  const { cables: n, rows, per } = HP_HALLS[hall];
  const rnd = hpRandom(seed * 7 + hall * 7919);
  const radius = 0.6 + 0.17 * Math.sqrt(n);
  const side = rows / 2;
  const gap = per >= 4 ? 1.8 : 0;
  const racks: HpRack[] = [];
  for (let r = 0; r < rows; r++) {
    const dir = r < side ? 1 : -1;
    const x = -dir * (radius + 2.6 + (r % side) * 3.4);
    for (let k = 0; k < per; k++) {
      const along = (k - (per - 1) / 2) * (HP_RACK.w + 0.08) + (k < per / 2 ? -gap / 2 : gap / 2);
      racks.push({ x, z: -dir * along, dir, name: `${"ABCD"[r]}${k + 1}` });
    }
  }
  const ports = (2 * n) / racks.length;
  const slots = Array.from({ length: 2 * n }, (_, i) => Math.floor(i / ports) * 32 + (i % ports));
  for (let i = slots.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  // Kein Kabel führt in denselben Schrank zurück
  const rack = (i: number) => slots[i] >> 5;
  for (let i = 0; i < slots.length; i += 2) {
    while (rack(i) === rack(i + 1)) {
      const j = rnd(n) * 2;
      if (rack(j) === rack(i) || rack(j + 1) === rack(i)) continue;
      [slots[i + 1], slots[j + 1]] = [slots[j + 1], slots[i + 1]];
    }
  }
  const cables: HpCable[] = [];
  for (let i = 0; i < n; i++) {
    let x: number;
    let z: number;
    do {
      x = ((rnd(2001) - 1000) / 1000) * (radius - 0.35);
      z = ((rnd(2001) - 1000) / 1000) * (radius - 0.35);
    } while (x * x + z * z > (radius - 0.35) ** 2);
    for (const c of cables) if ((c.x - x) ** 2 + (c.z - z) ** 2 < 0.3) c.over.push(i);
    cables.push({ kind: rnd(Math.min(HP_KINDS.length, hall + 2)), ends: [slots[2 * i], slots[2 * i + 1]], x, z, over: [] });
  }
  const last = Math.max(...racks.map((r) => Math.abs(r.z)));
  const made = { racks, ports, cables, radius, hx: radius + 2.6 + (side - 1) * 3.4 + 1.6, hz: Math.max(last + 2.6, radius + 2.6) };
  if (cache.size > 12) cache.delete(cache.keys().next().value!);
  cache.set(key, made);
  return made;
}
/** Mitte eines Anschlusses im Raum */
export function hpPort(h: HpHall, address: number): [number, number, number] {
  const r = h.racks[address >> 5];
  const p = address & 31;
  return [r.x + (r.dir * HP_RACK.d) / 2, HP_RACK.top - Math.floor(p / HP_COLS) * HP_RACK.cellH, r.z - r.dir * ((p % HP_COLS) - (HP_COLS - 1) / 2) * HP_RACK.cellW];
}
export const hpAddress = (h: HpHall, address: number) => `${h.racks[address >> 5].name}-${(address & 31) + 1}`;

const start = (h: HpHall, seat: number, t: number): HpPlayer => {
  const x = ((seat % 3) - 1) * 0.9;
  const z = h.hz - 0.8 - Math.floor(seat / 3) * 0.6;
  return { hold: [], x, z, t, pos: [x, z, 0] };
};
export function newHpWorld(seed: number, halls: number, players: number, clock?: HpClock): HpWorld {
  const h = hpHall(seed, 0);
  return {
    seed, hall: 0, halls, c: "0".repeat(h.cables.length), coins: 0, total: 0, up: HP_UPGRADES.map(() => 0), broken: -1, time: 0, last: 0,
    players: Array.from({ length: players }, (_, i) => start(h, i, 0)),
    ...(clock ? { clock, left: HP_CLOCKS[clock].start, lives: HP_LIVES } : {}),
  };
}
export const hpDone = (w: HpWorld) => {
  let n = 0;
  for (const c of w.c) if (c === "3") n++;
  return n;
};
export const hpCleared = (w: HpWorld) => hpDone(w) === w.c.length;
/** Die Zeit ist zu oft abgelaufen */
export const hpLost = (w: HpWorld) => w.lives === 0;
export const hpOver = (w: HpWorld) => hpLost(w) || (w.hall === w.halls - 1 && hpCleared(w));
/** Zugabe für ein Kabel oder einen reparierten Schrank in ms; weniger, wenn in den letzten 90 Sekunden mehrere mit angepackt haben */
export const hpBonus = (w: HpWorld, at: number) => {
  const crew = w.players.filter((p) => p.t > at - 90_000).length;
  return w.clock ? Math.round(HP_CLOCKS[w.clock].cable / (1 + 0.35 * Math.max(0, crew - 1))) : 0;
};
/** Zeit, die seit dem letzten Schritt von der Uhr geht */
const spent = (w: HpWorld, at: number) => {
  const gap = w.last ? at - w.last : 0;
  return gap > 0 && gap <= HP_PAUSE_MS && !hpCleared(w) ? gap : 0;
};
export const hpLeft = (w: HpWorld, at: number) => Math.max(0, (w.left ?? 0) - spent(w, at));
const held = (w: HpWorld, i: number) => w.players.some((p) => p.hold.includes(i));
/** Liegt das Kabel noch im Haufen? */
export const hpInHeap = (w: HpWorld, i: number) => w.c[i] === "0" && !held(w, i);
export const hpTangle = (w: HpWorld, i: number) => hpHall(w.seed, w.hall).cables[i].over.filter((j) => hpInHeap(w, j)).length;
/** So lange dauert das Herausziehen in ms */
export const hpPullMs = (w: HpWorld, i: number) => (400 + 450 * Math.min(5, hpTangle(w, i))) * GLOVES[level(w, "gloves")];
/** Dienste, die in dieser Halle schon wieder laufen */
export const hpServices = (w: HpWorld) => Math.floor((hpDone(w) * HP_SERVICES) / w.c.length);

const put = (w: HpWorld, i: number, v: number) => (w.c = w.c.slice(0, i) + v + w.c.slice(i + 1));
export function hpDrop(w: HpWorld, seat: number) {
  for (const i of w.players[seat].hold) put(w, i, 0);
  w.players[seat].hold = [];
}
const KINDS = ["g", "p", "d", "u", "r", "n", "t"];
export const hpValid = (s: unknown): s is HpStep =>
  Array.isArray(s) && s.length === 4 && KINDS.includes(s[0]) && s.slice(1).every((v) => Number.isSafeInteger(v) && (v as number) >= 0);

/**
 * Führt einen Schritt aus. null = geht (nicht mehr), z. B. weil jemand anderes schneller war; dann bleibt alles, wie es ist.
 */
export function hpStep(w: HpWorld, seat: number, [kind, at, hall, a]: HpStep): HpEvent | null {
  const p = w.players[seat];
  if (hall !== w.hall || at < p.t || hpOver(w)) return null;
  const h = hpHall(w.seed, w.hall);
  /** Weg vom letzten Ort und Dauer der Handlung müssen in die vergangene Zeit passen (mit Spielraum) */
  const go = (x: number, z: number, ms = 0) => {
    const way = Math.max(0, Math.sqrt((p.x - x) ** 2 + (p.z - z) ** 2) - 2 * hpReach(w) - 1);
    if (at - p.t < (way / (hpSpeed(w) * 1.25)) * 1000 + ms * 0.85) return false;
    Object.assign(p, { x, z, t: at });
    return true;
  };
  const clock = <T extends HpEvent>(e: T): T => {
    if (w.clock) {
      const gone = spent(w, at);
      w.time += gone;
      w.left = w.left! - gone;
    } else if (w.last) w.time += Math.max(0, Math.min(30_000, at - w.last));
    w.last = Math.max(w.last, at);
    return e;
  };
  if (w.clock && !hpLeft(w, at)) {
    clock("late");
    w.left = 0;
    w.lives!--;
    if (!w.lives) return "lost";
    w.total -= hpDone(w);
    w.c = "0".repeat(h.cables.length);
    w.broken = -1;
    w.left = HP_CLOCKS[w.clock].start;
    w.players = w.players.map((x, i) => start(h, i, Math.min(x.t, at)));
    return "late";
  }
  if (kind === "t") return w.clock ? clock("tick") : null;
  /** Zugabe; erst nach `clock`, damit die Uhr nicht überläuft */
  const gain = <T extends HpEvent>(event: T): T => {
    clock(event);
    if (w.clock) w.left = Math.min(HP_CLOCKS[w.clock].max, w.left! + hpBonus(w, at));
    return event;
  };
  if (kind === "u") {
    const [i, next] = [Math.floor(a / 10), a % 10];
    if (!HP_UPGRADES[i] || next !== w.up[i] + 1 || next > HP_UPGRADES[i].max || w.coins < hpCost(i, w.up[i])) return null;
    w.coins -= hpCost(i, w.up[i]);
    w.up[i] = next;
    return clock("buy");
  }
  if (kind === "n") {
    if (!hpCleared(w)) return null;
    w.hall++;
    const next = hpHall(w.seed, w.hall);
    w.c = "0".repeat(next.cables.length);
    w.broken = -1;
    w.players = w.players.map((x, i) => start(next, i, Math.min(x.t, at)));
    clock("next");
    if (w.clock) w.left = HP_CLOCKS[w.clock].start;
    return "next";
  }
  if (kind === "r") {
    if (w.broken !== a) return null;
    if (!go(h.racks[a].x, h.racks[a].z, HP_FIX_MS)) return null;
    w.broken = -1;
    w.coins += 5 * HP_HALLS[w.hall].pay;
    return gain("fix");
  }
  if (kind === "g") {
    const c = h.cables[a];
    if (!c || !hpInHeap(w, a) || p.hold.length >= hpCarry(w) || !go(c.x, c.z, hpPullMs(w, a))) return null;
    p.hold.push(a);
    // Der Magnet nimmt lose Kabel mit, die zu denselben Schränken führen
    let extra = Math.min(level(w, "magnet"), hpCarry(w) - p.hold.length);
    const near = c.ends.map((e) => e >> 5);
    for (let i = h.cables.length - 1; i >= 0 && extra > 0; i--) {
      if (!h.cables[i].ends.some((e) => near.includes(e >> 5)) || !hpInHeap(w, i)) continue;
      p.hold.push(i);
      extra--;
    }
    return clock("grab");
  }
  const i = kind === "p" ? a >> 1 : a;
  if (!p.hold.includes(i)) return null;
  if (kind === "d") {
    p.hold = p.hold.filter((x) => x !== i);
    put(w, i, 0);
    return clock("drop");
  }
  const bit = (a & 1) + 1;
  const [x, , z] = hpPort(h, h.cables[i].ends[a & 1]);
  if (Number(w.c[i]) & bit || h.cables[i].ends[a & 1] >> 5 === w.broken || !go(x, z)) return null;
  // Die Uhr läuft bis zum letzten Stecker, danach steht sie
  const before = hpServices(w);
  const last = w.clock && hpDone(w) === w.c.length - 1 && Number(w.c[i]) + bit === 3;
  if (last) clock("clear");
  put(w, i, Number(w.c[i]) | bit);
  if (w.c[i] !== "3") return clock("plug");
  p.hold = p.hold.filter((k) => k !== i);
  w.total++;
  w.coins += hpPay(w, h.cables[i].kind);
  const done = hpDone(w);
  const service = hpServices(w) > before;
  if (service) w.coins += 10 * HP_HALLS[w.hall].pay;
  if (done === w.c.length) {
    // Übrige Zeit bringt Geld
    if (w.clock) w.coins += Math.floor((w.left! / 4000) * HP_HALLS[w.hall].pay);
    return clock("clear");
  }
  if (w.hall && w.broken < 0 && done % HP_BREAK_EVERY === 0) {
    const open = h.racks.map((_, r) => r).filter((r) => h.cables.some((c, k) => c.ends.some((e, b) => e >> 5 === r && !(Number(w.c[k]) & (b + 1)))));
    w.broken = open[hpRandom(w.seed + w.hall * 1000 + done)(open.length)];
  }
  return gain(service ? "service" : "done");
}
