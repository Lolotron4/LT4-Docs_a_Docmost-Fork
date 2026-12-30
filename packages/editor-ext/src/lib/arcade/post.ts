// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Paketpost": Datenpakete nach IP-Adresse und Port in die richtigen Rohre sortieren, bevor das Band zu
// Ende ist. Feste Schrittweite, alles folgt aus dem Startwert: Der Browser spielt vor, der Server rechnet
// dieselben Handgriffe nach. Nur Grundrechenarten, damit beide auf die Stelle dasselbe rechnen.
import { arcadeRandom } from "./blocks";
import { portList } from "./ports";

export const POST_HZ = 20;
export const POST_LIVES = 5;
export const POST_MAX_LIVES = 8;
/** Schritte je Paket an den Server, höchstens */
export const POST_MAX_TICKS = 60 * POST_HZ;
/** So lange hält der Not-Halt */
export const POST_STOP_TICKS = 5 * POST_HZ;

export type PostLevel = "easy" | "medium" | "hard";
export type PostFocus = "mixed" | "ip" | "port";
export interface PostSet {
  seed: number;
  level: PostLevel;
  focus: PostFocus;
  /** Zahl der Schichten, 0 = ohne Ende */
  shifts: number;
}
export interface PostGate {
  /** Netz als Zahl und Präfixlänge; 0/0 = alles andere */
  net?: number;
  len?: number;
  ports?: [number, number];
  /** Name des Dienstes oder des Portbereichs */
  name?: string;
  /** nimmt Pakete mit TTL 0 */
  ttl?: boolean;
}
export interface PostPacket {
  ip: number;
  port: number;
  ttl: number;
}

// ------------------------------------------------------------- Schichten

/** Art und Zahl der Rohre je Schicht; t am Ende = dazu ein Rohr für abgelaufene Pakete */
const PLANS: Record<PostFocus, Record<PostLevel, string[]>> = {
  mixed: {
    easy: ["nets3", "ports3", "nets4", "ports4", "both2", "private", "nets5", "ranges", "split25", "both3"],
    medium: ["nets4", "ports4", "both2", "split25", "ranges", "private", "split26", "ports5t", "route4", "both3"],
    hard: ["ports5", "split26", "both3", "route4", "split27", "rangest", "privatet", "half", "route5", "route5t"],
  },
  ip: {
    easy: ["nets3", "nets4", "split25", "private", "nets5", "split25t", "route4", "nets5t", "split26", "route4"],
    medium: ["nets4", "split25", "private", "split26", "nets5t", "route4", "split26t", "privatet", "split27", "route5"],
    hard: ["split26", "private", "split27", "route4", "split28", "route5", "split27t", "privatet", "split28t", "route5t"],
  },
  port: {
    easy: ["ports3", "ports4", "ranges", "ports4", "ports5", "ports4t", "rangest", "ports5", "ports5t", "ports6"],
    medium: ["ports4", "ranges", "ports5", "ports4t", "ports5", "rangest", "ports6", "ports5t", "ports6", "ports6"],
    hard: ["ports5", "rangest", "ports5t", "ports6", "ports5t", "rangest", "ports6", "ports5t", "ports6", "ports6"],
  },
};
/** Nach der zehnten Schicht wiederholen sich die schwereren Arten mit neuen Netzen und Ports */
export function postPlan(set: PostSet, shift: number): string {
  const list = PLANS[set.focus][set.level];
  return list[shift < list.length ? shift : 5 + ((shift - list.length) % 5)];
}
/** Art ohne Zahl und Zusatz: nets, ports, both, split, half, ranges, private, route */
export const postKind = (plan: string): string => /^(nets|ports|both|split|half|ranges|private|route)/.exec(plan)![1];

export const ipNumber = (a: number, b: number, c: number, d: number): number => ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;
export const ipText = (ip: number): string => [24, 16, 8, 0].map((k) => (ip >>> k) & 255).join(".");
/** letzte Adresse des Netzes */
export const netLast = (net: number, len: number): number => (len ? (net | (0xffffffff >>> len)) >>> 0 : 0xffffffff);
const inNet = (ip: number, net: number, len: number) => ip >= net && ip <= netLast(net, len);

