// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Karten-Wesen": Regeln eines laufenden Duells. Der Server führt Züge damit aus, der Computer denkt damit voraus,
// und die Oberfläche fragt, welche Karten und Ziele gerade erlaubt sind.
import { duelCard, DuelAim, DuelCard, DUEL_LEADERS, DuelPick, DuelSchool, DuelStep, DuelTrait } from './duel-cards';

export const DUEL_BOARD = 6;
export const DUEL_HAND = 9;
export const DUEL_ENERGY = 10;

export interface DuelUnit {
  /** Nummer im Spiel, 0 ist immer das Leitwesen */
  u: number;
  id: string;
  a: number;
  h: number;
  max: number;
  kw: DuelTrait[];
  /** in diesem Zug erst gekommen */
  fresh: boolean;
  /** Angriffe in diesem Zug */
  hits: number;
  /** erstarrt: setzt den nächsten Angriff aus */
  stun: boolean;
}
export interface DuelHandCard {
  u: number;
  id: string;
}
export interface DuelSide {
  lead: DuelSchool;
  hp: number;
  max: number;
  energy: number;
  /** Energie zu Beginn des nächsten Zugs ist eins mehr, höchstens DUEL_ENERGY */
  cap: number;
  hand: DuelHandCard[];
  deck: string[];
  board: DuelUnit[];
  /** Leitwesen-Kraft in diesem Zug schon benutzt */
  used: boolean;
  /** Schaden beim letzten Ziehen von einem leeren Stapel */
  tired: number;
}
/** Ziel: Seite und Nummer des Wesens (0 = Leitwesen) */
export interface DuelTarget {
  s: number;
  u: number;
}
/** Was gerade geschehen ist, damit die Oberfläche es zeigen kann */
export type DuelFx =
  | { k: 'play'; s: number; id: string; u: number }
  | { k: 'power'; s: number }
  | { k: 'hit'; s: number; u: number; to: DuelTarget }
  | { k: 'dmg' | 'heal'; s: number; u: number; n: number }
  | { k: 'block' | 'stun' | 'buff' | 'die' | 'come' | 'back'; s: number; u: number }
  | { k: 'draw' | 'burn'; s: number };
export interface DuelBattle {
  sides: DuelSide[];
  turn: number;
  /** Nummer des Zugs, ab 1 */
  round: number;
  uid: number;
  fx: DuelFx[];
  over: boolean;
}
export interface DuelRng {
  int(n: number): number;
}
/** Meldung für den Spielverlauf */
export type DuelNote = (seat: number, key: string, v?: Record<string, string | number>) => void;
const silent: DuelNote = () => {};

export const copyDuel = (b: DuelBattle): DuelBattle => ({
  ...b,
  fx: [],
  sides: b.sides.map((s) => ({ ...s, hand: s.hand.slice(), deck: s.deck.slice(), board: s.board.map((x) => ({ ...x, kw: x.kw.slice() })) })),
});

/** Angriff samt Hilfe der anderen */
export const duelAttack = (side: Pick<DuelSide, 'board'>, x: DuelUnit): number =>
  Math.max(0, x.a + side.board.reduce((n, y) => n + (y === x ? 0 : (duelCard(y.id)?.aura ?? 0)), 0));
export const duelMagic = (side: Pick<DuelSide, 'board'>): number => side.board.reduce((n, y) => n + (duelCard(y.id)?.magic ?? 0), 0);
export const duelCanHit = (side: Pick<DuelSide, 'board'>, x: DuelUnit): boolean =>
  !x.stun && (!x.fresh || x.kw.includes('swift')) && x.hits < (x.kw.includes('twice') ? 2 : 1) && duelAttack(side, x) > 0;

