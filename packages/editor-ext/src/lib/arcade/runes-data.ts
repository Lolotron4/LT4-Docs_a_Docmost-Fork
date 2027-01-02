// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Runenwerkstatt": Runen, Stäbe, Relikte und Gegner mit ihren Werten, dazu das Übersetzen eines
// bestückten Stabs in Zauber. Zeiten in Schritten (30 je Sekunde), Tempo in Punkten je Schritt.

export type RuneKind = "shot" | "boost" | "link";
export interface RuneInfo {
  kind: RuneKind;
  /** 0 = häufig, 1 = selten, 2 = sehr selten */
  rare: 0 | 1 | 2;
  mana: number;
  /** nur Geschosse */
  dmg?: number;
  speed?: number;
  life?: number;
  size?: number;
  count?: number;
  /** Fächer zwischen mehreren Geschossen, in 1/256 Drehung */
  fan?: number;
  /** Explosionsradius am Ende */
  boom?: number;
  pierce?: number;
  bounce?: number;
  home?: number;
  burn?: number;
  slow?: number;
  venom?: number;
  chain?: number;
  knock?: number;
  /** zusätzliche Pause nach dem Zauber */
  wait?: number;
}
export const RUNES: Record<string, RuneInfo> = {
  // Geschosse
  spark: { kind: "shot", rare: 0, mana: 5, dmg: 9, speed: 17, life: 32, size: 6 },
  shards: { kind: "shot", rare: 0, mana: 8, dmg: 6, speed: 14, life: 24, size: 5, count: 3, fan: 9, slow: 30 },
  ember: { kind: "shot", rare: 0, mana: 13, dmg: 15, speed: 11, life: 40, size: 9, boom: 58, burn: 3, wait: 3 },
  bubble: { kind: "shot", rare: 0, mana: 8, dmg: 13, speed: 5, life: 75, size: 16, pierce: 1, wait: 1 },
  leaf: { kind: "shot", rare: 0, mana: 9, dmg: 10, speed: 13, life: 46, size: 9, pierce: 99 },
  swarm: { kind: "shot", rare: 1, mana: 12, dmg: 6, speed: 9, life: 70, size: 5, count: 4, fan: 26, home: 3 },
  boulder: { kind: "shot", rare: 1, mana: 18, dmg: 30, speed: 9, life: 70, size: 15, pierce: 3, bounce: 4, knock: 9, wait: 6 },
  bolt: { kind: "shot", rare: 1, mana: 13, dmg: 15, speed: 34, life: 18, size: 6, chain: 3, wait: 2 },
  trap: { kind: "shot", rare: 1, mana: 16, dmg: 44, speed: 0, life: 240, size: 13, boom: 82, wait: 4 },
  blades: { kind: "shot", rare: 1, mana: 14, dmg: 9, speed: 0, life: 110, size: 9, count: 2, pierce: 99, wait: 3 },
  beam: { kind: "shot", rare: 1, mana: 15, dmg: 20, speed: 0, life: 5, size: 9, pierce: 99, wait: 4 },
  star: { kind: "shot", rare: 2, mana: 26, dmg: 62, speed: 0, life: 24, size: 14, boom: 96, burn: 2, wait: 8 },
  sentry: { kind: "shot", rare: 2, mana: 24, dmg: 8, speed: 0, life: 260, size: 14, wait: 8 },
  vortex: { kind: "shot", rare: 2, mana: 28, dmg: 5, speed: 4, life: 80, size: 20, pierce: 99, wait: 8 },
  // Verstärker: wirken auf das nächste Geschoss
  power: { kind: "boost", rare: 0, mana: 4 },
  swift: { kind: "boost", rare: 0, mana: 1 },
  pierce: { kind: "boost", rare: 0, mana: 3 },
  bounce: { kind: "boost", rare: 0, mana: 2 },
  fire: { kind: "boost", rare: 0, mana: 4 },
  frost: { kind: "boost", rare: 0, mana: 3 },
  thrift: { kind: "boost", rare: 0, mana: -6 },
  venom: { kind: "boost", rare: 1, mana: 4 },
  storm: { kind: "boost", rare: 1, mana: 5 },
  seek: { kind: "boost", rare: 1, mana: 4 },
  giant: { kind: "boost", rare: 1, mana: 6 },
  twin: { kind: "boost", rare: 1, mana: 7 },
  luck: { kind: "boost", rare: 1, mana: 4 },
  split: { kind: "boost", rare: 2, mana: 7 },
  leech: { kind: "boost", rare: 2, mana: 8 },
  // Verbinder
  duo: { kind: "link", rare: 0, mana: 1 },
  trio: { kind: "link", rare: 1, mana: 2 },
  fuse: { kind: "link", rare: 1, mana: 3 },
  clock: { kind: "link", rare: 2, mana: 3 },
};
export const RUNE_IDS = Object.keys(RUNES);
export const RUNE_TOP = 3;
/** Runen stehen im Spielstand als "spark", "spark2" oder "spark3" */
export const runeOf = (r: string): string => r.replace(/\d$/, "");
export const runeLevel = (r: string): number => Number(/\d$/.exec(r)?.[0] ?? 1);
export const runeUp = (r: string): string => runeOf(r) + (runeLevel(r) + 1);
export const isRune = (r: unknown): r is string => typeof r === "string" && /^[a-z]+[23]?$/.test(r) && Object.hasOwn(RUNES, runeOf(r));

