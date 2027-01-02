// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Musterwerk": Simulation der Fabrik.
//
// Zehn Schritte pro Sekunde, nur ganze Zahlen: Browser und Server kommen darum bei gleichen Befehlen zum selben
// Stand. Der Browser rechnet voraus und schickt Befehle mit ihrer Schrittnummer, der Server rechnet nach und
// schickt seinen Stand zurück. Jedes Feld fasst eine Fliese; gerechnet wird vom Ende der Bänder nach vorn, damit
// eine volle Schlange im selben Schritt nachrückt.
import { arcadeRandom } from "./blocks";
import {
  PW, PW_BELT_SPEED, PW_CUT, PW_GROUND, PW_KINDS, PW_MAX, PW_MOVE_PRICE, PW_OLD_TECH, PW_ORDERS, PW_PAINT, PW_SPEED, PW_TECH, PW_UPGRADES, PW_WORK, pwDye, pwHallSize, pwHasSetting, pwIsPaint, PwKind, pwMirror, pwMix, pwOrder, pwPress,
  pwRotate, pwRowMax, pwSaw, pwSettingOk, pwTunnelMax, pwUnlocked, pwUpgradeCost, pwUpgradeFrom,
} from "./patterns-data";

export const PW_HZ = 10;
export const PW_SIZE = 120;
const N = PW_SIZE * PW_SIZE;
/** Größte Halle; auf neuen Karten bleibt so viel Platz und ein Rand für Bänder frei von Vorkommen */
const HALL_MAX = 15;
/** Richtungen 0 rechts, 1 unten, 2 links, 3 oben */
export const PW_DX = [1, 0, -1, 0];
export const PW_DY = [0, 1, 0, -1];
/** Länge eines Feldes in Bandschritten */
export const PW_LEN = 100;

export type PwPlaced = [number, number, number, number?];
export type PwCommand =
  /** Bauen: [Feld, Gebäude, Richtung, Einstellung] */
  | ["b", number, PwPlaced[]]
  /** Abreißen */
  | ["d", number, number[]]
  /** Ausbauen */
  | ["u", number, number]
  /** Sortierer (0 = lernt das nächste Muster), Säge oder Drehtisch einstellen */
  | ["f", number, number, number]
  /** Halle verschieben: neue Mitte */
  | ["m", number, number];
/** So viele Felder darf ein Befehl höchstens ändern */
export const PW_BATCH = 500;

export interface PwSave {
  seed: number;
  /** Fassung der Karte; fehlt bei Spielständen von vor der wachsenden Halle */
  map?: number;
  /** Mitte der Halle; fehlt, solange sie in der Mitte der Karte steht */
  home?: number;
  t: number;
  /** Ende nach so vielen Aufträgen bzw. Schritten, 0 = ohne */
  goal: number;
  limit: number;
  lvl: number[];
  order: number;
  have: number;
  coins: number;
  sold: number;
  earned: number;
  /** Gebäude, gepackt */
  b: string;
}
export interface PwWorld extends Omit<PwSave, "b"> {
  ground: Uint8Array;
  kind: Uint8Array;
  dir: Uint8Array;
  /** Eingang (a, b) und Ausgang (c, d); bei Sortierer, Säge und Drehtisch ist b die Einstellung, bei der Kreuzung d der Weg von b */
  a: Int32Array;
  b: Int32Array;
  c: Int32Array;
  d: Int32Array;
  /** Fortschritt */
  w: Int32Array;
  /** Band: Richtung, aus der die Fliese kam; Verteiler: nächster Ausgang; Kreuzung: Richtungen von a und b */
  f: Uint8Array;
  count: number;
  /** Gegenstück jedes Tunneleingangs, -1 = keins; gilt zusammen mit list */
  link: Int32Array;
  /** Rechenreihenfolge, null = nach einem Umbau neu bestimmen */
  list: number[] | null;
}

