// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Anzeigenamen (Übersetzungsschlüssel) und Symbole für "Hardware-Tycoon".
import type { TycoonBuilding, TycoonCat, TycoonLine } from "@docmost/editor-ext";

export const CAT_NAMES: Record<TycoonCat, string> = {
  desktop: "Desktop computer", cpu: "Processor", console: "Game console", laptop: "Laptop", server: "Server", gpu: "Graphics card", phone: "Cell phone", tablet: "Tablet computer", watch: "Smartwatch",
  ram: "Memory module", storage: "Drive", display: "Display panel", case: "Case", os: "Operating system", psu: "Power supply or battery", periphery: "Peripherals", software: "Software", game: "Video game",
};
/** Was der Regler „wie weit ausgereizt“ bei der jeweiligen Komponente bedeutet */
export const TUNING_NAMES: Partial<Record<TycoonCat, string>> = {
  cpu: "Clock speed", gpu: "Clock speed", ram: "Clock speed", storage: "Data density", display: "Brightness and refresh rate", case: "How slim it is", os: "Range of functions", psu: "Power output", periphery: "Extra features", software: "Range of functions", game: "Size of the game",
};
export const LINE_NAMES: Record<TycoonLine, string> = {
  cpu: "Processor", gpu: "Graphics", soc: "Mobile chip", ram: "Memory (RAM)", storage: "Mass storage", flash: "Flash memory", screen: "Display panel", battery: "Battery", radio: "Network and radio",
  camera: "Camera", os: "Operating system", case: "Case", process: "Chip production", arch: "Chip architecture", monitor: "Monitor technology", psu: "Power supply", periphery: "Peripherals", engine: "Game technology", code: "Programming",
};
export const LINE_ICONS: Record<TycoonLine, string> = {
  cpu: "🧠", gpu: "🎨", soc: "🧠", ram: "🎫", storage: "💾", flash: "🗂️", screen: "🖥️", battery: "🔋", radio: "📡", camera: "📷", os: "🪟", case: "📦", process: "🔬", arch: "📐", monitor: "📺", psu: "🔌", periphery: "⌨️", engine: "🎮", code: "🧑‍💻",
};
export const FOCUS_NAMES = ["Performance", "Design", "Quality", "Software"];
export const FOCUS_HELP = ["Raises the technology level", "Attracts buyers who care about looks, costs a little more to make", "Fewer faults and recalls, costs a little more to make", "More income from games and apps, important for consoles and phones"];
/** Bei Software und Spielen bedeuten dieselben vier Punkte etwas anderes */
export const SOFT_FOCUS_NAMES = ["Technology", "Look and sound", "Quality", "Content"];
export const SOFT_FOCUS_HELP = ["Raises the technology level", "Attracts buyers who care about looks, costs a little more to make", "Fewer bugs and returns, costs a little more to make", "More functions or a longer story. How much customers want it depends on the kind."];
/** Reihenfolge wie TycoonPlatform */
export const PLATFORM_NAMES = ["Closed", "Licenses", "Open"];
export const PLATFORM_HELP = [
  "Only your own software and games run on it. Buyers miss the rest, so this pays off with about five programs of your own.",
  "Other companies pay you a license for their software and games. That brings the usual income from games and apps.",
  "Everyone may offer software for free. License income almost disappears, but more people buy the device and your fans grow. It stays open for good, only a successor can be closed again.",
];
export const SEGMENT_NAMES: Record<string, string> = { budget: "Bargain hunters", main: "Mainstream", premium: "Enthusiasts" };
export const BUILDING_INFO: Record<TycoonBuilding, { name: string; icon: string; about: string }> = {
  lab: { name: "Research lab", icon: "🔬", about: "One more research project at the same time, and all of them finish faster." },
  studio: { name: "Development studio", icon: "✏️", about: "One more device, component and program in development at the same time, and all of them finish faster." },
  factory: { name: "Factory", icon: "🏭", about: "Your own production makes every unit 4 % cheaper per level. Worth it with high sales." },
  service: { name: "Customer service", icon: "🎧", about: "Happier customers, fewer faults and a better reputation." },
};
export const TUNING_LEVELS = ["Very low", "Low", "Balanced", "High", "At the limit"];
export const CLOCK_NAMES = ["Very economical", "Economical", "Balanced", "Fast", "At the limit"];
export const LAUNCH_NAMES = ["No advertising", "Launch campaign", "Big launch show"];
export const ADS_NAMES = ["None", "Small", "Medium", "Large", "Everywhere"];
/** Bei Betriebssystemen ist die Technik-Reihe gemeint, nicht die Prozessorfamilie */
export const lineName = (line: TycoonLine, cat: TycoonCat) => (cat === "os" && line === "arch" ? "Hardware support" : LINE_NAMES[line]);