type Boards = Pick<DuelBattle, 'sides'>;
/** Mögliche Ziele für Karten und Kräfte der Person auf Platz me */
export function duelTargets(b: Boards, me: number, pick: DuelPick): DuelTarget[] {
  const mine = b.sides[me].board.map((x) => ({ s: me, u: x.u }));
  const foes = b.sides[1 - me].board.filter((x) => !x.kw.includes('hidden')).map((x) => ({ s: 1 - me, u: x.u }));
  if (pick === 'mine') return mine;
  if (pick === 'foe') return foes;
  if (pick === 'creature') return [...foes, ...mine];
  return [{ s: 1 - me, u: 0 }, ...foes, ...mine, { s: me, u: 0 }];
}
/** Mögliche Ziele eines Angriffs */
export function duelHitTargets(b: Boards, me: number): DuelTarget[] {
  const foes = b.sides[1 - me].board.filter((x) => !x.kw.includes('hidden'));
  const guards = foes.filter((x) => x.kw.includes('guard'));
  return (guards.length ? guards : foes).map((x) => ({ s: 1 - me, u: x.u })).concat(guards.length ? [] : [{ s: 1 - me, u: 0 }]);
}
/** Warum sich eine Handkarte gerade nicht spielen lässt, null = sie geht */
export function duelCardError(b: Boards, me: number, id: string): string | null {
  const c = duelCard(id);
  const side = b.sides[me];
  if (!c) return 'This move is not allowed';
  if (c.cost > side.energy) return 'You do not have enough energy';
  if (c.kind === 'creature' && side.board.length >= DUEL_BOARD) return 'There is no more room for creatures';
  if (c.kind === 'spell' && c.pick && !duelTargets(b, me, c.pick).length) return 'There is no target for this spell';
  if (c.kind === 'spell' && c.enter!.every((x) => x.op === 'summon') && side.board.length >= DUEL_BOARD) return 'There is no more room for creatures';
  return null;
}
export function duelPowerError(b: Boards, me: number): string | null {
  const side = b.sides[me];
  const power = DUEL_LEADERS[side.lead].power;
  if (side.used) return 'You can use this power once per turn';
  if (power.cost > side.energy) return 'You do not have enough energy';
  if (power.pick && !duelTargets(b, me, power.pick).length) return 'There is no target for this power';
  if (power.steps.every((x) => x.op === 'summon') && side.board.length >= DUEL_BOARD) return 'There is no more room for creatures';
  return null;
}

const unitAt = (b: DuelBattle, t: DuelTarget) => b.sides[t.s]?.board.find((x) => x.u === t.u);

function newUnit(b: DuelBattle, c: DuelCard): DuelUnit {
  return { u: ++b.uid, id: c.id, a: c.a, h: c.h, max: c.h, kw: c.kw.slice(), fresh: true, hits: 0, stun: false };
}

export function duelDraw(b: DuelBattle, me: number, n: number, note: DuelNote = silent) {
  const side = b.sides[me];
  for (let i = 0; i < n; i++) {
    const id = side.deck.shift();
    if (id === undefined) {
      side.tired++;
      side.hp -= side.tired;
      b.fx.push({ k: 'dmg', s: me, u: 0, n: side.tired });
      note(me, 'has no cards left and loses {{n}} life', { n: side.tired });
    } else if (side.hand.length >= DUEL_HAND) {
      b.fx.push({ k: 'burn', s: me });
      note(me, 'has a full hand, a card is lost');
    } else {
      side.hand.push({ u: ++b.uid, id });
      b.fx.push({ k: 'draw', s: me });
    }
  }
}

/** Schaden an einem Ziel; gibt zurück, wie viel ankam */
function hurt(b: DuelBattle, t: DuelTarget, n: number): number {
  if (n <= 0) return 0;
  if (t.u === 0) {
    b.sides[t.s].hp -= n;
    b.fx.push({ k: 'dmg', s: t.s, u: 0, n });
    return n;
  }
  const x = unitAt(b, t);
  if (!x) return 0;
  if (x.kw.includes('shield')) {
    x.kw = x.kw.filter((k) => k !== 'shield');
    b.fx.push({ k: 'block', s: t.s, u: t.u });
    return 0;
  }
  x.h -= n;
  b.fx.push({ k: 'dmg', s: t.s, u: t.u, n });
  return n;
}
function mend(b: DuelBattle, t: DuelTarget, n: number) {
  const x = t.u === 0 ? null : unitAt(b, t);
  if (x === undefined) return;
  const side = b.sides[t.s];
  const got = Math.min(n, x ? x.max - x.h : side.max - side.hp);
  if (got <= 0) return;
  if (x) x.h += got;
  else side.hp += got;
  b.fx.push({ k: 'heal', s: t.s, u: t.u, n: got });
}

