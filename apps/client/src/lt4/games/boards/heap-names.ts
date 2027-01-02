// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Namen und Farben für "Strippenzieher"; angezeigt wird die Übersetzung.
import { HpUpgrade } from "@docmost/editor-ext";

export const HALL_NAMES = ["Grandpa's garage", "School basement", "Town hall", "Data center", "Internet exchange"];
/** Boden, Wand, Akzent */
export const HALL_COLORS: [string, string, string][] = [
  ["#6b6459", "#8a7a66", "#c98b4b"],
  ["#5d6b62", "#7c9183", "#e0b13f"],
  ["#5e5a66", "#83798f", "#b5651d"],
  ["#4c5866", "#6b7f95", "#3b9ae1"],
  ["#414a5c", "#56658a", "#22b8a6"],
];
export const CABLE_NAMES = ["Bell wire", "Phone cable", "Network cable", "Coax cable", "Fiber cable"];
export const CABLE_COLORS = ["#f2c14e", "#4dabf7", "#5fd38a", "#ff7b72", "#c39bff"];
/** Fünf Dienste je Halle, in dieser Reihenfolge kommen sie zurück */
export const SERVICE_NAMES = [
  ["Doorbell", "Garden radio", "Weather station", "Model railway forum", "Grandpa's email"],
  ["School bell", "Substitution plan", "Cafeteria menu", "Learning videos", "School server"],
  ["Lost and found office", "Parking tickets", "Library catalog", "Town website", "Appointment booking"],
  ["Cat videos", "Online shops", "Maps and routes", "Video calls", "Online banking"],
  ["Search engines", "Streaming", "Game servers", "Undersea cable", "The whole internet"],
];
export const UPGRADE_TEXTS: Record<HpUpgrade["id"], [string, string, string]> = {
  gloves: ["🧤", "Work gloves", "Pull cables out of the heap faster"],
  belt: ["🧰", "Cable belt", "Carry more cables at once"],
  shoes: ["👟", "Running shoes", "Walk faster"],
  scanner: ["📡", "Port scanner", "Level 1 shows the way to the rack, level 2 marks the port"],
  magnet: ["🧲", "Cable magnet", "Also takes loose cables that go to the same racks"],
  contract: ["📜", "Better contract", "25 % more money per cable"],
  reach: ["🦾", "Long arm", "Reach ports and cables from further away"],
};