export interface WandInfo {
  rare: 0 | 1 | 2;
  slots: number;
  mana: number;
  /** Mana je Sekunde */
  regen: number;
  /** Pause zwischen zwei Zaubern und nach dem letzten */
  delay: number;
  reload: number;
  spread: number;
  dmg?: number;
  home?: number;
  pierce?: number;
  /** der erste Zauber jeder Runde kommt doppelt */
  echo?: boolean;
}
export const WANDS: Record<string, WandInfo> = {
  birch: { rare: 0, slots: 4, mana: 60, regen: 24, delay: 6, reload: 13, spread: 2 },
  willow: { rare: 0, slots: 3, mana: 48, regen: 30, delay: 3, reload: 7, spread: 5 },
  oak: { rare: 0, slots: 5, mana: 110, regen: 24, delay: 10, reload: 20, spread: 0, dmg: 1.25 },
  reed: { rare: 1, slots: 6, mana: 80, regen: 30, delay: 5, reload: 16, spread: 6, home: 2 },
  coral: { rare: 1, slots: 5, mana: 90, regen: 30, delay: 6, reload: 16, spread: 2, echo: true },
  glass: { rare: 1, slots: 4, mana: 50, regen: 34, delay: 6, reload: 11, spread: 0, dmg: 1.6 },
  brass: { rare: 1, slots: 7, mana: 100, regen: 34, delay: 3, reload: 26, spread: 3 },
  antler: { rare: 2, slots: 6, mana: 130, regen: 40, delay: 6, reload: 14, spread: 1, dmg: 1.2, pierce: 1 },
  comet: { rare: 2, slots: 8, mana: 160, regen: 46, delay: 5, reload: 18, spread: 1 },
};
export const WAND_IDS = Object.keys(WANDS);
export const MAX_WANDS = 3;

export interface Wand {
  k: string;
  /** Güte 0–2 */
  g: number;
  /** Runen in den Fassungen, null = leer */
  s: (string | null)[];
}
export const wandSlots = (k: string, g: number) => WANDS[k].slots + (g >= 2 ? 1 : 0);
export const newWand = (k: string, g = 0, runes: string[] = []): Wand => ({ k, g, s: Array.from({ length: wandSlots(k, g) }, (_, i) => runes[i] ?? null) });

/** Relikte wirken den ganzen Lauf lang; jedes gibt es nur einmal */
export const RELICS: Record<string, { rare: 0 | 1 | 2 }> = {
  heart: { rare: 0 }, boots: { rare: 0 }, spring: { rare: 0 }, flask: { rare: 0 }, lens: { rare: 0 }, purse: { rare: 0 }, moss: { rare: 0 }, thorns: { rare: 0 },
  cloak: { rare: 1 }, shell: { rare: 1 }, coal: { rare: 1 }, icicle: { rare: 1 }, prism: { rare: 1 }, hourglass: { rare: 1 }, magnet: { rare: 1 },
  bell: { rare: 2 }, feather: { rare: 2 }, crown: { rare: 2 },
};
export const RELIC_IDS = Object.keys(RELICS);

/** Ein fertiges Geschoss mit allen Verstärkern */
export interface RuneSpec {
  r: string;
  dmg: number;
  speed: number;
  life: number;
  size: number;
  count: number;
  fan: number;
  boom: number;
  pierce: number;
  bounce: number;
  home: number;
  burn: number;
  slow: number;
  venom: number;
  chain: number;
  knock: number;
  crit: number;
  split: number;
  leech: number;
  /** was es beim Aufprall (fuse) oder unterwegs (clock) freisetzt: Nummern in specs */
  load: number[];
  clock: boolean;
}
export interface RuneCast {
  shots: number[];
  mana: number;
  wait: number;
  /** Fassungen, die dieser Zauber verbraucht */
  slots: number[];
}
export interface RuneBook {
  specs: RuneSpec[];
  casts: RuneCast[];
  mana: number;
  regen: number;
}

