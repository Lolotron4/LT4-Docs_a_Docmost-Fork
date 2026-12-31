// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Zehn Etappen": Kartensätze, Reihen und Farben sammeln, Etappe für Etappe. Eigene Etappenliste.
import { best, fail, GameEngine, index, log, LogEntry, newPause, Pause, pauseReady, pick, range, Rng, shuffle, waiting } from '../types';

// Karte = Farbe (0–3) * 13 + Zahl (1–12); 100 = Joker, 101 = Aussetzen
const JOKER = 100;
const SKIP = 101;
const num = (c: number) => c % 13;
const col = (c: number) => Math.floor(c / 13);
type Kind = 'set' | 'run' | 'color';
export interface Need {
  kind: Kind;
  n: number;
}
const need = (kind: Kind, n: number): Need => ({ kind, n });
export const STAGES: Need[][] = [
  [need('set', 3), need('set', 3)],
  [need('set', 3), need('run', 4)],
  [need('run', 7)],
  [need('set', 4), need('run', 4)],
  [need('color', 7)],
  [need('run', 8)],
  [need('set', 4), need('set', 4)],
  [need('set', 3), need('color', 4)],
  [need('run', 9)],
  [need('set', 5), need('set', 3)],
];
const SHORT = [0, 2, 4, 6, 9];
interface Meld {
  kind: Kind;
  seat: number;
  cards: number[];
  /** erste Zahl der Reihe */
  start?: number;
}
export interface StagesState {
  list: number[];
  stage: number[];
  points: number[];
  hands: number[][];
  deck: number[];
  pile: number[];
  melds: Meld[];
  laid: boolean[];
  skip: boolean[];
  turn: number;
  drawn: boolean;
  round: number;
  pause: Pause | null;
  over: boolean;
  log: LogEntry[];
}

/** Sucht in der Hand eine Auslage mit möglichst wenig Jokern (Handpositionen je Gruppe). */
export function findStage(hand: number[], needs: Need[]): number[][] | null {
  let found: { groups: number[][]; jokers: number } | null = null;
  const go = (k: number, free: number[], groups: number[][], jokers: number) => {
    if (found && jokers >= found.jokers) return;
    if (k === needs.length) {
      found = { groups, jokers };
      return;
    }
    const { kind, n } = needs[k];
    const wild = free.filter((i) => hand[i] === JOKER);
    const real = free.filter((i) => hand[i] < JOKER);
    const attempt = (chosen: number[], missing: number) => {
      if (!chosen.length || missing > wild.length) return;
      const group = [...chosen, ...wild.slice(0, missing)];
      go(k + 1, free.filter((i) => !group.includes(i)), [...groups, group], jokers + missing);
    };
    if (kind === 'run') {
      for (let start = 1; start + n - 1 <= 12; start++) {
        const chosen = range(n).map((d) => real.find((i) => num(hand[i]) === start + d)).filter((i): i is number => i !== undefined);
        attempt(chosen, n - chosen.length);
      }
    } else {
      const key = kind === 'set' ? num : col;
      for (const v of new Set(real.map((i) => key(hand[i])))) {
        const chosen = real.filter((i) => key(hand[i]) === v).slice(0, n);
        attempt(chosen, n - chosen.length);
      }
    }
  };
  go(0, range(hand.length), [], 0);
  return (found as { groups: number[][] } | null)?.groups ?? null;
}
function makeMeld(kind: Kind, seat: number, cards: number[], n: number): Meld {
  if (kind !== 'run') return { kind, seat, cards };
  const real = cards.filter((c) => c !== JOKER);
  const low = Math.min(...real.map(num));
  const high = Math.max(...real.map(num));
  const start = Math.max(1, Math.min(low, 12 - n + 1, Math.max(low, high - n + 1)));
  return { kind, seat, start, cards: range(n).map((d) => real.find((c) => num(c) === start + d) ?? JOKER) };
}
/** Wo passt die Karte an? */
function fit(m: Meld, c: number): 'lo' | 'hi' | null {
  if (c === SKIP) return null;
  if (m.kind === 'run') {
    const end = m.start! + m.cards.length - 1;
    if (c === JOKER) return end < 12 ? 'hi' : m.start! > 1 ? 'lo' : null;
    return num(c) === end + 1 && end < 12 ? 'hi' : num(c) === m.start! - 1 ? 'lo' : null;
  }
  if (c === JOKER) return 'hi';
  const real = m.cards.find((x) => x !== JOKER)!;
  return (m.kind === 'set' ? num(real) === num(c) : col(real) === col(c)) ? 'hi' : null;
}
const worth = (c: number) => (c === JOKER ? 25 : c === SKIP ? 15 : num(c) >= 10 ? 10 : 5);

