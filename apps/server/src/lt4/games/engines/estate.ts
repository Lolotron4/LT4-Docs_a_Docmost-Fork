// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Häusermeer": Grundstücke kaufen, bebauen, tauschen und Miete kassieren. Eigenes Brett mit 32 Feldern,
// eigene Namen, Preise und Ereignisse.
import { DICE_OPTION, best, fail, GameEngine, index, log, LogEntry, pick, range, Rng, shuffle, rollDice } from '../types';

export interface Field {
  kind: 'start' | 'street' | 'station' | 'event' | 'tax' | 'site' | 'park' | 'detour';
  name: string;
  price?: number;
  group?: number;
}
const street = (group: number, name: string, price: number): Field => ({ kind: 'street', group, name, price });
const station = (name: string): Field => ({ kind: 'station', name, price: 200 });
const event: Field = { kind: 'event', name: 'Event field' };
export const FIELDS: Field[] = [
  { kind: 'start', name: 'Start' },
  street(0, 'Gerberweg', 60), event, street(0, 'Töpfergasse', 70), station('Westbahnhof'),
  street(1, 'Fischmarkt', 100), street(1, 'Kranufer', 100), street(1, 'Speicherhof', 120),
  { kind: 'site', name: 'Building site' },
  street(2, 'Lindenallee', 140), street(2, 'Ahornweg', 140), street(2, 'Kastanienring', 160), station('Nordbahnhof'),
  street(3, 'Turmgasse', 180), event, street(3, 'Glockenplatz', 200),
  { kind: 'park', name: 'City park' },
  street(4, 'Museumsstraße', 220), street(4, 'Opernplatz', 220), street(4, 'Bibliotheksweg', 240), station('Ostbahnhof'),
  street(5, 'Seepromenade', 260), event, street(5, 'Bootshausweg', 280),
  { kind: 'detour', name: 'Detour' },
  street(6, 'Sonnenhang', 300), street(6, 'Weinbergstraße', 320), station('Südbahnhof'), event,
  street(7, 'Sternwarte', 350), { kind: 'tax', name: 'City tax', price: 120 }, street(7, 'Panoramaweg', 400),
];
const SITE = 8;
const N = FIELDS.length;
const SALARY = 200;
const START_MONEY = 1500;
const PASS = 50;
const WAIT = 3;
const HOTEL = 5;
const MAX_ROUNDS = 150;
const MAX_OFFERS = 3;
/** so oft darf in einer Verhandlung ein Gegenangebot folgen */
const MAX_COUNTERS = 6;
const GROUPS = range(8).map((g) => range(N).filter((i) => FIELDS[i].group === g));
const STATIONS = range(N).filter((i) => FIELDS[i].kind === 'station');
/** Preis je Haus nach Straßenseite */
const houseCost = (i: number) => 50 * (Math.floor(i / 8) + 1);
/** Miete als Vielfaches der Grundmiete: 0–4 Häuser, Hotel */
const LEVELS = [1, 5, 13, 30, 42, 55];
const baseRent = (i: number) => Math.max(4, Math.round((FIELDS[i].price! * 0.08) / 2) * 2);

/** Ereignisse: Geld, Bewegung oder Pause */
interface Card {
  text: string;
  money?: number;
  to?: number;
  step?: number;
  wait?: boolean;
  each?: number;
  repair?: number;
}
export const CARDS: Card[] = [
  { text: 'Your street festival was a success. You get 100.', money: 100 },
  { text: 'Tax refund: you get 60.', money: 60 },
  { text: 'You win the photo contest and get 50.', money: 50 },
  { text: 'An old savings book turns up. You get 150.', money: 150 },
  { text: 'Water pipe burst! You pay 80.', money: -80 },
  { text: 'You need a new bicycle and pay 50.', money: -50 },
  { text: 'You sponsor the sports club and pay 100.', money: -100 },
  { text: 'Fresh paint for your houses: 25 per house.', repair: 25 },
  { text: 'It is your birthday. Everyone gives you 25.', each: 25 },
  { text: 'You treat everyone to ice cream: 15 per person.', each: -15 },
  { text: 'Straight to the start', to: 0 },
  { text: 'Excursion to the opera square.', to: 18 },
  { text: 'Trip to the west station', to: 4 },
  { text: 'Wrong turn, go back three fields.', step: -3 },
  { text: 'The road is closed. Wait at the building site.', wait: true },
];

