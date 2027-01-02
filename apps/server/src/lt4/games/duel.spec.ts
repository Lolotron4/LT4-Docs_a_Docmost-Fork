// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { duelAct, DuelBattle, duelCard, DUEL_CARDS, duelCardError, duelDeckOk, DUEL_ENERGY, DUEL_HAND, DUEL_LEADERS, DUEL_SCHOOLS, DuelSchool, duelThink, DuelUnit } from '@docmost/editor-ext';
import { duel, DuelState } from './engines/duel';
import { cleanOptions } from './registry';
import { Rng } from './types';

function seeded(seed: number): Rng {
  let a = seed;
  return {
    int(n) {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
    },
  };
}
const rng = seeded(7);

/** Laufendes Duell mit voller Energie, Platz 0 ist dran. */
function battle(mine: string[], foes: string[], hand: string[] = [], lead: DuelSchool = 'ember'): DuelBattle {
  let uid = 100;
  const unit = (id: string, u: number): DuelUnit => {
    const c = duelCard(id)!;
    return { u, id, a: c.a, h: c.h, max: c.h, kw: [...c.kw], fresh: false, hits: 0, stun: false };
  };
  const side = (ids: string[], from: number, cards: string[]) => ({
    lead, hp: 20, max: 25, energy: 10, cap: 10, hand: cards.map((id) => ({ u: ++uid, id })), deck: Array(10).fill('pebble'), board: ids.map((id, i) => unit(id, from + i)), used: false, tired: 0,
  });
  return { sides: [side(mine, 1, hand), side(foes, 11, [])], turn: 0, round: 9, uid: 200, fx: [], over: false };
}
const play = (b: DuelBattle, id: string, to?: { s: number; u: number }) => duelAct(b, 0, { t: 'play', u: b.sides[0].hand.find((c) => c.id === id)!.u, to }, rng);
const hit = (b: DuelBattle, u: number, target: number) => duelAct(b, 0, { t: 'hit', u, to: { s: 1, u: target } }, rng);
const ids = (b: DuelBattle, s: number) => b.sides[s].board.map((x) => x.id);

describe('Karten-Wesen: Karten', () => {
  it('sind stimmig, fertige Decks sind erlaubt', () => {
    expect(new Set(DUEL_CARDS.map((c) => c.id)).size).toBe(DUEL_CARDS.length);
    expect(new Set(DUEL_CARDS.map((c) => c.name)).size).toBe(DUEL_CARDS.length);
    for (const c of DUEL_CARDS) {
      const steps = [...(c.enter ?? []), ...(c.bye ?? []), ...(c.dusk ?? [])];
      expect([c.id, !!c.text]).toEqual([c.id, steps.length > 0 || !!c.aura || !!c.magic]);
      expect([c.id, !!c.pick]).toEqual([c.id, steps.some((x) => 'to' in x && x.to === 'pick')]);
      for (const x of steps) {
        if (x.op === 'summon') expect(duelCard(x.id)?.token).toBe(true);
        // Die Zahl im Text ist die Zahl, mit der gerechnet wird
        if ('n' in x && x.n > 1 && x.op !== 'summon') expect([c.id, c.text]).toEqual([c.id, expect.stringContaining(String(x.n))]);
      }
    }
    for (const s of DUEL_SCHOOLS) expect([s, duelDeckOk(s, DUEL_LEADERS[s].deck)]).toEqual([s, true]);
  });

  it('prüft eigene Decks', () => {
    const { deck } = DUEL_LEADERS.ember;
    expect(duelDeckOk('root', deck)).toBe(false);
    expect(duelDeckOk('ember', deck.slice(1))).toBe(false);
    const swap = (id: string) => [id, id, ...deck.filter((x) => x !== id)].slice(0, 20);
    expect(duelDeckOk('ember', swap('pebble'))).toBe(true);
    expect(duelDeckOk('ember', swap('moondeer'))).toBe(false);
    expect(duelDeckOk('ember', swap('glimmer'))).toBe(false);
    expect(duelDeckOk('ember', [...Array(3).fill('pebble'), ...deck].slice(0, 20))).toBe(false);
    expect(duelDeckOk('ember', 'x')).toBe(false);
  });
});

