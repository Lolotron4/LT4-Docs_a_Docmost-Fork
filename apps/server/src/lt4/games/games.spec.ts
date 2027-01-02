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
import { moveSeat, ownSeats, sharedSeats, viewSeat } from './shared-seats';
import { FIELDS, LINKS } from './engines/barricade';
import { simulate } from './engines/pool';
import { rent } from './engines/estate';
import { layMines, solvable } from './engines/mines';
import { bitTask, blockAt, blockCells, blockFits, BLOCKS_W, lockBlock, newBlocksField, flipperTip, newPinballBall, newPinballTable, PINBALL_TABLES, pinballLayout, PinballRecorder, pinballTableOf, replayPinball, stepPinball } from '@docmost/editor-ext';
import {
  BRICKS_LEVELS, bricksInput, cableEnds, cableLit, cablesMissing, cableTurn, copySnakes, newBricksRun, newCables, newSnakeWorld, replayBricks, runSnakes,
  SNAKE_FIELDS, snakeTicks, snakeTime, stepBricks,
  CRATE_LEVELS, CRATE_PAR, crateSolved, runCrates, GOLF_H, GOLF_HOLES, GOLF_W, golfShot, MERGE_DIRS, mergeMove, MergeRun, newMergeRun, portList, portSpawn, portTask,
} from '@docmost/editor-ext';
import { nearWord, sameWord } from './engines/drawing';
import { builtInQuestions, QUIZ_TOPICS } from './engines/quiz-questions';
import { diceScore, diceTotal } from './engines/fivedice';
import { compareCode, CODE_TRIES } from './engines/codebreaker';
import { dotsAround } from './engines/dots';
import { reversiMoves } from './engines/reversi';
import { subnetSame, subnetSolution } from './engines/subnets';
import { TYPING_TEXTS } from './engines/typing-texts';
import { CRATE_SOLUTIONS } from './crate-solutions';
import {
  bubblePath, BUBBLES_ROWS, bubbleStep, copyCraters, craterShot, DEFENSE_H, DEFENSE_MAPS, DEFENSE_W, DefenseAct, defenseAct, defenseRoad, driveCrater, GAP_SHAPES, gapFits, gapPlace, GAPS_N, landCounts, landOver,
  newBubblesRun, newCraterWorld, newDefenseRun, newGapsRun, newLandWorld, newPlanetWorld, newWater, planetsOver, planetTotals, playDefenseWave, runLand, runPlanets, runWater,
  solveWater, startDefenseWave, stepDefense, stepLand, stepPlanets, TOWERS, upgradeCost, WATER_COLORS, waterDone,
} from '@docmost/editor-ext';
import { clickerAway, clickerCost, clickerMax, clickerOffer, clickerNextPatent, clickerPatents, clickerPower, clickerRate, clickerRobotic, CLICKER_LABS, CLICKER_PERKS, clickerStep, ClickerStep, clickerTo, newClickerRun } from '@docmost/editor-ext';
import { dwAiNeed, dwCableError, dwCores, dwFlow, dwFreeShift, DW_KINDS, DW_LABS, DW_PERKS, dwNode, dwPrice, dwRate, DwRun, dwStep, DwStep, DW_SWAP_MS, dwTo, newDwRun } from '@docmost/editor-ext';
import { bestLevel, fitDesign, forecast, playerMakers, researchOf, withSuppliers, busyPlaces, fitsInto, emptyDesign, systemsFor, titlesOf, partsAt, rateDesign, specOf, suggestPrice, TYCOON_CAT_IDS, TYCOON_CATS, TYCOON_COMPONENTS, TYCOON_LINES, tycoonParts, unitCost, usualLevel, usualTech } from '@docmost/editor-ext';
import {
  acrossRoad, applyOrder, bridgeCells, canBuild, cityWalkable, copyOutbreak, GROUND, lineCells, makeCity, newOutbreak, outbreakAlive, outbreakCount, outbreakMoney, OutbreakOrder, OutbreakSetup, runOutbreak, stepOutbreak,
} from '@docmost/editor-ext';
import {
  newSweepRun, newSweepSave, readSweepKey, replaySweep, stepSweep, sweepAllowed, sweepBuy, sweepCombos, SWEEP_COMBOS, SWEEP_DIRS, sweepFinish, sweepKey, SWEEP_MAX_TICKS, SWEEP_MODS, sweepNodeCost, SWEEP_NODES, SweepRun, SweepSave, sweepStats,
} from '@docmost/editor-ext';
import { newScrapRun, newScrapWorld, playScrap, SCRAP_MAX_TICKS, SCRAP_PERKS, SCRAP_SKILLS, scrapHit, scrapStep, scrapTick } from '@docmost/editor-ext';
import {
  newScratchRun, scratchAverage, scratchAway, scratchBotCost, scratchBotMax, scratchBotRate, SCRATCH_CAVE, scratchCurrent, SCRATCH_LINE, scratchNextPoint, scratchOver, SCRATCH_PERKS, scratchPoints, scratchStep, ScratchStep,
  scratchSweep, SCRATCH_TABLE, scratchTicket, SCRATCH_TICKETS, scratchTo, scratchUnit, SCRATCH_VAULT, scratchValue, scratchWorth,
} from '@docmost/editor-ext';
import {
  newPwSave, PW, PW_CUTS, PW_GROUND, PW_KINDS, PW_ORDERS, PW_PAINT, PW_SIZE, PW_TURNS, pwApply, pwGround, pwHall, PwKind, pwLoad, pwMirror, pwMix, pwOrder, pwPattern, pwPress, pwRotate, pwRun, pwSave, pwSaw, pwTunnelEnd, pwValid, PwCommand, PwWorld,
} from '@docmost/editor-ext';
import {
  hpAddress, hpBonus, hpCarry, HP_CLOCKS, hpLeft, HP_LIVES, hpLost, HP_TICK_MS, hpCleared, hpCost, hpDone, hpHall, HP_HALLS, hpInHeap, hpOver, hpPort, hpPullMs, HP_RACK, hpReach, hpSpeed, hpStep, HpStep, hpTangle, HP_UPGRADES, HpWorld, newHpWorld,
} from '@docmost/editor-ext';
import {
  newVtRun, vtAway, vtBag, vtCellPos, VT_CELLS, vtEmpty, vtFill, vtGateCost, vtGone, vtIntake, VT_KEYS, vtLevelOf, VT_LEVELS, vtPartOf, VT_PERKS, VT_PIECES, vtPlay, VtRun, vtStep, VtStep, vtSums, vtSwing, vtTo, vtTrack, vtUpCost, vtValid, VT_WORTH,
} from '@docmost/editor-ext';
import { DashAction, dashBuy, DASH_COSTS, dashFinish, DashGear, dashKey, DashRun, dashSeed, newDashRun, newDashSave, replayDash, stepDash } from '@docmost/editor-ext';
import { blackjackValue } from './engines/blackjack';
import { CIPHER_TEXTS } from './engines/cipher-texts';
import { quizItemsOf } from './quiz-items';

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
          if (o.topic === 'pages') o.topic = 'mixed';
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
      // Der Stand im Hardware-Tycoon ist groß, da passen weniger Schritte in den Speicher
      const most = e.id === 'tycoon' ? 6 : UNDO_STEPS;
      let first: { m: any; after: any } | null = null;
      for (let k = 0; k < 60 && !e.result(s) && stack.length < most; k++) {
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

  it('am gemeinsamen Gerät nur bei offenen Spielen und solange alle dabei sind', () => {
    const seats = [{ u: 'a', local: '' }, { u: null, local: 'Ben' }];
    expect(canUndo(engineOf('chess'), seats)).toBe(true);
    expect(canUndo(engineOf('poker'), seats)).toBe(false);
    expect(canUndo(engineOf('chess'), [seats[0], { ...seats[1], left: true }])).toBe(false);
  });

  it('Gäste gehören nur der angemeldeten Person', () => {
    const e = engineOf('chess');
    const seats = sharedSeats(e, 'a', [' Anna\n', 'x'.repeat(99)]);
    expect(seats).toEqual([{ u: 'a', local: 'Anna' }, { u: null, local: 'x'.repeat(30) }]);
    const s = e.setup(2, {}, seeded(1), 0);
    s.turn = 1;
    expect(moveSeat(e, s, seats, 'a')).toBe(1);
    expect(viewSeat(e, s, true, seats, 'a')).toBe(1);
    expect(viewSeat(e, s, true, seats, 'b')).toBeNull();
    expect(() => moveSeat(e, s, seats, 'b')).toThrow('You are not playing in this game');
    // Gewöhnliches Spiel: wer nicht dran ist, zieht nicht
    expect(() => moveSeat(e, s, [{ u: 'a' }, { u: 'b' }], 'a')).toThrow('It is not your turn');
    expect(ownSeats([{ u: 'a' }, { u: null, bot: true }], 'a')).toEqual([0]);
  });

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

describe('Mini-Games: die fünf Neuen', () => {
  const run = (e: GameEngine, s: any, now: number, rng = seeded(1)) => {
    // Zeitlimits abarbeiten wie der Dienst
    for (let k = 0; k < 200; k++) {
      const due = e.deadline?.(s);
      if (!due || due + 1500 > now) return;
      e.tick!(s, due + 1500, rng);
    }
  };

  it('Schlange: verspätete Eingaben zählen noch, die Runde endet von selbst', () => {
    const e = engineOf('snake');
    const s = e.setup(2, cleanOptions(e, { rounds: 1 }), seeded(1), 0);
    e.move(s, 0, { t: 'next' }, seeded(1), 100);
    e.move(s, 1, { t: 'next' }, seeded(1), 200);
    expect(s.start).toBe(3700);
    // Schritt 3 war vor 300 ms, der Server nimmt den Wechsel trotzdem dort an
    const now = s.start + snakeTime('normal', 3) + 300;
    e.move(s, 0, { t: 'turn', k: 3, d: 2 }, seeded(1), now);
    expect(s.turns).toEqual([{ k: 3, s: 0, d: 2 }]);
    const w = copySnakes(s.base);
    runSnakes(w, s.turns, 5);
    // Platz 1 startet in Spalte 3 nach rechts und biegt nach drei Schritten ab
    expect(w.snakes[0].c[0]).toBe(4 * 30 + 6);
    run(e, s, now + 60_000);
    expect(e.result(s)).toBeTruthy();
  });

  it('Schlange: gleiche Eingaben ergeben gleiche Stände, Computer überleben eine Weile', () => {
    for (const field of Object.keys(SNAKE_FIELDS)) {
      const make = () => newSnakeWorld(7, 1, 3, field, true, 'normal');
      const [a, b] = [make(), make()];
      expect(a.snakes.flatMap((s) => s.c).some((c) => SNAKE_FIELDS[field].includes(c))).toBe(false);
      runSnakes(a, [], 150);
      for (let i = 1; i <= 150; i++) runSnakes(b, [], i);
      expect(a).toEqual(b);
      expect(a.snakes.slice(1).some((s) => s.alive && s.score > 0)).toBe(true);
    }
    for (const speed of ['slow', 'normal', 'fast']) for (const k of [0, 1, 24, 25, 26, 700, 3000]) expect(snakeTicks(speed, snakeTime(speed, k))).toBe(k);
  });

  it('Steinbrecher: alle Stufen lassen sich mit einem einfachen Mitspieler schaffen, Pakete sind lückenlos', () => {
    const r = newBricksRun(3, 9, 'normal');
    let levels = 0;
    for (let i = 0; i < 60 * 60 * 40 && !r.over; i++) {
      const b = [...r.balls].filter((x) => x.vy > 0).sort((p, q) => q.y - p.y)[0] ?? r.balls[0];
      const before = r.level;
      stepBricks(r, b.x + ((i >> 6) % 5) * 9 - 18, r.held);
      r.lives = 9;
      if (r.level > before) levels++;
    }
    expect(r.won).toBe(true);
    expect(levels).toBe(BRICKS_LEVELS.length - 1);
    for (const l of BRICKS_LEVELS) expect(l.length <= 12 && l.every((row) => row.length === 10)).toBe(true);

    const e = engineOf('bricks');
    const s = e.setup(1, cleanOptions(e, {}), seeded(1), 0);
    const keys = Array.from({ length: 100 }, (_, i) => bricksInput(100 + i, i === 20)).join('');
    e.move(s, 0, { t: 'run', from: 0, keys: keys.slice(0, 120) }, seeded(1), 0);
    e.move(s, 0, { t: 'run', from: 40, keys: keys.slice(80) }, seeded(1), 0);
    expect(s.seats[0].run.tick).toBe(100);
    const whole = newBricksRun(s.seats[0].run.seed, 3, 'normal');
    replayBricks(whole, keys);
    expect(s.seats[0].run).toEqual(whole);
    expect(() => e.move(s, 0, { t: 'run', from: 120, keys }, seeded(1), 0)).toThrow();
    expect(() => e.move(s, 0, { t: 'run', from: 100, keys: '!!' }, seeded(1), 0)).toThrow();
  });

  it('Kabelsalat: immer lösbar, verbunden wird über beide Seiten', () => {
    const rng = seeded(4);
    for (const w of [5, 7, 9, 11]) {
      const { router, solved, field } = newCables(w, w, (n) => rng.int(n));
      expect(cableLit(solved, w, router).every(Boolean)).toBe(true);
      expect(cablesMissing(field, w, router)).toBeGreaterThan(0);
      field.forEach((v, i) => expect(cableEnds(v)).toBe(cableEnds(solved[i])));
    }
    const e = engineOf('cables');
    const s = e.setup(1, cleanOptions(e, { size: 'small' }), seeded(5), 0);
    const { solved } = newCables(5, 5, ((r) => (n: number) => r.int(n))(seeded(5)));
    let clicks = 0;
    solved.forEach((v, i) => {
      while (s.fields[0][i] !== v && s.done[0] === null) {
        const back = cableTurn(s.fields[0][i], true) === v;
        e.move(s, 0, { t: 'turn', i, back }, seeded(1), 5000);
        clicks++;
      }
    });
    expect(e.result(s)?.winners).toEqual([0]);
    expect(clicks).toBeLessThanOrEqual(s.par);
  });

  it('Malen und Raten: Wort bleibt geheim, Umlaute und Tippfehler, Punkte', () => {
    expect(sameWord('Haengematte', 'Hängematte')).toBe(true);
    expect(sameWord('hangematte ', 'Hängematte')).toBe(true);
    expect(sameWord('U Boot', 'U-Boot')).toBe(true);
    expect(sameWord('', '-')).toBe(false);
    expect(nearWord('Rakette', 'Rakete')).toBe(true);
    expect(nearWord('Rakte', 'Rakete')).toBe(true);
    expect(nearWord('Rakelle', 'Rakete')).toBe(false);
    const e = engineOf('drawing');
    const rng = seeded(2);
    const s = e.setup(3, cleanOptions(e, { rounds: 1 }), rng, 0);
    for (const i of [0, 1, 2]) e.move(s, i, { t: 'next' }, rng, 0);
    expect(e.view(s, 1).choice).toBeNull();
    e.move(s, 0, { t: 'word', i: 1 }, rng, 0);
    const word = s.word;
    e.move(s, 0, { t: 'line', i: 0, at: 0, c: 1, w: 1, p: 'AAAABBBB' }, rng, 0);
    e.move(s, 0, { t: 'line', i: 0, at: 4, c: 1, w: 1, p: 'BBBBCCCC' }, rng, 0);
    expect(s.strokes[0].p).toBe('AAAABBBBCCCC');
    expect(() => e.move(s, 1, { t: 'line', i: 0, at: 0, c: 1, w: 1, p: 'AAAA' }, rng, 0)).toThrow();
    for (const v of [1, 2, null]) expect(JSON.stringify(e.view(s, v))).not.toContain(word);
    e.move(s, 1, { t: 'guess', x: word + 'x' }, rng, 0);
    expect(e.view(s, 1).guesses[0].k).toBe('near');
    expect(e.view(s, 2).guesses[0].k).toBe('no');
    e.move(s, 1, { t: 'guess', x: word.toUpperCase() }, rng, 40_000);
    expect(JSON.stringify(e.view(s, 2).word)).toBe('null');
    expect(e.view(s, 1).word).toBe(word);
    run(e, s, 90_000, rng);
    expect(s.gained).toEqual([40, 70, 0]);
    expect(e.view(s, 2).word).toBe(word);
    run(e, s, 10_000_000, rng);
    expect(e.result(s)?.scores?.length).toBe(3);
  });

  it('Quizduell: Lösung erst nach der Antwort, schnelle Antworten zählen mehr', () => {
    const e = engineOf('quizduel');
    for (const topic of QUIZ_TOPICS) for (const lang of ['de', 'en']) for (const q of builtInQuestions(topic, lang)) expect([q.q, new Set(q.o).size]).toEqual([q.q, 4]);
    const rng = seeded(3);
    const s = e.setup(2, cleanOptions(e, { topic: 'it' }), rng, 0);
    expect(e.view(s, 0).item).toBeNull();
    for (const i of [0, 1]) e.move(s, i, { t: 'next' }, rng, 0);
    expect(e.view(s, 0).item).not.toHaveProperty('c');
    e.move(s, 0, { t: 'pick', at: 0, a: s.items[0].c }, rng, 5000);
    expect(e.view(s, 1).picks).toBeNull();
    e.move(s, 1, { t: 'pick', at: 0, a: [(s.items[0].c[0] + 1) % 4] }, rng, 6000);
    expect(s.score).toEqual([175, 0]);
    expect(e.view(s, 1).item.c).toEqual(s.items[0].c);
    run(e, s, 10_000_000, rng);
    expect(e.result(s)?.winners).toEqual([0]);
    expect(() => e.setup(1, cleanOptions(e, { topic: 'pages' }), rng, 0)).toThrow();
  });

  it('Quizduell: liest Auswahlfragen, Lernkarten und Vokabeln aus Seiten', () => {
    const opt = (text: string, correct = false) => ({ id: text, text, correct });
    const items = quizItemsOf({
      type: 'doc',
      content: [
        { type: 'columnList', content: [{ type: 'quiz', attrs: { questions: [
          { id: 'a', text: 'Eins?', options: [opt('ja', true), opt('nein')], explanation: 'Darum' },
          { id: 'b', text: 'Zwei?', multiple: true, options: [opt('x'), opt('y', true), opt('z', true)] },
          { id: 'c', text: 'Lösung verborgen', options: [opt('x'), opt('y')] },
        ] } }] },
        { type: 'flashcards', attrs: { cards: ['A', 'B', 'C'].map((x) => ({ id: x, front: x, back: 'zu ' + x })) } },
        { type: 'flashcards', attrs: { cards: [{ id: 'x', front: 'allein', back: 'keine Auswahl' }] } },
        { type: 'vocab', attrs: { entries: [{ id: '1', term: 'house', answer: 'Haus' }, { id: '2', term: 'tree', answer: 'Baum' }] } },
      ],
    });
    expect(items.map((i) => [i.q, i.o.length, i.c])).toEqual([['Eins?', 2, [0]], ['Zwei?', 3, [0, 1]], ['A', 3, [0]], ['B', 3, [0]], ['C', 3, [0]], ['house', 2, [0]], ['tree', 2, [0]]]);
    expect(items[0].e).toBe('Darum');
    const e = engineOf('quizduel');
    const s = e.setup(1, cleanOptions(e, { topic: 'pages', pages: 'abc' }), seeded(1), 0, items);
    const two = s.items.find((i: any) => i.q === 'Zwei?');
    expect(two.c.map((k: number) => two.o[k]).sort()).toEqual(['y', 'z']);
  });
});

describe('Mini-Games: die zehn Neuen', () => {
  const make = (id: string, n: number, o: any = {}, seed = 1) => {
    const e = engineOf(id);
    return { e, s: e.setup(n, cleanOptions(e, o), seeded(seed), 0) };
  };

  it('2048: gleiche Zahlen verschmelzen einmal, doppelte Pakete zählen nicht doppelt', () => {
    const r: MergeRun = { size: 4, cells: [1, 1, 1, 1, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0], n: 0, score: 0, over: false };
    expect(mergeMove(r, 3, 5)!.moves).toContainEqual({ from: 3, to: 1 });
    expect(r.cells.slice(0, 2)).toEqual([2, 2]);
    expect(r.cells.slice(4, 6)).toEqual([2, 2]);
    expect(r.score).toBe(12);
    const full: MergeRun = { size: 3, cells: [1, 2, 1, 2, 1, 2, 1, 2, 1], n: 0, score: 0, over: false };
    for (const d of range(4)) expect(mergeMove(full, d, 1)).toBeNull();

    const { e, s } = make('merge', 2);
    const local = newMergeRun(s.seed, 4);
    let d = '';
    for (let i = 0; d.length < 12; i++) if (mergeMove(local, i % 4, s.seed)) d += MERGE_DIRS[i % 4];
    e.move(s, 0, { t: 'go', from: 0, d: d.slice(0, 8) }, seeded(1), 0);
    e.move(s, 0, { t: 'go', from: 5, d: d.slice(5) }, seeded(1), 0);
    expect(s.seats[0].run).toEqual(local);
    expect(() => e.move(s, 0, { t: 'go', from: 20, d: 'U' }, seeded(1), 0)).toThrow();
  });

  it('Kistenschieber: jede Stufe ist lösbar, der Richtwert stimmt', () => {
    for (const [pack, levels] of Object.entries(CRATE_LEVELS)) {
      expect(levels.length).toBeGreaterThanOrEqual(10);
      levels.forEach((level, i) => {
        const f = runCrates(level, CRATE_SOLUTIONS[pack][i])!;
        expect(crateSolved(f)).toBe(true);
        expect(crateSolved(runCrates(level, '')!)).toBe(false);
        expect(CRATE_PAR[pack][i]).toBe(CRATE_SOLUTIONS[pack][i].length);
      });
    }
    const { e, s } = make('crates', 2, { count: 3 });
    const best = CRATE_SOLUTIONS[s.pack];
    e.move(s, 0, { t: 'steps', at: 0, steps: best[s.levels[0]].slice(0, 3), save: true }, seeded(1), 10);
    expect(e.view(s, 0).steps).toHaveLength(3);
    expect(e.view(s, 1).steps).toBe('');
    s.levels.forEach((l: number, i: number) => e.move(s, 0, { t: 'steps', at: i, steps: best[l] }, seeded(1), 100));
    expect(() => e.move(s, 1, { t: 'steps', at: 0, steps: 'uuuuuuuuuuuu' }, seeded(1), 100)).toThrow();
    e.move(s, 1, { t: 'steps', at: 0, steps: best[s.levels[0]] }, seeded(1), 50);
    e.move(s, 1, { t: 'giveup' }, seeded(1), 60);
    expect(e.result(s)).toMatchObject({ winners: [0], scores: [3, 1] });
  });

  it('Farbcode: Treffer mit doppelten Farben, Code bleibt geheim', () => {
    expect(compareCode([1, 1, 2, 3], [1, 2, 1, 1])).toEqual({ hit: 1, near: 2 });
    expect(compareCode([0, 0, 0, 1], [1, 1, 1, 0])).toEqual({ hit: 0, near: 2 });
    const { e, s } = make('codebreaker', 2, { rounds: 1 });
    const [code] = s.codes;
    const other = code.map((c: number) => (c + 1) % 6);
    e.move(s, 0, { c: other }, seeded(1), 0);
    e.move(s, 0, { c: code }, seeded(1), 0);
    expect(e.view(s, 0).codes[0]).toEqual(code);
    expect(e.view(s, 1).codes[0]).toBeNull();
    // Versuche anderer nur ohne Farben
    expect(e.view(s, 1).seats[0].tries[0][1]).toEqual({ hit: 4, near: 0 });
    for (let k = 0; k < CODE_TRIES; k++) e.move(s, 1, { c: other }, seeded(1), 0);
    expect(e.result(s)).toMatchObject({ winners: [0], scores: [9, 0] });
  });

  it('Fünf Würfel: Punkte aller Felder und Bonus', () => {
    expect(range(13).map((f) => diceScore([3, 3, 3, 5, 5], f))).toEqual([0, 0, 9, 0, 10, 0, 19, 0, 25, 0, 0, 0, 19]);
    expect(diceScore([1, 2, 3, 4, 6], 9)).toBe(30);
    expect(diceScore([1, 2, 3, 4, 6], 10)).toBe(0);
    expect(diceScore([2, 3, 4, 5, 6], 10)).toBe(40);
    expect(diceScore([4, 4, 4, 4, 4], 11)).toBe(50);
    expect(diceTotal([3, 6, 9, 12, 15, 18, null, null, null, null, null, null, null])).toEqual({ upper: 63, bonus: 35, total: 98 });
    const { e, s } = make('fivedice', 1);
    e.move(s, 0, { t: 'roll' }, seeded(1), 0);
    const [a] = s.dice;
    e.move(s, 0, { t: 'roll', keep: [true, false, false, false, false] }, seeded(5), 0);
    expect(s.dice[0]).toBe(a);
    e.move(s, 0, { t: 'roll' }, seeded(6), 0);
    expect(() => e.move(s, 0, { t: 'roll' }, seeded(7), 0)).toThrow();
    // Der Computer kommt auf ordentliche Ergebnisse
    const points = range(6).map((i) => playout(e, 2, {}, i + 1).s.sheets.map((x: any) => diceTotal(x).total)).flat();
    expect(points.reduce((x, y) => x + y, 0) / points.length).toBeGreaterThan(170);
  });

  it('Reversi: Startzüge, Aussetzen, starker Computer schlägt den leichten', () => {
    const { e, s } = make('reversi', 2);
    expect(reversiMoves(s.board, 0).sort((a, b) => a - b)).toEqual([19, 26, 37, 44]);
    expect(() => e.move(s, 0, { i: 0 }, seeded(1), 0)).toThrow();
    let won = 0;
    for (const seed of range(6)) {
      const g = make('reversi', 2).s;
      const rng = seeded(seed + 1);
      while (!e.result(g)) {
        const seat = e.active(g)[0];
        g.level = seat === seed % 2 ? 'medium' : 'easy';
        e.move(g, seat, e.auto(g, seat, rng), rng, 0);
      }
      if (e.result(g)!.winners[0] === seed % 2) won++;
    }
    expect(won).toBeGreaterThanOrEqual(5);
  });

  it('Käsekästchen: wer schließt, ist noch einmal dran', () => {
    const { e, s } = make('dots', 2, { size: 4 });
    const [top, bottom, left, right] = dotsAround(4, 5);
    for (const x of [top, bottom, left]) e.move(s, s.turn, { e: x }, seeded(1), 0);
    const turn = s.turn;
    expect(e.auto(s, turn, seeded(1))).toEqual({ e: right });
    e.move(s, turn, { e: right }, seeded(1), 0);
    expect(s.boxes[5]).toBe(turn);
    expect(s.turn).toBe(turn);
    expect(() => e.move(s, turn, { e: right }, seeded(1), 0)).toThrow();
  });

  it('Minigolf: jede Bahn ist in Par zu schaffen, der Ball bleibt auf der Bahn', () => {
    const rng = seeded(4);
    for (const h of GOLF_HOLES) {
      let from: [number, number][] = [h.tee];
      let strokes = 0;
      for (let holed = false; !holed && strokes < 5; strokes++) {
        const next: [number, number][] = [];
        const tries = Math.max(12, Math.floor(1500 / from.length));
        for (const f of from) {
          for (let k = 0; k < tries && !holed; k++) {
            const r = golfShot(h, f, { dx: rng.int(2001) - 1000, dy: rng.int(2000) - 1000, p: 1 + rng.int(100), t: rng.int(500) });
            if (r.x < 20 || r.x > GOLF_W - 20 || r.y < 20 || r.y > GOLF_H - 20) throw new Error(`${h.name}: Ball ist draußen`);
            if (r.holed) holed = true;
            else if (!r.wet && next.length < 150) next.push([r.x, r.y]);
          }
        }
        from = next;
      }
      expect(strokes).toBeLessThanOrEqual(h.par);
    }
    const { e, s } = make('golf', 2, { holes: 3 });
    e.move(s, 0, { t: 'shot', hole: 0, n: 0, dx: 0, dy: 1000, p: 30, k: 0 }, seeded(1), 0);
    expect(s.seats[0].strokes).toBe(1);
    expect(() => e.move(s, 0, { t: 'shot', hole: 0, n: 0, dx: 0, dy: 1000, p: 30, k: 0 }, seeded(1), 0)).toThrow();
  });

  it('Subnetz-Rennen: Lösungen stimmen, Fehler kosten Zeit', () => {
    const t = (x: any) => ({ kind: 'info', n: 0, k: 0, ask: ['network', 'broadcast', 'first', 'last', 'hosts', 'mask', 'prefix'], ...x });
    expect(subnetSolution(t({ ip: '192.168.10.77', prefix: 26 }))).toEqual({
      network: '192.168.10.64', broadcast: '192.168.10.127', first: '192.168.10.65', last: '192.168.10.126', hosts: '62', mask: '255.255.255.192', prefix: '26',
    });
    expect(subnetSolution(t({ ip: '172.16.77.5', prefix: 20 }))).toMatchObject({ network: '172.16.64.0', broadcast: '172.16.79.255', mask: '255.255.240.0', hosts: '4094' });
    expect(subnetSolution(t({ kind: 'split', ip: '10.0.0.0', prefix: 24, n: 4, k: 3, ask: ['prefix', 'subnet', 'hosts'] }))).toEqual({ prefix: '26', subnet: '10.0.0.128', hosts: '62' });
    expect(subnetSame('network', ' 10.0.00.0/24', '10.0.0.0')).toBe(true);
    expect(subnetSame('prefix', '/26', '26')).toBe(true);
    expect(subnetSame('hosts', '4.094', '4094')).toBe(true);
    for (const level of ['easy', 'medium', 'hard']) {
      for (const seed of range(40)) {
        const { s } = make('subnets', 1, { level, count: 10 }, seed);
        for (const task of s.tasks) {
          for (const [f, v] of Object.entries(subnetSolution(task))) expect(f === 'hosts' ? Number(v) >= 2 : f === 'prefix' ? Number(v) <= 30 : subnetSame(f as any, v, v!)).toBe(true);
          if (task.kind === 'fit') expect(2 ** (32 - task.prefix) - 2 >= task.n && 2 ** (31 - task.prefix) - 2 < task.n).toBe(true);
          if (task.kind === 'split') expect(subnetSolution({ ...task, k: 1 }).subnet).toBe(task.ip);
        }
      }
    }
    const { e, s } = make('subnets', 2, { count: 3 });
    expect(e.view(s, 0).tasks).toEqual([]);
    e.move(s, 0, { t: 'start' }, seeded(1), 1000);
    expect(e.view(s, 0)).toMatchObject({ tasks: [s.tasks[0]], solutions: [] });
    e.move(s, 0, { t: 'check', at: 0, a: {} }, seeded(1), 2000);
    expect(s.seats[0].wrong).toEqual(s.tasks[0].ask);
    range(3).forEach((at) => e.move(s, 0, { t: 'check', at, a: subnetSolution(s.tasks[at]) }, seeded(1), 5000));
    expect(s.seats[0].done).toBe(4000 + 10_000);
    e.move(s, 1, { t: 'giveup' }, seeded(1), 6000);
    expect(e.result(s)!.winners).toEqual([0]);
  });

  it('Port-Alarm: Pakete kommen durch, falsche Auswahl kostet ein Leben, falsches Tippen nicht', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const list = portList(level);
      for (const n of range(60)) {
        const x = portTask(9, n, level);
        expect(list).toContainEqual([x.name, x.port]);
        expect(new Set(x.options).size).toBe(4);
        expect(x.options).toContain(x.port);
        for (const mode of ['pick', 'type'] as const) expect(portSpawn(n + 1, mode, level)).toBeGreaterThan(portSpawn(n, mode, level));
      }
    }
    const { e, s } = make('ports', 1);
    e.move(s, 0, { t: 'start' }, seeded(1), 1000);
    const task = portTask(s.seed, 0, 'easy');
    e.move(s, 0, { t: 'answer', n: 0, port: task.port }, seeded(1), 2000);
    e.move(s, 0, { t: 'answer', n: 0, port: task.port }, seeded(1), 2100);
    expect(s.runs[0]).toMatchObject({ solved: 1, lives: 5 });
    e.move(s, 0, { t: 'answer', n: 1, port: portTask(s.seed, 1, 'easy').options.find((p) => p !== portTask(s.seed, 1, 'easy').port) }, seeded(1), 1000 + portSpawn(1, 'pick', 'easy') + 10);
    expect(s.runs[0].lives).toBe(4);
    const end = e.deadline!(s)!;
    e.tick!(s, end + 1500, seeded(1));
    expect(s.done[0]).toBe(true);
    expect(s.missed[0]).toEqual([1, 2, 3, 4, 5]);
    const typed = make('ports', 1, { mode: 'type' });
    typed.e.move(typed.s, 0, { t: 'start' }, seeded(1), 1000);
    typed.e.move(typed.s, 0, { t: 'answer', n: 0, port: 1 }, seeded(1), 1500);
    expect(typed.s.runs[0]).toMatchObject({ lives: 5, gone: [] });
  });

  it('Tipp-Rennen: Text erst nach dem Start, falscher oder zu schneller Text wird abgelehnt', () => {
    const { e, s } = make('typing', 2, { rounds: 1, length: 'short' });
    e.move(s, 0, { t: 'next' }, seeded(1), 0);
    expect(e.view(s, 0).text).toBe('');
    e.move(s, 1, { t: 'next' }, seeded(1), 0);
    const text: string = s.text;
    const at = s.start;
    expect(() => e.move(s, 0, { t: 'type', from: 0, text, errors: 0, ms: 2000 }, seeded(1), at + 2000)).toThrow();
    expect(() => e.move(s, 0, { t: 'type', from: 0, text: 'x' + text.slice(1, 5), errors: 0, ms: 5000 }, seeded(1), at + 5000)).toThrow();
    e.move(s, 0, { t: 'type', from: 0, text: text.slice(0, 20), errors: 2, ms: 5000 }, seeded(1), at + 5000);
    e.move(s, 0, { t: 'type', from: 10, text: text.slice(10), errors: 2, ms: 30_000 }, seeded(1), at + 30_400);
    expect(s.runs[0].ms).toBe(30_000);
    e.tick!(s, e.deadline!(s)! + 1500, seeded(1));
    const r = e.result(s)!;
    expect(r.winners).toEqual([0]);
    expect(r.scores![1]).toBe(0);
    for (const [lang, topics] of Object.entries(TYPING_TEXTS)) for (const x of Object.values(topics).flat()) expect(x).toMatch(lang === 'de' ? /^[A-Za-zÄÖÜäöüß0-9 ,.-]+$/ : /^[A-Za-z0-9 ,.-]+$/);
  });
});