// ------------------------------------------------------------------ Karte
type HallPlace = Pick<PwWorld, "lvl" | "home">;
/** Linke obere Ecke und Kantenlänge der Halle. Sie wächst abwechselnd nach links oben und rechts unten und bleibt immer ganz auf der Karte */
export function pwHallBox(w: HallPlace, home = w.home ?? N / 2 + PW_SIZE / 2): { x: number; y: number; size: number } {
  const size = pwHallSize(w.lvl[PW_TECH.hall]);
  const from = (mid: number) => Math.max(0, Math.min(PW_SIZE - size, mid - (size >> 1)));
  return { x: from(home % PW_SIZE), y: from(Math.floor(home / PW_SIZE)), size };
}
export function pwHall(w: HallPlace, cell: number, home?: number) {
  const box = pwHallBox(w, home);
  const x = (cell % PW_SIZE) - box.x;
  const y = Math.floor(cell / PW_SIZE) - box.y;
  return x >= 0 && y >= 0 && x < box.size && y < box.size;
}
/** Ob die Halle mit dieser Mitte woanders stünde als jetzt */
export function pwHallMoves(w: HallPlace, home: number) {
  const [now, then] = [pwHallBox(w), pwHallBox(w, home)];
  return now.x !== then.x || now.y !== then.y;
}
/** Nachbarfeld in Richtung d, -1 = Rand */
export function pwNext(cell: number, d: number) {
  const x = (cell % PW_SIZE) + PW_DX[d];
  const y = Math.floor(cell / PW_SIZE) + PW_DY[d];
  return x < 0 || y < 0 || x >= PW_SIZE || y >= PW_SIZE ? -1 : y * PW_SIZE + x;
}
const maps = new Map<string, Uint8Array>();
/** Vorkommen: alles Nötige nah an der Halle, weiter draußen größere Felder */
export function pwGround(seed: number, map = 0): Uint8Array {
  const key = `${seed}:${map}`;
  const known = maps.get(key);
  if (known) return known;
  const pick = arcadeRandom(seed + 17);
  const ground = new Uint8Array(N);
  const spots: [number, number, number][] = [];
  const mid = PW_SIZE / 2;
  const keep = map ? (HALL_MAX >> 1) + 3 : 0;
  const put = (what: number, near: number, far: number, r: number) => {
    for (let k = 0; k < 400; k++) {
      const x = r + 2 + pick(PW_SIZE - 2 * r - 4);
      const y = r + 2 + pick(PW_SIZE - 2 * r - 4);
      const dist = (x - mid) ** 2 + (y - mid) ** 2;
      if (dist < near * near || dist > far * far) continue;
      if (keep && Math.max(Math.abs(x - mid), Math.abs(y - mid)) < keep + r) continue;
      if (spots.some(([sx, sy, sr]) => (sx - x) ** 2 + (sy - y) ** 2 < (sr + r + 3) ** 2)) continue;
      spots.push([x, y, r]);
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const edge = dx * dx + dy * dy - r * r;
        if (edge < 0 || (edge <= r && pick(2))) ground[(y + dy) * PW_SIZE + x + dx] = what;
      }
      return;
    }
  };
  const more = map ? 3 : 0;
  put(1, 9 + more, 12 + more, 2);
  put(1, 10 + more, 16 + more, 3);
  for (const paint of [4, 5, 6]) put(paint, 12 + more, 20 + more, 2);
  put(2, 14 + more, 22 + more, 2);
  put(3, 18 + more, 27 + more, 2);
  for (let k = 0; k < 34; k++) put(1 + ((k * 5 + pick(2)) % 6), 24, 80, 3 + pick(2));
  if (maps.size > 40) maps.delete(maps.keys().next().value!);
  maps.set(key, ground);
  return ground;
}

// ------------------------------------------------------------ Laden, Speichern
export const newPwSave = (seed: number, goal = 0, limit = 0): PwSave => ({ seed, map: 1, t: 0, goal, limit, lvl: PW_UPGRADES.map(() => 0), order: 0, have: 0, coins: 0, sold: 0, earned: 0, b: "" });

