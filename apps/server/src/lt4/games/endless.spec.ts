// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import {
  BRICKS_BALL_POINTS, BRICKS_LEVELS, bricksInput, CRATE_LEVELS, CRATE_TURN, crateLevel, crateSolved, DEFENSE_LIVES, newBricksRun, newDefenseRun, playDefenseWave, replayBricks, runCrates,
  solveWater, stepBricks,
} from '@docmost/editor-ext';
import { CRATE_SOLUTIONS } from './crate-solutions';
import { EndlessState } from './endless';
import { MINE } from './engines/mines';
import { subnetSolution } from './engines/subnets';
import { cleanOptions, engineOf, GAMES } from './registry';
import { GameEngine, range } from './types';
import { moveWithUndo, undoMove } from './undo';
import { seeded } from './undo-random';

const KEY: Record<string, string> = {
  water: 'count', crates: 'count', codebreaker: 'rounds', cipher: 'rounds', subnets: 'count', bubbles: 'fields', cables: 'series', mines: 'series', sudoku: 'series', solitaire: 'series',
};
const json = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const start = (id: string, n = 1, o: object = {}, seed = 'a') => {
  const e = engineOf(id);
  return { e, s: json(e.setup(n, cleanOptions(e, { [KEY[id]]: 0, ...o }), seeded(seed), 0)) as EndlessState };
};
const turned = (steps: string, turn: number) => {
  const swap = (s: string, a: string) => [...s].map((c) => (a.includes(c) ? a[a.indexOf(c) ^ 1] : c)).join('');
  let out = turn & 1 ? swap(steps, 'lr') : steps;
  if (turn & 2) out = swap(out, 'ud');
  if (turn & 4) out = swap(out, 'lurd');
  return out;
};
/** Züge, die eine Stufe lösen */
const SOLVE: Record<string, (g: any) => any[]> = {
  water: (g) => [{ t: 'steps', at: 0, steps: solveWater(g.levels[0]) }],
  crates: (g) => [{ t: 'steps', at: 0, steps: turned(CRATE_SOLUTIONS[g.pack][g.levels[0] % CRATE_TURN], Math.floor(g.levels[0] / CRATE_TURN)) }],
  codebreaker: (g) => [{ c: g.codes[0] }],
  cipher: (g) => range(g.puzzles[0].letters.length).filter((i) => !g.puzzles[0].given.includes(i + 1)).map((i) => ({ t: 'guess', at: 0, n: i + 1, c: g.puzzles[0].letters[i] })),
  subnets: (g) => [{ t: 'check', at: 0, a: subnetSolution(g.tasks[0]) }],
  mines: (g) => g.numbers.flatMap((v: number, i: number) => (v === MINE ? [] : [{ t: 'open', i }])),
  sudoku: (g) => g.solution.flatMap((v: number, i: number) => (g.puzzle[i] ? [] : [{ i, v }])),
};
function solve(e: GameEngine, s: EndlessState, id: string, seat: number, now = 1000) {
  const b = s.boards[s.coop ? 0 : seat];
  const lv = b.at;
  for (const m of SOLVE[id](b.game)) {
    // Beim Aufdecken öffnen sich auch Nachbarn
    if (b.at !== lv || (id === 'mines' && (b.game as any).fields[0].shown[m.i] >= 0)) continue;
    e.move(s, seat, { ...m, lv }, seeded(`r${lv}`), now);
  }
  expect(b.at).toBe(lv + 1);
}

