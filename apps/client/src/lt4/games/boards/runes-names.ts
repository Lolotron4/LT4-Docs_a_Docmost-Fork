// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Runenwerkstatt": Namen, Beschreibungen (Übersetzungsschlüssel) und Farben.
import type { RuneDoor } from "@docmost/editor-ext";

export const RUNE_TEXT: Record<string, [name: string, about: string]> = {
  spark: ["Spark dart", "Fast and cheap."],
  shards: ["Ice shards", "Three shards in a fan, they slow enemies down."],
  ember: ["Ember ball", "Bursts on impact and sets everything around it on fire."],
  bubble: ["Soap ball", "Slow and big. Swallows enemy shots."],
  leaf: ["Boomerang leaf", "Flies through enemies and comes back to you."],
  swarm: ["Fireflies", "Four little lights that look for enemies on their own."],
  boulder: ["Rolling rock", "Heavy, bounces off walls and pushes enemies back."],
  bolt: ["Lightning", "Very fast, jumps on to three more enemies."],
  trap: ["Rune trap", "Lies on the floor and explodes when an enemy comes close."],
  blades: ["Circling blades", "Two blades circle around you for a while."],
  beam: ["Light beam", "Hits everything in a line at once."],
  star: ["Falling star", "Falls onto the enemy after a moment. Huge explosion."],
  sentry: ["Guard mushroom", "Stays where it is and shoots at enemies on its own."],
  vortex: ["Vortex orb", "Creeps forward, pulls enemies in and wears them down."],
  power: ["Force", "Much more damage."],
  swift: ["Haste", "Flies faster and farther, a little more damage."],
  pierce: ["Piercing", "Flies through enemies."],
  bounce: ["Ricochet", "Bounces off walls and flies longer."],
  fire: ["Fire seal", "Sets enemies on fire."],
  frost: ["Frost seal", "Slows enemies down."],
  thrift: ["Thrift", "The spell costs less mana, but is a little weaker."],
  venom: ["Poison seal", "Poisons enemies. Every hit makes the poison stronger."],
  storm: ["Storm seal", "Every hit jumps on to other enemies."],
  seek: ["Tracking", "The shot steers towards enemies."],
  giant: ["Giant growth", "Bigger shot, bigger explosion, more damage, but slower."],
  twin: ["Doubling", "One more shot at the same time, each a little weaker."],
  luck: ["Weak spot", "Sometimes hits two and a half times as hard."],
  split: ["Splinters", "Bursts into splinters on impact."],
  leech: ["Thread of life", "Hits heal you a little."],
  duo: ["Two at once", "The next two shots fly together."],
  trio: ["Three at once", "The next three shots fly together."],
  fuse: ["Blasting fuse", "When the next shot hits, it releases the shot after it."],
  clock: ["Time fuse", "Half a second after firing, the next shot releases the one after it and flies on."],
};
export const WAND_TEXT: Record<string, [name: string, about: string]> = {
  birch: ["Birch wand", "Solid and simple."],
  willow: ["Willow switch", "Short but very quick."],
  oak: ["Oak club", "Slow, lots of mana, 25 % more damage."],
  reed: ["Reed pipe", "Scatters, but its shots look for their target."],
  coral: ["Coral staff", "The first spell of each round is cast twice."],
  glass: ["Glass wand", "Little mana, 60 % more damage."],
  brass: ["Brass clockwork", "Many sockets in quick succession, then a long pause."],
  antler: ["Antler staff", "Strong in everything, its shots go through one enemy."],
  comet: ["Comet staff", "Eight sockets and a lot of mana."],
};
export const RELIC_TEXT: Record<string, [name: string, about: string, icon: string]> = {
  heart: ["Stone heart", "30 more life", "M12 20C5 15 3 11 3 8a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 3-2 7-9 12zM8 9l3 3-1 3"],
  boots: ["Felt boots", "You walk 14 % faster", "M8 3v11l-4 3v4h7l2-3h6v-4h-5V3z"],
  spring: ["Mana spring", "Mana comes back 30 % faster", "M4 20h16M6 16c0-6 12-6 12 0M12 12V4M8 7l4-4 4 4"],
  flask: ["Belly flask", "40 more mana in every wand", "M10 3h4M11 3v6a6 6 0 1 0 2 0V3M6 15h12"],
  lens: ["Burning lens", "12 % chance of a critical hit", "M10 10m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0M15 15l6 6M8 9l3-2"],
  purse: ["Hamster purse", "40 % more gold", "M8 7c-7 6-5 13 4 13s11-7 4-13zM8 7h8M9 3l1 4M15 3l-1 4M12 11v5"],
  moss: ["Healing moss", "7 life after every room", "M4 18c0-6 4-6 5-10 2 3 5 2 6 6 2-1 5 0 5 4zM12 18v-5"],
  thorns: ["Thorn cloak", "Whoever touches you gets hurt", "M12 2l2 7 7-2-5 5 5 5-7-2-2 7-2-7-7 2 5-5-5-5 7 2z"],
  cloak: ["Swallow cloak", "You can dodge almost twice as often", "M3 5c6 0 8 4 9 8 1-4 3-8 9-8-1 8-5 12-9 14C8 17 4 13 3 5z"],
  shell: ["Snail shell", "Blocks one hit every 12 seconds", "M12 21a9 9 0 1 1 9-9c0 3-5 4-7 2s0-5-2-5-4 3-2 5"],
  coal: ["Eternal coal", "Fire burns 60 % stronger", "M5 20l-2-6 5-4 4 2 5-3 4 6-3 5zM10 7c0-3 3-2 2-5M15 6c0-2 2-1 2-3"],
  icicle: ["Icicle", "Frost lasts 60 % longer", "M5 3h14l-3 8-2-4-2 14-3-12-1 3z"],
  prism: ["Prism", "Every shot goes through one enemy and bounces once", "M12 4L3 19h18zM2 11l7 0M15 11l7-3M16 13l6 1"],
  hourglass: ["Pocket hourglass", "After dodging you cast twice as fast for a moment", "M6 3h12M6 21h12M7 3c0 6 10 12 10 18M17 3c0 6-10 12-10 18"],
  magnet: ["Heart magnet", "Hearts fly to you and heal more", "M5 4v8a7 7 0 0 0 14 0V4h-4v8a3 3 0 0 1-6 0V4zM5 8h4M15 8h4"],
  bell: ["Echo bell", "Every fifth spell is free and 50 % stronger", "M6 17c2-2 2-4 2-7a4 4 0 0 1 8 0c0 3 0 5 2 7zM10 20h4M3 8c0-2 1-4 2-5M21 8c0-2-1-4-2-5"],
  feather: ["Ash feather", "Once per room you get up again with 40 % life", "M4 21C6 10 12 4 20 3c0 9-5 14-13 14M7 17L15 8"],
  crown: ["Heavy crown", "20 % more damage, but you take 15 % more too", "M3 8l4 5 5-8 5 8 4-5-2 11H5zM5 22h14"],
};
export const DOOR_TEXT: Record<RuneDoor, [name: string, about: string, icon: string]> = {
  rune: ["Rune", "Fight for one of three runes", "🔷"],
  wand: ["Wand", "Fight for one of three wands", "🪄"],
  relic: ["Relic", "Fight for one of three relics", "🏺"],
  elite: ["Champion", "Hard fight against a champion. Better reward and more gold", "💀"],
  shop: ["Trader", "No fight. Buy runes, a wand or a relic", "🪙"],
  rest: ["Campfire", "No fight. Heal or grow stronger", "🔥"],
  boss: ["Boss", "The guardian of this region is waiting", "👑"],
};
export const REGIONS = ["Moss garden", "Clockwork cellar", "Star observatory"];
export const BOSS_NAMES: Record<string, string> = { toad: "The toad king", spider: "The clockwork spider", warden: "The last observer" };
export const KIND_NAMES = { shot: "Projectile", boost: "Booster", link: "Connector" } as const;
export const RARE_NAMES = ["Common", "Rare", "Very rare"];
export const RARE_COLORS = ["#8d99ae", "#4dabf7", "#f59f00"];
/** Farben der drei Runenarten; dazu hat jede Art eine eigene Form */
export const KIND_COLORS = { shot: "#ffb454", boost: "#5fd6b4", link: "#c79bff" } as const;