export function pwLoad(s: PwSave): PwWorld {
  const { b, ...rest } = s;
  const ints = () => new Int32Array(N);
  const bytes = () => new Uint8Array(N);
  const w: PwWorld = { ...rest, lvl: s.lvl.length < PW_UPGRADES.length ? [...s.lvl.slice(0, 4), ...PW_OLD_TECH] : [...s.lvl], ground: pwGround(s.seed, s.map), kind: bytes(), dir: bytes(), a: ints(), b: ints(), c: ints(), d: ints(), w: ints(), f: bytes(), count: 0, link: ints(), list: null };
  let cell = 0;
  if (b) for (const part of b.split(";")) {
    const x = part.split(",").map((n) => parseInt(n, 36) || 0);
    cell += x[0];
    w.kind[cell] = x[1] >> 2;
    w.dir[cell] = x[1] & 3;
    [w.w, w.a, w.f, w.c, w.b, w.d].forEach((list, i) => (list[cell] = x[i + 2] ?? 0));
    w.count++;
  }
  return w;
}
export function pwSave(w: PwWorld): PwSave {
  const out: string[] = [];
  let last = 0;
  for (let i = 0; i < N; i++) {
    if (!w.kind[i]) continue;
    const x = [i - last, w.kind[i] * 4 + w.dir[i], w.w[i], w.a[i], w.f[i], w.c[i], w.b[i], w.d[i]];
    while (!x[x.length - 1]) x.pop();
    out.push(x.map((n) => (n ? n.toString(36) : "")).join(","));
    last = i;
  }
  const { seed, map, home, t, goal, limit, lvl, order, have, coins, sold, earned } = w;
  return { seed, ...(map ? { map } : {}), ...(home === undefined ? {} : { home }), t, goal, limit, lvl: [...lvl], order, have, coins, sold, earned, b: out.join(";") };
}

// ----------------------------------------------------------------- Befehle
/** Gebäude, die gerade zur Auswahl stehen; der Tunnelausgang gehört zum Tunnel */
export const pwAvailable = (w: Pick<PwWorld, "lvl" | "order">): PwKind[] => [...pwUnlocked(w.order), ...(w.lvl[PW_TECH.tunnel] ? (["tunnel"] as const) : [])];
export function pwCanBuild(w: PwWorld, cell: number, kind: number): boolean {
  const name = PW_KINDS[kind - 1];
  if (!name || !(cell >= 0 && cell < N) || pwHall(w, cell) || !pwAvailable(w).includes(name === "exit" ? "tunnel" : name)) return false;
  return kind !== PW.miner || w.ground[cell] > 0;
}
function clear(w: PwWorld, cell: number) {
  if (w.kind[cell]) w.count--;
  for (const list of [w.kind, w.dir, w.a, w.b, w.c, w.d, w.w, w.f]) list[cell] = 0;
}
/** Reißt ab, was unter der Halle steht; Bänder zu ihr enden danach einfach davor */
function clearHall(w: PwWorld) {
  for (let cell = 0; cell < N; cell++) if (w.kind[cell] && pwHall(w, cell)) clear(w, cell);
  w.list = null;
}
/** Führt den Befehl aus, soweit er gerade möglich ist */
export function pwApply(w: PwWorld, x: PwCommand) {
  if (x[0] === "u") {
    const cost = pwUpgradeCost(x[2], w.lvl[x[2]]);
    if (cost === null || w.coins < cost || w.order < pwUpgradeFrom(x[2])) return;
    w.coins -= cost;
    w.lvl[x[2]]++;
    if (x[2] === PW_TECH.hall) clearHall(w);
    w.list = null;
  } else if (x[0] === "m") {
    if (w.coins < PW_MOVE_PRICE || !pwHallMoves(w, x[2])) return;
    w.coins -= PW_MOVE_PRICE;
    w.home = x[2];
    clearHall(w);
  } else if (x[0] === "f") {
    if (pwSettingOk(w.lvl, w.kind[x[2]], x[3])) w.b[x[2]] = x[3];
  } else if (x[0] === "d") {
    for (const cell of x[2]) clear(w, cell);
    w.list = null;
  } else {
    for (const [cell, kind, dir, wish] of x[2]) {
      // Ohne Angabe behält ein Gebäude beim Drehen seine Einstellung
      const old = w.kind[cell] === kind && pwHasSetting(kind) ? w.b[cell] : 0;
      const setting = wish !== undefined && pwSettingOk(w.lvl, kind, wish) ? wish : old;
      if (!pwCanBuild(w, cell, kind) || (w.kind[cell] === kind && w.dir[cell] === dir && setting === old) || (!w.kind[cell] && w.count >= PW_MAX)) continue;
      // Ein Band nur zu drehen, wirft die Fliese darauf nicht weg
      if (kind === PW.belt && w.kind[cell] === kind) {
        w.dir[cell] = dir;
        w.w[cell] = Math.min(w.w[cell], PW_LEN / 2);
        continue;
      }
      clear(w, cell);
      w.kind[cell] = kind;
      w.dir[cell] = dir;
      w.b[cell] = setting;
      w.count++;
    }
    w.list = null;
  }
}
const int = (n: unknown, max: number) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < max;
/** Prüft Befehle aus dem Netz auf ihre Form */
export function pwValid(x: unknown): x is PwCommand {
  if (!Array.isArray(x) || !int(x[1], 2 ** 40)) return false;
  if (x[0] === "u") return int(x[2], PW_UPGRADES.length);
  if (x[0] === "m") return int(x[2], N);
  if (x[0] === "f") return int(x[2], N) && int(x[3], PW_PAINT + 8);
  if (!Array.isArray(x[2]) || !x[2].length || x[2].length > PW_BATCH) return false;
  if (x[0] === "d") return x[2].every((c) => int(c, N));
  return x[0] === "b" && x[2].every((b) => Array.isArray(b) && (b.length === 3 || (b.length === 4 && int(b[3], PW_PAINT + 8))) && int(b[0], N) && int(b[1], PW_KINDS.length + 1) && b[1] > 0 && int(b[2], 4));
}