describe('Endlos-Modus: Rätsel', () => {
  for (const id of Object.keys(SOLVE)) {
    it(`${id}: nach jeder gelösten Stufe kommt die nächste, für alle dieselbe`, () => {
      const { e, s } = start(id, 2, id === 'sudoku' ? { size: 6 } : {});
      if (['cipher', 'subnets'].includes(id)) for (const i of [0, 1]) e.move(s, i, { t: 'start', lv: 0 }, seeded(''), 0);
      const seen: string[] = [];
      const shape = (g: any) => JSON.stringify(g.levels ?? g.codes ?? g.puzzles ?? g.tasks ?? g.numbers ?? g.puzzle);
      for (let k = 0; k < 15; k++) {
        seen.push(shape(s.boards[0].game));
        solve(e, s, id, 0);
      }
      expect(s.boards[0]).toMatchObject({ at: 15, solved: 15 });
      expect(new Set(seen).size).toBeGreaterThan(10);
      expect(seen.every((x, i) => !i || x !== seen[i - 1])).toBe(true);
      for (let k = 0; k < 15; k++) {
        expect(shape(s.boards[1].game)).toBe(seen[k]);
        solve(e, s, id, 1);
      }
      expect(s.boards[1].solved).toBe(15);
      // Nur wer aufhört, ist fertig
      expect(e.active(s)).toEqual([0, 1]);
      e.move(s, 1, e.auto(s, 1, seeded('')), seeded(''), 0);
      expect(e.result(s)).toBeNull();
      solve(e, s, id, 0);
      e.move(s, 0, e.auto(s, 0, seeded('')), seeded(''), 0);
      const r = e.result(s)!;
      expect(r.winners).toEqual([0]);
      expect(r.scores![0]).toBeGreaterThan(r.scores![1]);
      expect(JSON.stringify(s)).not.toMatch(/"\w*_\w*":/);
    });
  }

  it('alle zehn: überspringen zählt nicht als gelöst, ein Zug aus der vorigen Stufe wird übergangen', () => {
    for (const id of Object.keys(KEY)) {
      const { e, s } = start(id);
      e.move(s, 0, { t: 'pass', lv: 0 }, seeded('x'), 0);
      expect(s.boards[0]).toMatchObject({ at: 1, solved: 0, points: 0 });
      const before = json(s);
      e.move(s, 0, { t: 'pass', lv: 0 }, seeded('x'), 0);
      expect(s).toEqual(before);
      e.move(s, 0, { t: 'giveup' }, seeded('x'), 0);
      expect(e.active(s)).toEqual([]);
      expect(e.result(s)).toMatchObject({ winners: [], scores: [0], reason: 'Endless mode ended' });
    }
  });

  it('die gelöste Stufe bleibt bis zum ersten Zug in der nächsten stehen, Lösungen bleiben geheim', () => {
    const { e, s } = start('codebreaker', 2);
    const code = s.boards[0].game.codes[0];
    solve(e, s, 'codebreaker', 0);
    const v = e.view(s, 0);
    expect(v.endless.last).toMatchObject({ solved: true });
    expect(v.endless.last.view.codes).toEqual([code]);
    expect(v.board.codes).toEqual([null]);
    expect(JSON.stringify(e.view(s, 1))).not.toContain(JSON.stringify(code));
    expect(e.view(s, null).board).toBeNull();
    e.move(s, 0, { c: [...code].reverse(), lv: 1 }, seeded(''), 0);
    expect(e.view(s, 0).endless.last).toBeNull();
    for (const id of ['sudoku', 'mines']) {
      const x = start(id);
      const board = x.e.view(x.s, 0).board;
      expect(board.solution ?? board.answer ?? null).toBeNull();
    }
    // Startwerte verrieten die nächsten Stufen
    expect(JSON.stringify(v)).not.toContain(String(s.seeds[0]));
  });

  it('gemeinsam: ein Feld für alle, wer aufhört, hält die anderen nicht auf', () => {
    const { e, s } = start('sudoku', 3, { size: 4, mode: 'coop' });
    expect(s.boards).toHaveLength(1);
    solve(e, s, 'sudoku', 1);
    e.move(s, 0, { t: 'giveup' }, seeded(''), 0);
    solve(e, s, 'sudoku', 2);
    solve(e, s, 'sudoku', 1);
    expect(s.boards[0]).toMatchObject({ at: 3, solved: 3 });
    for (const i of [1, 2]) e.move(s, i, { t: 'giveup' }, seeded(''), 0);
    expect(e.result(s)).toMatchObject({ winners: [0, 1, 2], scores: [3, 3, 3] });
  });

  it('Kabelsalat, Minensuche und Sudoku: Zurücknehmen geht auch über eine Stufe hinweg', () => {
    for (const id of ['mines', 'sudoku', 'cables']) {
      const { e, s } = start(id);
      const before = json(s);
      moveWithUndo(e, s, 0, { t: 'pass', lv: 0 }, 5);
      const { undoLog: _, ...back } = undoMove(s) as any;
      expect(back).toEqual(before);
    }
  });

  it('Punkte: Farbcode nach Versuchen, Seifenblasen auch aus dem angefangenen Feld', () => {
    const { e, s } = start('codebreaker');
    solve(e, s, 'codebreaker', 0);
    expect(s.boards[0].points).toBeGreaterThan(1);
    const b = start('bubbles');
    b.s.boards[0].game.seats[0].run.score = 70;
    expect(b.e.view(b.s, 0).endless.seats[0].points).toBe(70);
    b.e.move(b.s, 0, { t: 'giveup' }, seeded(''), 0);
    expect(b.e.result(b.s)!.scores).toEqual([70]);
    expect(b.e.view(b.s, 0).endless.seats[0].points).toBe(70);
  });

  it('Subnetze: gezeigte Lösung zählt nicht als gelöst', () => {
    const { e, s } = start('subnets');
    e.move(s, 0, { t: 'start' }, seeded(''), 0);
    e.move(s, 0, { t: 'reveal', at: 0, lv: 0 }, seeded(''), 0);
    expect(s.boards[0]).toMatchObject({ at: 1, solved: 0 });
    // Die Uhr läuft ohne neuen Startknopf weiter
    expect(s.boards[0].game.seats[0].start).toBe(0);
  });

  it('Kistenschieber: alle gedrehten und gespiegelten Stufen sind lösbar', () => {
    for (const pack of Object.keys(CRATE_LEVELS))
      CRATE_SOLUTIONS[pack].forEach((steps, i) => range(8).forEach((turn) => {
        const f = runCrates(crateLevel(pack, i + turn * CRATE_TURN), turned(steps, turn));
        expect(f && crateSolved(f)).toBe(true);
      }));
  });

  it('ohne Endlos bleibt alles beim Alten', () => {
    for (const id of Object.keys(KEY)) {
      const e = engineOf(id);
      const s = e.setup(1, cleanOptions(e, {}), seeded('a'), 0);
      expect(s.endless).toBeUndefined();
      expect(e.view(s, 0).endless).toBeUndefined();
    }
  });
});

