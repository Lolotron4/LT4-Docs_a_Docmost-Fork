// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Vorlagen. Die Texte werden beim Einfügen in der Sprache der Person übernommen. */
import { createFactCard, createFactRow, type FactCard } from "@docmost/editor-ext";

type T = (key: string) => string;

export interface FactTemplate {
  key: string;
  name: string;
  icon: string;
  title: string;
  cards: () => FactCard[];
}

/** Zeilen: "Text" = Bezeichnung, "# Text" = Zwischenüberschrift */
const card = (title: string, icon: string, rows: string[]): FactCard =>
  createFactCard({
    title,
    icon,
    rows: rows.map((r) => createFactRow(r.startsWith("# ") ? { kind: "heading", label: r.slice(2) } : { label: r })),
  });

export function factTemplates(t: T): FactTemplate[] {
  return [
    {
      key: "pc",
      name: t("PC setup"),
      icon: "desktop",
      title: t("My setup"),
      cards: () => [
        card("PC", "case", [
          t("PC case"), "CPU", t("CPU cooler"), "GPU", "RAM", t("Power supply unit"), t("Motherboard"),
          "OS", `# ${t("Storage drives")}`, "NVMe", "SSD", "HDD",
        ]),
        card(t("Equipment"), "keyboard", [t("Microphone"), "Headset", t("Keyboard"), t("Mouse"), "Webcam"]),
        card(t("Monitors"), "desktop", [t("Monitor left"), t("Monitor center"), t("Monitor right")]),
      ],
    },
    {
      key: "server",
      name: t("Server hardware"),
      icon: "server",
      title: "Server",
      cards: () => [
        card("Hardware", "server", [
          t("Model"), "CPU", "RAM", t("Power supply unit"), t("Network card"), `# ${t("Storage drives")}`, t("System drive"),
          t("Data drives"), "RAID",
        ]),
        card(t("System"), "terminal", ["OS", t("Hostname"), t("Virtualization"), t("Services"), "Backup"]),
        card(t("Network"), "network", [t("IP address"), "Domain", "VLAN", t("Open ports"), t("Location in the rack")]),
      ],
    },
    {
      key: "person",
      name: t("Person"),
      icon: "user",
      title: t("Profile sheet"),
      cards: () => [
        card(t("About me"), "user", ["Name", t("Nickname"), t("Birthday"), t("Hometown"), t("Languages")]),
        card(t("Favorites"), "heart", [t("Hobbies"), t("Favorite food"), t("Favorite music"), t("Favorite film or series"), t("Favorite game")]),
        card(t("School and work"), "school", [t("Class or training"), t("Favorite subject"), t("Strengths"), t("My goals")]),
      ],
    },
    {
      key: "minecraft",
      name: t("Minecraft server info"),
      icon: "minecraft",
      title: t("Our Minecraft server"),
      cards: () => [
        card(t("Join"), "world", [t("Address (Java)"), t("Address (Bedrock)"), "Version", "Whitelist", "Discord"]),
        card(t("World"), "pick", [t("Game mode"), t("Difficulty"), "Seed", t("Spawn coordinates"), t("World border"), t("Map")]),
        card(t("Technical details"), "server", [t("Server software"), "RAM", t("View distance"), t("Plugins and mods"), "Backup"]),
      ],
    },
    { key: "empty", name: t("Empty cards"), icon: "", title: "", cards: () => [createFactCard()] },
  ];
}