describe('Mini-Games: eigene Würfel', () => {
  const own = (id: string, n = 2) => {
    const e = engineOf(id);
    return { e, s: e.setup(n, cleanOptions(e, { dice: 'own' }), seeded(2), 0) };
  };
  const roll = (e: GameEngine, s: any, dice?: unknown) => e.move(s, e.active(s)[0], { t: 'roll', dice }, seeded(1), 0);

  it('Ludo, Gipfelsturm und Häusermeer übernehmen das Ergebnis', () => {
    const ludo = own('ludo');
    for (const bad of [[7], [0], [1.5], ['3'], [1, 2], 6, null]) expect(() => roll(ludo.e, ludo.s, bad)).toThrow();
    roll(ludo.e, ludo.s, [6]);
    expect(ludo.s.die).toBe(6);
    const storm = own('barricade');
    roll(storm.e, storm.s, [4]);
    expect(storm.s.shown.die).toBe(4);
    const estate = own('estate');
    roll(estate.e, estate.s, [3, 2]);
    expect(estate.s.dice).toEqual([3, 2]);
    expect(estate.s.pos[0]).toBe(5);
  });

  it('Fünf Würfel: nur die nicht festgehaltenen werden eingegeben', () => {
    const { e, s } = own('fivedice', 1);
    roll(e, s, [6, 1, 6, 2, 3]);
    expect(() => e.move(s, 0, { t: 'roll', keep: [true, false, true, false, false], dice: [6, 6] }, seeded(1), 0)).toThrow();
    e.move(s, 0, { t: 'roll', keep: [true, false, true, false, false], dice: [6, 4, 5] }, seeded(1), 0);
    expect(s.dice).toEqual([6, 6, 6, 4, 5]);
  });

  it('Backgammon wartet vor jedem Wurf, auch nach einem ohne Zug', () => {
    const { e, s } = own('backgammon');
    expect(s.wait).toBe(true);
    expect(() => e.move(s, s.turn, { from: 5, die: 1 }, seeded(1), 0)).toThrow();
    const first = s.turn;
    roll(e, s, [3, 3]);
    expect(s.left).toEqual([3, 3, 3, 3]);
    while (s.turn === first) {
      const m = e.view(s, first).legal[0];
      e.move(s, first, { from: m.from, die: m.die }, seeded(1), 0);
    }
    expect(s.wait).toBe(true);
    const blocked = own('backgammon').s;
    blocked.turn = 0;
    blocked.bar = [1, 0];
    for (let i = 18; i < 24; i++) blocked.points[i] = -2;
    roll(e, blocked, [2, 5]);
    expect(blocked).toMatchObject({ turn: 1, wait: true, left: [] });
  });

  it('Weltenreich: eigener Wurf und der der anderen Person', () => {
    const { e, s } = own('conquest');
    const seat = s.turn;
    Object.assign(s, { phase: 'attack', left: 0 });
    const from = s.owner.findIndex((o: number, l: number) => o === seat && WORLDS[s.map].borders[l].some((x: number) => s.owner[x] !== seat));
    const to = WORLDS[s.map].borders[from].find((x: number) => s.owner[x] !== seat)!;
    s.army[from] = 5;
    s.army[to] = 4;
    e.move(s, seat, { t: 'attack', from, to, dice: [2, 6, 5], foe: [5, 5] }, seeded(1), 0);
    expect(s.dice).toMatchObject({ a: [6, 5, 2], d: [5, 5] });
    expect([s.army[from], s.army[to]]).toEqual([4, 3]);
    e.move(s, seat, { t: 'attack', from, to, dice: [1, 1, 1] }, seeded(1), 0);
    expect(s.dice.a).toEqual([1, 1, 1]);
    expect(s.dice.d).toHaveLength(2);
  });

  it('ohne die Einstellung zählt nur der Wurf der App', () => {
    const e = engineOf('ludo');
    const s = e.setup(2, cleanOptions(e, {}), seeded(2), 0);
    const same = JSON.parse(JSON.stringify(s));
    e.move(s, s.turn, { t: 'roll', dice: [6] }, seeded(9), 0);
    e.move(same, same.turn, { t: 'roll' }, seeded(9), 0);
    expect(s).toEqual(same);
  });
});

