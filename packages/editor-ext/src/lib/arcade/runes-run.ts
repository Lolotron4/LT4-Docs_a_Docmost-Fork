// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Runenwerkstatt": alles zwischen den Räumen. Belohnungen, Türen, Händler und die Werkstatt.
// Angebote hängen nur vom Startwert, vom Raum und vom Platz ab: Um die Wette bekommen alle dieselben.
import { arcadeRandom } from "./blocks";
import { isRune, MAX_WANDS, newWand, REGION_ROOMS, RELIC_IDS, RELICS, RUNE_IDS, RUNE_TOP, runeLevel, runeOf, RUNES, runeUp, Wand, WAND_IDS, WANDS } from "./runes-data";
import { RuneRoomSetup, RuneWorld } from "./runes";

/** Was hinter einer Tür liegt */
export type RuneDoor = "rune" | "wand" | "relic" | "elite" | "shop" | "rest" | "boss";
export type RuneGift = { t: "rune"; r: string } | { t: "wand"; w: Wand } | { t: "relic"; r: string } | { t: "gold"; n: number } | { t: "heal"; n: number } | { t: "max"; n: number };
export interface RuneOffer {
  /** pick = eins davon nehmen, shop = kaufen, so viel man möchte */
  t: "pick" | "shop";
  gifts: RuneGift[];
  /** Preise beim Händler, null = verkauft */
  cost?: (number | null)[];
}
export interface RuneHero {
  hp: number;
  max: number;
  gold: number;
  wands: Wand[];
  bag: string[];
  relics: string[];
  offer: RuneOffer | null;
  /** Zahl der Handgriffe in der Werkstatt, zum Abgleich mit dem Browser */
  n: number;
}
export interface RuneRun {
  seed: number;
  level: string;
  /** Räume bis zum Sieg, 0 = endlos */
  rooms: number;
  /** geschaffte Räume */
  depth: number;
  heroes: RuneHero[];
  doors: RuneDoor[];
  /** Tür des laufenden Raums; null = in der Werkstatt */
  room: RuneDoor | null;
  kills: number;
  score: number;
  won: boolean;
  over: boolean;
}
export const RUNE_BAG = 24;
const ROOM_POINTS = 100;
/** Startausrüstung zur Auswahl: Stab und Runen */
export const RUNE_KITS: { wand: string; runes: string[]; bag: string[] }[] = [
  { wand: "birch", runes: ["spark", "power", "spark"], bag: ["bounce"] },
  { wand: "willow", runes: ["shards", "shards"], bag: ["frost"] },
  { wand: "oak", runes: ["fire", "ember"], bag: ["swift", "bubble"] },
];
const fresh = (): RuneHero => ({
  hp: 100, max: 100, gold: 0, wands: [], bag: [], relics: [], n: 0,
  offer: { t: "pick", gifts: RUNE_KITS.map((k) => ({ t: "wand", w: newWand(k.wand, 0, k.runes) })) },
});
export const newRuneRun = (seed: number, heroes: number, level: string, rooms: number): RuneRun => {
  const r: RuneRun = { seed, level, rooms, depth: 0, heroes: Array.from({ length: heroes }, fresh), doors: [], room: null, kills: 0, score: 0, won: false, over: false };
  r.doors = doorsOf(r);
  return r;
};
const chance = (r: RuneRun, salt: number) => arcadeRandom(r.seed + (r.depth + 1) * 15485863 + salt * 32452843);
type Rnd = (n: number) => number;