describe('Karten-Wesen: Kampf', () => {
  it('Wache, Schild, Gift, Zehren, Doppelschlag, Getarnt', () => {
    let b = battle(['sandworm'], ['woodlouse', 'hedgehog']);
    expect(hit(b, 1, 0)).toBe('You must attack a creature with Guard first');
    expect(hit(b, 1, 11)).toBeNull();
    expect(ids(b, 1)).toEqual(['hedgehog']);
    expect(b.sides[0].board[0].h).toBe(5);
    expect(hit(b, 1, 0)).toBe('This creature cannot attack right now');

    b = battle(['toad', 'twintail'], ['sandworm', 'snail']);
    expect(hit(b, 1, 11)).toBeNull();
    expect([ids(b, 0), ids(b, 1)]).toEqual([['twintail'], ['snail']]);
    expect(hit(b, 2, 12)).toBeNull();
    expect(b.sides[1].board[0]).toMatchObject({ h: 3, kw: [] });
    expect(hit(b, 2, 12)).toBeNull();
    expect(b.sides[1].board[0].h).toBe(1);
    expect(hit(b, 2, 0)).toBe('This creature cannot attack right now');

    b = battle(['leech', 'prowler'], ['prowler']);
    expect(hit(b, 1, 11)).toBe('Choose a target');
    expect(hit(b, 1, 0)).toBeNull();
    expect([b.sides[0].hp, b.sides[1].hp]).toEqual([22, 18]);
    hit(b, 2, 0);
    expect(b.sides[0].board[1].kw).toEqual([]);
  });

  it('Karten kosten Energie, brauchen ein Ziel und dürfen nicht sofort angreifen', () => {
    const b = battle([], ['hedgehog'], ['fireball', 'steed', 'pebble', 'cheer']);
    expect(play(b, 'fireball')).toBe('Choose a target');
    expect(play(b, 'fireball', { s: 1, u: 0 })).toBeNull();
    expect([b.sides[1].hp, b.sides[0].energy]).toEqual([15, 6]);
    expect(duelCardError(b, 0, 'cheer')).toBe('There is no target for this spell');
    play(b, 'pebble');
    play(b, 'steed');
    const [pebble, steed] = b.sides[0].board;
    expect(hit(b, pebble.u, 0)).toBe('This creature cannot attack right now');
    expect(hit(b, steed.u, 0)).toBeNull();
    expect(play(b, 'cheer', { s: 0, u: pebble.u })).toBe('You do not have enough energy');
  });

  it('Auftritt, Abschied, Abend, Hilfe durch andere', () => {
    const b = battle(['fungusqueen', 'packfox', 'mushling'], ['hedgehog'], ['firerain', 'thrower', 'kraken']);
    expect(hit(b, 3, 11)).toBeNull();
    // 2 + 1 durch den Rudelfuchs; der Pilz hinterlässt eine Spore am selben Platz
    expect([ids(b, 0), ids(b, 1)]).toEqual([['fungusqueen', 'packfox', 'spore'], []]);
    expect(play(b, 'thrower')).toBe('Choose a target');
    expect(play(b, 'kraken')).toBeNull();
    duelAct(b, 0, { t: 'end' }, rng);
    expect(ids(b, 0)).toEqual(['fungusqueen', 'spore', 'packfox', 'spore', 'kraken']);
    expect(b.turn).toBe(1);
    expect(b.sides[1].hand).toHaveLength(1);
  });

  it('Erstarren kostet genau einen Angriff, Zurückwerfen legt die Karte auf die Hand', () => {
    const b = battle([], ['sandworm', 'hedgehog'], ['frostbreath', 'net'], 'tide');
    play(b, 'frostbreath', { s: 1, u: 11 });
    play(b, 'net', { s: 1, u: 12 });
    expect(b.sides[1].hand.map((c) => c.id)).toEqual(['hedgehog']);
    duelAct(b, 0, { t: 'end' }, rng);
    const attack = () => duelAct(b, 1, { t: 'hit', u: 11, to: { s: 0, u: 0 } }, rng);
    expect(attack()).toBe('This creature cannot attack right now');
    duelAct(b, 1, { t: 'end' }, rng);
    duelAct(b, 0, { t: 'end' }, rng);
    expect(attack()).toBeNull();
  });

  it('voller Tisch, volle Hand, leerer Stapel, Unentschieden', () => {
    const b = battle(Array(6).fill('sprout'), [], ['pebble', 'swarm']);
    expect(play(b, 'pebble')).toBe('There is no more room for creatures');
    expect(play(b, 'swarm')).toBe('There is no more room for creatures');
    b.sides[1].hand = Array.from({ length: DUEL_HAND }, (_, i) => ({ u: 900 + i, id: 'pebble' }));
    duelAct(b, 0, { t: 'end' }, rng);
    expect([b.sides[1].hand.length, b.sides[1].deck.length]).toEqual([DUEL_HAND, 9]);
    b.sides[0].deck = [];
    b.sides[0].hp = 3;
    duelAct(b, 1, { t: 'end' }, rng);
    expect(b.sides[0]).toMatchObject({ hp: 2, tired: 1, cap: DUEL_ENERGY });
    duelAct(b, 0, { t: 'end' }, rng);
    duelAct(b, 1, { t: 'end' }, rng);
    expect(b.over).toBe(true);
  });

  it('ein abgelehnter Zug verändert nichts', () => {
    const b = battle(['pebble'], ['woodlouse'], ['fireball']);
    const old = JSON.stringify(b);
    for (const m of [null, {}, { t: 'hit', u: 1 }, { t: 'hit', u: 1, to: { s: 0, u: 1 } }, { t: 'play', u: 5 }, { t: 'play', u: 101, to: { s: 7, u: 0 } }, { t: 'power', to: { s: 'x' } }]) {
      expect(typeof duelAct(b, 0, m, rng)).toBe('string');
    }
    expect(typeof duelAct(b, 1, { t: 'end' }, rng)).toBe('string');
    expect(JSON.stringify(b)).toBe(old);
  });
});

