// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Backgammon: Würfel müssen so weit wie möglich genutzt werden, Bar, Abtragen,
// Gammon/Backgammon. Ohne Verdopplungswürfel.
import { DICE_OPTION, fail, GameEngine, index, log, LogEntry, pick, range, Rng, rollDice } from '../types';

// points[i] > 0: Steine von Platz 0 (zieht 23 -> 0), < 0: Platz 1 (zieht 0 -> 23)
interface Board {
  points: number[];
  bar: [number, number];
  off: [number, number];
}
export interface BackgammonState extends Board {
  /** eigene Würfel: Ergebnisse werden eingegeben */
  own?: boolean;
  /** wartet auf den Wurf (nur mit eigenen Würfeln) */
  wait?: boolean;
  turn: 0 | 1;
  dice: [number, number];
  left: number[];
  last: { from: number; to: number }[];
  over: { winners: number[]; reason: string } | null;
  log: LogEntry[];
}
export interface Step {
  /** Startpunkt 0–23, 24 = Bar */
  from: number;
  die: number;
  /** Ziel 0–23, 25 = abgetragen */
  to: number;
}
const BAR = 24;
const OFF = 25;
const mine = (b: Board, seat: number, i: number) => Math.max(0, seat === 0 ? b.points[i] : -b.points[i]);
/** Entfernung bis zum Ziel (1–24) */
const dist = (seat: number, i: number) => (seat === 0 ? i + 1 : 24 - i);
const pointAt = (seat: number, d: number) => (seat === 0 ? d - 1 : 24 - d);

function singleSteps(b: Board, seat: number, die: number): Step[] {
  const open = (to: number) => mine(b, 1 - seat, to) < 2;
  if (b.bar[seat] > 0) {
    const to = pointAt(seat, 25 - die);
    return open(to) ? [{ from: BAR, die, to }] : [];
  }
  const own = range(24).filter((i) => mine(b, seat, i) > 0);
  const far = Math.max(...own.map((i) => dist(seat, i)));
  const out: Step[] = [];
  for (const from of own) {
    const d = dist(seat, from) - die;
    if (d > 0) {
      const to = pointAt(seat, d);
      if (open(to)) out.push({ from, die, to });
    } else if (far <= 6 && (d === 0 || dist(seat, from) === far)) out.push({ from, die, to: OFF });
  }
  return out;
}
function apply(b: Board, seat: number, m: Step): Board {
  const sign = seat === 0 ? 1 : -1;
  const n: Board = { points: [...b.points], bar: [...b.bar], off: [...b.off] };
  if (m.from === BAR) n.bar[seat]--;
  else n.points[m.from] -= sign;
  if (m.to === OFF) n.off[seat]++;
  else {
    if (n.points[m.to] === -sign) {
      n.points[m.to] = 0;
      n.bar[1 - seat]++;
    }
    n.points[m.to] += sign;
  }
  return n;
}
function maxUse(b: Board, seat: number, dice: number[], memo: Map<string, number>): number {
  if (!dice.length) return 0;
  const key = b.points.join() + '|' + b.bar.join() + '|' + dice.join();
  const known = memo.get(key);
  if (known !== undefined) return known;
  let top = 0;
  for (const die of new Set(dice)) {
    const rest = without(dice, die);
    for (const m of singleSteps(b, seat, die)) {
      top = Math.max(top, 1 + maxUse(apply(b, seat, m), seat, rest, memo));
      if (top === dice.length) break;
    }
  }
  memo.set(key, top);
  return top;
}
const without = (dice: number[], die: number) => {
  const r = [...dice];
  r.splice(r.indexOf(die), 1);
  return r;
};
export function backgammonSteps(b: Board, seat: number, dice: number[]): Step[] {
  const memo = new Map<string, number>();
  const top = maxUse(b, seat, dice, memo);
  if (!top) return [];
  const all = [...new Set(dice)].flatMap((die) =>
    singleSteps(b, seat, die).filter((m) => 1 + maxUse(apply(b, seat, m), seat, without(dice, die), memo) === top),
  );
  // Nur ein Würfel nutzbar: der höhere, wenn möglich
  if (top === 1 && dice.length === 2) {
    const high = Math.max(...all.map((m) => m.die));
    return all.filter((m) => m.die === high);
  }
  return all;
}