function doorsOf(r: RuneRun): RuneDoor[] {
  const next = r.depth + 1;
  if (next % REGION_ROOMS === 0) return ["boss"];
  if (next === 1) return ["rune", "relic"];
  const rnd = chance(r, 1);
  const pool: RuneDoor[] = ["rune", "rune", "rune", "wand", "wand", "relic", "relic", "elite"];
  // Vor dem Boss gibt es immer eine Pause zur Auswahl
  if (next % REGION_ROOMS === REGION_ROOMS - 1) pool.push("shop", "shop");
  const out: RuneDoor[] = next % REGION_ROOMS === REGION_ROOMS - 1 ? [rnd(2) ? "rest" : "shop"] : [];
  while (out.length < 3) {
    const d = pool[rnd(pool.length)];
    if (!out.includes(d)) out.push(d);
  }
  return out;
}
/** Kampf hinter dieser Tür? */
export const isFight = (d: RuneDoor | null) => !!d && d !== "shop" && d !== "rest";

/** Seltenheit würfeln: später und bei Elite öfter selten */
function rarity(rnd: Rnd, depth: number, good: number): number {
  const x = rnd(100) + Math.min(30, depth * 2) + good;
  return x > 100 ? 2 : x > 62 ? 1 : 0;
}
function someRune(rnd: Rnd, depth: number, good: number): string {
  const rare = rarity(rnd, depth, good);
  const list = RUNE_IDS.filter((id) => RUNES[id].rare === rare);
  const id = list[rnd(list.length)];
  return rnd(100) < 6 + depth + good / 3 ? id + 2 : id;
}
function someWand(rnd: Rnd, depth: number, good: number): Wand {
  const rare = rarity(rnd, depth, good + 12);
  const list = WAND_IDS.filter((id) => WANDS[id].rare === rare);
  const x = rnd(100) + depth * 3 + good;
  return newWand(list[rnd(list.length)], x > 110 ? 2 : x > 60 ? 1 : 0);
}
function someRelic(rnd: Rnd, depth: number, good: number, not: string[]): string | null {
  const left = RELIC_IDS.filter((id) => !not.includes(id));
  if (!left.length) return null;
  const rare = rarity(rnd, depth, good);
  const list = left.filter((id) => RELICS[id].rare === rare);
  const from = list.length ? list : left;
  return from[rnd(from.length)];
}
function giftsOf(r: RuneRun, h: RuneHero, seat: number, door: RuneDoor): RuneGift[] {
  const rnd = chance(r, 7 + seat * 13);
  const good = door === "elite" ? 34 : door === "boss" ? 60 : 0;
  const out: RuneGift[] = [];
  const seen: string[] = [];
  const add = (g: RuneGift, key: string) => {
    if (seen.includes(key)) return;
    seen.push(key);
    out.push(g);
  };
  const relic = () => {
    const id = someRelic(rnd, r.depth, good, [...h.relics, ...seen]);
    if (id) add({ t: "relic", r: id }, id);
    else add({ t: "max", n: 15 }, "max");
  };
  for (let k = 0; k < 30 && out.length < 3; k++) {
    const kind = door === "elite" ? (["rune", "rune", "relic"] as const)[out.length] : door === "boss" ? (["relic", "wand", "rune"] as const)[out.length] : door;
    if (kind === "wand") {
      const w = someWand(rnd, r.depth, good);
      add({ t: "wand", w }, "w" + w.k);
    } else if (kind === "relic") relic();
    else {
      const id = someRune(rnd, r.depth, good);
      add({ t: "rune", r: id }, runeOf(id));
    }
  }
  return out;
}
const PRICE = { rune: [18, 30, 46], wand: [45, 70, 105], relic: [48, 66, 90] };
function shopOf(r: RuneRun, h: RuneHero, seat: number): RuneOffer {
  const rnd = chance(r, 11 + seat * 13);
  const gifts: RuneGift[] = [];
  const cost: number[] = [];
  const seen: string[] = [];
  while (gifts.length < 4) {
    const id = someRune(rnd, r.depth, 10);
    if (seen.includes(runeOf(id))) continue;
    seen.push(runeOf(id));
    gifts.push({ t: "rune", r: id });
    cost.push(PRICE.rune[RUNES[runeOf(id)].rare] + (runeLevel(id) - 1) * 16);
  }
  const w = someWand(rnd, r.depth, 10);
  gifts.push({ t: "wand", w });
  cost.push(PRICE.wand[WANDS[w.k].rare] + w.g * 15);
  const relic = someRelic(rnd, r.depth, 10, h.relics);
  if (relic) {
    gifts.push({ t: "relic", r: relic });
    cost.push(PRICE.relic[RELICS[relic].rare]);
  }
  gifts.push({ t: "heal", n: 40 });
  cost.push(25);
  return { t: "shop", gifts, cost };
}