// -------------------------------------------------------------- Simulation
/** Richtungen, in die ein Gebäude abgibt */
export function pwOutputs(kind: number, dir: number): number[] {
  // Ein Tunneleingang gibt an seinen Ausgang ab, nicht an das Feld davor
  if (kind === PW.trash || kind === PW.tunnel) return [];
  if (kind === PW.saw || kind === PW.sorter) return [dir, (dir + 3) % 4];
  if (kind === PW.splitter) return [(dir + 3) % 4, dir, (dir + 1) % 4];
  if (kind === PW.cross) return [0, 1, 2, 3];
  return [dir];
}
/** Gegenstück eines Tunneleingangs oder -ausgangs, -1 = keins in Reichweite. Ein gleicher Eingang dazwischen gehört zum nächsten Tunnel */
export function pwTunnelEnd(w: PwWorld, cell: number): number {
  const kind = w.kind[cell];
  if (kind !== PW.tunnel && kind !== PW.exit) return -1;
  const dir = w.dir[cell];
  let at = cell;
  for (let k = pwTunnelMax(w.lvl[PW_TECH.tunnel]) + 1; k > 0; k--) {
    at = pwNext(at, kind === PW.tunnel ? dir : (dir + 2) % 4);
    if (at < 0) return -1;
    if (w.dir[at] !== dir) continue;
    if (w.kind[at] === kind) return -1;
    if (w.kind[at] === PW.tunnel || w.kind[at] === PW.exit) return at;
  }
  return -1;
}
/** Wievielter Förderer von vorn: 1 = gibt selbst auf ein Band oder eine Maschine ab */
export function pwRowPlace(w: PwWorld, cell: number): number {
  let n = 1;
  for (let at = cell; n < 9; n++) {
    const next = pwNext(at, w.dir[at]);
    if (next < 0 || w.kind[next] !== PW.miner || w.dir[next] === (w.dir[at] + 2) % 4) break;
    at = next;
  }
  return n;
}
function sortList(w: PwWorld): number[] {
  for (let i = 0; i < N; i++) if (w.kind[i] === PW.tunnel) w.link[i] = pwTunnelEnd(w, i);
  const state = new Uint8Array(N);
  const out: number[] = [];
  for (let start = 0; start < N; start++) {
    if (!w.kind[start] || state[start]) continue;
    const stack = [start];
    while (stack.length) {
      const cell = stack[stack.length - 1];
      if (state[cell]) {
        stack.pop();
        if (state[cell] === 1) {
          state[cell] = 2;
          out.push(cell);
        }
        continue;
      }
      state[cell] = 1;
      if (w.kind[cell] === PW.tunnel && w.link[cell] >= 0 && !state[w.link[cell]]) stack.push(w.link[cell]);
      for (const d of pwOutputs(w.kind[cell], w.dir[cell])) {
        const next = pwNext(cell, d);
        if (next >= 0 && w.kind[next] && !state[next]) stack.push(next);
      }
    }
  }
  return out;
}

