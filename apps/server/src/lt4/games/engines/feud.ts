// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Ewige Feinde": zwei Festungen kämpfen sich durch sechs Zeitalter. Der Server hält den Stand von vor einer Sekunde und die
// Befehle seitdem, damit verspätete noch gelten. Browser und Server rechnen dasselbe aus (lib/arcade/feud).
import {
  FEUD_AGES, FEUD_HZ, FEUD_MAX_PLAYERS, FEUD_QUEUE, FEUD_ROLES, FEUD_SLOTS, FEUD_TOWERS, FeudCommand, feudEnd, FeudOrder, FeudWorld, newFeud, runFeud,
} from '@docmost/editor-ext';
import { fail, GameEngine, index, log, LogEntry, range } from '../types';
import { LATE_MS } from './rounds';

/** So oft rechnet der Server ohne Befehle nach */
const CHECK_MS = 4_000;
/** So oft schickt er dabei allen einen neuen Stand */
const NEWS_TICKS = 60 * FEUD_HZ;
const PREPARE_MS = 60_000;
const COUNTDOWN_MS = 3_500;
const RATES = [0, 1, 2, 4];
/** Befehle einer Person, die höchstens auf ihre Ausführung warten */
const MAX_ORDERS = 25;

export interface FeudState {
  mode: 'versus' | 'coop';
  started: boolean;
  /** Schritt zur Uhrzeit start und Tempo ab da (0 = Pause) */
  tick: number;
  start: number;
  rate: number;
  next: number;
  /** Schritt, zu dem alle zuletzt einen Stand bekommen haben */
  sent: number;
  base: FeudWorld;
  turns: FeudOrder[];
  ready: boolean[];
  gone: boolean[];
  until: number | null;
  /** best = Seite, die gewonnen hat, -1 = unentschieden */
  end: { best: number; reason: string } | null;
  log: LogEntry[];
}

const ticksAt = (s: FeudState, now: number) => Math.min(feudEnd(s.base.set), s.tick + Math.max(0, Math.floor(((now - s.start) * s.rate * FEUD_HZ) / 1000)));
const here = (s: FeudState) => range(s.gone.length).filter((i) => !s.gone[i]);

function advance(s: FeudState, now: number, late = LATE_MS) {
  const w = s.base;
  if (s.end || !s.started) return;
  const ages = w.pl.map((p) => p.age);
  runFeud(w, s.turns, ticksAt(s, now - late));
  w.events = [];
  s.turns = s.turns.filter((o) => o.k >= w.tick);
  ages.forEach((a, i) => i < s.gone.length && !s.gone[i] && w.pl[i].age > a && log(s, i, 'reaches age {{n}} of {{m}}', { n: w.pl[i].age + 1, m: FEUD_AGES }));
  if (w.over) finish(s, w.best, w.best < 0 ? 'Both fortresses held out equally well' : w.sides.some((x) => !x.hp) ? 'A fortress has fallen' : 'Time is up');
}
function finish(s: FeudState, best: number, reason: string) {
  s.end = { best, reason };
  s.tick = s.base.tick;
  s.rate = 0;
  s.turns = [];
}
function begin(s: FeudState, now: number) {
  s.started = true;
  s.until = null;
  s.start = now + COUNTDOWN_MS;
  s.rate = 1;
  s.next = s.start + CHECK_MS;
}
/** Nur bekannte Felder übernehmen: Was hier durchgeht, rechnen alle Browser nach */
function clean(m: any): FeudCommand {
  switch (m?.c) {
    case 'train':
      return { c: 'train', r: index(m.r, FEUD_ROLES.length) };
    case 'cancel':
      return { c: 'cancel', i: index(m.i, FEUD_QUEUE) };
    case 'tower':
      return { c: 'tower', i: index(m.i, FEUD_SLOTS), b: index(m.b, FEUD_TOWERS) };
    case 'sell':
      return { c: 'sell', i: index(m.i, FEUD_SLOTS) };
    case 'slot':
    case 'age':
    case 'special':
      return { c: m.c };
  }
  return fail();
}