function aim(b: DuelBattle, me: number, self: number, to: DuelAim, pick: DuelTarget | null, rng: DuelRng): DuelTarget[] {
  const alive = (s: number, not = -1) => b.sides[s].board.filter((x) => x.h > 0 && x.u !== not).map((x) => ({ s, u: x.u }));
  const one = (list: DuelTarget[]) => (list.length ? [list[rng.int(list.length)]] : []);
  switch (to) {
    case 'pick': return pick ? [pick] : [];
    case 'self': return [{ s: me, u: self }];
    case 'foes': return alive(1 - me);
    case 'mine': return alive(me, self);
    case 'others': return [...alive(1 - me), ...alive(me, self)];
    case 'lead': return [{ s: me, u: 0 }];
    case 'foeLead': return [{ s: 1 - me, u: 0 }];
    case 'rndFoe': return one(alive(1 - me));
    case 'rndAny': return one([...alive(1 - me), { s: 1 - me, u: 0 }]);
    case 'rndMine': return one(alive(me, self));
  }
}

function runSteps(b: DuelBattle, me: number, self: number, steps: DuelStep[], pick: DuelTarget | null, rng: DuelRng, note: DuelNote, magic = 0) {
  for (const x of steps) {
    if (x.op === 'draw') duelDraw(b, me, x.n, note);
    else if (x.op === 'energy') b.sides[me].energy = Math.min(DUEL_ENERGY, b.sides[me].energy + x.n);
    else if (x.op === 'grow') b.sides[me].cap = Math.min(DUEL_ENERGY, b.sides[me].cap + x.n);
    else if (x.op === 'summon') {
      for (let i = 0; i < x.n && b.sides[me].board.length < DUEL_BOARD; i++) {
        const unit = newUnit(b, duelCard(x.id)!);
        const at = b.sides[me].board.findIndex((y) => y.u === self);
        b.sides[me].board.splice(at < 0 ? b.sides[me].board.length : at + 1, 0, unit);
        b.fx.push({ k: 'come', s: me, u: unit.u });
      }
    } else {
      for (const t of aim(b, me, self, x.to, pick, rng)) {
        if (x.op === 'dmg') hurt(b, t, x.n + magic);
        else if (x.op === 'heal') mend(b, t, x.n);
        else {
          const unit = unitAt(b, t);
          if (!unit) continue;
          if (x.op === 'buff') {
            unit.a = Math.max(0, unit.a + x.a);
            unit.h += x.h;
            unit.max += x.h;
            b.fx.push({ k: 'buff', s: t.s, u: t.u });
          } else if (x.op === 'give') {
            if (!unit.kw.includes(x.kw)) unit.kw.push(x.kw);
            b.fx.push({ k: 'buff', s: t.s, u: t.u });
          } else if (x.op === 'stun') {
            unit.stun = true;
            b.fx.push({ k: 'stun', s: t.s, u: t.u });
          } else if (x.op === 'kill') unit.h = 0;
          else {
            const side = b.sides[t.s];
            side.board = side.board.filter((y) => y !== unit);
            b.fx.push({ k: 'back', s: t.s, u: t.u });
            if (!duelCard(unit.id)!.token && side.hand.length < DUEL_HAND) side.hand.push({ u: ++b.uid, id: unit.id });
          }
        }
      }
    }
  }
}

/** Gestorbene wegräumen, ihre Abschiede ausführen, bis Ruhe ist. Danach steht fest, ob das Duell vorbei ist. */
function settle(b: DuelBattle, rng: DuelRng, note: DuelNote) {
  for (;;) {
    const dead = [b.turn, 1 - b.turn].flatMap((s) => b.sides[s].board.filter((x) => x.h <= 0).map((x) => ({ s, x })));
    if (!dead.length) break;
    for (const { s, x } of dead) {
      b.sides[s].board = b.sides[s].board.filter((y) => y !== x);
      b.fx.push({ k: 'die', s, u: x.u });
    }
    for (const { s, x } of dead) {
      const bye = duelCard(x.id)?.bye;
      if (bye) runSteps(b, s, x.u, bye, null, rng, note);
    }
  }
  if (b.sides.some((s) => s.hp <= 0)) b.over = true;
}