function deal(s: StagesState, rng: Rng) {
  const deck = [...range(4).flatMap((c) => range(12).flatMap((v) => [c * 13 + v + 1, c * 13 + v + 1])), ...Array(8).fill(JOKER), ...Array(4).fill(SKIP)];
  s.deck = shuffle(deck, rng);
  s.hands = s.hands.map(() => s.deck.splice(0, 10));
  s.pile = [s.deck.pop()!];
  s.melds = [];
  s.laid = s.hands.map(() => false);
  s.skip = s.hands.map(() => false);
  s.turn = s.round % s.hands.length;
  s.drawn = false;
  s.pause = null;
}
const needsOf = (s: StagesState, seat: number) => STAGES[s.list[Math.min(s.stage[seat], s.list.length - 1)]];

function endRound(s: StagesState, seat: number, now: number) {
  log(s, seat, 'ends the round');
  s.hands.forEach((h, i) => {
    s.points[i] += h.reduce((a, c) => a + worth(c), 0);
    if (s.laid[i]) s.stage[i]++;
  });
  s.round++;
  if (s.stage.some((x) => x >= s.list.length)) s.over = true;
  else s.pause = newPause(s.hands.map(() => false), now);
}
function nextTurn(s: StagesState) {
  const n = s.hands.length;
  s.drawn = false;
  for (let k = 0; k <= n; k++) {
    s.turn = (s.turn + 1) % n;
    if (!s.skip[s.turn]) return;
    s.skip[s.turn] = false;
    log(s, s.turn, 'has to skip a turn');
  }
}

