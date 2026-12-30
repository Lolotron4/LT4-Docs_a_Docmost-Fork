// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Sternenwacht": Werte der Gegner, Aufrüstungen und Schwierigkeit.

/** line = Formation rückt Reihe für Reihe vor, dive = Schwarm fliegt ein und stürzt herab */
export type StarStyle = "line" | "dive";

export interface StarKind {
  hp: number;
  pts: number;
  size: number;
  /** ab diesem Level dabei; 0 = kommt nie in der Aufstellung vor */
  from: number;
  /** nur in dieser Spielart */
  only?: StarStyle;
  boss?: boolean;
}
export const STAR_FOES: Record<string, StarKind> = {
  scout: { hp: 10, pts: 10, size: 14, from: 1 },
  spitter: { hp: 12, pts: 20, size: 14, from: 1 },
  weaver: { hp: 15, pts: 25, size: 14, from: 2 },
  shell: { hp: 36, pts: 35, size: 16, from: 3 },
  splitter: { hp: 22, pts: 30, size: 16, from: 4 },
  medic: { hp: 20, pts: 40, size: 14, from: 6 },
  lancer: { hp: 28, pts: 45, size: 15, from: 7 },
  catcher: { hp: 44, pts: 80, size: 18, from: 2, only: "dive" },
  mite: { hp: 6, pts: 5, size: 8, from: 0 },
  courier: { hp: 26, pts: 100, size: 18, from: 0 },
  queen: { hp: 650, pts: 800, size: 46, from: 0, boss: true },
  prism: { hp: 800, pts: 1000, size: 42, from: 0, boss: true },
  ram: { hp: 900, pts: 1200, size: 44, from: 0, boss: true },
  core: { hp: 1000, pts: 1500, size: 48, from: 0, boss: true },
};
export const STAR_BOSSES = ["queen", "prism", "ram", "core"];
/** Nach so vielen Leveln kommt ein Boss */
export const STAR_BOSS_EVERY = 5;
export const starBoss = (level: number): string | null => (level % STAR_BOSS_EVERY === 0 ? STAR_BOSSES[(level / STAR_BOSS_EVERY - 1) % STAR_BOSSES.length] : null);

export interface StarUpgrade {
  /** höchste Stufe */
  max: number;
  only?: StarStyle;
}
export const STAR_UPGRADES: Record<string, StarUpgrade> = {
  cannon: { max: 3 },
  rate: { max: 5 },
  power: { max: 6 },
  spread: { max: 3 },
  pierce: { max: 3 },
  rocket: { max: 4 },
  drone: { max: 2 },
  crit: { max: 4 },
  burst: { max: 3 },
  frost: { max: 2 },
  engine: { max: 3 },
  hull: { max: 3 },
  shield: { max: 3 },
  nova: { max: 3 },
  salvage: { max: 2 },
  barrier: { max: 3, only: "line" },
  hunter: { max: 3, only: "dive" },
  /** immer wieder wählbar: ein Leben zurück */
  repair: { max: 0 },
};
export const STAR_UPGRADE_IDS = Object.keys(STAR_UPGRADES);

export interface StarLevel { hp: number; fire: number; speed: number; lives: number }
export const STAR_LEVELS: Record<string, StarLevel> = {
  easy: { hp: 0.75, fire: 0.65, speed: 0.85, lives: 5 },
  medium: { hp: 1, fire: 1, speed: 1, lives: 4 },
  hard: { hp: 1.2, fire: 1.25, speed: 1.1, lives: 3 },
};
