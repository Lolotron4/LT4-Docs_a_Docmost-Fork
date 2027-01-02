// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Namen für "Ewige Feinde" (Übersetzungsschlüssel).
export const AGES = ["Stone Age", "Antiquity", "Middle Ages", "Age of Gunpowder", "Modern Age", "Future"];
/** je Zeitalter: Nahkampf, Fernkampf, Speere, Schwere (und der Koloss) */
export const UNIT_NAMES = [
  ["Clubman", "Slinger", "Spear Hunter", "Mammoth Rider", ""],
  ["Legionary", "Archer", "Hoplite", "War Chariot", ""],
  ["Swordsman", "Crossbowman", "Halberdier", "Knight", ""],
  ["Fencer", "Musketeer", "Grenadier", "Field Cannon", ""],
  ["Infantryman", "Machine Gunner", "Anti-Tank Trooper", "Battle Tank", ""],
  ["Blade Droid", "Plasma Gunner", "Ion Lancer", "Combat Walker", "Colossus"],
].flat();
export const ROLE_HINTS = [
  "Cheap and fast. Strong against ranged units and spear carriers.",
  "Shoots over the heads of your own people. Weak when alone at the front.",
  "Strong against heavy units, strikes from the second row.",
  "Expensive, slow and tough. Spear carriers are its weakness.",
  "The strongest unit of all, and by far the most expensive.",
];
export const TOWER_NAMES = [
  ["Stone Thrower", "Spear Launcher", "Rock Sling"],
  ["Archer Tower", "Scorpion", "Onager"],
  ["Crossbow Tower", "Ballista", "Catapult"],
  ["Musket Battery", "Wall Cannon", "Mortar"],
  ["Machine Gun Nest", "Long-Barreled Gun", "Howitzer"],
  ["Laser Tower", "Railgun", "Plasma Launcher"],
].flat();
export const TOWER_HINTS = ["Fires fast at short range.", "Hits hard and shoots the farthest.", "Hits everyone close to its target."];
export const SPECIALS = ["Mammoth Stampede", "Rain of Arrows", "Great Feast", "Cannon Thunder", "Air Raid", "Orbital Beam"];
export const SPECIAL_HINTS = [
  "A herd tramples all enemies on the road.", "Arrows rain down on the enemies.", "Heals your troops and halves the damage they take for five seconds.",
  "Heavy shells hit random spots.", "Planes bomb the road from your side to the enemy gate.", "A beam from space burns its way along the road.",
];
export const SPECIAL_ICONS = ["🦣", "🏹", "🍗", "💣", "✈️", "🛰️"];
