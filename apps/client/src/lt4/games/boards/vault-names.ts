// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Altgeld: Namen und Beschreibungen (englisch = Übersetzungsschlüssel), Reihenfolge wie in lib/arcade/vault.ts
import type { VtGoalKind, VtPerk, VtTrack } from "@docmost/editor-ext";

export const LEVELS = ["Coin Cellar", "Banknote Store", "Silver Hall", "Bundle Chamber", "Treasury"];
export const TOOLS: [string, string][] = [
  ["✋", "Bare hands"], ["🪣", "Tin bucket"], ["🥄", "Trowel"], ["⛏️", "Shovel"], ["❄️", "Snow shovel"], ["🌀", "Money vacuum"], ["🚀", "Turbo vacuum"], ["🌪️", "Storm vacuum"],
];
export const TRACKS: Record<VtTrack, [string, string, string]> = {
  grip: ["💪", "Strong grip", "5 % more pieces per grab"],
  swing: ["⚡", "Quick hands", "Grab 4 % faster"],
  bag: ["🎒", "Bag", "Carry 23 % more"],
  boots: ["👟", "Fast shoes", "Walk faster"],
  reach: ["🦾", "Long arm", "Grab and unload from further away"],
  pay: ["🎫", "Better rates", "7 % more tokens for everything"],
  machine: ["⚙️", "Machine speed", "Furnace and confetti mill work 23 % faster"],
  drones: ["🛸", "Drone", "Carries coins and banknotes to the machines on its own, even while you are away"],
  rotor: ["🔋", "Drone drive", "Drones carry 16 % more"],
  luck: ["🍀", "Golden touch", "More often a golden grab with extra tokens"],
  vortex: ["🌀", "Vortex", "Ability: pulls in a whole hill at once"],
  overload: ["🔥", "Overload", "Ability: machines pay out more for 15 seconds"],
  rally: ["📣", "Drone rally", "Ability: drones work many times faster for 20 seconds"],
};
export const PERKS: Record<VtPerk, [string, string]> = {
  start: ["Head start", "Start every vault with a trowel and 2,000 tokens"],
  bag: ["Double bag", "Carry twice as much"],
  boots: ["Roller skates", "Always walk 1.5 meters per second faster"],
  drones: ["Regular crew", "Four drones work from the start"],
  pay: ["Double pay", "Twice as many tokens for everything"],
  night: ["Night shift", "Drones and machines work at full power for up to 24 hours while you are away"],
  machine: ["Large machines", "Furnace and confetti mill work four times as fast"],
  grip: ["Work gloves", "Grab twice as much"],
  gold: ["Gold fever", "Golden grabs are worth twice as much"],
  tubes: ["Shaft network", "Delivery shafts on all levels are free"],
  abilities: ["Second wind", "Abilities are ready again in half the time"],
  triple: ["Triple pay", "Three times as many tokens for everything"],
};
/** Fundstücke: Zeichen und Name */
export const RELICS: [string, string][] = [
  ["🐷", "Piggy bank"], ["🎩", "Top hat"], ["🔑", "Rusty key"], ["🧦", "Sock full of change"], ["☂️", "Forgotten umbrella"],
  ["📟", "Old pager"], ["🧮", "Abacus"], ["🕰️", "Mantel clock"], ["🎷", "Saxophone"], ["💍", "Lost ring"],
  ["🧸", "Teddy bear"], ["📼", "Holiday video"], ["🏆", "Employee of the month cup"], ["👑", "Paper crown"], ["🗺️", "Treasure map of the vault"],
  ["🦆", "Rubber duck"], ["🪴", "Office plant"], ["🎳", "Bowling pin"], ["🪀", "Yo-yo"], ["☎️", "Dial telephone"],
  ["🥨", "Petrified pretzel"], ["🎸", "Guitar without strings"], ["🔭", "Telescope"], ["🧲", "Magnet"], ["🛼", "Single roller skate"],
  ["💾", "Floppy disk with the password"], ["🪩", "Disco ball"], ["🚲", "Folding bike"], ["🦖", "Plastic dinosaur"], ["🍪", "Emergency cookie"],
];
export const GOALS: Record<VtGoalKind, string> = {
  pieces: "Clear {{n}} pieces", melted: "Melt {{n}} coins", shredded: "Turn {{n}} banknotes into confetti", worth: "Clear {{n}} talers", levels: "Empty levels: {{n}}", relics: "Lost items: {{n}}", golden: "Golden grabs: {{n}}",
  drones: "Drones: {{n}}", tool: "Tool no. {{n}}", vaults: "Emptied vaults: {{n}}", perks: "All rewards for keys", haul: "Unload {{n}} pieces at once", fast: "Empty a vault in under 60 minutes", moves: "Use abilities {{n}} times",
};