const same = (x: DuelTarget, y: DuelTarget) => x.s === y.s && x.u === y.u;
const readTarget = (v: any): DuelTarget | null => (v && Number.isInteger(v.s) && Number.isInteger(v.u) ? { s: v.s, u: v.u } : null);

export type DuelAct =
  | { t: 'play'; u: number; at?: number; to?: DuelTarget }
  | { t: 'hit'; u: number; to: DuelTarget }
  | { t: 'power'; to?: DuelTarget }
  | { t: 'end' };

/** Führt einen Zug aus und gibt null zurück, oder den Grund, warum er nicht geht (dann ist nichts verändert). */
export function duelAct(b: DuelBattle, me: number, m: any, rng: DuelRng, note: DuelNote = silent): string | null {
  if (b.over || b.turn !== me) return 'It is not your turn';
  const side = b.sides[me];
  const to = readTarget(m?.to);
  if (m?.t === 'play') {
    const at = side.hand.findIndex((c) => c.u === m.u);
    if (at < 0) return 'This move is not allowed';
    const c = duelCard(side.hand[at].id)!;
    const error = duelCardError(b, me, c.id);
    if (error) return error;
    const targets = c.pick ? duelTargets(b, me, c.pick) : [];
    if (targets.length && (!to || !targets.some((t) => same(t, to)))) return 'Choose a target';
    const target = targets.length ? to : null;
    b.fx = [];
    side.energy -= c.cost;
    side.hand.splice(at, 1);
    note(me, 'plays {{tech}}', { tech: c.name });
    if (c.kind === 'creature') {
      const unit = newUnit(b, c);
      const place = Number.isInteger(m.at) ? Math.min(side.board.length, Math.max(0, m.at)) : side.board.length;
      side.board.splice(place, 0, unit);
      b.fx.push({ k: 'play', s: me, id: c.id, u: unit.u });
      runSteps(b, me, unit.u, c.enter ?? [], target, rng, note);
    } else {
      b.fx.push({ k: 'play', s: me, id: c.id, u: 0 });
      runSteps(b, me, -1, c.enter!, target, rng, note, duelMagic(side));
    }
    settle(b, rng, note);
    return null;
  }
  if (m?.t === 'hit') {
    const x = side.board.find((y) => y.u === m.u);
    if (!x) return 'This move is not allowed';
    if (!duelCanHit(side, x)) return 'This creature cannot attack right now';
    if (!to || !duelHitTargets(b, me).some((t) => same(t, to))) {
      return b.sides[1 - me].board.some((y) => y.kw.includes('guard') && !y.kw.includes('hidden')) ? 'You must attack a creature with Guard first' : 'Choose a target';
    }
    b.fx = [{ k: 'hit', s: me, u: x.u, to }];
    x.hits++;
    x.kw = x.kw.filter((k) => k !== 'hidden');
    const y = to.u ? unitAt(b, to)! : null;
    const n = duelAttack(side, x);
    const back = y ? duelAttack(b.sides[to.s], y) : 0;
    note(me, y ? '{{tech}} attacks {{goal}}' : '{{tech}} attacks the leader for {{n}}', { tech: duelCard(x.id)!.name, ...(y ? { goal: duelCard(y.id)!.name } : { n }) });
    const dealt = hurt(b, to, n);
    const taken = y ? hurt(b, { s: me, u: x.u }, back) : 0;
    if (y && dealt && x.kw.includes('venom')) y.h = Math.min(0, y.h);
    if (y && taken && y.kw.includes('venom')) x.h = Math.min(0, x.h);
    if (x.kw.includes('drain')) mend(b, { s: me, u: 0 }, dealt);
    if (y?.kw.includes('drain')) mend(b, { s: to.s, u: 0 }, taken);
    settle(b, rng, note);
    return null;
  }
  if (m?.t === 'power') {
    const error = duelPowerError(b, me);
    if (error) return error;
    const power = DUEL_LEADERS[side.lead].power;
    if (power.pick && (!to || !duelTargets(b, me, power.pick).some((t) => same(t, to)))) return 'Choose a target';
    b.fx = [{ k: 'power', s: me }];
    side.energy -= power.cost;
    side.used = true;
    note(me, 'uses {{tech}}', { tech: power.name });
    runSteps(b, me, -1, power.steps, power.pick ? to : null, rng, note);
    settle(b, rng, note);
    return null;
  }
  if (m?.t === 'end') {
    b.fx = [];
    for (const u of side.board.map((x) => x.u)) {
      const x = side.board.find((y) => y.u === u);
      const dusk = x && duelCard(x.id)?.dusk;
      if (dusk && !b.over) {
        runSteps(b, me, u, dusk, null, rng, note);
        settle(b, rng, note);
      }
    }
    for (const x of side.board) x.stun = false;
    if (!b.over) startDuelTurn(b, 1 - me, rng, note);
    return null;
  }
  return 'This move is not allowed';
}

