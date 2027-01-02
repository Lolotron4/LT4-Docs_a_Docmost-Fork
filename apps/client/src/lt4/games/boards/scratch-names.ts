// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Namen und Texte des Rubbelkiosks.
import type { ScratchGoalKind, ScratchPerk } from "@docmost/editor-ext";

/** Name und Regel jedes Loses, Reihenfolge wie SCRATCH_TICKETS */
export const TICKETS: [string, string][] = [
  ["Trial ticket", "Free of charge. All bottle caps count together."],
  ["Clover Meadow", "Every clover counts, those with four leaves the most."],
  ["Fruit Basket", "Three of the same fruit win its prize."],
  ["Number Hunt", "If one of your numbers is a lucky number, you win its prize."],
  ["Weather Report", "Suns count, lightning takes something away. Scratch carefully and leave lightning covered."],
  ["Dice Duel", "In each column your blue die plays against the red one. The higher one wins, three wins count double."],
  ["Crystal Cave", "Each crystal increases the prize. If a rock falls, everything is gone. Stop in time!"],
  ["Three Wishes", "You may open only three fields. Choose well."],
  ["Bakery", "All pastries together, multiplied by the oven."],
  ["Aquarium", "Every full row of fish wins: across, down or diagonally."],
  ["Shooting Stars", "Stars count together. Every comet halves the prize, every sun doubles it."],
  ["Safe Cracker", "Only three keys open the safe, but then it is worth it."],
];
export const TOOLS = ["Fingernail", "Bottle cap", "Poker chip", "Library card", "Ice scraper", "Putty knife", "Trowel", "Snow shovel"];
export const PERKS: Record<ScratchPerk, [string, string]> = {
  start: ["Head start", "Each kiosk starts with 1,000 bottle caps and the first three tickets"],
  night: ["Night shift", "While the game is closed, the robots work at full power, for up to 24 hours"],
  gold: ["Gold rush", "Golden tickets come twice as often"],
  clover: ["Pressed clover", "Always 4 more luck"],
  lens: ["Magnifying glass", "Robots leave lightning and comets covered"],
  tool: ["Toolbox", "Each kiosk starts with the library card as a tool"],
  arms: ["Second arm", "Robots scratch twice as fast"],
  second: ["Second chance", "Every third blank or so gives you back the price of the ticket"],
  double: ["Double prizes", "All prizes count twice"],
  streak: ["Winning streak", "A streak brings up to 150 % more instead of 50 %"],
  cheap: ["Wholesale", "Tickets cost 20 % less"],
  leaf: ["Four-leaf clover", "Always 6 more luck"],
  foil: ["Real gold leaf", "Golden tickets count ten times instead of five times"],
  skill: ["Practiced hand", "The stars of your tickets are kept in a new kiosk"],
  weekend: ["Weekend shift", "While the game is closed, the robots work for up to 72 hours"],
  triple: ["Triple prizes", "All prizes count three times as much again"],
};
export const GOALS: Record<ScratchGoalKind, string> = {
  tickets: "{{n}} tickets scratched by hand", won: "{{n}} bottle caps won", best: "{{n}} with one ticket", gold: "{{n}} golden wins", streak: "{{n}} wins in a row", stickers: "{{n}} different stickers",
  bots: "{{n}} robots at once", kinds: "{{n}} kinds of tickets", stars: "{{n}} stars at once", tool: "Snow shovel bought", points: "{{n}} loyalty points", shops: "{{n}} new kiosks", perks: "{{n}} loyalty rewards",
  vault: "Safe cracked", lines: "{{n}} full rows in the aquarium", deep: "{{n}} fields deep in the cave",
};
export const SERIES = ["Farm animals", "Technology", "Treats", "Outer space"];
export const STICKERS = [
  "Cat", "Dog", "Frog", "Pig", "Chick", "Rabbit", "Tube monitor", "Floppy disk", "Microchip", "Gamepad", "Headphones", "Smartphone",
  "Ice cream", "Donut", "Pizza", "Lollipop", "Burger", "Iced coffee", "Rocket", "Ringed planet", "Moon", "Earth", "UFO", "Alien",
];