/** Aufbau des laufenden Raums */
export const runeSetup = (r: RuneRun, gone: boolean[] = []): RuneRoomSetup => ({
  seed: r.seed, depth: r.depth + 1, level: r.level, kind: r.room === "boss" ? "boss" : r.room === "elite" ? "elite" : "fight",
  mages: r.heroes.map((h, i) => ({ hp: h.hp, max: h.max, wands: h.wands, relics: h.relics, ...(gone[i] ? { gone: true } : {}) })),
});
/** Tür nehmen. Händler und Rast sind gleich erledigt. */
export function enterDoor(r: RuneRun, i: number) {
  r.room = r.doors[i];
  if (!isFight(r.room)) finishRoom(r, null);
}
/** Raum ist vorbei: Leben, Gold und Belohnungen eintragen. w = null bei Händler und Rast */
export function finishRoom(r: RuneRun, w: RuneWorld | null) {
  const door = r.room!;
  if (w) {
    r.kills += w.kills;
    r.score += w.kills * 5;
    if (w.over !== 1) {
      r.over = true;
      r.heroes.forEach((h, i) => (h.hp = w.mages[i].hp));
      return;
    }
    // Wer schnell ist, bekommt mehr
    r.score += Math.max(0, 60 - Math.floor(w.tick / 30));
  }
  r.depth++;
  r.score += ROOM_POINTS + (door === "boss" ? 250 : door === "elite" ? 60 : 0);
  r.heroes.forEach((h, i) => {
    if (w) {
      const m = w.mages[i];
      h.hp = m.down && !m.gone ? Math.round(h.max * 0.3) : m.hp;
      h.gold += Math.round((w.gold + 6) * (h.relics.includes("purse") ? 1.4 : 1));
      if (h.relics.includes("moss")) h.hp = Math.min(h.max, h.hp + 7);
      if (door === "boss") h.hp = Math.min(h.max, h.hp + Math.round(h.max * 0.5));
    }
    h.offer = door === "shop" ? shopOf(r, h, i) : door === "rest" ? { t: "pick", gifts: [{ t: "heal", n: Math.round(h.max * 0.5) }, { t: "max", n: 15 }] } : { t: "pick", gifts: giftsOf(r, h, i, door) };
  });
  r.room = null;
  if (r.rooms && r.depth >= r.rooms) {
    r.won = r.over = true;
    r.score += 500 + r.heroes.reduce((n, h) => n + Math.round(h.hp), 0);
    r.heroes.forEach((h) => (h.offer = null));
  } else r.doors = doorsOf(r);
}

/** Gold, wenn man nichts von den Belohnungen nimmt */
export const RUNE_SKIP = 15;
function take(h: RuneHero, g: RuneGift): boolean {
  switch (g.t) {
    case "rune":
      if (h.bag.length >= RUNE_BAG) return false;
      h.bag.push(g.r);
      return true;
    case "wand":
      if (h.wands.length >= MAX_WANDS) return false;
      h.wands.push({ ...g.w, s: [...g.w.s] });
      return true;
    case "relic":
      h.relics.push(g.r);
      if (g.r === "heart") {
        h.max += 30;
        h.hp += 30;
      }
      return true;
    case "gold":
      h.gold += g.n;
      return true;
    case "heal":
      h.hp = Math.min(h.max, h.hp + g.n);
      return true;
    case "max":
      h.max += g.n;
      h.hp += g.n;
      return true;
  }
}
/**
 * Handgriffe in der Werkstatt. false = nicht möglich.
 *   pick/buy  Belohnung nehmen (-1 = Gold statt Belohnung) oder etwas kaufen
 *   lay       Runen neu verteilen: Fassungen aller Stäbe und Beutel, dieselben Runen wie vorher
 *   merge     zwei gleiche Runen aus dem Beutel verschmelzen
 *   sell      Rune aus dem Beutel verkaufen, drop = Stab ablegen (seine Runen kommen in den Beutel)
 */