interface Offer {
  from: number;
  to: number;
  give: number[];
  want: number[];
  /** Geld von from an to, negativ = umgekehrt */
  money: number;
  /** wievieltes Gegenangebot, fehlt beim ersten Angebot */
  n?: number;
}
export interface EstateState {
  /** eigene Würfel: Ergebnisse werden eingegeben */
  own?: boolean;
  money: number[];
  pos: number[];
  /** verbleibende Pausenzüge */
  wait: number[];
  out: boolean[];
  owner: number[]; // -1 = frei
  houses: number[];
  deck: number[];
  turn: number;
  phase: 'roll' | 'buy' | 'debt' | 'end';
  dice: number[] | null;
  doubles: number;
  offer: Offer | null;
  offers: number;
  /** letztes Ereignis für die Anzeige */
  card: { seat: number; text: string } | null;
  round: number;
  rounds: number;
  over: { winners: number[]; reason: string } | null;
  log: LogEntry[];
}
const ownsGroup = (s: EstateState, seat: number, g: number) => GROUPS[g].every((i) => s.owner[i] === seat);
const built = (s: EstateState, g: number) => GROUPS[g].some((i) => s.houses[i]);
export function rent(s: EstateState, i: number): number {
  const f = FIELDS[i];
  if (f.kind === 'station') return 25 * 2 ** (STATIONS.filter((x) => s.owner[x] === s.owner[i]).length - 1);
  const double = !s.houses[i] && ownsGroup(s, s.owner[i], f.group!) ? 2 : 1;
  return baseRent(i) * LEVELS[s.houses[i]] * double;
}
const worth = (s: EstateState, seat: number) =>
  s.money[seat] + range(N).reduce((n, i) => (s.owner[i] === seat ? n + FIELDS[i].price! + s.houses[i] * houseCost(i) : n), 0);
const canBuild = (s: EstateState, seat: number, i: number) => {
  const g = FIELDS[i].group;
  return g !== undefined && ownsGroup(s, seat, g) && s.houses[i] < HOTEL && s.money[seat] >= houseCost(i) &&
    GROUPS[g].every((x) => s.houses[x] >= s.houses[i]);
};
/** Erst die Häuser, gleichmäßig; dann das Grundstück */
const canSell = (s: EstateState, seat: number, i: number) => {
  if (s.owner[i] !== seat) return false;
  const g = FIELDS[i].group;
  if (g === undefined) return true;
  return s.houses[i] ? GROUPS[g].every((x) => s.houses[x] <= s.houses[i]) : !built(s, g);
};
const sellPrice = (s: EstateState, i: number) => (s.houses[i] ? houseCost(i) : FIELDS[i].price!) / 2;
const tradable = (s: EstateState, seat: number, i: number) => s.owner[i] === seat && (FIELDS[i].group === undefined || !built(s, FIELDS[i].group!));

