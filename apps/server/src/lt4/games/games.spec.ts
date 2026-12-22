// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { cleanOptions, engineOf, GAMES } from './registry';
import { GameEngine, range, Rng } from './types';
import { legalMoves, perft } from './engines/chess';
import { checkersMoves } from './engines/checkers';
import { backgammonSteps } from './engines/backgammon';
import { bestRank, compareRank } from './engines/poker';
import { findStage, STAGES } from './engines/stages';
import { countSolutions, generate } from './engines/sudoku';
import { BORDERS } from './engines/conquest';
import { FIELDS, LINKS } from './engines/barricade';
import { simulate } from './engines/pool';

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

/** Spielt eine ganze Partie nur mit Computer-Zügen, Zustand geht wie im Betrieb durch JSON. */
function playout(e: GameEngine, players: number, options: any, seed: number) {
  const rng = seeded(seed);
  let now = 1000;
  let s = e.setup(players, cleanOptions(e, options), rng, now);
  let moves = 0;
  while (!e.result(s)) {
    s = JSON.parse(JSON.stringify(s));
    const active = e.active(s);
    expect(active.length).toBeGreaterThan(0);
    const seat = active[rng.int(active.length)];
    now += 100;
    e.move(s, seat, JSON.parse(JSON.stringify(e.auto(s, seat, rng))), rng, now);
    if (moves % 7 === 0) for (const v of [null, ...range(players)]) JSON.stringify(e.view(s, v));
    if (++moves > 20000) throw new Error(e.id + ' does not end');
  }
  expect(e.active(s)).toEqual([]);
  const r = e.result(s)!;
  expect(r.winners.every((w) => w >= 0 && w < players)).toBe(true);
  if (r.scores) expect(r.scores).toHaveLength(players);
  return { s, moves };
}

describe('Mini-Games: ganze Partien', () => {
  for (const e of GAMES) {
    const counts = [...new Set([e.min, Math.min(e.max, Math.max(e.min, 3)), e.max])];
    for (const n of counts) {
      it(`${e.id} mit ${n}`, () => {
        for (let seed = 1; seed <= 2; seed++) {
          const o = Object.fromEntries(Object.entries(e.options ?? {}).map(([k, v]) => [k, v[seed % v.length]]));
          if (e.id === 'hangman') o.source = n === 1 || seed === 2 ? 'list' : 'players';
          playout(e, n, o, seed);
        }
      }, 60_000);
    }
  }
});

