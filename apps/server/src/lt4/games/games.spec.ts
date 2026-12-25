// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { cleanOptions, engineOf, GAMES } from './registry';
import { GameEngine, range, Rng } from './types';
import { legalMoves, perft } from './engines/chess';
import { checkersMoves } from './engines/checkers';
import { backgammonSteps } from './engines/backgammon';
import { bestRank, compareRank } from './engines/poker';
import { findStage, STAGES } from './engines/stages';
import { countSolutions, generate } from './engines/sudoku';
import { WORLDS } from './engines/conquest-maps';
import { canUndo, moveWithUndo, undoCount, undoMove, undoRng, UNDO_STEPS } from './undo';
import { FIELDS, LINKS } from './engines/barricade';
import { simulate } from './engines/pool';
import { rent } from './engines/estate';
import { layMines, solvable } from './engines/mines';
import { bitTask, blockAt, blockCells, blockFits, BLOCKS_W, lockBlock, newBlocksField, flipperTip, newPinballBall, newPinballTable, PINBALL_TABLES, pinballLayout, PinballRecorder, pinballTableOf, replayPinball, stepPinball } from '@docmost/editor-ext';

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

describe('Mini-Games: Rückgängig', () => {
  const plain = ({ undoLog, ...s }: any) => s;
  for (const e of GAMES.filter((x) => x.undo !== false && (x.bots || x.min === 1))) {
    it(`${e.id}: zurück bis zum Anfang, danach fällt der Zufall gleich`, () => {
      const players = e.bots ? Math.max(2, e.min) : 1;
      const o = e.id === 'hangman' ? { source: 'list' } : {};
      let s = e.setup(players, cleanOptions(e, o), seeded(3), 0);
      const stack: any[] = [];
      let first: { m: any; after: any } | null = null;
      for (let k = 0; k < 60 && !e.result(s) && stack.length < UNDO_STEPS; k++) {
        const seat = e.active(s)[0];
        if (seat !== 0) {
          const r = undoRng(s);
          e.move(s, seat, e.auto(s, seat, r), r, 50);
          continue;
        }
        const before = JSON.parse(JSON.stringify(plain(s)));
        const m = JSON.parse(JSON.stringify(e.auto(s, 0, seeded(k))));
        const had = undoCount(s);
        moveWithUndo(e, s, 0, m, 50);
        if (undoCount(s) === had) continue;
        stack.push(before);
        first ??= { m, after: JSON.parse(JSON.stringify(plain(s))) };
        s = JSON.parse(JSON.stringify(s));
      }
      // Kysely benennt Schlüssel mit Unterstrich beim Lesen um, der Stand ginge verloren
      expect(JSON.stringify(s)).not.toMatch(/"\w*_\w*":/);
      expect(undoCount(s)).toBe(stack.length);
      expect(stack.length).toBeGreaterThan(0);
      if (e.id !== 'pool') {
        for (const before of stack.reverse()) {
          s = undoMove(s);
          expect(plain(s)).toEqual(before);
        }
        expect(undoMove(s)).toBeNull();
        moveWithUndo(e, s, 0, first!.m, 50);
        expect(plain(JSON.parse(JSON.stringify(s)))).toEqual(first!.after);
      }
      for (const v of [0, null]) expect(JSON.stringify(e.view(s, v))).not.toContain('undoLog');
    });
  }

  it('nur allein oder gegen Computer', () => {
    const chess = engineOf('chess');
    const bot = { u: null, bot: true };
    expect(canUndo(chess, [{ u: 'a' }, bot])).toBe(true);
    expect(canUndo(chess, [{ u: 'a' }, { u: 'b' }])).toBe(false);
    // Wer mit jemandem gespielt hat, der aufgab, spielt weiter ohne Rückgängig
    expect(canUndo(chess, [{ u: 'a' }, { u: 'b', left: true }, bot])).toBe(false);
    expect(canUndo(chess, [{ u: 'a', left: true }, bot])).toBe(false);
    expect(canUndo(engineOf('pinball'), [{ u: 'a' }])).toBe(false);
  });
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
    for (const [n, clues] of [[4, 4], [6, 12], [9, 28], [12, 66], [16, 128]]) {
      const { puzzle, solution } = generate(clues, seeded(3), n);
      expect(countSolutions(puzzle)).toBe(1);
      expect(puzzle.filter(Boolean).length).toBeLessThan((n * n * 3) / 4);
      for (let k = 0; k < n; k++) {
        expect(new Set(solution.slice(k * n, k * n + n)).size).toBe(n);
        expect(new Set(range(n).map((r) => solution[r * n + k])).size).toBe(n);
      }
    }
  });

  it('Spielbretter sind zusammenhängend', () => {
    for (const links of [...Object.values(WORLDS).map((w) => w.borders), LINKS]) {
      const seen = new Set([0]);
      for (const i of seen) links[i].forEach((j) => seen.add(j));
      expect(seen.size).toBe(links.length);
    }
    expect(FIELDS.filter((f) => f.c === 'B')).toHaveLength(10);
  });

  it('Gipfelsturm: mehrere Figuren müssen ankommen', () => {
    const e = engineOf('barricade');
    const s = e.setup(2, cleanOptions(e, { pawns: 2 }), seeded(1), 0);
    const goal = FIELDS.findIndex((f) => f.c === 'G');
    const near = LINKS[LINKS[goal][0]].find((i) => i !== goal)!;
    Object.assign(s, { turn: 0, barriers: [], die: 2 });
    s.pawns[0] = [near, goal, -1, -1, -1];
    s.pawns[1][0] = goal;
    e.move(s, 0, { pawn: 0, to: goal }, seeded(1), 0);
    expect(e.result(s)).toEqual({ winners: [0], reason: 'All needed pawns are on the summit', scores: [2, 1] });
    // Auf dem Gipfel wird niemand geschlagen
    expect(s.pawns[1][0]).toBe(goal);
  });

  it('Stapel leer!: Stapel laufen je nach Regel hinauf oder hinunter', () => {
    const e = engineOf('stacks');
    const starts = (piles: string) => e.view(e.setup(2, cleanOptions(e, { piles }), seeded(1), 0), 0).build.map((b: any) => b.need);
    expect([starts('up'), starts('mixed'), starts('down')]).toEqual([[1, 1, 1, 1], [1, 1, 12, 12], [12, 12, 12, 12]]);
    const s = e.setup(2, cleanOptions(e, { piles: 'down' }), seeded(1), 0);
    s.hands[s.turn] = [12, 11, 10, 9, 8];
    e.move(s, s.turn, { from: 'hand', i: 0, pile: 0 }, seeded(1), 0);
    e.move(s, s.turn, { from: 'hand', i: 0, pile: 0 }, seeded(1), 0);
    expect(() => e.move(s, s.turn, { from: 'hand', i: 1, pile: 0 }, seeded(1), 0)).toThrow();
    expect(e.view(s, 0).build[0]).toMatchObject({ n: 11, need: 10 });
  });

  it('Häusermeer: Miete, Bauen und Tausch', () => {
    const e = engineOf('estate');
    const s = e.setup(3, cleanOptions(e, {}), seeded(1), 0);
    s.owner[1] = 0;
    s.owner[3] = 1;
    const single = rent(s, 1);
    expect(() => e.move(s, 0, { t: 'build', i: 1 }, seeded(1), 0)).toThrow();
    e.move(s, 0, { t: 'offer', to: 1, give: [], want: [3], money: 200 }, seeded(1), 0);
    expect(e.active(s)).toEqual([1]);
    e.move(s, 1, { t: 'answer', yes: true }, seeded(1), 0);
    expect([s.owner[3], s.money[0], s.money[1]]).toEqual([0, 1300, 1700]);
    expect(rent(s, 1)).toBe(single * 2);
    e.move(s, 0, { t: 'build', i: 1 }, seeded(1), 0);
    // gleichmäßig bauen, bebaute Straßen nicht tauschen
    expect(() => e.move(s, 0, { t: 'build', i: 1 }, seeded(1), 0)).toThrow();
    expect(() => e.move(s, 0, { t: 'offer', to: 1, give: [3], want: [], money: 0 }, seeded(1), 0)).toThrow();
    expect(rent(s, 1)).toBe(single * 5);
  });

  it('Häusermeer: Gegenangebote', () => {
    const e = engineOf('estate');
    const r = seeded(1);
    const start = () => {
      const s = e.setup(2, cleanOptions(e, {}), r, 0);
      s.owner[1] = 0;
      s.owner[3] = 1;
      return s;
    };
    const s = start();
    e.move(s, 0, { t: 'offer', to: 1, give: [], want: [3], money: 100 }, r, 0);
    e.move(s, 1, { t: 'counter', give: [3], want: [], money: -200 }, r, 0);
    expect(e.active(s)).toEqual([0]);
    expect(() => e.move(s, 0, { t: 'counter', give: [], want: [3], money: 99999 }, r, 0)).toThrow();
    e.move(s, 0, { t: 'answer', yes: true }, r, 0);
    expect([s.owner[3], s.money, s.turn, e.active(s)]).toEqual([0, [1300, 1700], 0, [0]]);

    // Der Computer nennt einen Preis, den er selbst annehmen würde, und feilscht nicht endlos
    const b = start();
    e.move(b, 0, { t: 'offer', to: 1, give: [], want: [3], money: 1 }, r, 0);
    const m = e.auto(b, 1, r);
    expect(m).toMatchObject({ t: 'counter', give: [3], want: [] });
    expect(m.money).toBeLessThan(-1);
    e.move(b, 1, m, r, 0);
    e.move(b, 0, { t: 'counter', give: [], want: [3], money: 1 }, r, 0);
    expect(e.auto(b, 1, r)).toEqual({ t: 'answer', yes: false });
    const c = start();
    e.move(c, 0, { t: 'offer', to: 1, give: [], want: [3], money: -m.money }, r, 0);
    expect(e.auto(c, 1, r)).toEqual({ t: 'answer', yes: true });

    for (let k = 0; k < 4; k++) e.move(b, k % 2 ? 0 : 1, { t: 'counter', give: k % 2 ? [] : [3], want: k % 2 ? [3] : [], money: 0 }, r, 0);
    expect(e.view(b, 0).canCounter).toBe(false);
    expect(() => e.move(b, 1, { t: 'counter', give: [3], want: [], money: 0 }, r, 0)).toThrow();
  });

  it('Minensuche: ohne Raten lösbar, Minen bleiben geheim', () => {
    const start = 7 * 16 + 8;
    const numbers = layMines(16, 14, 36, start, seeded(4));
    expect(numbers.filter((v) => v === 9)).toHaveLength(36);
    expect(numbers[start]).toBe(0);
    expect(solvable(numbers, 16, 14, start)).toBe(true);
    const e = engineOf('mines');
    const s = e.setup(2, cleanOptions(e, {}), seeded(2), 0);
    const v = e.view(s, 0);
    expect(v.answer).toBeNull();
    expect(v.shown).not.toContain(9);
    expect(v.numbers).toBeUndefined();
    s.numbers.forEach((n: number, i: number) => {
      if (n !== 9 && s.done[0] === null) e.move(s, 0, { t: 'open', i }, seeded(1), 5000);
    });
    expect(s.done).toEqual([5000, null]);
    e.move(s, 1, { t: 'open', i: s.numbers.indexOf(9) }, seeded(1), 100);
    expect(e.result(s)).toEqual({ winners: [0], reason: 'Field cleared' });
  });

  it('Blocksturz: volle Reihen, falsche Plätze werden abgelehnt', () => {
    const f = newBlocksField();
    const seed = 3;
    const kind = blockAt(seed, 0);
    expect(new Set(range(9).map((n) => blockAt(seed, n))).size).toBe(9);
    let y = 0;
    while (blockFits(f, kind, 0, 0, y + 1)) y++;
    expect(lockBlock(f, seed, 0, 0, y - 1)).toBe(false); // schwebt
    // unterste Reihe bis auf den Stein füllen
    const mine = blockCells(kind, 0).filter(([, dy]) => y + dy === 17).map(([dx]) => dx);
    for (let x = 0; x < BLOCKS_W; x++) if (!mine.includes(x)) f.cells[17 * BLOCKS_W + x] = 1;
    expect(lockBlock(f, seed, 0, 0, y)).toBe(true);
    expect(f.lines).toBe(1);
    expect(f.score).toBe(105);
    const e = engineOf('blocks');
    const s = e.setup(1, cleanOptions(e, { minutes: 3 }), seeded(1), 0);
    expect(() => e.move(s, 0, { t: 'put', from: 0, p: [[0, 0, 0]] }, seeded(1), 0)).toThrow();
    e.move(s, 0, { t: 'start' }, seeded(1), 1000);
    expect(e.deadline!(s)).toBe(181_000);
    expect(e.tick!(s, 181_000, seeded(1))).toBe(true);
    expect(e.result(s)!.scores).toEqual([0]);
  });

  it('Bit-Battle: Aufgaben stimmen, zu viele Zeilen beenden das Spiel', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      for (let n = 0; n < 300; n++) {
        const q = bitTask(9, n, 'ipv4', level);
        if (q.kind === 'bits') expect(Number(q.text)).toBe(q.answer);
        if (q.kind === 'decimal') expect(parseInt(q.text, 2)).toBe(q.answer);
        const [ip, prefix] = q.text.split('/');
        const mask = (p: number) => (p ? (0xffffffff << (32 - p)) >>> 0 : 0);
        if (q.kind === 'mask') {
          const p = Number(prefix.split(' ')[0]);
          const at = prefix.split('= ')[1].split('.').indexOf('?');
          expect((mask(p) >>> (24 - 8 * at)) & 255).toBe(q.answer);
        }
        const host = Number(ip.split('.')[3]);
        if (q.kind === 'network') expect((host & mask(Number(prefix))) >>> 0).toBe(q.answer);
        if (q.kind === 'broadcast') expect(host | (~mask(Number(prefix)) & 255)).toBe(q.answer);
        if (q.kind === 'hosts') expect(q.answer).toBe({ 25: 126, 26: 62, 27: 30, 28: 14, 29: 6, 30: 2 }[Number(prefix)]);
      }
    }
    const e = engineOf('bitbattle');
    const s = e.setup(1, cleanOptions(e, { mode: 'binary', level: 'hard' }), seeded(1), 0);
    e.move(s, 0, { t: 'start' }, seeded(1), 1000);
    const q = bitTask(s.seed, 0, 'binary', 'hard');
    e.move(s, 0, { t: 'solve', id: 0, a: q.answer + 1 }, seeded(1), 1100);
    expect(s.runs[0].solved).toBe(0);
    e.move(s, 0, { t: 'solve', id: 0, a: q.answer }, seeded(1), 1200);
    expect(s.runs[0].score).toBe(10);
    const end = e.deadline!(s)!;
    expect(e.tick!(s, end - 1, seeded(1))).toBe(false);
    expect(e.tick!(s, end, seeded(1))).toBe(true);
    expect(e.result(s)).toMatchObject({ scores: [10] });
  });

  it('Flipper: Server zählt die Punkte aus den Tastendrücken', () => {
    const e = engineOf('pinball');
    const s = e.setup(1, cleanOptions(e, { balls: 1 }), seeded(1), 0);
    expect(() => e.move(s, 0, { t: 'ball', ball: 0, keys: '' }, seeded(1), 0)).toThrow();
    expect(() => e.move(s, 0, { t: 'ball', ball: 0, keys: '1.9' }, seeded(1), 0)).toThrow();
    // zweimal abschießen: Nach dem ersten Verlust rettet der Kugelretter
    const shots = range(20).map(() => '8c.4,46.0').join(',');
    e.move(s, 0, { t: 'ball', ball: 0, keys: shots }, seeded(1), 0);
    expect(e.result(s)!.scores![0]).toBeGreaterThan(0);
  });

  it('Flipper: jeder Tisch lässt sich spielen, alte Spielstände behalten die Polarstation', () => {
    const e = engineOf('pinball');
    const shots = range(20).map(() => '8c.4,46.0').join(',');
    for (const table of e.options!.table) {
      const s = e.setup(1, cleanOptions(e, { balls: 3, table }), seeded(1), 0);
      expect(s.seats[0].table.layout).toBe(table);
      e.move(s, 0, { t: 'ball', ball: 0, keys: shots }, seeded(1), 0);
      const t = s.seats[0].table;
      expect(t.score).toBeGreaterThan(0);
      expect(JSON.parse(JSON.stringify(t))).toEqual(t);
    }
    const s = e.setup(1, cleanOptions(e, { balls: 3, table: 'polar' }), seeded(1), 0);
    s.seats[0].table = { score: 40, mult: 2, lanes: [false, true, false], targets: Array(6).fill(false) };
    e.move(s, 0, { t: 'ball', ball: 0, keys: shots }, seeded(1), 0);
    expect(s.seats[0].table.score).toBeGreaterThan(40);
  });

  for (const table of Object.keys(PINBALL_TABLES)) {
    it(`Flipper-Tisch ${table}: alles erreichbar, keine Falle, Server rechnet gleich`, () => {
      const l = pinballLayout(table);
      const rng = seeded(11);
      const seen = new Set<string>();
      let stuck = 0;
      for (let n = 0; n < 60; n++) {
        const start = newPinballTable(table);
        const b = newPinballBall(start);
        const rec = new PinballRecorder();
        const until = [0, 0];
        while (!b.over) {
          let keys = b.lane && b.y >= 640 && !b.vy && b.charge < 120 + n ? 4 : 0;
          l.flippers.forEach((f, i) => {
            const [tx, ty] = flipperTip(b, i);
            const k = ((b.x - f.x) * (tx - f.x) + (b.y - f.y) * (ty - f.y)) / (f.len * f.len);
            const d = Math.hypot(b.x - f.x - (tx - f.x) * k, b.y - f.y - (ty - f.y) * k);
            if (k > 0.35 && k < 1.1 && d < 20 && b.tick > until[f.side] + 20 && rng.int(6) === 0) until[f.side] = b.tick + 40;
          });
          for (const side of [0, 1]) if (b.tick < until[side]) keys |= 1 << side;
          const slow = b.slow;
          stepPinball(b, rec.push(b.tick, keys));
          if (slow >= 480 && !b.slow) stuck++;
          b.hits.forEach((h) => seen.add(h));
          if (b.x < 5 || b.x > 395 || b.y < 0) throw new Error(`Kugel außerhalb: ${b.x}/${b.y}`);
        }
        if (n < 10) expect(pinballTableOf(replayPinball(start, rec.toString())!)).toEqual(pinballTableOf(b));
      }
      const parts = [...l.bumpers.map((_, i) => `b${i}`), ...l.ramps.map((_, i) => `r${i}`), ...l.holes.map((_, i) => `h${i}`), ...l.spinners.map((_, i) => `w${i}`), ...l.lanes.map((_, i) => `l${i}`), ...newPinballTable(table).targets.map((_, i) => `t${i}`)];
      expect(parts.filter((x) => !seen.has(x))).toEqual([]);
      expect(stuck).toBeLessThan(10);
    });
  }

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