describe('Endlos-Modus: Runden', () => {
  const rounds = (id: string, n: number, o: object = {}) => {
    const e = engineOf(id);
    const s = e.setup(n, cleanOptions(e, { rounds: 0, ...o }), seeded('a'), 0);
    // So wie der Server: ticken, wenn die Zeit um ist
    const run = (most: number) => {
      let now = 0;
      let k = 0;
      for (; k < most && e.deadline!(s) !== null; k++) {
        now = Math.max(now, e.deadline!(s)!) + 1100;
        e.tick!(s, now, seeded(`t${k}`));
      }
      return { k, now };
    };
    return { e, s, run };
  };
  for (const id of ['snake', 'land', 'planets', 'typing']) {
    it(`${id}: läuft über die übliche Rundenzahl hinaus, bleibt aber stehen, wenn niemand mehr spielt`, () => {
      const { e, s, run } = rounds(id, 2, { minutes: 1 });
      const { now, k } = run(3000);
      expect(k).toBeLessThan(3000);
      expect(s).toMatchObject({ round: 1, over: false });
      expect(s.pause.until).toBe(0);
      expect(e.active(s)).toEqual([0, 1]);
      // Eine Person macht weiter: Die Uhr läuft wieder
      e.move(s, 0, { t: 'next' }, seeded('n'), now);
      expect(e.deadline!(s)).toBeGreaterThan(now);
      for (let r = 2; r < 9; r++) {
        for (const i of e.active(s)) e.move(s, i, { t: 'next' }, seeded('n' + i), now);
        run(3000);
      }
      expect(s.round).toBe(8);
      expect(e.result(s)).toBeNull();
      for (const i of [0, 1]) e.move(s, i, { t: 'giveup' }, seeded(''), now);
      expect(e.result(s)!.scores).toHaveLength(2);
    }, 30_000);
  }

  it('hat jemand gespielt, geht es nach der Pause von allein weiter', () => {
    const { e, s } = rounds('typing', 1);
    e.move(s, 0, { t: 'next' }, seeded(''), 0);
    e.move(s, 0, { t: 'type', from: 0, text: s.text.slice(0, 5), errors: 0, ms: 2000 }, seeded(''), s.start + 2000);
    e.tick!(s, s.start + 999_999, seeded(''));
    expect(e.deadline!(s)).toBeGreaterThan(0);
  });

  it('Galgenmännchen: Wörter gehen nie aus, Aufhören zählt den Stand', () => {
    const e = engineOf('hangman');
    const s = e.setup(2, cleanOptions(e, { source: 'list', rounds: 0 }), seeded('a'), 0);
    let last = '';
    for (let k = 0; k < 1200; k++) {
      expect(s.word).not.toBe(last);
      last = s.word;
      e.move(s, e.active(s)[0], { word: s.word }, seeded('w' + k), 0);
    }
    expect(s.round).toBe(1200);
    expect(e.leave!(s, 0, 1)).not.toBe(false);
    expect(e.result(s)).toBeNull();
    e.leave!(s, 1, 0);
    expect(e.result(s)).toMatchObject({ scores: s.score, reason: 'Endless mode ended' });
    expect(e.active(s)).toEqual([]);
  });

  it('Quizduell: Fragen beginnen von vorn, verpasste Fragen halten das Spiel an', () => {
    const e = engineOf('quizduel');
    const s = e.setup(1, cleanOptions(e, { topic: 'it', count: 0 }), seeded('a'), 0);
    e.move(s, 0, { t: 'next' }, seeded(''), 0);
    const n = s.items.length;
    for (let k = 0; k < n * 2 + 3; k++) {
      expect(s.at).toBe(k);
      const item = s.items[k % n];
      e.move(s, 0, { t: 'pick', at: k, a: item.c }, seeded(''), 0);
      expect(e.view(s, 0).item.c).toEqual(item.c);
      e.move(s, 0, { t: 'next' }, seeded('q' + k), 0);
      expect(s.items[s.at % n].q).not.toBe(item.q);
    }
    e.tick!(s, 1e6, seeded(''));
    expect(s.phase).toBe('show');
    expect(e.deadline!(s)).toBeNull();
    e.leave!(s, 0, 0);
    expect(e.result(s)!.scores![0]).toBeGreaterThan(0);
    expect(e.active(s)).toEqual([]);
  });

  it('Blackjack: wer pleite ist, bekommt neue Chips, am Ende werden sie abgezogen', () => {
    const e = engineOf('blackjack');
    const s = e.setup(2, cleanOptions(e, { chips: 200, hands: 0 }), seeded('a'), 0);
    const r = seeded('b');
    let now = 0;
    for (let k = 0; k < 4000 && s.hand < 60; k++) {
      const seat = e.active(s)[0];
      e.move(s, seat, !s.pause && !s.at ? { t: 'bet', n: s.stacks[seat] - (s.stacks[seat] % 10) } : e.auto(s, seat, r), r, now++);
    }
    expect(s.hand).toBe(60);
    expect(Math.max(...s.loans)).toBeGreaterThan(0);
    e.leave!(s, 0, 1);
    expect(e.result(s)).toBeNull();
    e.leave!(s, 1, 0);
    expect(e.result(s)!.scores!.map((x, i) => x + s.loans[i])).toEqual(s.stacks);
    expect(e.active(s)).toEqual([]);
  });

  it('ohne Endlos entscheidet beim Aufgeben weiter die übliche Regel', () => {
    for (const id of ['hangman', 'quizduel', 'blackjack']) {
      const e = engineOf(id);
      expect(e.leave!(e.setup(2, cleanOptions(e, { source: 'list' }), seeded('a'), 0), 0, 1)).toBe(false);
    }
  });
});