function deliver(w: PwWorld, item: number) {
  if (pwIsPaint(item)) return;
  w.sold++;
  const now = pwOrder(w.seed, w.order);
  let price = 1;
  if (item === now.pattern) price = now.price;
  // Frühere Aufträge bleiben im Katalog und bringen weiter ihren Preis; die letzten zufälligen zehn auch
  else for (let i = w.order - 1; i >= 0; i = i === Math.max(PW_ORDERS.length, w.order - 10) ? PW_ORDERS.length - 1 : i - 1) {
    const old = pwOrder(w.seed, i);
    if (old.pattern !== item) continue;
    price = old.price;
    break;
  }
  w.coins += price;
  w.earned += price;
  if (item === now.pattern && ++w.have >= now.need) {
    w.order++;
    w.have = 0;
  }
}

/** Gibt item in Richtung d an das Nachbarfeld ab; extra = Weg über die Kante hinaus */
function give(w: PwWorld, from: number, d: number, item: number, extra = 0): boolean {
  const to = pwNext(from, d);
  if (to < 0) return false;
  if (pwHall(w, to)) {
    deliver(w, item);
    return true;
  }
  const kind = w.kind[to];
  /** 0 = von hinten, 1 = von links, 3 = von rechts, 2 = von vorn */
  const side = (d - w.dir[to] + 4) % 4;
  if (!kind) return false;
  if (kind === PW.trash) return true;
  if (kind === PW.cross) {
    const [list, way, shift] = d % 2 ? [w.b, w.d, 2] : [w.a, w.w, 0];
    if (list[to]) return false;
    list[to] = item;
    way[to] = extra;
    w.f[to] = (w.f[to] & ~(3 << shift)) | (d << shift);
    return true;
  }
  if (side === 2) return false;
  // Förderer hintereinander: Der vordere reicht weiter, was von hinten oder von der Seite kommt
  if (kind === PW.miner) {
    if (w.c[to] || (w.kind[from] === PW.miner && pwRowPlace(w, from) > pwRowMax(w.lvl[PW_TECH.row]))) return false;
    w.c[to] = item;
    return true;
  }
  if (kind === PW.exit) return false;
  if (kind === PW.belt || (kind === PW.tunnel && !side)) {
    if (w.a[to]) return false;
    w.a[to] = item;
    w.w[to] = extra;
    w.f[to] = d;
    return true;
  }
  if (kind === PW.tunnel) return false;
  const paint = pwIsPaint(item);
  let slot = w.a;
  if (kind === PW.painter) slot = paint ? w.b : w.a;
  else if (kind === PW.mixer || kind === PW.press) {
    if (paint !== (kind === PW.mixer)) return false;
    slot = side ? w.b : w.a;
  } else if (side || (paint && kind !== PW.splitter && kind !== PW.sorter)) return false;
  if (slot[to]) return false;
  slot[to] = item;
  if (kind === PW.splitter || kind === PW.sorter) w.w[to] = extra;
  return true;
}
/** Wie weit eine Fliese vorrücken darf, ohne auf die nächste aufzulaufen */
function room(w: PwWorld, cell: number, d: number) {
  const to = pwNext(cell, d);
  return to >= 0 && (w.kind[to] === PW.belt || w.kind[to] === PW.tunnel) && w.a[to] ? w.w[to] : PW_LEN;
}
function carry(w: PwWorld, cell: number, d: number, items: Int32Array, way: Int32Array, speed: number) {
  const at = way[cell] + speed;
  if (at >= PW_LEN && give(w, cell, d, items[cell], at - PW_LEN)) {
    items[cell] = 0;
    way[cell] = 0;
  } else way[cell] = Math.max(way[cell], Math.min(at, room(w, cell, d)));
}

export const pwSpeed = (w: Pick<PwWorld, "lvl">, kind: number) => PW_SPEED[w.lvl[kind === PW.miner ? 1 : kind === PW.painter || kind === PW.mixer ? 3 : 2]];

