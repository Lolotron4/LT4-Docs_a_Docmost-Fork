// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Texte für "Musterwerk" (Übersetzungsschlüssel)
import type { PwKind } from "@docmost/editor-ext";

/** Name, Erklärung, Taste */
export const BUILDINGS: Record<PwKind, [string, string, string]> = {
  belt: ["Belt", "Drag from the start to the hall or a machine. Where two belts meet, they merge.", "1"],
  miner: ["Digger", "Place it on a deposit. It digs up tiles or paint and hands them out at the arrow. Several diggers in a row pass everything on to the front one.", "2"],
  saw: ["Tile saw", "Cuts off the left column. It comes out on the left, the rest at the front.", "3"],
  turner: ["Turntable", "Turns a tile a quarter turn clockwise.", "4"],
  press: ["Press", "Puts the tile from the side on top of the one from behind. Upper stones cover lower ones.", "5"],
  painter: ["Dye works", "Dyes all stones of a tile. Tile and paint can come from behind or from the sides.", "6"],
  mixer: ["Paint mixer", "Mixes the paint from behind with the one from the side: red and yellow make orange, yellow and blue green, red and blue violet.", "7"],
  cross: ["Crossing", "Two belts cross here without mixing. Appears by itself when you drag a belt across another one.", "8"],
  splitter: ["Distributor", "Distributes tiles evenly to the left, front and right.", "9"],
  trash: ["Shredder", "Swallows everything you do not need, so that nothing gets stuck.", "0"],
  sorter: ["Sorter", "Lets one pattern pass to the front, everything else goes left. It learns the first pattern that arrives, or you pick one.", "T"],
  mirror: ["Mirror", "Swaps the left and right side of a tile.", "M"],
};
export const ORDER_NAMES: Record<string, string> = {
  plate: "Plain tile", strip: "Strip", row: "Top row", bar: "Center bar", crumb: "Crumb", angle: "Angle", red: "Red tile", stairs: "Stairs", flag: "Flag", clover: "Clover leaf", flower: "Flower", lights: "Traffic light",
  window: "Window", chess: "Chessboard", tree: "Fir tree", mushroom: "Toadstool", heart: "Heart", butterfly: "Butterfly", rainbow: "Striped rainbow", house: "Little house", crown: "Crown", rocket: "Rocket", robot: "Robot", master: "Masterpiece", free: "Free pattern",
};
/** Starthilfe je Auftrag */
export const ORDER_HINTS: Record<string, string> = {
  plate: "Place a digger on the light deposit with full tiles, its arrow pointing to the hall. Then drag a belt from there into the hall. Several diggers can stand in a row or feed the same belt.",
  strip: "Lead full tiles from behind into a tile saw. The strip comes out on the left. Send the rest into a shredder, otherwise the saw stops.",
  row: "Saw off a strip, then turn it once on a turntable.",
  bar: "Saw the left column off, turn the rest twice and saw again: what is left is the center bar.",
  crumb: "Saw, turn and saw again: this way you get down to a single stone.",
  angle: "Bring a strip and a top row together in a press.",
  red: "Fetch red paint with a digger and lead it together with tiles into a dye works.",
  stairs: "Press the angle together with more stones until the stairs are complete. The deposit with crosses can save you work.",
  flag: "Dye first, then press: make each row on its own.",
  clover: "Green is made of yellow and blue in the paint mixer. Crosses are ready-made in the ground.",
  flower: "A red cross and on top a yellow stone in the middle.",
};
export const UPGRADE_NAMES = ["Faster belts", "Faster diggers", "Faster workshop", "Faster paint"];
export const UPGRADE_HINTS = ["Belts, crossings, distributors and sorters", "All diggers", "Tile saw, turntable, press and mirror", "Dye works and paint mixer"];
export const COLOR_NAMES = ["empty", "raw", "red", "yellow", "blue", "orange", "green", "violet"];