function nextTurn(s: EstateState) {
  s.offers = 0;
  s.doubles = 0;
  do {
    s.turn = (s.turn + 1) % s.money.length;
    if (!s.turn) s.round++;
  } while (s.out[s.turn]);
  s.phase = 'roll';
  s.dice = null;
  if (s.round >= (s.rounds || MAX_ROUNDS)) {
    s.over = { winners: best(s.money.map((_, p) => (s.out[p] ? -1 : worth(s, p)))), reason: 'All rounds played, the greatest wealth wins' };
  }
}
function toSite(s: EstateState, seat: number) {
  s.pos[seat] = SITE;
  s.wait[seat] = WAIT;
  s.doubles = 0;
}
/** Nach dem Ziehen: Schulden, Nachwurf bei Pasch oder Zugende */
function settle(s: EstateState) {
  s.phase = s.money[s.turn] < 0 ? 'debt' : 'end';
}
function land(s: EstateState, seat: number, rng: Rng) {
  const i = s.pos[seat];
  const f = FIELDS[i];
  if (f.kind === 'detour') {
    log(s, seat, 'has to wait at the building site');
    toSite(s, seat);
  } else if (f.kind === 'tax') {
    s.money[seat] -= f.price!;
    log(s, seat, 'pays {{n}} city tax', { n: f.price! });
  } else if (f.kind === 'event') {
    if (!s.deck.length) s.deck = shuffle(range(CARDS.length), rng);
    const c = CARDS[s.deck.pop()!];
    s.card = { seat, text: c.text };
    log(s, seat, c.text);
    if (c.money) s.money[seat] += c.money;
    if (c.repair) s.money[seat] -= c.repair * range(N).reduce((n, x) => (s.owner[x] === seat ? n + s.houses[x] : n), 0);
    if (c.each) {
      s.money.forEach((m, p) => {
        if (p === seat || s.out[p]) return;
        const v = c.each! > 0 ? Math.min(c.each!, Math.max(0, m)) : c.each!;
        s.money[p] -= v;
        s.money[seat] += v;
      });
    }
    if (c.wait) toSite(s, seat);
    if (c.to !== undefined) {
      if (c.to <= i) s.money[seat] += SALARY;
      s.pos[seat] = c.to;
      return land(s, seat, rng);
    }
    if (c.step) {
      s.pos[seat] = (i + c.step + N) % N;
      return land(s, seat, rng);
    }
  } else if (f.price) {
    const o = s.owner[i];
    if (o < 0) {
      if (s.money[seat] >= f.price) {
        s.phase = 'buy';
        return;
      }
    } else if (o !== seat) {
      const r = rent(s, i);
      s.money[seat] -= r;
      s.money[o] += r;
      log(s, seat, 'pays {{n}} rent to {{other}}', { n: r, other: o });
    }
  }
  settle(s);
}
function checkOffer(s: EstateState, o: Offer) {
  if (!o.give.every((i) => tradable(s, o.from, i)) || !o.want.every((i) => tradable(s, o.to, i))) fail('This plot cannot be traded');
  if (s.money[o.from] < o.money || s.money[o.to] < -o.money) fail('Not enough money for this offer');
}
function readOffer(s: EstateState, from: number, to: number, m: any): Offer {
  const list = (v: unknown) => (Array.isArray(v) ? [...new Set(v.slice(0, N).map((x) => index(x, N)))] : []);
  const money = Number(m.money ?? 0);
  const o: Offer = { from, to, give: list(m.give), want: list(m.want), money };
  if (to === from || s.out[to] || !Number.isInteger(money) || (!o.give.length && !o.want.length)) fail();
  checkOffer(s, o);
  return o;
}
/** Was ein Grundstück dem Computer wert ist */
function value(s: EstateState, seat: number, i: number, own: (x: number) => number) {
  const f = FIELDS[i];
  if (f.kind === 'station') return f.price! * (0.9 + 0.2 * STATIONS.filter((x) => own(x) === seat).length);
  const g = GROUPS[f.group!];
  const have = g.filter((x) => own(x) === seat).length;
  return f.price! * (have === g.length ? 2.4 : 1 + 0.25 * (have - 1));
}
function gain(s: EstateState, seat: number, o: Offer) {
  const after = (x: number) => (o.give.includes(x) ? o.to : o.want.includes(x) ? o.from : s.owner[x]);
  const sum = (own: (x: number) => number, p: number) => range(N).reduce((n, x) => (own(x) === p ? n + value(s, p, x, own) : n), 0);
  const cash = seat === o.from ? -o.money : o.money;
  const mine = sum(after, seat) - sum((x) => s.owner[x], seat);
  const other = seat === o.from ? o.to : o.from;
  // Vollständige Straßen für andere sind gefährlich
  return mine + cash - 0.3 * Math.max(0, sum(after, other) - sum((x) => s.owner[x], other));
}
/** Ein Tauschvorschlag des Computers: die fehlende Straße einer Gruppe kaufen */
function idea(s: EstateState, seat: number): Offer | null {
  for (const g of GROUPS) {
    const missing = g.filter((i) => s.owner[i] !== seat);
    if (missing.length !== 1 || s.owner[missing[0]] < 0 || !tradable(s, s.owner[missing[0]], missing[0])) continue;
    const to = s.owner[missing[0]];
    const price = FIELDS[missing[0]].price!;
    const money = Math.min(s.money[seat] - 150, Math.round((price * 1.9) / 10) * 10);
    const o: Offer = { from: seat, to, give: [], want: missing, money };
    if (money >= price * 1.3 && gain(s, seat, o) > 0) return o;
  }
  return null;
}
/** Gegenangebot des Computers: dieselben Grundstücke zu dem Preis, der sich für ihn gerade noch lohnt */
function counter(s: EstateState, seat: number, o: Offer): Offer | null {
  // Nur einmal feilschen, danach gilt Ja oder Nein
  if ((o.n ?? 0) > 1) return null;
  const back: Offer = { from: seat, to: o.from, give: o.want, want: o.give, money: 0 };
  back.money = Math.min(Math.floor((gain(s, seat, back) - 15) / 10) * 10, s.money[seat] - 150);
  if (s.money[o.from] < -back.money || (o.money < 0 && back.money <= 0)) return null;
  return back;
}

