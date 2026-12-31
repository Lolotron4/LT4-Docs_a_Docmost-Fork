// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Sperrstunde": eine Stadt vor den Zombies retten. Gespeichert werden nur der Startwert, die Uhr und die Befehle.
// Browser und Server rechnen daraus dieselbe Stadt aus (lib/arcade/outbreak), der Server entscheidet am Ende.
//   coop    alle verteidigen dieselbe Stadt
//   versus  jede Person rettet ihre eigene, gleiche Stadt, in ihrem Tempo
//   horde   die einladende Person lenkt die Zombies
//   free    Simulation ohne Geld und ohne Ziel
import {
  BUILD_KINDS, BuildKind, CITY_SIZES, HordeKind, newOutbreak, OUTBREAK_GOAL, OUTBREAK_HZ, OUTBREAK_MAX_ORDERS, outbreakAlive, outbreakCount, outbreakEnd, OutbreakOrder, OutbreakSetup, OutbreakWorld,
  runOutbreak, StrikeKind,
} from '@docmost/editor-ext';
import { best, fail, GameEngine, index, log, LogEntry, range } from '../types';

/** So oft schaut der Server nach, ob die Stadt gefallen oder gerettet ist */
const CHECK_MS = 5_000;
const PREPARE_MS = 120_000;
const RATES = [0, 1, 2, 4];
const MAX_CELLS = 40;
const STRIKES: StrikeKind[] = ['bomb', 'cure', 'blast'];
const HORDE: HordeKind[] = ['swarm', 'howl', 'speed', 'strength', 'virus'];

export interface OutbreakCity {
  id: string;
  started: boolean;
  /** Schritt zu einer Uhrzeit und Tempo ab da (0 = Pause) */
  tick: number;
  at: number;
  rate: number;
  /** nächste Prüfung durch den Server */
  next: number;
  orders: OutbreakOrder[];
  end: { t: number; alive: number; count: number[]; history: number[][] } | null;
}
export interface OutbreakState {
  mode: string;
  set: OutbreakSetup;
  people: number;
  cities: OutbreakCity[];
  cityOf: number[];
  ready: boolean[];
  gone: boolean[];
  /** Horde-Modus: spätestens dann geht es los */
  until: number | null;
  log: LogEntry[];
}

// Ausgerechnete Städte im Arbeitsspeicher. Fehlt eine, etwa nach einem Neustart, entsteht sie aus den Befehlen neu.
const cache = new Map<string, OutbreakWorld>();
const CACHE_SIZE = 16;
function worldOf(s: OutbreakState, c: OutbreakCity, tick: number): OutbreakWorld {
  let w = cache.get(c.id);
  // Wurde ein Zug verworfen, passt der gemerkte Stand nicht mehr
  if (!w || w.t > tick || w.done > c.orders.length) w = newOutbreak(s.set);
  cache.delete(c.id);
  cache.set(c.id, w);
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
  while (w.t < tick && !w.over) {
    runOutbreak(w, c.orders, Math.min(tick, w.t + 50));
    w.events = [];
  }
  return w;
}
const tickAt = (s: OutbreakState, c: OutbreakCity, now: number) => Math.min(outbreakEnd(s.set), c.tick + Math.max(0, Math.floor(((now - c.at) * c.rate * OUTBREAK_HZ) / 1000)));
const seatsOf = (s: OutbreakState, city: number) => range(s.cityOf.length).filter((i) => s.cityOf[i] === city);