describe('Mini-Games: die neun Neuen', () => {
  const make = (id: string, n: number, o: any = {}, seed = 1) => {
    const e = engineOf(id);
    return { e, s: e.setup(n, cleanOptions(e, o), seeded(seed), 0) as any };
  };

  it('Blackjack: Werte, Verdoppeln, Teilen, Auszahlung, Bank zieht bis 17', () => {
    const [A, K, N, F] = [12, 11, 7, 3]; // Ass, König, Neun, Fünf
    expect(blackjackValue([A, K])).toEqual({ n: 21, soft: true });
    expect(blackjackValue([A, A, N])).toEqual({ n: 21, soft: true });
    expect(blackjackValue([A, K, N])).toEqual({ n: 20, soft: false });
    // Der Schuh wird von hinten gegeben
    const round = (cards: number[], moves: any[], bet = 100) => {
      const { e, s } = make('blackjack', 1);
      s.shoe = [...Array(100).fill(0), ...[...cards].reverse()];
      e.move(s, 0, { t: 'bet', n: bet }, seeded(1), 0);
      if (!s.pause) expect(JSON.stringify(e.view(s, 0).dealer[1])).toBe('null');
      for (const m of moves) e.move(s, 0, m, seeded(1), 0);
      expect(s.pause).toBeTruthy();
      return s;
    };
    expect(round([A, K, N, K], []).stacks[0]).toBe(650);
    expect(round([K, K, N, K], [{ t: 'stand' }]).stacks[0]).toBe(600);
    expect(round([K, N, K, F, K], [{ t: 'stand' }]).stacks[0]).toBe(600);
    expect(round([K, F, K, N, K], [{ t: 'hit' }]).stacks[0]).toBe(400);
    expect(round([F, 4, K, N, K], [{ t: 'double' }]).stacks[0]).toBe(700);
    const split = round([N, N, K, N, K, K], [{ t: 'split' }, { t: 'stand' }, { t: 'stand' }]);
    expect(split.hands[0]).toHaveLength(2);
    expect(split.stacks[0]).toBe(500);
    expect(round([K, K, A, K], []).stacks[0]).toBe(400);
    const { e, s } = make('blackjack', 1);
    for (const n of [0, 15, 510, -10]) expect(() => e.move(s, 0, { t: 'bet', n }, seeded(1), 0)).toThrow();
  });

  it('Kraterschlacht: Gelände, Fahren, Treffer, Computer trifft', () => {
    for (const land of ['hills', 'mountains', 'flat']) {
      for (const seed of range(20)) {
        const w = newCraterWorld(seed, 6, land);
        const xs = w.tanks.map((t) => t.x).sort((a, b) => a - b);
        expect(xs[0] >= 20 && xs[5] <= 980 && xs.every((x, i) => !i || x - xs[i - 1] > 60)).toBe(true);
        const by = driveCrater(w, 0, 90) - w.tanks[0].x;
        expect(by >= 0 && by <= 90).toBe(true);
      }
    }
    const w = newCraterWorld(1, 2, 'flat');
    const before = [...w.ground];
    const r = craterShot(w, { s: 0, dx: 0, dy: -1000, p: 30, w: 'shell', boost: 100 });
    expect(r.blasts).toHaveLength(1);
    expect(r.hurt[0]).toBeGreaterThan(20);
    expect(w.ground).not.toEqual(before);
    const d = newCraterWorld(1, 2, 'flat');
    craterShot(d, { s: 0, dx: 700, dy: -700, p: 40, w: 'dirt', boost: 100 });
    expect(Math.min(...d.ground.map((g, i) => g - before[i]))).toBeLessThan(-30);
    expect(d.tanks.map((t) => t.hp)).toEqual([100, 100]);
    // Vorrat ist begrenzt, und die Partie endet nicht erst durch die Obergrenze
    const { e, s } = make('craters', 2);
    s.ammo[s.turn][1] = 0;
    expect(() => e.move(s, s.turn, { t: 'shot', w: 'heavy', dx: 1, dy: -5, p: 50 }, seeded(1), 0)).toThrow();
    const turns = range(8).map((i) => playout(e, 2, {}, i + 1).s.n);
    expect(turns.reduce((a, b) => a + b, 0) / 8).toBeLessThan(24);
    expect(turns.reduce((a, b) => a + b, 0) / 8).toBeGreaterThan(4);
    expect(copyCraters(w)).toEqual(w);
  });

  it('Lückenfüller: Reihen verschwinden, Ende stimmt, doppelte Pakete zählen nicht', () => {
    for (const s of GAP_SHAPES) expect(s.every(([x, y]) => x >= 0 && y >= 0 && x < 5 && y < 5)).toBe(true);
    const r = newGapsRun(1);
    r.cells = r.cells.map((_, i) => (i < 7 ? 1 : 0));
    r.hand = [GAP_SHAPES.findIndex((s) => s.length === 1), 0, 0];
    expect(gapPlace(r, 1, [0, 7])!.gone).toHaveLength(8);
    expect(r.cells.every((c) => !c)).toBe(true);
    let total = 0;
    for (const seed of range(20)) {
      const g = newGapsRun(seed);
      while (!g.over) {
        // Einfacher Mitspieler: erster Platz, der etwas löscht, sonst der erste
        const all = range(3).flatMap((h) => (g.hand[h] === null ? [] : range(GAPS_N * GAPS_N).map((at): [number, number] => [h, at])));
        const ok = all.filter((x) => gapPlace(structuredClone(g), seed, x));
        const best = ok.find((x) => gapPlace(structuredClone(g), seed, x)!.gone.length) ?? ok[0];
        gapPlace(g, seed, best);
        if (g.n > 300) break;
      }
      total += g.n;
      if (g.over) expect(g.hand.some((h) => h !== null && gapFits(g.cells, h))).toBe(false);
    }
    expect(total / 20).toBeGreaterThan(9);
    const { e, s } = make('gaps', 1);
    const at = range(64).find((i) => gapPlace(structuredClone(s.seats[0].run), s.seed, [0, i]))!;
    e.move(s, 0, { t: 'go', from: 0, q: [[0, at]] }, seeded(1), 0);
    e.move(s, 0, { t: 'go', from: 0, q: [[0, at]] }, seeded(1), 0);
    expect(s.seats[0].run.n).toBe(1);
    expect(() => e.move(s, 0, { t: 'go', from: 1, q: [[0, at]] }, seeded(1), 0)).toThrow();
    expect(() => e.move(s, 0, { t: 'go', from: 1, q: [[1, -1]] }, seeded(1), 0)).toThrow();
  });

  it('Wasser sortieren: jede Aufgabe ist lösbar, ein Glas mehr kostet Zeit', () => {
    for (const colors of Object.values(WATER_COLORS)) {
      for (const seed of range(12)) {
        const t = newWater(seed, colors);
        expect(t.flat().filter((c) => c === 0)).toHaveLength(4);
        expect(waterDone(runWater(t, solveWater(t)!)!)).toBe(true);
      }
    }
    const { e, s } = make('water', 2, { count: 1 });
    const sol = solveWater(s.levels[0])!;
    e.move(s, 0, { t: 'steps', at: 0, steps: '++' + sol }, seeded(1), 5000);
    expect(s.seats[0].done).toBe(35_000);
    expect(() => e.move(s, 1, { t: 'steps', at: 0, steps: '++++' }, seeded(1), 5000)).toThrow();
    e.move(s, 1, { t: 'steps', at: 0, steps: sol }, seeded(1), 9000);
    expect(e.result(s)!.winners).toEqual([1]);
  });

  it('Grenzgänger: umrundetes Gebiet zählt, Spuren sind verwundbar, Computer spielen mit', () => {
    const w = newLandWorld(3, 2, 0, 'normal', 60);
    w.own.fill(0);
    const at = (x: number, y: number) => y * 44 + x;
    for (const y of [9, 10, 11]) for (const x of [9, 10, 11]) w.own[at(x, y)] = 1;
    w.own[at(40, 20)] = 2;
    Object.assign(w.runners[0], { p: at(10, 10), d: 1 });
    Object.assign(w.runners[1], { p: at(40, 20), d: -1 });
    const go = (s: string) => [...s].forEach((c) => stepLand(w, { 0: 'URDL'.indexOf(c) }));
    go('RRRRDDDDLLLL');
    expect(landCounts(w)[0]).toBe(9);
    go('UUUU');
    expect(w.runners[0].trail).toEqual([]);
    expect(landCounts(w)[0]).toBeGreaterThan(20);
    expect(w.own[at(12, 12)]).toBe(1);
    // Die eigene Spur kreuzen
    go('UUURRULD');
    expect(w.runners[0].alive).toBe(false);
    const { e, s } = make('land', 1, { minutes: 1, computers: 3 });
    e.move(s, 0, { t: 'next' }, seeded(5), 1000);
    const game = structuredClone(s.base);
    runLand(game, [], game.end);
    const share = landCounts(game);
    expect(landOver(game)).toBe(true);
    expect(Math.max(...share.slice(1))).toBeGreaterThan(100);
    // Der Server kommt mit Pausen zum selben Ergebnis
    let now = 0;
    for (let k = 0; k < 100 && !s.over; k++) {
      now = e.deadline!(s)! + 1500;
      e.tick!(s, now, seeded(1));
    }
    expect(s.over).toBe(true);
    expect(s.base).toEqual(game);
  });

  it('Hardware Defence: Bauen, Wellen, einfacher Aufbau schafft leicht und mittel, ohne Geräte nicht', () => {
    for (const [map, line] of Object.entries(DEFENSE_MAPS)) {
      expect(line.every(([x, y], i) => !i || x === line[i - 1][0] || y === line[i - 1][1])).toBe(true);
      const road = defenseRoad(map);
      const play = (level: string, smart: boolean) => {
        const r = newDefenseRun(map, level, 15);
        const spots = range(DEFENSE_W * DEFENSE_H)
          .filter((c) => !road.has(c))
          .map((c) => ({ c, n: [...road].filter((p) => (p % DEFENSE_W - (c % DEFENSE_W)) ** 2 + (Math.floor(p / DEFENSE_W) - Math.floor(c / DEFENSE_W)) ** 2 <= 5).length }))
          .sort((a, b) => b.n - a.n || a.c - b.c);
        const order = ['firewall', 'firewall', 'fan', 'scanner', 'firewall', 'psu', 'antenna', 'scanner'] as const;
        while (!r.over) {
          const acts: DefenseAct[] = [];
          const test = structuredClone(r);
          for (let more = smart; more; ) {
            more = false;
            const k = order[test.towers.length % order.length];
            const up = test.towers.find((t) => t.lv < 3 && test.money >= upgradeCost(t.k, t.lv));
            const act: DefenseAct | null =
              test.towers.length < 8 || !up ? (test.money >= TOWERS[k].cost && test.towers.length < 14 ? [-1, 'b', spots.find((x) => !test.towers.some((t) => t.c === x.c))!.c, k] : null) : [-1, 'u', up.c];
            if (act && defenseAct(test, act)) {
              acts.push(act);
              more = true;
            }
          }
          expect(playDefenseWave(r, acts)).toBe(true);
        }
        return r;
      };
      expect(play('medium', false).wave).toBeLessThan(5);
      const won = Object.fromEntries(['easy', 'medium', 'hard'].map((l) => [l, play(l, true)]));
      if (process.env.SHOW) console.log(map, Object.entries(won).map(([l, r]) => `${l}: Welle ${r.wave}, Leben ${r.lives}, Punkte ${r.score}`).join(' | '));
      expect(won.easy.wave).toBe(15);
      expect(won.medium.wave).toBeGreaterThanOrEqual(12);
    }
    // Eingaben während der Welle zählen im richtigen Schritt, unmögliche werden abgelehnt
    const r = newDefenseRun('board', 'medium', 10);
    expect(defenseAct(r, [-1, 'b', [...defenseRoad('board')][0], 'firewall'])).toBe(false);
    expect(defenseAct(r, [-1, 'b', 0, 'constructor' as any])).toBe(false);
    const a = structuredClone(r);
    startDefenseWave(a);
    while (!(a.t === 40 && defenseAct(a, [40, 'b', 35, 'firewall'])) || a.t === 40) if (stepDefense(a)) break;
    while (a.wave === 0 && !a.over) stepDefense(a);
    expect(playDefenseWave(r, [[40, 'b', 35, 'firewall']])).toBe(true);
    expect(r).toEqual(a);
    expect(playDefenseWave(r, [[99_999, 'b', 0, 'firewall']])).toBe(false);
  });

  it('Hardware-Klicker: Produktion hängt nicht davon ab, wie oft gerechnet wird', () => {
    const r = newClickerRun();
    const go = (...step: ClickerStep) => clickerStep(r, 5, step);
    go('c', 1000, 16);
    expect(r.start).toBe(1000);
    expect(go('b', 1100, 0, 1)).not.toBeNull();
    expect(go('b', 1100, 0, 5)).toBeNull();
    r.boost = { k: 'rate', until: 21_100 };
    const once = structuredClone(r);
    const often = structuredClone(r);
    clickerTo(once, 200_000);
    for (let at = 1100; at < 200_000; at += 700) clickerTo(often, at);
    clickerTo(often, 200_000);
    expect(often.chips).toBeCloseTo(once.chips, 6);
    // Lange weg: fünf Minuten voll, danach halb und höchstens acht Stunden
    expect(clickerAway(r, 60_000)).toBe(60);
    expect(clickerAway(r, 65 * 60_000)).toBe(300 + 1800);
    expect(clickerAway(r, 1e12)).toBe(300 + 4 * 3600);
    // Ein Klickprogramm bringt nicht mehr als 16 Klicks pro Sekunde
    const auto = newClickerRun();
    for (let k = 0; k < 100; k++) clickerStep(auto, 5, ['c', 1000 + k * 100, 100]);
    expect(auto.clicks).toBeLessThanOrEqual(48 + 16 * 10);
    // So viele wie angezeigt sind auch bezahlbar, eins mehr nicht
    for (const chips of [5, 12, 1e4, 1e9, 1e40]) {
      auto.chips = chips;
      const n = clickerMax(auto, 0);
      if (n) expect(clickerCost(auto, 0, n)).toBeLessThanOrEqual(chips);
      if (n < 1000) expect(clickerCost(auto, 0, n + 1)).toBeGreaterThan(chips);
    }
  });

  it('Hardware-Klicker: Angebote, neue Generation und Patente', () => {
    const r = newClickerRun();
    clickerStep(r, 9, ['c', 1000, 40]);
    r.total = 1e12;
    const found: number[] = [];
    for (let at = 1000; at < 1000 + 20 * 100_000; at += 1000) {
      const offer = clickerOffer(r, 9, at);
      if (!offer) continue;
      expect(clickerStep(r, 9, ['l', at, offer.slot + 1])).toBeNull();
      expect(clickerStep(r, 9, ['l', at, offer.slot])).not.toBeNull();
      expect(clickerStep(r, 9, ['l', at, offer.slot])).toBeNull();
      found.push(offer.slot);
    }
    expect(found).toEqual(range(20));
    const more = clickerPatents(r);
    expect(more).toBeGreaterThan(9);
    expect(clickerStep(r, 9, ['x', r.t, 0])).toBeNull();
    expect(clickerStep(r, 9, ['g', r.t])).not.toBeNull();
    expect(clickerStep(r, 9, ['g', r.t])).toBeNull();
    expect([r.patents, r.chips, r.gens]).toEqual([more, 0, 1]);
    expect(clickerStep(r, 9, ['x', r.t, 0])).not.toBeNull();
    expect(r.spent).toBe(1);
    expect(clickerStep(r, 9, ['b', r.t, 99, 1])).toBeNull();
    expect(clickerStep(r, 9, ['z' as any, r.t])).toBeNull();
  });

  describe('Datenwerk', () => {
    const no = (id: string) => DW_KINDS.findIndex((k) => k.id === id);
    const lab = (id: string) => DW_LABS.findIndex((l) => l.id === id);
    /** Alles erforscht, genug Geld, Strom und Platz */
    function rich(...labs: string[]) {
      const r = newDwRun();
      Object.assign(r, { credits: 1e12, power: 40, space: 20, labs: (labs.length ? labs : DW_LABS.map((l) => l.id)).map(lab) });
      const go = (kind: DwStep[0], ...v: number[]) => dwStep(r, 5, [kind, r.t || 1000, ...v]);
      const add = (id: string) => (expect(go('a', no(id), 0, 0)).not.toBeNull(), r.nodes.slice(-1)[0].id);
      return { r, go, add };
    }
    const sold = (r: DwRun) => Object.fromEntries(dwFlow(r).sold);

    it('verschiebt mehrere Module zusammen, keines ragt über den Rand', () => {
      const r = newDwRun();
      const go = (...v: number[]) => dwStep(r, 5, ['v', r.t || 1000, ...v]);
      const at = () => r.nodes.map((n) => [n.x, n.y]);
      expect(go(40, 60, 1, 2)).not.toBeNull();
      expect(at()).toEqual([[120, 260], [500, 260]]);
      expect(go(9999, -9999, 1, 2)).not.toBeNull();
      expect(at()).toEqual([[420, 0], [800, 0]]);
      expect(go(-20, 0, 2)).not.toBeNull();
      expect(at()).toEqual([[420, 0], [780, 0]]);
      expect(go(20, 0)).toBeNull();
      expect(go(20, 0, 1, 99)).toBeNull();
      expect(go(20, 0, 1, 1.5)).toBeNull();
      expect(go(20, 0, ...Array(101).fill(1))).toBeNull();
    });

    it('kopiert Module mit Dateiart, Ausbau und Kabeln zum Preis einzelner Module', () => {
      const { r, go } = rich();
      Object.assign(r, { space: 3, cables: [[1, 0, 2, 0]] });
      r.nodes = r.nodes.map((n) => (n.id === 1 ? { ...n, level: 7, set: 2 } : n));
      const alone: DwRun = structuredClone(r);
      const way = dwFreeShift(r, [1, 2])!;
      expect(go('y', 1, ...way, 1, 2)).not.toBeNull();
      const [x, y] = r.nodes.slice(-2);
      expect([x.k, x.level, x.set, y.k, y.level]).toEqual([0, 7, 2, r.nodes[1].k, 1]);
      expect([x.x - r.nodes[0].x, x.y - r.nodes[0].y]).toEqual(way);
      expect(r.cables).toEqual([[1, 0, 2, 0], [x.id, 0, y.id, 0]]);
      // einzeln aufgestellt und ausgebaut kostet es dasselbe
      for (const s of [['a', 0, 0, 0], ['u', 3, 6], ['a', r.nodes[1].k, 0, 0]] as [DwStep[0], ...number[]][]) expect(dwStep(alone, 5, [s[0], 1000, ...(s.slice(1) as number[])])).not.toBeNull();
      expect(r.credits).toBe(alone.credits);
      // ohne Ausbau
      expect(go('y', 0, ...dwFreeShift(r, [1])!, 1)).not.toBeNull();
      expect(r.nodes.slice(-1)[0]).toMatchObject({ level: 1, set: 2 });
      // über den Rand, unbekannt, doppelt, falsche Angabe, kein Geld
      expect(go('y', 0, 9980, 0, 1)).toBeNull();
      expect(go('y', 0, 0, 20, 99)).toBeNull();
      expect(go('y', 0, 0, 20, 1, 1)).toBeNull();
      expect(go('y', 2, 0, 20, 1)).toBeNull();
      r.credits = 1;
      expect(go('y', 0, 0, 20, 1)).toBeNull();
      // keine Stellplätze mehr
      Object.assign(r, { credits: 1e12, space: 0, nodes: [...r.nodes, ...range(3).map((i) => ({ ...r.nodes[0], id: 50 + i }))] });
      expect(go('y', 0, 0, 20, 1)).toBeNull();
    });

    it('teilt den Platz an einem Eingang gleichmäßig auf und zeigt, was gemischt ankommt', () => {
      const { r } = rich();
      const node = (id: number, kind: string, level: number, set = 0) => ({ id, k: no(kind), level, x: 0, y: 0, set });
      // zwei Downloads, der Virenscanner und die Desinfektion teilen sich eine zu kleine Veredelung
      r.nodes = [node(1, 'down', 10, 0), node(2, 'down', 10, 1), node(3, 'scan', 20), node(4, 'clean', 10), node(5, 'plus', 14), node(6, 'up', 20)];
      r.cables = [[1, 0, 3, 0], [2, 0, 3, 0], [3, 0, 5, 0], [3, 1, 4, 0], [4, 0, 5, 0], [5, 0, 6, 0]];
      const f = dwFlow(r);
      expect(f.nodes[5].state).toBe('full');
      expect(f.cables[0].mb).toBeCloseTo(f.cables[1].mb, 6);
      expect(f.cables[4].mb).toBeCloseTo(f.nodes[4].use, 6);
      expect(f.cables[0].mix).toEqual([[0, 1]]);
      expect(f.cables[2].mix.map(([file]) => file).sort()).toEqual([0, 1]);
      for (const [, share] of f.cables[2].mix) expect(share).toBeCloseTo(0.5, 6);
      // ein schwacher Zulieferer bekommt alles, was er schafft, der andere den Rest
      r.nodes = r.nodes.map((n) => (n.id === 1 ? { ...n, level: 1 } : n));
      const g = dwFlow(r);
      expect(g.cables[0].mb).toBeCloseTo(g.nodes[1].cap, 6);
      expect(g.cables[1].mb).toBeCloseTo(Math.min(g.nodes[2].cap, g.nodes[3].use - g.nodes[1].cap), 6);
    });

    it('beginnt klein, lässt sich vergrößern und nimmt alten Ständen keinen Platz', () => {
      const r = newDwRun();
      const go = (kind: DwStep[0], ...v: number[]) => dwStep(r, 5, [kind, r.t || 1000, ...v]);
      const at = () => [r.nodes[0].x, r.nodes[0].y];
      expect(go('m', 1, 5000, 5000)).not.toBeNull();
      expect(at()).toEqual([800, 540]);
      expect(go('m', 1, -50, -50)).not.toBeNull();
      expect(at()).toEqual([0, 0]);
      expect(go('f')).toBeNull();
      r.credits = 1e12;
      expect(go('f')).not.toBeNull();
      expect(r.credits).toBe(1e12 - 200);
      go('m', 1, 5000, 5000);
      expect(at()).toEqual([960, 660]);
      for (let i = 1; i < 16; i++) expect(go('f')).not.toBeNull();
      expect(go('f')).toBeNull();
      // Stand aus der Zeit der festen Fläche, 2600 × 1800
      const old = newDwRun();
      delete old.area;
      old.nodes = [{ ...old.nodes[0], x: 2600, y: 1800 }, old.nodes[1]];
      expect(dwStep(old, 5, ['m', 1000, 1, 2600, 1800])).not.toBeNull();
      expect([old.nodes[0].x, old.nodes[0].y, old.area]).toEqual([2600, 1800, 12]);
      dwStep(old, 5, ['m', 1000, 1, 0, 0]);
      expect(old.area).toBe(12);
    });

    it('verdient erst mit Kabel und rechnet unabhängig von der Taktung', () => {
      const r = newDwRun();
      expect(dwRate(r)).toBe(0);
      expect(dwStep(r, 5, ['c', 1000, 1, 0, 2, 0])).not.toBeNull();
      expect(r.jobs).toHaveLength(3);
      // 2 MB/s Dokumente, ein Viertel davon befallen und fast wertlos
      expect(dwRate(r)).toBeCloseTo(2 * (0.75 + 0.25 * 0.1), 9);
      r.media = 500;
      const [once, often] = [structuredClone(r), structuredClone(r)];
      dwTo(once, 200_000);
      for (let at = 1100; at < 200_000; at += 700) dwTo(often, at);
      dwTo(often, 200_000);
      expect(often.credits).toBeCloseTo(once.credits, 6);
      expect(often.media).toBeCloseTo(once.media, 6);
      expect(often.jobs.map((j) => j.got)).toEqual(once.jobs.map((j) => expect.closeTo(j.got, 6)));
      // Geschlossen: fünf Minuten voll, danach halb und höchstens acht Stunden
      const away = structuredClone(r);
      away.media = 0;
      dwTo(away, 1000 + 48 * 3_600_000);
      expect(away.total).toBeCloseTo(dwRate(newRunLike(r)) * (300 + 4 * 3600), 3);
    });
    const newRunLike = (r: DwRun) => ({ ...r, media: 0 });

    it('prüft Kabel: kein Kreis, nichts doppelt, nur vorhandene Anschlüsse', () => {
      const { r, go, add } = rich();
      const [a, b] = [add('plus'), add('pack')];
      expect(go('c', a, 0, b, 0)).not.toBeNull();
      expect(dwCableError(r, [b, 0, a, 0])).toBe('circle');
      expect(dwCableError(r, [a, 0, a, 0])).toBe('circle');
      expect(dwCableError(r, [a, 0, b, 0])).toBe('double');
      expect(dwCableError(r, [a, 1, b, 0])).toBe('port');
      expect(dwCableError(r, [2, 0, b, 0])).toBe('port');
      expect(go('c', b, 0, a, 0)).toBeNull();
      expect(go('d', a)).not.toBeNull();
      expect(r.cables).toEqual([]);
      for (const bad of [['a', 99, 0, 0], ['u', 1, 0], ['u', 1, 1.5], ['s', 1, 5], ['s', 2, 0], ['r', 999], ['k', 0], ['z', 1], ['m', 77, 0, 0]] as any[]) expect(go(bad[0], ...bad.slice(1))).toBeNull();
    });

    it('beachtet die Reihenfolge: gepackt lässt sich nicht prüfen, verschlüsselt nicht packen', () => {
      const chain = (...ids: string[]) => {
        const { r, go, add } = rich('scan', 'pack', 'lock', 'plus');
        let last = 1;
        for (const id of ids) {
          const n = add(id);
          go('c', last, 0, n, 0);
          last = n;
        }
        go('c', last, 0, 2, 0);
        return r;
      };
      // geprüft 2, veredelt 4, gepackt 8, verschlüsselt 16
      expect(sold(chain('scan', 'plus', 'pack', 'lock'))).toEqual({ [2 + 4 + 8 + 16]: expect.any(Number) });
      expect(Object.keys(sold(chain('pack', 'scan'))).map(Number)).toEqual([8, 9]);
      expect(Object.keys(sold(chain('lock', 'pack'))).map(Number)).toEqual([16, 17]);
      // Packen halbiert die Größe: derselbe Upload schafft doppelt so viele Dateien
      const count = (r: DwRun) => dwFlow(r).sold.reduce((n, [, f]) => n + f, 0);
      const [plain, packed] = [chain(), chain('pack')];
      for (const r of [plain, packed]) for (const id of r.nodes.map((n) => n.id).filter((x) => x !== 2)) dwStep(r, 5, ['u', r.t, id, 9]);
      expect(count(packed)).toBeCloseTo(count(plain) * 2, 6);
    });

    it('verteilt auf mehrere Kabel, staut zurück und nutzt nie mehr als den Durchsatz', () => {
      const { r, go, add } = rich('scan');
      const l = add('lab');
      go('u', 1, 9);
      go('c', 1, 0, 2, 0);
      go('c', 1, 0, l, 0);
      let f = dwFlow(r);
      expect(f.cables.map((c) => c.mb)).toEqual([expect.closeTo(2), expect.closeTo(2)]);
      expect(f.nodes[1]).toMatchObject({ use: expect.closeTo(4), state: 'wait' });
      expect(f.nodes[2].state).toBe('full');
      go('u', 2, 30);
      f = dwFlow(r);
      expect(f.nodes[1].state).toBe('full');
      expect(f.cables[0].mb + f.cables[1].mb).toBeCloseTo(f.nodes[1].cap);
      // Zu wenig Strom bremst alles
      r.power = 0;
      r.nodes = [...r.nodes];
      expect(dwFlow(r).speed).toBeLessThan(1);
      expect(dwFlow(r).used * dwFlow(r).speed).toBeCloseTo(dwFlow(r).supply);
    });

    it('Studio baut aus zwei Teilen und lässt Überzähliges für andere übrig', () => {
      const { r, go, add } = rich('image', 'studio');
      const [img, studio, up2] = [add('down'), add('studio'), add('up')];
      go('s', 1, 0);
      go('s', img, 1);
      for (const id of [1, img, studio, 2, up2]) go('u', id, 9);
      go('c', 1, 0, studio, 0);
      go('c', img, 0, studio, 1);
      go('c', studio, 0, 2, 0);
      go('c', 1, 0, up2, 0);
      const f = dwFlow(r);
      const web = f.sold.filter(([k]) => k >> 5 === 5).reduce((n, [, x]) => n + x, 0);
      const docs = f.sold.filter(([k]) => k >> 5 === 0).reduce((n, [, x]) => n + x, 0);
      expect(web).toBeGreaterThan(0);
      expect(web * 5).toBeLessThanOrEqual(f.nodes[img].cap * 1.001);
      expect(web + docs).toBeCloseTo(f.nodes[1].use, 1);
      expect(docs).toBeGreaterThan(web);
      // Vertauschte Anschlüsse: falsche Dateien
      go('x', 1, 0, studio, 0);
      go('c', 1, 0, studio, 1);
      expect(dwFlow(r).nodes[studio].state).toBe('wrong');
    });

    it('Aufträge, KI, Umzug und Verbesserungen', () => {
      const { r, go } = rich('train');
      go('c', 1, 0, 2, 0);
      expect(go('o', 0)).toBeNull();
      r.jobs[0].got = r.jobs[0].need;
      const before = r.credits + r.know;
      expect(go('o', 0)).not.toBeNull();
      expect(r.credits + r.know).toBeGreaterThan(before);
      expect(r.jobs[0].got).toBe(0);
      expect(go('n', 1)).not.toBeNull();
      expect(go('n', 1)).toBeNull();
      expect(dwStep(r, 5, ['n', r.t + DW_SWAP_MS, 1])).not.toBeNull();
      expect(go('t')).toBeNull();
      r.data = dwAiNeed(r);
      const rate = dwRate(r);
      expect(go('t')).not.toBeNull();
      expect(dwRate(r) / rate).toBeCloseTo(1.25, 1);
      r.total = 1e12;
      const more = dwCores(r);
      expect(more).toBeGreaterThan(20);
      go('u', 1, 5);
      expect(go('g')).not.toBeNull();
      expect(r).toMatchObject({ cores: more, moves: 1, ai: 0, credits: 60 });
      expect(dwNode(r, 1)!.level).toBe(1);
      expect(r.cables).toHaveLength(1);
      expect(go('g')).toBeNull();
      r.cores = 1e5;
      DW_PERKS.forEach((_, i) => expect(go('k', i)).not.toBeNull());
      expect(go('k', 0)).toBeNull();
      // Geschenkte Stufen dürfen beim Abbauen kein Geld bringen
      r.credits = 1e9;
      const price = dwPrice(r, no('up'));
      expect(go('a', no('up'), 0, 0)).not.toBeNull();
      go('d', r.nodes.slice(-1)[0].id);
      expect(r.credits).toBeLessThan(1e9 - price * 0.4);
    });

    it('Server rechnet Schritte nach, speichert und beendet', () => {
      const { e, s } = make('dataworks', 2, { end: 'c6' });
      const t0 = 10_000_000;
      e.move(s, 0, { t: 'go', from: 0, q: [['c', t0, 1, 0, 2, 0], ['u', t0 + 10, 1, 1]] }, seeded(1), t0 + 10);
      // Doppelt geschickt: wird übersprungen
      e.move(s, 0, { t: 'go', from: 0, q: [['c', t0, 1, 0, 2, 0], ['u', t0 + 10, 1, 1], ['h', t0 + 20]] }, seeded(1), t0 + 20);
      expect(s.seats[0].run.n).toBe(3);
      for (const q of [[['h', t0 + 60_000]], [['u', t0 + 30, 1, 300]], [['c', t0 + 30, 1, 0, 2, 0]], [null], []]) expect(() => e.move(structuredClone(s), 0, { t: 'go', from: 3, q }, seeded(1), t0 + 30)).toThrow();
      const later = JSON.parse(JSON.stringify(s));
      e.reseat!(later, [true, false]);
      e.shift!(later, 86_400_000);
      expect(e.active(later)).toEqual([0]);
      dwTo(s.seats[0].run, t0 + 60_000);
      dwTo(later.seats[0].run, t0 + 60_000 + 86_400_000);
      expect(later.seats[0].run.credits).toBeCloseTo(s.seats[0].run.credits, 6);
      expect(e.info!(later, 0)).toMatchObject({ center: 1 });
      expect(e.quiet!({ t: 'go' })).toBe('own');
      expect(e.replaceable!(make('dataworks', 2, {}).s)).toBe(false);
      s.seats[0].run.total = 1e6;
      e.move(s, 0, { t: 'go', from: 3, q: [['h', t0 + 60_100]] }, seeded(1), t0 + 60_100);
      e.move(s, 1, { t: 'giveup' }, seeded(1), t0 + 60_200);
      expect(e.result(s)).toMatchObject({ winners: [0] });
    });
  });

  it('Hardware-Klicker: gespeicherte Fabrik steht bis zum Laden still', () => {
    const { e, s } = make('clicker', 2, { end: 'm60' });
    const t0 = 10_000_000;
    e.move(s, 0, { t: 'go', from: 0, q: [['c', t0, 40], ['b', t0 + 10, 0, 1]] }, seeded(1), t0 + 10);
    s.seats[0].run.boost = { k: 'rate', until: t0 + 5_000 };
    const later = JSON.parse(JSON.stringify(s));
    e.reseat!(later, [true, false]);
    e.shift!(later, 5 * 86_400_000);
    expect(e.active(later)).toEqual([0]);
    expect(later.seats[1].run.start).toBe(0);
    expect(e.deadline!(later)! - e.deadline!(s)!).toBe(5 * 86_400_000);
    clickerTo(s.seats[0].run, t0 + 60_000);
    clickerTo(later.seats[0].run, t0 + 60_000 + 5 * 86_400_000);
    expect(later.seats[0].run.chips).toBeCloseTo(s.seats[0].run.chips, 6);
    const mark = e.checkpoint!(later);
    e.move(later, 0, { t: 'go', from: 2, q: [['h', t0 + 900_000 + 5 * 86_400_000]] }, seeded(1), t0 + 900_000 + 5 * 86_400_000);
    expect(e.checkpoint!(later)).toBeGreaterThan(mark);
    expect(e.info!(later, 0)).toMatchObject({ generation: 1 });
  });

  it('Hardware-Klicker: Forschungsprojekte und Patent-Verbesserungen', () => {
    const at = 10_000_000;
    const lab = (id: string) => CLICKER_LABS.findIndex((l) => l.id === id);
    const perk = (id: string) => CLICKER_PERKS.findIndex((x) => x.id === id);
    const r = newClickerRun();
    // Alte Spielstände kennen noch keine Projekte
    expect(r.labs).toBeUndefined();
    clickerStep(r, 1, ['c', at, 1]);
    r.own = r.own.map(() => 10);
    expect(clickerStep(r, 1, ['r', at, lab('solder')])).toBeNull();
    // Jedes Projekt und jede Verbesserung lässt sich genau einmal holen, und nichts wird dadurch schlechter
    CLICKER_LABS.forEach((l, i) => {
      r.chips = l.cost;
      const before = [clickerRate(r), clickerPower(r)];
      expect(clickerStep(r, 1, ['r', at, i])).not.toBeNull();
      expect(r.chips).toBe(0);
      if (l.kinds || l.all) expect(clickerRate(r)).toBeGreaterThan(before[0]);
      if (l.click || l.all) expect(clickerPower(r)).toBeGreaterThan(before[1]);
      r.chips = 1e40;
      expect(clickerStep(r, 1, ['r', at, i])).toBeNull();
    });
    expect(clickerStep(r, 1, ['r', at, CLICKER_LABS.length])).toBeNull();
    r.patents = 1e6;
    CLICKER_PERKS.forEach((_, i) => i !== perk('archive') && expect(clickerStep(r, 1, ['x', at, i])).not.toBeNull());
    // Der Preis für das nächste Patent passt zur Zahl der Patente
    r.patents = 100;
    r.total = clickerNextPatent(r) * 1.0001;
    expect(clickerPatents(r)).toBe(1);
    r.total = clickerNextPatent(r) * 0.9999;
    expect(clickerPatents(r)).toBe(0);
    // Neue Generation: Projekte weg, mit Archiv bleiben sie; das zweite Werk startet mit
    r.total = 1e30;
    const kept = { ...r, own: [...r.own], perks: [...r.perks, perk('archive')] };
    clickerStep(r, 1, ['g', at]);
    clickerStep(kept, 1, ['g', at]);
    expect([r.labs, r.own.slice(0, 7)]).toEqual([[], [10, 10, 5, 10, 10, 5, 0]]);
    expect(kept.labs).toHaveLength(CLICKER_LABS.length);
  });

  it('Hardware-Klicker: Schutz vor Auto-Klickern', () => {
    const { e, s } = make('clicker', 2, { end: 'never', guard: 'on' });
    const t0 = 10_000_000;
    const send = (seat: number, ...q: any[]) => e.move(s, seat, { t: 'go', from: s.seats[seat].run.n, q }, seeded(1), q[q.length - 1][1]);
    const run = s.seats[0].run;
    // Zehn Klicks pro Sekunde ohne Pause überhitzen nach gut einer Minute, danach zählt nichts mehr
    let sec = 0;
    while (!run.hot && sec < 300) send(0, ['c', t0 + ++sec * 1000, 10]);
    expect(sec).toBeGreaterThan(55);
    expect(sec).toBeLessThan(70);
    const before = run.clicks;
    send(0, ['c', t0 + ++sec * 1000, 10]);
    expect(run.clicks).toBe(before);
    send(0, ['f', t0 + ++sec * 1000], ['c', t0 + sec * 1000 + 10, 10]);
    expect(run.clicks).toBe(before + 10);
    send(0, ['o', t0 + ++sec * 1000]);
    expect(run.hot).toBe(true);
    // Umschalten darf nur, wer eingeladen hat, und es gilt für alle
    expect(() => send(1, ['s', t0, 0])).toThrow();
    expect(e.quiet!({ t: 'go', q: [['s', t0, 0]] })).toBe(false);
    send(0, ['s', t0 + ++sec * 1000, 0]);
    expect(s.seats.map((x: any) => [x.run.guard, x.run.hot])).toEqual([[false, false], [false, false]]);
    send(0, ['o', t0 + ++sec * 1000], ['c', t0 + sec * 1000, 10]);
    expect(run.clicks).toBe(before + 20);
  });

  it('Hardware-Klicker: erkennt Auto-Klicker an gleichmäßigen Abständen', () => {
    const rng = seeded(5);
    const gaps = (mid: number, spread: number) => range(40).map(() => mid + (rng.int(2001) / 1000 - 1) * spread * mid);
    expect(clickerRobotic(gaps(100, 0.05))).toBe(true);
    expect(clickerRobotic([...gaps(500, 0.01).slice(3), 900, 30, 700])).toBe(true);
    expect(clickerRobotic(gaps(20, 0.5))).toBe(true);
    for (let i = 0; i < 200; i++) expect(clickerRobotic(gaps(150, 0.2))).toBe(false);
    expect(clickerRobotic(gaps(100, 0).slice(1))).toBe(false);
  });

  it('Hardware-Klicker: Server rechnet nach, Zeitlimit, Ziel und doppelte Pakete', () => {
    const { e, s } = make('clicker', 2, { end: 'm10' });
    const t0 = 10_000_000;
    const send = (seat: number, from: number, q: any[], now = t0 + 1000) => e.move(s, seat, { t: 'go', from, q }, seeded(1), now);
    expect(e.deadline!(s)).toBeNull();
    send(0, 0, [['c', t0, 20], ['b', t0 + 10, 0, 1]]);
    send(0, 0, [['c', t0, 20], ['b', t0 + 10, 0, 1], ['c', t0 + 500, 2]]);
    expect(s.seats[0].run.clicks).toBe(22);
    for (const q of [[['c', t0 + 60_000, 1]], [['c', t0 - 5, 1]], [['c', t0 + 600, 1e9]], ['c'], [], [['b', t0 + 600, 11, 1]]]) expect(() => send(0, 3, q)).toThrow();
    expect(() => send(0, 9, [['c', t0 + 600, 1]])).toThrow();
    expect(e.quiet!({ t: 'go' })).toBe('own');
    expect(e.quiet!({ t: 'giveup' })).toBe(false);
    // Die Uhr läuft für jede Person ab dem eigenen ersten Klick
    expect(e.deadline!(s)).toBe(t0 + 600_000);
    expect(e.tick!(s, t0 + 601_500, seeded(1))).toBe(true);
    expect(e.active(s)).toEqual([1]);
    expect(s.seats[0].run.t).toBe(t0 + 600_000);
    send(1, 0, [['c', t0 + 700_000, 5]], t0 + 700_100);
    send(1, 1, [['c', t0 + 1_300_000, 5]], t0 + 1_300_000);
    expect(e.result(s)!.winners).toEqual([0]);

    const race = make('clicker', 2, { end: 'c6' });
    for (const seat of [0, 1]) {
      race.e.move(race.s, seat, { t: 'go', from: 0, q: [['c', t0, 1]] }, seeded(1), t0);
      race.s.seats[seat].run.own[4] = 20 + seat * 20;
      race.e.move(race.s, seat, { t: 'go', from: 1, q: [['h', t0 + 290_000 - seat * 100_000]] }, seeded(1), t0 + 290_000);
    }
    expect(race.e.result(race.s)).toMatchObject({ winners: [1] });
    expect(race.e.replaceable!(race.s)).toBe(true);
    expect(e.replaceable!(make('clicker', 2, {}).s)).toBe(false);
  });

  it('Seifenblasen: Bahn endet immer auf einem freien Feld, Felder sind zu schaffen', () => {
    const cleared: Record<string, number> = { easy: 0, medium: 0, hard: 0 };
    for (const level of Object.keys(cleared)) {
      for (const seed of range(8)) {
        const r = newBubblesRun(seed, level);
        while (!r.over) {
          const all = range(41).map((k): [number, number] => [(k - 20) * 45, -400]);
          // Mitspieler: der Schuss mit den meisten Punkten
          let best: [number, number] = all[20];
          let top = -1;
          for (const m of all) {
            const c = structuredClone(r);
            const p = bubblePath(c, ...m)!;
            expect(c.rows[p.y]?.[p.x] ?? 0).toBe(0);
            bubbleStep(c, seed, level, 1, m);
            const v = c.score * 10 + (BUBBLES_ROWS - p.y);
            if (v > top) [top, best] = [v, m];
          }
          expect(bubbleStep(r, seed, level, 1, best)).toBeTruthy();
          expect(r.rows.length).toBeLessThanOrEqual(BUBBLES_ROWS + 1);
        }
        if (r.field) cleared[level]++;
      }
    }
    if (process.env.SHOW) console.log('Seifenblasen geschafft von 8:', cleared);
    expect(cleared.easy).toBeGreaterThanOrEqual(6);
    expect(cleared.medium).toBeGreaterThanOrEqual(3);
    const r = newBubblesRun(1, 'easy');
    expect(bubbleStep(r, 1, 'easy', 1, [100, 5])).toBeNull();
    expect(bubbleStep(r, 1, 'easy', 1, [0, 0])).toBeNull();
  });

  it('Geheimschrift: Text bleibt geheim, Fehler und Tipps zählen', () => {
    for (const lang of Object.values(CIPHER_TEXTS)) for (const t of Object.values(lang).flat()) expect(t).toMatch(/^[A-Za-zÄÖÜäöüß ,]+$/);
    const { e, s } = make('cipher', 2, { rounds: 1, errors: 3 });
    expect(e.view(s, 0).cells).toEqual([]);
    for (const i of [0, 1]) e.move(s, i, { t: 'start' }, seeded(1), 1000);
    const p = s.puzzles[0];
    const v = e.view(s, 0);
    expect(Object.keys(v.known)).toHaveLength(p.given.length);
    expect(JSON.stringify(v)).not.toContain(p.text);
    const left = range(p.letters.length).map((i) => i + 1).filter((n) => !p.given.includes(n));
    e.move(s, 0, { t: 'hint', at: 0, n: left[0] }, seeded(1), 2000);
    for (const n of left.slice(1)) e.move(s, 0, { t: 'guess', at: 0, n, c: p.letters[n - 1] }, seeded(1), 6000);
    expect(s.seats[0]).toMatchObject({ solved: [true], done: 5000 + 30_000 });
    expect(e.view(s, 0).texts).toEqual([p.text]);
    expect(e.view(s, 1).texts).toEqual([]);
    const bad = p.letters[left[0] - 1] === 'A' ? 'B' : 'A';
    for (let k = 0; k < 3; k++) e.move(s, 1, { t: 'guess', at: 0, n: left[0], c: bad }, seeded(1), 7000);
    expect(s.seats[1].solved).toEqual([false]);
    expect(e.result(s)!.winners).toEqual([0]);
  });

  it('Planetenschwarm: faire Karten, Schiffe gehen nicht verloren, Computer bringen das Spiel zu Ende', () => {
    for (const size of ['small', 'medium', 'large']) {
      for (const n of [2, 3, 4, 5, 6]) {
        for (const seed of range(6)) {
          const w = newPlanetWorld(seed, n, 0, size, 'medium');
          expect(planetTotals(w)).toEqual(range(n).map(() => ({ planets: 1, ships: 60 })));
          expect(w.planets.every((p) => p.x - p.r > 0 && p.y - p.r > 0 && p.x + p.r < 1000 && p.y + p.r < 620)).toBe(true);
          expect(w.planets.length).toBeGreaterThan(n + 1);
        }
      }
    }
    const w = newPlanetWorld(1, 2, 0, 'medium', 'medium');
    const [from] = w.planets.flatMap((p, i) => (p.s === 0 ? [i] : []));
    runPlanets(w, [{ k: 0, s: 0, from: [from], to: 0, p: 50 }, { k: 0, s: 1, from: [from], to: 0, p: 50 }], 1);
    expect(w.fleets).toHaveLength(1);
    expect(planetTotals(w)[0].ships).toBe(60);
    // Nur Computer: endet, bevor die Zeit um ist
    const ends = range(6).map((seed) => {
      const g = newPlanetWorld(seed, 1, 2, 'medium', 'hard');
      g.humans = 0;
      let t = 0;
      while (g.gone.filter((_, s) => planetTotals(g)[s].planets).length > 1 && t < 6000) {
        // Ohne Menschen gilt das Spiel als vorbei, darum einzeln weiterrechnen
        stepPlanets(g, []);
        t = g.tick;
      }
      return t;
    });
    expect(ends.filter((t) => t < 6000).length).toBeGreaterThanOrEqual(4);
    const { e, s } = make('planets', 2, { computers: 0 });
    for (const i of [0, 1]) e.move(s, i, { t: 'next' }, seeded(2), 0);
    expect(() => e.move(s, 0, { t: 'turn', k: 5, from: [0], to: 999, p: 50 }, seeded(1), 5000)).toThrow();
    e.move(s, 1, { t: 'giveup' }, seeded(1), 6000);
    expect(planetsOver(s.base)).toBe(true);
    expect(e.result(s)!.winners).toEqual([0]);
  });
});

