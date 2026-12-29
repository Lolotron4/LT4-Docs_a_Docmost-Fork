// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Vormarsch": Reiche breiten sich in Echtzeit über eine Karte aus. Gespeichert werden der letzte gepackte Stand, die Uhr und
// die Befehle seitdem. Browser und Server rechnen daraus dasselbe aus (lib/arcade/march), der Server entscheidet am Ende.
import {
  arcadeRandom, MARCH_BUILDS, MARCH_EMOTES, MARCH_HOME_GAP, MARCH_HOMES_TRIES, MARCH_HZ, MARCH_KEEP, MARCH_KINDS, MARCH_MAX_NATIONS, MARCH_ROCKETS, MarchCommand, marchDist, marchEnd, marchHome, marchHomeOk,
  MarchKind, marchMap, MarchOrder, MarchSetup, marchShare, MarchSize, MarchWorld, newMarch, packMarch, runMarch, unpackMarch,
} from '@docmost/editor-ext';
import { fail, GameEngine, index, log, LogEntry, range } from '../types';

/** So oft rechnet der Server nach */
const CHECK_MS = 5_000;
/** So oft gibt er allen einen neuen Stand, ab dem sie weiterrechnen können */
const BASE_TICKS = 30 * MARCH_HZ;
const BASE_ORDERS = 150;
const PREPARE_MS = 60_000;
const COUNTDOWN_MS = 3_000;
/** Befehle gelten kurz danach, damit sie bei allen rechtzeitig ankommen */
const DELAY = 2;
const RATES = [0, 1, 2, 4];
const MAX_TRIBES = 40;

export interface MarchState {
  set: MarchSetup;
  id: string;
  started: boolean;
  /** Schritt zu einer Uhrzeit und Tempo ab da (0 = Pause) */
  tick: number;
  at: number;
  rate: number;
  /** nächste Prüfung durch den Server */
  next: number;
  /** gepackter Stand, null = Anfang */
  base: string | null;
  baseAt: number;
  orders: MarchOrder[];
  count: number;
  ready: boolean[];
  gone: boolean[];
  /** alles Land verloren */
  out: boolean[];
  /** spätestens dann geht es los */
  until: number | null;
  end: { t: number; best: number[]; share: number[] } | null;
  log: LogEntry[];
}

// Ausgerechnete Welten im Arbeitsspeicher. Fehlt eine, etwa nach einem Neustart, entsteht sie aus dem gepackten Stand neu.
const cache = new Map<string, MarchWorld>();
const CACHE_SIZE = 16;
function worldOf(s: MarchState, tick: number): MarchWorld {
  let w = cache.get(s.id);
  // Wurde ein Zug verworfen, passt der gemerkte Stand nicht mehr
  if (!w || w.t > tick || w.t < s.baseAt || w.done > s.count) w = s.base ? unpackMarch(s.set, s.base) : newMarch(s.set);
  cache.delete(s.id);
  cache.set(s.id, w);
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
  while (w.t < tick && !w.over) {
    runMarch(w, s.orders, Math.min(tick, w.t + 50));
    w.events = [];
  }
  return w;
}
const tickAt = (s: MarchState, now: number) => Math.min(marchEnd(s.set), s.tick + Math.max(0, Math.floor(((now - s.at) * s.rate * MARCH_HZ) / 1000)));