describe('Karten-Wesen: Ablauf', () => {
  const start = (o = {}): DuelState => duel.setup(2, cleanOptions(duel, o), rng, 0);

  it('wählen, tauschen, beginnen; Verdecktes bleibt geheim', () => {
    const s = start({ limit: 60 });
    duel.move(s, 0, { t: 'choose', lead: 'tide' }, rng, 0);
    expect(JSON.stringify(duel.view(s, 1))).not.toContain('tide');
    expect(() => duel.move(s, 0, { t: 'choose', lead: 'root' }, rng, 0)).toThrow();
    expect(() => duel.move(s, 1, { t: 'choose', lead: 'volt', deck: DUEL_LEADERS.ember.deck }, rng, 0)).toThrow('This deck is not allowed');
    duel.move(s, 1, { t: 'choose', lead: 'volt', deck: [...DUEL_LEADERS.volt.deck] }, rng, 0);
    expect(s.phase).toBe('swap');
    const [hand] = [s.sides[0].hand.map((c) => c.u)];
    duel.move(s, 0, { t: 'swap', u: hand.slice(0, 2) }, rng, 0);
    expect(s.sides[0].hand.map((c) => c.u).slice(2)).toEqual(hand.slice(2));
    expect(s.sides[0].hand.length + s.sides[0].deck.length).toBe(20);
    duel.move(s, 1, { t: 'swap', u: [] }, rng, 1000);
    expect(s.phase).toBe('play');
    expect(s.sides.map((x) => x.hand.length).sort()).toEqual([3, 5]);
    const v = duel.view(s, 0);
    expect(v.sides[1]).toMatchObject({ hand: [], cards: s.sides[1].hand.length, deck: s.sides[1].deck.length });
    expect(duel.view(s, null).sides[0].hand).toEqual([]);
    // Zeit um: der Zug endet von selbst
    expect(duel.deadline!(s)).toBe(61_000);
    expect(duel.tick!(s, 60_000, rng)).toBe(false);
    expect(duel.tick!(s, 62_000, rng)).toBe(true);
    expect([s.turn, s.until]).toEqual([1 - s.first, 122_000]);
  });

  it('Deck Karte für Karte: immer drei erlaubte Karten, am Ende ein gültiges Deck', () => {
    for (let k = 0; k < 20; k++) {
      const s = start({ decks: 'draft' });
      duel.move(s, 0, { t: 'choose', lead: 'root' }, rng, 0);
      const p = s.prep[0];
      while (!p.ready) {
        expect(new Set(p.offer).size).toBe(3);
        duel.move(s, 0, k % 2 ? { t: 'draft', i: k % 3 } : { t: 'fill' }, rng, 0);
      }
      expect(duelDeckOk('root', p.deck)).toBe(true);
    }
  });

  const match = (levels: string[], leads: DuelSchool[], seed: number) => {
    const r = seeded(seed);
    const s = duel.setup(2, cleanOptions(duel, {}), r, 0);
    leads.forEach((lead, i) => duel.move(s, i, { t: 'choose', lead }, r, 0));
    let n = 0;
    while (!s.over && ++n < 2000) {
      const seat = duel.active(s)[0];
      duel.move(s, seat, s.phase === 'play' ? duelThink(s, seat, levels[seat], r) : duel.auto(s, seat, r), r, 0);
    }
    return s;
  };

  it('der starke Computer schlägt den leichten', () => {
    let won = 0;
    for (let i = 0; i < 16; i++) won += Number(match(['hard', 'easy'], [DUEL_SCHOOLS[i % 4], DUEL_SCHOOLS[(i >> 2) % 4]], i).sides[1].hp <= 0);
    expect(won).toBeGreaterThanOrEqual(13);
  }, 60_000);

  if (process.env.DUEL_BALANCE) {
    it('Balance', () => {
      const N = Number(process.env.DUEL_BALANCE);
      const level = process.env.DUEL_LEVEL ?? 'medium';
      const out: string[] = [];
      const rate: Record<string, number> = {};
      let [first, games, rounds, max] = [0, 0, 0, 0];
      for (const a of DUEL_SCHOOLS) for (const c of DUEL_SCHOOLS) {
        if (a >= c) continue;
        let w = 0;
        for (let i = 0; i < N; i++) {
          const t0 = Date.now();
          const s = match([level, level], [a, c], i * 31 + 5);
          max = Math.max(max, (Date.now() - t0) / s.round);
          const win = s.sides[1].hp <= 0 ? 0 : 1;
          w += Number(win === 0);
          first += Number(win === s.first);
          games++;
          rounds += s.round;
        }
        out.push(`${a} vs ${c}: ${Math.round((w / N) * 100)}%`);
        rate[a] = (rate[a] ?? 0) + w / N / 3;
        rate[c] = (rate[c] ?? 0) + (1 - w / N) / 3;
      }
      const wins = { hardVsMedium: 0, mediumVsEasy: 0 };
      for (let i = 0; i < 60; i++) {
        const l = DUEL_SCHOOLS[i % 4];
        wins.hardVsMedium += Number(match(['hard', 'medium'], [l, l], i).sides[1].hp <= 0);
        wins.mediumVsEasy += Number(match(['medium', 'easy'], [l, l], i).sides[1].hp <= 0);
      }
      process.stdout.write(JSON.stringify({ out, rate, first: first / games, rounds: rounds / games, msPerTurn: max, wins }, null, 1) + '\n');
    }, 600_000);
  }
});