/** Dienste ohne doppelte Ports, sonst passte ein Paket in zwei Rohre */
export const postServices = (level: PostLevel): [string, number][] => portList(level).filter(([, port], i, all) => all.findIndex((x) => x[1] === port) === i);

type Rnd = (n: number) => number;
/** k verschiedene Zahlen aus 0 … n-1, der Größe nach */
function some(rnd: Rnd, n: number, k: number): number[] {
  const out: number[] = [];
  while (out.length < Math.min(n, k)) {
    const x = rnd(n);
    if (!out.includes(x)) out.push(x);
  }
  return out.sort((a, b) => a - b);
}
export function postGates(set: PostSet, shift: number): PostGate[] {
  const plan = postPlan(set, shift);
  const kind = postKind(plan);
  const size = Number(/\d+/.exec(plan)?.[0] ?? 0);
  const rnd = arcadeRandom(set.seed + shift * 7_368_787);
  const home = rnd(2) ? ipNumber(192, 168, 0, 0) : ipNumber(10, 1 + rnd(250), 0, 0);
  const nets = (k: number): PostGate[] => some(rnd, 250, k).map((x) => ({ net: (home + (x + 1) * 256) >>> 0, len: 24 }));
  const all = postServices(set.level);
  const ports = (k: number): PostGate[] => some(rnd, all.length, k).map((i) => ({ name: all[i][0], ports: [all[i][1], all[i][1]] as [number, number] })).sort((a, b) => a.ports[0] - b.ports[0]);
  const cross = (a: PostGate[], b: PostGate[]) => a.flatMap((x) => b.map((y) => ({ ...x, ...y })));
  let gates: PostGate[];
  if (kind === "nets") gates = nets(size);
  else if (kind === "ports") gates = ports(size);
  else if (kind === "both") gates = cross(nets(2), ports(size));
  else if (kind === "split") {
    const [one, two] = nets(2);
    const parts = 2 ** (size - 24);
    const step = 256 / parts;
    gates = some(rnd, parts, 5).slice(0, parts === 4 ? 4 : 5).map((i) => ({ net: one.net! + i * step, len: size }));
    if (parts === 2) gates.push(two);
  } else if (kind === "half") {
    const [one] = nets(1);
    gates = cross([0, 128].map((x) => ({ net: one.net! + x, len: 25 })), ports(2));
  } else if (kind === "ranges") {
    gates = [{ name: "Well-known ports", ports: [0, 1023] }, { name: "Registered ports", ports: [1024, 49151] }, { name: "Dynamic ports", ports: [49152, 65535] }];
  } else if (kind === "private") {
    gates = [{ net: ipNumber(10, 0, 0, 0), len: 8 }, { net: ipNumber(172, 16, 0, 0), len: 12 }, { net: ipNumber(192, 168, 0, 0), len: 16 }, { net: 0, len: 0 }];
  } else {
    // Netze ineinander: das kleinste passende gewinnt
    const wide = ipNumber(10, 1 + rnd(250), 0, 0);
    const mid = wide + (10 + rnd(230)) * 256;
    const quarter = rnd(4);
    gates = [{ net: wide, len: 16 }, { net: mid, len: 24 }];
    if (size === 5) gates.push({ net: mid + (quarter < 2 ? 128 : 0), len: 25 });
    gates.push({ net: mid + quarter * 64, len: 26 }, { net: 0, len: 0 });
  }
  if (plan.endsWith("t")) gates.push({ ttl: true });
  return gates;
}