export const estate: GameEngine<EstateState> = {
  id: 'estate',
  min: 2,
  max: 6,
  local: 'open',
  bots: true,
  options: { rounds: [30, 15, 50, 0], dice: DICE_OPTION },
  setup(n, o, rng) {
    const s: EstateState = {
      own: o.dice === 'own',
      money: Array(n).fill(START_MONEY), pos: Array(n).fill(0), wait: Array(n).fill(0), out: Array(n).fill(false),
      owner: Array(N).fill(-1), houses: Array(N).fill(0), deck: shuffle(range(CARDS.length), rng), turn: 0, phase: 'roll', dice: null,
      doubles: 0, offer: null, offers: 0, card: null, round: 0, rounds: Number(o.rounds), over: null, log: [],
    };
    log(s, 0, 'starts');
    return s;
  },
  active: (s) => (s.over ? [] : [s.offer ? s.offer.to : s.turn]),
  move(s, seat, m, rng) {
    if (s.offer) {
      const o = s.offer;
      if (m?.t === 'counter') {
        const n = (o.n ?? 0) + 1;
        if (n > MAX_COUNTERS) fail('No more counteroffers');
        s.offer = { ...readOffer(s, seat, o.from, m), n };
        return log(s, seat, 'makes {{other}} a counteroffer', { other: o.from });
      }
      if (m?.t !== 'answer') fail('Answer the offer first');
      s.offer = null;
      if (m.yes !== true) return log(s, seat, 'declines the offer');
      checkOffer(s, o);
      o.give.forEach((i) => (s.owner[i] = o.to));
      o.want.forEach((i) => (s.owner[i] = o.from));
      s.money[o.from] -= o.money;
      s.money[o.to] += o.money;
      return log(s, seat, 'accepts the offer');
    }
    switch (m?.t) {
      case 'roll': {
        if (s.phase !== 'roll') fail();
        const dice = rollDice(2, rng, s.own, m.dice);
        const double = dice[0] === dice[1];
        s.dice = dice;
        s.card = null;
        if (s.wait[seat]) {
          s.wait[seat] = double ? 0 : s.wait[seat] - 1;
          if (s.wait[seat]) {
            log(s, seat, 'waits at the building site');
            s.phase = 'end';
            return;
          }
          // Nach der Pause geht es ohne Nachwurf weiter
          s.doubles = 0;
        } else if (double && ++s.doubles === 3) {
          log(s, seat, 'rolls doubles three times and has to wait');
          toSite(s, seat);
          s.phase = 'end';
          return;
        } else if (!double) s.doubles = 0;
        const to = s.pos[seat] + dice[0] + dice[1];
        if (to >= N) {
          s.money[seat] += SALARY;
          log(s, seat, 'passes the start and gets {{n}}', { n: SALARY });
        }
        s.pos[seat] = to % N;
        return land(s, seat, rng);
      }
      case 'free':
        if (s.phase !== 'roll' || !s.wait[seat]) fail();
        if (s.money[seat] < PASS) fail('Not enough money');
        s.money[seat] -= PASS;
        s.wait[seat] = 0;
        return log(s, seat, 'pays {{n}} and may go on', { n: PASS });
      case 'buy':
      case 'skip': {
        if (s.phase !== 'buy') fail();
        const i = s.pos[seat];
        if (m.t === 'buy') {
          s.money[seat] -= FIELDS[i].price!;
          s.owner[i] = seat;
          log(s, seat, 'buys {{name}}', { name: FIELDS[i].name });
        }
        return settle(s);
      }
      case 'build': {
        const i = index(m.i, N);
        if ((s.phase !== 'roll' && s.phase !== 'end') || !canBuild(s, seat, i)) fail('You cannot build here right now');
        s.money[seat] -= houseCost(i);
        s.houses[i]++;
        return log(s, seat, s.houses[i] === HOTEL ? 'builds a hotel: {{name}}' : 'builds a house: {{name}}', { name: FIELDS[i].name });
      }
      case 'sell': {
        const i = index(m.i, N);
        if (s.phase === 'buy' || !canSell(s, seat, i)) fail('This cannot be sold right now');
        s.money[seat] += sellPrice(s, i);
        if (s.houses[i]) s.houses[i]--;
        else s.owner[i] = -1;
        log(s, seat, 'sells: {{name}}', { name: FIELDS[i].name });
        if (s.phase === 'debt') settle(s);
        return;
      }
      case 'offer': {
        if (s.phase !== 'roll' && s.phase !== 'end') fail();
        if (s.offers >= MAX_OFFERS) fail('No more offers this turn');
        const to = index(m.to, s.money.length);
        s.offer = readOffer(s, seat, to, m);
        s.offers++;
        return log(s, seat, 'makes {{other}} an offer', { other: to });
      }
      case 'bankrupt': {
        if (s.phase !== 'debt') fail();
        s.out[seat] = true;
        s.owner.forEach((o, i) => {
          if (o === seat) (s.owner[i] = -1), (s.houses[i] = 0);
        });
        log(s, seat, 'is bankrupt');
        const rest = range(s.out.length).filter((p) => !s.out[p]);
        if (rest.length === 1) s.over = { winners: rest, reason: 'All others are bankrupt' };
        else nextTurn(s);
        return;
      }
      case 'end':
        if (s.phase !== 'end') fail();
        if (s.doubles && !s.wait[seat]) s.phase = 'roll';
        else nextTurn(s);
        return;
      default:
        fail();
    }
  },
  view(s, seat) {
    const mine = !s.over && seat === s.turn && !s.offer;
    return {
      fields: FIELDS, groups: GROUPS, levels: LEVELS, owner: s.owner, houses: s.houses, money: s.money, pos: s.pos, wait: s.wait, out: s.out,
      turn: s.turn, phase: s.phase, dice: s.dice, again: s.doubles > 0, offer: s.offer, offersLeft: MAX_OFFERS - s.offers,
      canCounter: !!s.offer && (s.offer.n ?? 0) < MAX_COUNTERS, card: s.card,
      round: s.round, rounds: s.rounds || MAX_ROUNDS, pass: PASS, log: s.log, worth: s.money.map((_, p) => (s.out[p] ? 0 : worth(s, p))),
      base: FIELDS.map((f, i) => (f.kind === 'street' ? baseRent(i) : 0)), cost: FIELDS.map((_, i) => houseCost(i)),
      rent: FIELDS.map((f, i) => (f.price && s.owner[i] >= 0 ? rent(s, i) : null)),
      build: mine && (s.phase === 'roll' || s.phase === 'end') ? range(N).filter((i) => canBuild(s, seat, i)) : [],
      sell: mine && s.phase !== 'buy' ? range(N).filter((i) => canSell(s, seat, i)).map((i) => [i, sellPrice(s, i)]) : [],
      tradable: range(N).filter((i) => s.owner[i] >= 0 && tradable(s, s.owner[i], i)),
    };
  },
  result: (s) => (s.over ? { ...s.over, scores: s.money.map((_, p) => (s.out[p] ? 0 : worth(s, p))) } : null),
  auto(s, seat, rng) {
    if (s.offer) {
      if (gain(s, seat, s.offer) > 0 && s.money[seat] + s.offer.money >= 0) return { t: 'answer', yes: true };
      const o = counter(s, seat, s.offer);
      return o ? { t: 'counter', give: o.give, want: o.want, money: o.money } : { t: 'answer', yes: false };
    }
    const cash = s.money[seat];
    if (s.phase === 'buy') return { t: cash - FIELDS[s.pos[seat]].price! >= 60 ? 'buy' : 'skip' };
    if (s.phase === 'debt') {
      const own = range(N).filter((i) => canSell(s, seat, i));
      if (!own.length) return { t: 'bankrupt' };
      // Zuerst, was am wenigsten Miete bringt
      const v = own.map((i) => -rent(s, i));
      return { t: 'sell', i: own[pick(best(v), rng)] };
    }
    const spots = range(N).filter((i) => canBuild(s, seat, i) && cash - houseCost(i) >= 200);
    if (spots.length) return { t: 'build', i: spots[pick(best(spots.map((i) => baseRent(i))), rng)] };
    // Nicht in jedem Zug fragen, sonst nervt der Computer nach einem Nein
    if (!s.offers && s.round % 4 === seat % 4) {
      const o = idea(s, seat);
      if (o) return { t: 'offer', to: o.to, give: o.give, want: o.want, money: o.money };
    }
    if (s.phase === 'end') return { t: 'end' };
    return { t: s.wait[seat] && s.round < 12 && cash > 400 ? 'free' : 'roll' };
  },
};
