// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Datenputz": Namen, Symbole und Wirkung von Knoten, Modulen, Kampfstilen und Prüfungen.
import {
  Icon, IconActivity, IconArrowRampRight, IconArrowsSplit2, IconBolt, IconBomb, IconCopy, IconCpu, IconEngine, IconFileZip, IconFlag, IconGauge, IconHammer, IconHeart, IconLayoutGridAdd, IconMagnet, IconRadar, IconRecycle,
  IconRocket, IconRuler2, IconSatellite, IconShield, IconShieldBolt, IconSnowflake, IconSword, IconTarget, IconTool, IconWand, IconWeight,
} from "@tabler/icons-react";
import { sweepDrive, SWEEP_HZ, SWEEP_SECTORS, SweepFoeKind, SweepMod, SweepNode, SweepStats } from "@docmost/editor-ext";

/** Laufwerk und Sektor darin, z. B. 2-3 */
export const sectorLabel = (k: number) => `${sweepDrive(k) + 1}-${(k % SWEEP_SECTORS) + 1}`;

/** Zahl für die Anzeige: Text und Nachkommastellen übernimmt fmt */
type Show = (s: SweepStats, fmt: (n: number, digits?: number) => string) => string;
export const NODE_INFO: Record<SweepNode, { name: string; text: string; icon: Icon; group: "attack" | "defend" | "collect" | "tool"; show?: Show }> = {
  power: { name: "Signal strength", text: "Damage per shot", icon: IconBolt, group: "attack", show: (s, f) => f(s.dmg, 1) },
  rate: { name: "Clock rate", text: "Shots per second", icon: IconGauge, group: "attack", show: (s, f) => f(SWEEP_HZ / s.wait, 1) },
  range: { name: "Reach", text: "How far the write head shoots", icon: IconRuler2, group: "attack", show: (s, f) => f(s.range) },
  crit: { name: "Direct hit", text: "Chance of a direct hit", icon: IconTarget, group: "attack", show: (s, f) => `${f(s.crit)} %` },
  critical: { name: "Impact", text: "Damage of a direct hit", icon: IconHammer, group: "attack", show: (s, f) => `× ${f(s.critX, 1)}` },
  barrel: { name: "Extra channel", text: "Shots side by side", icon: IconArrowRampRight, group: "attack", show: (s, f) => f(s.barrels) },
  hp: { name: "Integrity", text: "How much the write head can take", icon: IconHeart, group: "defend", show: (s, f) => f(s.hp) },
  armor: { name: "Shielding", text: "Less damage from every hit", icon: IconShield, group: "defend", show: (s, f) => `−${f((1 - s.armor) * 100)} %` },
  regen: { name: "Self-repair", text: "Integrity restored per second", icon: IconActivity, group: "defend", show: (s, f) => `${f(s.regen * SWEEP_HZ * 100, 1)} %` },
  pulse: { name: "Quarantine", text: "Space bar: deletes all shots around you and hits viruses hard. Pause until the next one", icon: IconShieldBolt, group: "defend", show: (s, f) => (s.pulse ? `${f(s.pulse / SWEEP_HZ)} s` : "–") },
  backup: { name: "Backup copy", text: "Carry on with half the integrity, per mission", icon: IconCopy, group: "defend", show: (s, f) => `${f(s.lives)} ×` },
  magnet: { name: "Data magnet", text: "Picks up data from this distance", icon: IconMagnet, group: "collect", show: (s, f) => f(s.magnet) },
  bits: { name: "Compression", text: "More data from every virus", icon: IconFileZip, group: "collect", show: (s, f) => `× ${f(s.bits, 1)}` },
  bonus: { name: "Completion bonus", text: "More data for a clean sector", icon: IconFlag, group: "collect", show: (s, f) => `× ${f(s.bonus, 1)}` },
  speed: { name: "Drive motor", text: "Speed of the write head", icon: IconEngine, group: "tool", show: (s, f) => f(s.speed * SWEEP_HZ) },
  head: { name: "Repair head", text: "Level 1: infected clusters no longer slow you down. From level 2 on you repair them by driving over them", icon: IconTool, group: "tool", show: (s, f) => f(s.head) },
  fix: { name: "Repair routine", text: "Clusters repaired per virus", icon: IconWand, group: "tool", show: (s, f) => f(s.fix, 2) },
  slots: { name: "Module slot", text: "Another module at the same time", icon: IconLayoutGridAdd, group: "tool" },
  kernel: { name: "Kernel tuning", text: "18 % more damage and integrity, without end", icon: IconCpu, group: "attack", show: (s, f) => `${f(s.dmg, 1)} / ${f(s.hp)}` },
};
export const GROUP_COLOR = { attack: "#e8590c", defend: "#1c7ed6", collect: "#f08c00", tool: "#2b8a3e" };

export const MOD_INFO: Record<SweepMod, { name: string; text: string; icon: Icon }> = {
  split: { name: "Splitter", text: "Two weaker shots to the sides", icon: IconArrowsSplit2 },
  pierce: { name: "Drill", text: "Shots go through several viruses", icon: IconSword },
  chain: { name: "Sparks", text: "Hits jump to viruses nearby", icon: IconBolt },
  homing: { name: "Tracker", text: "Shots steer towards viruses", icon: IconRadar },
  orbit: { name: "Satellites", text: "Circle around you and ram viruses", icon: IconSatellite },
  blast: { name: "Explosive charge", text: "Every hit explodes", icon: IconBomb },
  frost: { name: "Cooling module", text: "Hits slow viruses down", icon: IconSnowflake },
  heavy: { name: "Heavy load", text: "Much more damage, but slower shots", icon: IconWeight },
  rapid: { name: "Turbo clock", text: "Many more shots, slightly weaker", icon: IconRocket },
  leech: { name: "Recycling", text: "Every virus restores some integrity", icon: IconRecycle },
};
export const COMBO_INFO: Record<string, { name: string; text: string }> = {
  hail: { name: "Hail of bits", text: "Two more shots to the sides" },
  rail: { name: "Railgun", text: "Shots go through everything and do 30 % more damage" },
  storm: { name: "Ice storm", text: "Sparks jump twice as often, chilled viruses take 50 % more damage" },
  rockets: { name: "Search rockets", text: "Explosions are much larger" },
  swarm: { name: "Swarm", text: "Side shots do full damage" },
  shield: { name: "Protective ring", text: "Satellites catch enemy shots" },
  saw: { name: "Circular saw", text: "Satellites spin faster and hit almost twice as often" },
};
export const TRIAL_INFO = [
  { name: "Virus flood", text: "Almost twice as many viruses" },
  { name: "Bullet storm", text: "More and faster enemy shots" },
  { name: "Emergency mode", text: "Only a third of the integrity and no healing" },
];
export const DRIVE_NAMES = ["Floppy disk", "Hard disk", "Solid state drive", "Server RAID", "Mainframe"];
export const BOSS_NAMES = ["Boot virus", "Rootkit", "Ransomware", "Botnet", "Kernel panic"];
export const FOE_NAMES: Record<SweepFoeKind, string> = { bug: "Bug", spam: "Spam", spy: "Spyware", ring: "Pop-up", worm: "Worm", trojan: "Trojan", boss: "Boss" };
