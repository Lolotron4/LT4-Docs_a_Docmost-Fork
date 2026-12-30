// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Sternenwacht": Namen, Beschreibungen und Symbole der Aufrüstungen und Bosse (Übersetzungsschlüssel).

/** Name, Wirkung je Stufe, Symbol (Linien in 24 × 24), Farbe */
export const STAR_TEXT: Record<string, [name: string, about: string, icon: string, color: string]> = {
  cannon: ["Extra cannon", "One more barrel, together a good third more damage.", "M8 21V9l-2-2V3 M16 21V9l2-2V3 M8 14h8", "#4dabf7"],
  rate: ["Rapid fire", "Shoot about 15 % faster.", "M12 3v6 M7 6v5 M17 6v5 M12 13v8 M7 15v5 M17 15v5", "#4dabf7"],
  power: ["Stronger charge", "35 % more damage for everything you shoot.", "M13 2L5 13h6l-1 9 9-12h-6z", "#ffd43b"],
  spread: ["Side cannons", "Extra shots to both sides.", "M12 21V8 M12 21L5 6 M12 21l7-15 M9 8l3-4 3 4", "#4dabf7"],
  pierce: ["Piercing shots", "Every shot flies through one more enemy.", "M12 22V3 M8 7l4-4 4 4 M5 13h5 M14 13h5 M5 17h5 M14 17h5", "#ffd43b"],
  rocket: ["Homing rockets", "Regularly launches a rocket that finds its own target.", "M12 2c4 4 4 9 3 14H9C8 11 8 6 12 2z M9 13l-4 4v3l4-2 M15 13l4 4v3l-4-2 M12 19v3", "#ff922b"],
  drone: ["Escort drone", "A small drone flies beside you and shoots too.", "M12 4v11 M9 15l3-11 3 11z M4 9v6 M2 13h4 M20 9v6 M18 13h4", "#69db7c"],
  crit: ["Targeting computer", "8 % chance of triple damage.", "M12 5a7 7 0 1 0 0 14a7 7 0 1 0 0-14 M12 2v6 M12 16v6 M2 12h6 M16 12h6", "#ffd43b"],
  burst: ["Shrapnel", "Destroyed enemies explode and hit their neighbors.", "M12 3v4 M12 17v4 M3 12h4 M17 12h4 M6 6l3 3 M15 15l3 3 M18 6l-3 3 M9 15l-3 3", "#ff922b"],
  frost: ["Cold shots", "20 % chance to slow enemies down so that they shoot less often.", "M12 2v20 M3.5 7l17 10 M20.5 7l-17 10 M9 4l3 3 3-3 M9 20l3-3 3 3", "#99e9f2"],
  engine: ["Better engine", "Your ship is 16 % faster.", "M7 3h10l-2 9H9z M10 15l-1 6 M12 15v7 M14 15l1 6", "#69db7c"],
  hull: ["Stronger hull", "One more life, for good.", "M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6-8 11-8 11z M12 10v6 M9 13h6", "#ff8787"],
  shield: ["Protective field", "Absorbs one hit and then recharges, faster with every level.", "M12 2l8 3v6c0 6-4 9-8 11-4-2-8-5-8-11V5z", "#99e9f2"],
  nova: ["Nova generator", "One nova now and one more after every level. Novas also get stronger.", "M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8 M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20", "#da77f2"],
  salvage: ["Salvage beam", "More capsules, and they come to you.", "M5 3v7a7 7 0 0 0 14 0V3 M5 7h4 M15 7h4 M9 3v7a3 3 0 0 0 6 0V3", "#69db7c"],
  barrier: ["Reinforced walls", "The walls withstand one more hit in every spot.", "M3 6h18v12H3z M3 12h18 M9 6v6 M15 12v6", "#adb5bd"],
  hunter: ["Interceptor", "35 % more damage to enemies in flight.", "M4 4l7 7 M4 4v5 M4 4h5 M20 12a8 8 0 1 1-8-8 M16 12a4 4 0 1 1-4-4", "#ffd43b"],
  repair: ["Repair", "Get one life back.", "M14 6a4 4 0 0 1 6 5l-9 9a2.5 2.5 0 0 1-4-4l9-9 M5 4l5 5 M4 5l2-2", "#ff8787"],
};
export const STAR_BOSS_NAMES: Record<string, string> = { queen: "Swarm Queen", prism: "Prism", ram: "Crusher", core: "World Core" };
/** Eingesammelte Kapseln */
export const STAR_DROPS: Record<string, { color: string; icon: string; text: string }> = {
  rapid: { color: "#4dabf7", icon: STAR_TEXT.power[2], text: "Faster fire!" },
  guard: { color: "#99e9f2", icon: STAR_TEXT.shield[2], text: "Shield!" },
  nova: { color: "#da77f2", icon: STAR_TEXT.nova[2], text: "Nova!" },
  life: { color: "#ff8787", icon: STAR_TEXT.hull[2], text: "Extra life!" },
};