/** Farbe eines Geschosses auf dem Spielfeld */
export const SHOT_COLORS: Record<string, string> = {
  spark: "#ffd66b", shards: "#8fe3ff", ember: "#ff8a3d", bubble: "#b8f0ff", leaf: "#8fe07a", swarm: "#e6ff7a", boulder: "#b9a48c", bolt: "#a5c8ff", trap: "#ffb03a", blades: "#dfe7f5",
  beam: "#fff3b0", star: "#ffc93c", sentry: "#ff9d9d", vortex: "#b48cff",
};
/** Zeichen der Runen auf einem Feld von 24 × 24 */
export const RUNE_PATHS: Record<string, string> = {
  spark: "M5 19L19 5M11 5h8v8",
  shards: "M12 3l2 9-2 9-2-9zM3 7l6 6M21 7l-6 6",
  ember: "M12 3c4 5 6 7 6 11a6 6 0 0 1-12 0c0-3 2-4 3-7 1 2 2 2 3 3z",
  bubble: "M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M8 11a5 5 0 0 1 4-3",
  leaf: "M4 20C4 9 10 4 20 4c0 10-5 16-16 16zM4 20L14 10",
  swarm: "M5 7h2M16 5h2M7 17h2M18 15h2M7 7c4-3 6 0 9-2M9 17c4 2 6-3 9-2",
  boulder: "M6 19l-3-6 4-7 8-2 6 6-2 8zM9 9l4 3-2 4",
  bolt: "M13 2L5 13h6l-1 9 9-12h-6z",
  trap: "M12 3l9 16H3zM12 9v5M12 16v1",
  blades: "M10 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0M12 3a9 9 0 0 1 9 9M12 21a9 9 0 0 1-9-9M12 3l-3 2M12 21l3-2",
  beam: "M3 12h18M17 8l4 4-4 4M3 7v10M7 9v6",
  star: "M12 2l2.6 6.600L21 9l-5 4.400L17.6 21 12 17l-5.6 4L8 13.4 3 9l6.4-.4z",
  sentry: "M4 11a8 7 0 0 1 16 0zM9 11v9h6v-9M9 7h1M14 7h1",
  vortex: "M12 12c2-1 3 1 2 3-2 3-7 1-7-3 0-5 5-7 9-5 5 3 5 9 1 13",
  power: "M5 13l7-8 7 8M5 20l7-8 7 8",
  swift: "M4 7h9M2 12h13M4 17h9M15 7l5 5-5 5",
  pierce: "M3 12h18M16 7l5 5-5 5M9 4v5M9 15v5",
  bounce: "M3 6l6 12 6-12 5 9M20 9v6h-6",
  fire: "M9 21c-4-2-5-7-1-10 0 2 1 3 2 3 0-4 1-8 5-11-1 5 4 7 4 12 0 3-2 5-4 6M12 21c-2-2 0-4 1-5 1 2 2 3 1 5",
  frost: "M12 3v18M4 7.500l16 9M20 7.500l-16 9M9 4l3 3 3-3M9 20l3-3 3 3",
  thrift: "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11zM9 14h6",
  venom: "M8 3h8M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8",
  storm: "M7 13a4 4 0 0 1 0-8 5 5 0 0 1 10 1 3.5 3.5 0 0 1 0 7M13 10l-3 5h4l-3 6",
  seek: "M2 12c5-8 15-8 20 0-5 8-15 8-20 0zM9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0",
  giant: "M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6M9 9h6v6H9z",
  twin: "M4 17L14 5M10 20L20 8M8 5h6v6M20 14V8h-6",
  luck: "M5 12a7 7 0 1 0 14 0a7 7 0 1 0-14 0M12 2v6M12 16v6M2 12h6M16 12h6",
  split: "M12 21v-8M12 13L5 5M12 13l7-8M12 13V3M5 10V5h5M19 10V5h-5",
  leech: "M12 20C5 15 3 11 3 8a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 3-2 7-9 12zM7 11h3l2-3 2 5 1-2h2",
  duo: "M8 4v16M16 4v16M8 12h8",
  trio: "M5 5v14M12 5v14M19 5v14M5 12h14",
  fuse: "M3 12h7M10 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M21 5l-3 3M21 19l-3-3M20 12h2",
  clock: "M4 13a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 9v4l3 2M9 2h6M12 2v3",
};
