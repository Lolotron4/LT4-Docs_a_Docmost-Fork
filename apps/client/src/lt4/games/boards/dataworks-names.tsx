// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Datenwerk": Namen, Symbole und Farben. Texte sind Übersetzungsschlüssel.
import {
  IconBrain, IconCloudDownload, IconCloudUpload, IconDeviceTv, IconFileZip, IconFirstAidKit, IconFlask, IconLock, IconMovie, IconShieldSearch, IconWand,
} from "@tabler/icons-react";
import { DW_FILES, DW_TAG, dwFile, DwGoalKind, DwKind, DwPerk, dwTags } from "@docmost/editor-ext";

type Icon = typeof IconBrain;
export const KINDS: Record<DwKind, { name: string; about: string; icon: Icon; color: string }> = {
  down: { name: "Downloader", about: "Fetches files of the chosen kind. Some of them carry a virus.", icon: IconCloudDownload, color: "#1c7ed6" },
  up: { name: "Uploader", about: "Uploads files and earns credits for them.", icon: IconCloudUpload, color: "#2f9e44" },
  lab: { name: "Laboratory", about: "Turns files into knowledge for research. Infected files teach twice as much.", icon: IconFlask, color: "#7048e8" },
  scan: { name: "Virus scanner", about: "Upper output: checked files, worth more. Lower output: infected files. Without a cable there, they are deleted.", icon: IconShieldSearch, color: "#0c8599" },
  pack: { name: "Packer", about: "Makes files smaller, so more of them fit through the line. Cannot pack encrypted files.", icon: IconFileZip, color: "#e8590c" },
  clean: { name: "Disinfection", about: "Removes viruses. The files then count as checked.", icon: IconFirstAidKit, color: "#e03131" },
  plus: { name: "Refinement", about: "Makes files much more valuable but 50 % larger. Cannot handle packed or encrypted files.", icon: IconWand, color: "#c2255c" },
  studio: { name: "Studio", about: "Builds one valuable file from two different ones. The parts must not be packed or encrypted.", icon: IconMovie, color: "#9c36b5" },
  media: { name: "Media library", about: "Pays out slowly, but in total much more than an upload.", icon: IconDeviceTv, color: "#1098ad" },
  lock: { name: "Encryption", about: "Makes files more valuable. Nobody can look into them afterwards, so it belongs at the end.", icon: IconLock, color: "#5c7cfa" },
  train: { name: "AI training", about: "Collects training data. Each AI level gives 25 % more credits.", icon: IconBrain, color: "#f08c00" },
};
export const FILES: Record<string, { name: string; icon: string; color: string }> = {
  doc: { name: "Documents", icon: "📄", color: "#74c0fc" },
  image: { name: "Pictures", icon: "🖼️", color: "#63e6be" },
  music: { name: "Music", icon: "🎵", color: "#ffd43b" },
  video: { name: "Videos", icon: "🎬", color: "#ff8787" },
  app: { name: "Programs", icon: "🧩", color: "#b197fc" },
  web: { name: "Websites", icon: "🌐", color: "#66d9e8" },
  film: { name: "Feature films", icon: "🍿", color: "#ffa94d" },
  game: { name: "Computer games", icon: "🎮", color: "#e599f7" },
  model: { name: "AI models", icon: "🤖", color: "#c0eb75" },
};
export const fileOf = (key: number) => FILES[DW_FILES[dwFile(key)].id];
export const TAGS: [tag: number, icon: string, name: string][] = [
  [DW_TAG.virus, "🦠", "infected"], [DW_TAG.checked, "✅", "checked"], [DW_TAG.plus, "✨", "refined"], [DW_TAG.packed, "📦", "packed"], [DW_TAG.locked, "🔒", "encrypted"],
];
/** Symbole einer Sorte, z. B. 🖼️✅📦 */
export const keyIcons = (key: number) => fileOf(key).icon + TAGS.filter(([tag]) => dwTags(key) & tag).map(([, icon]) => icon).join("");

export const LABS: Record<string, [string, string]> = {
  scan: ["Virus protection", "New module: virus scanner"],
  image: ["Image formats", "Download pictures"],
  pack: ["Compression", "New module: packer"],
  clean: ["Virus removal", "New module: disinfection"],
  music: ["Audio formats", "Download music"],
  fiber: ["Fiber optics", "Downloads and uploads are 1.5 times as fast"],
  plus: ["Image and sound editing", "New module: refinement"],
  studio: ["Web design", "New module: studio. It builds websites from documents and pictures"],
  heuristics: ["Trusted sources", "Only 12 % of the downloads are infected instead of 25 %"],
  media: ["Streaming", "New module: media library"],
  video: ["Video formats", "Download videos"],
  archive: ["Better compression", "Packed files shrink to 35 % instead of 50 %"],
  cooling: ["Efficient cooling", "All modules need 40 % less power"],
  lock: ["Cryptography", "New module: encryption"],
  film: ["Film editing", "The studio builds feature films from music and videos"],
  peers: ["Peer review", "Laboratories bring in twice as much knowledge"],
  train: ["Machine learning", "New module: AI training"],
  retouch: ["Upscaling", "Refined files are worth 4 times as much instead of 2.5 times"],
  app: ["Package sources", "Download programs"],
  recommend: ["Recommendations", "The media library pays out much more"],
  game: ["Game engine", "The studio builds computer games from music and programs"],
  keys: ["Quantum-safe keys", "Encrypted files are worth 2.5 times as much instead of 1.6 times"],
  backbone: ["Backbone connection", "All modules are twice as fast"],
  model: ["Large AI models", "The studio builds AI models from websites and feature films"],
  brand: ["World brand", "Twice as many credits for everything"],
  chips: ["Own processors", "All modules are 3 times as fast"],
};
export const PERKS: Record<DwPerk, [string, string]> = {
  night: ["Night operation", "While the game is closed, everything runs at full power, for up to 24 hours"],
  seed: ["Starting capital", "Each move brings 5,000 credits to start with, more with every move"],
  clerk: ["Order office", "Finished orders are settled automatically and bring 1.5 times the reward"],
  solar: ["Solar roof", "1.5 times as much power"],
  sales: ["Sales department", "1.5 times as many credits for everything"],
  preset: ["Pre-assembled", "All modules start at level 10"],
  tariff: ["Bulk purchase", "Upgrades cost 30 % less"],
  campus: ["Campus", "Laboratories bring in twice as much knowledge"],
  memory: ["Long-term memory", "Half of the AI levels are kept when moving"],
  weekend: ["Emergency power", "While the game is closed, everything runs for up to 72 hours"],
  fusion: ["Superconductors", "All modules are twice as fast"],
  twin: ["Second location", "Twice as many credits for everything"],
};
export const GOALS: Record<DwGoalKind, string> = {
  total: "{{n}} credits earned", files: "{{n}} files uploaded", modules: "{{n}} modules at once", kinds: "{{n}} kinds of modules", level: "One module at level {{n}}", speed: "{{n}} MB per second uploaded",
  labs: "{{n}} research projects", jobs: "{{n}} orders completed", ai: "AI level {{n}}", moves: "{{n}} moves", perks: "{{n}} core improvements",
};

export const percent = (share: number) => (share < 0.01 ? "< 1 %" : `${Math.round(share * 100)} %`);
/** Gemischtes Kabel: die drei größten Dateiarten mit ihrem Anteil */
export const mixIcons = (mix: [file: number, share: number][]) =>
  mix.slice(0, 3).map(([file, share]) => `${FILES[DW_FILES[file].id].icon} ${percent(share)}`).join("  ") + (mix.length > 3 ? "  …" : "");