function rebase(s: MarchState, w: MarchWorld) {
  s.base = packMarch(w);
  s.baseAt = w.t;
  s.orders = s.orders.filter((o) => o.n > w.done);
}
function close(s: MarchState, w: MarchWorld) {
  s.end = { t: w.t, best: w.over ? w.best : [], share: range(s.ready.length).map((i) => Math.round(marchShare(w, i) * 10) / 10) };
  s.tick = w.t;
  s.rate = 0;
  if (w.t % MARCH_KEEP === 0) rebase(s, w);
  cache.delete(s.id);
}
/** Rechnet bis jetzt nach. true = es gibt etwas, das alle wissen müssen */
function check(s: MarchState, now: number): boolean {
  if (s.end || !s.started) return false;
  const tick = tickAt(s, now);
  // Nur bei vollen Schritten lässt sich der Stand packen
  const due = Math.floor(tick / MARCH_KEEP) * MARCH_KEEP;
  let news = false;
  if (due - s.baseAt >= BASE_TICKS || (s.orders.length > BASE_ORDERS && due > s.baseAt)) {
    const early = worldOf(s, due);
    if (early.t % MARCH_KEEP === 0) {
      rebase(s, early);
      news = true;
    }
  }
  const w = worldOf(s, tick);
  s.out.forEach((x, i) => {
    if (x || !w.pl[i].dead) return;
    s.out[i] = true;
    log(s, i, 'has lost all land');
    news = true;
  });
  if (w.over) close(s, w);
  return news || w.over;
}
function setRate(s: MarchState, rate: number, now: number) {
  s.tick = tickAt(s, now);
  s.at = now;
  s.rate = rate;
  s.next = now + CHECK_MS;
}
function begin(s: MarchState, now: number) {
  s.started = true;
  s.until = null;
  s.at = now + COUNTDOWN_MS;
  s.rate = 1;
  s.next = s.at + CHECK_MS;
}
function push(s: MarchState, seat: number, m: MarchCommand, now: number) {
  const k = tickAt(s, now) + DELAY * s.rate;
  s.orders.push({ ...m, n: ++s.count, k: Math.max(k, s.orders[s.orders.length - 1]?.k ?? 0), s: seat });
}
/** Nur bekannte Felder übernehmen: Was hier durchgeht, rechnen alle Browser nach */
function clean(s: MarchState, o: any): MarchCommand {
  const cells = marchMap(s.set.seed, s.set.kind, s.set.size).ground.length;
  const cell = () => index(o.c, cells);
  const nations = s.set.humans + s.set.nations;
  const share = () => {
    if (!Number.isInteger(o.p) || o.p < 1 || o.p > 100) fail();
    return o.p as number;
  };
  switch (o?.t) {
    case 'go':
      return { t: 'go', c: cell(), p: share() };
    case 'stop':
      return { t: 'stop', to: o.to === -1 ? -1 : index(o.to, nations + s.set.tribes) };
    case 'build':
      if (o.b !== 'warship' && !MARCH_BUILDS.includes(o.b)) fail();
      return { t: 'build', b: o.b, c: cell() };
    case 'sail':
      return { t: 'sail', id: index(o.id, 1_000_000), c: cell() };
    case 'fire':
      if (!MARCH_ROCKETS.includes(o.b)) fail();
      return { t: 'fire', b: o.b, c: cell() };
    case 'ask':
    case 'no':
    case 'leave':
      return { t: o.t, to: index(o.to, nations) };
    case 'give':
      return { t: 'give', to: index(o.to, nations), gold: o.gold === true, p: share() };
    case 'say':
      return { t: 'say', e: index(o.e, MARCH_EMOTES) };
  }
  return fail();
}

