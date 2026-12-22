// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Namen (Übersetzungsschlüssel) und Baukasten des Redstone-Simulators. */
import type { RsBlock, RsDir, RsType } from "@docmost/editor-ext";

export const RS_LABEL: Record<RsType, string> = {
  solid: "Solid block",
  glass: "Glass",
  obsidian: "Obsidian (immovable)",
  dust: "Redstone dust",
  torch: "Redstone torch",
  repeater: "Redstone repeater",
  comparator: "Redstone comparator",
  lever: "Lever",
  button: "Button",
  plate: "Pressure plate",
  rsblock: "Block of redstone",
  lamp: "Redstone lamp",
  bulb: "Copper bulb",
  piston: "Piston",
  observer: "Observer",
  slime: "Slime block",
  honey: "Honey block",
  note: "Note block",
  barrel: "Barrel",
  door: "Iron door",
  trapdoor: "Iron trapdoor",
};

export function rsBlockLabel(b: { t: RsType; m?: number }): string {
  if (b.t === "piston" && b.m) return "Sticky piston";
  if (b.t === "button") return b.m ? "Wooden button" : "Stone button";
  return RS_LABEL[b.t];
}

export const RS_PALETTE: { label: string; items: RsBlock[] }[] = [
  {
    label: "Wiring",
    items: [
      { t: "dust" },
      { t: "torch", d: 0 },
      { t: "repeater", n: 1 },
      { t: "comparator", m: 0 },
      { t: "rsblock" },
      { t: "observer" },
    ],
  },
  {
    label: "Inputs",
    items: [
      { t: "lever", d: 0 },
      { t: "button", d: 0, m: 0 },
      { t: "button", d: 0, m: 1 },
      { t: "plate" },
      { t: "barrel", n: 7 },
    ],
  },
  {
    label: "Outputs",
    items: [
      { t: "lamp" },
      { t: "bulb" },
      { t: "piston", m: 0 },
      { t: "piston", m: 1 },
      { t: "door" },
      { t: "trapdoor" },
      { t: "note", n: 12 },
    ],
  },
  {
    label: "Blocks",
    items: [
      { t: "solid", c: 0 },
      { t: "glass" },
      { t: "slime" },
      { t: "honey" },
      { t: "obsidian" },
    ],
  },
];

export const RS_DIR_LABEL: Record<RsDir, string> = {
  0: "Down",
  1: "Up",
  2: "North",
  3: "South",
  4: "West",
  5: "East",
};

export const RS_EXAMPLE_LABEL: Record<string, string> = {
  lamp: "Lamp with lever",
  not: "NOT gate",
  or: "OR gate",
  and: "AND gate",
  latch: "RS latch (memory)",
  toggle: "Toggle switch",
  clock: "Clock",
  level: "Fill level display",
  lock: "Locked repeater",
  piston: "Sticky piston demo",
  pistondoor: "2×2 piston door",
  observer: "Observer demo",
  flyer: "Flying machine",
  door: "Iron door with plates",
};

const NOTE_NAMES = ["F♯", "G", "G♯", "A", "A♯", "B", "C", "C♯", "D", "D♯", "E", "F"];
/** Tonhöhe eines Notenblocks (0–24) als Notenname */
export const rsNoteName = (n: number) => `${NOTE_NAMES[n % 12]}${n < 6 ? 3 : n < 18 ? 4 : 5}`;
