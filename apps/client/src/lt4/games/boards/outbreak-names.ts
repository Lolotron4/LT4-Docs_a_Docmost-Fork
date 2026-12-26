// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Sperrstunde": Werkzeuge mit Namen, Kosten, Taste und Hinweis.
import { BuildKind, FOLK, HordeKind, HouseUse, OUTBREAK_COST, StrikeKind } from "@docmost/editor-ext";

export type Tool = "hand" | "remove" | "squad" | BuildKind | StrikeKind | HordeKind | "walkers" | "runners" | "brutes";
export interface ToolInfo {
  id: Tool;
  icon: string;
  name: string;
  hint: string;
  key: string;
  cost: number;
}
const tool = (id: Tool, icon: string, key: string, name: string, hint: string): ToolInfo => ({ id, icon, key, name, hint, cost: (OUTBREAK_COST as Record<string, number>)[id] ?? 0 });

export const HAND = tool("hand", "✋", "0", "Give orders", "Tap a squad, then its destination. Drag to move the map.");
export const REMOVE = tool("remove", "🧹", "r", "Remove", "Tap a structure to remove it. Before the start you get everything back, later at most half.");
export const DEFENSE_TOOLS: ToolInfo[] = [
  tool("wall", "🚧", "1", "Barricade", "Tap a street to close it, or drag a line. Nobody gets through, not even people."),
  tool("gate", "🚪", "2", "Checkpoint", "People can pass, zombies have to break it down. Tap a street or drag a line."),
  tool("wire", "🪤", "3", "Barbed wire", "Slows zombies down and hurts them until it is worn out."),
  tool("mine", "💣", "4", "Land mine", "Explodes under the first zombie. Also hits people nearby."),
  tool("tower", "🗼", "5", "Gun turret", "Fires fast, but has to cool down in between. Needs a clear view."),
  tool("sniper", "🎯", "6", "Sniper", "Tap a building: from the roof every shot goes far over the city."),
  tool("squad", "🪖", "7", "Squad", "Four soldiers you can send anywhere. They can be bitten too."),
  tool("evac", "🚁", "8", "Landing pad", "A helicopter picks up healthy people here every 17 seconds. Works only with the order to evacuate."),
  tool("lure", "📻", "9", "Loudspeaker", "Loud music attracts all zombies around until they have smashed it."),
];
export const STRIKE_TOOLS: ToolInfo[] = [
  tool("bomb", "💥", "b", "Air strike", "Hits after 2.5 seconds and destroys everything in the circle, people included."),
  tool("cure", "💉", "g", "Antidote", "Heals everyone in the circle who has been bitten but has not turned yet."),
  tool("blast", "🧨", "x", "Blow up bridge", "The bridge is gone for good, for zombies and for people."),
];
export const HORDE_TOOLS: ToolInfo[] = [
  tool("swarm", "🧟", "1", "New outbreak", "Five zombies appear at the edge of the city after three seconds, at least four fields away from structures."),
  tool("howl", "📢", "2", "Howl", "For 12 seconds all zombies within hearing distance run to this place."),
  tool("speed", "👟", "3", "Speed", "All zombies become faster."),
  tool("strength", "💪", "4", "Strength", "All zombies hit harder, new ones withstand more."),
  tool("virus", "🦠", "5", "Virus", "Bitten people turn sooner."),
];
export const FREE_TOOLS: ToolInfo[] = [
  tool("walkers", "🧟", "z", "Zombies", "Places five zombies."),
  tool("runners", "🏃", "u", "Runners", "Places five fast zombies."),
  tool("brutes", "🦍", "i", "Colossus", "Places a huge, slow zombie that tears down barricades."),
];
export const FREE_KIND: Partial<Record<Tool, [number, number]>> = { walkers: [FOLK.walker, 5], runners: [FOLK.runner, 5], brutes: [FOLK.brute, 1] };
/** Diese Bauwerke entstehen als Linie */
export const LINES: Tool[] = ["wall", "gate", "wire"];
export const RULES_OF_CITY: [string, string, string][] = [
  ["🚶", "Everyday life", "People go about their day and only flee when they see zombies."],
  ["🌙", "Stay indoors", "Everyone hides in the nearest house. Safe until a door breaks or someone inside has been bitten."],
  ["🚁", "Evacuate", "Everyone goes to the nearest landing pad. The noise attracts zombies from the whole city."],
];
export const HOUSE_SIGN: Partial<Record<HouseUse, string>> = { hospital: "🏥", police: "🚓", school: "🏫", market: "🛒" };
