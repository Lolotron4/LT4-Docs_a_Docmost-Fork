// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Karten-Wesen": alle Karten, Leitwesen und fertigen Decks. Namen, Texte und Werte sind eigene.
//
// Eine neue Karte ist nur ein Eintrag in DUEL_CARDS: Was sie tut, steht in enter/bye/dusk als Liste kleiner
// Schritte, die duel.ts ausführt. Dazu kommen das Bild (boards/duel-art.tsx) und die Übersetzungen.
export type DuelSchool = 'ember' | 'root' | 'tide' | 'volt';
export const DUEL_SCHOOLS: DuelSchool[] = ['ember', 'root', 'tide', 'volt'];

/**
 * guard: muss zuerst angegriffen werden · swift: greift sofort an · shield: der erste Treffer zählt nicht ·
 * twice: zwei Angriffe pro Zug · hidden: kein Ziel, bis es angreift · venom: Verletzte Wesen sterben ·
 * drain: Schaden heilt das eigene Leitwesen
 */
export type DuelTrait = 'guard' | 'swift' | 'shield' | 'twice' | 'hidden' | 'venom' | 'drain';
export const DUEL_TRAITS: DuelTrait[] = ['guard', 'swift', 'shield', 'twice', 'hidden', 'venom', 'drain'];

/** Was man beim Ausspielen als Ziel aussuchen darf */
export type DuelPick = 'any' | 'creature' | 'foe' | 'mine';
/**
 * Wen ein Schritt trifft: pick = ausgesuchtes Ziel, self = das Wesen selbst, foes = alle gegnerischen Wesen,
 * mine = alle eigenen anderen Wesen, others = alle anderen Wesen, lead = eigenes Leitwesen, foeLead = gegnerisches,
 * rndFoe = zufälliges gegnerisches Wesen, rndAny = zufälliger Gegner samt Leitwesen, rndMine = zufälliges eigenes anderes Wesen
 */
export type DuelAim = 'pick' | 'self' | 'foes' | 'mine' | 'others' | 'lead' | 'foeLead' | 'rndFoe' | 'rndAny' | 'rndMine';
export type DuelStep =
  | { op: 'dmg' | 'heal'; to: DuelAim; n: number }
  | { op: 'buff'; to: DuelAim; a: number; h: number }
  | { op: 'give'; to: DuelAim; kw: DuelTrait }
  | { op: 'stun' | 'kill' | 'bounce'; to: DuelAim }
  | { op: 'draw'; n: number }
  | { op: 'energy'; n: number }
  | { op: 'grow'; n: number }
  | { op: 'summon'; id: string; n: number };

export interface DuelCard {
  id: string;
  name: string;
  text?: string;
  kind: 'creature' | 'spell';
  school: DuelSchool | 'all';
  cost: number;
  a: number;
  h: number;
  kw: DuelTrait[];
  pick?: DuelPick;
  /** beim Ausspielen (Zauber: die ganze Wirkung) */
  enter?: DuelStep[];
  /** wenn das Wesen stirbt */
  bye?: DuelStep[];
  /** am Ende des eigenen Zugs */
  dusk?: DuelStep[];
  /** andere eigene Wesen haben so viel mehr Angriff */
  aura?: number;
  /** eigene Zauber machen so viel mehr Schaden */
  magic?: number;
  /** nur einmal im Deck */
  unique?: boolean;
  /** entsteht nur im Spiel */
  token?: boolean;
}

type Extra = Partial<Omit<DuelCard, 'id' | 'name' | 'kind' | 'school' | 'cost' | 'a' | 'h'>>;
const creature = (school: DuelCard['school'], id: string, name: string, cost: number, a: number, h: number, x: Extra = {}): DuelCard => ({ id, name, kind: 'creature', school, cost, a, h, kw: [], ...x });
const spell = (school: DuelCard['school'], id: string, name: string, cost: number, text: string, enter: DuelStep[], pick?: DuelPick, x: Extra = {}): DuelCard => ({ id, name, kind: 'spell', school, cost, a: 0, h: 0, kw: [], text, enter, ...(pick ? { pick } : {}), ...x });