interface Boost { dmg: number; speed: number; life: number; size: number; count: number; pierce: number; bounce: number; home: number; burn: number; slow: number; venom: number; chain: number; crit: number; split: number; leech: number; fuse: "" | "fuse" | "clock" }
const NONE: Boost = { dmg: 1, speed: 1, life: 1, size: 1, count: 0, pierce: 0, bounce: 0, home: 0, burn: 0, slow: 0, venom: 0, chain: 0, crit: 0, split: 0, leech: 0, fuse: "" };
/** Höchstens so viele Geschosse je Spruch, damit niemand den Browser überlastet */
const MAX_COUNT = 9;
function boost(b: Boost, id: string, lv: number) {
  switch (id) {
    case "power": b.dmg *= 1.2 + 0.25 * lv; break;
    case "swift": b.speed *= 1.25 + 0.15 * lv; b.dmg *= 1.05 + 0.05 * lv; break;
    case "pierce": b.pierce += 1 + lv; break;
    case "bounce": b.bounce += 1 + 2 * lv; b.life *= 1.3; break;
    case "fire": b.burn += 1 + 2 * lv; break;
    case "frost": b.slow += 20 + 25 * lv; break;
    case "thrift": b.dmg *= 0.86 + 0.04 * lv; break;
    case "venom": b.venom += lv; break;
    case "storm": b.chain += 1 + lv; break;
    case "seek": b.home += 1 + 2 * lv; b.life *= 1.2; break;
    case "giant": b.size *= 1.4 + 0.2 * lv; b.dmg *= 1.15 + 0.1 * lv; b.speed *= 0.85; break;
    case "twin": b.count += lv; b.dmg *= 0.8; break;
    case "luck": b.crit += 10 + 12 * lv; break;
    case "split": b.split += 1 + lv; break;
    case "leech": b.leech += 1 + lv; break;
  }
}

const books = new Map<string, RuneBook>();
/** Übersetzt einen Stab in Zauber: Von links nach rechts gelesen, Verstärker wirken auf das nächste Geschoss. */
export function runeBook(wand: Wand, relics: string[]): RuneBook {
  const key = `${wand.k}${wand.g}|${wand.s.join()}|${relics.join()}`;
  const known = books.get(key);
  if (known) return known;
  const info = WANDS[wand.k];
  const has = (r: string) => relics.includes(r);
  const specs: RuneSpec[] = [];
  const casts: RuneCast[] = [];
  const cells = wand.s.flatMap((r, i) => (r ? [{ r, i }] : []));
  const base: Boost = { ...NONE, dmg: info.dmg ?? 1, home: info.home ?? 0, pierce: info.pierce ?? 0 };
  if (has("lens")) base.crit += 12;
  if (has("prism")) {
    base.pierce++;
    base.bounce++;
  }
  if (has("crown")) base.dmg *= 1.2;
  let at = 0;
  let cast: RuneCast;
  const draw = (from: Boost): number[] => {
    let b = { ...from };
    while (at < cells.length) {
      const { r, i } = cells[at++];
      const id = runeOf(r);
      const lv = runeLevel(r);
      const x = RUNES[id];
      cast.mana += x.mana;
      cast.slots.push(i);
      if (x.kind === "boost") boost(b, id, lv);
      else if (id === "duo" || id === "trio") {
        const out: number[] = [];
        b.dmg *= 1 + 0.15 * (lv - 1);
        for (let k = id === "duo" ? 2 : 3; k > 0 && at < cells.length; k--) out.push(...draw(b));
        return out;
      } else if (x.kind === "link") {
        b.fuse = id as "fuse" | "clock";
        b.dmg *= 1 + 0.15 * (lv - 1);
      } else {
        const up = 1 + 0.45 * (lv - 1);
        const burn = (x.burn ?? 0) * up + b.burn;
        const slow = (x.slow ?? 0) + b.slow;
        const spec: RuneSpec = {
          r: id, dmg: x.dmg! * up * b.dmg, speed: x.speed! * b.speed, life: Math.round(x.life! * (x.speed ? b.life : 1)), size: x.size! * b.size,
          count: Math.min(MAX_COUNT, (x.count ?? 1) + b.count * (id === "swarm" ? 2 : 1)), fan: x.fan ?? 10, boom: (x.boom ?? 0) * (0.5 + 0.5 * b.size),
          pierce: (x.pierce ?? 0) + b.pierce, bounce: (x.bounce ?? 0) + b.bounce, home: (x.home ?? 0) + b.home,
          burn: burn && has("coal") ? burn * 1.6 : burn, slow: slow && has("icicle") ? slow * 1.6 : slow, venom: (x.venom ?? 0) + b.venom,
          chain: (x.chain ?? 0) + b.chain, knock: (x.knock ?? 2) * b.size, crit: b.crit, split: b.split, leech: b.leech, load: [], clock: b.fuse === "clock",
        };
        cast.wait += x.wait ?? 0;
        const n = specs.push(spec) - 1;
        // Die Ladung erbt nur, was Stab und Relikte geben
        if (b.fuse) spec.load = draw(base);
        return [n];
      }
    }
    return [];
  };
  while (at < cells.length && casts.length < 12) {
    cast = { shots: [], mana: 0, wait: 0, slots: [] };
    cast.shots = draw(base);
    cast.mana = Math.max(cast.shots.length ? 1 : 0, cast.mana);
    if (cast.shots.length) casts.push(cast);
  }
  if (info.echo && casts.length) casts[0] = { ...casts[0], shots: [...casts[0].shots, ...casts[0].shots] };
  const up = 1 + 0.18 * wand.g;
  const book: RuneBook = {
    specs, casts, mana: Math.round((info.mana * up + (has("flask") ? 40 : 0)) * 10) / 10, regen: Math.round(info.regen * up * (has("spring") ? 1.3 : 1) * 10) / 10,
  };
  if (books.size > 400) books.clear();
  books.set(key, book);
  return book;
}

