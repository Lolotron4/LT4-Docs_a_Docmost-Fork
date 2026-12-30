// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Neonläufer": Namen, Symbole und Farben. Ohne three.js, damit die Werkstatt schnell lädt.
import { DashItemKind, DashSkin, DashTask, DashUpgrade } from "@docmost/editor-ext";

export const ITEM_INFO: Record<DashItemKind, { icon: string; color: string; name: string }> = {
  magnet: { icon: "🧲", color: "#e53935", name: "Coin magnet" },
  double: { icon: "×2", color: "#8e24aa", name: "Double points" },
  boots: { icon: "👟", color: "#43a047", name: "Spring boots" },
  jet: { icon: "🚀", color: "#1e88e5", name: "Rocket pack" },
  box: { icon: "🎁", color: "#fb8c00", name: "Surprise box" },
};
export const UPGRADE_INFO: Record<DashUpgrade, { icon: string; name: string; text: string }> = {
  magnet: { icon: "🧲", name: "Coin magnet", text: "Pulls coins from all three lanes to you" },
  double: { icon: "×2", name: "Double points", text: "Every meter counts twice" },
  boots: { icon: "👟", name: "Spring boots", text: "Jump from the road straight onto the roofs" },
  jet: { icon: "🚀", name: "Rocket pack", text: "Fly over everything and collect coins in the air" },
  shield: { icon: "🛡️", name: "Force field", text: "How long a force field lasts after you switch it on" },
  start: { icon: "⏩", name: "Flying start", text: "Every run starts with the rocket pack" },
};
export const TASK_TEXT: Record<DashTask, string> = {
  coins: "Collect {{n}} coins",
  jumps: "Jump {{n}} times",
  dist: "Run {{n}} m in one run",
  power: "Pick up {{n}} extras",
  rolls: "Slide {{n}} times",
  haul: "Collect {{n}} coins in one run",
  roof: "Run {{n}} m across roofs",
  travel: "Run {{n}} m in total",
};
export const SKIN_INFO: Record<DashSkin, { name: string; main: string; dark: string; glow: string; ears: "bulb" | "fin" | "cat" | "phones" | "crown" }> = {
  volt: { name: "Volt", main: "#ffb300", dark: "#37474f", glow: "#40c4ff", ears: "bulb" },
  ruby: { name: "Ruby", main: "#e53950", dark: "#3e2030", glow: "#ffe082", ears: "fin" },
  moss: { name: "Moss", main: "#66bb6a", dark: "#1b5e20", glow: "#eeff41", ears: "cat" },
  frost: { name: "Frost", main: "#e1f5fe", dark: "#0277bd", glow: "#18ffff", ears: "phones" },
  night: { name: "Night", main: "#4527a0", dark: "#17102e", glow: "#ff4081", ears: "cat" },
  gold: { name: "Gold", main: "#ffd54f", dark: "#6d4c00", glow: "#ffffff", ears: "crown" },
};
/** Alle 800 Meter ein anderes Viertel */
export const DASH_ZONES = ["Neon City", "Harbor", "Old Town", "Data Valley"];
export const ZONE_LENGTH = 800;
export const meters = (n: number, lang: string) => `${Math.floor(n).toLocaleString(lang)} m`;