export const DUEL_CARDS: DuelCard[] = [
  // Für alle
  creature('all', 'pebble', 'Pebble Hopper', 1, 1, 3),
  creature('all', 'dartmouse', 'Dart Mouse', 1, 1, 1, { kw: ['swift'] }),
  creature('all', 'hedgehog', 'Thorn Hedgehog', 2, 3, 2),
  creature('all', 'woodlouse', 'Tank Woodlouse', 2, 1, 4, { kw: ['guard'] }),
  creature('all', 'lantern', 'Lantern Beetle', 2, 1, 2, { text: 'Entrance: draw a card.', enter: [{ op: 'draw', n: 1 }] }),
  creature('all', 'mushling', 'Walking Mushroom', 2, 2, 2, { text: 'Farewell: a Spore appears.', bye: [{ op: 'summon', id: 'spore', n: 1 }] }),
  creature('all', 'snail', 'Shield Snail', 3, 2, 3, { kw: ['shield'] }),
  creature('all', 'prowler', 'Night Prowler', 3, 4, 2, { kw: ['hidden'] }),
  creature('all', 'newt', 'Healing Newt', 3, 2, 3, { text: 'Entrance: heal a target by 3.', pick: 'any', enter: [{ op: 'heal', to: 'pick', n: 3 }] }),
  creature('all', 'toad', 'Poison Toad', 3, 1, 3, { kw: ['venom'] }),
  creature('all', 'leech', 'Moon Leech', 3, 2, 4, { kw: ['drain'] }),
  creature('all', 'packfox', 'Pack Fox', 3, 2, 2, { text: 'Your other creatures have +1 attack.', aura: 1 }),
  creature('all', 'owl', 'Rune Owl', 3, 2, 4, { text: 'Your spells deal 1 more damage.', magic: 1 }),
  creature('all', 'grumbler', 'Bridge Grumbler', 4, 3, 5, { kw: ['guard'] }),
  creature('all', 'thrower', 'Stone Thrower', 4, 3, 3, { text: 'Entrance: 2 damage to a target.', pick: 'any', enter: [{ op: 'dmg', to: 'pick', n: 2 }] }),
  creature('all', 'twintail', 'Twin Tail', 4, 2, 5, { kw: ['twice'] }),
  creature('all', 'sandworm', 'Sand Worm', 5, 5, 6),
  creature('all', 'mirrorcat', 'Mirror Cat', 5, 4, 3, { kw: ['swift', 'shield'] }),
  creature('all', 'cloudwhale', 'Cloud Whale', 6, 4, 6, { text: 'Entrance: heal your leader by 6.', enter: [{ op: 'heal', to: 'lead', n: 6 }] }),
  creature('all', 'moondeer', 'Moon Deer', 6, 4, 6, { unique: true, text: 'Dusk: your other creatures get +1/+1.', dusk: [{ op: 'buff', to: 'mine', a: 1, h: 1 }] }),
  creature('all', 'summit', 'Summit Colossus', 7, 6, 8, { kw: ['guard'] }),
  creature('all', 'timeeater', 'Time Eater', 9, 8, 8, { unique: true, text: 'Entrance: 3 damage to all enemy creatures.', enter: [{ op: 'dmg', to: 'foes', n: 3 }] }),
  spell('all', 'trade', 'Swap Meet', 3, 'Draw 2 cards.', [{ op: 'draw', n: 2 }]),
  spell('all', 'net', 'Throwing Net', 2, 'Return a creature to its owner’s hand.', [{ op: 'bounce', to: 'pick' }], 'creature'),
  spell('all', 'cheer', 'Cheering', 2, 'One of your creatures gets +2/+2.', [{ op: 'buff', to: 'pick', a: 2, h: 2 }], 'mine'),

  // Glut: schnell und direkt
  creature('ember', 'sparkimp', 'Spark Imp', 1, 2, 1, { text: 'Farewell: 1 damage to a random enemy.', bye: [{ op: 'dmg', to: 'rndAny', n: 1 }] }),
  spell('ember', 'dart', 'Ember Dart', 1, '2 damage to a target.', [{ op: 'dmg', to: 'pick', n: 2 }], 'any'),
  spell('ember', 'fury', 'Angry Spark', 1, 'One of your creatures gets +2 attack and Swift.', [{ op: 'buff', to: 'pick', a: 2, h: 0 }, { op: 'give', to: 'pick', kw: 'swift' }], 'mine'),
  creature('ember', 'ashpup', 'Ash Pup', 2, 2, 1, { kw: ['swift'] }),
  creature('ember', 'coalhound', 'Coal Hound', 3, 3, 3, { kw: ['swift'] }),
  creature('ember', 'smith', 'Forge Ghost', 3, 2, 3, { text: 'Entrance: one of your creatures gets +2 attack.', pick: 'mine', enter: [{ op: 'buff', to: 'pick', a: 2, h: 0 }] }),
  creature('ember', 'lavatoad', 'Lava Toad', 4, 4, 4, { text: 'Farewell: 1 damage to all enemy creatures.', bye: [{ op: 'dmg', to: 'foes', n: 1 }] }),
  spell('ember', 'fireball', 'Blazing Orb', 4, '5 damage to a target.', [{ op: 'dmg', to: 'pick', n: 5 }], 'any'),
  spell('ember', 'firerain', 'Rain of Sparks', 4, '2 damage to all enemy creatures.', [{ op: 'dmg', to: 'foes', n: 2 }]),
  creature('ember', 'steed', 'Fire Steed', 5, 5, 3, { kw: ['swift'] }),
  creature('ember', 'vulkan', 'Heart of the Volcano', 8, 7, 7, { unique: true, text: 'Dusk: 3 damage to a random enemy.', dusk: [{ op: 'dmg', to: 'rndAny', n: 3 }] }),

  // Wurzel: groß und zäh
  creature('root', 'seedling', 'Seed Courier', 1, 1, 3, { text: 'Entrance: heal your leader by 2.', enter: [{ op: 'heal', to: 'lead', n: 2 }] }),
  spell('root', 'bloom', 'Energy Blossom', 2, 'You permanently have 1 more energy, from your next turn on.', [{ op: 'grow', n: 1 }]),
  spell('root', 'overgrow', 'Overgrowth', 2, 'One of your creatures gets +1/+3 and Guard.', [{ op: 'buff', to: 'pick', a: 1, h: 3 }, { op: 'give', to: 'pick', kw: 'guard' }], 'mine'),
  creature('root', 'shepherd', 'Sprout Shepherd', 3, 2, 3, { text: 'Entrance: a Sprout appears.', enter: [{ op: 'summon', id: 'sprout', n: 1 }] }),
  creature('root', 'barkguard', 'Bark Guard', 3, 2, 5, { kw: ['guard'] }),
  spell('root', 'spring', 'Dew Spring', 3, 'Heal a target by 5. Draw a card.', [{ op: 'heal', to: 'pick', n: 5 }, { op: 'draw', n: 1 }], 'any'),
  spell('root', 'thorns', 'Thorn Vine', 3, '3 damage to a creature. A Sprout appears.', [{ op: 'dmg', to: 'pick', n: 3 }, { op: 'summon', id: 'sprout', n: 1 }], 'creature'),
  creature('root', 'fungusqueen', 'Fungus Queen', 5, 2, 6, { text: 'Dusk: a Spore appears.', dusk: [{ op: 'summon', id: 'spore', n: 1 }] }),
  spell('root', 'blessing', 'Forest Blessing', 5, 'All your creatures get +2/+2.', [{ op: 'buff', to: 'mine', a: 2, h: 2 }]),
  creature('root', 'mosscolossus', 'Moss Colossus', 6, 5, 7, { kw: ['guard'] }),
  creature('root', 'worldtree', 'World Tree', 8, 5, 10, { unique: true, kw: ['guard'], text: 'Dusk: heal your leader and your other creatures by 3.', dusk: [{ op: 'heal', to: 'lead', n: 3 }, { op: 'heal', to: 'mine', n: 3 }] }),

  // Gezeit: bremsen, zurückwerfen, nachziehen
  creature('tide', 'dripling', 'Dripling', 1, 1, 2, { text: 'Entrance: an enemy creature loses 1 attack.', pick: 'foe', enter: [{ op: 'buff', to: 'pick', a: -1, h: 0 }] }),
  creature('tide', 'pearl', 'Pearl Diver', 2, 2, 2, { text: 'Farewell: draw a card.', bye: [{ op: 'draw', n: 1 }] }),
  spell('tide', 'frostbreath', 'Frost Breath', 2, '2 damage to a creature and freeze it.', [{ op: 'dmg', to: 'pick', n: 2 }, { op: 'stun', to: 'pick' }], 'creature'),
  creature('tide', 'icejelly', 'Ice Jellyfish', 3, 2, 3, { text: 'Entrance: freeze an enemy creature.', pick: 'foe', enter: [{ op: 'stun', to: 'pick' }] }),
  creature('tide', 'coralguard', 'Coral Guard', 4, 2, 4, { kw: ['guard', 'shield'] }),
  creature('tide', 'ray', 'Current Ray', 4, 3, 5, { text: 'Your spells deal 1 more damage.', magic: 1 }),
  spell('tide', 'springtide', 'Spring Tide', 4, '1 damage to all enemy creatures and freeze them.', [{ op: 'dmg', to: 'foes', n: 1 }, { op: 'stun', to: 'foes' }]),
  spell('tide', 'bottle', 'Message in a Bottle', 5, 'Draw 3 cards.', [{ op: 'draw', n: 3 }]),
  spell('tide', 'maelstrom', 'Maelstrom', 5, 'Destroy a creature.', [{ op: 'kill', to: 'pick' }], 'creature'),
  creature('tide', 'kraken', 'Deep Sea Octopus', 6, 4, 5, { text: 'Entrance: return an enemy creature to its owner’s hand.', pick: 'foe', enter: [{ op: 'bounce', to: 'pick' }] }),
  creature('tide', 'leviathan', 'Moon Tide Serpent', 9, 7, 8, { unique: true, text: 'Entrance: 2 damage to all enemy creatures and freeze them.', enter: [{ op: 'dmg', to: 'foes', n: 2 }, { op: 'stun', to: 'foes' }] }),

  // Blitz: viele kleine Wesen, die einander stärken
  creature('volt', 'jitterbug', 'Jitter Beetle', 1, 1, 1, { kw: ['shield'] }),
  creature('volt', 'wireling', 'Wireling', 2, 2, 1, { text: 'Entrance: a Sparkling appears.', enter: [{ op: 'summon', id: 'sparkling', n: 1 }] }),
  creature('volt', 'rod', 'Lightning Rod', 2, 0, 5, { kw: ['guard'], text: 'Farewell: draw a card.', bye: [{ op: 'draw', n: 1 }] }),
  spell('volt', 'short', 'Short Circuit', 2, '1 damage to all enemy creatures.', [{ op: 'dmg', to: 'foes', n: 1 }]),
  creature('volt', 'coil', 'Coil Wolf', 3, 2, 3, { text: 'Dusk: a random other creature of yours gets a Shield.', dusk: [{ op: 'give', to: 'rndMine', kw: 'shield' }] }),
  spell('volt', 'swarm', 'Call the Swarm', 3, 'Three Sparklings appear.', [{ op: 'summon', id: 'sparkling', n: 3 }]),
  spell('volt', 'surge', 'Power Surge', 3, 'All your creatures get +1/+1.', [{ op: 'buff', to: 'mine', a: 1, h: 1 }]),
  spell('volt', 'chain', 'Chain Lightning', 3, '3 damage to a target and 1 damage to a random enemy.', [{ op: 'dmg', to: 'pick', n: 3 }, { op: 'dmg', to: 'rndAny', n: 1 }], 'any'),
  creature('volt', 'magnet', 'Magnet Guard', 4, 3, 3, { kw: ['guard', 'shield'] }),
  creature('volt', 'falcon', 'Thunder Falcon', 5, 3, 4, { kw: ['swift', 'twice'] }),
  creature('volt', 'titan', 'Storm Titan', 8, 6, 6, { unique: true, kw: ['shield', 'twice'], text: 'Entrance: 2 damage to all enemy creatures.', enter: [{ op: 'dmg', to: 'foes', n: 2 }] }),

  // Entstehen nur im Spiel
  creature('root', 'sprout', 'Sprout', 1, 0, 2, { token: true, kw: ['guard'] }),
  creature('all', 'spore', 'Spore', 1, 1, 1, { token: true }),
  creature('volt', 'sparkling', 'Sparkling', 1, 1, 1, { token: true }),
  spell('all', 'glimmer', 'Glimmer of Luck', 0, 'You have 1 more energy this turn.', [{ op: 'energy', n: 1 }], undefined, { token: true }),
];
const byId = new Map(DUEL_CARDS.map((c) => [c.id, c]));
export const duelCard = (id: string): DuelCard | undefined => byId.get(id);

