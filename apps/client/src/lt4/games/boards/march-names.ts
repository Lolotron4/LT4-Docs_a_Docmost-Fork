// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Werkzeuge, Namen, Farben und Zeichen für "Vormarsch".
import { MARCH_BUILDS, MARCH_ROCKETS, MarchBuild, MarchRocket } from "@docmost/editor-ext";
import { SEAT_COLORS } from "../catalog";

export type MarchTool = "attack" | "look" | MarchBuild | "warship" | MarchRocket;
export interface MarchToolInfo {
  id: MarchTool;
  key: string;
  name: string;
  hint: string;
}
const tool = (id: MarchTool, key: string, name: string, hint: string): MarchToolInfo => ({ id, key, name, hint });
export const MARCH_TOOLS: MarchToolInfo[] = [
  tool("attack", "1", "Advance", "Tap free or foreign land to advance there. Across the water, boats set off (up to three). Tap your warship and then the water to move it."),
  tool("look", "2", "Diplomacy", "Tap a realm to see its strength, offer an alliance or send help. The right mouse button always does this."),
  tool("city", "3", "City", "Room for 6000 more troops and more gold. Tap an existing city to expand it, up to level 3."),
  tool("harbor", "4", "Harbor", "On the coast. Merchant ships sail to foreign harbors and bring gold to both sides. Needed for warships."),
  tool("fort", "5", "Fortress", "Attackers advance at half speed inside the circle and lose more than twice as many troops."),
  tool("warship", "6", "Warship", "Sails from your nearest harbor to the place you tap, sinks hostile boats and captures merchant ships."),
  tool("shield", "7", "Air defense", "Shoots down rockets aimed at places inside the circle, then has to reload."),
  tool("base", "8", "Rocket base", "Needed to launch rockets. Reloads faster on higher levels."),
  tool("rocket", "9", "Rocket", "Destroys buildings and ships in a small circle and turns the land into free land."),
  tool("big", "0", "Heavy rocket", "Like the rocket, but with a circle more than twice as wide."),
];
export const isBuild = (x: MarchTool): x is MarchBuild => (MARCH_BUILDS as readonly string[]).includes(x);
export const isRocket = (x: MarchTool): x is MarchRocket => (MARCH_ROCKETS as readonly string[]).includes(x);

/** Erfundene Reiche der Computer */
export const REALMS = ["Norgard", "Velania", "Karthos", "Ismara", "Tarvon", "Belmora", "Zyrien", "Quellin"];
export const EMOTES = ["👍", "👎", "😂", "😡", "🤝", "🏳️", "⚔️", "🙏"];
/** Kleinstaaten in blassen Tönen, damit sich die großen Reiche abheben */
const PALE = ["#8a8f98", "#9a8c7c", "#7d9186", "#94869c", "#8f8a6e", "#7b8ea3"];
export const realmColor = (s: number, nations: number) => (s < nations ? SEAT_COLORS[s] : PALE[(s - nations) % PALE.length]);

/** Zeichen in einem Feld von 24 × 24, für Karte und Knöpfe */
export const SIGNS: Record<MarchTool, string> = {
  attack: "M3 3l5 1 9 9 2-2 2 2-3 3 3 3-2 2-3-3-3 3-2-2 2-2-9-9z",
  look: "M5 2h2v20H5zM8 3h12l-3 4.500 3 4.500H8z",
  city: "M3 21V10h5V21zM9.500 21V3h6v18zM17 21v-8h4v8z",
  harbor: "M12 2a3 3 0 0 1 1.500 5.600V10H17v2.500h-3.500v6c2.500-.4 4.500-2 5-4.500l-1.500.5 2.500-4 2.500 4-1.300-.2C20 18.500 16.500 21.500 12 21.500S4 18.500 3.300 14.300L2 14.500l2.500-4 2.500 4-1.500-.5c.5 2.500 2.500 4.100 5 4.500v-6H7V10h3.500V7.600A3 3 0 0 1 12 2z",
  fort: "M3 4h4v3h3V4h4v3h3V4h4v8h-2v9h-5v-5h-4v5H5v-9H3z",
  warship: "M2 14h20l-3 6H5zM7 13V9h4V5h2v4h3l2 4z",
  shield: "M12 2l8 3v6c0 5-3.500 9-8 11-4.500-2-8-6-8-11V5z",
  base: "M12 2c3 2 4 6 4 9v5H8v-5c0-3 1-7 4-9zM7 12v6l-3 3v-5zM17 12v6l3 3v-5zM5 22h14v1H5z",
  rocket: "M12 2c2.500 2 3.500 5 3.500 8v5h-7v-5c0-3 1-6 3.500-8zM7.500 12v5L5 19v-4zM16.500 12v5l2.500 2v-4zM10 17h4l-2 5z",
  big: "M12 1c4 2 5 6 5 9v6H7v-6c0-3 1-7 5-9zM6 11v7l-4 3v-6zM18 11v7l4 3v-6zM8.500 18h7L12 23.500z",
};
export const short = (n: number) => (n >= 9950 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.floor(Math.max(0, n))));
