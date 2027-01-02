// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Gipfelsturm": Eigene Figuren durch die Sperren zum Gipfel bringen. Eigenes Spielbrett.
import { best, DICE_OPTION, fail, GameEngine, index, log, LogEntry, pick, range, rollDice } from '../types';

// o = Feld, B = Feld mit Sperrstein, G = Ziel. Waagerecht/senkrecht benachbarte Felder sind verbunden.
const MAP = [
  '.......G.......',
  '.......B.......',
  '....oooBooo....',
  '....o.....o....',
  '..oooooBooooo..',
  '..o...o.o...o..',
  '..ooBoo.ooBoo..',
  '....o.....o....',
  '.ooBoooBoooBoo.',
  '.o...o...o...o.',
  'ooBoooo.ooooBoo',
  'o...o.....o...o',
  'ooooooooooooooo',
];
const PAWNS = 5;
export const FIELDS = MAP.flatMap((row, y) => [...row].map((c, x) => ({ x, y, c })).filter((f) => f.c !== '.'));
const idx = new Map(FIELDS.map((f, i) => [f.x + ',' + f.y, i]));
export const LINKS = FIELDS.map((f) =>
  [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => idx.get(f.x + dx + ',' + (f.y + dy)))
    .filter((i): i is number => i !== undefined),
);
const GOAL = FIELDS.findIndex((f) => f.c === 'G');
const BOTTOM = MAP.length - 1;
const ENTRY = [1, 5, 9, 13].map((x) => idx.get(x + ',' + BOTTOM)!);
const DIST = (() => {
  const d = Array(FIELDS.length).fill(-1);
  d[GOAL] = 0;
  const q = [GOAL];
  for (const i of q) for (const j of LINKS[i]) if (d[j] < 0) (d[j] = d[i] + 1), q.push(j);
  return d as number[];
})();

export interface BarricadeState {
  /** eigene Würfel: Ergebnisse werden eingegeben */
  own?: boolean;
  /** Feld je Figur, -1 = im Lager */
  pawns: number[][];
  /** So viele eigene Figuren müssen auf den Gipfel (fehlt in alten Spielständen: 1) */
  need?: number;
  start: number[];
  barriers: number[];
  turn: number;
  die: number | null;
  shown: { seat: number; die: number } | null;
  /** Sperrstein geschlagen: neu setzen */
  place: boolean;
  last: { seat: number; from: number; to: number } | null;
  over: { winners: number[]; reason: string } | null;
  log: LogEntry[];
}

const atGoal = (s: BarricadeState, seat: number) => s.pawns[seat].filter((p) => p === GOAL).length;

/** Erreichbare Felder mit genau n Schritten, ohne ein Feld zweimal zu betreten. */
function reach(s: BarricadeState, seat: number, from: number, n: number): number[] {
  const out = new Set<number>();
  const walk = (at: number, left: number, path: number[]) => {
    if (!left) {
      if (at === GOAL || !s.pawns[seat].includes(at)) out.add(at);
      return;
    }
    if (s.barriers.includes(at)) return;
    for (const j of LINKS[at]) if (!path.includes(j)) walk(j, left - 1, [...path, j]);
  };
  if (from < 0) walk(s.start[seat], n - 1, [s.start[seat]]);
  else walk(from, n, [from]);
  return [...out];
}
function moves(s: BarricadeState, seat: number, die: number) {
  const seen = new Set<number>();
  return range(PAWNS).flatMap((pawn) => {
    const from = s.pawns[seat][pawn];
    if (from === GOAL || (from < 0 && seen.has(-1))) return [];
    seen.add(from);
    return reach(s, seat, from, die).map((to) => ({ pawn, to }));
  });
}
const placeable = (s: BarricadeState) =>
  range(FIELDS.length).filter(
    (i) => i !== GOAL && FIELDS[i].y !== BOTTOM && !s.barriers.includes(i) && !s.pawns.some((p) => p.includes(i)),
  );
const advance = (s: BarricadeState) => {
  s.turn = (s.turn + 1) % s.pawns.length;
  s.die = null;
  s.place = false;
};