/** Rohr für ein Paket: abgelaufene zuerst, sonst das kleinste passende Netz. -1 = keins passt */
export function postAnswer(gates: PostGate[], p: PostPacket): number {
  let found = -1;
  gates.forEach((g, i) => {
    if (g.ttl) return;
    if (g.ports && (p.port < g.ports[0] || p.port > g.ports[1])) return;
    if (g.len !== undefined && !inNet(p.ip, g.net!, g.len)) return;
    if (found < 0 || (g.len ?? 0) > (gates[found].len ?? 0)) found = i;
  });
  const old = p.ttl === 0 ? gates.findIndex((g) => g.ttl) : -1;
  return old >= 0 ? old : found;
}
const publicIp = (rnd: Rnd): number => {
  for (;;) {
    const a = 1 + rnd(222);
    if (![10, 100, 127, 169, 172, 192, 198, 203].includes(a)) return ipNumber(a, rnd(256), rnd(256), 1 + rnd(254));
  }
};
/** Paket n einer Schicht. Jedes Rohr kommt etwa gleich oft dran. */
export function postPacket(set: PostSet, shift: number, n: number, gates = postGates(set, shift)): PostPacket {
  const rnd = arcadeRandom(set.seed + shift * 15_485_863 + n * 32_452_843);
  const services = postServices(set.level);
  const want = rnd(gates.length);
  const smallest = gates.reduce((a, g) => ((g.len ?? 0) > (a.len ?? 0) ? g : a));
  let p: PostPacket = { ip: 0, port: 0, ttl: 0 };
  for (let k = 0; k < 200; k++) {
    // Ein abgelaufenes Paket sieht sonst aus wie jedes andere
    const g = gates[want].ttl ? gates[rnd(gates.length - 1)] : gates[want];
    let ip: number;
    if (g.len === undefined) ip = rnd(2) ? ipNumber(192, 168, rnd(256), 1 + rnd(254)) : publicIp(rnd);
    else if (g.len === 0) {
      // Knapp daneben ist die eigentliche Schwierigkeit
      const trap = rnd(5);
      ip = trap === 0 ? ipNumber(172, 32 + rnd(200), rnd(256), 1 + rnd(254)) : trap === 1 ? ipNumber(192, 169 + rnd(80), rnd(256), 1 + rnd(254))
        : trap === 2 ? ipNumber(11 + rnd(4), (smallest.net! >>> 16) & 255, (smallest.net! >>> 8) & 255, 1 + rnd(254)) : publicIp(rnd);
    } else {
      ip = (g.net! + 1 + rnd(netLast(g.net!, g.len) - g.net! - 1)) >>> 0;
      // Im großen Netz öfter gleich neben dem kleinen
      if (g.len === 16 && smallest.len! > 16 && rnd(2)) ip = (((smallest.net! & 0xffffff00) >>> 0) + (rnd(2) ? 256 : -256) + 1 + rnd(254)) >>> 0;
    }
    let port = services[rnd(services.length)][1];
    if (g.ports) port = g.ports[0] + rnd(g.ports[1] - g.ports[0] + 1);
    // Bei den Portbereichen kommen auch bekannte Dienste und die Grenzen vor
    if (g.ports && g.ports[0] !== g.ports[1]) {
      const special = [...services.map((s) => s[1]), 1023, 1024, 49151, 49152].filter((x) => x >= g.ports![0] && x <= g.ports![1]);
      if (rnd(2) && special.length) port = special[rnd(special.length)];
    }
    p = { ip, port, ttl: gates[want].ttl ? 0 : [1, 12, 55, 64, 117, 128][rnd(6)] };
    if (postAnswer(gates, p) === want) break;
  }
  return p;
}

// ------------------------------------------------------------- Verbesserungen

/** höchste Stufe je Verbesserung. plates entfällt auf Leicht, dort steht ohnehin alles auf den Schildern */
export const POST_UPS = { brake: 3, robot: 3, shield: 2, plates: 1, streak: 2, tips: 2, stop: 2, heart: 5, bonus: 99 } as const;
export type PostUp = keyof typeof POST_UPS;
export const postUp = (r: PostRun, k: PostUp): number => r.ups[k] ?? 0;
/** Jedes wievielte Paket der Roboter übernimmt */
export const postRobotEvery = (stage: number): number => 14 - stage * 3;
/** Drei Angebote vor jeder Schicht außer der ersten */
export function postOffers(r: PostRun): PostUp[] {
  if (r.phase !== "break" || !r.shift) return [];
  const rnd = arcadeRandom(r.set.seed + r.shift * 86_028_121);
  const pool = (Object.keys(POST_UPS) as PostUp[]).filter((k) => k !== "bonus" && postUp(r, k) < POST_UPS[k] && (k !== "heart" || r.lives < POST_MAX_LIVES) && (k !== "plates" || r.set.level !== "easy"));
  const out: PostUp[] = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(rnd(pool.length), 1)[0]);
  if (out.length < 3) out.push("bonus");
  return out;
}

// ------------------------------------------------------------- Ablauf

