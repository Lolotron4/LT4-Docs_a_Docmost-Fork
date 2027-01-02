// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Karten-Wesen": Ablauf eines Duells. Leitwesen und Deck wählen (oder ein Deck Karte für Karte zusammenstellen),
// Startkarten tauschen, dann abwechselnd ziehen. Karten und Kampfregeln stehen in @docmost/editor-ext (duel.ts, duel-cards.ts).
import {
  duelAct, DuelBattle, duelCard, duelCardWorth, duelCopies, duelDeckOk, DUEL_DECK, DUEL_LEADERS, duelPool, DuelSchool, DUEL_SCHOOLS, DuelSide, duelThink, startDuelTurn,
} from '@docmost/editor-ext';
import { fail, GameEngine, index, log, LogEntry, pick, range, Rng, shuffle } from '../types';

interface Prep {
  lead: DuelSchool | null;
  deck: string[];
  /** drei Karten zur Auswahl beim Zusammenstellen */
  offer: string[];
  ready: boolean;
}
export interface DuelState extends DuelBattle {
  phase: 'choose' | 'swap' | 'play';
  draft: boolean;
  life: number;
  level: string;
  /** Sekunden pro Zug, 0 = ohne */
  limit: number;
  until: number | null;
  first: number;
  prep: Prep[];
  /** Nummer des Zugs, damit die Oberfläche nur Neues zeigt */
  step: number;
  log: LogEntry[];
}

function offer(lead: DuelSchool, deck: string[], rng: Rng): string[] {
  const free = duelPool(lead).filter((c) => deck.filter((id) => id === c.id).length < duelCopies(c));
  // Eigene Schule doppelt so oft, sonst sehen alle Decks gleich aus
  const pot = shuffle(free.flatMap((c) => (c.school === 'all' ? [c.id] : [c.id, c.id])), rng);
  return [...new Set(pot)].slice(0, 3);
}
/** Beste der drei Karten; achtet darauf, dass genug Billiges ins Deck kommt */
function favorite(p: Prep): number {
  const cheap = p.deck.filter((id) => duelCard(id)!.cost <= 3).length;
  const dear = p.deck.filter((id) => duelCard(id)!.cost >= 6).length;
  const rate = (id: string) => duelCardWorth(id) + (duelCard(id)!.cost <= 3 && cheap < 9 ? 1 : 0) - (duelCard(id)!.cost >= 6 && dear >= 4 ? 4 : 0);
  return p.offer.reduce((a, id, i) => (rate(id) > rate(p.offer[a]) ? i : a), 0);
}

function deal(s: DuelState, rng: Rng) {
  s.first = rng.int(2);
  s.sides = s.prep.map((p, i): DuelSide => {
    const deck = shuffle(p.deck, rng);
    const hand = deck.splice(0, i === s.first ? 3 : 4).map((id) => ({ u: ++s.uid, id }));
    return { lead: p.lead!, hp: s.life, max: s.life, energy: 0, cap: 0, hand, deck, board: [], used: false, tired: 0 };
  });
  for (const p of s.prep) p.ready = false;
  s.phase = 'swap';
}