/** Mit eigenen Würfeln wartet das Spiel vor jedem Wurf. */
function nextRoll(s: BackgammonState, rng: Rng) {
  if (!s.own) return roll(s, rng);
  s.left = [];
  s.wait = true;
}
function roll(s: BackgammonState, rng: Rng, given?: unknown) {
  for (let i = 0; i < 200; i++) {
    const [a, b] = rollDice(2, rng, s.own, given);
    s.wait = false;
    s.dice = [a, b];
    s.left = a === b ? [a, a, a, a] : [a, b];
    if (backgammonSteps(s, s.turn, s.left).length) {
      log(s, s.turn, 'rolls {{a}} and {{b}}', { a, b });
      return;
    }
    log(s, s.turn, 'rolls {{a}} and {{b}} and cannot move', { a, b });
    s.turn = (1 - s.turn) as 0 | 1;
    if (s.own) return nextRoll(s, rng);
  }
}

function evaluate(b: Board, seat: number): number {
  const pips = (p: number) => range(24).reduce((n, i) => n + mine(b, p, i) * dist(p, i), b.bar[p] * 25);
  let v = pips(1 - seat) - pips(seat) + b.off[seat] * 3;
  for (const i of range(24)) {
    const n = mine(b, seat, i);
    if (n === 1) {
      const hitters = range(24).filter((j) => mine(b, 1 - seat, j) && dist(1 - seat, j) > dist(1 - seat, i) && dist(1 - seat, j) - dist(1 - seat, i) <= 6).length;
      v -= hitters * (25 - dist(seat, i)) * 0.25;
    }
    if (n >= 2) v += dist(seat, i) <= 7 ? 3 : 1;
  }
  return v;
}

export const backgammon: GameEngine<BackgammonState> = {
  id: 'backgammon',
  min: 2,
  max: 2,
  local: 'open',
  bots: true,
  options: { dice: DICE_OPTION },
  setup(_n, o, rng) {
    const points = Array(24).fill(0);
    for (const [i, n] of [[23, 2], [12, 5], [7, 3], [5, 5]]) {
      points[i] += n;
      points[23 - i] -= n;
    }
    let a = 0;
    let b = 0;
    while (a === b) {
      a = rng.int(6) + 1;
      b = rng.int(6) + 1;
    }
    const s: BackgammonState = {
      own: o.dice === 'own', points, bar: [0, 0], off: [0, 0], turn: a > b ? 0 : 1, dice: [a, b], left: [a, b],
      last: [], over: null, log: [],
    };
    log(s, s.turn, 'has the higher roll and starts');
    if (s.own) nextRoll(s, rng);
    return s;
  },
  active: (s) => (s.over ? [] : [s.turn]),
  move(s, seat, m, rng) {
    if (s.wait) {
      if (m?.t !== 'roll') fail('Roll the dice first');
      s.last = [];
      return roll(s, rng, m.dice);
    }
    const from = index(m?.from, 25);
    const found = backgammonSteps(s, seat, s.left).find((x) => x.from === from && x.die === m.die);
    if (!found) fail();
    if (s.left.length === (s.dice[0] === s.dice[1] ? 4 : 2)) s.last = [];
    const hit = found!.to !== OFF && mine(s, 1 - seat, found!.to) === 1;
    Object.assign(s, apply(s, seat, found!));
    s.left = without(s.left, found!.die);
    s.last.push({ from: found!.from, to: found!.to });
    if (hit) log(s, seat, 'hits a checker');
    if (s.off[seat] === 15) {
      const loser = 1 - seat;
      const home = range(24).some((i) => mine(s, loser, i) && dist(seat, i) <= 6) || s.bar[loser] > 0;
      s.over = {
        winners: [seat],
        reason: s.off[loser] > 0 ? 'All checkers borne off' : home ? 'Backgammon (counts three times)' : 'Gammon (counts twice)',
      };
      return;
    }
    if (!backgammonSteps(s, seat, s.left).length) {
      s.turn = (1 - seat) as 0 | 1;
      nextRoll(s, rng);
    }
  },
  view: (s, seat) => ({
    points: s.points, bar: s.bar, off: s.off, turn: s.turn, dice: s.dice, left: s.left, wait: !!s.wait, last: s.last, log: s.log,
    legal: !s.over && seat === s.turn ? backgammonSteps(s, s.turn, s.left) : [],
  }),
  result: (s) => s.over,
  auto(s, seat, rng) {
    if (s.wait) return { t: 'roll' };
    const opts = backgammonSteps(s, seat, s.left).map((m) => ({ m, v: evaluate(apply(s, seat, m), seat) }));
    const top = Math.max(...opts.map((o) => o.v));
    const { from, die } = pick(opts.filter((o) => o.v === top), rng).m;
    return { from, die };
  },
};