export interface PostItem {
  n: number;
  /** Schritte auf dem Band */
  at: number;
  life: number;
  express: boolean;
  robot: boolean;
}
/** Fehler zum Nachlesen: Schicht, Paket, gewähltes Rohr (-1 = vom Band gefallen) */
export interface PostFault {
  s: number;
  n: number;
  g: number;
}
export interface PostRun {
  set: PostSet;
  tick: number;
  /** Zahl der bisherigen Handgriffe */
  acts: number;
  phase: "break" | "run" | "over";
  won: boolean;
  shift: number;
  /** nächstes Paket der Schicht und Schritte bis dahin */
  n: number;
  next: number;
  items: PostItem[];
  lives: number;
  score: number;
  combo: number;
  best: number;
  /** richtig sortierte Pakete insgesamt */
  sent: number;
  /** Fehler und richtig Sortiertes in dieser bzw. der letzten Schicht */
  bad: number;
  good: number;
  ups: Partial<Record<PostUp, number>>;
  shields: number;
  stops: number;
  frozen: number;
  faults: PostFault[];
}
export function newPostRun(set: PostSet): PostRun {
  return {
    set, tick: 0, acts: 0, phase: "break", won: false, shift: 0, n: 0, next: 0, items: [], lives: POST_LIVES, score: 0, combo: 0, best: 0, sent: 0, bad: 0, good: 0,
    ups: {}, shields: 0, stops: 1, frozen: 0, faults: [],
  };
}
export const postCount = (shift: number): number => Math.min(30, 12 + shift * 2);

const PACE: Record<PostLevel, [number, number]> = { easy: [3.4, 0.05], medium: [2.7, 0.06], hard: [2.3, 0.07] };
/** Manche Aufgaben brauchen mehr Kopfrechnen */
const THINK: Record<string, number> = { nets: 1, ports: 1, ranges: 1.1, both: 1.2, private: 1.2, split: 1.35, half: 1.5, route: 1.5 };
/** Schritte zwischen zwei Paketen */
export function postEvery(r: PostRun): number {
  const [start, faster] = PACE[r.set.level];
  const s = Math.max(0.6, start / (1 + r.shift * faster)) * THINK[postKind(postPlan(r.set, r.shift))] * (1 + postUp(r, "brake") * 0.08);
  return Math.round(s * POST_HZ);
}
/** Schritte bis zum Ende des Bands. Nie mehr als sechs Pakete zugleich, dann überdeckt sich nichts. */
export const postLife = (r: PostRun): number => postEvery(r) * 5;
export const postMult = (r: PostRun): number => Math.min(3 + postUp(r, "streak"), 1 + Math.floor(r.combo / 5));

/** Was gerade passiert ist, für Klang und Bild */
export type PostEvent =
  | { t: "right"; n: number; gate: number; points: number }
  | { t: "wrong"; n: number; gate: number; answer: number }
  | { t: "missed"; n: number; answer: number }
  | { t: "robot"; n: number; gate: number }
  | { t: "shift" }
  | { t: "over" };
type On = (e: PostEvent) => void;