export const march: GameEngine<MarchState> = {
  id: 'march',
  min: 1,
  max: MARCH_MAX_NATIONS,
  bots: false,
  undo: false,
  options: {
    map: ['random', ...MARCH_KINDS], size: ['medium', 'small', 'large'], mode: ['ffa', 'coop', 'teams'], computers: [5, 3, 7, 1, 0], level: ['medium', 'easy', 'hard'], tribes: ['some', 'none', 'many'],
    goal: [80, 60, 95], minutes: [15, 10, 20, 30], rockets: [true, false],
  },
  setup(n, o, rng, now) {
    const seed = rng.int(1_000_000_000);
    // Echte Umrisse nur auf Wunsch, Zufall nimmt eine der gezeichneten Karten
    const kind = (o.map === 'random' ? MARCH_KINDS[rng.int(4)] : o.map) as MarchKind;
    const map = marchMap(seed, kind, o.size as MarchSize);
    const rand = arcadeRandom(seed);
    const homes: number[] = [];
    // Auf einer engen Karte darf es notfalls dichter sein
    for (let i = 0; i < n; i++) homes.push([MARCH_HOME_GAP * 2, MARCH_HOME_GAP, 1].reduce((c, gap) => (c < 0 ? marchHome(map, homes, rand, MARCH_HOMES_TRIES, gap) : c), -1));
    const set: MarchSetup = {
      seed, kind, size: o.size as MarchSize, humans: n, nations: Math.min(MARCH_MAX_NATIONS - n, Math.max(Number(o.computers), n === 1 || o.mode === 'coop' ? 1 : 0)),
      tribes: o.tribes === 'none' ? 0 : Math.min(MAX_TRIBES, Math.round(map.land / (o.tribes === 'many' ? 550 : 1200))),
      level: o.level as MarchSetup['level'], mode: o.mode as MarchSetup['mode'], goal: Number(o.goal), minutes: Number(o.minutes), rockets: o.rockets === true, homes,
    };
    return {
      set, id: `${seed}-${rng.int(1_000_000_000)}`, started: false, tick: 0, at: now, rate: 0, next: 0, base: null, baseAt: 0, orders: [], count: 0, ready: Array(n).fill(false), gone: Array(n).fill(false), out: Array(n).fill(false),
      until: n > 1 ? now + PREPARE_MS : null, end: null, log: [],
    };
  },
  active: (s) => (s.end ? [] : range(s.ready.length).filter((i) => !s.gone[i] && !s.out[i])),
  move(s, seat, m, _rng, now) {
    // Kommt der Befehl zu spät, zählt nur noch das Ergebnis
    if (check(s, now) && s.end) return;
    const here = () => range(s.ready.length).filter((i) => !s.gone[i] && !s.out[i]);
    const go = () => {
      if (!s.started && here().every((i) => s.ready[i])) begin(s, now);
    };
    switch (m?.t) {
      case 'order': {
        if (!s.started || now < s.at) fail('Wait for the start');
        const o = clean(s, m.o);
        const last = tickAt(s, now) - 3 * MARCH_HZ;
        if (s.orders.filter((x) => x.s === seat && x.k > last).length >= 25) fail('Too many orders at once');
        return push(s, seat, o, now);
      }
      case 'home': {
        if (s.started) fail();
        const map = marchMap(s.set.seed, s.set.kind, s.set.size);
        const c = index(m.c, map.ground.length);
        if (!marchHomeOk(map, c)) fail('There is not enough land here');
        if (s.set.homes.some((h, i) => i !== seat && !s.gone[i] && marchDist(map, h, c) < MARCH_HOME_GAP * MARCH_HOME_GAP)) fail('Too close to someone else');
        s.set.homes[seat] = c;
        return;
      }
      case 'ready':
        if (s.started) fail();
        s.ready[seat] = m.on !== false;
        return go();
      case 'rate':
        // Pause und Tempo nur, wenn es niemanden sonst betrifft
        if (!s.started || s.ready.length > 1 || now < s.at) fail();
        return setRate(s, RATES[index(m.n, RATES.length)], now);
      /** Im Browser ist das Spiel schon entschieden: gleich nachsehen statt bis zur nächsten Prüfung zu warten */
      case 'check':
        return;
      case 'giveup':
        s.gone[seat] = true;
        log(s, seat, 'gives up');
        if (!here().length) return close(s, worldOf(s, s.started ? tickAt(s, now) : 0));
        push(s, seat, { t: 'quit' }, now);
        return go();
    }
    fail();
  },
  view: (s) => ({
    set: s.set, id: s.id, started: s.started, tick: s.tick, at: s.at, rate: s.rate, base: s.base, baseAt: s.baseAt, orders: s.orders, count: s.count, ready: s.ready, gone: s.gone, out: s.out, until: s.until, end: s.end, log: s.log,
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
    return check(s, now);
  },
  result(s) {
    if (!s.end) return null;
    const winners = s.end.best.filter((i) => i < s.ready.length && !s.gone[i]);
    return { winners, scores: s.end.share, reason: winners.length ? 'Most land wins' : 'A computer realm has won' };
  },
  auto: () => ({ t: 'giveup' }),
};