export const barricade: GameEngine<BarricadeState> = {
  id: 'barricade',
  min: 2,
  max: 4,
  local: 'open',
  bots: true,
  options: { pawns: [1, 2, 3, 5], dice: DICE_OPTION },
  setup(n, o, rng) {
    const s: BarricadeState = {
      own: o.dice === 'own',
      pawns: range(n).map(() => Array(PAWNS).fill(-1)), need: Number(o.pawns),
      start: (n === 2 ? [0, 3] : range(n)).map((i) => ENTRY[i]),
      barriers: range(FIELDS.length).filter((i) => FIELDS[i].c === 'B'),
      turn: rng.int(n), die: null, shown: null, place: false, last: null, over: null, log: [],
    };
    log(s, s.turn, 'starts');
    return s;
  },
  active: (s) => (s.over ? [] : [s.turn]),
  move(s, seat, m, rng) {
    if (s.place) {
      const to = index(m?.place, FIELDS.length);
      if (!placeable(s).includes(to)) fail('A barrier cannot be placed here');
      s.barriers.push(to);
      advance(s);
      return;
    }
    if (s.die === null) {
      if (m?.t !== 'roll') fail('Roll the dice first');
      const [die] = rollDice(1, rng, s.own, m.dice);
      s.shown = { seat, die };
      if (moves(s, seat, die).length) s.die = die;
      else {
        log(s, seat, 'rolls {{n}} and cannot move', { n: die });
        advance(s);
      }
      return;
    }
    const pawn = index(m?.pawn, PAWNS);
    const to = index(m?.to, FIELDS.length);
    if (!moves(s, seat, s.die).some((x) => s.pawns[seat][x.pawn] === s.pawns[seat][pawn] && x.to === to)) fail();
    s.last = { seat, from: s.pawns[seat][pawn], to };
    s.pawns.forEach((ps, other) =>
      ps.forEach((p, j) => {
        if (other !== seat && p === to && to !== GOAL) {
          ps[j] = -1;
          log(s, seat, 'sends a pawn of {{other}} home', { other });
        }
      }),
    );
    s.pawns[seat][pawn] = to;
    if (to === GOAL) {
      const need = s.need ?? 1;
      const n = atGoal(s, seat);
      if (n >= need) {
        s.over = { winners: [seat], reason: need > 1 ? 'All needed pawns are on the summit' : 'Reached the summit' };
      } else {
        log(s, seat, 'has {{n}} of {{m}} pawns on the summit', { n, m: need });
        advance(s);
      }
      return;
    }
    if (s.barriers.includes(to)) {
      s.barriers = s.barriers.filter((b) => b !== to);
      s.place = true;
      log(s, seat, 'captures a barrier');
      return;
    }
    advance(s);
  },
  view: (s, seat) => ({
    fields: FIELDS.map((f) => [f.x, f.y]), links: LINKS, goal: GOAL, start: s.start,
    pawns: s.pawns, need: s.need ?? 1, top: s.pawns.map((_, p) => atGoal(s, p)), barriers: s.barriers, turn: s.turn, die: s.die, shown: s.shown, place: s.place,
    last: s.last, log: s.log,
    legal: !s.over && seat === s.turn && s.die !== null && !s.place ? moves(s, s.turn, s.die) : [],
    placeable: !s.over && seat === s.turn && s.place ? placeable(s) : [],
  }),
  result: (s) => (s.over && (s.need ?? 1) > 1 ? { ...s.over, scores: s.pawns.map((_, p) => atGoal(s, p)) } : s.over),
  auto(s, seat, rng) {
    if (s.place) {
      // Vor die am weitesten gekommene gegnerische Figur
      const foes = s.pawns.flatMap((p, o) => (o === seat ? [] : p.filter((x) => x >= 0 && x !== GOAL)));
      const front = foes.sort((a, b) => DIST[a] - DIST[b])[0];
      const opts = placeable(s);
      if (front === undefined) return { place: pick(opts, rng) };
      const v = opts.map((i) => {
        const ahead = DIST[front] - DIST[i];
        return ahead > 0 && Math.abs(FIELDS[i].x - FIELDS[front].x) + Math.abs(FIELDS[i].y - FIELDS[front].y) === ahead ? 20 - ahead : 0;
      });
      return { place: opts[pick(best(v), rng)] };
    }
    if (s.die === null) return { t: 'roll' };
    const opts = moves(s, seat, s.die);
    const v = opts.map(({ pawn, to }) => {
      const from = s.pawns[seat][pawn];
      const hit = s.pawns.some((p, o) => o !== seat && p.includes(to));
      return (to === GOAL ? 1000 : 0) + (hit ? 8 : 0) + (s.barriers.includes(to) ? 6 : 0) +
        (from < 0 ? 1 : DIST[from] - DIST[to]) + (30 - DIST[to]) * 0.1;
    });
    return opts[pick(best(v), rng)];
  },
};