export type FoeAi = "walk" | "flit" | "shoot" | "charge" | "ring" | "blink" | "burst" | "heal" | "toad" | "spider" | "warden" | "dummy";
export interface FoeInfo {
  ai: FoeAi;
  hp: number;
  speed: number;
  size: number;
  /** Schaden bei Berührung */
  touch: number;
  /** Kosten beim Zusammenstellen einer Welle und ab welchem Raum es sie gibt */
  cost: number;
  from: number;
  fly?: boolean;
  armor?: number;
  boss?: boolean;
}
export const FOES: Record<string, FoeInfo> = {
  blob: { ai: "walk", hp: 24, speed: 2.1, size: 15, touch: 8, cost: 2, from: 1 },
  droplet: { ai: "walk", hp: 9, speed: 3, size: 9, touch: 5, cost: 99, from: 99 },
  moth: { ai: "flit", hp: 13, speed: 4, size: 11, touch: 6, cost: 2, from: 1, fly: true },
  imp: { ai: "shoot", hp: 20, speed: 2.2, size: 13, touch: 6, cost: 3, from: 2 },
  burr: { ai: "charge", hp: 34, speed: 1.6, size: 16, touch: 12, cost: 4, from: 3 },
  fizzle: { ai: "burst", hp: 16, speed: 3.6, size: 12, touch: 0, cost: 3, from: 4 },
  totem: { ai: "ring", hp: 52, speed: 0, size: 18, touch: 8, cost: 5, from: 5 },
  beetle: { ai: "walk", hp: 58, speed: 1.7, size: 18, touch: 13, cost: 5, from: 6, armor: 4 },
  lantern: { ai: "heal", hp: 30, speed: 2.4, size: 13, touch: 5, cost: 4, from: 7 },
  hexer: { ai: "blink", hp: 40, speed: 0, size: 14, touch: 8, cost: 6, from: 8 },
  toad: { ai: "toad", hp: 520, speed: 0, size: 44, touch: 16, cost: 0, from: 99, boss: true },
  spider: { ai: "spider", hp: 760, speed: 3, size: 40, touch: 18, cost: 0, from: 99, boss: true },
  warden: { ai: "warden", hp: 1050, speed: 2.4, size: 32, touch: 18, cost: 0, from: 99, boss: true },
  dummy: { ai: "dummy", hp: 1e6, speed: 0, size: 17, touch: 0, cost: 0, from: 99 },
};
export const BOSSES = ["toad", "spider", "warden"];
/** Räume je Gebiet, der letzte ist der Boss */
export const REGION_ROOMS = 5;
