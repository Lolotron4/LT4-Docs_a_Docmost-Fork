// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Schiffe versenken: 10×10, Schiffe berühren sich nicht.
import { fail, GameEngine, index, log, LogEntry, pick, range, Rng } from '../types';

const N = 10;
const FLEETS: Record<string, number[]> = {
  normal: [5, 4, 3, 3, 2],
  large: [5, 4, 4, 3, 3, 3, 2, 2, 2, 2],
};
interface Ship {
  cells: number[];
}
export interface BattleshipState {
  fleet: number[];
  again: boolean;
  ships: (Ship[] | null)[];
  /** Schüsse AUF das Feld von Platz i */
  shots: number[][];
  turn: 0 | 1;
  last: number | null;
  over: { winners: number[]; reason: string } | null;
  log: LogEntry[];
}
const around = (i: number) => {
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const x = (i % N) + dx;
      const y = Math.floor(i / N) + dy;
      if (x >= 0 && y >= 0 && x < N && y < N) out.push(y * N + x);
    }
  return out;
};
function cellsOf(x: number, y: number, len: number, down: boolean): number[] | null {
  if (x < 0 || y < 0 || (down ? y + len : y + 1) > N || (down ? x + 1 : x + len) > N) return null;
  return range(len).map((k) => (down ? (y + k) * N + x : y * N + x + k));
}
export function randomFleet(fleet: number[], rng: Rng): { x: number; y: number; down: boolean }[] {
  for (;;) {
    const blocked = new Set<number>();
    const out: { x: number; y: number; down: boolean }[] = [];
    for (const len of fleet) {
      let ok = false;
      for (let k = 0; k < 200 && !ok; k++) {
        const p = { x: rng.int(N), y: rng.int(N), down: rng.int(2) === 1 };
        const cells = cellsOf(p.x, p.y, len, p.down);
        if (!cells || cells.some((c) => blocked.has(c))) continue;
        cells.flatMap(around).forEach((c) => blocked.add(c));
        out.push(p);
        ok = true;
      }
      if (!ok) break;
    }
    if (out.length === fleet.length) return out;
  }
}
const sunk = (ship: Ship, shots: number[]) => ship.cells.every((c) => shots.includes(c));

export const battleship: GameEngine<BattleshipState> = {
  id: 'battleship',
  min: 2,
  max: 2,
  local: 'hidden',
  bots: true,
  options: { fleet: ['normal', 'large'], again: [true, false] },
  setup: (_n, o, rng) => ({
    fleet: FLEETS[String(o.fleet)], again: o.again === true, ships: [null, null], shots: [[], []],
    turn: rng.int(2) as 0 | 1, last: null, over: null, log: [],
  }),
  active: (s) => (s.over ? [] : s.ships.includes(null) ? [0, 1].filter((i) => !s.ships[i]) : [s.turn]),
  move(s, seat, m) {
    if (!s.ships[seat]) {
      const list = Array.isArray(m?.ships) ? m.ships : [];
      if (list.length !== s.fleet.length) fail('Place all ships first');
      const blocked = new Set<number>();
      const ships = s.fleet.map((len, i) => {
        const p = list[i];
        const cells = cellsOf(index(p?.x, N), index(p?.y, N), len, p?.down === true);
        if (!cells || cells.some((c) => blocked.has(c))) fail('Ships must not touch or leave the board');
        cells!.flatMap(around).forEach((c) => blocked.add(c));
        return { cells: cells! };
      });
      s.ships[seat] = ships;
      log(s, seat, 'has placed the ships');
      return;
    }
    const cell = index(m?.shot, N * N);
    const foe = 1 - seat;
    if (s.shots[foe].includes(cell)) fail('You already fired there');
    s.shots[foe].push(cell);
    s.last = cell;
    const ship = s.ships[foe]!.find((x) => x.cells.includes(cell));
    const name = 'ABCDEFGHIJ'[cell % N] + (Math.floor(cell / N) + 1);
    if (!ship) log(s, seat, '{{field}}: water', { field: name });
    else if (sunk(ship, s.shots[foe])) {
      log(s, seat, '{{field}}: sunk!', { field: name });
      // Rand ist sicher Wasser
      for (const c of new Set(ship.cells.flatMap(around))) if (!s.shots[foe].includes(c)) s.shots[foe].push(c);
      if (s.ships[foe]!.every((x) => sunk(x, s.shots[foe]))) {
        s.over = { winners: [seat], reason: 'The whole fleet is sunk' };
        return;
      }
    } else log(s, seat, '{{field}}: hit', { field: name });
    if (!ship || !s.again) s.turn = foe as 0 | 1;
  },
  view: (s, seat) => {
    const board = (p: number, open: boolean) => {
      const ships = s.ships[p] ?? [];
      return {
        ready: !!s.ships[p],
        ships: ships.filter((x) => open || s.over || sunk(x, s.shots[p])).map((x) => x.cells),
        hits: s.shots[p].filter((c) => ships.some((x) => x.cells.includes(c))),
        misses: s.shots[p].filter((c) => !ships.some((x) => x.cells.includes(c))),
      };
    };
    return {
      fleet: s.fleet, turn: s.turn, last: s.last, placing: s.ships.includes(null), log: s.log,
      boards: [0, 1].map((p) => board(p, p === seat)),
    };
  },
  result: (s) => s.over,
  auto(s, seat, rng) {
    if (!s.ships[seat]) return { ships: randomFleet(s.fleet, rng) };
    const foe = 1 - seat;
    const shots = s.shots[foe];
    const free = range(N * N).filter((c) => !shots.includes(c));
    const open = s.ships[foe]!.filter((x) => !sunk(x, shots)).flatMap((x) => x.cells.filter((c) => shots.includes(c)));
    if (open.length) {
      // getroffenes Schiff weiter beschießen (nutzt nur sichtbare Treffer)
      const step = (a: number, b: number) => Math.abs((a % N) - (b % N)) + Math.abs(Math.floor(a / N) - Math.floor(b / N));
      const near = free.filter((c) => open.some((h) => step(c, h) === 1));
      const inLine = near.filter((c) => open.some((h) => step(c, h) === 1 && open.includes(2 * h - c)));
      const list = inLine.length ? inLine : near;
      if (list.length) return { shot: pick(list, rng) };
    }
    const parity = free.filter((c) => ((c % N) + Math.floor(c / N)) % 2 === 0);
    return { shot: pick(parity.length ? parity : free, rng) };
  },
};