export function startDuelTurn(b: DuelBattle, me: number, rng: DuelRng, note: DuelNote = silent) {
  const side = b.sides[me];
  // Wer beginnt, zieht im ersten Zug keine Karte
  const opening = b.round === 0;
  b.turn = me;
  b.round++;
  side.cap = Math.min(DUEL_ENERGY, side.cap + 1);
  side.energy = side.cap;
  side.used = false;
  for (const x of side.board) {
    x.fresh = false;
    x.hits = 0;
  }
  if (!opening) duelDraw(b, me, 1, note);
  settle(b, rng, note);
}

// ------------------------------------------------------------- Computer

/** Alle sinnvollen Züge; die Reihenfolge ist fest, damit Rückgängig dasselbe ergibt */
export function duelActs(b: DuelBattle, me: number): DuelAct[] {
  const side = b.sides[me];
  const out: DuelAct[] = [];
  const seen = new Set<string>();
  const list = (pick: DuelPick | undefined) => (pick ? duelTargets(b, me, pick) : []);
  for (const { u, id } of side.hand) {
    if (seen.has(id) || !duelCard(id) || duelCardError(b, me, id)) continue;
    seen.add(id);
    const targets = list(duelCard(id)!.pick);
    if (targets.length) for (const to of targets) out.push({ t: 'play', u, to });
    else out.push({ t: 'play', u });
  }
  const hits = duelHitTargets(b, me);
  for (const x of side.board) if (duelCanHit(side, x)) for (const to of hits) out.push({ t: 'hit', u: x.u, to });
  if (!duelPowerError(b, me)) {
    const targets = list(DUEL_LEADERS[side.lead].power.pick);
    if (targets.length) for (const to of targets) out.push({ t: 'power', to });
    else out.push({ t: 'power' });
  }
  return out;
}

function worth(side: DuelSide, x: DuelUnit): number {
  const a = duelAttack(side, x);
  const c = duelCard(x.id)!;
  const has = (k: DuelTrait) => x.kw.includes(k);
  let v = 0.6 + a * 1.1 + x.h;
  if (has('shield')) v += 1 + a * 0.6;
  if (has('guard')) v += x.h * 0.25;
  if (has('twice')) v += a * 0.9;
  if (has('venom')) v += 2.5;
  if (has('drain')) v += a * 0.5;
  if (has('hidden')) v += 1;
  if (c.dusk) v += 3;
  if (c.magic) v += 1;
  if (c.bye) v += 0.7;
  if (x.stun) v -= a * 0.7;
  return v;
}
/** Leben zählt umso mehr, je weniger davon da ist */
const life = (hp: number) => (hp <= 0 ? -500 : hp * 0.45 + 9 - 45 / (hp + 4));
/** Wie gut steht die Person auf Platz me? */
export function rateDuel(b: DuelBattle, me: number): number {
  const [my, foe] = [b.sides[me], b.sides[1 - me]];
  if (b.over) return my.hp > 0 ? 10_000 : foe.hp > 0 ? -10_000 : -3000;
  const sum = (s: DuelSide) => s.board.reduce((n, x) => n + worth(s, x), 0) + s.hand.length * 1.9 + s.cap * 1.6 - s.tired * 2;
  // Was könnte im nächsten Zug auf das eigene Leitwesen zukommen?
  const threat = foe.board.reduce((n, x) => n + (x.stun ? 0 : duelAttack(foe, x) * (x.kw.includes('twice') ? 2 : 1)), 0);
  const wall = my.board.reduce((n, x) => n + (x.kw.includes('guard') ? x.h : 0), 0);
  const danger = Math.max(0, threat - wall - my.hp + 4);
  return sum(my) - sum(foe) + life(my.hp) - life(foe.hp) * 1.15 - danger * 3;
}

