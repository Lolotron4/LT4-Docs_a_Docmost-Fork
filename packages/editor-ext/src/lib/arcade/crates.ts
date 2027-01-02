// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Kistenschieber": eigene, per Rückwärtssuche erzeugte Stufen und die Schrittregeln für Browser und Server.

// # Wand, $ Kiste, . Ziel, * Kiste auf Ziel, @ Figur, + Figur auf Ziel; Reihen durch | getrennt
export const CRATE_LEVELS: Record<string, string[]> = {
  easy: [
    "######|# .  #|# $  #|###$ #|###+##|######",
    "######|#. $@#|#  $ #|# ## #|#.####|######",
    "######|#.  .#|###  #|###$$#|##@  #|######",
    "######|####+#|##.$ #|#  $ #|#   ##|######",
    "######|##  .#|#@$ ##|# $.##|##  ##|######",
    "######|#.  .#|#   ##|#$$###|#@ ###|######",
    "######|#.#.##|#  $@#|# $ ##|#  ###|######",
    "######|# . ##|#  $@#|## $ #|##.###|######",
    "######|####.#|# .  #|# $$ #|##@ ##|######",
    "######|##+###|# $###|#  $ #|#   .#|######",
  ],
  medium: [
    "#######|####@ #|####$.#|##  $ #|#  .$.#|#     #|#######",
    "#######|##   ##|## $$@#|# . $ #|#   ###|#.. ###|#######",
    "#######|###+..#|###$  #|# $ $ #|#    ##|#   ###|#######",
    "#######|# . $@#|#  $$ #|###  .#|###  .#|#######|#######",
    "#######|#  ####|#   $@#|# $$  #|##  . #|####..#|#######",
    "#######|#  ####|#  #+##|#$ $$##|#.   ##|#  . ##|#######",
    "#######|##   .#|#@$  ##|#.$$ ##|#. ####|#  ####|#######",
    "#######|#+  ..#|# $$ ##|##  ###|## $ ##|##   ##|#######",
    "#######|#@ ####|#$$####|#.$   #|# .  .#|#   ###|#######",
    "#######|#@##. #|# ##  #|#.$  .#|# $ $ #|####  #|#######",
  ],
  hard: [
    "########|####@ .#|## $$  #|#   $  #|#  .#  #|#.#### #|########",
    "########|#####. #|#####  #|#+$    #|# $ $  #|# ### .#|########",
    "########|#@   ..#|#. # ###|#$$  ###|#  $####|#   ####|########",
    "########|###@. ##|###$.$ #|#   $  #|#   # .#|#####  #|########",
    "########|#@ #####|# $    #|#  $$. #|####  .#|###   .#|########",
    "########|#  #   #|#..    #|#$$ ####|#@.$####|#   ####|########",
    "########|#@$  . #|#  $$  #|####   #|####  .#|####  .#|########",
    "########|#@    ##|#.  . .#|#$$ $  #|#  #####|#  #####|########",
    "########|#  #####|#. #####|#$$@$  #|#    . #|#   .  #|########",
    "########|########|###. ###|#. $ ###|#  $$@ #|#. . $ #|########",
    "########|#  #####|#  #####|#.$@$  #|#$$   .#|# . .  #|########",
    "########|#  .$@##|#.$ #$##|##.   ##|## $ . #|####   #|########",
  ],
};
/** Bekannte Lösungen: Zahl der Schritte als Richtwert */
export const CRATE_PAR: Record<string, number[]> = {
  easy: [23, 14, 15, 18, 14, 20, 11, 18, 13, 24],
  medium: [61, 53, 44, 56, 56, 44, 44, 48, 51, 66],
  hard: [65, 63, 87, 73, 59, 73, 57, 112, 76, 71, 103, 106],
};

/** Nummer einer Stufe = Platz in der Liste + CRATE_TURN × Lage (0–7: gedreht und gespiegelt, für den Endlos-Modus) */
export const CRATE_TURN = 100;
export function crateLevel(pack: string, id: number): string {
  let rows = CRATE_LEVELS[pack][id % CRATE_TURN].split("|");
  const turn = Math.floor(id / CRATE_TURN);
  if (turn & 1) rows = rows.map((r) => [...r].reverse().join(""));
  if (turn & 2) rows = [...rows].reverse();
  if (turn & 4) rows = [...rows[0]].map((_, x) => rows.map((r) => r[x]).join(""));
  return rows.join("|");
}

export interface CrateField {
  w: number;
  walls: boolean[];
  goals: number[];
  boxes: number[];
  man: number;
}
export function newCrates(level: string): CrateField {
  const rows = level.split("|");
  const all = [...rows.join("")];
  const at = (chars: string) => all.flatMap((c, i) => (chars.includes(c) ? [i] : []));
  return { w: rows[0].length, walls: all.map((c) => c === "#"), goals: at(".*+"), boxes: at("$*"), man: at("@+")[0] };
}
/** Ein Schritt (u, r, d, l); "push", "walk" oder null, wenn es nicht geht. Ändert das Feld. */
export function crateStep(f: CrateField, dir: string): "push" | "walk" | null {
  const d = { u: -f.w, r: 1, d: f.w, l: -1 }[dir];
  if (!d) return null;
  const to = f.man + d;
  if (f.walls[to]) return null;
  const box = f.boxes.indexOf(to);
  if (box >= 0) {
    if (f.walls[to + d] || f.boxes.includes(to + d)) return null;
    f.boxes[box] = to + d;
  }
  f.man = to;
  return box >= 0 ? "push" : "walk";
}
export function runCrates(level: string, steps: string): CrateField | null {
  const f = newCrates(level);
  for (const s of steps) if (!crateStep(f, s)) return null;
  return f;
}
export const crateSolved = (f: CrateField): boolean => f.boxes.every((b) => f.goals.includes(b));