export const stages: GameEngine<StagesState> = {
  id: 'stages',
  min: 2,
  max: 6,
  local: 'hidden',
  bots: true,
  options: { stages: [5, 10] },
  setup(n, o, rng) {
    const s: StagesState = {
      list: Number(o.stages) === 5 ? SHORT : range(10), stage: Array(n).fill(0), points: Array(n).fill(0), hands: range(n).map(() => []),
      deck: [], pile: [], melds: [], laid: [], skip: [], turn: 0, drawn: false, round: 0, pause: null, over: false, log: [],
    };
    deal(s, rng);
    return s;
  },
  active: (s) => (s.over ? [] : s.pause ? waiting(s.pause) : [s.turn]),
  move(s, seat, m, rng, now) {
    if (s.pause) {
      if (pauseReady(s.pause, seat, m)) deal(s, rng);
      return;
    }
    const hand = s.hands[seat];
    if (!s.drawn) {
      if (m?.t !== 'draw') fail('Draw a card first');
      if (m.from === 'pile') {
        if (!s.pile.length || s.pile[s.pile.length - 1] === SKIP) fail('This card cannot be taken');
        hand.push(s.pile.pop()!);
        log(s, seat, 'takes the open card');
      } else {
        if (!s.deck.length) {
          const top = s.pile.pop()!;
          s.deck = shuffle(s.pile, rng);
          s.pile = [top];
        }
        if (s.deck.length) hand.push(s.deck.pop()!);
      }
      s.drawn = true;
      return;
    }
    if (m?.t === 'lay') {
      if (s.laid[seat]) fail('You already completed your stage in this round');
      const needs = needsOf(s, seat);
      const groups = findStage(hand, needs);
      if (!groups) fail('Your cards do not complete the stage yet');
      groups!.forEach((g, k) => s.melds.push(makeMeld(needs[k].kind, seat, g.map((i) => hand[i]), needs[k].n)));
      const used = new Set(groups!.flat());
      s.hands[seat] = hand.filter((_, i) => !used.has(i));
      s.laid[seat] = true;
      log(s, seat, 'completes stage {{n}}', { n: s.stage[seat] + 1 });
      if (!s.hands[seat].length) endRound(s, seat, now);
      return;
    }
    const i = index(m?.card, hand.length);
    if (m.t === 'hit') {
      if (!s.laid[seat]) fail('Complete your own stage first');
      const meld = s.melds[index(m.meld, s.melds.length)];
      const side = fit(meld, hand[i]);
      if (!side) fail('This card does not fit');
      const c = hand.splice(i, 1)[0];
      if (side === 'hi') meld.cards.push(c);
      else {
        meld.cards.unshift(c);
        meld.start!--;
      }
      if (!hand.length) endRound(s, seat, now);
      return;
    }
    if (m.t !== 'discard') fail();
    const c = hand[i];
    if (c === SKIP) {
      const target = s.hands.length === 2 ? 1 - seat : index(m.target, s.hands.length);
      if (target === seat) fail('Choose another person');
      s.skip[target] = true;
    }
    hand.splice(i, 1);
    s.pile.push(c);
    if (!hand.length) endRound(s, seat, now);
    else nextTurn(s);
  },
  deadline: (s) => s.pause?.until ?? null,
  tick(s, now, rng) {
    if (!s.pause || now < s.pause.until) return false;
    deal(s, rng);
    return true;
  },
  view: (s, seat) => ({
    hand: seat === null ? [] : s.hands[seat], counts: s.hands.map((h) => h.length), top: s.pile[s.pile.length - 1] ?? null, deck: s.deck.length,
    melds: s.melds, laid: s.laid, skip: s.skip, stage: s.stage, points: s.points, needs: s.stage.map((_, i) => needsOf(s, i)),
    total: s.list.length, list: s.list.map((i) => STAGES[i]), turn: s.pause || s.over ? null : s.turn, drawn: s.drawn, round: s.round, pause: s.pause, log: s.log,
    ready: seat !== null && seat === s.turn && s.drawn && !s.laid[seat] && !s.pause ? findStage(s.hands[seat], needsOf(s, seat)) : null,
    fits: seat !== null && seat === s.turn && s.drawn && s.laid[seat] && !s.pause ? s.hands[seat].map((c) => range(s.melds.length).filter((k) => fit(s.melds[k], c))) : [],
  }),
  result: (s) => {
    if (!s.over) return null;
    const done = range(s.stage.length).filter((i) => s.stage[i] >= s.list.length);
    const low = Math.min(...done.map((i) => s.points[i]));
    return { winners: done.filter((i) => s.points[i] === low), scores: s.points, reason: 'All stages completed' };
  },
  auto(s, seat, rng) {
    if (s.pause) return { t: 'next' };
    const hand = s.hands[seat];
    const needs = needsOf(s, seat);
    const value = (h: number[]) => {
      // Wie nah ist die Hand an der Etappe? Fehlende Karten zählen
      for (let extra = 0; extra <= 10; extra++) if (findStage([...h, ...Array(extra).fill(JOKER)], needs)) return extra;
      return 11;
    };
    if (!s.drawn) {
      const top = s.pile[s.pile.length - 1];
      const useful = top !== undefined && top !== SKIP && (s.laid[seat] ? s.melds.some((m) => fit(m, top)) : value([...hand, top]) < value(hand));
      return { t: 'draw', from: useful ? 'pile' : 'deck' };
    }
    if (!s.laid[seat] && findStage(hand, needs)) return { t: 'lay' };
    if (s.laid[seat]) {
      for (const card of range(hand.length)) {
        const meld = s.melds.findIndex((m) => fit(m, hand[card]));
        if (meld >= 0) return { t: 'hit', card, meld };
      }
    }
    const skip = hand.indexOf(SKIP);
    if (skip >= 0) return { t: 'discard', card: skip, target: (seat + 1) % s.hands.length };
    const v = hand.map((c, i) => {
      if (c === JOKER) return -100;
      return s.laid[seat] ? worth(c) : -value(hand.filter((_, j) => j !== i)) * 10 + worth(c) / 10;
    });
    return { t: 'discard', card: pick(best(v), rng) };
  },
};