export const feud: GameEngine<FeudState> = {
  id: 'feud',
  min: 1,
  max: FEUD_MAX_PLAYERS,
  bots: false,
  undo: false,
  options: { mode: ['versus', 'coop'], level: ['medium', 'easy', 'hard'], pace: [1, 2], minutes: [25, 15, 40] },
  setup(n, o, rng, now) {
    const mode = n > 1 && o.mode === 'versus' ? 'versus' : 'coop';
    const people = range(n).map((i) => (mode === 'versus' ? i % 2 : 0));
    // Der Computer füllt auf, bis beide Seiten gleich stark besetzt sind
    const count = (d: number) => people.filter((x) => x === d).length;
    const sides = [...people, ...Array(Math.max(0, count(0) - count(1))).fill(1)];
    const set = { seed: rng.int(1_000_000_000), sides, humans: n, level: o.level as 'medium', pace: Number(o.pace), minutes: Number(o.minutes) };
    return {
      mode, started: false, tick: 0, start: now, rate: 0, next: 0, sent: 0, base: newFeud(set), turns: [], ready: Array(n).fill(false), gone: Array(n).fill(false), until: n > 1 ? now + PREPARE_MS : null, end: null, log: [],
    };
  },
  active: (s) => (s.end ? [] : here(s)),
  move(s, seat, m, _rng, now) {
    advance(s, now);
    // Kommt der Befehl zu spät, zählt nur noch das Ergebnis
    if (s.end) return;
    const go = () => {
      if (!s.started && here(s).every((i) => s.ready[i])) begin(s, now);
    };
    switch (m?.t) {
      case 'turn': {
        if (!Number.isInteger(m.k)) fail();
        if (!s.started || !s.rate) fail('Wait for the start');
        const o = clean(m);
        if (s.turns.filter((x) => x.s === seat).length >= MAX_ORDERS * s.rate) fail('Too many orders at once');
        const k = Math.max(s.base.tick, Math.min(m.k, ticksAt(s, now) + 4 * s.rate));
        s.turns.push({ ...o, k, s: seat });
        return;
      }
      case 'ready':
        if (s.started) fail();
        s.ready[seat] = m.on !== false;
        return go();
      case 'rate': {
        // Pause und Tempo nur, wenn es niemanden sonst betrifft
        if (!s.started || s.gone.length > 1 || now < s.start) fail();
        const rate = RATES[index(m.n, RATES.length)];
        s.tick = ticksAt(s, now);
        s.start = now;
        s.rate = rate;
        s.next = now + CHECK_MS;
        return;
      }
      /** Im Browser ist das Spiel schon entschieden: gleich nachsehen statt bis zur nächsten Prüfung zu warten */
      case 'check':
        return;
      case 'giveup': {
        s.gone[seat] = true;
        log(s, seat, 'gives up');
        s.base.pl[seat].auto = true;
        const { sides } = s.base.set;
        const left = here(s);
        if (!left.some((i) => sides[i] === sides[seat])) return finish(s, 1 - sides[seat], left.length ? 'The other side has given up' : 'Given up');
        return go();
      }
    }
    fail();
  },
  view: (s) => ({
    mode: s.mode, started: s.started, tick: s.tick, start: s.start, rate: s.rate, base: s.base, turns: s.turns, ready: s.ready, gone: s.gone, until: s.until, end: s.end, log: s.log,
  }),
  deadline(s) {
    if (s.end) return null;
    if (!s.started) return s.until;
    return s.rate ? s.next : null;
  },
  tick(s, now) {
    if (!s.started) {
      begin(s, now);
      return true;
    }
    s.next = now + CHECK_MS;
    // Zwischenstand nicht festhalten, solange es nichts zu melden gibt: false verwirft ihn
    advance(s, now);
    const news = !!s.end || s.base.tick - s.sent >= NEWS_TICKS;
    if (news) s.sent = s.base.tick;
    return news;
  },
  result(s) {
    if (!s.end) return null;
    const { sides } = s.base.set;
    return { winners: range(s.gone.length).filter((i) => sides[i] === s.end!.best && !s.gone[i]), reason: s.end.reason };
  },
  auto: () => ({ t: 'giveup' }),
};
