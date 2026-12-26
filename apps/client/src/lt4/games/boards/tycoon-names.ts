// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Anzeigenamen (Übersetzungsschlüssel) und Symbole für "Hardware-Tycoon".
import type { TycoonBuilding, TycoonCat, TycoonLine } from "@docmost/editor-ext";

export const CAT_NAMES: Record<TycoonCat, string> = {
  desktop: "Desktop computer", cpu: "Processor", console: "Game console", laptop: "Laptop", server: "Server", gpu: "Graphics card", phone: "Cell phone", tablet: "Tablet computer", watch: "Smartwatch",
};
export const LINE_NAMES: Record<TycoonLine, string> = {
  cpu: "Processor", gpu: "Graphics", soc: "Mobile chip", ram: "Memory (RAM)", storage: "Mass storage", flash: "Flash memory", screen: "Display panel", battery: "Battery", radio: "Network and radio",
  camera: "Camera", os: "Operating system", case: "Case", process: "Chip production", arch: "Chip architecture",
};
export const LINE_ICONS: Record<TycoonLine, string> = {
  cpu: "🧠", gpu: "🎨", soc: "🧠", ram: "🎫", storage: "💾", flash: "🗂️", screen: "🖥️", battery: "🔋", radio: "📡", camera: "📷", os: "🪟", case: "📦", process: "🔬", arch: "📐",
};
export const FOCUS_NAMES = ["Performance", "Design", "Quality", "Software"];
export const FOCUS_HELP = ["Raises the technology level", "Attracts buyers who care about looks, costs a little more to make", "Fewer faults and recalls, costs a little more to make", "More income from games and apps, important for consoles and phones"];
export const SEGMENT_NAMES: Record<string, string> = { budget: "Bargain hunters", main: "Mainstream", premium: "Enthusiasts" };
export const BUILDING_INFO: Record<TycoonBuilding, { name: string; icon: string; about: string }> = {
  lab: { name: "Research lab", icon: "🔬", about: "One more research project at the same time, and all of them finish faster." },
  studio: { name: "Development studio", icon: "✏️", about: "One more product in development at the same time, and all of them finish faster." },
  factory: { name: "Factory", icon: "🏭", about: "Your own production makes every unit 4 % cheaper per level. Worth it with high sales." },
  service: { name: "Customer service", icon: "🎧", about: "Happier customers, fewer faults and a better reputation." },
};
export const CLOCK_NAMES = ["Very economical", "Economical", "Balanced", "Fast", "At the limit"];
export const LAUNCH_NAMES = ["No advertising", "Launch campaign", "Big launch show"];
export const ADS_NAMES = ["None", "Small", "Medium", "Large", "Everywhere"];