export function forge(r: RuneRun, seat: number, m: any): boolean {
  if (!hand(r, seat, m)) return false;
  r.heroes[seat].n++;
  return true;
}
function hand(r: RuneRun, seat: number, m: any): boolean {
  const h = r.heroes[seat];
  if (r.over || r.room || !h) return false;
  const o = h.offer;
  switch (m?.t) {
    case "pick": {
      if (o?.t !== "pick") return false;
      // Einen Stab braucht man, darum lässt sich die erste Auswahl nicht überspringen
      if (m.i === -1) {
        if (!h.wands.length) return false;
        h.gold += RUNE_SKIP;
        h.offer = null;
        return true;
      }
      const g = Number.isInteger(m.i) ? o.gifts[m.i] : undefined;
      if (!g || !take(h, g)) return false;
      if (!r.depth && h.wands.length === 1 && !h.bag.length) h.bag.push(...RUNE_KITS[m.i].bag);
      h.offer = null;
      return true;
    }
    case "buy": {
      const price = o?.t === "shop" && Number.isInteger(m.i) ? o.cost![m.i] : null;
      if (typeof price !== "number" || h.gold < price || !take(h, o!.gifts[m.i])) return false;
      h.gold -= price;
      o!.cost![m.i] = null;
      return true;
    }
    case "lay": {
      const { wands, bag } = m;
      if (!Array.isArray(wands) || !Array.isArray(bag) || wands.length !== h.wands.length || bag.length > RUNE_BAG + 40) return false;
      if (!wands.every((s, i) => Array.isArray(s) && s.length === h.wands[i].s.length && s.every((x) => x === null || isRune(x))) || !bag.every(isRune)) return false;
      const sorted = (list: (string | null)[]) => list.filter(Boolean).sort().join();
      if (sorted([...wands.flat(), ...bag]) !== sorted([...h.wands.flatMap((w) => w.s), ...h.bag])) return false;
      h.wands.forEach((w, i) => (w.s = [...wands[i]]));
      h.bag = [...bag];
      return true;
    }
    case "merge": {
      const at = h.bag.indexOf(m.r);
      const other = h.bag.indexOf(m.r, at + 1);
      if (at < 0 || other < 0 || runeLevel(m.r) >= RUNE_TOP) return false;
      h.bag.splice(other, 1);
      h.bag[at] = runeUp(m.r);
      return true;
    }
    case "sell": {
      const at = h.bag.indexOf(m.r);
      if (at < 0) return false;
      h.bag.splice(at, 1);
      h.gold += sellPrice(m.r);
      return true;
    }
    case "drop": {
      if (!Number.isInteger(m.i) || !h.wands[m.i] || h.wands.length < 2) return false;
      const [w] = h.wands.splice(m.i, 1);
      h.bag.push(...w.s.filter((x): x is string => !!x));
      h.gold += 12;
      return true;
    }
  }
  return false;
}
export const sellPrice = (r: string) => 5 + RUNES[runeOf(r)].rare * 4 + (runeLevel(r) - 1) * 7;
/** Bereit für die nächste Tür: Belohnung entschieden und mindestens ein Stab, der etwas verschießt */
export const canLeave = (h: RuneHero) => h.offer?.t !== "pick" && h.wands.some((w) => w.s.some((x) => x && RUNES[runeOf(x)].kind === "shot"));