const isExpress = (r: PostRun, n: number) => r.shift >= 2 && arcadeRandom(r.set.seed + r.shift * 49_979_687 + n * 67_867_967)(100) < 10 + postUp(r, "tips") * 6;
function complain(r: PostRun, fault: PostFault, on?: On) {
  r.bad++;
  r.combo = 0;
  r.faults.push(fault);
  if (r.faults.length > 10) r.faults.shift();
  if (r.shields > 0) r.shields--;
  else if (--r.lives <= 0) {
    r.phase = "over";
    on?.({ t: "over" });
  }
}
function closeShift(r: PostRun, on?: On) {
  if (r.phase !== "run" || r.n < postCount(r.shift) || r.items.length) return;
  if (!r.bad) r.score += 50 + r.shift * 10;
  r.shift++;
  r.frozen = 0;
  if (r.set.shifts && r.shift >= r.set.shifts) {
    r.score += r.lives * 100;
    r.phase = "over";
    r.won = true;
    on?.({ t: "over" });
  } else {
    r.phase = "break";
    on?.({ t: "shift" });
  }
}
/** Ein Schritt. In der Pause zwischen zwei Schichten steht die Zeit. */
export function stepPost(r: PostRun, on?: On): void {
  if (r.phase !== "run") return;
  r.tick++;
  if (r.frozen > 0) {
    r.frozen--;
    return;
  }
  if (r.n < postCount(r.shift) && --r.next <= 0) {
    const robot = postUp(r, "robot");
    const express = isExpress(r, r.n);
    const life = postLife(r);
    r.items.push({ n: r.n, at: 0, life: express ? Math.round(life * 0.6) : life, express, robot: robot > 0 && r.n % postRobotEvery(robot) === 3 });
    r.n++;
    r.next = postEvery(r);
  }
  for (const it of [...r.items]) {
    it.at++;
    if (it.robot && it.at * 4 >= it.life) {
      r.items = r.items.filter((x) => x !== it);
      r.score += 5;
      r.good++;
      r.sent++;
      on?.({ t: "robot", n: it.n, gate: answerOf(r, it.n) });
    } else if (it.at >= it.life) {
      r.items = r.items.filter((x) => x !== it);
      on?.({ t: "missed", n: it.n, answer: on ? answerOf(r, it.n) : -1 });
      complain(r, { s: r.shift, n: it.n, g: -1 }, on);
      if (r.phase !== "run") return;
    }
  }
  closeShift(r, on);
}
const answerOf = (r: PostRun, n: number) => {
  const gates = postGates(r.set, r.shift);
  return postAnswer(gates, postPacket(r.set, r.shift, n, gates));
};

/** Handgriff: g = Paket a in Rohr b, s = Schicht beginnen mit Angebot a (-1 = keins), f = Not-Halt */
export type PostAct = [tick: number, kind: "g" | "s" | "f", a?: number, b?: number];
/** false = geht gerade nicht */
export function actPost(r: PostRun, [, kind, a = -1, b = -1]: PostAct, on?: On): boolean {
  if (kind === "s") {
    if (r.phase !== "break") return false;
    const offers = postOffers(r);
    if (offers.length ? !offers[a] : a !== -1) return false;
    const up = offers[a];
    if (up) r.ups[up] = postUp(r, up) + 1;
    if (up === "heart") r.lives++;
    if (up === "bonus") r.score += 100;
    Object.assign(r, { phase: "run", n: 0, next: Math.round(1.5 * POST_HZ), items: [], bad: 0, good: 0, shields: postUp(r, "shield"), stops: 1 + postUp(r, "stop"), frozen: 0 });
  } else if (kind === "f") {
    if (r.phase !== "run" || r.stops < 1 || r.frozen) return false;
    r.stops--;
    r.frozen = POST_STOP_TICKS;
  } else {
    const it = r.items.find((x) => x.n === a);
    const gates = postGates(r.set, r.shift);
    if (r.phase !== "run" || !it || !gates[b]) return false;
    r.items = r.items.filter((x) => x !== it);
    const answer = postAnswer(gates, postPacket(r.set, r.shift, it.n, gates));
    if (answer === b) {
      r.combo++;
      r.best = Math.max(r.best, r.combo);
      r.good++;
      r.sent++;
      const points = (10 + Math.round(10 * (1 - it.at / it.life))) * postMult(r) * (it.express ? 2 + postUp(r, "tips") : 1);
      r.score += points;
      on?.({ t: "right", n: it.n, gate: b, points });
    } else {
      on?.({ t: "wrong", n: it.n, gate: b, answer });
      complain(r, { s: r.shift, n: it.n, g: b }, on);
    }
    closeShift(r, on);
  }
  r.acts++;
  return true;
}
/** Spielt Handgriffe nach und rechnet bis Schritt to weiter. false = passt nicht zusammen */
export function replayPost(r: PostRun, acts: PostAct[], to: number): boolean {
  if (!Number.isInteger(to) || to < r.tick || to - r.tick > POST_MAX_TICKS) return false;
  const run = (tick: number) => {
    while (r.tick < tick && r.phase === "run") stepPost(r);
    return r.tick === tick;
  };
  for (const a of acts) {
    if (!Array.isArray(a) || !Number.isInteger(a[0]) || a[0] < r.tick || a[0] > to || !["g", "s", "f"].includes(a[1])) return false;
    if (!run(a[0]) || !actPost(r, a)) return false;
  }
  return run(to);
}
