// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Sternenwacht": alles zwischen den Leveln. Nach jedem Level steigt man auf und wählt eine von drei Aufrüstungen.
// Angebote hängen nur vom Startwert, vom Level und vom Platz ab: Um die Wette bekommen alle dieselbe Auswahl.
import { arcadeRandom } from "./blocks";
import { STAR_BOSS_EVERY, STAR_LEVELS, STAR_UPGRADE_IDS, STAR_UPGRADES, StarStyle } from "./starwatch-data";
import { STAR_MAX_NOVAS, StarGear, StarSetup, StarWorld } from "./starwatch";

export interface StarHero {
  lives: number;
  max: number;
  novas: number;
  up: StarGear;
  /** Auswahl nach dem Aufstieg, null = schon gewählt */
  offer: string[] | null;
  kills: number;
}
export interface StarRun {
  seed: number;
  /** line, dive oder mixed (abwechselnd) */
  style: string;
  level: string;
  /** Level bis zum Sieg, 0 = endlos */
  goal: number;
  /** geschaffte Level */
  depth: number;
  heroes: StarHero[];
  /** Level läuft */
  live: boolean;
  score: number;
  kills: number;
  won: boolean;
  over: boolean;
}
export const starStyleOf = (r: { style: string }, level: number): StarStyle => (r.style === "mixed" ? (level % 2 ? "line" : "dive") : r.style === "dive" ? "dive" : "line");

function offerOf(r: StarRun, seat: number): string[] {
  const rng = arcadeRandom((r.seed + r.depth * 104_729 + seat * 7_368_787) >>> 0);
  const h = r.heroes[seat];
  const pool = STAR_UPGRADE_IDS.filter((id) => {
    const u = STAR_UPGRADES[id];
    return u.max > 0 && (h.up[id] ?? 0) < u.max && (!u.only || r.style === "mixed" || r.style === u.only);
  });
  const out: string[] = [];
  // Wer angeschlagen ist, kann sich reparieren
  if (h.lives < h.max && (h.lives <= 1 || rng(100) < 35)) out.push("repair");
  while (out.length < 3 && pool.length) out.push(...pool.splice(rng(pool.length), 1));
  return out.length ? out : ["repair"];
}
export function newStarRun(seed: number, heroes: number, style: string, level: string, goal: number): StarRun {
  const { lives } = STAR_LEVELS[level];
  const r: StarRun = {
    seed, style, level, goal, depth: 0, heroes: Array.from({ length: heroes }, () => ({ lives, max: lives, novas: 1, up: {}, offer: null, kills: 0 })), live: false, score: 0, kills: 0, won: false, over: false,
  };
  r.heroes.forEach((h, i) => (h.offer = offerOf(r, i)));
  return r;
}
/** Wählt eine Aufrüstung. false = nicht möglich */
export function pickStar(r: StarRun, seat: number, i: number): boolean {
  const h = r.heroes[seat];
  if (r.live || r.over || !h?.offer || !Number.isInteger(i) || i < 0 || i >= h.offer.length) return false;
  const id = h.offer[i];
  h.offer = null;
  if (id === "repair") {
    h.lives = Math.min(h.max, h.lives + 1);
    return true;
  }
  h.up[id] = (h.up[id] ?? 0) + 1;
  if (id === "hull") {
    h.max++;
    h.lives++;
  }
  if (id === "nova") h.novas = Math.min(STAR_MAX_NOVAS, h.novas + 1);
  return true;
}
export const starSetup = (r: StarRun, gone: boolean[] = []): StarSetup => ({
  seed: r.seed, depth: r.depth + 1, style: starStyleOf(r, r.depth + 1), level: r.level,
  ships: r.heroes.map((h, i) => ({ lives: h.lives, max: h.max, novas: h.novas, up: h.up, ...(gone[i] ? { gone: true } : {}) })),
});
/** Übernimmt das Ergebnis eines Levels und bereitet den Aufstieg vor */
export function finishStar(r: StarRun, w: StarWorld) {
  r.live = false;
  r.score += w.score;
  r.kills += w.kills;
  w.ships.forEach((s, i) => (r.heroes[i].kills += s.kills));
  if (w.over !== 1) {
    r.over = true;
    return;
  }
  r.depth++;
  r.score += 50 * r.depth;
  r.won = r.goal > 0 && r.depth >= r.goal;
  r.over = r.won;
  const boss = r.depth % STAR_BOSS_EVERY === 0;
  w.ships.forEach((s, i) => {
    const h = r.heroes[i];
    // Wer abgeschossen wurde, ist im nächsten Level mit einem Leben wieder dabei; nach einem Boss gibt es eins dazu
    h.lives = Math.min(h.max, Math.max(1, s.lives) + (boss ? 1 : 0));
    h.novas = Math.min(STAR_MAX_NOVAS, s.novas + (h.up.nova ? 1 : 0));
  });
  if (!r.over) r.heroes.forEach((h, i) => (h.offer = offerOf(r, i)));
}