describe('Mini-Games: Regeln', () => {
  it('Schach: bekannte Zugzahlen', () => {
    const s = engineOf('chess').setup(2, {}, seeded(1), 0);
    expect([1, 2, 3].map((d) => perft(s, d))).toEqual([20, 400, 8902]);
    // "Kiwipete": Rochaden, en passant, Fesselungen
    const kiwi = {
      board: 'r...k..rp.ppqpb.bn..pnp....PN....p..P.....N..Q.pPPPBBPPPR...K..R', turn: 0 as const, castle: 'KQkq', ep: -1,
    };
    expect([1, 2, 3].map((d) => perft(kiwi, d))).toEqual([48, 2039, 97862]);
    // Umwandlungen
    const promo = {
      board: 'r...k..rPppp.ppp.b...nbNnP......BBP.P...q....N..Pp.P..PPR..Q.RK.', turn: 0 as const, castle: 'kq', ep: -1,
    };
    expect([1, 2, 3].map((d) => perft(promo, d))).toEqual([6, 264, 9467]);
  });

  it('Schach: Schäfermatt', () => {
    const e = engineOf('chess');
    const s = e.setup(2, {}, seeded(1), 0);
    const sq = (n: string) => 'abcdefgh'.indexOf(n[0]) + (8 - Number(n[1])) * 8;
    ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7'].forEach((m, i) =>
      e.move(s, i % 2, { from: sq(m.slice(0, 2)), to: sq(m.slice(2)) }, seeded(1), 0),
    );
    expect(e.result(s)).toEqual({ winners: [0], reason: 'Checkmate' });
    expect(legalMoves(s)).toEqual([]);
  });

  it('Dame: Schlagzwang und Mehrfachschlag', () => {
    const b = Array(64).fill('.');
    b[49] = 'w'; // b2
    b[42] = 'b'; // c3
    b[28] = 'b'; // e5
    b[63 - 7] = 'w'; // a1 kann nicht schlagen
    expect(checkersMoves(b.join(''), 0)).toEqual([{ path: [49, 35, 21], takes: [42, 28] }]);
  });

  it('Backgammon: nur der höhere Würfel, wenn nur einer geht', () => {
    const points = Array(24).fill(0);
    points[23] = 1;
    points[23 - 11] = -2; // 5+6 blockiert
    points[0] = 1;
    const steps = backgammonSteps({ points, bar: [0, 0], off: [0, 0] }, 0, [6, 5]);
    expect(steps).toEqual([{ from: 23, die: 6, to: 17 }]);
  });

  it('Poker: Rangfolge der Hände', () => {
    const c = (t: string) => t.split(' ').map((x) => '♠♥♦♣'.indexOf(x[0]) * 13 + '23456789TJQKA'.indexOf(x[1]));
    const hands = ['♠2 ♥4 ♦6 ♣8 ♠T', '♠2 ♥2 ♦6 ♣8 ♠T', '♠2 ♥2 ♦6 ♣6 ♠T', '♠2 ♥2 ♦2 ♣8 ♠T', '♠A ♥2 ♦3 ♣4 ♠5', '♠2 ♥3 ♦4 ♣5 ♠6',
      '♠2 ♠4 ♠6 ♠8 ♠T', '♠2 ♥2 ♦2 ♣8 ♠8', '♠2 ♥2 ♦2 ♣2 ♠T', '♠2 ♠3 ♠4 ♠5 ♠6'].map((h) => bestRank(c(h)));
    for (let i = 1; i < hands.length; i++) expect(compareRank(hands[i], hands[i - 1])).toBeGreaterThan(0);
    expect(bestRank(c('♠A ♥A ♦K ♣K ♠Q ♥Q ♦2')).slice(0, 4)).toEqual([2, 12, 11, 10]);
  });

  it('Poker: Chips gehen nie verloren', () => {
    const e = engineOf('poker');
    for (let seed = 10; seed < 20; seed++) {
      const { s } = playout(e, 5, { chips: 500, hands: 0 }, seed);
      expect((s as any).stacks.reduce((a: number, b: number) => a + b, 0)).toBe(2500);
    }
  });

  it('Etappen: findet Auslagen mit Joker', () => {
    expect(findStage([5, 18, 100, 7, 20, 33, 2], STAGES[0])).not.toBeNull();
    expect(findStage([1, 2, 3, 4, 5, 6, 100], STAGES[2])).not.toBeNull();
    expect(findStage([1, 2, 3, 4, 5, 9, 100], STAGES[2])).toBeNull();
  });

  it('Sudoku: genau eine Lösung', () => {
    const { puzzle, solution } = generate(28, seeded(3));
    expect(countSolutions(puzzle)).toBe(1);
    expect(solution.every((v) => v >= 1 && v <= 9)).toBe(true);
  });

  it('Spielbretter sind zusammenhängend', () => {
    for (const links of [BORDERS, LINKS]) {
      const seen = new Set([0]);
      for (const i of seen) links[i].forEach((j) => seen.add(j));
      expect(seen.size).toBe(links.length);
    }
    expect(FIELDS.filter((f) => f.c === 'B')).toHaveLength(10);
  });

  it('Billard: gerader Stoß versenkt die Kugel, keine Kugel verschwindet', () => {
    const balls = range(16).map((i) => ({ x: 0, y: 0, on: i < 2 }));
    balls[0] = { x: 300, y: 250, on: true };
    balls[1] = { x: 150, y: 125, on: true };
    const r = simulate(balls, Math.atan2(-125, -150), 0.6);
    expect(r.first).toBe(1);
    expect(r.pocketed).toContain(1);
  });
});

describe('Mini-Games: nichts Verdecktes verraten', () => {
  const rng = seeded(5);
  const start = (id: string, n: number, o = {}) => {
    const e = engineOf(id);
    return { e, s: e.setup(n, cleanOptions(e, o), rng, 0) };
  };
  it('Handkarten und Decks', () => {
    for (const id of ['poker', 'colors', 'stacks', 'stages', 'elevens']) {
      const { e, s } = start(id, 3);
      const v = e.view(s, 1);
      if (id !== 'poker') expect(v.hands).toBeUndefined();
      expect(Array.isArray(v.deck)).toBe(false);
      if (id !== 'poker') expect(v.hand).toEqual(s.hands[1]);
      else expect(v.cards[0]).toEqual([null, null]);
      if (id !== 'poker') expect(e.view(s, null).hand).toEqual([]);
    }
  });
  it('Schiffe, Wort, Antworten, Lösung', () => {
    const b = start('battleship', 2);
    b.e.move(b.s, 0, b.e.auto(b.s, 0, rng), rng, 0);
    expect(b.e.view(b.s, 0).boards[0].ships).toHaveLength(5);
    expect(b.e.view(b.s, 1).boards[0].ships).toHaveLength(0);
    const h = start('hangman', 2);
    h.e.move(h.s, 0, { word: 'Straße' }, rng, 0);
    expect(h.e.view(h.s, 1).mask).toEqual(Array(7).fill(null));
    expect(JSON.stringify(h.e.view(h.s, 1))).not.toContain('STRASSE');
    const c = start('categories', 2);
    c.e.move(c.s, 0, { t: 'draft', a: ['geheim'] }, rng, 1);
    expect(JSON.stringify(c.e.view(c.s, 1))).not.toContain('geheim');
    const su = start('sudoku', 2);
    expect(su.e.view(su.s, 0).solution).toBeNull();
    const p = start('pairs', 2);
    expect(p.e.view(p.s, 0).cards.every((x: any) => x === null)).toBe(true);
  });
});