describe('Hardware-Tycoon', () => {
  const start = (n = 1, o: any = {}) => {
    const e = engineOf('tycoon');
    const rng = seeded(5);
    const s = e.setup(n, cleanOptions(e, o), rng, 0);
    return { e, rng, s, go: (seat: number, m: any) => e.move(s, seat, m, rng, 0) };
  };
  const design = (s: any, extra: object = {}) => {
    const f = s.firms[0];
    return { ...emptyDesign('desktop', s.q / 4, f.tech, { ...f }), name: 'Eins', ...extra };
  };

  it('entwickelt, verkauft und rechnet ab', () => {
    const { s, go } = start();
    const cash = s.firms[0].cash;
    go(0, { t: 'develop', design: design(s), launch: 1 });
    expect(s.firms[0].cash).toBeLessThan(cash);
    go(0, { t: 'ready' });
    go(0, { t: 'ready' });
    const [p] = s.firms[0].products;
    expect(p.sold).toBeGreaterThan(0);
    const r = s.firms[0].report;
    expect(r.profit).toBe(r.revenue + r.eco + r.services + r.patents - r.making - r.running - r.ads - r.interest);
    expect(s.q).toBe(1976 * 4);
  });

  it('lehnt unmögliche Entwürfe und Züge ab', () => {
    const { s, go } = start();
    const bad = [
      design(s, { focus: [10, 10, 10, 10] }), design(s, { cat: 'phone' }), design(s, { parts: { cpu: 9 } }), design(s, { price: -5 }), design(s, { price: NaN }), design(s, { name: ' ' }),
      design(s, { color: 'url(x)' }), design(s, { clock: 9 }), design(s, { parts: { ...design(s).parts, cpu: 'p99' } }), design(s, { focus: [11, -1, 0, 0] }),
    ];
    for (const d of bad) expect(() => go(0, { t: 'develop', design: d, launch: 0 })).toThrow();
    for (const m of [
      { t: 'develop' }, { t: 'research', line: 'cpu' }, { t: 'research', line: 'constructor' }, { t: 'build', b: 'cash', up: true }, { t: 'build', b: 'lab', up: false }, { t: 'loan', n: 1e12 }, { t: 'loan', n: -5 },
      { t: 'ads', n: 7 }, { t: 'buy', i: 99 }, { t: 'deliver', id: 1 }, { t: 'x' }, { t: 'develop', design: design(s, { cat: 'toString' }), launch: 0 },
    ]) expect(() => go(0, m)).toThrow();
    expect(s.firms[0].dev).toEqual([]);
  });

  /** Spielt, bis nichts mehr in Entwicklung ist */
  const finish = (s: any, go: (seat: number, m: any) => void) => {
    while (s.firms[0].dev.length) go(0, { t: 'ready' });
  };
  const program = (s: any, cat: 'software' | 'game', extra: object = {}) => ({ ...emptyDesign(cat, s.q / 4, s.firms[0].tech, { ...s.firms[0] }), name: 'Prog', ...extra });

  it('entwickelt Spiele mit Fortsetzung und neuer Fassung', () => {
    const { s, go } = start(1, { period: 'middle' });
    s.firms[0].cash = 1e9;
    go(0, { t: 'develop', design: program(s, 'game', { genre: 3 }), launch: 0 });
    finish(s, go);
    const [one] = s.firms[0].products;
    expect(one).toMatchObject({ cat: 'game', genre: 3 });
    expect(one.sold).toBeGreaterThan(0);
    // kein Bauteil für Geräte
    expect(s.firms[0].chips).toEqual([]);
    for (const bad of [{ follow: 'sequel', prev: 'p99' }, { follow: 'x', prev: one.id }, { genre: 7 }]) expect(() => go(0, { t: 'develop', design: program(s, 'game', bad), launch: 0 })).toThrow();
    expect(() => go(0, { t: 'develop', design: program(s, 'software', { follow: 'version', prev: one.id }), launch: 0 })).toThrow();
    one.sold = 1e9;
    go(0, { t: 'develop', design: program(s, 'game', { name: 'Teil 2', follow: 'sequel', prev: one.id }), launch: 0 });
    expect(s.firms[0].dev[0].hype).toBeGreaterThan(0.2);
    finish(s, go);
    // Die Fortsetzung steht neben dem ersten Teil, die neue Fassung löst ihn ab
    expect(s.firms[0].products.map((p: any) => p.name)).toEqual(['Prog', 'Teil 2']);
    const cash = s.firms[0].cash;
    go(0, { t: 'develop', design: program(s, 'game', { name: 'Neu', follow: 'version', prev: one.id }), launch: 0 });
    const cheap = cash - s.firms[0].cash;
    expect(s.firms[0].dev[0].genre).toBe(3);
    finish(s, go);
    expect(s.firms[0].products.map((p: any) => p.name)).toEqual(['Teil 2', 'Neu']);
    expect(s.firms[0].archive[0]).toMatchObject({ id: one.id, out: true, units: 0 });
    const before = s.firms[0].cash;
    go(0, { t: 'develop', design: program(s, 'game'), launch: 0 });
    expect(before - s.firms[0].cash).toBeGreaterThan(cheap * 1.3);
  });

  it('bietet Handy, Server und Smartwatch an, trennt aber Server und Computer', () => {
    expect(systemsFor('game', 1993)).toEqual([0, 1, 2]);
    expect(systemsFor('software', 1993)).toEqual([0, 2, 4]);
    expect(systemsFor('software', 2015)).toEqual([0, 2, 3, 4, 5]);
    const { s, go } = start(1, { period: 'late' });
    const f = s.firms[0];
    f.cash = 1e9;
    expect(() => go(0, { t: 'develop', design: program(s, 'software', { on: [0, 4] }), launch: 0 })).toThrow('Server software does not run on computers');
    go(0, { t: 'develop', design: program(s, 'software', { on: [4] }), launch: 0 });
    finish(s, go);
    const [p] = f.products;
    expect(p.units).toBeGreaterThan(0);
    expect(titlesOf(f, 'server')).toBe(1);
    expect(titlesOf(f, 'desktop')).toBe(0);
    expect(() => go(0, { t: 'port', id: p.id, to: 0 })).toThrow();
    go(0, { t: 'port', id: p.id, to: 2 });
    go(0, { t: 'ready' });
    expect(p.on).toEqual([2, 4]);
  });

  it('entwickelt Betriebssysteme für mehrere Prozessorfamilien und portiert sie später', () => {
    const { s, go } = start(1, { period: 'late' });
    const f = s.firms[0];
    f.cash = 1e10;
    f.studio = 3;
    const [ix86, , arn] = [7, 8, 9];
    const os = (on?: number[]) => ({ ...emptyDesign('os', s.q / 4, f.tech, f), name: 'System', ...(on ? { on } : {}) });
    expect(os().on).toEqual([ix86]);
    const cost = (on: number[]) => rateDesign(os(on), s.q / 4, f).dev;
    expect(cost([ix86, arn])).toBeGreaterThan(cost([ix86]) * 1.2);
    // 0 = Computer gilt für Programme, 8-Bit-Chips gibt es 2005 nicht mehr
    for (const on of [[], [0], [6]]) expect(() => go(0, { t: 'develop', design: os(on), launch: 0, sell: false })).toThrow();
    go(0, { t: 'develop', design: os([ix86]), launch: 0, sell: false });
    finish(s, go);
    const [chip] = f.chips;
    expect(chip.on).toEqual([ix86]);
    const phone = { ...emptyDesign('phone', s.q / 4, f.tech, f), name: 'Handy' };
    expect(phone.parts.os).not.toBe(chip.id);
    expect(emptyDesign('desktop', s.q / 4, f.tech, f).parts.os).toBe(chip.id);
    const send = () => go(0, { t: 'develop', design: { ...phone, parts: { ...phone.parts, os: chip.id } }, launch: 0 });
    expect(send).toThrow();
    go(0, { t: 'port', id: chip.id, to: arn });
    expect(busyPlaces(f, 'component')).toBe(1);
    expect(busyPlaces(f, 'software')).toBe(0);
    while (f.ports.length) go(0, { t: 'ready' });
    expect(chip.on).toEqual([ix86, arn]);
    send();
    // Im Handel gilt dieselbe Liste
    if (!f.products.some((p: any) => p.id === chip.id)) go(0, { t: 'market', id: chip.id, price: 100, n: 0 });
    expect(f.products.find((p: any) => p.id === chip.id).on).toEqual([ix86, arn]);
    // Ohne Angabe (ältere Spielstände) läuft es überall
    delete chip.on;
    expect(fitsInto(chip, 'watch')).toBe(true);
  });

  it('verbessert Betriebssysteme mit Patches und Updates, auch in Geräten', () => {
    const { s, go } = start(1, { period: 'late' });
    const f = s.firms[0];
    f.cash = 1e10;
    f.studio = 3;
    const wait = () => { while (f.works?.length) go(0, { t: 'ready' }); };
    go(0, { t: 'develop', design: { ...emptyDesign('os', s.q / 4, f.tech, f), name: 'System' }, launch: 0, sell: false });
    finish(s, go);
    const [chip] = f.chips;
    chip.defect = 0.1;
    go(0, { t: 'develop', design: { ...emptyDesign('desktop', s.q / 4, f.tech, f), name: 'PC' }, launch: 0 });
    finish(s, go);
    const pc = f.products.find((p: any) => p.name === 'PC');
    expect(pc.parts.os).toBe(chip.id);
    const old = { ...pc };
    go(0, { t: 'upgrade', id: chip.id, kind: 'patch' });
    expect(busyPlaces(f, 'component')).toBe(1);
    expect(() => go(0, { t: 'upgrade', id: chip.id, kind: 'patch' })).toThrow();
    wait();
    expect(chip.defect).toBeCloseTo(0.045);
    expect(chip.ver).toEqual([0, 1]);
    expect(pc.defect).toBeLessThan(old.defect);
    expect(pc.tech).toBe(old.tech);
    chip.tech -= 3;
    const { tech } = chip;
    go(0, { t: 'upgrade', id: chip.id, kind: 'update' });
    wait();
    expect(chip.tech).toBeCloseTo(tech + 1.5);
    expect(chip.ver).toEqual([1, 0]);
    expect(pc.tech).toBeGreaterThan(old.tech);
    // Nur Spiele bekommen Erweiterungen, Geräte gar nichts davon
    expect(() => go(0, { t: 'upgrade', id: chip.id, kind: 'dlc', name: 'Mehr', price: 5 })).toThrow();
    expect(() => go(0, { t: 'upgrade', id: pc.id, kind: 'patch' })).toThrow();
    expect(() => go(0, { t: 'upgrade', id: chip.id, kind: 'constructor' })).toThrow();
  });

  it('verkauft Erweiterungen für Spiele an die Spielerschaft', () => {
    const { s, go } = start(1, { period: 'late' });
    const f = s.firms[0];
    f.cash = 1e10;
    f.studio = 3;
    go(0, { t: 'develop', design: { ...emptyDesign('game', s.q / 4, f.tech, f), name: 'Spiel' }, launch: 2 });
    finish(s, go);
    const [game] = f.products;
    game.sold = 1_000_000;
    for (const price of [-1, 2.5, '9']) expect(() => go(0, { t: 'upgrade', id: game.id, kind: 'dlc', name: 'Insel', price })).toThrow();
    go(0, { t: 'upgrade', id: game.id, kind: 'dlc', name: 'Insel', price: 15 });
    go(0, { t: 'stop', id: game.id, upgrade: true });
    expect(f.works).toEqual([]);
    go(0, { t: 'upgrade', id: game.id, kind: 'dlc', name: 'Insel', price: 15 });
    while (f.works.length) go(0, { t: 'ready' });
    go(0, { t: 'ready' });
    const [dlc] = game.dlcs;
    expect(dlc.sold).toBeGreaterThan(50_000);
    expect(dlc.sold).toBeLessThan(game.sold * 0.6);
    expect(dlc.earned).toBe(dlc.sold * 15);
    go(0, { t: 'upgrade', id: game.id, kind: 'dlc', name: 'Geschenk', price: 0 });
    while (f.works.length) go(0, { t: 'ready' });
    expect(game.dlcs[1].earned).toBe(0);
  });

  it('portiert Programme auf weitere Systeme', () => {
    const { s, go } = start(1, { period: 'middle' });
    const f = s.firms[0];
    f.cash = 1e9;
    for (const on of [[], [2], [3], ['0'], 0]) expect(() => go(0, { t: 'develop', design: program(s, 'game', { on }), launch: 0 })).toThrow();
    go(0, { t: 'develop', design: program(s, 'game'), launch: 0 });
    finish(s, go);
    const [p] = f.products;
    expect(p.on).toEqual([0]);
    // dieselbe Partie ohne Portierung zum Vergleich, damit neue Produkte der Konkurrenz nicht mitzählen
    const other = start(1, { period: 'middle' });
    other.s.firms[0].cash = 1e9;
    other.go(0, { t: 'develop', design: program(other.s, 'game'), launch: 0 });
    finish(other.s, other.go);
    // 1990 gibt es noch keine Mobilgeräte, Web ist nichts für Spiele
    for (const to of [0, 2, 3, undefined]) expect(() => go(0, { t: 'port', id: p.id, to })).toThrow();
    go(0, { t: 'port', id: p.id, to: 1 });
    expect(() => go(0, { t: 'port', id: p.id, to: 1 })).toThrow();
    // belegt den einzigen Platz für Programme
    expect(() => go(0, { t: 'develop', design: program(s, 'game'), launch: 0 })).toThrow('The studio is busy');
    go(0, { t: 'ready' });
    other.go(0, { t: 'ready' });
    expect(p.on).toEqual([0, 1]);
    expect(p.units).toBeGreaterThan(other.s.firms[0].products[0].units * 1.3);
    go(0, { t: 'develop', design: program(s, 'game', { follow: 'version', prev: p.id }), launch: 0 });
    expect(f.dev[0].on).toEqual([0, 1]);
  });

  it('bringt Farben und Sondereditionen heraus', () => {
    const { s, go } = start();
    const f = s.firms[0];
    f.cash = 1e9;
    go(0, { t: 'develop', design: design(s), launch: 0 });
    finish(s, go);
    const [p] = f.products;
    for (const m of [{ color: p.color }, { color: 'red' }, {}, { color: '#112233', special: true, name: ' ' }]) expect(() => go(0, { t: 'edition', id: p.id, ...m })).toThrow();
    for (let i = 0; i < 6; i++) go(0, { t: 'edition', id: p.id, color: `#00000${i}` });
    expect(() => go(0, { t: 'edition', id: p.id, color: '#00000a' })).toThrow('There are enough colors of this product');
    const fans = f.fans;
    go(0, { t: 'edition', id: p.id, color: '#d4af37', special: true, name: 'Eins Gold' });
    expect(f.fans).toBeGreaterThanOrEqual(fans);
    expect(p.special).toEqual({ name: 'Eins Gold', color: '#d4af37', q: s.q });
    expect(() => go(0, { t: 'edition', id: p.id, color: '#d4af37', special: true, name: 'Noch eine' })).toThrow('The last special edition is still on sale');
    go(0, { t: 'ready' });
    go(0, { t: 'ready' });
    go(0, { t: 'edition', id: p.id, color: '#d4af37', special: true, name: 'Noch eine' });
  });

  it('macht Programme zu Open Source: keine Einnahmen, mehr Fans', () => {
    const { s, go } = start(1, { period: 'middle' });
    const f = s.firms[0];
    f.cash = 1e9;
    go(0, { t: 'develop', design: program(s, 'software'), launch: 0 });
    go(0, { t: 'develop', design: design(s, { cat: 'laptop', parts: emptyDesign('laptop', s.q / 4, f.tech, { ...f }).parts }), launch: 0 });
    finish(s, go);
    const soft = f.products.find((p: any) => p.cat === 'software');
    const fans = f.fans;
    expect(() => go(0, { t: 'source', id: f.products.find((p: any) => p.cat === 'laptop').id })).toThrow();
    go(0, { t: 'source', id: soft.id });
    expect(f.fans).toBeGreaterThan(fans);
    expect(f.products.some((p: any) => p.id === soft.id)).toBe(false);
    expect(f.open).toMatchObject([{ id: soft.id, name: 'Prog' }]);
    expect(() => go(0, { t: 'source', id: soft.id })).toThrow();
    expect(() => go(0, { t: 'market', id: soft.id, price: 50 })).toThrow();
  });

  it('hält eine geöffnete Plattform offen, erst der Nachfolger darf wieder geschlossen sein', () => {
    const { s, go } = start();
    const f = s.firms[0];
    f.cash = 1e9;
    go(0, { t: 'develop', design: design(s), launch: 0 });
    finish(s, go);
    const [p] = f.products;
    expect(p.platform).toBe(1);
    go(0, { t: 'platform', id: p.id, n: 0 });
    go(0, { t: 'platform', id: p.id, n: 1 });
    go(0, { t: 'platform', id: p.id, n: 2 });
    for (const n of [0, 1, 2, 3]) expect(() => go(0, { t: 'platform', id: p.id, n })).toThrow();
    // auch nicht über Archiv und Rückkehr
    go(0, { t: 'end', id: p.id });
    expect(() => go(0, { t: 'platform', id: p.id, n: 0 })).toThrow();
    go(0, { t: 'market', id: p.id, price: 500 });
    expect(f.products[0].platform).toBe(2);
    go(0, { t: 'develop', design: design(s, { name: 'Zwei', platform: 0, follow: 'version', prev: p.id }), launch: 0 });
    finish(s, go);
    expect(f.products.map((x: any) => x.platform)).toEqual([2, 0]);
  });

  it('hält Fertiges zurück, vermarktet es später, archiviert und wirbt', () => {
    const { s, go } = start();
    const f = s.firms[0];
    f.cash = 1e9;
    go(0, { t: 'develop', design: design(s), launch: 2, sell: false });
    finish(s, go);
    expect(f.products).toEqual([]);
    const [kept] = f.archive;
    expect(kept.out).toBeUndefined();
    go(0, { t: 'ready' });
    expect(kept.sold).toBe(0);
    let cash = f.cash;
    go(0, { t: 'market', id: kept.id, price: 700, launch: 1 });
    expect(f.cash).toBeLessThan(cash);
    expect(f.products[0]).toMatchObject({ since: s.q, price: 700, launch: 1 });
    expect(f.archive).toEqual([]);
    expect(() => go(0, { t: 'promo', id: kept.id, n: 1 })).toThrow('The last campaign is still running');
    go(0, { t: 'ready' });
    go(0, { t: 'ready' });
    cash = f.cash;
    for (const n of [0, 3, undefined]) expect(() => go(0, { t: 'promo', id: kept.id, n })).toThrow();
    go(0, { t: 'promo', id: kept.id, n: 2 });
    expect(f.cash).toBeLessThan(cash);
    expect(f.products[0]).toMatchObject({ launch: 2, promo: s.q });
    const { since, sold } = f.products[0];
    go(0, { t: 'end', id: kept.id });
    go(0, { t: 'ready' });
    expect(f.archive[0].sold).toBe(sold);
    // Eine Rückkehr ist keine Neuheit
    go(0, { t: 'market', id: kept.id, price: 300 });
    expect(f.products[0].since).toBe(since);
  });

  it('spielt Spielstände ohne Fans, Archiv und Plattformen weiter', () => {
    const { e, s, go } = start();
    const f = s.firms[0];
    go(0, { t: 'develop', design: design(s), launch: 0 });
    finish(s, go);
    for (const k of ['fans', 'archive', 'open']) delete f[k];
    for (const k of ['platform', 'live']) delete f.products[0][k];
    expect(e.view(s, 0).me.fans).toBeGreaterThan(0);
    go(0, { t: 'ready' });
    expect(f.fans).toBeGreaterThan(0);
    expect(f.report.eco).toBeGreaterThan(0);
    go(0, { t: 'end', id: f.products[0].id });
    expect(f.archive).toHaveLength(1);
  });

  it('hält im Versus Geld, Forschung und Entwürfe der anderen geheim', () => {
    const { e, s, go } = start(2);
    go(0, { t: 'develop', design: design(s, { name: 'Geheimprojekt' }), launch: 0 });
    const seen = JSON.stringify(e.view(s, 1));
    expect(seen).not.toContain('Geheimprojekt');
    expect(e.view(s, 1).firms[0].cash).toBeUndefined();
    expect(e.view(s, null).me).toBeNull();
    go(0, { t: 'ready' });
    expect(e.active(s)).toEqual([1]);
    expect(s.q).toBe(1975 * 4);
    go(1, { t: 'ready' });
    expect(s.q).toBe(1975 * 4 + 2);
  });

  it('führt im Koop eine gemeinsame Firma', () => {
    const { e, s, go } = start(3, { mode: 'coop' });
    expect(s.firms).toHaveLength(1);
    go(2, { t: 'research', line: 'ram' });
    expect(e.view(s, 0).me.jobs).toHaveLength(1);
    e.leave!(s, 1, 1);
    expect(s.firms[0].auto).toBe(false);
    go(1, e.auto(s, 1, seeded(1)));
    go(0, { t: 'ready' });
    go(2, { t: 'ready' });
    expect(e.active(s)).toEqual([0, 2]);
  });

  it('geht nach dem Aufgeben mit dem Computer weiter und endet, wenn alle weg sind', () => {
    const { e, s, rng, go } = start(2);
    go(1, { t: 'ready' });
    e.leave!(s, 0, 1);
    go(0, e.auto(s, 0, rng));
    expect(e.active(s)).toEqual([1]);
    expect(s.firms[0].auto).toBe(true);
    e.leave!(s, 1, 0);
    expect(e.result(s)!.winners).toEqual([]);
  });

  it('meldet ohne Einnahmen irgendwann Konkurs an', () => {
    const { e, s, go } = start();
    while (!e.result(s)) go(0, { t: 'ready' });
    expect(e.result(s)!.reason).toBe('Bankrupt');
    expect(s.q).toBeLessThan(1985 * 4);
  });

  const part = (s: any, cat: any, extra: object = {}) => ({ ...emptyDesign(cat, s.q / 4, s.firms[0].tech, { ...s.firms[0] }), name: 'Teil', ...extra });

  it('entwickelt alle neun Komponenten für eigene Geräte und macht sie dadurch billiger', () => {
    for (const cat of TYCOON_COMPONENTS) {
      const { s, go } = start(1, { rivals: 'none' });
      go(0, { t: 'develop', design: part(s, cat), launch: 0, sell: false });
      while (!s.firms[0].chips.length) go(0, { t: 'ready' });
      const f = s.firms[0];
      expect(f.products).toEqual([]);
      const device = design(s);
      expect(Object.values(device.parts)).toContain(f.chips[0].id);
      const line = Object.keys(device.parts).find((l) => (device.parts as any)[l] === f.chips[0].id)!;
      const plain = { ...device, parts: { ...device.parts, [line]: 0 } };
      expect(unitCost(device, s.q / 4, f)).toBeLessThan(unitCost(plain, s.q / 4, f));
      go(0, { t: 'develop', design: device, launch: 0 });
      expect(f.dev).toHaveLength(1);
    }
  });

  it('verkauft Komponenten erst ab dem nötigen Forschungsstand einzeln', () => {
    const { s, go } = start(1, { rivals: 'none' });
    const f = s.firms[0];
    f.cash = 1e9;
    s.q = 1978 * 4;
    expect(() => go(0, { t: 'develop', design: part(s, 'ram'), launch: 0, sell: true })).toThrow('Your research is not far enough');
    go(0, { t: 'develop', design: part(s, 'ram'), launch: 2, sell: false });
    while (!f.chips.length) go(0, { t: 'ready' });
    const id = f.chips[0].id;
    expect(() => go(0, { t: 'market', id, price: 90 })).toThrow('Your research is not far enough');
    go(0, { t: 'research', line: 'ram' });
    while (f.jobs.length) go(0, { t: 'ready' });
    expect(() => go(0, { t: 'market', id: 'p99', price: 90 })).toThrow();
    expect(() => go(0, { t: 'market', id, price: -1 })).toThrow();
    go(0, { t: 'market', id, price: 90 });
    expect(() => go(0, { t: 'market', id, price: 90 })).toThrow();
    go(0, { t: 'ready' });
    expect(f.products[0].sold).toBeGreaterThan(0);
    // Vom Markt genommen bleibt sie für eigene Geräte da
    go(0, { t: 'end', id });
    expect(f.chips.map((c: any) => c.id)).toContain(id);
  });

  it('hält Komponenten auseinander: eigene Plätze, nur passende Teile, nicht ineinander', () => {
    const { s, go } = start();
    const f = s.firms[0];
    f.cash = 1e9;
    go(0, { t: 'develop', design: design(s), launch: 0 });
    go(0, { t: 'develop', design: part(s, 'case'), launch: 0, sell: false });
    go(0, { t: 'develop', design: part(s, 'ram'), launch: 0, sell: false });
    expect(() => go(0, { t: 'develop', design: part(s, 'psu'), launch: 0, sell: false })).toThrow('The studio is busy');
    while (f.dev.length) go(0, { t: 'ready' });
    const ram = f.chips.find((c: any) => c.cat === 'ram')!.id;
    const d = design(s);
    expect(() => go(0, { t: 'develop', design: { ...d, parts: { ...d.parts, os: ram } }, launch: 0 })).toThrow();
    const p = part(s, 'ram');
    expect(() => go(0, { t: 'develop', design: { ...p, parts: { ...p.parts, ram } }, launch: 0, sell: false })).toThrow();
  });

  it('überträgt Mängel einer Komponente auf das Gerät', () => {
    const { s } = start();
    const own = (defect: number) => ({ ...s.firms[0], chips: [{ id: 'x', cat: 'cpu' as const, tech: 1975, defect }] });
    const d = design(s, { parts: { ...design(s).parts, cpu: 'x' } });
    expect(rateDesign(d, 1975, own(0.1)).defect).toBeGreaterThan(rateDesign(d, 1975, own(0.01)).defect);
  });

  it('nennt zu jedem Produkt der Konkurrenz Bauteile, die zu seinem Technikstand passen', () => {
    const { s } = start();
    for (const cat of TYCOON_CAT_IDS) {
      const old = Object.fromEntries(partsAt(cat, usualTech(cat, 2000) - 5));
      const usual = Object.fromEntries(partsAt(cat, usualTech(cat, 2000)));
      for (const [l] of tycoonParts(cat)) {
        expect(usual[l]).toBe(usualLevel(l, 2000));
        expect(old[l]).toBeLessThanOrEqual(usual[l]!);
      }
    }
    // Was der Browser dafür braucht, steht in der Sicht jeder Person
    const view = engineOf('tycoon').view(s, 0) as { rivals: { products: Record<string, unknown>[] }[] };
    expect(view.rivals.flatMap((r) => r.products)[0]).toEqual(expect.objectContaining({ name: expect.any(String), cat: expect.any(String), price: expect.any(Number), lead: expect.any(Number) }));
  });

  it('nennt zu Komponenten die Leistung eines vergleichbaren Standardteils', () => {
    expect(specOf('cpu', 1987.5)).toBe('32 bit, 16 MHz');
    expect(specOf('cpu', 1970)).toBe('8 bit, 1 MHz');
    expect(specOf('cpu', 2012.4, 'soc')).toBe('Mobile chip, 4 cores');
    for (const cat of TYCOON_COMPONENTS) expect(specOf(cat, 2030)).toEqual(expect.any(String));
  });

  it('verkauft bessere Komponenten an die Konkurrenz, solange der Preis stimmt', () => {
    const { s, go } = start(1, { step: 1 });
    const f = s.firms[0];
    f.cash = 1e9;
    // Eine Komponente weit vor ihrer Zeit überzeugt früher oder später jemanden
    f.products.push({ ...part(s, 'ram'), id: 'x', tech: 1981, defect: 0.01, launch: 0, since: s.q, sold: 0, earned: 0, units: 0, price: 1 });
    f.products[0].price = suggestPrice(f.products[0], s.q / 4, f);
    const deals = () => s.rivals.flatMap((r: any) => r.products.filter((p: any) => p.uses?.some((u: any) => u.by === 'f0')));
    for (let i = 0; i < 16 && !deals().length; i++) go(0, { t: 'ready' });
    const [device] = deals();
    expect(device).toBeDefined();
    if (!f.products[0].supplied) go(0, { t: 'ready' });
    expect(f.products[0].supplied).toBeGreaterThan(0);
    expect(f.report.units).toBeGreaterThan(f.products[0].units);
    const view = engineOf('tycoon').view(s, 0) as any;
    expect(view.rivals.flatMap((r: any) => r.products).some((p: any) => p.uses?.some((u: any) => u.id === 'x'))).toBe(true);
    // Zu teuer: Der Vertrag endet und das Gerät verliert den Vorsprung wieder
    f.products[0].price = 1e6;
    const before = deals().map((p: any) => [p, p.tech, p.uses.find((u: any) => u.by === 'f0').gain]);
    go(0, { t: 'ready' });
    expect(deals()).toEqual([]);
    for (const [p, tech, gain] of before) if (s.rivals.some((r: any) => r.products.includes(p))) expect(p.tech).toBeCloseTo(tech - gain);
  });

  it('lässt Computerfirmen auch voneinander kaufen', () => {
    const { s, go } = start(1, { step: 1 });
    s.firms[0].cash = 1e12;
    let seen = 0;
    for (let i = 0; i < 40; i++) {
      go(0, { t: 'ready' });
      for (const r of s.rivals) for (const p of r.products) for (const u of p.uses ?? []) {
        seen++;
        expect(u.by).not.toBe(`r${r.i}`);
        expect(u.gain).toBeGreaterThan(0);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('kauft Komponenten bei der Konkurrenz, die daran mitverdient', () => {
    const { e, s, go } = start(1, { step: 1 });
    const intel = s.rivals.find((r: any) => r.products.some((p: any) => p.cat === 'cpu'));
    const id = `r${intel.i}-${intel.products[0].name}`;
    const parts = { ...design(s).parts, cpu: id };
    expect(() => go(0, { t: 'develop', design: design(s, { parts: { ...parts, cpu: undefined, ram: id } }), launch: 0 })).toThrow();
    const income = (r: any) => r.revenues.reduce((a: number, b: number) => a + b, 0);
    // dieselbe Partie ohne Zukauf zum Vergleich
    const other = start(1, { step: 1 });
    go(0, { t: 'develop', design: design(s, { parts }), launch: 0 });
    other.go(0, { t: 'develop', design: design(other.s), launch: 0 });
    for (let i = 0; i < 3; i++) {
      go(0, { t: 'ready' });
      other.go(0, { t: 'ready' });
    }
    const f = s.firms[0];
    const chip = f.chips.find((c: any) => c.id === id);
    expect(chip.paid).toBeGreaterThan(0);
    expect(income(intel)).toBeGreaterThan(income(other.s.rivals.find((r: any) => r.i === intel.i)));
    // Der Vertrag läuft weiter, wenn die Konkurrenz etwas Neueres hat, und endet mit dem Gerät
    intel.products = [];
    go(0, { t: 'ready' });
    expect(f.chips).toContain(chip);
    expect((e.view(s, 0) as any).me.chips.length).toBe(1);
    go(0, { t: 'end', id: f.products[0].id });
    go(0, { t: 'ready' });
    expect(f.chips).toHaveLength(0);
  });

  it('macht zugekaufte Komponenten zu eigenen, wenn die Lieferfirma übernommen wird', () => {
    const { s, go } = start();
    const r = s.rivals.find((x: any) => x.products.some((p: any) => p.cat === 'cpu'));
    const id = `r${r.i}-${r.products[0].name}`;
    go(0, { t: 'develop', design: design(s, { parts: { ...design(s).parts, cpu: id } }), launch: 0 });
    const f = s.firms[0];
    const before = unitCost(f.dev[0], 1975, f);
    f.cash = 1e12;
    go(0, { t: 'buy', i: r.i });
    expect(f.chips[0].from).toBeUndefined();
    expect(unitCost(f.dev[0], 1975, f)).toBeLessThan(before);
  });

  it('spielt Stände von vor den Komponenten weiter', () => {
    const { e, s, go } = start();
    const f: any = s.firms[0];
    for (const l of ['monitor', 'psu', 'periphery']) delete f.tech[l];
    const { monitor: _m, psu: _p, periphery: _y, ...parts }: any = design(s).parts;
    f.chips.push({ id: 'p1', cat: 'cpu', tech: 1975, name: 'Alt' });
    f.products.push({ ...design(s), parts: { ...parts, cpu: 'p1' }, id: 'p2', tech: 1975, defect: 0.03, launch: 0, since: s.q, sold: 0, earned: 0, units: 0 });
    f.dev.push({ ...part(s, 'cpu'), id: 'p3', launch: 0, left: 1, total: 4 });
    go(0, { t: 'ready' });
    expect(f.products[0].sold).toBeGreaterThan(0);
    expect(Number.isFinite(f.cash)).toBe(true);
    expect(f.products.map((p: any) => p.id)).toContain('p3');
    for (let i = 0; i < 20; i++) go(0, e.auto(s, 0, seeded(i)));
    expect(JSON.stringify(s)).not.toContain('null,"defect"');
    expect(Number.isFinite(f.value)).toBe(true);
  });

  it('nimmt Plätze ohne Person beim Laden heraus', () => {
    const { e, s } = start(3);
    e.reseat!(s, [true, false, true]);
    expect(e.active(s)).toEqual([0, 2]);
    expect(s.firms.map((f: any) => f.auto)).toEqual([false, true, false]);
  });

  it('hat stimmige Daten', () => {
    for (const l of Object.values(TYCOON_LINES)) l.forEach((x, i) => i && expect(x[0]).toBeGreaterThan(l[i - 1][0]));
    for (const c of Object.values(TYCOON_CATS)) {
      expect(Object.values(c.parts).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
      expect(c.wants.reduce((a, b) => a + b, 0)).toBe(10);
    }
  });

  /** Stellt der Firma ein fertiges Produkt in den Laden */
  const shelf = (s: any, go: any, extra: object = {}, i = 0) => {
    s.firms[i].cash = 1e9;
    go(i, { t: 'develop', design: design(s, extra), launch: 0, sell: true });
    while (s.firms[i].dev.length) for (let k = 0; k < s.firms.length; k++) go(k, { t: 'ready' });
    return s.firms[i].products[s.firms[i].products.length - 1];
  };

  it('verkauft nur in erschlossenen Regionen und wählt die Heimat bei der Gründung', () => {
    const { s, go } = start(1, { step: 1 });
    expect(s.firms[0].regions).toEqual([0]);
    go(0, { t: 'name', name: 'Neu', color: '#123456', region: 1 });
    expect(s.firms[0].regions).toEqual([1]);
    expect(() => go(0, { t: 'region', i: 1 })).toThrow();
    expect(() => go(0, { t: 'region', i: 9 })).toThrow();
    s.firms[0].cash = 1e9;
    go(0, { t: 'region', i: 2 });
    expect(s.firms[0].regions).toEqual([1, 2]);
    expect(s.firms[0].cash).toBeLessThan(1e9);
    go(0, { t: 'ready' });
    // Umziehen geht danach nicht mehr
    go(0, { t: 'name', name: 'Neu', color: '#123456', region: 0 });
    expect(s.firms[0].regions).toEqual([1, 2]);
    const f = (regions?: number[]) => forecast(design(s), { tech: 1976, defect: 0.03 }, 0, 1976, { ...s.firms[0], regions }, [3, 3, 3]).units;
    expect(f([1])).toBeLessThan(f([1, 2]));
    expect(f([0, 1, 2])).toBeGreaterThan(0.9 * f(undefined));
  });

  it('fertigt feste Mengen auf Lager', () => {
    const { s, go } = start(1, { period: 'middle', step: 1 });
    const p = shelf(s, go);
    const usual = p.units;
    expect(usual).toBeGreaterThan(20);
    for (const n of [-1, 1.5, 1e12, 'x']) expect(() => go(0, { t: 'plan', id: p.id, n })).toThrow();
    go(0, { t: 'plan', id: p.id, n: 10 });
    go(0, { t: 'ready' });
    expect(p).toMatchObject({ units: 10 });
    expect(p.missed).toBeGreaterThan(0);
    go(0, { t: 'plan', id: p.id, n: usual * 50 });
    go(0, { t: 'ready' });
    expect(p.missed).toBeUndefined();
    expect(p.stock).toBe(usual * 50 - p.units);
    const stock = p.stock;
    go(0, { t: 'plan', id: p.id, n: null });
    go(0, { t: 'ready' });
    // Erst wird das Lager geräumt
    expect(p.stock).toBe(stock - p.units);
    const cash = s.firms[0].cash;
    go(0, { t: 'end', id: p.id });
    expect(s.firms[0].cash).toBeGreaterThan(cash);
    expect(s.firms[0].archive[0].stock).toBeUndefined();
  });

  it('bewertet neue Produkte mit Begründung und stellt sie ins Museum', () => {
    const { s, go } = start(1, { period: 'middle', step: 1 });
    const good = shelf(s, go);
    const bad = shelf(s, go, { name: 'Wucher', price: good.price * 8, focus: [0, 0, 0, 10] });
    expect(bad.review.n).toBeLessThan(good.review.n);
    expect(bad.review.bad).toEqual(expect.arrayContaining([2, 3]));
    const f = s.firms[0];
    expect(f.museum.map((x: any) => x.name)).toEqual(['Eins', 'Wucher']);
    expect(f.museum[0].sold).toBe(good.sold);
    expect(f.goals.map((x: any) => x[0])).toContain('first');
  });

  it('fragt bei Ereignissen nach einer Entscheidung', () => {
    const { s, go, e } = start(1, { period: 'middle', step: 1 });
    const p = shelf(s, go);
    const f = s.firms[0];
    f.choice = { id: 'recall', on: p.id, name: p.name };
    p.defect = 0.2;
    const { cash, brand } = f;
    expect(() => go(0, { t: 'choice', n: 5 })).toThrow();
    go(0, { t: 'choice', n: 0 });
    expect(f.cash).toBeLessThan(cash);
    expect(f.brand).toBe(brand + 2);
    expect(p.defect).toBeLessThan(0.2);
    expect(f.choice).toBeUndefined();
    expect(() => go(0, { t: 'choice', n: 0 })).toThrow();
    // Wer nichts tut, bekommt die letzte Möglichkeit
    f.choice = { id: 'waste', on: p.id, name: p.name };
    go(0, { t: 'ready' });
    expect(f.outcome).toMatchObject({ id: 'waste', n: 2 });
    expect((e.view(s, 0) as any).me.outcome.id).toBe('waste');
  });

  it('stellt Personal ein, das abgeworben werden kann', () => {
    const { s, go } = start(2, { mode: 'versus', step: 1 });
    const [a, b] = s.firms;
    a.cash = b.cash = 1e9;
    expect(a.hires).toHaveLength(3);
    const p = a.hires[0];
    go(0, { t: 'hire', id: p.id });
    expect(a.staff[0]).toMatchObject({ name: p.name, since: s.q });
    expect(() => go(0, { t: 'hire', id: p.id })).toThrow();
    // Wer gerade erst angefangen hat, bleibt
    expect(() => go(1, { t: 'hire', id: p.id, from: 0 })).toThrow();
    a.staff[0].since -= 8;
    go(1, { t: 'hire', id: p.id, from: 0 });
    expect([a.staff.length, b.staff.length]).toEqual([0, 1]);
    go(1, { t: 'dismiss', id: p.id });
    expect(b.staff).toEqual([]);
  });

  it('betreibt Dienste für alle, die eigene Geräte haben', () => {
    const { s, go } = start(1, { period: 'middle', step: 1 });
    const f = s.firms[0];
    f.cash = 1e12;
    expect(() => go(0, { t: 'service', i: 2 })).toThrow();
    s.q = 2010 * 4;
    f.base.phone = 1e7;
    go(0, { t: 'service', i: 2, price: 1 });
    go(0, { t: 'ready' });
    expect(f.services[0].users).toBeGreaterThan(1e5);
    expect(f.report.services).toBeGreaterThan(0);
    go(0, { t: 'service', i: 2, price: 2 });
    expect(f.services).toHaveLength(1);
    go(0, { t: 'service', i: 2, stop: true });
    expect(f.services).toEqual([]);
  });

  it('pausiert Forschung für andere Forschung', () => {
    const { s, go } = start(1, { step: 1 });
    const f = s.firms[0];
    f.cash = 1e9;
    f.lab = 1;
    const job = (l: string) => f.jobs.find((j: any) => j.line === l);
    go(0, { t: 'research', line: 'ram' });
    job('ram').left = 5;
    expect(() => go(0, { t: 'research', line: 'storage' })).toThrow();
    // Ohne Geld bleibt alles, wie es war
    f.cash = 0;
    expect(() => go(0, { t: 'research', line: 'storage', instead: 'ram' })).toThrow();
    expect(job('ram').hold).toBeUndefined();
    f.cash = 1e9;
    go(0, { t: 'research', line: 'storage', instead: 'ram' });
    expect(job('ram').hold).toBe('wait');
    job('storage').left = 2;
    go(0, { t: 'ready' });
    expect([job('ram').left, job('storage').left]).toEqual([5, 1]);
    // Ist der Platz wieder frei, geht es ohne neue Kosten weiter
    go(0, { t: 'ready' });
    expect(job('storage')).toBeUndefined();
    expect(job('ram')).toMatchObject({ left: 5 });
    expect(job('ram').hold).toBeUndefined();
    go(0, { t: 'ready' });
    expect(job('ram').left).toBe(4);
    // Von Hand pausiert: wartet auf "Fortsetzen"
    go(0, { t: 'pause', line: 'ram' });
    expect(() => go(0, { t: 'pause', line: 'ram' })).toThrow();
    go(0, { t: 'ready' });
    expect(job('ram')).toMatchObject({ left: 4, hold: 'stop' });
    go(0, { t: 'research', line: 'storage' });
    expect(() => go(0, { t: 'resume', line: 'ram' })).toThrow();
    go(0, { t: 'resume', line: 'ram', instead: 'storage' });
    expect([job('ram').hold, job('storage').hold]).toEqual([undefined, 'wait']);
    // Inzwischen Standardteil: die pausierte Forschung entfällt
    f.tech.storage = job('storage').level;
    go(0, { t: 'ready' });
    expect(job('storage')).toBeUndefined();
  });

  it('beschleunigt Forschung mit mehreren Laborplätzen', () => {
    const { s, go } = start(1, { step: 1 });
    const f = s.firms[0];
    f.cash = 1e9;
    f.lab = 3;
    const job = (l: string) => f.jobs.find((j: any) => j.line === l);
    go(0, { t: 'research', line: 'ram' });
    job('ram').left = 10;
    for (const n of [0, 4, 1.5, '2']) expect(() => go(0, { t: 'places', line: 'ram', n })).toThrow();
    go(0, { t: 'places', line: 'ram', n: 3 });
    go(0, { t: 'ready' });
    expect(job('ram').left).toBeCloseTo(7.6);
    // Volles Labor: Wer mehrere Plätze hat, gibt einen ab, statt zu pausieren
    expect(() => go(0, { t: 'research', line: 'storage' })).toThrow();
    go(0, { t: 'research', line: 'storage', instead: 'ram' });
    expect(job('ram')).toMatchObject({ places: 2 });
    expect(job('ram').hold).toBeUndefined();
    // Nach der Pause kommen nur die noch freien Plätze zurück
    go(0, { t: 'pause', line: 'ram' });
    go(0, { t: 'places', line: 'storage', n: 2 });
    go(0, { t: 'resume', line: 'ram' });
    expect(job('ram').places).toBe(1);
    // Kleineres Labor
    f.lab = 2;
    job('storage').left = 9;
    go(0, { t: 'ready' });
    expect([job('ram').places, job('storage').places]).toEqual([1, 1]);
  });

  it('bricht Forschung ab und zahlt einen Teil zurück', () => {
    const { s, go } = start(1, { step: 1 });
    const f = s.firms[0];
    const cash = f.cash;
    go(0, { t: 'research', line: 'ram' });
    const { cost } = f.jobs[0];
    expect(f.cash).toBe(cash - cost);
    Object.assign(f.jobs[0], { left: 2, total: 4 });
    go(0, { t: 'pause', line: 'ram' });
    go(0, { t: 'abandon', line: 'ram' });
    expect(f.jobs).toEqual([]);
    expect(f.cash).toBe(cash - cost + Math.round(cost / 4));
    expect(() => go(0, { t: 'abandon', line: 'ram' })).toThrow();
    // Ältere Spielstände ohne gemerkte Kosten
    go(0, { t: 'research', line: 'ram' });
    delete f.jobs[0].cost;
    const before = f.cash;
    go(0, { t: 'abandon', line: 'ram' });
    expect(f.cash).toBeGreaterThan(before);
    expect(f.cash).toBeLessThan(cash);
  });

  it('forscht gemeinsam und vergibt Patente', () => {
    const { s, go } = start(2, { mode: 'versus', step: 1 });
    const [a, b] = s.firms;
    a.cash = b.cash = 1e9;
    const level = bestLevel('ram', 1975, a.tech) + 1;
    expect(() => go(0, { t: 'invite', with: 0, line: 'ram' })).toThrow();
    go(0, { t: 'invite', with: 1, line: 'ram' });
    expect(() => go(0, { t: 'join', from: 1, line: 'ram', yes: true })).toThrow();
    go(1, { t: 'join', from: 0, line: 'ram', yes: true });
    expect([a, b].map((f: any) => f.jobs[0].joint)).toEqual([1, 0]);
    expect(a.cash).toBeLessThan(1e9);
    a.jobs[0].left = b.jobs[0].left = 1;
    [0, 1].forEach((i) => go(i, { t: 'ready' }));
    expect([a.tech.ram, b.tech.ram]).toEqual([level, level]);
    // Patent: Wer das Teil einbaut, zahlt an die andere Firma
    s.patents = [{ f: 1, line: 'ram', level, until: s.q + 8 }];
    shelf(s, go, { parts: { ...design(s).parts, ram: level } });
    expect(a.report.patents).toBeLessThan(0);
    expect(b.report.patents).toBeGreaterThanOrEqual(-a.report.patents);
  });

  it('verkauft Komponenten an andere gespielte Firmen', () => {
    const { s, go, e } = start(2, { mode: 'versus', period: 'middle', step: 1 });
    const [a, b] = s.firms;
    a.cash = b.cash = 1e10;
    a.tech.cpu = 99;
    a.tech.cpu = bestLevel('cpu', s.q / 4, {}) + 1;
    go(0, { t: 'develop', design: { ...emptyDesign('cpu', s.q / 4, a.tech, { ...a }), name: 'Kern' }, launch: 0, sell: true });
    while (a.dev.length) [0, 1].forEach((i) => go(i, { t: 'ready' }));
    const chip = a.products.find((p: any) => p.name === 'Kern');
    const id = `f0-${chip.id}`;
    // Die Ansicht enthält alles, was der Entwurf für die Vorschau braucht
    const view = e.view(s, 1) as any;
    const seen = withSuppliers(view.me, [...view.rivals, ...playerMakers(view.firms, 1)], s.q / 4).chips.find((c: any) => c.id === id)!;
    expect(seen).toMatchObject({ name: 'Kern', from: 1000 });
    const fresh = emptyDesign('desktop', s.q / 4, b.tech, { ...b });
    go(1, { t: 'develop', design: { ...fresh, name: 'Gast', parts: { ...fresh.parts, cpu: id } }, launch: 0, sell: true });
    while (b.dev.length) [0, 1].forEach((i) => go(i, { t: 'ready' }));
    expect(b.chips.find((c: any) => c.id === id).paid).toBeGreaterThan(0);
    expect(chip.supplied).toBeGreaterThanOrEqual(b.products[0].units);
    // Auch nach dem Aus für die Komponente läuft der Vertrag weiter
    go(0, { t: 'end', id: chip.id });
    const { paid } = b.chips.find((c: any) => c.id === id);
    [0, 1].forEach((i) => go(i, { t: 'ready' }));
    expect(b.chips.find((c: any) => c.id === id).paid).toBeGreaterThan(paid);
  });

  it('bietet archivierte Komponenten nicht mehr als Bauteil an', () => {
    const { s, go } = start(1, { period: 'middle', step: 1 });
    const f = s.firms[0];
    f.cash = 1e9;
    for (const sell of [true, false]) {
      go(0, { t: 'develop', design: { ...emptyDesign('cpu', s.q / 4, f.tech, { ...f }), name: sell ? 'Laden' : 'Regal' }, launch: 0, sell });
      while (f.dev.length) go(0, { t: 'ready' });
    }
    const [a, b] = f.chips;
    const choice = () => fitDesign(design(s), s.q / 4, f.tech, { ...f }, true).parts.cpu;
    a.tech = b.tech = 2020;
    expect([a.id, b.id]).toContain(choice());
    expect(() => go(0, { t: 'shelve', id: a.id, off: true })).toThrow();
    go(0, { t: 'end', id: a.id });
    expect(choice()).toBe(b.id);
    go(0, { t: 'shelve', id: b.id, off: true });
    expect(typeof choice()).toBe('number');
    go(0, { t: 'market', id: a.id, price: 100, launch: 0 });
    expect(choice()).toBe(a.id);
  });

  it('macht Forschung mit wachsender Firma teurer und spielt Stände ohne die neuen Felder weiter', () => {
    const { s, go, e } = start(1, { period: 'middle' });
    const f = s.firms[0];
    const cost = (revenues: number[]) => researchOf('ram', bestLevel('ram', 1990, f.tech) + 1, 1990, f.lab, { ...f, revenues })!.cost;
    expect(cost([1e9, 1e9, 1e9, 1e9])).toBeGreaterThan(3 * cost([]));
    for (const k of ['regions', 'staff', 'hires', 'services', 'museum', 'goals', 'total', 'seen', 'choice', 'invites', 'dear']) delete f[k];
    delete s.patents;
    expect(() => e.view(s, 0)).not.toThrow();
    for (let i = 0; i < 6; i++) go(0, { t: 'ready', help: true });
    expect(f.regions).toBeUndefined();
    expect(f.products.length).toBeGreaterThan(0);
  });
});

describe('Sperrstunde', () => {
  const set = (x: Partial<OutbreakSetup> = {}): OutbreakSetup => ({ seed: 5, kind: 'river', size: 'small', level: 'medium', breed: 'mixed', sick: 8, guards: 1, free: false, horde: -1, ...x });
  const make = (id: string, n: number, o: any) => {
    const e = engineOf(id);
    return { e, s: e.setup(n, cleanOptions(e, o), seeded(1), 1000) as any };
  };
  const print = (w: any) => JSON.stringify([w.t, w.done, w.rnd, [...w.x], [...w.y], [...w.kind], [...w.sick], [...w.inside], [...w.door], w.builds, w.spent, w.earned, outbreakCount(w)]);
  const kinds = ['river', 'grid', 'village', 'island'] as const;

  it('baut zusammenhängende Städte mit erreichbaren Türen', () => {
    for (const kind of kinds) for (const size of ['small', 'medium', 'large'] as const) for (let seed = 1; seed <= 6; seed++) {
      const c = makeCity(seed, kind, size);
      const open = [...c.ground.keys()].filter((i) => cityWalkable(c.ground[i]));
      const seen = new Set([open[0]]);
      for (const i of seen) for (const d of [1, -1, c.w, -c.w]) {
        const to = i + d;
        if (Math.abs((to % c.w) - (i % c.w)) < 2 && cityWalkable(c.ground[to] ?? 9)) seen.add(to);
      }
      expect(seen.size).toBe(open.length);
      expect(c.houses.length).toBeGreaterThan(12);
      expect(c.edge.length).toBeGreaterThan(3);
      for (const b of c.houses) expect(cityWalkable(c.ground[b.door])).toBe(true);
      expect(new Set(c.houses.map((b) => b.use))).toContain('hospital');
      if (kind === 'river' || kind === 'island') expect(c.ground.includes(GROUND.bridge)).toBe(true);
    }
  });

  it('kommt mit Zurückspringen und Pausen auf denselben Stand', () => {
    const w = newOutbreak(set());
    const road = [...w.city.ground.keys()].filter((c) => w.city.ground[c] === GROUND.road);
    const orders: OutbreakOrder[] = [
      { k: 0, s: 0, t: 'build', b: 'evac', c: [road[200]] }, { k: 0, s: 0, t: 'build', b: 'tower', c: [road[90]] }, { k: 20, s: 0, t: 'rule', n: 2 }, { k: 130, s: 0, t: 'squad', c: road[150] },
      { k: 200, s: 0, t: 'send', id: 1, c: road[10] }, { k: 260, s: 0, t: 'strike', b: 'bomb', c: road[60] }, { k: 420, s: 0, t: 'rule', n: 1 },
    ];
    runOutbreak(w, orders, 700);
    // Zweiter Browser: erfährt jeden Befehl erst fünf Schritte zu spät und rechnet ab einer Kopie neu
    let v = newOutbreak(set());
    let keep = copyOutbreak(v);
    for (let t = 1; t <= 700; t++) {
      const known = orders.filter((o) => o.k + 5 <= t || o.k === 0);
      if (known[v.done] && known[v.done].k < v.t) v = copyOutbreak(keep);
      if (v.t % 10 === 0 && !(known[v.done] && known[v.done].k <= v.t)) {
        if (!orders[v.done] || orders[v.done].k > v.t) keep = copyOutbreak(v);
      }
      runOutbreak(v, known, t);
    }
    expect(print(v)).toBe(print(w));
  });

  it('verliert ohne Verteidigung und hält die Zahl der Menschen ein', () => {
    const w = newOutbreak(set());
    while (!w.over) {
      runOutbreak(w, [], w.t + 50);
      const [ok, sick, , saved, dead] = outbreakCount(w);
      expect(ok + sick + saved + dead).toBeLessThanOrEqual(w.people);
    }
    expect(outbreakAlive(w)).toBeLessThan(w.people / 2);
  });

  it('heilt, sprengt, evakuiert und verrechnet Geld', () => {
    const w = newOutbreak(set({ free: true }));
    const road = [...w.city.ground.keys()].filter((c) => w.city.ground[c] === GROUND.road && w.on[c] < 0);
    const bridge = w.city.ground.indexOf(GROUND.bridge);
    const cells = bridgeCells(w, bridge);
    expect(cells.length).toBeGreaterThan(5);
    expect(applyOrder(w, { k: 0, s: 0, t: 'strike', b: 'blast', c: bridge })).toBe(true);
    expect(applyOrder(w, { k: 0, s: 0, t: 'strike', b: 'blast', c: bridge })).toBe(false);
    applyOrder(w, { k: 0, s: 0, t: 'build', b: 'evac', c: [road[200]] });
    applyOrder(w, { k: 0, s: 0, t: 'rule', n: 2 });
    for (let i = 0; i < 700; i++) stepOutbreak(w);
    expect(cells.every((c) => w.city.ground[c] === GROUND.water)).toBe(true);
    expect(w.saved).toBeGreaterThan(10);
    const p = newOutbreak(set());
    const money = outbreakMoney(p, 0);
    const spot = road.find((c) => canBuild(p, 'wall', c))!;
    applyOrder(p, { k: 0, s: 0, t: 'build', b: 'wall', c: [spot, spot] });
    expect(outbreakMoney(p, 0)).toBe(money - 8);
    applyOrder(p, { k: 0, s: 0, t: 'remove', c: spot });
    expect(outbreakMoney(p, 0)).toBe(money);
    expect(applyOrder(p, { k: 0, s: 0, t: 'free', kind: 5, n: 3, c: spot })).toBe(false);
    expect(applyOrder(p, { k: 0, s: 0, t: 'horde', b: 'howl', c: spot })).toBe(false);
  });

  it('sperrt Straßen ohne Lücke', () => {
    const w = newOutbreak(set({ kind: 'grid' }));
    const line = lineCells(w, 60, 60 + 5 * w.city.w + 7);
    for (let i = 1; i < line.length; i++) expect([1, -1, w.city.w, -w.city.w]).toContain(line[i] - line[i - 1]);
    const c = [...w.city.ground.keys()].find((i) => w.city.ground[i] === GROUND.road && acrossRoad(w, i).length === 2)!;
    for (const end of acrossRoad(w, c)) expect(acrossRoad(w, end)).toEqual(acrossRoad(w, c));
  });

  it('führt Uhr, Pause und Ergebnis auf dem Server', () => {
    const { e, s } = make('outbreak', 2, { mode: 'coop', size: 'small', level: 'hard' });
    const go = (seat: number, m: any, now: number) => e.move(s, seat, JSON.parse(JSON.stringify(m)), seeded(1), now);
    go(0, { t: 'ready' }, 2000);
    expect(s.cities[0].started).toBe(false);
    expect(e.deadline!(s)).toBeNull();
    go(1, { t: 'ready' }, 3000);
    expect(s.cities[0].started).toBe(true);
    go(0, { t: 'rate', n: 0 }, 13_000);
    go(1, { t: 'order', o: { t: 'rule', n: 1, extra: 'x' } }, 60_000);
    expect(s.cities[0].orders).toEqual([{ k: 100, s: 1, t: 'rule', n: 1 }]);
    expect(() => go(0, { t: 'order', o: { t: 'build', b: 'wall', c: [99_999] } }, 60_000)).toThrow();
    expect(() => go(0, { t: 'order', o: { t: 'free', kind: 3, n: 5, c: 1 } }, 60_000)).toThrow();
    go(0, { t: 'rate', n: 3 }, 70_000);
    let now = e.deadline!(s)!;
    for (let k = 0; k < 40 && !e.result(s); k++) {
      e.tick!(s, now, seeded(1));
      now = e.deadline!(s) ?? now;
    }
    expect(e.result(s)).toMatchObject({ winners: [], reason: 'Too few people have survived' });
    expect(e.active(s)).toEqual([]);
  });

  it('wertet Wettbewerb, Zombie-Lenkung und freie Simulation', () => {
    const versus = make('outbreak', 3, { mode: 'versus', size: 'small' });
    for (const i of [0, 1, 2]) versus.e.move(versus.s, i, { t: 'ready' }, seeded(1), 1000);
    versus.e.move(versus.s, 0, { t: 'giveup' }, seeded(1), 5000);
    expect(versus.e.active(versus.s)).toEqual([1, 2]);
    expect(versus.e.view(versus.s, 1).others[0].end).toEqual({ t: 40, alive: 0 });
    const horde = make('outbreak', 2, { mode: 'horde', size: 'small' });
    horde.e.tick!(horde.s, horde.s.until, seeded(1));
    expect(horde.s.cities[0].started).toBe(true);
    expect(() => horde.e.move(horde.s, 1, { t: 'order', o: { t: 'horde', b: 'speed' } }, seeded(1), horde.s.until + 10)).toThrow();
    expect(() => horde.e.move(horde.s, 0, { t: 'rate', n: 0 }, seeded(1), horde.s.until + 10)).toThrow();
    horde.e.move(horde.s, 0, { t: 'giveup' }, seeded(1), horde.s.until + 1000);
    expect(horde.e.result(horde.s)!.winners).toEqual([1]);
    const free = make('outbreak', 1, { mode: 'free', size: 'small' });
    free.e.move(free.s, 0, { t: 'ready' }, seeded(1), 1000);
    free.e.move(free.s, 0, { t: 'stop' }, seeded(1), 3000);
    expect(free.e.result(free.s)).toMatchObject({ winners: [], reason: 'Simulation finished' });
  });
});

describe('Datenputz', () => {
  const make = (id: string, n: number, o: any) => {
    const e = engineOf(id);
    return { e, s: e.setup(n, cleanOptions(e, o), seeded(5), 1000) };
  };
  /** Fährt im Kreis und nimmt Daten mit; reicht für die ersten Sektoren */
  const fly = (r: SweepRun, ticks = SWEEP_MAX_TICKS) => {
    let keys = '';
    while (!r.over && keys.length < ticks) {
      const dir = Math.floor(r.t / 3) % SWEEP_DIRS;
      keys += sweepKey(dir, r.t % 50 === 0);
      stepSweep(r, dir, r.t % 50 === 0);
    }
    return keys;
  };
  const strong = (): SweepSave => ({ ...newSweepSave(), nodes: { power: 12, hp: 15, rate: 5, pulse: 1 } });

  it('liest jede Eingabe wieder genau so ein und lehnt fremde Zeichen ab', () => {
    for (let dir = -1; dir < SWEEP_DIRS; dir++) for (const pulse of [false, true]) expect(readSweepKey(sweepKey(dir, pulse), 0)).toEqual({ dir, pulse });
    for (const x of ['/', '\u00b2', '€']) expect(readSweepKey(x, 0)).toBeNull();
  });

  it('kommt beim Nachspielen auf denselben Stand, mit jedem Modul und in jedem Laufwerk', () => {
    for (let i = 0; i < SWEEP_MODS.length; i++) {
      const save = { ...strong(), best: 27, mods: Object.fromEntries(SWEEP_MODS.map((m) => [m, 2])), slots: [0, 1, 2, 5].map((k) => SWEEP_MODS[(i + k) % SWEEP_MODS.length]) } as SweepSave;
      const [a, b] = [0, 1].map(() => newSweepRun(save, 7, 'medium', i * 2 + 4, i % 4));
      const keys = fly(a, 700);
      expect(replaySweep(b, keys)).toBe(true);
      const plain = ({ random, events, ...r }: SweepRun) => JSON.parse(JSON.stringify(r));
      expect(plain(b)).toEqual(plain(a));
      expect(JSON.stringify(plain(a))).not.toMatch(/null|NaN/);
    }
  });

  it('macht jeden Knoten über andere erreichbar, und jede Stufe bringt etwas', () => {
    const save = { ...newSweepSave(), bits: 1e30, cores: 1000 };
    expect(sweepBuy(save, ['node', 'rate'])).toBe(false);
    for (let round = 0; round < 10; round++) for (const n of SWEEP_NODES) sweepBuy(save, ['node', n.id]);
    for (const n of SWEEP_NODES) {
      expect(save.nodes[n.id]).toBeGreaterThan(0);
      if (n.id !== 'slots') expect(sweepStats({ ...save, nodes: { ...save.nodes, [n.id]: 2 } })).not.toEqual(sweepStats({ ...save, nodes: { ...save.nodes, [n.id]: 1 } }));
    }
    expect(sweepNodeCost(save, 'slots')).toBeNull();
    expect(sweepBuy(save, ['node', 'slots'])).toBe(false);
    for (const m of SWEEP_MODS) expect(sweepBuy(save, ['mod', m])).toBe(true);
    expect(save.slots).toHaveLength(4);
    for (const c of SWEEP_COMBOS) {
      expect(sweepBuy(save, ['slots', c.mods])).toBe(true);
      expect(sweepCombos(save.slots)).toEqual([c.id]);
    }
    for (const bad of [['split', 'split'], ['x'], SWEEP_MODS.slice(0, 5)]) expect(sweepBuy(save, ['slots', bad as any])).toBe(false);
    for (const bad of [['node', '__proto__'], ['mod', 'constructor'], ['x', 1], null, 'node']) expect(sweepBuy(save, bad as any)).toBe(false);
  });

  it('gibt Kerne nur beim ersten Mal und Prüfungen nur in sauberen Sektoren', () => {
    const save = strong();
    const won = (sector: number, trial = 0) => {
      const r = newSweepRun(save, 3, 'easy', sector, trial);
      Object.assign(r, { over: 'won', t: 100 });
      return sweepFinish(save, r);
    };
    expect(sweepAllowed(save, 0, 1)).toBe(false);
    expect(won(0)).toMatchObject({ cores: 1, news: true });
    expect(won(0)).toMatchObject({ cores: 0, news: false });
    expect(sweepAllowed(save, 0, 1)).toBe(true);
    expect(sweepAllowed(save, 2, 0)).toBe(false);
    expect(won(0, 2)).toMatchObject({ cores: 1 });
    expect(won(0, 2)).toMatchObject({ cores: 0 });
    expect(save).toMatchObject({ best: 1, trials: [2], runs: 4, ticks: 400 });
    for (const k of [1, 2, 3]) won(k);
    expect(won(4).cores).toBe(3);
  });

  it('spielt Einsätze auf dem Server nach und lehnt Unpassendes ab', () => {
    const { e, s } = make('sweep', 2, { end: 'd1', level: 'easy' });
    const go = (seat: number, m: any) => e.move(s, seat, JSON.parse(JSON.stringify(m)), seeded(1), 1000);
    Object.assign(s.seats[0].save, { nodes: strong().nodes, bits: 100 });
    const save = () => s.seats[0].save as SweepSave;
    expect(() => go(0, { t: 'run', n: 0, sector: 1, trial: 0, keys: '0' })).toThrow();
    expect(() => go(0, { t: 'run', n: 0, sector: 0, trial: 0, keys: '' })).toThrow();
    for (let k = 0; k < 40 && !s.seats[0].done; k++) {
      const { n, best: sector } = save();
      const keys = fly(newSweepRun(save(), s.seed, s.level, sector));
      expect(() => go(0, { t: 'run', n, sector, trial: 0, keys: keys + '0'.repeat(SWEEP_MAX_TICKS) })).toThrow();
      go(0, { t: 'run', n, sector, trial: 0, keys });
      expect(() => go(0, { t: 'run', n, sector, trial: 0, keys })).toThrow('another window');
    }
    expect(save().best).toBe(5);
    expect(e.active(s)).toEqual([1]);
    expect(e.view(s, 1).save.best).toBe(0);
    expect(JSON.stringify(e.view(s, 1).seats)).not.toContain('nodes');
    // Käufe: doppelt geschickte zählen einmal
    s.seats[1].save.bits = 100;
    go(1, { t: 'buy', from: 0, q: [['node', 'power']] });
    go(1, { t: 'buy', from: 0, q: [['node', 'power'], ['node', 'hp']] });
    expect(s.seats[1].save).toMatchObject({ n: 2, nodes: { power: 1, hp: 1 } });
    expect(() => go(1, { t: 'buy', from: 5, q: [['node', 'power']] })).toThrow();
    go(1, { t: 'giveup' });
    expect(e.result(s)).toMatchObject({ winners: [0], scores: [5, 0] });
  });

  it('beendet Spiele auf Zeit genau nach der Einsatzzeit', () => {
    const { e, s } = make('sweep', 1, { end: 'm10' });
    s.seats[0].save.ticks = s.limit - 60;
    const { save } = s.seats[0];
    const keys = fly(newSweepRun(save, s.seed, s.level, 0, 0, 60));
    expect(keys).toHaveLength(60);
    expect(() => e.move(s, 0, { t: 'run', n: 0, sector: 0, trial: 0, keys: keys + '0' }, seeded(1), 1000)).toThrow();
    e.move(s, 0, { t: 'run', n: 0, sector: 0, trial: 0, keys }, seeded(1), 1000);
    expect(e.result(s)).toMatchObject({ winners: [], reason: 'Game finished' });
  });
});

describe('Schrott & Schulden', () => {
  const make = (id: string, n: number, o: any) => {
    const e = GAMES.find((g) => g.id === id)!;
    return { e, s: e.setup(n, cleanOptions(e, o), seeded(1), 0) as any };
  };
  /** Zielt immer auf das nächste Gerät in der Reihe */
  const shift = (r: any, seed: number, ticks = 9999) => {
    const w = newScrapWorld(r, seed);
    const hits: number[] = [];
    while (!w.over && w.t < ticks) {
      const o = w.things.find((x) => x.hp > 0);
      if (o && w.t >= w.ready) {
        const at = [w.t, Math.round(o.x), Math.round(o.y)];
        if (scrapHit(w, at[1], at[2])) hits.push(...at);
      }
      if (!w.over) scrapTick(w);
    }
    return { w, hits };
  };
  const day = (r: any, seed: number) => {
    const { w, hits } = shift(r, seed);
    expect(scrapStep(r, seed, ['s'])).toBe(true);
    expect(scrapStep(r, seed, ['h', hits])).toBe(true);
    expect(scrapStep(r, seed, ['e', w.t])).toBe(true);
    return w;
  };

  it('Schicht lässt sich aus den Schlägen genau nachrechnen, auch mit allen Fertigkeiten und mittendrin', () => {
    for (let seed = 1; seed <= 4; seed++) {
      const r = newScrapRun(seed, 500_000, 1);
      if (seed > 2) r.skills = SCRAP_SKILLS.map((s) => Math.min(5, s.max));
      r.tool = seed === 4 ? 3 : 0;
      const { w, hits } = shift(r, seed);
      const again = playScrap(JSON.parse(JSON.stringify(r)), seed, hits, w.t);
      expect([again.earned, again.smashed, again.energy, again.t, again.things]).toEqual([w.earned, w.smashed, w.energy, w.t, w.things]);
      expect(w.t).toBeLessThanOrEqual(SCRAP_MAX_TICKS);
      expect(w.earned).toBeGreaterThan(0);
      const half = shift(r, seed, 200);
      const back = playScrap(r, seed, half.hits, half.hits[half.hits.length - 3]);
      expect(back.t).toBe(half.hits[half.hits.length - 3]);
    }
  });

  it('pünktlich bezahlen bringt Bonus und Punkte, sonst Mahnungen, Gerichtsvollzieher und Pleite', () => {
    const r = newScrapRun(7, 1000, 1);
    expect(r.bills).toHaveLength(1);
    const [first] = r.bills;
    expect(scrapStep(r, 7, ['p', first.id])).toBe(false);
    r.money = 5000;
    expect(scrapStep(r, 7, ['p', first.id])).toBe(true);
    expect(r.boni[first.kind]).toBe(1);
    expect(r.points).toBeGreaterThan(0);
    expect(scrapStep(r, 7, ['l', 250])).toBe(true);
    expect([r.loan, r.tenths]).toEqual([750, 2]);
    r.perks[0] = 1;
    // Drei Tage Frist, dann drei Mahnungen: mit genug Geld nur eingezogen, sonst pleite
    const rich = structuredClone(r);
    for (const [x, money] of [[rich, 1e6], [r, 0]] as const) {
      const second = () => x.bills.find((b: any) => b.id === 1);
      while (!second()) day(x, 7);
      const { amount } = second()!;
      while (second() && !second()!.late) day(x, 7);
      expect(second()!.amount).toBe(Math.round(amount * 1.25));
      const { broke } = x;
      for (let i = 0; i < 2; i++) {
        x.money = money ? money : -1e6;
        day(x, 7);
      }
      expect(x.broke - broke).toBe(money ? 0 : 1);
      expect(x.last).toMatchObject(money ? { broke: false } : { broke: true });
    }
    expect(r).toMatchObject({ loan: 1000, today: 1, tenths: 0, tools: [0] });
    expect(r.perks[0]).toBe(1);
  });

  it('Fertigkeiten, Werkzeug und Verbesserungen wirken und lassen sich nicht erschleichen', () => {
    const r = newScrapRun(3, 1000, 1);
    const speed = SCRAP_SKILLS.findIndex((s) => s.id === 'speed');
    r.money = 1e15;
    r.points = 1e6;
    expect(scrapStep(r, 3, ['k', speed])).toBe(false);
    for (let round = 0; round < 25; round++) SCRAP_SKILLS.forEach((_, i) => scrapStep(r, 3, ['k', i]));
    expect(r.skills).toEqual(SCRAP_SKILLS.map((s) => s.max));
    for (let round = 0; round < 12; round++) SCRAP_PERKS.forEach((_, i) => scrapStep(r, 3, ['v', i]));
    expect(r.perks).toEqual(SCRAP_PERKS.map((p) => p.max));
    expect(scrapStep(r, 3, ['w', 4])).toBe(true);
    expect(r.tool).toBe(4);
    const n = r.n;
    for (const bad of [['w', 9], ['k', -1], ['v', 0.5], ['p', 99], ['l', -5], ['l', 1e9], ['h', [1, 2, 3]], ['e', 5], ['x'], null, 5] as any[]) expect(scrapStep(r, 3, bad)).toBe(false);
    expect(scrapStep(r, 3, ['s'])).toBe(true);
    for (const bad of [['s'], ['k', 0], ['b'], ['h', [1, 2]], ['h', [5, 0, 0, 4, 0, 0]], ['h', [0, 1001, 0]], ['h', [0, 0.5, 0]], ['h', []], ['e', -1]] as any[]) expect(scrapStep(r, 3, bad)).toBe(false);
    expect(r.n).toBe(n + 1);
    expect(scrapStep(r, 3, ['e', 0])).toBe(true);
    // Insolvenz: ab da mit den Vorteilen der Verbesserungen
    expect(scrapStep(r, 3, ['b'])).toBe(true);
    expect(r.skills[0]).toBe(3);
    expect(r.loan).toBe(600);
    // Zehntel zählen ab dem gesenkten Kredit
    const { points } = r;
    r.money = 1000;
    scrapStep(r, 3, ['l', 100]);
    expect(r.points).toBe(points + 3);
  });

  it('Server: doppelte Pakete, Ende nach Tagen, Wertung und verdeckte Schläge', () => {
    const { e, s } = make('scrap', 2, { loan: 'short', days: 15 });
    const go = (seat: number, ...q: any[]) => e.move(s, seat, { t: 'go', from: s.seats[seat].run.n, q }, seeded(1), 0);
    go(0, ['s']);
    e.move(s, 0, { t: 'go', from: 0, q: [['s'], ['h', [3, 500, 300]]] }, seeded(1), 0);
    expect(s.seats[0].run.shift).toEqual([3, 500, 300]);
    expect(e.view(s, 1).seats[0].run.shift).toEqual([]);
    expect(e.view(s, 0).seats[0].run.shift).toHaveLength(3);
    expect(() => e.move(s, 0, { t: 'go', from: 9, q: [['e', 5]] }, seeded(1), 0)).toThrow();
    expect(() => go(0, ['p', 0])).toThrow();
    expect(e.quiet!({ t: 'go', q: [['h', []]] })).toBe('own');
    expect(e.quiet!({ t: 'go', q: [['h', []], ['e', 5]] })).toBe(false);
    go(0, ['e', 60]);
    s.seats[1].run.money = 1e6;
    go(1, ['l', 20_000]);
    expect(e.active(s)).toEqual([0]);
    for (let i = 0; i < 14; i++) go(0, ['s'], ['e', 1]);
    expect(e.result(s)).toMatchObject({ winners: [1], reason: 'Free of debt in the fewest days' });
    expect(e.info!(s, 0)).toMatchObject({ day: 16 });
    const alone = make('scrap', 1, { loan: 'short' });
    alone.s.seats[0].run.money = 1e6;
    alone.e.move(alone.s, 0, { t: 'go', from: 0, q: [['l', 20_000]] }, seeded(1), 0);
    expect(alone.e.result(alone.s)).toMatchObject({ winners: [0], reason: 'All debts are paid' });
  });
});

describe('Rubbelkiosk', () => {
  const no = (id: string) => SCRATCH_TICKETS.findIndex((t) => t.id === id);
  const cells = (...list: [number, number, number?][]) => list.map(([k, v, n]) => ({ k, v, ...(n === undefined ? {} : { n }) }));
  const all = (n: number) => range(n);

  it('wertet jede Regel richtig aus', () => {
    expect(scratchValue(no('clover'), cells([1, 0.2], [0, 0], [2, 1.2]), [0, 1])).toBeCloseTo(0.2);
    const fruit = cells([1, 1.5], [1, 1.5], [1, 1.5], [2, 2], [2, 2]);
    expect(scratchValue(no('fruit'), fruit, [0, 1, 3])).toBe(0);
    expect(scratchValue(no('fruit'), fruit, [0, 1, 2])).toBe(1.5);
    const numbers = cells([2, 0, 7], [2, 0, 9], [1, 2, 7], [1, 4, 3]);
    expect(scratchValue(no('numbers'), numbers, [2])).toBe(0);
    expect(scratchValue(no('numbers'), numbers, [0, 1, 2, 3])).toBe(2);
    expect(scratchValue(no('weather'), cells([1, 0.3], [2, -0.4]), [0, 1])).toBeCloseTo(-0.1);
    const dice = cells([1, 0, 3], [1, 0, 6], [1, 0, 1], [2, 1, 4], [2, 1, 6], [2, 1, 2]);
    expect(scratchValue(no('dice'), dice, all(6))).toBe(2);
    expect(scratchValue(no('dice'), cells([1, 0, 1], [1, 0, 1], [1, 0, 1], [2, 1, 2], [2, 1, 2], [2, 1, 2]), all(6))).toBe(6);
    const cave = cells([1, 1], [1, 1], [2, 0]);
    expect(scratchValue(no('cave'), cave, [0, 1])).toBe(SCRATCH_CAVE[2]);
    expect(scratchValue(no('cave'), cave, [0, 2])).toBe(0);
    expect(scratchOver(no('cave'), cave, [0, 2])).toBe(true);
    expect(scratchValue(no('bakery'), cells([1, 0.2], [2, 0.3], [4, 0, 5]), all(3))).toBeCloseTo(2.5);
    expect(scratchValue(no('aquarium'), all(16).map((c) => ({ k: c < 4 ? 1 : 0, v: 0 })), all(16))).toBeCloseTo(SCRATCH_LINE);
    expect(scratchValue(no('stars'), cells([1, 0.4], [1, 0.4], [2, 0], [3, 0], [3, 0]), all(5))).toBeCloseTo(1.6);
    expect(scratchValue(no('vault'), cells([1, 0], [1, 0], [1, 0]), [0, 1])).toBe(0);
    expect(scratchValue(no('vault'), cells([1, 0], [1, 0], [1, 0]), all(3))).toBe(SCRATCH_VAULT);
  });

  it('würfelt vollständige Lose, im Schnitt mit Gewinn, mit mehr Glück mehr', () => {
    SCRATCH_TICKETS.forEach((t, i) => {
      for (let k = 0; k < 200; k++) {
        const x = scratchTicket(3, i, k, k % 36);
        expect(x.cells).toHaveLength(t.cells);
        expect(x).toEqual(scratchTicket(3, i, k, k % 36));
        for (const c of x.cells) expect(Number.isFinite(c.v) && c.k >= 0).toBe(true);
        const open = scratchSweep(i, x.cells);
        expect(new Set(open).size).toBe(open.length);
      }
      if (t.price) expect(scratchAverage(i, 0, false)).toBeGreaterThan(1.05);
      expect(scratchAverage(i, 0, false)).toBeLessThan(t.price ? 2 : 4);
      expect(scratchAverage(i, 20, false)).toBeGreaterThan(scratchAverage(i, 0, false) * 1.2);
    });
  });

  it('Kaufen, Öffnen, Einlösen: nur in dieser Reihenfolge, Abzüge nie unter null', () => {
    const r = newScratchRun();
    let at = 1000;
    const go = (...x: [ScratchStep[0], number?, number?]) => scratchStep(r, 5, [x[0], (at += 300), ...x.slice(1)] as ScratchStep);
    expect(go('e')).toBeNull();
    expect(go('b', 1)).toBeNull();
    expect(go('b', 0)).not.toBeNull();
    // Unberührt tauschen oder zurücklegen: Geld und Nummer bleiben, golden wird es dadurch nicht
    Object.assign(r, { open: 1, caps: 7 });
    const golden = scratchCurrent(5, r.desk[0]!).gold;
    expect(go('b', 1)).not.toBeNull();
    expect(r).toMatchObject({ caps: 2, no: 1, desk: [{ i: 1, no: 0 }] });
    expect(scratchCurrent(5, r.desk[0]!).gold).toBe(golden);
    expect(go('e')!.idle).toBe(true);
    expect(r).toMatchObject({ caps: 7, no: 0, done: 0, desk: [null] });
    Object.assign(r, { open: 0, caps: 0 });
    go('b', 0);
    expect(go('o', 0)).not.toBeNull();
    expect(go('b', 0)).toBeNull();
    expect(go('o', 0)).toBeNull();
    expect(go('o', 3)).toBeNull();
    const worth = scratchWorth(r, 5);
    expect(go('e')!.got).toBe(worth);
    expect(r).toMatchObject({ caps: worth, total: worth, desk: [null], no: 1 });
    // Zu schnell hintereinander
    go('b', 0);
    scratchStep(r, 5, ['e', at]);
    expect(scratchStep(r, 5, ['b', at + 100, 0])).toBeNull();
    // Blitze kosten höchstens, was da ist
    const w = no('weather');
    r.open = w;
    for (let k = 0; k < 40; k++) {
      r.caps = SCRATCH_TICKETS[w].price;
      expect(go('b', w)).not.toBeNull();
      scratchCurrent(5, r.desk[0]!).cells.forEach((c, j) => c.k === 2 && expect(go('o', j)).not.toBeNull());
      const [total, streak, touched] = [r.total, r.streak, r.desk[0]!.open.length > 0];
      expect(go('e')!.got).toBeLessThanOrEqual(0);
      expect([r.caps, r.total, r.streak]).toEqual(touched ? [0, total, 0] : [SCRATCH_TICKETS[w].price, total, streak]);
    }
    // Drei Wünsche: das vierte Feld bleibt zu, auch mit dem Laubbläser
    const p = no('wishes');
    Object.assign(r, { open: p, caps: 1e9, blower: 1, air: 1 });
    go('b', p);
    go('o', 8);
    expect(go('w')).not.toBeNull();
    expect(r.desk[0]!.open).toHaveLength(3);
    expect(go('o', 5)).toBeNull();
    expect(go('w')).toBeNull();
    for (const bad of [['b', 99], ['a', 0, 1], ['a', 1, -1], ['a', 1, 1.5], ['x', 0], ['g'], ['z']] as any[]) expect((go as any)(...bad)).toBeNull();
  });

  it('Tisch: mehrere Lose nebeneinander, Nummern gehen nicht verloren, alte Stände laufen weiter', () => {
    const r = newScratchRun();
    let at = 1000;
    const go = (...x: [ScratchStep[0], number?, number?]) => scratchStep(r, 5, [x[0], at, ...x.slice(1)] as ScratchStep);
    // Ein Platz zu Beginn, der zweite kostet 100
    expect(go('b', 0, 1)).toBeNull();
    r.caps = 99;
    expect(go('d')).toBeNull();
    r.caps = 100;
    expect(go('d')).not.toBeNull();
    expect(r).toMatchObject({ caps: 0, table: 1, desk: [null, null] });
    // Zwei Lose auch ohne Pause dazwischen
    expect(go('b', 0, 0)).not.toBeNull();
    expect(go('b', 0, 1)).not.toBeNull();
    expect(go('b', 0, 2)).toBeNull();
    expect(go('b', 0, -1)).toBeNull();
    at += 300;
    expect(go('o', 1, 1)).not.toBeNull();
    expect(r.desk.map((x) => x!.open)).toEqual([[], [1]]);
    // Der erste Platz geht unberührt zurück: seine Nummer kommt als nächste wieder dran
    expect(go('e', 0)!.idle).toBe(true);
    expect(r).toMatchObject({ no: 2, back: [0], done: 0 });
    expect(go('b', 0, 0)).not.toBeNull();
    expect(r).toMatchObject({ no: 2, back: [], desk: [{ no: 0 }, { no: 1 }] });
    const worth = scratchWorth(r, 5, 1);
    expect(go('e', 1)!.got).toBe(worth);
    expect(r.desk[1]).toBeNull();
    // Größerer Tisch: kostet, reicht bis zur letzten Stufe, die Lose bleiben liegen
    r.caps = 0;
    expect(go('d')).toBeNull();
    r.caps = 1e12;
    for (const n of SCRATCH_TABLE.slice(2)) {
      expect(go('d')).not.toBeNull();
      expect([r.desk.length, r.last.length]).toEqual([n, n]);
    }
    expect(go('d')).toBeNull();
    expect(r.desk[0]).toMatchObject({ no: 0 });
    Object.assign(r, { blower: 1, air: 1 });
    expect(go('b', 0, 8)).not.toBeNull();
    expect(go('w', 8)).not.toBeNull();
    expect([r.desk[0]!.open.length, r.desk[8]!.open.length]).toEqual([0, 3]);
    r.total = 1e20;
    expect(go('g')).not.toBeNull();
    expect(r).toMatchObject({ table: 0, desk: [null] });

    // Stand aus der ersten Fassung mit angefangenem Los
    const e = engineOf('scratch');
    const s = e.setup(1, cleanOptions(e, {}), seeded(1), 0) as any;
    const { desk, last, back, table, ...old } = newScratchRun();
    s.seats[0].run = { ...old, n: 2, start: 1000, t: 1300, no: 1, last: 1000, now: { i: 0, no: 0, luck: 0, golden: 4, price: 0, open: [2] } };
    e.shift!(s, 50);
    expect(s.seats[0].run).toMatchObject({ desk: [{ no: 0, open: [2] }], last: [1050], back: [], table: 0 });
    expect(s.seats[0].run).not.toHaveProperty('now');
    e.move(s, 0, { t: 'go', from: 2, q: [['o', 1400, 0], ['e', 1500], ['b', 1800, 0]] }, seeded(1), 2000);
    expect(s.seats[0].run).toMatchObject({ n: 5, done: 1, desk: [{ no: 1 }] });

    // Die zweite Fassung begann mit zwei Plätzen: Sie bleiben, der nächste Ausbau ist der dritte
    const two = { ...newScratchRun(), caps: 300, table: 0, desk: [null, null], last: [0, 0] };
    expect(scratchStep(two, 5, ['d', 1000])).not.toBeNull();
    expect(two).toMatchObject({ caps: 0, table: 2, desk: [null, null, null] });
  });

  it('Roboter: egal wie oft gerechnet wird, Preise, Pause, Neueröffnung', () => {
    const r = newScratchRun();
    scratchStep(r, 5, ['h', 1000]);
    Object.assign(r, { open: 3, caps: 1e6, plan: 5 });
    const n = scratchBotMax(r, 2);
    expect(scratchBotCost(r, 2, n)).toBeLessThanOrEqual(1e6);
    expect(scratchBotCost(r, 2, n + 1)).toBeGreaterThan(1e6);
    expect(scratchStep(r, 5, ['a', 1000, 2, 3])).not.toBeNull();
    expect(scratchBotRate(r, 2).net).toBeGreaterThan(0);
    const [once, often] = [structuredClone(r), structuredClone(r)];
    scratchTo(once, 200_000);
    for (let at = 1700; at < 200_000; at += 700) scratchTo(often, at);
    scratchTo(often, 200_000);
    expect(often.caps / once.caps).toBeCloseTo(1, 9);
    expect(once.caps).toBeGreaterThan(r.caps);
    expect(scratchAway(r, 65 * 60_000)).toBe(300 + 1800);
    r.total = scratchNextPoint(r) * 1.0001;
    expect(scratchPoints(r)).toBe(1);
    r.total = 1e40;
    r.stickers = [1, 2];
    const more = scratchPoints(r);
    expect(scratchStep(r, 5, ['g', 2000])).not.toBeNull();
    expect(r).toMatchObject({ points: more, shops: 1, caps: 0, open: 0, plan: 0, desk: [null], stickers: [1, 2] });
    SCRATCH_PERKS.forEach((_, i) => expect(scratchStep(r, 5, ['x', 2000, i])).not.toBeNull());
    expect(scratchStep(r, 5, ['x', 2000, 0])).toBeNull();
    r.total *= 1e10;
    expect(scratchStep(r, 5, ['g', 2000])).not.toBeNull();
    expect(r).toMatchObject({ caps: 1000, open: 2, tool: 3 });
    expect(scratchUnit(r, 1)).toBeGreaterThan(SCRATCH_TICKETS[1].price * 6);
  });

  it('Server: doppelte Pakete, falsche Uhrzeiten, Zeitlimit, Ziel und Laden', () => {
    const e = engineOf('scratch');
    const make = (o: object) => e.setup(2, cleanOptions(e, o), seeded(1), 0) as any;
    const s = make({ end: 'm10' });
    const t0 = 1_000_000;
    const q: ScratchStep[] = [['b', t0, 0], ['o', t0 + 100, 0], ['o', t0 + 200, 1], ['o', t0 + 300, 2], ['e', t0 + 400]];
    e.move(s, 0, { t: 'go', from: 0, q }, seeded(1), t0 + 500);
    const once = structuredClone(s.seats[0].run);
    e.move(s, 0, { t: 'go', from: 0, q }, seeded(1), t0 + 600);
    expect(s.seats[0].run).toEqual(once);
    expect(once.done).toBe(1);
    expect(() => e.move(s, 0, { t: 'go', from: 9, q }, seeded(1), t0 + 600)).toThrow();
    expect(() => e.move(s, 0, { t: 'go', from: 5, q: [['b', t0 + 60_000, 0]] }, seeded(1), t0 + 1000)).toThrow();
    expect(() => e.move(s, 0, { t: 'go', from: 5, q: [['b', t0 + 800, 5]] }, seeded(1), t0 + 1000)).toThrow();
    const later = structuredClone(s);
    e.shift!(later, 5 * 86_400_000);
    expect(later.seats[0].run.last[0] - s.seats[0].run.last[0]).toBe(5 * 86_400_000);
    expect(later.seats[1].run.start).toBe(0);
    expect(e.deadline!(s)).toBe(t0 + 600_000);
    expect(e.tick!(s, t0 + 600_000, seeded(1))).toBe(true);
    expect(e.active(s)).toEqual([1]);
    const race = make({ end: 'c6' });
    e.move(race, 1, { t: 'go', from: 0, q: [['h', t0]] }, seeded(1), t0);
    race.seats[1].run.total = 2e6;
    e.move(race, 1, { t: 'go', from: 1, q: [['h', t0 + 5000]] }, seeded(1), t0 + 5000);
    expect(race.seats[1]).toMatchObject({ done: true, time: 5000 });
    e.move(race, 0, { t: 'giveup' }, seeded(1), t0 + 6000);
    expect(e.result(race)!.winners).toEqual([1]);
    expect(e.replaceable!(make({}))).toBe(false);
  });
});

describe('Musterwerk', () => {
  const make = (id: string, n: number, o: any) => {
    const e = engineOf(id);
    return { e, s: e.setup(n, cleanOptions(e, o), seeded(1), 1_000_000) as any };
  };
  const p = pwPattern;
  const at = (x: number, y: number) => y * PW_SIZE + x;
  /** Leere Karte mit allen Gebäuden; der Boden lässt sich im Test frei belegen */
  const HALL = 58;
  /** Technik wie in alten Spielständen: Halle 4 × 4 ab Feld 58 */
  const world = (order = PW_ORDERS.length, tech = [1, 4, 0, 0, 0]): PwWorld => ({ ...pwLoad({ ...newPwSave(5), order, lvl: [0, 0, 0, 0, ...tech] }), ground: new Uint8Array(PW_SIZE * PW_SIZE) });
  /** Baut aus Zeichnungen: [Gebäude, x, y, Richtung, Länge] */
  const put = (w: PwWorld, ...list: [PwKind, number, number, number, number?][]) => {
    for (const [kind, x, y, dir, n = 1] of list) {
      pwApply(w, ['b', w.t, range(n).map((k): [number, number, number] => [at(x + [1, 0, -1, 0][dir] * k, y + [0, 1, 0, -1][dir] * k), PW[kind], dir])]);
    }
  };
  const mine = (w: PwWorld, x: number, y: number, dir: number, what: number) => {
    w.ground[at(x, y)] = what;
    put(w, ['miner', x, y, dir]);
  };
  const items = (w: PwWorld) => [w.a, w.b, w.c, w.d].reduce((n, l) => n + l.filter(Boolean).length, 0);

  it('Werkzeuge rechnen Muster richtig um', () => {
    expect(pwRotate(p('111/000/000'))).toBe(p('001/001/001'));
    expect(pwRotate(p('123/456/700'))).toBe(p('741/052/063'));
    expect(pwMirror(p('123/456/700'))).toBe(p('321/654/007'));
    expect(pwSaw(p('123/456/700'))).toEqual([p('100/400/700'), p('023/056/000')]);
    expect(pwPress(p('111/111/111'), p('020/000/003'))).toBe(p('121/111/113'));
    expect([pwMix(2, 3), pwMix(3, 2), pwMix(4, 3), pwMix(2, 4), pwMix(5, 2), pwMix(4, 4)]).toEqual([5, 5, 6, 7, 5, 4]);
    // Vier Vierteldrehungen führen zurück
    for (const o of PW_ORDERS) expect(pwRotate(pwRotate(pwRotate(pwRotate(o.pattern))))).toBe(o.pattern);
  });

  it('Aufträge: verschieden, alle Gebäude kommen vor, Zufallsmuster bleiben gleich', () => {
    expect(new Set(PW_ORDERS.map((o) => o.pattern)).size).toBe(PW_ORDERS.length);
    expect(['belt', 'miner', ...PW_ORDERS.flatMap((o) => o.unlock), 'tunnel', 'exit'].sort()).toEqual([...PW_KINDS].sort());
    for (let i = 24; i < 200; i++) {
      const o = pwOrder(77, i);
      expect(o).toEqual(pwOrder(77, i));
      expect(o.pattern).toBeGreaterThan(0);
      expect(o.pattern).toBeLessThan(PW_PAINT);
    }
  });

  it('jede Karte hat alle Rohstoffe in der Nähe und die Halle ist frei', () => {
    for (let seed = 0; seed < 60; seed++) {
      const g = pwGround(seed * 7919, 1);
      const near = new Set<number>();
      g.forEach((v, i) => {
        if (v && pwHall({ lvl: [0, 0, 0, 0, 12] }, i)) throw new Error('hall');
        const [dx, dy] = [(i % PW_SIZE) - 60, Math.floor(i / PW_SIZE) - 60];
        if (v && dx * dx + dy * dy < 35 * 35) near.add(v);
      });
      expect([...near].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    }
  });

  it('Bänder: volle Leistung, keine Fliese geht verloren', () => {
    const w = world(0);
    const y = HALL;
    // Zwei Förderer speisen dasselbe Band, zusammen eine Fliese pro Sekunde
    mine(w, 40, y, 0, 1);
    mine(w, 42, y - 1, 1, 1);
    put(w, ['belt', 41, y, 0, 17]);
    pwRun(w, [], 600);
    expect(w.sold).toBeGreaterThanOrEqual(48);
    expect(w.sold).toBeLessThanOrEqual(60);
    expect(w.order).toBe(1);
    // Drei Förderer hintereinander liefern dreimal so viel wie einer
    const row = world();
    for (const x of [40, 41, 42]) mine(row, x, y, 0, 1);
    put(row, ['belt', 43, y, 0, 15]);
    pwRun(row, [], 1000);
    expect(row.sold).toBeGreaterThan(125);
    // Ohne Abfluss staut es sich auf jedem Feld
    const jam = world();
    mine(jam, 40, y, 0, 1);
    put(jam, ['belt', 41, y, 0, 5]);
    pwRun(jam, [], 600);
    expect(range(5).every((k) => jam.a[at(41 + k, y)])).toBe(true);
    const before = items(jam);
    pwRun(jam, [], 700);
    expect(items(jam)).toBe(before);
    // Wieder frei: Volle Bänder liefern mit Bandgeschwindigkeit
    put(jam, ['belt', 46, y, 0, 12]);
    pwRun(jam, [], 1000);
    expect(jam.sold).toBeGreaterThan(5);
  });

  it('Säge, Drehen, Presse, Färben, Mischen in einer Fabrik', () => {
    const w = world(PW_ORDERS.findIndex((o) => o.id === 'clover'));
    const y = HALL;
    // Gelb und Blau zu Grün, damit ein Kreuz färben und in die Halle
    mine(w, 40, y - 2, 0, 5);
    put(w, ['mixer', 41, y - 2, 0], ['belt', 42, y - 2, 0, 3], ['belt', 45, y - 2, 1, 2]);
    mine(w, 41, y - 3, 1, 6);
    mine(w, 43, y, 0, 2);
    put(w, ['belt', 44, y, 0], ['painter', 45, y, 0], ['belt', 46, y, 0, 12]);
    pwRun(w, [], 1400);
    expect(w.have).toBeGreaterThan(50);
    expect(w.coins).toBe(w.have * 8);

    const cut = world();
    mine(cut, 40, y, 0, 1);
    put(cut, ['saw', 41, y, 0], ['belt', 42, y, 0], ['belt', 41, y - 1, 3]);
    pwRun(cut, [], 60);
    expect(cut.a[at(42, y)]).toBe(p('011/011/011'));
    expect(cut.a[at(41, y - 1)]).toBe(p('100/100/100'));

    const press = world();
    mine(press, 40, y, 0, 2);
    mine(press, 41, y + 1, 3, 3);
    put(press, ['press', 41, y, 0], ['belt', 42, y, 0]);
    pwRun(press, [], 60);
    expect(press.a[at(42, y)]).toBe(p('111/111/111'));
    // Farbe passt nicht in die Presse, eine Fliese nicht in den Mischer
    const wrong = world();
    mine(wrong, 40, y, 0, 4);
    mine(wrong, 40, y + 2, 0, 1);
    put(wrong, ['press', 41, y, 0], ['mixer', 41, y + 2, 0]);
    pwRun(wrong, [], 100);
    expect(wrong.a[at(41, y)] + wrong.a[at(41, y + 2)]).toBe(0);
  });

  it('Kreuzung, Verteiler und Sortierer', () => {
    const y = HALL;
    const w = world();
    mine(w, 40, y, 0, 1);
    mine(w, 42, y - 2, 1, 2);
    put(w, ['belt', 41, y, 0], ['belt', 42, y - 1, 1], ['cross', 42, y, 0], ['belt', 43, y, 0, 2], ['belt', 42, y + 1, 1, 2]);
    pwRun(w, [], 200);
    expect(w.a[at(44, y)]).toBe(PW_GROUND[1]);
    expect(w.a[at(42, y + 2)]).toBe(PW_GROUND[2]);

    const s = world();
    mine(s, 40, y, 0, 1);
    put(s, ['splitter', 41, y, 0], ['belt', 41, y - 1, 3, 9], ['belt', 42, y, 0, 9], ['belt', 41, y + 1, 1, 9]);
    pwRun(s, [], 20 * 9 + 10);
    const on = (cells: number[]) => cells.filter((c) => s.a[c]).length;
    const lanes = [on(range(9).map((k) => at(41, y - 1 - k))), on(range(9).map((k) => at(42 + k, y))), on(range(9).map((k) => at(41, y + 1 + k)))];
    expect(Math.max(...lanes) - Math.min(...lanes)).toBeLessThanOrEqual(1);
    expect(Math.min(...lanes)).toBeGreaterThan(0);

    // Zwei Sorten auf einem Band: eingestellt auf das Kreuz geht nur das geradeaus
    const f = world();
    mine(f, 40, y, 0, 1);
    mine(f, 41, y - 1, 1, 2);
    put(f, ['belt', 41, y, 0, 2], ['sorter', 43, y, 0], ['belt', 44, y, 0, 13], ['trash', 43, y - 1, 0]);
    pwApply(f, ['f', 0, at(43, y), PW_GROUND[2]]);
    pwRun(f, [], 500);
    for (let k = 0; k < 13; k++) expect([0, PW_GROUND[2]]).toContain(f.a[at(44 + k, y)]);
    expect(f.a.some((x, i) => x === PW_GROUND[2] && i % PW_SIZE > 43)).toBe(true);
  });

  /** Echte Karte: vom nächsten Vorkommen der Fliese ein Band in die Halle legen */
  const start = (s: ReturnType<typeof newPwSave>): PwCommand => {
    const g = pwGround(s.seed, s.map);
    let cell = -1;
    g.forEach((v, i) => {
      const far = (c: number) => Math.abs((c % PW_SIZE) - 60) + Math.abs(Math.floor(c / PW_SIZE) - 60);
      if (v === 1 && (cell < 0 || far(i) < far(cell))) cell = i;
    });
    const list: [number, number, number][] = [];
    let [x, y] = [cell % PW_SIZE, Math.floor(cell / PW_SIZE)];
    while (!pwHall(s, at(x, y))) {
      const dir = x < 59 ? 0 : x > 61 ? 2 : y < 59 ? 1 : 3;
      list.push([at(x, y), list.length ? PW.belt : PW.miner, dir]);
      if (dir % 2) y += dir === 1 ? 1 : -1;
      else x += dir ? -1 : 1;
    }
    return ['b', 5, list];
  };

  it('Laden und Speichern mittendrin ändert nichts, verspätete Befehle gelten sofort', () => {
    const s = newPwSave(9);
    const once = pwLoad(s);
    pwRun(once, [start(s)], 1500);
    expect(once.sold).toBeGreaterThan(20);
    let parts = s;
    for (let t = 0; t <= 1500; t += 37) {
      const w = pwLoad(JSON.parse(JSON.stringify(parts)));
      pwRun(w, t ? [] : [start(s)], Math.min(1500, t + 37));
      parts = pwSave(w);
    }
    expect(parts).toEqual(pwSave(once));
    const late = pwLoad(s);
    pwRun(late, [], 100);
    pwRun(late, [start(s)], 120);
    expect(late.count).toBe(once.count);
    expect(late.t).toBe(120);
  });

  it('nur Freigeschaltetes, nur an erlaubten Stellen, Ausbau nur mit Geld', () => {
    const w = world(0);
    pwApply(w, ['b', 0, [[at(3, 3), PW.miner, 0], [at(4, 3), PW.saw, 0], [at(HALL, HALL), PW.belt, 0], [at(5, 3), PW.belt, 1]]]);
    expect(w.count).toBe(1);
    pwApply(w, ['u', 0, 0]);
    expect(w.lvl[0]).toBe(0);
    w.coins = 100;
    pwApply(w, ['u', 0, 0]);
    expect([w.lvl[0], w.coins]).toEqual([1, 40]);
    pwApply(w, ['d', 0, [at(5, 3), at(6, 3)]]);
    expect(w.count).toBe(0);
  });

  it('Server: rechnet höchstens die vergangene Zeit, überspringt Doppeltes, lehnt Unfug ab', () => {
    const { e, s } = make('patterns', 2, { mode: 'own', end: 'm30' });
    const t0 = s.worlds[0].at;
    const cmd = start(s.worlds[0].w);
    e.move(s, 0, { t: 'go', from: 0, to: 100, q: [cmd] }, seeded(1), t0 + 10_000);
    expect(s.worlds[0].w.t).toBe(100);
    e.move(s, 0, { t: 'go', from: 0, to: 120, q: [cmd] }, seeded(1), t0 + 12_000);
    expect([s.seats[0].n, s.worlds[0].w.t, s.worlds[1].w.t]).toEqual([1, 120, 0]);
    e.move(s, 0, { t: 'go', from: 1, to: 99_999, q: [] }, seeded(1), t0 + 13_000);
    expect(s.worlds[0].w.t).toBe(150);
    // Fenster einen Tag zu: höchstens eine Minute wird nachgeholt
    e.move(s, 0, { t: 'go', from: 1, to: 99_999, q: [] }, seeded(1), t0 + 86_400_000);
    expect(s.worlds[0].w.t).toBe(150 + 620);
    for (const m of [null, {}, { t: 'go', from: 9, to: 1, q: [] }, { t: 'go', from: 1, to: 1, q: [['b', 1, [[-1, 1, 0]]]] }, { t: 'go', from: 1, to: 1, q: [['b', 1, [[5, 99, 0]]]] }, { t: 'go', from: 1, to: 1, q: [['u', 1, 9]] }, { t: 'go', from: 1, to: 1, q: [['b', 1, [[5, 3, 0, -1]]]] }, { t: 'go', from: 1, to: 1, q: [['x', 1]] }]) {
      expect(() => e.move(s, 0, m, seeded(1), t0 + 86_400_000)).toThrow();
    }
    // Nach 30 Minuten Spielzeit ist Schluss
    let now = t0 + 86_400_000;
    while (e.active(s).includes(0)) e.move(s, 0, { t: 'go', from: 1, to: 1e6, q: [] }, seeded(1), (now += 60_000));
    expect(s.worlds[0].w.t).toBe(18_000);
    expect(s.worlds[0].w.order).toBeGreaterThan(0);
    e.move(s, 1, { t: 'giveup' }, seeded(1), now);
    expect(e.result(s)).toMatchObject({ winners: [0] });
    expect(e.view(s, null).own).toBeNull();
  });

  it('gemeinsam: beide bauen an einer Fabrik, wer aussteigt, lässt sie stehen', () => {
    const { e, s } = make('patterns', 2, { mode: 'coop', end: 'o9' });
    const t0 = s.worlds[0].at;
    e.move(s, 0, { t: 'go', from: 0, to: 50, q: [start(s.worlds[0].w)], show: true }, seeded(1), t0 + 5_000);
    e.move(s, 1, { t: 'go', from: 0, to: 30, q: [['b', 10, [[at(2, 2), PW.belt, 0]]]] }, seeded(1), t0 + 5_100);
    expect(s.worlds).toHaveLength(1);
    expect(s.worlds[0].w.t).toBe(50);
    expect(e.view(s, 1).own).toEqual(e.view(s, 0).own);
    expect(pwLoad(s.worlds[0].w).kind[at(2, 2)]).toBe(PW.belt);
    e.move(s, 0, { t: 'giveup' }, seeded(1), t0 + 6_000);
    expect(e.active(s)).toEqual([1]);
    s.worlds[0].w.order = 8;
    s.worlds[0].w.have = 1e6;
    s.worlds[0].w.lvl.fill(7, 0, 4);
    expect(e.result(s)).toBeNull();
    s.worlds[0].w.order = 9;
    e.move(s, 1, { t: 'go', from: 1, to: 60, q: [] }, seeded(1), t0 + 7_000);
    expect(e.result(s)).toMatchObject({ winners: [1] });
  });

  it('Sägemuster und Drehwinkel: je Gebäude, erst nach dem Ausbau, bleiben beim Drehen und Speichern', () => {
    expect(pwSaw(p('123/456/712'), 0b101000101)).toEqual([p('103/000/702'), p('020/456/010')]);
    expect(pwRotate(p('123/456/700'), 1)).toBe(p('412/753/006'));
    expect(pwRotate(p('123/456/700'), 4)).toBe(p('007/654/321'));
    for (let k = 1; k < 8; k++) expect(pwRotate(pwRotate(p('123/456/712'), k), 8 - k)).toBe(p('123/456/712'));
    // Jedes Sägemuster und jede Drehung genau einmal
    expect(new Set(PW_CUTS.flat()).size).toBe(PW_CUTS.flat().length);
    expect(PW_TURNS.flat().sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);

    const row = 0b111;
    const low = world();
    put(low, ['saw', 41, HALL, 0]);
    pwApply(low, ['f', 0, at(41, HALL), row]);
    expect(low.b[at(41, HALL)]).toBe(0);
    const w = world(24, [1, 4, 2, 2, 0]);
    mine(w, 40, HALL, 0, 1);
    put(w, ['belt', 42, HALL, 0], ['belt', 41, HALL - 1, 3], ['belt', 41, HALL + 1, 1]);
    pwApply(w, ['b', 0, [[at(41, HALL), PW.saw, 0, row]]]);
    pwRun(w, [], 60);
    expect(w.a[at(41, HALL - 1)]).toBe(p('111/000/000'));
    expect(w.a[at(42, HALL)]).toBe(p('000/111/111'));
    // Drehen behält das Muster, auch gespeichert; zu hohe Stufen und leere Muster werden abgelehnt
    pwApply(w, ['b', 60, [[at(41, HALL), PW.saw, 1]]]);
    for (const bad of [0b10000, 511, 512]) pwApply(w, ['f', 60, at(41, HALL), bad]);
    expect(pwLoad(pwSave(w)).b[at(41, HALL)]).toBe(row);
    pwApply(w, ['b', 60, [[at(50, 9), PW.turner, 0, 4], [at(50, 10), PW.turner, 0, 1]]]);
    expect([w.b[at(50, 9)], w.b[at(50, 10)]]).toEqual([4, 0]);
  });

  it('Förderer in Reihe: nur so viele wie ausgebaut schieben durch', () => {
    const sold = (row: number, n: number) => {
      const w = world(24, [1, row, 0, 0, 0]);
      // Schnelle Bänder, sonst bremst das Band ab dem vierten Förderer
      w.lvl[0] = 2;
      for (let k = 0; k < n; k++) mine(w, 50 - k, HALL, 0, 1);
      put(w, ['belt', 51, HALL, 0, 7]);
      pwRun(w, [], 1000);
      return w.sold;
    };
    expect(sold(0, 2)).toBe(sold(0, 1));
    expect(sold(1, 2)).toBeGreaterThan(sold(0, 1) * 1.8);
    expect(sold(1, 4)).toBe(sold(1, 2));
    expect(sold(4, 5)).toBeGreaterThan(sold(3, 5));
    expect(sold(4, 8)).toBe(sold(4, 5));
  });

  it('Halle wächst von 3 × 3 auf 15 × 15, verdrängt Gebäude und nimmt weiter an', () => {
    const w = world(0, [0, 0, 0, 0, 0]);
    const size = () => range(PW_SIZE * PW_SIZE).filter((c) => pwHall(w, c)).length;
    mine(w, 46, 60, 0, 1);
    put(w, ['belt', 47, 60, 0, 12]);
    expect(size()).toBe(9);
    pwApply(w, ['u', 0, 4]);
    expect(size()).toBe(9);
    w.coins = 1e9;
    for (let k = 4; k <= 15; k++) {
      pwApply(w, ['u', 0, 4]);
      expect(size()).toBe(k * k);
    }
    const coins = w.coins;
    pwApply(w, ['u', 0, 4]);
    expect([size(), w.coins]).toEqual([225, coins]);
    expect(w.count).toBe(7);
    pwRun(w, [], 200);
    expect(w.sold).toBeGreaterThan(3);
    // Technik für Gebäude, die es noch nicht gibt, ist gesperrt
    pwApply(w, ['u', 0, 6]);
    pwApply(w, ['u', 0, 8]);
    expect(w.lvl.slice(6)).toEqual([0, 0, 0]);
  });

  it('Halle verschieben: je 150 Münzen, reißt ab, was im Weg steht, und nimmt am neuen Platz an', () => {
    const w = world(0, [0, 0, 0, 0, 0]);
    mine(w, 46, 60, 0, 1);
    put(w, ['belt', 47, 60, 0, 12], ['belt', 90, 90, 0]);
    w.coins = 149;
    pwApply(w, ['m', 0, at(52, 60)]);
    expect([w.coins, pwHall(w, at(60, 60))]).toEqual([149, true]);
    w.coins = 310;
    // Derselbe Platz kostet nichts
    pwApply(w, ['m', 0, at(60, 60)]);
    expect(w.coins).toBe(310);
    pwApply(w, ['m', 0, at(52, 60)]);
    expect([w.coins, pwHall(w, at(51, 59)), pwHall(w, at(53, 61)), pwHall(w, at(54, 60)), pwHall(w, at(60, 60))]).toEqual([160, true, true, false, false]);
    expect([w.kind[at(50, 60)], w.kind[at(52, 60)], w.kind[at(54, 60)]]).toEqual([PW.belt, 0, PW.belt]);
    const again = pwLoad(JSON.parse(JSON.stringify(pwSave(w))));
    again.ground = w.ground;
    for (const x of [w, again]) pwRun(x, [], 200);
    expect(again.sold).toBe(w.sold);
    expect(w.sold).toBeGreaterThan(3);
    // Am Rand bleibt sie ganz auf der Karte, auch wenn sie dort wächst
    w.coins = 1e6;
    pwApply(w, ['m', 200, at(0, PW_SIZE - 1)]);
    pwApply(w, ['u', 200, 4]);
    expect([range(PW_SIZE * PW_SIZE).filter((c) => pwHall(w, c)).length, pwHall(w, at(0, PW_SIZE - 1))]).toEqual([16, true]);
    expect([pwValid(['m', 0, at(3, 3)]), pwValid(['m', 0, PW_SIZE * PW_SIZE]), pwValid(['m', 0, -1]), pwValid(['m', 0])]).toEqual([true, false, false, false]);
  });

  it('Tunnel: unterquert 3, 5 oder 7 Felder mit voller Bandleistung, keine Fliese geht verloren', () => {
    const line = (level: number, under: number) => {
      const w = world(24, [1, 4, 0, 0, level]);
      for (const x of [40, 41, 42]) mine(w, x, HALL, 0, 1);
      put(w, ['belt', 43, HALL, 0], ['tunnel', 44, HALL, 0], ['trash', 45, HALL, 0], ['exit', 45 + under, HALL, 0], ['belt', 46 + under, HALL, 0, 12 - under]);
      pwRun(w, [], 1000);
      return w;
    };
    expect(line(0, 1).sold).toBe(0);
    [3, 5, 7].forEach((max, i) => {
      expect(line(i + 1, max).sold).toBeGreaterThan(125);
      expect(line(i + 1, max + 1).sold).toBe(0);
    });
    // Ein zweiter Eingang gleicher Richtung nimmt sich den Ausgang, quer liegende stören nicht
    const w = world(24, [1, 4, 0, 0, 3]);
    put(w, ['tunnel', 10, 10, 0], ['exit', 16, 10, 0], ['tunnel', 13, 8, 1], ['exit', 13, 12, 1], ['exit', 14, 10, 2]);
    expect(pwTunnelEnd(w, at(10, 10))).toBe(at(16, 10));
    expect(pwTunnelEnd(w, at(16, 10))).toBe(at(10, 10));
    expect(pwTunnelEnd(w, at(13, 8))).toBe(at(13, 12));
    put(w, ['tunnel', 12, 10, 0]);
    expect(pwTunnelEnd(w, at(10, 10))).toBe(-1);
    expect(pwTunnelEnd(w, at(16, 10))).toBe(at(12, 10));
    // Verstopft: Es staut sich und läuft danach weiter; zerlegt gerechnet kommt dasselbe heraus
    const jam = world(24, [1, 4, 0, 0, 1]);
    mine(jam, 40, HALL, 0, 1);
    put(jam, ['tunnel', 41, HALL, 0], ['exit', 44, HALL, 0]);
    pwRun(jam, [], 400);
    const before = items(jam);
    pwRun(jam, [], 500);
    expect(items(jam)).toBe(before);
    expect(jam.a[at(44, HALL)]).toBe(PW_GROUND[1]);
    const again = { ...pwLoad(JSON.parse(JSON.stringify(pwSave(jam)))), ground: jam.ground };
    for (const x of [jam, again]) put(x, ['belt', 45, HALL, 0, 13]);
    pwRun(jam, [], 900);
    for (let t = 510; t <= 900; t += 13) pwRun(again, [], t);
    expect(pwSave(again)).toEqual(pwSave(jam));
    expect(jam.sold).toBeGreaterThan(10);
  });

  it('alte Spielstände: gleiche Karte, Halle 4 × 4, Förderer schieben weiter durch', () => {
    const { map: _, ...rest } = newPwSave(5);
    const w = pwLoad({ ...rest, lvl: [2, 1, 0, 0] });
    expect(w.lvl).toEqual([2, 1, 0, 0, 1, 4, 0, 0, 0]);
    expect(w.ground).toBe(pwGround(5));
    expect(pwHall(w, at(58, 58)) && !pwHall(w, at(57, 58))).toBe(true);
    expect(pwLoad(pwSave(w)).ground).toBe(w.ground);
  });

  it('Schnelligkeit: eine volle Fabrik rechnet eine Minute in Bruchteilen einer Sekunde', () => {
    const w = world();
    for (let y = 2; y < 56; y += 2) {
      mine(w, 2, y, 0, 1);
      put(w, ['belt', 3, y, 0, 50]);
    }
    const from = Date.now();
    pwRun(w, [], 600);
    expect(Date.now() - from).toBeLessThan(1500);
    expect(pwSave(w).b.length).toBeLessThan(60_000);
  });
});

describe('Strippenzieher', () => {
  const make = (n: number, o: any) => {
    const e = engineOf('heap');
    return { e, s: e.setup(n, cleanOptions(e, o), seeded(1), 1_000_000) as any };
  };
  /** Geübte Person: läuft, zieht, steckt ein, kauft das Günstigste. Liefert die Uhrzeit nach dem nächsten Kabel */
  const work = (w: HpWorld, seat: number, t: number, exec: (s: HpStep) => unknown): number => {
    const h = hpHall(w.seed, w.hall);
    const p = w.players[seat];
    const walk = (x: number, z: number) => (Math.max(0, Math.hypot(p.x - x, p.z - z) - hpReach(w)) / hpSpeed(w)) * 1000 * 1.3;
    if (hpCleared(w)) return exec(['n', t, w.hall, 0]), t + 3000;
    if (w.broken >= 0) {
      const r = h.racks[w.broken];
      t += Math.round(walk(r.x, r.z)) + 1500;
      return exec(['r', t, w.hall, w.broken]), t;
    }
    const buy = HP_UPGRADES.map((u, i) => [w.up[i] < u.max ? hpCost(i, w.up[i]) : Infinity, i]).sort((a, b) => a[0] - b[0])[0];
    if (buy[0] <= w.coins) exec(['u', t, w.hall, buy[1] * 10 + w.up[buy[1]] + 1]);
    for (let k = 0; k < 8 && p.hold.length < hpCarry(w); k++) {
      const free = h.cables.map((_, i) => i).filter((i) => hpInHeap(w, i)).sort((a, b) => hpTangle(w, a) - hpTangle(w, b));
      if (!free.length) break;
      t += Math.round(walk(h.cables[free[0]].x, h.cables[free[0]].z) + hpPullMs(w, free[0])) + 700;
      exec(['g', t, w.hall, free[0]]);
    }
    for (const i of [...p.hold]) for (const b of [0, 1]) {
      if (Number(w.c[i]) & (b + 1) || h.cables[i].ends[b] >> 5 === w.broken) continue;
      const [x, , z] = hpPort(h, h.cables[i].ends[b]);
      t += Math.round(walk(x, z)) + 1300;
      exec(['p', t, w.hall, i * 2 + b]);
    }
    return t;
  };

  it('jede Halle geht auf: jeder Anschluss genau einmal, kein Kabel im Kreis, alles erreichbar', () => {
    for (let seed = 0; seed < 25; seed++) HP_HALLS.forEach(({ cables }, i) => {
      const h = hpHall(seed * 7919, i);
      const ends = h.cables.flatMap((c) => c.ends);
      expect(h.cables.length).toBe(cables);
      expect(new Set(ends).size).toBe(h.racks.length * h.ports);
      expect(h.cables.every((c) => c.ends[0] >> 5 !== c.ends[1] >> 5)).toBe(true);
      expect(ends.every((a) => (a & 31) < h.ports)).toBe(true);
      for (const a of ends) {
        const [x, y, z] = hpPort(h, a);
        expect(Math.abs(x)).toBeLessThan(h.hx - 0.5);
        expect(Math.abs(z)).toBeLessThan(h.hz - 0.5);
        expect(y).toBeGreaterThan(0.2);
        expect(y).toBeLessThan(HP_RACK.h);
      }
      // Gänge sind breit genug und nichts steht im Haufen
      for (const r of h.racks) expect(Math.abs(r.x)).toBeGreaterThan(h.radius + 2);
    });
    expect(hpAddress(hpHall(1, 4), 5 * 32 + 3)).toBe('A6-4');
  });

  it('prüft Reihenfolge, Hände, Wege und Zeiten', () => {
    const w = newHpWorld(3, 5, 2);
    const h = hpHall(3, 0);
    const T = 1_000_000;
    const top = h.cables.length - 1;
    expect(hpTangle(w, top)).toBe(0);
    expect(hpStep(w, 0, ['p', T, 0, top * 2])).toBeNull();
    expect(hpStep(w, 0, ['g', T, 0, top])).toBe('grab');
    // schon vergeben, Hand voll, falsche Halle
    expect(hpStep(w, 1, ['g', T, 0, top])).toBeNull();
    expect(hpStep(w, 0, ['g', T + 9000, 0, 0])).toBeNull();
    expect(hpStep(w, 1, ['g', T, 1, 0])).toBeNull();
    expect(hpStep(w, 1, ['p', T, 0, top * 2])).toBeNull();
    expect(hpStep(w, 0, ['p', T + 9000, 0, top * 2])).toBe('plug');
    expect(hpStep(w, 0, ['p', T + 19000, 0, top * 2])).toBeNull();
    // fallen lassen löst auch den ersten Stecker
    expect(hpStep(w, 0, ['d', T + 19000, 0, top])).toBe('drop');
    expect(w.c[top]).toBe('0');
    expect(hpStep(w, 0, ['g', T + 29000, 0, top])).toBe('grab');
    expect(hpStep(w, 0, ['p', T + 39000, 0, top * 2 + 1])).toBe('plug');
    expect(hpStep(w, 0, ['p', T + 49000, 0, top * 2])).toBe('done');
    expect([hpDone(w), w.total, w.coins > 0, w.players[0].hold.length]).toEqual([1, 1, true, 0]);
    expect(hpStep(w, 0, ['n', T + 50000, 0, 0])).toBeNull();
    // Ziehen dauert, auch wenn man schon daneben steht
    const other = h.cables.findIndex((c, i) => hpInHeap(w, i));
    expect(hpStep(w, 0, ['g', T + 49001, 0, other])).toBeNull();
    // Durch die größte Halle kommt niemand in einer Zehntelsekunde
    const big = { ...newHpWorld(3, 5, 1), hall: 4, c: '0'.repeat(312) };
    const far = hpHall(3, 4).cables.findIndex((c) => Math.abs(hpPort(hpHall(3, 4), c.ends[0])[0] - hpPort(hpHall(3, 4), c.ends[1])[0]) > 14);
    big.players[0].hold = [far];
    expect(hpStep(big, 0, ['p', T, 4, far * 2])).toBe('plug');
    expect(hpStep(big, 0, ['p', T + 100, 4, far * 2 + 1])).toBeNull();
    expect(hpStep(big, 0, ['p', T + 6000, 4, far * 2 + 1])).toBe('done');
  });

  it('Magnet nimmt nur Passendes und nie zu viel, ausgefallene Schränke müssen repariert werden', () => {
    const w = newHpWorld(5, 5, 1);
    w.up = [0, 2, 0, 0, 3, 0, 0];
    const h = hpHall(5, 0);
    hpStep(w, 0, ['g', 1_000_000, 0, 19]);
    expect(w.players[0].hold.length).toBeLessThanOrEqual(3);
    const racks = h.cables[19].ends.map((e) => e >> 5);
    for (const i of w.players[0].hold) expect(h.cables[i].ends.some((e) => racks.includes(e >> 5))).toBe(true);
    w.broken = racks[0];
    expect(hpStep(w, 0, ['p', 1_020_000, 0, 38])).toBeNull();
    expect(hpStep(w, 0, ['r', 1_020_000, 0, racks[0]])).toBe('fix');
    expect(hpStep(w, 0, ['p', 1_040_000, 0, 38])).toBe('plug');
  });

  it('ist in vernünftiger Zeit zu schaffen, alle Ausbauten lohnen sich', () => {
    const w = newHpWorld(11, 5, 1);
    let t = 1_000_000;
    const ends: number[] = [];
    let steps = 0;
    while (!hpOver(w)) {
      const hall = w.hall;
      t = work(w, 0, t, (s) => {
        if (!hpStep(w, 0, s)) throw new Error(`refused ${s}`);
      });
      if (hpCleared(w) && ends.length === hall) ends.push(Math.round((t - 1_000_000) / 60_000));
      if (++steps > 5000) throw new Error('stuck');
    }
    if (process.env.HEAP_LOG) console.log(ends, w.up, w.coins);
    expect(w.total).toBe(643);
    expect(w.up).toEqual(HP_UPGRADES.map((u) => u.max));
    expect(ends[0]).toBeLessThan(8);
    expect(ends[4]).toBeGreaterThan(40);
    expect(ends[4]).toBeLessThan(150);
  });

  it('gemeinsam: gleiche Halle, doppelte Pakete und Wettläufe schaden nicht, Aufgeben legt Kabel zurück', () => {
    const { e, s } = make(2, { mode: 'coop', halls: 1 });
    const now = 2_000_000;
    const go = (seat: number, from: number, q: HpStep[], at = now, more = {}) => e.move(s, seat, { t: 'go', from, q, ...more }, seeded(1), at);
    go(0, 0, [['g', now, 0, 19]]);
    go(0, 0, [['g', now, 0, 19]]);
    expect(s.seats[0].n).toBe(1);
    // zu spät: wird gezählt, ändert aber nichts
    go(1, 0, [['g', now, 0, 19]]);
    expect([s.seats[1].n, s.worlds[0].players[1].hold]).toEqual([1, []]);
    // aus der Zukunft
    go(1, 1, [['g', now + 60_000, 0, 3]]);
    expect(s.worlds[0].players[1].hold).toEqual([]);
    expect(() => go(1, 9, [])).toThrow();
    expect(() => go(1, 2, [['x', 1, 1, 1] as any])).toThrow();
    expect(() => go(1, 2, [], now, { hall: 0, pos: [NaN, 0, 0] })).toThrow();
    go(1, 2, [], now, { hall: 0, pos: [999, 1.234, 2] });
    expect(s.worlds[0].players[1].pos).toEqual([expect.any(Number), 1.23, 2]);
    expect(s.worlds[0].players[1].pos[0]).toBeLessThan(20);
    expect(e.view(s, 1).own.players[0].hold).toEqual([19]);
    expect(e.view(s, null).own).toBeNull();
    e.move(s, 0, { t: 'giveup' }, seeded(1), now);
    expect(s.worlds[0].players[0].hold).toEqual([]);
    expect(e.result(s)).toBeNull();
    // Die andere Person macht allein fertig
    let t = now;
    while (!e.result(s)) t = work(s.worlds[0], 1, t, (q) => go(1, s.seats[1].n, [q], t + 600_000));
    expect(s.worlds[0].total).toBe(20);
    expect(e.result(s)).toMatchObject({ winners: [1], scores: [20, 20] });
  });

  it('um die Wette: die kürzeste Spielzeit gewinnt, sonst die meisten Kabel; Spielstände gehen durch JSON', () => {
    const { e, s: first } = make(2, { mode: 'own', halls: 1 });
    let s = first;
    const play = (seat: number, slow: number, max = 99) => {
      let t = 3_000_000;
      for (let k = 0; k < max && !s.seats[seat].done; k++) {
        t = work(s.worlds[seat], 0, t, (q) => e.move(s, seat, { t: 'go', from: s.seats[seat].n, q: [q] }, seeded(1), q[1])) + slow;
        s = JSON.parse(JSON.stringify(s));
      }
    };
    play(0, 4000);
    expect(e.active(s)).toEqual([1]);
    expect(e.info!(s, 0)).toEqual({ cables: 20 });
    play(1, 0);
    expect(e.result(s)).toMatchObject({ winners: [1], scores: [20, 20] });
    ({ s } = make(2, { mode: 'own', halls: 5 }));
    play(1, 0, 3);
    e.reseat!(s, [false, true]);
    expect(e.active(s)).toEqual([1]);
    e.move(s, 1, { t: 'giveup' }, seeded(1), 1);
    expect(e.result(s)).toMatchObject({ winners: [1] });
  });

  /** Spielt ein ganzes Spiel mit Uhr; `slow` streckt jeden Schritt */
  const race = (w: HpWorld, slow: number) => {
    let [t, real] = [1_000_000, 1_000_000];
    let low = Infinity;
    for (let k = 0; k < 5000 && !hpOver(w); k++) t = work(w, 0, t, (q) => {
      const at = Math.round(1_000_000 + (q[1] - 1_000_000) * slow);
      // Wer spielt, meldet sich alle zwei Sekunden
      for (real += HP_TICK_MS; real < at; real += HP_TICK_MS) hpStep(w, 0, ['t', real, w.hall, 0]);
      real = at;
      if (!hpCleared(w)) low = Math.min(low, hpLeft(w, at));
      return hpStep(w, 0, [q[0], at, q[2], q[3]]);
    });
    return low;
  };
  it('mit Uhr: Geübte schaffen alle Hallen, wer trödelt, verliert nach drei Versuchen', () => {
    const fast = newHpWorld(11, 5, 1, 'tight');
    race(fast, 1);
    expect([fast.total, fast.lives, hpLost(fast)]).toEqual([643, HP_LIVES, false]);
    const easy = newHpWorld(11, 5, 1, 'timer');
    race(easy, 1.5);
    expect([easy.total, easy.lives]).toEqual([643, HP_LIVES]);
    const late = newHpWorld(11, 5, 1, 'tight');
    race(late, 4);
    expect([late.hall, late.lives, hpLost(late)]).toEqual([0, 0, true]);
  });

  it('mit Uhr: Pausen zählen nicht, Kabel bringen Zeit, abgelaufene Zeit setzt die Halle zurück', () => {
    const { start, cable, max } = HP_CLOCKS.timer;
    const w = newHpWorld(3, 2, 1, 'timer');
    const T = 1_000_000;
    const top = hpHall(3, 0).cables.length - 1;
    expect(hpStep(newHpWorld(3, 2, 1), 0, ['t', T, 0, 0])).toBeNull();
    expect(hpStep(w, 0, ['t', T, 0, 0])).toBe('tick');
    expect(w.left).toBe(start);
    hpStep(w, 0, ['t', T + 2000, 0, 0]);
    expect([w.left, hpLeft(w, T + 5000)]).toEqual([start - 2000, start - 5000]);
    // eine Stunde Pause
    let t = T + 3_600_000;
    expect(hpStep(w, 0, ['g', t, 0, top])).toBe('grab');
    expect(w.left).toBe(start - 2000);
    w.players[0].x = w.players[0].z = 0;
    hpStep(w, 0, ['p', (t += 5000), 0, top * 2]);
    hpStep(w, 0, ['p', (t += 5000), 0, top * 2 + 1]);
    expect(w.left).toBe(start - 12_000 + cable);
    w.left = max - 1;
    w.players[0].hold = [0];
    hpStep(w, 0, ['p', (t += 10_000), 0, 0]);
    expect(hpStep(w, 0, ['p', (t += 10_000), 0, 1])).toBe('done');
    expect(w.left).toBe(max);
    w.up[0] = 2;
    const coins = w.coins;
    for (let k = 0; hpStep(w, 0, ['t', (t += 2000), 0, 0]) !== 'late'; k++) if (k > 99) throw new Error('stuck');
    expect(w).toMatchObject({ lives: 2, left: start, total: 0, coins, hall: 0, c: '0'.repeat(top + 1) });
    expect([w.up[0], w.players[0].hold]).toEqual([2, []]);
    w.lives = 1;
    w.c = '3' + w.c.slice(1);
    w.total = 1;
    while (hpStep(w, 0, ['t', (t += 2000), 0, 0]) !== 'lost');
    expect([hpLost(w), hpOver(w), w.total]).toEqual([true, true, 1]);
    expect(hpStep(w, 0, ['t', t + 2000, 0, 0])).toBeNull();
  });

  it('mit Uhr: das Ende gilt für das ganze Team, im Wettlauf nur für eine Person', () => {
    const lose = (e: any, s: any, seat: number) => {
      for (let t = 2_000_000; !s.seats[seat].done; t += 2000) e.move(s, seat, { t: 'go', from: s.seats[seat].n, q: [['t', t, 0, 0]] }, seeded(1), t);
    };
    const team = make(3, { mode: 'coop', clock: 'timer' });
    // Weniger Zeit je Kabel gibt es nur, wenn wirklich mehrere mit anpacken
    const w = team.s.worlds[0];
    w.players[0].t = w.players[1].t = 1_900_000;
    expect(hpBonus(w, 1_910_000)).toBeLessThan(HP_CLOCKS.timer.cable);
    w.players[1].t = 1_000_000;
    expect(hpBonus(w, 1_910_000)).toBe(HP_CLOCKS.timer.cable);
    lose(team.e, team.s, 0);
    expect(team.e.result(team.s)).toMatchObject({ winners: [], reason: 'Time is up' });
    const duel = make(2, { mode: 'own', clock: 'tight' });
    lose(duel.e, duel.s, 0);
    expect(duel.e.active(duel.s)).toEqual([1]);
    expect(make(1, {}).s.worlds[0]).not.toHaveProperty('clock');
  });
});

describe('Altgeld', () => {
  const inside = (r: VtRun) => r.left + r.hop[0] + r.hop[1] + r.people.reduce((n, p) => n + p.bag[0] + p.bag[1], 0) + r.done[0] + r.done[1];
  const full = (r: VtRun) => r.heap.findIndex((n) => n > 40);
  /** Öffnet alles und stellt die Person direkt vor ein Feld */
  const at = (r: VtRun, i: number, cell: number, t: number) => {
    const [x, z] = vtCellPos(cell);
    Object.assign(r.people[i], { x: Math.round(x * 100), z: Math.round(z * 100), at: t });
  };

  it('füllt jeden Tresor mit genau einer Million Stück im Wert von genau einer Milliarde', () => {
    for (const [seed, no] of [[1, 0], [7, 1], [999_999_999, 4]]) {
      const { heap, hidden } = vtFill(seed, no);
      expect(heap).toHaveLength(VT_CELLS);
      expect(heap.every((n) => Number.isInteger(n) && n >= 0)).toBe(true);
      expect(heap.reduce((a, b) => a + b, 0)).toBe(VT_PIECES);
      expect(heap.reduce((a, n, c) => a + n * vtPartOf(c).value, 0)).toBe(VT_WORTH);
      expect(vtFill(seed, no).heap).toEqual(heap);
      expect(new Set(hidden.map((h) => h[0])).size).toBe(15);
      for (const [id, cell, max] of hidden) {
        expect(id >= (no % 2) * 15 && id < (no % 2) * 15 + 15).toBe(true);
        expect(max).toBeLessThan(heap[cell]);
      }
    }
  });

  it('Greifen, Tragen, Abladen: nichts geht verloren, nichts geht zu schnell', () => {
    const r = newVtRun(5);
    const c = full(r);
    expect(vtStep(r, 0, ['s', 1000, c])).toMatchObject({ got: 5, worth: 5 });
    expect(vtStep(r, 0, ['s', 1100, c])).toBeNull();
    expect(vtStep(r, 0, ['s', 1000 + vtSwing(r), 324 + 200])).toBeNull();
    let t = 1000;
    while (r.people[0].bag[0] < vtBag(r)) expect(vtStep(r, 0, ['s', (t += 900), c])).not.toBeNull();
    expect(vtStep(r, 0, ['s', (t += 900), c])).toBeNull();
    expect(inside(r)).toBe(VT_PIECES);
    // Ohne Weg keine Ablage: vom Ende der Ebene in einer Zehntelsekunde zum Trichter
    at(r, 0, 17 * 18 + 9, t);
    expect(vtStep(r, 0, ['d', t + 100, 0])).toBeNull();
    expect(vtStep(r, 0, ['d', (t += 10_000), 0])!.drop).toEqual([30, 0]);
    const money = r.money;
    vtTo(r, t + 1000);
    expect(r.done[0]).toBeCloseTo(8);
    vtTo(r, t + 60_000);
    expect(r).toMatchObject({ hop: [0, 0], done: [30, 0], worth: 30 });
    expect(r.money - money).toBeCloseTo(30, 0);
    expect(inside(r)).toBe(VT_PIECES);
    for (const bad of [['s', t + 90_000, -1], ['s', t + 90_000, 99_999], ['d', t + 90_000, 1], ['u', t + 90_000, 99], ['g', t + 90_000], ['n', t + 90_000], ['b', t + 90_000], ['m', t + 90_000, 0, 99_999], ['s', 5, c]] as VtStep[])
      expect(vtStep(structuredClone(r), 0, bad)).toBeNull();
    for (const bad of [null, [], ['s'], ['q', 1], ['sw', 1], ['s', 1.5, 2], ['s', 1, '2'], ['s', 1, 2, 3, 4], ['', 1]]) expect(vtValid(bad)).toBe(false);
  });

  it('Drohnen und Maschinen: egal wie oft gerechnet wird, nach fünf Minuten halbe Kraft', () => {
    const r = newVtRun(5);
    vtStep(r, 0, ['h', 1000]);
    r.up[vtTrack('drones')] = 7;
    r.up[vtTrack('machine')] = 12;
    const [once, often] = [structuredClone(r), structuredClone(r)];
    vtTo(once, 200_000);
    for (let t = 1700; t < 200_000; t += 700) vtTo(often, t);
    vtTo(often, 200_000);
    expect(Math.abs(often.left - once.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(vtGone(often) - vtGone(once))).toBeLessThanOrEqual(1);
    expect(once.left).toBe(VT_PIECES - Math.floor(7 * 0.4 * 199));
    expect(inside(once)).toBeCloseTo(VT_PIECES, 6);
    expect(vtAway(r, 65 * 60_000)).toBe(300_000 + 1_800_000);
    // Eine leere Ebene hält sie nicht auf
    r.heap = r.heap.map((n, c) => (vtLevelOf(c) === 0 ? 0 : n));
    r.left -= 10_000;
    Object.assign(r, { open: 1, site: 0 });
    vtTo(r, 100_000);
    expect(vtSums(r)[1]).toBeLessThan(40_000);
  });

  it('niemand bleibt stecken: Ist oben alles leer, geht die nächste Ebene umsonst auf', () => {
    const r = newVtRun(5);
    vtStep(r, 0, ['h', 1000]);
    expect(vtGateCost(r)).toBe(VT_LEVELS[1].gate);
    r.heap = r.heap.map((n, c) => (vtLevelOf(c) === 0 ? 0 : n));
    r.left -= 10_000;
    r.people[0].bag[0] = 1;
    expect(vtGateCost(r)).toBe(VT_LEVELS[1].gate);
    r.people[0].bag[0] = 0;
    expect(vtGateCost(r)).toBe(0);
    expect(vtStep(r, 0, ['g', 2000])).not.toBeNull();
    expect(r).toMatchObject({ open: 1, money: 0 });
  });

  it('Fundstücke, Fähigkeiten, nächster Tresor und Prämien', () => {
    const r = newVtRun(5);
    vtStep(r, 0, ['h', 1000]);
    const [id, cell, max] = r.hidden[0];
    at(r, 0, cell, 1000);
    expect(vtStep(r, 0, ['f', 2000, id])).toBeNull();
    r.left -= r.heap[cell] - max;
    r.done[0] += r.heap[cell] - max;
    r.heap[cell] = max;
    expect(vtStep(r, 0, ['f', 2000, id])!.relic).toBe(id);
    expect(vtStep(r, 0, ['f', 2000, id])).toBeNull();
    for (const k of ['vortex', 'overload', 'rally', 'drones'] as const) r.up[vtTrack(k)] = 1;
    r.up[vtTrack('bag')] = 10;
    expect(vtStep(r, 0, ['w', 3000, full(r)])!.got).toBe(30);
    expect(vtStep(r, 0, ['w', 4000, full(r)])).toBeNull();
    expect(vtStep(r, 0, ['b', 4000])).not.toBeNull();
    expect(vtStep(r, 0, ['b', 5000])).toBeNull();
    expect(vtStep(r, 0, ['y', 5000])).not.toBeNull();
    // Der Rest wird in großen Schritten weggeräumt
    Object.assign(r, { open: 4 });
    r.up = r.up.map((_, i) => (vtUpCost({ ...r, up: r.up.map(() => 0) } as VtRun, i), [vtTrack('drones'), vtTrack('rotor'), vtTrack('machine')].includes(i) ? 15 : 1));
    r.people[0].bag = [0, 0];
    r.people[0].val = [0, 0];
    r.left = r.heap.reduce((a, b) => a + b, 0);
    let t = 6000;
    while (!vtEmpty(r) && t < 4e9) vtTo(r, (t += 200_000));
    expect(r).toMatchObject({ left: 0, hop: [0, 0] });
    expect(vtStep(r, 0, ['n', t])).not.toBeNull();
    expect(r).toMatchObject({ no: 1, left: VT_PIECES, open: 0, money: 0, keys: VT_KEYS, relics: [id], done: [0, 0] });
    expect(r.all).toMatchObject({ vaults: 1, best: t - 1000 });
    expect(vtStep(r, 0, ['x', t, 11])).not.toBeNull();
    expect(vtStep(r, 0, ['x', t, 11])).toBeNull();
    expect(vtStep(r, 0, ['x', t, VT_PERKS.findIndex((p) => p.id === 'pay')])).toBeNull();
    // Nach dem Umzug steht man wieder vorn und kann gleich greifen
    expect(vtStep(r, 0, ['s', t + 10, full(r)])).not.toBeNull();
  });

  const e = engineOf('vault');
  const make = (n: number, o: object) => e.setup(n, cleanOptions(e, o), seeded(1), 0) as any;

  it('Server: doppelte Pakete, falsche Uhrzeiten, Zeitlimit, Ziel, Laden, fremde Haufen bleiben geheim', () => {
    const s = make(2, { end: 'm15' });
    const t0 = 1_000_000;
    const c = full(s.runs[0]);
    const q: VtStep[] = [['s', t0, c], ['s', t0 + 10, c], ['s', t0 + 900, c]];
    e.move(s, 0, { t: 'go', from: 0, q }, seeded(1), t0 + 1000);
    // Der zu schnelle Griff zählt mit, bringt aber nichts
    expect(s.runs[0].people[0]).toMatchObject({ n: 3, bag: [10, 0] });
    const once = structuredClone(s.runs[0]);
    e.move(s, 0, { t: 'go', from: 0, q }, seeded(1), t0 + 1100);
    expect(s.runs[0]).toEqual(once);
    expect(() => e.move(s, 0, { t: 'go', from: 9, q }, seeded(1), t0 + 1100)).toThrow();
    expect(() => e.move(s, 0, { t: 'go', from: 3, q: [['h', t0 + 60_000]] }, seeded(1), t0 + 1100)).toThrow();
    expect(() => e.move(s, 0, { t: 'go', from: 3, q: [['h', 1]] }, seeded(1), t0 + 1100)).toThrow();
    expect(e.view(s, 1).own.left).toBe(VT_PIECES);
    expect(e.view(s, null).own).toBeNull();
    const later = structuredClone(s);
    e.shift!(later, 86_400_000);
    expect(later.runs[0].people[0].hit - s.runs[0].people[0].hit).toBe(86_400_000);
    expect(later.runs[1].start).toBe(0);
    expect(e.deadline!(s)).toBe(t0 + 900_000);
    expect(e.tick!(s, t0 + 900_000, seeded(1))).toBe(true);
    expect(e.active(s)).toEqual([1]);
    const race = make(2, { end: 'p50' });
    e.move(race, 1, { t: 'go', from: 0, q: [['h', t0]] }, seeded(1), t0);
    race.runs[1].done = [10_000, 40_000];
    e.move(race, 1, { t: 'go', from: 1, q: [['h', t0 + 5000]] }, seeded(1), t0 + 5000);
    expect(race.seats[1]).toMatchObject({ done: true, time: 5000 });
    e.move(race, 0, { t: 'giveup' }, seeded(1), t0 + 6000);
    expect(e.result(race)).toMatchObject({ winners: [1], scores: [0, 50_000] });
    expect(e.replaceable!(make(2, {}))).toBe(false);
  });

  it('gemeinsamer Tresor: gleiche Kasse, eigene Beutel, verspätete Schritte und Aussteigen', () => {
    const s = make(3, { mode: 'coop', end: 'p50' });
    const t0 = 1_000_000;
    const c = full(s.runs[0]);
    e.move(s, 0, { t: 'go', from: 0, q: [['s', t0 + 3000, c]] }, seeded(1), t0 + 3000);
    // Kommt später an, ist aber früher passiert
    e.move(s, 1, { t: 'go', from: 0, q: [['s', t0 + 1000, c], ['s', t0 + 2000, c]] }, seeded(1), t0 + 3500);
    const [r] = s.runs;
    expect(r.people.map((p: any) => p.bag[0])).toEqual([5, 10, 0]);
    expect(r.t).toBe(t0 + 3000);
    expect(r.left).toBe(VT_PIECES - 15);
    r.money = 1e6;
    e.move(s, 2, { t: 'go', from: 0, q: [['u', t0 + 4000, 0]] }, seeded(1), t0 + 4000);
    expect(e.view(s, 0).own.up[0]).toBe(1);
    e.move(s, 1, { t: 'giveup' }, seeded(1), t0 + 5000);
    expect(r.hop[0] + r.done[0]).toBe(10);
    expect(e.active(s)).toEqual([0, 2]);
    r.done = [10_000, 40_000];
    e.move(s, 0, { t: 'go', from: 1, q: [['h', t0 + 9000]] }, seeded(1), t0 + 9000);
    expect(e.result(s)).toMatchObject({ winners: [0, 2], reason: 'You reached the goal together' });
  });
});

describe('Neonläufer', () => {
  const make = (n: number, o: any) => {
    const e = engineOf('dash');
    return { e, s: e.setup(n, cleanOptions(e, o), seeded(5), 1000) };
  };
  const none: DashGear = { up: {}, shields: 0, set: 0 };
  const PLANS: (DashAction | null)[][] = [
    [null], ['left'], ['right'], ['jump'], ['roll'], ['left', 'left'], ['right', 'right'], ['left', 'jump'], ['right', 'jump'], ['left', 'roll'], ['right', 'roll'],
    ['left', 'left', 'jump'], ['right', 'right', 'jump'], ['left', 'left', 'roll'], ['right', 'right', 'roll'], ['jump', 'roll'],
  ];
  /** Probiert ein paar Zugfolgen durch und nimmt die, mit der es am längsten gut geht */
  const think = (r: DashRun): DashAction | null => {
    let top = -1;
    let first: DashAction | null = null;
    for (const plan of PLANS) for (const wait of plan.length > 1 ? [8, 18, 32, 45] : [1]) {
      const c: DashRun = structuredClone({ ...r, coins: [], events: [] });
      let k = 0;
      for (; !c.over && k < 110; k++) stepDash(c, k % wait === 0 ? (plan[k / wait] ?? null) : null);
      const v = (c.over ? k - (plan[0] ? 14 : 0) : 200) - plan.filter(Boolean).length - (c.chase && !r.chase ? 60 : 0);
      if (v > top) {
        top = v;
        first = plan[0];
      }
    }
    return first;
  };
  /** Läuft bis zum Ende oder so viele Meter; ohne Denken einfach geradeaus */
  const run = (r: DashRun, meters = 1e9, clever = false) => {
    let keys = '';
    let noted = 0;
    while (!r.over && r.dist < meters) {
      const a = clever && r.t % 6 === 0 ? think(r) : null;
      stepDash(r, a);
      if (!a) continue;
      keys += dashKey(r.t - noted, a);
      noted = r.t;
    }
    return r.t > noted ? keys + dashKey(r.t - noted, null) : keys;
  };

  it('baut Strecken, die auf jeder Stufe zu schaffen sind, und rechnet sie gleich nach', () => {
    for (const [level, seed] of [['easy', 3], ['medium', 11], ['hard', 8]] as const) {
      const r = newDashRun(none, seed, level);
      const keys = run(r, 1200, true);
      expect(r.over).toBe('');
      expect(r.stats.coins).toBeGreaterThan(40);
      const again = newDashRun(none, seed, level);
      expect(replayDash(again, keys)).toBe(true);
      expect({ ...again, events: [] }).toEqual({ ...r, events: [] });
      expect(replayDash(newDashRun(none, seed, level), keys + dashKey(5, null))).toBe(true);
    }
  }, 60_000);

  const bare = (objects: any[], gear = none) => Object.assign(newDashRun(gear, 1, 'medium'), { objects: objects.map((o, id) => ({ id, len: 0.5, lane: 1, ...o })), coins: [], items: [], next: 1e9 }) as DashRun;
  const go = (r: DashRun, at: number, a: DashAction | null, until: number) => {
    let used = false;
    while (!r.over && r.dist < until) {
      const now = !used && r.dist >= at;
      stepDash(r, now ? a : null);
      used ||= now;
    }
    return r;
  };
  it('unterscheidet springen, rutschen, ausweichen und Dächer', () => {
    expect(go(bare([{ k: 'low', z: 20 }]), 0, null, 30).over).toBe('crash');
    expect(go(bare([{ k: 'low', z: 20 }]), 17.5, 'jump', 30).over).toBe('');
    expect(go(bare([{ k: 'high', z: 20 }]), 17.5, 'jump', 30).over).toBe('crash');
    expect(go(bare([{ k: 'high', z: 20 }]), 17.5, 'roll', 30).over).toBe('');
    expect(go(bare([{ k: 'wall', z: 20 }]), 17.5, 'jump', 30).over).toBe('crash');
    expect(go(bare([{ k: 'wall', z: 20 }]), 15, 'left', 30).over).toBe('');
    const ramp = go(bare([{ k: 'ramp', z: 20, len: 17 }]), 0, null, 33);
    expect(ramp).toMatchObject({ over: '', y: 2.4, onRoof: true });
    expect(go(ramp, 0, null, 50).y).toBe(0);
    // Ein Entgegenkommender ist früher da
    expect(go(bare([{ k: 'mover', z: 60, len: 12 }]), 0, null, 99).dist).toBeCloseTo(60, 0);
  });
  it('lässt einmal anstoßen, beim zweiten Mal ist Schluss', () => {
    const truck = { k: 'truck', z: 10, len: 60, lane: 0 };
    const r = go(bare([truck]), 20, 'left', 25);
    expect(r).toMatchObject({ over: '', lane: 1 });
    expect(r.chase).toBeGreaterThan(0);
    expect(go(r, 0, 'left', 40).over).toBe('caught');
  });
  it('rettet mit Schutzfeld und fliegt mit dem Raketenrucksack darüber', () => {
    const wall = [{ k: 'wall', z: 40 }, { k: 'wall', z: 41, lane: 2 }];
    const r = go(bare(wall, { ...none, shields: 1 }), 30, 'shield', 60);
    expect(r).toMatchObject({ over: '', used: 1, shields: 0 });
    expect(go(bare([{ k: 'wall', z: 40 }], { ...none, up: { start: 6 } }), 0, null, 60).over).toBe('');
    // Gesammelt wird jede Münze nur einmal
    const c = bare([]);
    c.coins = [{ id: 1, lane: 1, z: 10, y: 0 }, { id: 2, lane: 0, z: 10, y: 0 }];
    c.items = [{ id: 3, k: 'magnet', lane: 1, z: 15, y: 0 }];
    expect(go(c, 0, null, 30).stats).toMatchObject({ coins: 1, power: 1 });
  });

  it('kauft nur, was geht', () => {
    const save = { ...newDashSave(), coins: 100_000 };
    for (const bad of [['up', '__proto__'], ['skin', 'x'], ['wear', 'gold'], ['skin', 'volt'], ['x'], null, 'up']) expect(dashBuy(save, bad as any)).toBe(false);
    for (let i = 0; i < DASH_COSTS.length; i++) expect(dashBuy(save, ['up', 'jet'])).toBe(true);
    expect(dashBuy(save, ['up', 'jet'])).toBe(false);
    expect(dashBuy(save, ['skin', 'gold'])).toBe(true);
    expect(save).toMatchObject({ skin: 'gold', n: 7, coins: 100_000 - DASH_COSTS.reduce((a, b) => a + b, 0) - 18_000 });
    save.coins = 0;
    expect(dashBuy(save, ['shield'])).toBe(false);
  });
  it('zählt Aufgaben und erhöht danach den Punktefaktor', () => {
    const save = newDashSave();
    const r = newDashRun(none, 1, 'easy');
    r.dist = 700;
    Object.assign(r.stats, { coins: 150, jumps: 10 });
    expect(dashFinish(save, r).up).toBe(false);
    expect(save).toMatchObject({ done: [150, 10, 600], set: 0 });
    r.dist = 5;
    r.stats.jumps = 20;
    expect(dashFinish(save, r).up).toBe(true);
    expect(save).toMatchObject({ done: [0, 0, 0], set: 1, runs: 2, coins: 300 });
    expect(newDashRun(save, 1, 'easy').multi).toBe(2);
  });

  it('spielt Läufe auf dem Server nach, zeigt Geister und wertet den besten Lauf', () => {
    const { e, s } = make(2, { end: 'r1' });
    const post = (seat: number, m: any) => e.move(s, seat, JSON.parse(JSON.stringify(m)), seeded(1), 1000);
    const keys = run(newDashRun(none, dashSeed(s.seed, 0), s.level), 300, true);
    for (const bad of ['', 'ab', '000', keys + dashKey(4000, null).repeat(40), 5]) expect(() => post(0, { t: 'run', n: 0, keys: bad })).toThrow();
    expect(() => post(0, { t: 'run', n: 3, keys })).toThrow('another window');
    post(0, { t: 'run', n: 0, keys });
    expect(s.seats[0]).toMatchObject({ done: true, save: { runs: 1 } });
    expect(s.seats[0].save.far).toBe(300);
    expect(e.view(s, 1).ghosts).toMatchObject([{ seat: 0, run: 0, keys }]);
    expect(e.view(s, 0).ghosts).toEqual([]);
    expect(JSON.stringify(e.view(s, 1).seats)).not.toContain('coins');
    post(1, { t: 'run', n: 0, keys: run(newDashRun(none, dashSeed(s.seed, 0), s.level)) });
    expect(s.ghosts).toEqual([]);
    expect(e.result(s)).toMatchObject({ winners: [0], reason: 'The best run wins' });
  });
});