describe('Endlos-Modus: Geschicklichkeit', () => {
  it('Steinbrecher: kein Ende, verlorene Bälle kosten Punkte, nach der letzten Stufe geht es von vorn los', () => {
    const r = newBricksRun(5, 0, 'normal');
    r.score = 250;
    let lost = 0;
    for (let k = 0; k < 60_000 && lost < 3; k++) {
      const held = r.held;
      stepBricks(r, 0, true);
      if (r.held && !held) lost++;
    }
    expect(lost).toBe(3);
    expect(r).toMatchObject({ over: false, lives: 0 });
    r.held = false;
    r.balls = [];
    r.score = 250;
    stepBricks(r, 0, false);
    expect(r.score).toBe(250 - BRICKS_BALL_POINTS);
    for (let level = r.level; level < BRICKS_LEVELS.length + 2; level++) {
      r.held = false;
      r.cells = r.cells.map(() => 0);
      stepBricks(r, 200, false);
      expect(r).toMatchObject({ level: level + 1, over: false });
      expect(r.cells.some(Boolean)).toBe(true);
    }
    const e = engineOf('bricks');
    const s = e.setup(1, cleanOptions(e, { lives: 0 }), seeded('a'), 0);
    e.move(s, 0, { t: 'run', from: 0, keys: bricksInput(200, true) }, seeded(''), 0);
    expect(replayBricks(s.seats[0].run, bricksInput(0, false).repeat(1200))).toBe(true);
    expect(e.active(s)).toEqual([0]);
  });

  it('Hardware Defence: fällt der Server aus, kommt die Welle noch einmal und das Geld bleibt', () => {
    const e = engineOf('defense');
    const s = e.setup(1, cleanOptions(e, { waves: 0 }), seeded('a'), 0);
    const { run } = s.seats[0];
    for (let k = 0; k < 60 && !run.falls; k++) e.move(s, 0, { t: 'wave', wave: run.wave, falls: run.falls, acts: [] }, seeded(''), 0);
    expect(run).toMatchObject({ falls: 1, lives: DEFENSE_LIVES, over: false, t: -1, enemies: [] });
    // Doppelt angekommen
    expect(() => e.move(s, 0, { t: 'wave', wave: run.wave, acts: [] }, seeded(''), 0)).toThrow();
    const r = newDefenseRun(run.map, 'easy', 0);
    Object.assign(r, { wave: 80, lives: 5 });
    expect(playDefenseWave(r, [])).toBe(true);
    expect(r).toMatchObject({ over: false, wave: 80, falls: 1 });
    e.move(s, 0, { t: 'giveup' }, seeded(''), 0);
    expect(e.result(s)!.scores).toEqual([run.score]);
  });

  it('jedes Spiel mit Endlos-Modus lässt den Wert 0 zu', () => {
    const list = { ...KEY, bricks: 'lives', pinball: 'balls', snake: 'rounds', land: 'rounds', planets: 'rounds', typing: 'rounds', hangman: 'rounds', quizduel: 'count', blackjack: 'hands', defense: 'waves' };
    for (const [id, key] of Object.entries(list)) expect(GAMES.find((e) => e.id === id)!.options![key]).toContain(0);
  });
});