export function pwStep(w: PwWorld) {
  w.list ??= sortList(w);
  const belt = PW_BELT_SPEED[w.lvl[0]];
  for (const i of w.list) {
    const kind = w.kind[i];
    const dir = w.dir[i];
    if (kind === PW.belt || kind === PW.exit) {
      if (w.a[i]) carry(w, i, dir, w.a, w.w, belt);
      continue;
    }
    if (kind === PW.tunnel) {
      if (!w.a[i]) continue;
      const to = w.link[i];
      const way = w.w[i] + belt;
      if (way >= PW_LEN && to >= 0 && !w.a[to]) {
        // Unter der Erde geht es ohne Zeitverlust, so bleibt der Tunnel so schnell wie das Band
        w.a[to] = w.a[i];
        w.w[to] = way - PW_LEN;
        w.f[to] = dir;
        w.a[i] = w.w[i] = 0;
      } else w.w[i] = Math.max(w.w[i], Math.min(way, to >= 0 && w.a[to] ? w.w[to] : PW_LEN));
      continue;
    }
    if (kind === PW.trash) continue;
    if (kind === PW.cross) {
      if (w.a[i]) carry(w, i, w.f[i] & 3, w.a, w.w, belt);
      if (w.b[i]) carry(w, i, (w.f[i] >> 2) & 3, w.b, w.d, belt);
      continue;
    }
    if (kind === PW.splitter || kind === PW.sorter) {
      if (!w.a[i]) continue;
      w.w[i] = Math.min(PW_LEN, w.w[i] + belt);
      if (w.w[i] < PW_LEN) continue;
      if (kind === PW.sorter) {
        w.b[i] ||= w.a[i];
        if (give(w, i, w.a[i] === w.b[i] ? dir : (dir + 3) % 4, w.a[i])) w.a[i] = w.w[i] = 0;
        continue;
      }
      for (let k = 0; k < 3; k++) {
        const out = (w.f[i] + k) % 3;
        if (!give(w, i, (dir + 3 + out) % 4, w.a[i])) continue;
        w.f[i] = (out + 1) % 3;
        w.a[i] = w.w[i] = 0;
        break;
      }
      continue;
    }
    // Maschinen: erst abgeben, dann weiterarbeiten
    if (w.c[i] && give(w, i, dir, w.c[i])) w.c[i] = 0;
    if (w.d[i] && give(w, i, (dir + 3) % 4, w.d[i])) w.d[i] = 0;
    const two = kind === PW.press || kind === PW.painter || kind === PW.mixer;
    if (kind !== PW.miner && (!w.a[i] || (two && !w.b[i]))) continue;
    const need = PW_WORK[kind] * 100;
    w.w[i] = Math.min(need, w.w[i] + pwSpeed(w, kind));
    if (w.w[i] < need || w.c[i] || w.d[i]) continue;
    const a = w.a[i];
    if (kind === PW.miner) w.c[i] = PW_GROUND[w.ground[i]];
    else if (kind === PW.saw) [w.d[i], w.c[i]] = pwSaw(a, w.b[i] || PW_CUT);
    else if (kind === PW.turner) w.c[i] = pwRotate(a, w.b[i] || 2);
    else if (kind === PW.mirror) w.c[i] = pwMirror(a);
    else if (kind === PW.press) w.c[i] = pwPress(a, w.b[i]);
    else if (kind === PW.painter) w.c[i] = pwDye(a, w.b[i] - PW_PAINT);
    else w.c[i] = PW_PAINT + pwMix(a - PW_PAINT, w.b[i] - PW_PAINT);
    w.w[i] = 0;
    w.a[i] = 0;
    if (two) w.b[i] = 0;
  }
  w.t++;
}
export const pwOver = (w: Pick<PwWorld, "goal" | "order" | "limit" | "t">) => (w.goal > 0 && w.order >= w.goal) || (w.limit > 0 && w.t >= w.limit);

/** Rechnet bis Schritt to und führt dabei die Befehle zu ihrer Zeit aus; verspätete gelten sofort */
export function pwRun(w: PwWorld, commands: PwCommand[], to: number) {
  const until = (t: number) => {
    while (w.t < t && !pwOver(w)) pwStep(w);
  };
  for (const x of commands) {
    until(Math.min(x[1], to));
    if (!pwOver(w)) pwApply(w, x);
  }
  until(to);
}