export const duel: GameEngine<DuelState> = {
  id: 'duel',
  min: 2,
  max: 2,
  local: 'hidden',
  bots: true,
  options: { decks: ['ready', 'draft'], life: [25, 15], level: ['medium', 'easy', 'hard'], limit: [0, 60, 90, 120] },
  setup: (n, o) => ({
    phase: 'choose', draft: o.decks === 'draft', life: Number(o.life), level: String(o.level), limit: Number(o.limit), until: null, first: 0,
    prep: range(n).map(() => ({ lead: null, deck: [], offer: [], ready: false })),
    sides: [], turn: 0, round: 0, uid: 0, fx: [], over: false, step: 0, log: [],
  }),
  active(s) {
    if (s.over) return [];
    return s.phase === 'play' ? [s.turn] : range(s.prep.length).filter((i) => !s.prep[i].ready);
  },
  move(s, seat, m, rng, now) {
    const p = s.prep[seat];
    if (s.phase === 'choose') {
      if (p.ready) fail('Wait for the others');
      if (m?.t === 'choose' && !p.lead) {
        if (!DUEL_SCHOOLS.includes(m.lead)) fail();
        if (!s.draft) {
          if (m.deck !== undefined && !duelDeckOk(m.lead, m.deck)) fail('This deck is not allowed');
          p.deck = [...(m.deck ?? DUEL_LEADERS[m.lead as DuelSchool].deck)];
          p.ready = true;
        } else p.offer = offer(m.lead, [], rng);
        p.lead = m.lead;
      } else if (p.lead && (m?.t === 'draft' || m?.t === 'fill')) {
        do {
          p.deck.push(p.offer[m.t === 'draft' ? index(m.i, p.offer.length) : favorite(p)]);
          p.offer = p.deck.length < DUEL_DECK ? offer(p.lead, p.deck, rng) : [];
        } while (m.t === 'fill' && p.offer.length);
        p.ready = !p.offer.length;
      } else fail();
      if (s.prep.every((x) => x.ready)) deal(s, rng);
      return;
    }
    if (s.phase === 'swap') {
      if (m?.t !== 'swap' || !Array.isArray(m.u) || p.ready) fail();
      const side = s.sides[seat];
      const out = side.hand.filter((c) => m.u.includes(c.u));
      // Erst neue Karten, dann die alten zurück: niemand bekommt dieselbe Karte wieder
      side.hand = side.hand.map((c) => (out.includes(c) ? { u: ++s.uid, id: side.deck.shift()! } : c));
      side.deck = out.length ? shuffle([...side.deck, ...out.map((c) => c.id)], rng) : side.deck;
      p.ready = true;
      if (!s.prep.every((x) => x.ready)) return;
      s.phase = 'play';
      s.sides[1 - s.first].hand.push({ u: ++s.uid, id: 'glimmer' });
      startDuelTurn(s, s.first, rng);
      log(s, s.first, 'begins');
      s.until = s.limit ? now + s.limit * 1000 : null;
      return;
    }
    const { round } = s;
    const error = duelAct(s, seat, m, rng, (who, k, v) => log(s, who, k, v));
    if (error) fail(error);
    s.step++;
    if (s.round !== round) s.until = s.limit ? now + s.limit * 1000 : null;
  },
  view(s, seat) {
    const base = { phase: s.phase, draft: s.draft, life: s.life, limit: s.limit, until: s.over ? null : s.until, log: s.log };
    if (s.phase === 'choose') {
      // Was die andere Seite wählt, bleibt bis zum Austeilen geheim
      return { ...base, ready: s.prep.map((p) => p.ready), mine: seat === null ? null : s.prep[seat], picked: s.prep.map((p) => p.deck.length) };
    }
    return {
      ...base,
      ready: s.prep.map((p) => p.ready), first: s.first, turn: s.turn, round: s.round, step: s.step, fx: s.fx, over: s.over,
      sides: s.sides.map(({ hand, deck, ...side }, i) => ({ ...side, hand: i === seat ? hand : [], cards: hand.length, deck: deck.length })),
    };
  },
  result(s) {
    if (!s.over) return null;
    const winners = [0, 1].filter((i) => s.sides[i].hp > 0);
    return { winners, scores: s.sides.map((x) => Math.max(0, x.hp)), reason: winners.length ? 'The leader of the other side is defeated' : 'Both leaders fell at the same time' };
  },
  deadline: (s) => (s.phase === 'play' && !s.over ? s.until : null),
  tick(s, now, rng) {
    if (s.phase !== 'play' || s.over || s.until === null || now < s.until) return false;
    log(s, s.turn, 'has run out of time');
    duelAct(s, s.turn, { t: 'end' }, rng, (who, k, v) => log(s, who, k, v));
    s.step++;
    s.until = now + s.limit * 1000;
    return true;
  },
  // Etwas Zeit, um zu sehen, was der Computer spielt
  botDelay: (s) => (s.phase === 'play' ? 1500 : 500),
  auto(s, seat, rng) {
    const p = s.prep[seat];
    if (s.phase === 'choose') return p.lead ? { t: 'fill' } : { t: 'choose', lead: pick(DUEL_SCHOOLS, rng) };
    if (s.phase === 'swap') return { t: 'swap', u: s.sides[seat].hand.filter((c) => duelCard(c.id)!.cost > 3).map((c) => c.u) };
    return duelThink(s, seat, s.level, rng);
  },
};