export interface DuelPower {
  name: string;
  text: string;
  cost: number;
  pick?: DuelPick;
  steps: DuelStep[];
}
export interface DuelLeader {
  name: string;
  about: string;
  power: DuelPower;
  /** fertiges Deck */
  deck: string[];
}
const two = (...ids: string[]) => ids.flatMap((id) => [id, id]);
export const DUEL_LEADERS: Record<DuelSchool, DuelLeader> = {
  ember: {
    name: 'Kohla, the Ember Lizard', about: 'Fast creatures and a lot of direct damage.',
    power: { name: 'Flicker', text: '1 damage to a target.', cost: 2, pick: 'any', steps: [{ op: 'dmg', to: 'pick', n: 1 }] },
    deck: [...two('sparkimp', 'dart', 'ashpup', 'coalhound', 'hedgehog', 'lavatoad', 'fireball', 'steed'), 'packfox', 'smith', 'thrower', 'vulkan'],
  },
  root: {
    name: 'Borkan, the Bark Bear', about: 'Tough guards, healing and big creatures.',
    power: { name: 'Sow', text: 'A Sprout appears.', cost: 2, steps: [{ op: 'summon', id: 'sprout', n: 1 }] },
    deck: [...two('seedling', 'mushling', 'shepherd', 'barkguard', 'thorns', 'fungusqueen', 'mosscolossus'), 'grumbler', 'overgrow', 'blessing', 'sandworm', 'moondeer', 'worldtree'],
  },
  tide: {
    name: 'Nerit, the Deep Sea Serpent', about: 'Freezes and throws back creatures and always has cards in hand.',
    power: { name: 'Low Tide', text: 'An enemy creature loses 1 attack.', cost: 2, pick: 'foe', steps: [{ op: 'buff', to: 'pick', a: -1, h: 0 }] },
    deck: [...two('dripling', 'pearl', 'frostbreath', 'icejelly', 'coralguard', 'ray', 'kraken'), 'springtide', 'maelstrom', 'bottle', 'thrower', 'sandworm', 'leviathan'],
  },
  volt: {
    name: 'Zisch, the Storm Moth', about: 'A swarm of small creatures that make each other stronger.',
    power: { name: 'Charge Up', text: 'One of your creatures gets +1 attack.', cost: 2, pick: 'mine', steps: [{ op: 'buff', to: 'pick', a: 1, h: 0 }] },
    deck: [...two('jitterbug', 'wireling', 'rod', 'coil', 'swarm', 'surge', 'magnet', 'falcon'), 'chain', 'packfox', 'short', 'titan'],
  },
};

export const DUEL_DECK = 20;
export const duelCopies = (c: DuelCard) => (c.unique ? 1 : 2);
/** Karten, die in ein Deck dieser Schule dürfen, nach Kosten geordnet */
export const duelPool = (school: DuelSchool): DuelCard[] =>
  DUEL_CARDS.filter((c) => !c.token && (c.school === school || c.school === 'all')).sort((x, y) => x.cost - y.cost || Number(x.school === 'all') - Number(y.school === 'all'));
/** Ist das Deck fertig und erlaubt? */
export function duelDeckOk(school: DuelSchool, deck: unknown): deck is string[] {
  if (!Array.isArray(deck) || deck.length !== DUEL_DECK) return false;
  const pool = new Map(duelPool(school).map((c) => [c.id, c]));
  return deck.every((id) => typeof id === 'string' && pool.has(id) && deck.filter((x) => x === id).length <= duelCopies(pool.get(id)!));
}