function close(s: OutbreakState, c: OutbreakCity, w: OutbreakWorld, lost = false) {
  c.end = { t: w.t, alive: lost ? 0 : outbreakAlive(w), count: outbreakCount(w), history: w.history };
  c.tick = w.t;
  c.rate = 0;
  cache.delete(c.id);
  if (s.mode === 'versus') log(s, seatsOf(s, s.cities.indexOf(c))[0], 'saves {{n}} of {{m}} people', { n: c.end.alive, m: s.people });
}
function check(s: OutbreakState, c: OutbreakCity, now: number): boolean {
  if (c.end) return false;
  const w = worldOf(s, c, tickAt(s, c, now));
  if (w.over) close(s, c, w);
  return w.over;
}
function setRate(s: OutbreakState, c: OutbreakCity, rate: number, now: number) {
  c.tick = tickAt(s, c, now);
  c.at = now;
  c.rate = rate;
  c.next = now + CHECK_MS;
}
function begin(s: OutbreakState, c: OutbreakCity, now: number) {
  c.started = true;
  setRate(s, c, 1, now);
}
/** Nur bekannte Felder übernehmen: Was hier durchgeht, rechnen alle Browser nach */
function clean(s: OutbreakState, seat: number, k: number, o: any): OutbreakOrder {
  const { w, h } = CITY_SIZES[s.set.size];
  const cell = (v: unknown) => index(v, w * h);
  const base = { k, s: seat };
  const horde = seat === s.set.horde;
  if (horde !== (o?.t === 'horde')) fail();
  switch (o?.t) {
    case 'build':
      if (!BUILD_KINDS.includes(o.b) || !Array.isArray(o.c) || !o.c.length || o.c.length > MAX_CELLS) fail();
      return { ...base, t: 'build', b: o.b as BuildKind, c: o.c.map(cell) };
    case 'remove':
    case 'squad':
      return { ...base, t: o.t, c: cell(o.c) };
    case 'send':
      return { ...base, t: 'send', id: index(o.id, 100_000), c: cell(o.c) };
    case 'strike':
      if (!STRIKES.includes(o.b)) fail();
      return { ...base, t: 'strike', b: o.b, c: cell(o.c) };
    case 'rule':
      return { ...base, t: 'rule', n: index(o.n, 3) };
    case 'horde':
      if (!HORDE.includes(o.b)) fail();
      return { ...base, t: 'horde', b: o.b, c: cell(o.c ?? 0) };
    case 'free':
      if (!s.set.free || ![3, 4, 5].includes(o.kind)) fail();
      return { ...base, t: 'free', n: index(o.n, 21), kind: o.kind, c: cell(o.c) };
  }
  return fail();
}