/** Zug des Computers. Er kennt weder die Hand der anderen Seite noch, welche Karte er als nächstes zieht. */
export function duelThink(b: DuelBattle, me: number, level: string, rng: DuelRng): DuelAct {
  let seed = rng.int(1 << 30);
  const guess: DuelRng = { int: (n) => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) >>> 8) % n };
  const start = copyDuel(b);
  for (const s of start.sides) s.deck = s.deck.map(() => '?');
  start.sides[1 - me].hand = start.sides[1 - me].hand.map((c) => ({ u: c.u, id: '?' }));
  const after = (from: DuelBattle, m: DuelAct) => {
    const next = copyDuel(from);
    duelAct(next, me, m, guess);
    return next;
  };
  const now = rateDuel(start, me);
  if (level !== 'hard') {
    const noise = level === 'easy' ? 5 : 0;
    // Leicht: übersieht manches und spielt öfter eine Karte weniger
    if (level === 'easy' && b.sides[me].board.every((x) => x.hits > 0 || x.fresh) && rng.int(4) === 0) return { t: 'end' };
    let best: { m: DuelAct; v: number } | null = null;
    for (const m of duelActs(start, me)) {
      const next = after(start, m);
      // Mehr Energie nützt nur, wenn damit gleich etwas geht
      const extra = m.t === 'play' && duelCard(start.sides[me].hand.find((c) => c.u === m.u)!.id)!.enter?.some((x) => x.op === 'energy');
      const v = Math.max(rateDuel(next, me), ...(extra ? duelActs(next, me).map((x) => rateDuel(after(next, x), me)) : [])) + (noise ? (rng.int(200) / 100 - 1) * noise : 0);
      if (!best || v > best.v) best = { m, v };
    }
    return best && best.v > now + 0.05 ? best.m : { t: 'end' };
  }
  // Schwer: denkt den ganzen Zug voraus und behält immer die besten Zwischenstände
  type Node = { b: DuelBattle; first: DuelAct; v: number };
  let front: Node[] = [];
  let top: { m: DuelAct; v: number } = { m: { t: 'end' }, v: now };
  for (let depth = 0; depth < 10; depth++) {
    const next = new Map<string, Node>();
    for (const from of depth ? front : [{ b: start, first: null, v: now }]) {
      for (const m of duelActs(from.b, me)) {
        const n = after(from.b, m);
        const v = rateDuel(n, me);
        const key = JSON.stringify(n.sides.map((s) => [s.hp, s.energy, s.used, s.hand.length, s.board.map((x) => [x.id, x.a, x.h, x.hits, x.kw, x.stun])]));
        const old = next.get(key);
        if (!old || old.v < v) next.set(key, { b: n, first: from.first ?? m, v });
      }
    }
    front = [...next.values()].sort((x, y) => y.v - x.v).slice(0, 7);
    if (!front.length) break;
    if (front[0].v > top.v + 0.05) top = { m: front[0].first, v: front[0].v };
    if (front[0].v > 5000) break;
    front = front.filter((x) => !x.b.over);
  }
  return top.m;
}
/** Wie gerne nimmt der Computer diese Karte ins Deck? */
export function duelCardWorth(id: string): number {
  const c = duelCard(id)!;
  const steps = (c.enter?.length ?? 0) + (c.bye?.length ?? 0) + (c.dusk?.length ?? 0) * 2;
  return c.kind === 'spell' ? 5 + (c.pick === 'any' || c.pick === 'creature' ? 1.5 : 0) - Math.abs(c.cost - 3) * 0.3 : (c.a + c.h + c.kw.length * 1.6 + steps * 1.4 + (c.aura ?? 0) * 2 + (c.magic ?? 0)) - c.cost * 1.9 + 3 - Math.abs(c.cost - 3) * 0.2 + (c.unique ? 1.5 : 0);
}