export const outbreak: GameEngine<OutbreakState> = {
  id: 'outbreak',
  min: 1,
  max: 6,
  bots: false,
  undo: false,
  options: {
    mode: ['coop', 'versus', 'horde', 'free'], city: ['random', 'river', 'grid', 'village', 'island'], size: ['medium', 'small', 'large'], level: ['medium', 'easy', 'hard'],
    breed: ['mixed', 'slow', 'fast'], sick: [8, 4, 20],
  },
  setup(n, o, rng, now) {
    // Allein gibt es niemanden zum Vergleichen und niemanden, der die Zombies lenkt
    const mode = n === 1 && o.mode !== 'free' ? 'coop' : String(o.mode);
    const kinds = ['river', 'grid', 'village', 'island'];
    const horde = mode === 'horde' ? 0 : -1;
    const set = {
      seed: rng.int(1_000_000_000), kind: o.city === 'random' ? kinds[rng.int(4)] : o.city, size: o.size, level: o.level, breed: o.breed, sick: Number(o.sick), horde, free: mode === 'free',
      guards: mode === 'versus' ? 1 : horde < 0 ? n : n - 1,
    } as OutbreakSetup;
    const key = rng.int(1_000_000_000);
    return {
      mode, set, people: CITY_SIZES[set.size].people, cityOf: range(n).map((i) => (mode === 'versus' ? i : 0)), ready: Array(n).fill(false), gone: Array(n).fill(false),
      cities: range(mode === 'versus' ? n : 1).map((i) => ({ id: `${key}-${set.seed}-${i}`, started: false, tick: 0, at: now, rate: 0, next: 0, orders: [], end: null })),
      until: mode === 'horde' ? now + PREPARE_MS : null, log: [],
    };
  },
  active: (s) => range(s.cityOf.length).filter((i) => !s.gone[i] && !s.cities[s.cityOf[i]].end),
  move(s, seat, m, _rng, now) {
    const c = s.cities[s.cityOf[seat]];
    // Kommt der Befehl zu spät, zählt nur noch das Ergebnis
    if (check(s, c, now)) return;
    const all = seatsOf(s, s.cityOf[seat]);
    const go = () => {
      if (!c.started && all.every((i) => s.ready[i] || s.gone[i])) begin(s, c, now);
    };
    switch (m?.t) {
      case 'order': {
        if (c.orders.length >= OUTBREAK_MAX_ORDERS) fail('Too many orders in this city');
        c.orders.push(clean(s, seat, tickAt(s, c, now), m.o));
        return;
      }
      case 'ready':
        if (c.started) fail();
        s.ready[seat] = m.on !== false;
        return go();
      case 'rate':
        if (!c.started || s.set.horde >= 0) fail();
        return setRate(s, c, RATES[index(m.n, RATES.length)], now);
      /** Im Browser ist die Stadt schon entschieden: gleich nachsehen statt bis zur nächsten Prüfung zu warten */
      case 'check':
        return;
      case 'stop':
        if (!s.set.free) fail();
        return close(s, c, worldOf(s, c, tickAt(s, c, now)));
      case 'giveup': {
        s.gone[seat] = true;
        log(s, seat, 'gives up');
        const left = all.filter((i) => !s.gone[i]);
        if (seat === s.set.horde) return close(s, c, worldOf(s, c, tickAt(s, c, now)));
        if (!left.some((i) => i !== s.set.horde)) return close(s, c, worldOf(s, c, tickAt(s, c, now)), !s.set.free);
        return go();
      }
    }
    fail();
  },
  view(s, seat) {
    const own = seat === null ? 0 : s.cityOf[seat];
    const over = s.cities.every((c) => c.end);
    return {
      mode: s.mode, set: s.set, people: s.people, cityOf: s.cityOf, ready: s.ready, gone: s.gone, until: s.until, log: s.log, own,
      city: s.cities[own],
      others: s.cities.map((c) => ({ started: c.started, end: c.end && (over ? c.end : { t: c.end.t, alive: c.end.alive }) })),
    };
  },
  deadline(s) {
    const list = s.cities.filter((c) => !c.end && c.rate > 0).map((c) => c.next);
    if (s.until && !s.cities[0].started && !s.cities[0].end) list.push(s.until);
    return list.length ? Math.min(...list) : null;
  },
  tick(s, now) {
    let news = false;
    if (s.until && !s.cities[0].started && now >= s.until) {
      begin(s, s.cities[0], now);
      news = true;
    }
    for (const c of s.cities) {
      if (c.end || !c.rate || c.next > now) continue;
      c.next = now + CHECK_MS;
      if (check(s, c, now)) news = true;
    }
    return news;
  },
  result(s) {
    if (s.cities.some((c) => !c.end)) return null;
    const { horde, free } = s.set;
    if (free) return { winners: [], reason: 'Simulation finished' };
    const scores = s.cityOf.map((c) => s.cities[c].end!.alive);
    if (s.mode === 'versus') return { winners: scores.some(Boolean) ? best(scores) : [], scores, reason: 'Whoever saves the most people wins' };
    const seats = range(s.cityOf.length);
    const saved = horde >= 0 && s.gone[horde] ? true : scores[0] * 100 >= OUTBREAK_GOAL * s.people;
    const v = saved ? 'At least half of the people have survived' : 'Too few people have survived';
    if (horde >= 0) return { winners: saved ? seats.filter((i) => i !== horde && !s.gone[i]) : [horde], reason: v };
    return { winners: saved ? seats.filter((i) => !s.gone[i]) : [], scores, reason: v };
  },
  auto: () => ({ t: 'giveup' }),
};
