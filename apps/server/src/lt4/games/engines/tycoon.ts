// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Hardware-Tycoon": eine Hardware-Firma von 1975 bis 2028. Alle planen gleichzeitig (forschen, entwickeln, Preise
// setzen, bauen). Haben alle „Weiter“ gedrückt, rechnet der Server ein oder mehrere Quartale ab.
//   Solo    eine Firma gegen erfundene Konkurrenz
//   Versus  jede Person führt eine eigene Firma
//   Koop    alle führen zusammen eine Firma
// Zahlen und Formeln, die auch der Browser für die Vorschau braucht: lib/arcade/tycoon.
import {
  adCost, appeal, appealExtra, bestLevel, buildCost, busyPlaces, canPatch, dlcExtra, dlcPrice, dlcShare, partFaults, patchedDefect, TYCOON_MAX_DLCS, TYCOON_WORK, TycoonWork, updateGain, versionOf, workCost, firstSystem, fitsInto, hasSystems, TycoonPort, canOpenSource, chipFor, colorCost, ecoRate, editionExtra, fansFor, focusMatch, hasColors, hasSpecial, followHype, isComponent, isPlatform, isSoftware, lastPromo, launchCost, marketSize, moreSystems, niceMoney, openSourceFans, placesOf, platformRate, popularity, portCost, reachOf, specialCost, systemsFor,
  rateDesign, labUsed, researching, researchRefund, researchSpeed, researchOf, TycoonHold, sellable, suggestPrice, teamOf, titlesOf,
  TYCOON_BUILDINGS, TYCOON_CAT_IDS, TYCOON_CATS, TYCOON_CLIENTS, TYCOON_COLORS, TYCOON_COMPONENTS, TYCOON_DEVICES, TYCOON_EVENTS, TYCOON_FIRM_NAMES, TYCOON_FOCUS_POINTS, TYCOON_GENRES, TYCOON_INTEREST, TYCOON_LINES,
  TYCOON_MAX_COLORS, TYCOON_MAX_PRODUCTS, TYCOON_PORT_TIME, TYCOON_PROMO_PAUSE, TYCOON_SPECIAL_PAUSE, TYCOON_SYSTEMS, TYCOON_RESEARCH, TYCOON_RIVALS, TYCOON_SEGMENTS, TYCOON_SOFTWARE, TycoonBuilding, TycoonCat, tycoonCat, TycoonDesign, emptyDesign, TycoonLine, TycoonOwn,
  firmExtra, playerMakers, regionReach, reviewOf, TYCOON_CLEAR_RATE, TYCOON_PLAN_RATE, TYCOON_PLAYERS, TYCOON_STORE_RATE, TYCOON_REGIONS, TycoonExhibit, wantsOf, poachCost, TycoonPatent, TycoonPerson, TycoonService,
  tycoonParts, tycoonOthers, supplierShares, supplyLimit, supplyScore, tycoonPrice, TycoonProduct, TycoonSupply, TYCOON_BULK, tycoonScale, tycoonTime, unitCost, upkeep, usualDev, usualLevel, usualTech, withSuppliers,
} from '@docmost/editor-ext';
import { fail, GameEngine, index, log, LogEntry, pick, range, Rng, shuffle } from '../types';
import { applicants, companyMoney, decide, dismiss, exhibit, hire, ignore, invite, join, manageCompany, milestones, openRegion, patent, present, raise, royalties, setPlan, startService } from './tycoon-company';

export interface TycoonDev extends TycoonDesign {
  id: string;
  launch: number;
  /** false = kommt nach der Entwicklung nicht gleich in den Handel */
  sell?: boolean;
  hype?: number;
  left: number;
  total: number;
}
/** Fertige eigene oder zugekaufte Komponente. Ältere Spielstände kennen nur die ersten vier Felder. */
export interface TycoonComponent {
  /** archiviert */
  off?: boolean;
  id: string;
  cat: TycoonCat;
  tech: number;
  name: string;
  defect?: number;
  /** Quartal der Fertigstellung */
  since?: number;
  design?: Pick<TycoonDesign, 'color' | 'parts' | 'focus' | 'clock' | 'platform' | 'on'>;
  ver?: [number, number];
  /** Betriebssysteme: Prozessorfamilien */
  on?: number[];
  /** Zukauf: Lieferfirma, Preis im Vergleich zum Standardteil und was sie bisher daran verdient hat */
  from?: number;
  rate?: number;
  paid?: number;
}
/** Als Open Source verschenktes Programm */
export interface TycoonGift {
  id: string;
  cat: TycoonCat;
  name: string;
  genre?: number;
  on?: number[];
  sold: number;
  since: number;
  /** Quartal der Freigabe */
  q: number;
}
interface Offer {
  id: number;
  cat: TycoonCat;
  client: string;
  units: number;
  price: number;
  /** verlangter Technikstand (Jahr) */
  tech: number;
  until: number;
}
/** Meldung aus der letzten Abrechnung */
interface Note {
  k: string;
  v?: Record<string, string | number>;
  /** gut, schlecht, neutral */
  m: 1 | 0 | -1;
}
export interface TycoonFirm {
  name: string;
  color: string;
  named: boolean;
  /** führt der Computer (aufgegeben) */
  auto: boolean;
  bust: boolean;
  cash: number;
  debt: number;
  brand: number;
  ads: number;
  lab: number;
  studio: number;
  factory: number;
  service: number;
  tech: Partial<Record<TycoonLine, number>>;
  /** joint = Firma, mit der zusammen geforscht wird */
  jobs: { line: TycoonLine; level: number; left: number; total: number; joint?: number; hold?: TycoonHold; places?: number; cost?: number }[];
  dev: TycoonDev[];
  products: TycoonProduct[];
  chips: TycoonComponent[];
  /** Fertig, aber nicht im Handel: zurückgehalten oder aus dem Verkauf genommen. Fehlt wie open und fans in älteren Spielständen */
  archive?: TycoonProduct[];
  open?: TycoonGift[];
  /** laufende Portierungen: Programm und Zielsystem */
  ports?: TycoonPort[];
  /** laufende Patches, Updates und Erweiterungen */
  works?: TycoonWork[];
  fans?: number;
  exp: Partial<Record<TycoonCat, number>>;
  /** Geräte im Umlauf, für Einnahmen aus Spielen und Apps */
  base: Partial<Record<TycoonCat, number>>;
  offers: Offer[];
  /** Quartale in Folge ohne Geld */
  broke: number;
  awards: number;
  /** Abrechnung der letzten Runde */
  report: { revenue: number; units: number; making: number; eco: number; orders: number; running: number; ads: number; interest: number; profit: number; services?: number; patents?: number } | null;
  profits: number[];
  revenues: number[];
  notes: Note[];
  /** Ab hier fehlt alles in älteren Spielständen. Ohne Regionen verkauft die Firma überall. */
  regions?: number[];
  staff?: TycoonPerson[];
  /** Bewerbungen dieses Jahres */
  hires?: TycoonPerson[];
  services?: TycoonService[];
  /** offenes Ereignis, betroffenes Produkt oder Person */
  choice?: { id: string; on?: string | number; name?: string };
  outcome?: { id: string; n: number; bad: boolean; name?: string };
  /** Ereignis -> letztes Quartal */
  seen?: Record<string, number>;
  /** teurere Teile, in Prozent */
  dear?: { until: number; n: number };
  /** Einladungen zur gemeinsamen Forschung */
  invites?: { from: number; line: TycoonLine; level: number; q: number }[];
  /** verkaufte Stück je Art */
  total?: Partial<Record<TycoonCat, number>>;
  goals?: [string, number][];
  museum?: TycoonExhibit[];
  /** ein Eintrag pro Jahr: Firmenwert, Umsatz, Gewinn */
  years: [number, number, number][];
  value: number;
}
interface RivalProduct {
  name: string;
  cat: TycoonCat;
  tech: number;
  price: number;
  since: number;
  units: number;
  /** Teile von anderen Firmen; fehlt, wenn alles Standard ist */
  uses?: TycoonSupply[];
}
interface Rival {
  /** Nummer in TYCOON_RIVALS */
  i: number;
  brand: number;
  products: RivalProduct[];
  models: number;
  cash: number;
  revenues: number[];
  value: number;
  years: number[];
  /** durch Übernahmen dazugekommene Gerätearten */
  more?: TycoonCat[];
}
interface Market {
  units: number;
  revenue: number;
  sums: number[];
  /** Anteile am Umsatz: Firma f0… oder Konkurrenz r0… */
  shares: [string, number][];
}
export interface TycoonState {
  coop: boolean;
  level: string;
  max: number;
  start: number;
  end: number;
  /** laufendes Quartal: Jahr × 4 + 0…3 */
  q: number;
  step: number;
  next: number;
  /** Firma je Platz */
  firmOf: number[];
  ready: boolean[];
  gone: boolean[];
  firms: TycoonFirm[];
  rivals: Rival[];
  patents?: TycoonPatent[];
  /** übernommene oder geschlossene Konkurrenz */
  closed: number[];
  market: Partial<Record<TycoonCat, Market>>;
  news: { q: number; k: string; v?: Record<string, string | number> }[];
  over: boolean;
  log: LogEntry[];
}

const PERIODS: Record<string, [number, number]> = { full: [1975, 2028], early: [1975, 2000], middle: [1990, 2010], late: [2005, 2028] };
const RIVALS: Record<string, number> = { normal: 9, few: 5, many: 14, none: 0 };
/** push = wie stark die Konkurrenz auf Erfolge anderer reagiert */
const LEVELS: Record<string, { cash: number; skill: number; brand: number; extra: number; push: number }> = {
  medium: { cash: 1, skill: 0.5, brand: 4, extra: 0.25, push: 0.6 }, easy: { cash: 1.8, skill: -0.6, brand: -10, extra: 0, push: 0.25 }, hard: { cash: 0.7, skill: 0.9, brand: 12, extra: 0.5, push: 1 },
};
const between = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
export const chance = (rng: Rng, p: number) => rng.int(10_000) < p * 10_000;
const spread = (rng: Rng, a: number, b: number) => a + ((b - a) * rng.int(1001)) / 1000;
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
export const ownOf = (f: TycoonFirm): TycoonOwn => ({ brand: f.brand, factory: f.factory, studio: f.studio, service: f.service, ads: f.ads, exp: f.exp, chips: f.chips, fans: f.fans, products: f.products, open: f.open, revenues: f.revenues, staff: f.staff, regions: f.regions });
/** Wer Komponenten für die Firma f verkauft: die Konkurrenz und die anderen gespielten Firmen */
const makers = (s: TycoonState, f: TycoonFirm) => [...s.rivals, ...playerMakers(s.firms, s.firms.indexOf(f))];
const creditOf = (f: TycoonFirm, t: number) => niceMoney(Math.max(60_000 * tycoonScale(t), 0.35 * Math.max(0, f.value)));
const buildings = (f: TycoonFirm, t: number) => (['lab', 'studio', 'factory', 'service'] as const).reduce((a, b) => a + upkeep(b, f[b], t), 0);
const fixed = (f: TycoonFirm, t: number) => Math.round(2500 * tycoonScale(t) + buildings(f, t));
function valueOf(f: TycoonFirm, t: number) {
  const plant = (['lab', 'studio', 'factory', 'service'] as const).reduce((a, b) => a + range(f[b]).reduce((x, l) => x + buildCost(b, l, t), 0), 0);
  return Math.round(f.cash - f.debt + 0.3 * plant + 6 * Math.max(0, sum(f.profits)) + f.brand * 1200 * tycoonScale(t));
}
const text = (x: unknown, max: number) => (typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, max) : '');
const KINDS: Record<TycoonCat, string> = {
  desktop: 'computers',
  cpu: 'processors',
  console: 'game consoles',
  laptop: 'laptops',
  server: 'servers',
  gpu: 'graphics cards',
  phone: 'cell phones',
  tablet: 'tablets',
  watch: 'smartwatches',
  ram: 'memory modules',
  storage: 'drives',
  display: 'monitors',
  case: 'cases',
  os: 'operating systems',
  psu: 'power supplies',
  periphery: 'keyboards, mice and more',
  software: 'software',
  game: 'video games',
};
export const news = (s: TycoonState, k: string, v?: Record<string, string | number>) => {
  s.news.push({ q: s.q, k, ...(v ? { v } : {}) });
  if (s.news.length > 30) s.news.splice(0, s.news.length - 30);
};

function newFirm(name: string, color: string, t: number, cash: number): TycoonFirm {
  const tech: TycoonFirm['tech'] = {};
  for (const l of TYCOON_RESEARCH) tech[l] = usualLevel(l, t);
  const f: TycoonFirm = {
    name, color, named: false, auto: false, bust: false, cash, debt: 0, brand: 8, ads: 0, lab: 1, studio: 1, factory: 0, service: 0, tech, jobs: [], dev: [], products: [], chips: [],
    exp: {}, base: {}, offers: [], broke: 0, awards: 0, report: null, profits: [], revenues: [], notes: [], years: [], value: 0,
  };
  f.fans = fansFor(0.02, t);
  f.value = valueOf(f, t);
  return f;
}

// --------------------------------------------------------------- Konkurrenz

/** Werbung und Erfahrung der Konkurrenz wachsen mit den Jahren */
/** Wächst jemand der ganzen Konkurrenz davon, strengt sie sich mehr an; liegt sie weit vorn, lässt sie nach. 0 = Gleichstand */
function pressure(s: TycoonState): number {
  const top = Math.max(1, ...s.rivals.map((r) => r.value));
  const best = Math.max(1, ...s.firms.filter((f) => !f.bust).map((f) => f.value));
  return LEVELS[s.level].push * between(Math.log(best / top), -1, 2.5) * between((tycoonTime(s.q) - s.start / 4) / 4, 0, 1);
}
const catsOf = (r: Rival) => [...TYCOON_RIVALS[r.i].cats, ...(r.more ?? [])];
const rivalExtra = (s: TycoonState, r: Rival, t: number) => LEVELS[s.level].extra + pressure(s) + 0.5 * between((t - 1975) / 20, 0, 1) + 0.3 * popularity(r, t);
const rivalAt = (r: Rival, t: number, cat: TycoonCat) => t >= Math.max(tycoonCat(cat).from + (TYCOON_RIVALS[r.i].cats[0] === cat ? 0 : 1), TYCOON_RIVALS[r.i].since?.[cat] ?? 0);
/** Zulieferer und Softwarefirmen zählen getrennt, damit sie den Geräteherstellern keinen Platz wegnehmen */
const branch = (i: number) => teamOf(TYCOON_RIVALS[i].cats[0]);
const ROOM = { device: 0.75, component: 0.9, software: 0.35 };
function rivalProduct(s: TycoonState, r: Rival, cat: TycoonCat, rng: Rng) {
  const info = TYCOON_RIVALS[r.i];
  const t = tycoonTime(s.q);
  r.models++;
  r.products = r.products.filter((p) => p.cat !== cat);
  r.products.push({
    name: `${info.series} ${r.models * 100}`, cat, tech: usualTech(cat, t) + info.skill + LEVELS[s.level].skill + spread(rng, -0.5, 0.9), since: s.q, units: 0,
    price: niceMoney(tycoonPrice(cat, t) * info.price * spread(rng, 0.9, 1.1)),
  });
  // Was andere vormachen, wird nachgebaut, so gut es geht
  const p = r.products[r.products.length - 1];
  const [idol] = s.firms.flatMap((f) => (f.bust ? [] : f.products.filter((x) => x.cat === cat && x.units > 0).map((x) => ({ f, x })))).sort((a, b) => b.x.tech - a.x.tech);
  const gap = idol ? idol.x.tech - p.tech : 0;
  if (gap > 0.3) {
    p.tech += Math.min(1.5, gap) * 0.6 * LEVELS[s.level].push;
    if (gap > 1 && chance(rng, 0.25)) news(s, '{{firm}} copies ideas from {{name}} for the {{copy}}.', { firm: info.name, name: idol.x.name, copy: p.name });
  }
  if (teamOf(cat) === 'device') shop(s, r, r.products[r.products.length - 1], rng);
}
/** Ein neues Gerät bekommt Teile anderer Firmen, wo sie besser sind als die eigenen und der Preis stimmt */
function shop(s: TycoonState, r: Rival, p: RivalProduct, rng: Rng) {
  const t = tycoonTime(s.q);
  const lead = p.tech - usualTech(p.cat, t);
  type Item = Omit<TycoonSupply, 'gain'> & { on?: number[]; tech: number; defect?: number; known: number };
  const items: Item[] = [
    ...s.firms.flatMap((f, i) => (f.bust ? [] : f.products.filter((x) => teamOf(x.cat) === 'component').map((x): Item => ({ cat: x.cat, name: x.name, by: `f${i}`, id: x.id, price: x.price, on: x.on, tech: x.tech, defect: x.defect, known: popularity(ownOf(f), t) })))),
    ...s.rivals.flatMap((o) => (o === r ? [] : o.products.filter((x) => teamOf(x.cat) === 'component').map((x): Item => ({ cat: x.cat, name: x.name, by: `r${o.i}`, price: x.price, tech: x.tech, known: popularity(o, t) })))),
  ];
  const uses: TycoonSupply[] = [];
  for (const [l, w] of tycoonParts(p.cat)) {
    const kind = chipFor(l, p.cat);
    // Was die Firma selbst herstellt, kauft sie nicht
    if (!kind || catsOf(r).includes(kind)) continue;
    const base = TYCOON_LINES[l][usualLevel(l, t)][0] + lead;
    const [best] = items.filter((x) => x.cat === kind && fitsInto(x, p.cat)).map((x) => ({ x, score: supplyScore(x, base, t) })).filter((x) => x.score !== null).sort((a, b) => b.score! - a.score!);
    // Bekannte Firmen kommen leichter ins Geschäft. Untereinander zählt der Vorsprung halb, denn gute Zulieferer sind im üblichen Stand schon enthalten.
    if (!best || !chance(rng, 0.45 + 0.8 * best.x.known)) continue;
    const { cat, name, by, id, price } = best.x;
    uses.push({ cat, name, by, ...(id ? { id } : {}), price, gain: Math.round(w * Math.min(4, best.x.tech - base) * (id ? 1 : 0.5) * 100) / 100 });
    if (id) {
      note(s.firms[Number(by.slice(1))], 1, '{{firm}} builds your {{part}} into the {{name}}.', { firm: TYCOON_RIVALS[r.i].name, part: name, name: p.name });
    }
  }
  if (!uses.length) return;
  p.uses = uses;
  p.tech += sum(uses.map((u) => u.gain));
}
/** Verträge mit gespielten Firmen enden, wenn das Teil nicht mehr verkauft wird oder zu teuer geworden ist */
function endSupplies(s: TycoonState) {
  const t = tycoonTime(s.q);
  for (const r of s.rivals) for (const p of r.products) {
    if (!p.uses) continue;
    p.uses = p.uses.filter((u) => {
      if (u.by[0] !== 'f') return true;
      const f = s.firms[Number(u.by.slice(1))];
      const x = f.products.find((y) => y.id === u.id);
      // Beim Vertragsabschluss galt dieselbe Grenze; Preise fallen mit der Zeit von selbst, darum etwas Spielraum
      if (x && !f.bust && x.price <= Math.max(u.price, supplyLimit(x.cat, x.tech - usualTech(x.cat, t), t))) return true;
      p.tech -= u.gain;
      note(f, -1, '{{firm}} no longer buys your {{part}}.', { firm: TYCOON_RIVALS[r.i].name, part: u.name });
      return false;
    });
    if (!p.uses.length) delete p.uses;
  }
}
/** Firmen kommen und gehen mit der Zeit; jede Branche hat ihre Obergrenze, die bekanntesten kommen zuerst */
function rivalsOf(s: TycoonState, rng: Rng, first = false) {
  const t = tycoonTime(s.q);
  for (const r of [...s.rivals]) {
    if (t <= TYCOON_RIVALS[r.i].to) continue;
    s.rivals = s.rivals.filter((x) => x !== r);
    s.closed.push(r.i);
    news(s, '{{name}} gives up the hardware business.', { name: TYCOON_RIVALS[r.i].name });
  }
  const free = range(TYCOON_RIVALS.length).filter((i) => {
    const x = TYCOON_RIVALS[i];
    return t >= x.from && t <= x.to && !s.closed.includes(i) && !s.rivals.some((r) => r.i === i);
  });
  // Neue Gerätearten zuerst, damit kein Markt ohne Konkurrenz bleibt
  const need = (i: number) => TYCOON_RIVALS[i].cats.filter((c) => t >= Math.max(tycoonCat(c).from, TYCOON_RIVALS[i].since?.[c] ?? 0) && !s.rivals.some((r) => catsOf(r).includes(c))).length * 100 + TYCOON_RIVALS[i].brand;
  const room = (b: keyof typeof ROOM) => Math.round(s.max * ROOM[b]) - s.rivals.filter((r) => branch(r.i) === b).length;
  for (;;) {
    const [i] = free.filter((x) => room(branch(x)) > 0).sort((a, b) => need(b) - need(a) || a - b);
    if (i === undefined) break;
    free.splice(free.indexOf(i), 1);
    const info = TYCOON_RIVALS[i];
    const old = first && t - info.from > 1;
    const r: Rival = { i, brand: between(info.brand + LEVELS[s.level].brand - (old ? 0 : 15), 5, 90), products: [], models: 0, cash: 0, revenues: [], value: 0, years: [] };
    s.rivals.push(r);
    for (const c of info.cats) if (rivalAt(r, t, c)) rivalProduct(s, r, c, rng);
    if (!first) news(s, 'New competitor: {{name}} enters the market.', { name: info.name });
  }
}

/** Preiskampf gegen Marktführer und Übernahmen innerhalb der Konkurrenz */
function react(s: TycoonState, rng: Rng) {
  const push = LEVELS[s.level].push;
  for (const cat of TYCOON_CAT_IDS) {
    const lead = s.market[cat]?.shares.find(([k]) => k[0] === 'f');
    if (!lead || lead[1] < 0.4 || !chance(rng, 0.12 * push)) continue;
    const list = s.rivals.flatMap((r) => r.products.filter((p) => p.cat === cat && p.price > 0.6 * tycoonPrice(cat, tycoonTime(s.q))).map((p) => ({ r, p })));
    if (!list.length) continue;
    const { r, p } = pick(list, rng);
    p.price = niceMoney(p.price * 0.8);
    news(s, 'Price war: {{firm}} sells the {{name}} much cheaper.', { firm: TYCOON_RIVALS[r.i].name, name: p.name });
  }
  if (s.q % 4 !== 1 || pressure(s) < 0.3 || !chance(rng, 0.35)) return;
  // Eine starke Firma schluckt eine schwache derselben Branche
  const order = [...s.rivals].sort((a, b) => b.value - a.value);
  const big = order.slice(0, 3).find((r) => order.filter((x) => branch(x.i) === branch(r.i)).length > 3);
  const small = big && order.filter((x) => branch(x.i) === branch(big.i)).pop();
  if (!big || !small || small.value * 4 > big.value) return;
  s.rivals = s.rivals.filter((r) => r !== small);
  s.closed.push(small.i);
  big.more = [...new Set([...(big.more ?? []), ...catsOf(small).filter((c) => !catsOf(big).includes(c))])];
  big.brand = between(big.brand + 5, 5, 95);
  big.cash += Math.round(small.value * 0.3);
  news(s, '{{firm}} takes over {{name}}.', { firm: TYCOON_RIVALS[big.i].name, name: TYCOON_RIVALS[small.i].name });
}

// ---------------------------------------------------------------- Quartal

export const note = (f: TycoonFirm, m: Note['m'], k: string, v?: Note['v']) => {
  if (f.notes.length < 30) f.notes.push(v ? { k, v, m } : { k, m });
};
/** Nur die letzten Komponenten je Art bleiben im Regal, dazu alles, was noch in Geräten steckt oder verkauft wird */
const SHELF = 3;
function tidy(f: TycoonFirm, cat: TycoonCat) {
  const used = new Set<unknown>([...f.products.map((p) => p.id), ...[...(f.ports ?? []), ...(f.works ?? [])].map((p) => p.id), ...[...f.products, ...f.dev].flatMap((p) => Object.values(p.parts))]);
  const spare = f.chips.filter((c) => c.from === undefined && c.cat === cat && !used.has(c.id));
  const old = new Set(spare.slice(0, Math.max(0, spare.length - SHELF)));
  f.chips = f.chips.filter((c) => !old.has(c));
}
/** Lieferverträge enden, sobald kein Gerät das Teil mehr braucht */
function endContracts(f: TycoonFirm) {
  const used = new Set<unknown>([...f.products, ...f.dev].flatMap((p) => Object.values(p.parts)));
  f.chips = f.chips.filter((c) => c.from === undefined || used.has(c.id));
}
/** Lieferfirmen verdienen an jedem Gerät mit */
function paySuppliers(s: TycoonState, f: TycoonFirm, p: TycoonProduct, units: number, earn: (r: Rival, n: number) => void, sell: (i: number, n: number, cost: number) => void) {
  for (const { chip, cost } of supplierShares(p, tycoonTime(s.q), ownOf(f))) {
    const n = Math.round(units * cost);
    const c = f.chips.find((x) => x.id === chip.id)!;
    c.paid = (c.paid ?? 0) + n;
    const i = chip.from! - TYCOON_PLAYERS;
    if (i >= 0) {
      const maker = s.firms[i];
      const own = maker.products.find((x) => `f${i}-${x.id}` === chip.id);
      if (maker.bust) continue;
      // Ausgelaufene Teile fertigt die Lieferfirma auf Bestellung weiter
      const making = Math.round(Math.min(0.9 * n, own ? units * unitCost(own, tycoonTime(s.q), ownOf(maker)) : 0.7 * n));
      if (own) {
        own.sold += units;
        own.supplied = (own.supplied ?? 0) + units;
        own.earned += n - making;
      }
      sell(i, n, making);
      continue;
    }
    const r = s.rivals.find((x) => x.i === chip.from);
    if (r) earn(r, n);
  }
}
/** Ältestes fliegt heraus, seine Geräte im Umlauf zählen nicht mehr */
const ARCHIVE = 12;
function store(f: TycoonFirm, p: TycoonProduct) {
  f.archive = [...(f.archive ?? []), p];
  if (f.archive.length > ARCHIVE) forget(f, f.archive.shift()!);
}
function forget(f: TycoonFirm, p: TycoonProduct) {
  if (p.live) f.base[p.cat] = Math.max(0, (f.base[p.cat] ?? 0) - p.live);
}
/** Komponente für neue Entwürfe ausblenden oder zurückholen */
function hide(f: TycoonFirm, id: unknown, off: boolean) {
  const c = f.chips.find((x) => x.id === id && x.from === undefined);
  if (c && off) c.off = true;
  else if (c) delete c.off;
  return !!c;
}
function archive(f: TycoonFirm, p: TycoonProduct, t: number) {
  f.products = f.products.filter((x) => x !== p);
  const { plan: _plan, stock, missed: _missed, ...rest } = p;
  // Restposten gehen im Ausverkauf weg
  if (stock) {
    const money = Math.round(stock * unitCost(p, t, ownOf(f)) * TYCOON_CLEAR_RATE);
    f.cash += money;
    note(f, 0, 'Clearance sale: {{n}} units of {{name}} bring in {{money}}.', { n: stock, name: p.name, money });
  }
  store(f, { ...rest, units: 0, out: true });
  hide(f, p.id, true);
}
/** Was sich portieren lässt: Programme und Betriebssysteme, auch solche nur für eigene Geräte */
const portable = (f: TycoonFirm, id: unknown) => [...f.products, ...(f.archive ?? []), ...f.chips].find((x) => x.id === id);
function work(s: TycoonState, f: TycoonFirm) {
  // Nach einer Verkleinerung des Labors geben Forschungen mit mehreren Plätzen welche ab
  for (let j; labUsed(f.jobs) > f.lab && (j = researching(f.jobs).find((x) => (x.places ?? 1) > 1)); ) j.places!--;
  for (const j of researching(f.jobs)) {
    j.left = Math.max(0, Math.round((j.left - researchSpeed(j.places)) * 100) / 100);
    if (j.left > 0) continue;
    patent(s, f, j.line, j.level);
    f.tech[j.line] = Math.max(f.tech[j.line] ?? 0, j.level);
    note(f, 1, 'Research finished: {{tech}}', { tech: TYCOON_LINES[j.line][j.level][1] });
  }
  f.jobs = f.jobs.filter((j) => {
    // Während der Pause zum Standardteil geworden: Weiterforschen lohnt nicht mehr
    const late = j.left > 0 && !!j.hold && bestLevel(j.line, tycoonTime(s.q), f.tech) >= j.level;
    if (late) note(f, 0, 'Paused research has ended, the technology is now a standard part: {{tech}}', { tech: TYCOON_LINES[j.line][j.level][1] });
    return j.left > 0 && !late;
  });
  for (const j of f.jobs) if (j.hold === 'wait' && labUsed(f.jobs) < f.lab) {
    resume(f, j.line);
    note(f, 0, 'Research continues: {{tech}}', { tech: TYCOON_LINES[j.line][j.level][1] });
  }
  for (const d of f.dev) {
    if (--d.left > 0) continue;
    // Bewertet wird, was am Ende herauskommt: Wer lange braucht, bringt ältere Technik
    const { left: _l, total: _t, sell, follow, prev, ...design } = d;
    const rated = rateDesign(design, tycoonTime(s.q), ownOf(f));
    const r = { tech: Math.round(rated.tech * 100) / 100, defect: Math.round(rated.defect * 1e4) / 1e4 };
    f.exp[d.cat] = Math.min(6, (f.exp[d.cat] ?? 0) + 1);
    if (teamOf(d.cat) === 'component') {
      const { color, parts, focus, clock, platform, on } = design;
      f.chips.push({ id: d.id, cat: d.cat, tech: r.tech, name: d.name, defect: r.defect, since: s.q, ...(on ? { on } : {}), design: { color, parts, focus, clock, ...(platform === undefined ? {} : { platform }), ...(on ? { on } : {}) } });
      tidy(f, d.cat);
      if (sell === false) {
        note(f, 1, '{{name}} is ready for your devices', { name: d.name });
        continue;
      }
    }
    const product: TycoonProduct = { ...design, tech: r.tech, defect: r.defect, since: s.q, sold: 0, earned: 0, units: 0 };
    if (sell === false) {
      store(f, product);
      note(f, 1, '{{name}} is finished and waits in the archive', { name: d.name });
      continue;
    }
    f.products.push(product);
    present(s, f, product);
    // Eine neue Fassung löst die alte ab
    const old = follow === 'version' && isSoftware(d.cat) && f.products.find((p) => p.id === prev);
    if (old) archive(f, old, tycoonTime(s.q));
    note(f, 1, '{{name}} is on the market', { name: d.name });
    news(s, '{{firm}} presents: {{name}}', { firm: f.name, name: d.name });
  }
  f.dev = f.dev.filter((d) => d.left > 0);
  for (const x of f.ports ?? []) {
    if (--x.left > 0) continue;
    const p = portable(f, x.id);
    if (!p) continue;
    const on = [...(p.on ?? []), x.to].sort((a, b) => a - b);
    // Ein Betriebssystem kann zugleich im Handel und als Bauteil im Regal sein
    for (const y of [...f.products, ...(f.archive ?? []), ...(f.open ?? []), ...f.chips]) if (y.id === x.id) y.on = on;
    const kept = f.chips.find((y) => y.id === x.id)?.design;
    if (kept) kept.on = on;
    note(f, 1, 'Port finished: {{name}} now also runs on {{system}}', { name: p.name, system: TYCOON_SYSTEMS[x.to].name });
  }
  f.ports = f.ports?.filter((x) => x.left > 0);
  for (const w of f.works ?? []) if (--w.left <= 0) finishWork(s, f, w);
  f.works = f.works?.filter((w) => w.left > 0);
}
/** Entwurf zu etwas Fertigem, auch zu einem Betriebssystem, das nur in eigenen Geräten steckt */
function designOf(f: TycoonFirm, id: unknown): (TycoonDesign & { tech: number; defect: number; ver?: [number, number] }) | undefined {
  const x = portable(f, id);
  if (!x) return undefined;
  if ('focus' in x) return x;
  return x.design && { ...x.design, cat: x.cat, name: x.name!, price: 0, tech: x.tech, defect: x.defect!, ver: x.ver };
}
function finishWork(s: TycoonState, f: TycoonFirm, w: TycoonWork) {
  const t = tycoonTime(s.q);
  const d = designOf(f, w.id);
  if (!d) return;
  if (w.kind === 'dlc') {
    const p = [...f.products, ...(f.archive ?? [])].find((x) => x.id === w.id)!;
    p.dlcs = [...(p.dlcs ?? []), { name: w.name!, price: w.price!, q: s.q, sold: 0, earned: 0 }];
    // Geschenke merken sich die Leute
    if (!w.price) f.fans = f.fans! + Math.round(0.25 * openSourceFans(f, p, s.q));
    note(f, 1, 'Expansion finished: {{name}} for {{game}}', { name: w.name!, game: p.name });
    news(s, '{{firm}} presents: {{name}}', { firm: f.name, name: w.name! });
    return;
  }
  const [updates, patches] = d.ver ?? [0, 0];
  const ver: [number, number] = w.kind === 'update' ? [updates + 1, 0] : [updates, patches + 1];
  const gain = w.kind === 'update' ? updateGain(d, t, f.tech, ownOf(f)) : 0;
  const defect = Math.round((w.kind === 'patch' ? patchedDefect(d.defect) : d.defect * 0.85) * 1e4) / 1e4;
  // Geräte mit diesem Betriebssystem bekommen die neue Fassung auch
  const devices = [...f.products, ...(f.archive ?? [])].filter((p) => p.parts.os === w.id);
  const before = devices.map((p) => partFaults(p, ownOf(f)));
  for (const x of [...f.products, ...(f.archive ?? []), ...f.chips]) if (x.id === w.id) Object.assign(x, { tech: Math.round((d.tech + gain) * 100) / 100, defect, ver, ...('review' in x && x.review ? { review: reviewOf({ ...x, tech: d.tech + gain, defect }, t) } : {}) });
  devices.forEach((p, i) => {
    p.tech = Math.round((p.tech + gain * tycoonParts(p.cat).find(([l]) => l === 'os')![1]) * 100) / 100;
    p.defect = Math.round(Math.min(p.defect, ((p.defect - 0.004) * partFaults(p, ownOf(f))) / before[i] + 0.004) * 1e4) / 1e4;
  });
  note(f, 1, '{{name}} is now version {{version}}', { name: d.name, version: versionOf(ver) });
}
/** Erweiterungen kaufen nur Leute, die das Spiel schon haben, die meisten gleich am Anfang */
function sellDlcs(p: TycoonProduct, t: number): number {
  let money = 0;
  p.dlcs?.forEach((d, i) => {
    const units = Math.max(0, Math.round((p.sold * dlcShare(p.tech, d.price, i, t) - d.sold) * 0.4));
    d.sold += units;
    d.earned += units * d.price;
    money += units * d.price;
  });
  p.earned += money;
  return money;
}

function quarter(s: TycoonState, rng: Rng) {
  const t = tycoonTime(s.q);
  const alive = s.firms.filter((f) => !f.bust);
  for (const e of TYCOON_EVENTS) if (Math.round(e.at * 4) === s.q) news(s, e.text);
  for (const c of TYCOON_CAT_IDS) if (TYCOON_CATS[c].from * 4 === s.q && s.q > s.start) news(s, `${{ device: 'New kind of device', component: 'Now also sold separately', software: 'New market' }[teamOf(c)]}: ${KINDS[c]}`);
  for (const f of alive) {
    f.fans ??= fansFor(popularity(f, t), t);
    if (f.auto) manage(s, f, rng);
    work(s, f);
    endContracts(f);
  }
  rivalsOf(s, rng);
  react(s, rng);
  endSupplies(s);
  for (const r of s.rivals) {
    const info = TYCOON_RIVALS[r.i];
    for (const c of catsOf(r)) {
      if (!rivalAt(r, t, c)) continue;
      const p = r.products.find((x) => x.cat === c);
      if (!p || (s.q - p.since >= 4 && chance(rng, (s.q - p.since - 2) / 9))) rivalProduct(s, r, c, rng);
      else if ((s.q - p.since) % 4 === 3) p.price = niceMoney(p.price * 0.93);
    }
    r.brand = between(r.brand + spread(rng, -0.8, 0.8) + (info.brand + LEVELS[s.level].brand - r.brand) * 0.05, 5, 90);
  }

  const income = new Map<string, number>();
  const earn = (key: string, n: number) => income.set(key, (income.get(key) ?? 0) + n);
  // Wer einen Markt beherrscht, bekommt Gegenwind: Die Konkurrenz wirbt und verbessert ihre Geräte
  const fight = Object.fromEntries(TYCOON_CAT_IDS.map((c) => [c, sum((s.market[c]?.shares ?? []).filter(([k]) => k[0] === 'f').map((x) => x[1]))]));
  const acc = s.firms.map(() => ({ revenue: 0, units: 0, supplied: 0, making: 0, eco: 0, orders: 0, faults: 0 }));
  for (const f of s.firms) for (const p of f.products) if (p.supplied) p.supplied = 0;
  s.market = {};
  for (const cat of TYCOON_CAT_IDS) {
    const size = marketSize(cat, t);
    if (!size) continue;
    type Item = { key: string; f: number; p: { units: number }; price: number; reach: number; at: (seg: number) => number };
    const items: Item[] = [
      ...s.firms.flatMap((f, i) => (f.bust ? [] : f.products.filter((p) => p.cat === cat).map((p): Item => {
        const extra = appealExtra(ownOf(f), p, s.q - p.since, t, s.q - (p.promo ?? p.since)) + editionExtra(p, s.q) + dlcExtra(p, s.q) + firmExtra(ownOf(f), p, s.q - p.since, t);
        return { key: `f${i}`, f: i, p, price: p.price, reach: reachOf(p, t) * regionReach(ownOf(f), cat, t), at: (g) => appeal({ cat, tech: p.tech, price: p.price, brand: f.brand, match: focusMatch(p, g), extra }, g, t) };
      }))),
      ...s.rivals.flatMap((r) => r.products.filter((p) => p.cat === cat).map((p): Item => (
        { key: `r${r.i}`, f: -1, p, price: p.price, reach: 1, at: (g) => appeal({ cat, tech: p.tech, price: p.price, brand: r.brand, match: 0.8, extra: rivalExtra(s, r, t) + fight[cat] }, g, t) }
      ))),
    ];
    for (const x of items) x.p.units = 0;
    const m: Market = { units: 0, revenue: 0, sums: [], shares: [] };
    TYCOON_SEGMENTS.forEach((seg, g) => {
      // Viele ähnliche Geräte einer Firma nehmen sich gegenseitig die Kundschaft weg
      const pull = new Map<string, number>();
      const force = items.map((x) => Math.pow(x.at(g), 3));
      items.forEach((x, i) => pull.set(x.key, (pull.get(x.key) ?? 0) + force[i]));
      const firm = new Map([...pull].map(([k, v]) => [k, Math.cbrt(v)]));
      const total = sum([...firm.values()]);
      m.sums.push(Math.round(total * 1000) / 1000);
      items.forEach((x, i) => {
        if (!force[i]) return;
        const units = (size * seg.part * firm.get(x.key)! * (force[i] / pull.get(x.key)!)) / (tycoonOthers(t) + total);
        x.p.units += units * x.reach;
      });
    });
    const by = new Map<string, number>();
    for (const x of items) {
      x.p.units = Math.round(x.p.units);
      const goods = x.f < 0 ? null : (x.p as TycoonProduct);
      const demand = x.p.units;
      if (goods?.plan !== undefined || goods?.stock) x.p.units = Math.min(demand, (goods.stock ?? 0) + (goods.plan ?? demand));
      const money = x.p.units * x.price;
      m.units += x.p.units;
      m.revenue += money;
      by.set(x.key, (by.get(x.key) ?? 0) + money);
      earn(x.key, money);
      if (x.f < 0) {
        for (const u of (x.p as RivalProduct).uses ?? []) {
          const i = Number(u.by.slice(1));
          if (u.by[0] === 'r') {
            if (s.rivals.some((r) => r.i === i)) earn(u.by, Math.round(x.p.units * u.price * TYCOON_BULK));
            continue;
          }
          // Die gespielte Firma stellt das Teil her und verkauft es zum Mengenpreis
          const own = s.firms[i].products.find((y) => y.id === u.id);
          if (!own) continue;
          const got = Math.round(x.p.units * own.price * TYCOON_BULK);
          const cost = Math.round(x.p.units * unitCost(own, t, ownOf(s.firms[i])));
          acc[i].revenue += got;
          acc[i].supplied += x.p.units;
          acc[i].making += cost;
          own.supplied = (own.supplied ?? 0) + x.p.units;
          own.sold += x.p.units;
          own.earned += got - cost;
          earn(u.by, got);
        }
        continue;
      }
      const f = s.firms[x.f];
      const p = x.p as TycoonProduct;
      const a = acc[x.f];
      // Nach Bedarf entsteht genau so viel, wie gekauft wird; feste Mengen sind billiger, können aber liegen bleiben
      const left = (p.stock ?? 0) + (p.plan ?? Math.max(0, p.units - (p.stock ?? 0))) - p.units;
      const made = p.plan ?? Math.max(0, p.units - (p.stock ?? 0));
      const each = unitCost(p, t, ownOf(f)) * (1 + (f.dear && f.dear.until > s.q ? f.dear.n / 100 : 0));
      const making = Math.round(made * each * (p.plan === undefined ? 1 : TYCOON_PLAN_RATE) + p.units * each * 1.5 * p.defect + left * each * TYCOON_STORE_RATE);
      if (left) p.stock = left;
      else delete p.stock;
      if (demand > p.units) {
        p.missed = demand - p.units;
        note(f, -1, 'Sold out: {{n}} people wanted {{name}} and got none.', { n: p.missed, name: p.name });
      } else delete p.missed;
      a.revenue += money;
      a.units += p.units;
      a.making += making;
      paySuppliers(s, f, p, p.units, (r, n) => earn(`r${r.i}`, n), (i, n, cost) => {
        acc[i].revenue += n;
        acc[i].making += cost;
        acc[i].supplied += p.units;
        earn(`f${i}`, n);
      });
      a.faults += p.units * p.defect;
      p.sold += p.units;
      p.earned += money - making;
      const more = sellDlcs(p, t);
      a.revenue += more;
      earn(x.key, more);
      f.base[cat] = Math.round((f.base[cat] ?? 0) + p.units);
      f.total = { ...f.total, [cat]: (f.total?.[cat] ?? 0) + p.units };
      if (p.units && p.defect > 0.045 && chance(rng, 0.05)) {
        const cost = niceMoney(0.25 * making);
        a.making += cost;
        f.brand = Math.max(0, f.brand - 4);
        f.fans = Math.round(f.fans! * 0.9);
        note(f, -1, 'Recall: {{name}} has too many faults. Repairs cost {{money}}.', { name: p.name, money: cost });
      }
    }
    m.shares = [...by].map(([k, v]): [string, number] => [k, m.revenue ? Math.round((v / m.revenue) * 1000) / 1000 : 0]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 12);
    s.market[cat] = m;
  }

  const fees = royalties(s);
  const industry = Math.max(1, sum([...income.values()]));
  s.firms.forEach((f, i) => {
    if (f.bust) return;
    const a = acc[i];
    let open = 0;
    for (const cat of Object.keys(f.base) as TycoonCat[]) {
      f.base[cat] = Math.round(f.base[cat]! * 0.92);
      if (!isPlatform(cat)) continue;
      const mine = [...f.products, ...(f.archive ?? [])].filter((p) => p.cat === cat);
      // Für Geräte ohne eigene Angabe (ältere Spielstände, Vergessenes) gelten Lizenzen
      let rest = f.base[cat]!;
      let paying = 0;
      for (const p of mine) {
        p.live = Math.round(((p.live ?? 0) + p.units) * 0.92);
        rest -= p.live;
        paying += p.live * platformRate(p.platform, titlesOf(ownOf(f), cat));
        if (p.platform === 2) open += p.units;
      }
      const soft = Math.max(0, ...f.products.filter((p) => p.cat === cat).map((p) => p.focus[3]));
      a.eco += Math.round((Math.max(0, rest) + paying) * ecoRate(cat) * tycoonPrice(cat, t) * (0.4 + 0.12 * soft));
    }
    const ads = adCost(f.ads, t, a.revenue);
    // Vertrieb und Verwaltung wachsen mit dem Umsatz
    const company = companyMoney(s, f, a.revenue);
    const run = fixed(f, t) + Math.round(a.revenue * 0.14) + company.cost;
    const interest = Math.round(f.debt * TYCOON_INTEREST);
    const profit = a.revenue + a.eco + company.income + fees[i] - a.making - run - ads - interest;
    f.cash += profit;
    const old = f.report;
    f.report = {
      revenue: (old?.revenue ?? 0) + a.revenue, units: (old?.units ?? 0) + a.units + a.supplied, making: (old?.making ?? 0) + a.making, eco: (old?.eco ?? 0) + a.eco, orders: old?.orders ?? 0,
      running: (old?.running ?? 0) + run, ads: (old?.ads ?? 0) + ads, interest: (old?.interest ?? 0) + interest, profit: (old?.profit ?? 0) + profit,
      services: (old?.services ?? 0) + company.income, patents: (old?.patents ?? 0) + fees[i],
    };
    f.profits = [...f.profits, profit].slice(-4);
    f.revenues = [...f.revenues, a.revenue + a.eco].slice(-4);
    // Bekanntheit folgt langsam dem Umsatz, der Qualität und der Werbung
    const reach = 88 * Math.pow(Math.min(1, a.revenue / industry), 0.35);
    const lead = f.products.length ? sum(f.products.map((p) => p.units * between(p.tech - usualTech(p.cat, t), -6, 3))) / Math.max(1, a.units) : 0;
    const goal = between(reach + 3 * lead - 250 * Math.max(0, a.faults / Math.max(1, a.units) - 0.02) + 5 * f.ads + 2 * f.service + 1.5 * f.awards, 2, 97);
    f.brand = Math.round((f.brand + (goal - f.brand) * (goal > f.brand ? 0.07 : 0.045)) * 100) / 100;
    // Fans kommen durch Ansehen, Service, offene Plattformen und verschenkte Programme. Mängel vertreiben sie, Treue verfliegt langsam.
    const popular = between(0.4 * (f.brand / 100) + 0.015 * f.service + 0.02 * Math.min(5, f.open?.length ?? 0) + 0.08 * (open / Math.max(1, a.units)) - 2 * Math.max(0, a.faults / Math.max(1, a.units) - 0.02), 0.01, 0.6);
    const wanted = fansFor(popular, t);
    f.fans = Math.round(f.fans! + (wanted - f.fans!) * (wanted > f.fans! ? 0.1 : 0.03));
    if (f.cash < 0) {
      const more = Math.min(-f.cash, creditOf(f, t) - f.debt);
      if (more > 0) {
        f.cash += more;
        f.debt += more;
        note(f, -1, 'The money ran out. The bank lends {{money}}.', { money: Math.round(more) });
      }
    }
    f.broke = f.cash < 0 ? f.broke + 1 : 0;
    f.value = valueOf(f, t);
    if (f.broke >= 3) {
      Object.assign(f, { bust: true, dev: [], jobs: [], offers: [], value: Math.min(0, f.value) });
      s.firmOf.forEach((x, seat) => x === i && log(s, seat, 'is bankrupt'));
      news(s, '{{name}} is bankrupt.', { name: f.name });
      return;
    }
    if (f.broke) note(f, -1, 'You are out of money and credit. After three such quarters the company is bankrupt.');
    offers(s, f, rng);
  });
  for (const r of s.rivals) {
    const got = income.get(`r${r.i}`) ?? 0;
    r.revenues = [...r.revenues, got].slice(-4);
    r.cash += Math.round(got * 0.07);
    r.value = Math.round(r.cash + sum(r.revenues) * 0.9 + r.brand * 1200 * tycoonScale(t));
  }
  s.firms.forEach(exhibit);
  milestones(s);
  if (s.q % 4 === 3) endOfYear(s);
}

function offers(s: TycoonState, f: TycoonFirm, rng: Rng) {
  f.offers = f.offers.filter((o) => o.until > s.q);
  if (f.offers.length > 1 || !chance(rng, 0.22)) return;
  const t = tycoonTime(s.q);
  const cats = [...new Set([...f.products, ...f.dev.filter((d) => !isComponent(d.cat))].map((p) => p.cat))].filter((c) => s.market[c] && c !== 'game');
  if (!cats.length) return;
  const cat = pick(cats, rng);
  // Große Firmen bekommen große Aufträge
  const usual = sum(f.products.filter((p) => p.cat === cat).map((p) => p.units));
  const units = niceMoney(Math.max(marketSize(cat, t) * spread(rng, 0.004, 0.02), usual * spread(rng, 0.1, 0.5)) + 10);
  f.offers.push({
    id: s.next++, cat, client: pick(TYCOON_CLIENTS, rng), units, price: niceMoney(tycoonPrice(cat, t) * spread(rng, 0.85, 1.25)),
    tech: Math.round((usualTech(cat, t) + spread(rng, -2.5, 0.8)) * 10) / 10, until: s.q + 5,
  });
  note(f, 0, 'New order inquiry: {{client}}', { client: f.offers[f.offers.length - 1].client });
}

function endOfYear(s: TycoonState) {
  const year = Math.floor(s.q / 4);
  const t = tycoonTime(s.q);
  // Auszeichnung für die beste Technik, die sich auch verkauft
  const all = [
    ...s.firms.flatMap((f) => (f.bust ? [] : f.products.map((p) => ({ f, cat: p.cat, name: p.name, by: f.name, fresh: s.q - p.since < 6 && p.units > 0, n: p.tech - usualTech(p.cat, t) + 2 * focusMatch(p, 1) })))),
    ...s.rivals.flatMap((r) => r.products.map((p) => ({ f: null, cat: p.cat, name: p.name, by: TYCOON_RIVALS[r.i].name, fresh: s.q - p.since < 6 && p.units > 0, n: p.tech - usualTech(p.cat, t) + 1.6 }))),
  ].filter((x) => x.fresh).sort((a, b) => b.n - a.n);
  const best = all.find((x) => !isComponent(x.cat));
  if (best) {
    news(s, 'Hardware of the year {{year}}: {{name}} by {{firm}}', { year, name: best.name, firm: best.by });
    if (best.f) {
      best.f.awards++;
      best.f.brand = Math.min(97, best.f.brand + 5);
      note(best.f, 1, 'Award: {{name}} is hardware of the year!', { name: best.name });
    }
  }
  const game = all.find((x) => x.cat === 'game');
  if (game) {
    news(s, 'Game of the year {{year}}: {{name}} by {{firm}}', { year, name: game.name, firm: game.by });
    if (game.f) {
      game.f.fans = Math.round(game.f.fans! * 1.08);
      note(game.f, 1, 'Award: {{name}} is game of the year!', { name: game.name });
    }
  }
  for (const f of s.firms) f.years.push([Math.round(f.value), Math.round(sum(f.revenues)), Math.round(sum(f.profits))]);
  for (const r of s.rivals) r.years = [...r.years, r.value].slice(-60);
}

function advance(s: TycoonState, rng: Rng) {
  for (const f of s.firms) {
    f.notes = [];
    delete f.outcome;
    ignore(s, f, rng);
    // Einladungen gelten bis zum Ende der nächsten Runde
    f.invites = f.invites?.filter((x) => x.q >= s.q);
    f.report = null;
  }
  for (let i = 0; i < s.step && !s.over; i++) {
    quarter(s, rng);
    s.q++;
    if (s.q >= s.end || s.firms.every((f) => f.bust)) s.over = true;
    if (s.q % 4 === 0) for (const f of s.firms) if (!f.bust) applicants(s, f, rng);
  }
  if (!s.over) for (const f of s.firms) raise(s, f, rng);
  s.ready = s.gone.map((g, seat) => g || s.firms[s.firmOf[seat]].bust);
  // Sind nur noch Computer übrig, ist die Partie zu Ende
  if (s.ready.every(Boolean)) s.over = true;
}

// ---------------------------------------------------------------- Aktionen

export function pay(f: TycoonFirm, n: number) {
  if (n > f.cash) fail('Not enough money');
  f.cash -= n;
}
/** Laufende Forschung anhalten, der Fortschritt bleibt erhalten */
function pause(f: TycoonFirm, line: unknown, hold: TycoonHold) {
  const j = researching(f.jobs).find((x) => x.line === line);
  if (!j) fail();
  j!.hold = hold;
}
/** Platz im Labor schaffen: Die genannte Forschung gibt einen ihrer Plätze ab. Hat sie nur einen, pausiert sie und läuft später von selbst weiter. */
function makeRoom(f: TycoonFirm, instead: unknown) {
  if (instead !== undefined && labUsed(f.jobs) >= f.lab) {
    const j = researching(f.jobs).find((x) => x.line === instead);
    if ((j?.places ?? 1) > 1) j!.places!--;
    else pause(f, instead, 'wait');
  }
  if (labUsed(f.jobs) >= f.lab) fail('All labs are busy');
}
function resume(f: TycoonFirm, line: unknown, instead?: unknown) {
  const j = f.jobs.find((x) => x.line === line && x.hold);
  if (!j) fail();
  makeRoom(f, instead);
  // Die früheren Plätze zurück, soweit noch frei
  if (j!.places) j!.places = Math.min(j!.places, f.lab - labUsed(f.jobs));
  delete j!.hold;
}
/** Forschung abbrechen: ein Teil des Geldes kommt zurück, der Fortschritt ist verloren */
function abandon(s: TycoonState, f: TycoonFirm, line: unknown) {
  const j = f.jobs.find((x) => x.line === line);
  if (!j) fail();
  f.cash += researchRefund(j!, tycoonTime(s.q), f.lab, ownOf(f));
  f.jobs = f.jobs.filter((x) => x !== j);
}
/** Mehr Laborplätze machen eine Forschung schneller fertig */
function setPlaces(f: TycoonFirm, line: unknown, n: unknown) {
  const j = researching(f.jobs).find((x) => x.line === line);
  if (!j || !Number.isInteger(n) || (n as number) < 1) fail();
  if ((n as number) > (j!.places ?? 1) && labUsed(f.jobs) - (j!.places ?? 1) + (n as number) > f.lab) fail('All labs are busy');
  j!.places = n as number;
}
function research(s: TycoonState, f: TycoonFirm, line: TycoonLine, instead?: unknown) {
  const t = tycoonTime(s.q);
  if (!TYCOON_RESEARCH.includes(line) || f.jobs.some((j) => j.line === line)) fail();
  const level = bestLevel(line, t, f.tech) + 1;
  const r = researchOf(line, level, t, f.lab, ownOf(f));
  if (!r) fail('This technology is still too far away');
  if (r!.cost > f.cash) fail('Not enough money');
  makeRoom(f, instead);
  pay(f, r!.cost);
  f.jobs.push({ line, level, left: r!.time, total: r!.time, cost: r!.cost });
}
/** Vorgänger, auch aus dem Archiv oder schon verschenkt */
const forerunner = (f: TycoonFirm, id: unknown) => [...f.products, ...(f.archive ?? []), ...(f.open ?? [])].find((p) => p.id === id);
/** Prüft einen Entwurf vollständig, bevor er in den Spielstand kommt */
function checkDesign(s: TycoonState, f: TycoonFirm, raw: any): TycoonDesign {
  const t = tycoonTime(s.q);
  const cat = raw?.cat as TycoonCat;
  if (!TYCOON_CAT_IDS.includes(cat) || (t < tycoonCat(cat).from && teamOf(cat) !== 'component')) fail();
  const name = text(raw.name, 28);
  if (!name) fail('Please enter a name');
  if (!/^#[0-9a-f]{6}$/i.test(raw.color)) fail();
  const focus = Array.isArray(raw.focus) ? (raw.focus as unknown[]).map((x) => index(x, TYCOON_FOCUS_POINTS + 1)) : [];
  if (focus.length !== 4 || sum(focus) !== TYCOON_FOCUS_POINTS) fail('Distribute all 10 development points');
  const parts: TycoonDesign['parts'] = {};
  for (const [l] of tycoonParts(cat)) {
    const p = raw.parts?.[l];
    if (typeof p === 'string') {
      if (!withSuppliers(ownOf(f), makers(s, f), t).chips.some((c) => c.id === p && c.cat === chipFor(l, cat) && fitsInto(c, cat))) fail();
      parts[l] = p;
    } else parts[l] = index(p, bestLevel(l, t, f.tech) + 1);
  }
  const d: TycoonDesign = { name, cat, color: raw.color.toLowerCase(), parts, focus, clock: 1 + index(Number(raw.clock) - 1, 5), price: price(raw.price) };
  if (TYCOON_GENRES[cat]) d.genre = index(raw.genre ?? 0, TYCOON_GENRES[cat]!.length);
  if (hasSystems(cat)) {
    const can = systemsFor(cat, t);
    if (raw.on !== undefined && (!Array.isArray(raw.on) || !raw.on.length || raw.on.some((x: unknown) => !can.includes(x as number)))) fail();
    d.on = can.filter((x) => (raw.on ?? [firstSystem(cat, t)]).includes(x));
    if (d.on.some((x) => d.on!.includes(TYCOON_SYSTEMS[x].not!))) fail('Server software does not run on computers');
  }
  if (isPlatform(cat)) d.platform = index(raw.platform ?? 1, 3) as TycoonDesign['platform'];
  if (raw.follow !== undefined) {
    const prev = forerunner(f, raw.prev);
    if (prev?.cat !== cat || !(raw.follow === 'version' || (raw.follow === 'sequel' && cat === 'game'))) fail();
    d.follow = raw.follow;
    d.prev = prev!.id;
    // Eine neue Fassung bleibt bei ihrer Richtung
    if (d.follow === 'version' && d.genre !== undefined) d.genre = prev!.genre ?? 0;
    // und läuft überall, wo die alte lief
    if (d.follow === 'version' && isSoftware(cat)) d.on = prev!.on ?? [0, ...moreSystems(cat, [0], t)];
  }
  return d;
}
function price(x: unknown): number {
  if (typeof x !== 'number' || !Number.isFinite(x) || x < 1 || x > 1_000_000) fail('Please enter a price');
  return Math.round(x as number);
}
const onSale = (f: TycoonFirm) => f.products.length + f.dev.filter((d) => d.sell !== false).length;
function checkRoom(f: TycoonFirm) {
  if (onSale(f) >= TYCOON_MAX_PRODUCTS) fail('Too many products. Archive an old one first.');
}
function develop(s: TycoonState, f: TycoonFirm, d: TycoonDesign, launch: number, sell = true) {
  const t = tycoonTime(s.q);
  const team = teamOf(d.cat);
  if (busyPlaces(f, team) >= placesOf(team, f.studio)) fail('The studio is busy');
  if (sell && !sellable(d.cat, t, f.tech)) fail('Your research is not far enough to sell this component separately');
  if (sell) checkRoom(f);
  const own = withSuppliers(ownOf(f), makers(s, f), t);
  const r = rateDesign(d, t, own);
  const show = sell ? launch : 0;
  pay(f, r.dev + launchCost(show, r.dev));
  // Zugekaufte Teile bleiben lieferbar, auch wenn die Konkurrenz längst etwas Neueres hat
  for (const c of own.chips) if (c.from !== undefined && !f.chips.includes(c as TycoonComponent) && Object.values(d.parts).includes(c.id)) f.chips.push(c as TycoonComponent);
  const prev = d.follow && forerunner(f, d.prev);
  f.dev.push({ ...d, id: `p${s.next++}`, launch: show, left: r.time, total: r.time, ...(sell ? {} : { sell }), ...(prev ? { hype: followHype(d.follow!, prev, s.q + r.time) } : {}) });
}
/** Bringt etwas Fertiges in den Handel: aus dem Archiv oder eine eigene Komponente aus dem Regal */
function market(s: TycoonState, f: TycoonFirm, id: unknown, cost: number, launch: number) {
  const kept = f.archive?.find((x) => x.id === id);
  const c = f.chips.find((x) => x.id === id);
  if (!kept && (!c?.design || [...f.products, ...(f.open ?? [])].some((p) => p.id === id))) fail();
  const cat = (kept ?? c!).cat;
  if (!sellable(cat, tycoonTime(s.q), f.tech)) fail('Your research is not far enough to sell this component separately');
  checkRoom(f);
  pay(f, launchCost(launch, usualDev(cat, tycoonTime(s.q), ownOf(f))));
  if (kept) {
    f.archive = f.archive!.filter((x) => x !== kept);
    // Was schon einmal im Handel war, ist keine Neuheit mehr
    const { out, promo: _p, ...p } = kept;
    const back = { ...p, price: cost, launch };
    f.products.push({ ...back, ...(out ? (launch ? { promo: s.q } : {}) : { since: s.q }) });
  } else {
    const { name, tech, defect, design, ver } = c!;
    f.products.push({ ...design!, id: c!.id, cat, name, tech, defect: defect!, ...(ver ? { ver } : {}), price: cost, launch, since: s.q, sold: 0, earned: 0, units: 0 });
  }
  hide(f, id, false);
  if (!kept?.out) present(s, f, f.products[f.products.length - 1]);
  news(s, kept?.out ? '{{firm}} brings back {{name}}' : '{{firm}} presents: {{name}}', { firm: f.name, name: (kept ?? c!).name });
}
/** Werbekampagne für etwas, das schon im Handel ist */
function promote(s: TycoonState, f: TycoonFirm, p: TycoonProduct, n: number) {
  const last = lastPromo(p);
  if (last !== null && s.q - last < TYCOON_PROMO_PAUSE) fail('The last campaign is still running');
  pay(f, launchCost(n, usualDev(p.cat, tycoonTime(s.q), ownOf(f))));
  p.launch = n;
  p.promo = s.q;
}
/** Bringt ein fertiges Programm auf ein weiteres System; belegt so lange einen Platz im Studio */
function port(s: TycoonState, f: TycoonFirm, id: unknown, to: unknown) {
  const t = tycoonTime(s.q);
  const p = portable(f, id);
  if (!p?.on || !moreSystems(p.cat, [...p.on, ...(f.ports ?? []).filter((x) => x.id === id).map((x) => x.to)], t).includes(to as number)) fail();
  const team = teamOf(p!.cat);
  if (busyPlaces(f, team) >= placesOf(team, f.studio)) fail('The studio is busy');
  pay(f, portCost(p!.cat, t, ownOf(f)));
  f.ports = [...(f.ports ?? []), { id: p!.id, cat: p!.cat, to: to as number, left: TYCOON_PORT_TIME, total: TYCOON_PORT_TIME }];
}
/** Patch, Update oder Erweiterung für etwas Fertiges; belegt so lange einen Platz im Studio */
function upgrade(s: TycoonState, f: TycoonFirm, m: any) {
  const t = tycoonTime(s.q);
  const d = designOf(f, m.id);
  if (!d || !hasSystems(d.cat) || !Object.keys(TYCOON_WORK).includes(m.kind)) fail();
  const cat = d!.cat;
  const kind = m.kind as TycoonWork['kind'];
  if (f.works?.some((w) => w.id === m.id)) fail('The team is already working on this product');
  let extra = {};
  if (kind === 'dlc') {
    const p = f.products.find((x) => x.id === m.id);
    const name = text(m.name, 36);
    if (cat !== 'game' || !p || (p.dlcs?.length ?? 0) >= TYCOON_MAX_DLCS || !Number.isInteger(m.price) || m.price < 0 || m.price > 1e6) fail();
    if (!name) fail('Please enter a name');
    extra = { name, price: m.price };
  } else if (kind === 'patch' ? !canPatch(d!.defect) : !updateGain(d!, t, f.tech, ownOf(f))) fail();
  if (busyPlaces(f, teamOf(cat)) >= placesOf(teamOf(cat), f.studio)) fail('The studio is busy');
  pay(f, workCost(kind, cat, t, ownOf(f)));
  const { time } = TYCOON_WORK[kind];
  f.works = [...(f.works ?? []), { id: m.id, cat, kind, left: time, total: time, ...extra }];
}
/** Neue Farbe oder Sonderedition für etwas, das im Handel ist */
function edition(s: TycoonState, f: TycoonFirm, m: any) {
  const t = tycoonTime(s.q);
  const p = f.products.find((x) => x.id === m.id);
  if (!p || typeof m.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(m.color)) fail();
  const color = m.color.toLowerCase();
  if (m.special === true) {
    const name = text(m.name, 28);
    if (!hasSpecial(p!.cat)) fail();
    if (!name) fail('Please enter a name');
    if (p!.special && s.q - p!.special.q < TYCOON_SPECIAL_PAUSE) fail('The last special edition is still on sale');
    pay(f, specialCost(p!.cat, t, ownOf(f)));
    p!.special = { name, color, q: s.q };
    f.fans = Math.round((f.fans ?? fansFor(popularity(f, t), t)) * 1.005);
    news(s, '{{firm}} brings out a special edition: {{name}}', { firm: f.name, name });
    return;
  }
  const colors = p!.colors ?? [];
  if (!hasColors(p!.cat) || color === p!.color || colors.includes(color)) fail();
  if (colors.length >= TYCOON_MAX_COLORS) fail('There are enough colors of this product');
  pay(f, colorCost(p!.cat, t, ownOf(f)));
  p!.colors = [...colors, color];
}
/** Verschenkt ein Programm samt Quelltext: keine Einnahmen mehr, dafür Fans. Das lässt sich nicht zurücknehmen. */
function giveAway(s: TycoonState, f: TycoonFirm, id: unknown) {
  const p = [...f.products, ...(f.archive ?? [])].find((x) => x.id === id);
  if (!p || !canOpenSource(p.cat)) fail();
  const { cat, name, genre, on, sold, since } = p!;
  const more = openSourceFans(f, p!, s.q);
  f.fans = (f.fans ?? fansFor(popularity(f, tycoonTime(s.q)), tycoonTime(s.q))) + more;
  f.products = f.products.filter((x) => x !== p);
  f.archive = f.archive?.filter((x) => x !== p);
  forget(f, p!);
  f.ports = f.ports?.filter((x) => x.id !== id);
  f.works = f.works?.filter((x) => x.id !== id);
  f.open = [...(f.open ?? []), { id: p!.id, cat, name, ...(genre === undefined ? {} : { genre }), ...(on ? { on } : {}), sold, since, q: s.q }].slice(-12);
  news(s, '{{firm}} makes {{name}} open source.', { firm: f.name, name });
}
function build(s: TycoonState, f: TycoonFirm, b: TycoonBuilding, up: boolean) {
  const { min, max } = TYCOON_BUILDINGS[b];
  if (up) {
    if (f[b] >= max) fail();
    pay(f, buildCost(b, f[b], tycoonTime(s.q)));
    f[b]++;
  } else {
    if (f[b] <= min) fail();
    f[b]--;
    f.cash += niceMoney(buildCost(b, f[b], tycoonTime(s.q)) * 0.3);
  }
}
export const takeoverPrice = (r: { value: number }) => niceMoney(Math.max(1000, r.value) * 1.6);

/** Führung durch den Computer, für Abwesende und zum Testen: solide, nicht genial */
export function manage(s: TycoonState, f: TycoonFirm, rng: Rng) {
  const t = tycoonTime(s.q);
  const attempt = (fn: () => void) => {
    const saved = f.cash;
    try {
      fn();
      return true;
    } catch {
      f.cash = saved;
      return false;
    }
  };
  if (f.debt && f.cash > f.debt * 1.5) {
    f.cash -= f.debt;
    f.debt = 0;
  }
  manageCompany(s, f, attempt, rng);
  // Veraltetes auslaufen lassen, Preise nachziehen
  for (const p of [...f.products]) {
    const cost = unitCost(p, t, ownOf(f));
    const newer = f.products.some((x) => x.cat === p.cat && x.since > p.since);
    if ((newer && s.q - p.since > 8) || (s.q - p.since > 3 && p.units < 5)) archive(f, p, t);
    else if (s.q - p.since > 2) p.price = Math.round(Math.max(cost * 1.15, Math.min(p.price, suggestPrice(p, t, ownOf(f)) * Math.exp(0.08 * Math.min(0, p.tech - usualTech(p.cat, t))))));
  }
  const spare = f.cash - 3 * fixed(f, t);
  // Erst neue Geräte, dann Forschung, dann ausbauen
  const named = () => `${f.name.split(' ')[0].slice(0, 14)} ${Math.floor(t)}-${s.next % 100}`;
  const wish = TYCOON_DEVICES.filter((c) => t >= tycoonCat(c).from && !f.dev.some((d) => d.cat === c))
    .map((c) => {
      const last = Math.max(-1e9, ...f.products.filter((p) => p.cat === c).map((p) => p.since));
      return { c, n: s.q - last < 6 ? 0 : marketSize(c, t) * tycoonPrice(c, t) * (last > 0 ? 1.6 : 1) * spread(rng, 0.6, 1.2) };
    })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)[0];
  if (wish && busyPlaces(f, 'device') < f.studio) {
    const own = ownOf(f);
    const d = { ...emptyDesign(wish.c, t, f.tech, own), color: pick(TYCOON_COLORS, rng), name: named() };
    const r = rateDesign(d, t, own);
    if (r.dev < f.cash * 0.6) attempt(() => develop(s, f, d, r.dev * 1.4 < spare ? 1 : 0));
  }
  // Komponenten, die sich verkaufen lassen, dazu die für eigene Geräte, wenn genug Geld da ist
  const fits = new Set(f.products.flatMap((p) => tycoonParts(p.cat).map(([l]) => chipFor(l, p.cat))));
  const part = TYCOON_COMPONENTS.filter((c) => (sellable(c, t, f.tech) || fits.has(c)) && !f.dev.some((d) => d.cat === c))
    .map((c) => {
      const last = Math.max(-1e9, ...f.chips.filter((x) => x.cat === c && x.from === undefined).map((x) => x.since ?? 0));
      return { c, n: s.q - last < 8 ? 0 : (sellable(c, t, f.tech) ? 1 : 0.2) * marketSize(c, Math.max(t, tycoonCat(c).from)) * tycoonPrice(c, t) * spread(rng, 0.6, 1.2) };
    })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)[0];
  if (part && f.products.length && busyPlaces(f, 'component') < placesOf('component', f.studio)) {
    const own = ownOf(f);
    const d = { ...emptyDesign(part.c, t, f.tech, own), color: pick(TYCOON_COLORS, rng), name: named() };
    // Alle Prozessorfamilien, die sich lohnen
    if (d.on) d.on = systemsFor(part.c, t).filter((x) => d.on!.includes(x) || reachOf({ cat: part.c, on: [x] }, t) > 0.2);
    if (rateDesign(d, t, own).dev < f.cash * 0.2) attempt(() => develop(s, f, d, 0, sellable(part.c, t, f.tech)));
  }
  // Software und Spiele, möglichst als Fortsetzung oder neue Fassung
  const soft = TYCOON_SOFTWARE.filter((c) => t >= tycoonCat(c).from && !f.dev.some((d) => d.cat === c) && !f.products.some((p) => p.cat === c && s.q - p.since < 6))
    .sort((a, b) => marketSize(b, t) * tycoonPrice(b, t) - marketSize(a, t) * tycoonPrice(a, t))[0];
  if (soft && f.products.length && busyPlaces(f, 'software') < f.studio) {
    const own = ownOf(f);
    const prev = f.products.filter((p) => p.cat === soft).sort((a, b) => b.sold - a.sold)[0];
    const genre = prev?.genre ?? rng.int(TYCOON_GENRES[soft]!.length);
    const d: TycoonDesign = {
      ...emptyDesign(soft, t, f.tech, own), color: pick(TYCOON_COLORS, rng), name: named(), genre, focus: [...TYCOON_GENRES[soft]![genre].wants],
      ...(prev ? { follow: soft === 'game' ? 'sequel' : 'version', prev: prev.id } : {}),
    };
    if (rateDesign(d, t, own).dev < f.cash * 0.2) attempt(() => develop(s, f, d, 0));
  }
  // Was sich gut verkauft, bekommt eine Portierung
  const hit = f.products.filter((p) => p.on && p.units > 0 && s.q - p.since < 5).sort((a, b) => b.units * b.price - a.units * a.price)[0];
  const to = hit && moreSystems(hit.cat, hit.on!, t).find((x) => reachOf({ cat: hit.cat, on: [x] }, t) > 0.15);
  if (to !== undefined && portCost(hit.cat, t, ownOf(f)) < f.cash * 0.1) attempt(() => port(s, f, hit.id, to));
  // Mängel beheben, Beliebtes erweitern, Älteres auffrischen
  for (const p of f.products.filter((x) => hasSystems(x.cat) && x.units > 0)) {
    const kind = p.defect > 0.03 ? 'patch' : p === hit && p.cat === 'game' ? 'dlc' : s.q - p.since > 3 && updateGain(p, t, f.tech, ownOf(f)) > 0.8 ? 'update' : null;
    if (kind && workCost(kind, p.cat, t, ownOf(f)) < Math.min(f.cash * 0.1, p.units * p.price)) attempt(() => upgrade(s, f, { id: p.id, kind, name: `${p.name} +${(p.dlcs?.length ?? 0) + 1}`, price: dlcPrice(t) }));
  }
  const used = new Set<TycoonLine>([...f.products, ...f.dev].flatMap((p) => tycoonParts(p.cat).map((x) => x[0])));
  for (const j of f.jobs) if (j.hold && labUsed(f.jobs) < f.lab) attempt(() => resume(f, j.line));
  const lines = TYCOON_RESEARCH.filter((l) => used.has(l) && !f.jobs.some((j) => j.line === l))
    .map((l) => ({ l, y: TYCOON_LINES[l][bestLevel(l, t, f.tech) + 1]?.[0] ?? 9999 }))
    .filter((x) => x.y <= t + 1)
    .sort((a, b) => a.y - b.y);
  for (const { l } of lines) {
    const r = researchOf(l, bestLevel(l, t, f.tech) + 1, t, f.lab, ownOf(f));
    if (r && labUsed(f.jobs) < f.lab && r.cost < f.cash * 0.3) attempt(() => research(s, f, l));
  }
  const b = (['studio', 'lab', 'factory', 'service'] as const).filter((x) => f[x] < TYCOON_BUILDINGS[x].max).sort((x, y) => buildCost(x, f[x], t) - buildCost(y, f[y], t))[0];
  if (b && sum(f.profits) > 0 && buildCost(b, f[b], t) < f.cash * 0.25) attempt(() => build(s, f, b, true));
  // Rote Zahlen: das teuerste Gebäude verkleinern
  const dear = (['studio', 'lab', 'factory', 'service'] as const).filter((x) => f[x] > TYCOON_BUILDINGS[x].min).sort((x, y) => upkeep(y, f[y], t) - upkeep(x, f[x], t))[0];
  if (dear && (f.report?.profit ?? 0) < 0 && f.cash < 6 * -f.report!.profit) attempt(() => build(s, f, dear, false));
  f.ads = sum(f.profits) > 20_000 * tycoonScale(t) ? 3 : sum(f.profits) > 0 ? 1 : 0;
  for (const o of [...f.offers]) attempt(() => deliver(s, f, o.id));
}
function deliver(s: TycoonState, f: TycoonFirm, id: unknown) {
  const o = f.offers.find((x) => x.id === id);
  if (!o) fail();
  const t = tycoonTime(s.q);
  const p = f.products.filter((x) => x.cat === o!.cat && x.tech >= o!.tech).sort((a, b) => unitCost(a, t, ownOf(f)) - unitCost(b, t, ownOf(f)))[0];
  if (!p) fail('You have no product that is good enough for this order');
  const profit = Math.round(o!.units * (o!.price - unitCost(p, t, ownOf(f))));
  if (f.cash + profit < 0) fail('Not enough money');
  f.cash += profit;
  p.sold += o!.units;
  p.earned += profit;
  paySuppliers(s, f, p, o!.units, (r, n) => {
    r.cash += Math.round(n * 0.07);
    r.revenues = [...r.revenues.slice(0, -1), (r.revenues[r.revenues.length - 1] ?? 0) + n];
  }, (i, n, cost) => {
    s.firms[i].cash += n - cost;
  });
  f.brand = Math.min(97, f.brand + 1);
  f.offers = f.offers.filter((x) => x !== o);
}

/** Rangliste aller Firmen nach Wert */
export function ranking(s: TycoonState): { key: string; value: number }[] {
  return [...s.firms.map((f, i) => ({ key: `f${i}`, value: f.value })), ...s.rivals.map((r) => ({ key: `r${r.i}`, value: r.value }))].sort((a, b) => b.value - a.value);
}

export const tycoon: GameEngine<TycoonState> = {
  id: 'tycoon',
  min: 1,
  max: 6,
  bots: false,
  saves: true,
  options: {
    mode: ['versus', 'coop'], period: Object.keys(PERIODS), step: [2, 1, 4], level: Object.keys(LEVELS), rivals: Object.keys(RIVALS),
  },
  setup(n, o, rng) {
    const [from, to] = PERIODS[String(o.period)];
    const coop = o.mode === 'coop' && n > 1;
    const names = shuffle(TYCOON_FIRM_NAMES, rng);
    const cash = niceMoney(110_000 * tycoonScale(from) * LEVELS[String(o.level)].cash);
    const s: TycoonState = {
      coop, level: String(o.level), max: RIVALS[String(o.rivals)], start: from * 4, end: (to + 1) * 4, q: from * 4, step: Number(o.step), next: 1,
      firmOf: range(n).map((i) => (coop ? 0 : i)), ready: Array(n).fill(false), gone: Array(n).fill(false),
      firms: range(coop ? 1 : n).map((i) => ({ ...newFirm(names[i], TYCOON_COLORS[i], from, cash), regions: [0] })), rivals: [], closed: [], market: {}, news: [], over: false, log: [],
    };
    // Wer später einsteigt, trifft nur auf Firmen, die es dann noch gibt
    TYCOON_RIVALS.forEach((r, i) => r.to < from && s.closed.push(i));
    rivalsOf(s, rng, true);
    for (const f of s.firms) applicants(s, f, rng);
    for (const cat of TYCOON_CAT_IDS) {
      if (from < TYCOON_CATS[cat].from) continue;
      const sums = TYCOON_SEGMENTS.map((_, g) => sum(s.rivals.flatMap((r) => r.products.filter((p) => p.cat === cat).map((p) => appeal({ ...p, brand: r.brand, match: 0.8, extra: rivalExtra(s, r, from) }, g, from)))));
      s.market[cat] = { units: 0, revenue: 0, sums, shares: [] };
    }
    return s;
  },
  active: (s) => (s.over ? [] : range(s.ready.length).filter((i) => !s.ready[i])),
  move(s, seat, m, rng) {
    const f = s.firms[s.firmOf[seat]];
    switch (m?.t) {
      case 'ready':
        // Abwesende vertritt der Computer; zusammen reicht es, wenn die anderen planen
        if (m.help === true && !s.coop && !f.auto) manage(s, f, rng);
        s.ready[seat] = true;
        if (s.ready.every(Boolean)) advance(s, rng);
        return;
      case 'name': {
        const name = text(m.name, 24);
        if (!name || !/^#[0-9a-f]{6}$/i.test(m.color)) fail('Please enter a name');
        if (!f.named) log(s, seat, 'founds the company {{firm}}', { firm: name });
        Object.assign(f, { name, color: m.color.toLowerCase(), named: true });
        // Die Heimat lässt sich nur bei der Gründung wählen
        if (m.region !== undefined && s.q === s.start && f.regions?.length === 1) f.regions = [index(m.region, TYCOON_REGIONS.length)];
        return;
      }
      case 'plan':
        return setPlan(f, m);
      case 'region':
        openRegion(s, f, m.i);
        if (s.coop) log(s, seat, 'opens a new region');
        return;
      case 'hire':
        hire(s, f, m);
        if (s.coop) log(s, seat, 'hires {{name}}', { name: f.staff![f.staff!.length - 1].name });
        return;
      case 'dismiss':
        return dismiss(f, m.id);
      case 'service':
        return startService(s, f, m);
      case 'choice':
        decide(s, f, m.n, rng);
        if (s.coop) log(s, seat, 'has made a decision');
        return;
      case 'invite':
        return invite(s, f, m);
      case 'join':
        return join(s, f, m);
      case 'pause':
        return pause(f, m.line, 'stop');
      case 'abandon':
        return abandon(s, f, m.line);
      case 'places':
        return setPlaces(f, m.line, m.n);
      case 'resume':
        return resume(f, m.line, m.instead);
      case 'research':
        research(s, f, m.line, m.instead);
        if (s.coop) log(s, seat, 'starts research: {{tech}}', { tech: TYCOON_LINES[m.line as TycoonLine][f.jobs[f.jobs.length - 1].level][1] });
        return;
      case 'develop': {
        const d = checkDesign(s, f, m.design);
        develop(s, f, d, index(m.launch, 3), m.sell !== false);
        if (s.coop) log(s, seat, 'develops {{name}}', { name: d.name });
        return;
      }
      case 'market': {
        market(s, f, m.id, price(m.price), index(m.launch ?? 0, 3));
        if (s.coop) log(s, seat, 'brings {{name}} to the market', { name: f.products[f.products.length - 1].name });
        return;
      }
      case 'upgrade':
        upgrade(s, f, m);
        if (s.coop) log(s, seat, 'improves {{name}}', { name: designOf(f, m.id)!.name });
        return;
      case 'stop': {
        if (m.upgrade === true) {
          if (!f.works?.some((w) => w.id === m.id)) fail();
          f.works = f.works!.filter((w) => w.id !== m.id);
          return;
        }
        if (m.to !== undefined) {
          const x = f.ports?.find((y) => y.id === m.id && y.to === m.to);
          if (!x) fail();
          f.ports = f.ports!.filter((y) => y !== x);
          return;
        }
        const d = f.dev.find((x) => x.id === m.id);
        if (!d) fail();
        f.dev = f.dev.filter((x) => x !== d);
        return;
      }
      case 'price': {
        const p = f.products.find((x) => x.id === m.id);
        if (!p) fail();
        p!.price = price(m.price);
        return;
      }
      case 'end': {
        const p = f.products.find((x) => x.id === m.id);
        if (!p) fail();
        archive(f, p!, tycoonTime(s.q));
        return;
      }
      case 'shelve':
        if (f.products.some((x) => x.id === m.id) || !hide(f, m.id, m.off === true)) fail();
        return;
      case 'promo': {
        const p = f.products.find((x) => x.id === m.id);
        if (!p) fail();
        promote(s, f, p!, 1 + index(m.n - 1, 2));
        if (s.coop) log(s, seat, 'advertises {{name}}', { name: p!.name });
        return;
      }
      case 'port':
        port(s, f, m.id, m.to);
        if (s.coop) log(s, seat, 'ports {{name}}', { name: portable(f, m.id)!.name });
        return;
      case 'edition':
        edition(s, f, m);
        if (s.coop) log(s, seat, 'brings out a new edition of {{name}}', { name: f.products.find((x) => x.id === m.id)!.name });
        return;
      case 'source':
        giveAway(s, f, m.id);
        if (s.coop) log(s, seat, 'makes {{name}} open source', { name: f.open![f.open!.length - 1].name });
        return;
      case 'platform': {
        const p = [...f.products, ...f.dev, ...(f.archive ?? [])].find((x) => x.id === m.id);
        if (!p || !isPlatform(p.cat)) fail();
        // Wer einmal geöffnet hat, kann erst mit einem Nachfolger wieder schließen
        if (p!.platform === 2) fail('An open platform stays open. Only a successor can be closed again.');
        p!.platform = index(m.n, 3) as TycoonProduct['platform'];
        // Das Bauteil im Regal bleibt auf demselben Stand
        const chip = f.chips.find((x) => x.id === p!.id);
        if (chip?.design) chip.design.platform = p!.platform;
        if (p!.platform === 2 && !f.dev.some((x) => x === p)) news(s, '{{firm}} opens {{name}} for software from everyone.', { firm: f.name, name: p!.name });
        return;
      }
      case 'build':
        if (!Object.keys(TYCOON_BUILDINGS).includes(m.b)) fail();
        build(s, f, m.b, m.up === true);
        if (s.coop) log(s, seat, m.up === true ? 'enlarges a building' : 'makes a building smaller');
        return;
      case 'ads':
        f.ads = index(m.n, 5);
        return;
      case 'loan': {
        // positiv = leihen, negativ = zurückzahlen
        if (!Number.isInteger(m.n) || !m.n) fail();
        const n = m.n as number;
        if (n > 0 && f.debt + n > creditOf(f, tycoonTime(s.q))) fail('The bank does not lend that much');
        if (n < 0 && (-n > f.debt || -n > f.cash)) fail('Not enough money');
        f.cash += n;
        f.debt += n;
        return;
      }
      case 'deliver':
        return deliver(s, f, m.id);
      case 'buy': {
        const r = s.rivals.find((x) => x.i === m.i);
        if (!r) fail();
        pay(f, takeoverPrice(r!));
        const info = TYCOON_RIVALS[r!.i];
        s.rivals = s.rivals.filter((x) => x !== r);
        s.closed.push(r!.i);
        const cats = catsOf(r!);
        // Zugekaufte Teile dieser Firma sind jetzt eigene
        for (const c of f.chips) if (c.from === r!.i) for (const k of ['from', 'rate', 'paid'] as const) delete c[k];
        f.brand = Math.min(97, f.brand + r!.brand * 0.12);
        // Das Wissen kommt mit: übliche Technik aller Bauteile dieser Firma
        for (const c of cats) for (const [l] of tycoonParts(c)) if (TYCOON_RESEARCH.includes(l)) f.tech[l] = Math.max(f.tech[l] ?? 0, usualLevel(l, tycoonTime(s.q)));
        for (const c of cats) f.exp[c] = Math.min(6, (f.exp[c] ?? 0) + 2);
        news(s, '{{firm}} takes over {{name}}.', { firm: f.name, name: info.name });
        log(s, seat, 'takes over {{name}}', { name: info.name });
        return;
      }
      default:
        fail();
    }
  },
  leave(s, seat) {
    if (s.over) return;
    s.gone[seat] = true;
    // Den Rest der Runde übernimmt der Computer, danach zählt der Platz als bereit
    s.ready[seat] = false;
    log(s, seat, 'gives up');
    const f = s.firmOf[seat];
    if (!s.firmOf.some((x, i) => x === f && !s.gone[i])) s.firms[f].auto = true;
    if (s.gone.every(Boolean)) s.over = true;
  },
  /** Alle übrigen sind fertig, die fehlende Person hat aufgegeben: sofort abrechnen */
  botDelay: () => 300,
  view(s, seat) {
    const mine = seat === null ? -1 : s.firmOf[seat];
    const t = tycoonTime(s.q);
    const me = s.firms[mine];
    return {
      coop: s.coop, q: s.q, start: s.start, end: s.end, step: s.step, ready: s.ready, firmOf: s.firmOf, over: s.over, patents: s.patents ?? [], market: s.market, news: s.news, log: s.log, mine,
      me: me ? { ...me, fans: me.fans ?? fansFor(popularity(me, t), t), credit: creditOf(me, t), fixed: fixed(me, t) } : null,
      firms: s.firms.map((f, i) => ({
        name: f.name, color: f.color, bust: f.bust, auto: f.auto, brand: Math.round(f.brand), fans: f.fans ?? fansFor(popularity(f, t), t), value: f.value, revenue: sum(f.revenues), awards: f.awards, years: f.years.map((y) => y[0]),
        // Geld, Forschung und Entwicklung anderer Firmen bleiben geheim
        products: f.products.map((p) => ({ name: p.name, cat: p.cat, color: p.color, colors: p.colors, special: p.special, on: p.on, price: p.price, units: p.units, since: p.since, lead: Math.round((p.tech - usualTech(p.cat, t)) * 10) / 10, review: p.review?.n,
          // für den Zukauf durch andere Firmen
          ...(teamOf(p.cat) === 'component' ? { id: p.id, tech: p.tech, defect: p.defect } : {}) })),
        asked: f.invites?.filter((x) => x.from === mine).map((x) => x.line), regions: f.regions, staff: (f.staff ?? []).map((p) => ({ ...p, cost: poachCost(p, ownOf(f), t) })), knows: s.firms.length > 1 ? Object.fromEntries(TYCOON_RESEARCH.map((l) => [l, bestLevel(l, t, f.tech)])) : undefined,
        ...(s.over || i === mine ? { cash: Math.round(f.cash) } : {}),
      })),
      rivals: s.rivals.map((r) => ({
        i: r.i, brand: Math.round(r.brand), fans: fansFor(popularity(r, t), t), value: r.value, revenue: Math.round(sum(r.revenues)), years: r.years, cost: takeoverPrice(r),
        products: r.products.map((p) => ({
          name: p.name, cat: p.cat, price: p.price, units: p.units, since: p.since, lead: Math.round((p.tech - usualTech(p.cat, t)) * 10) / 10,
          review: reviewOf({ cat: p.cat, tech: p.tech, defect: 0.03, price: p.price, focus: [...wantsOf(p)] }, tycoonTime(p.since)).n,
          // Komponenten lassen sich zukaufen, dafür braucht der Entwurf den genauen Stand
          ...(teamOf(p.cat) === 'component' ? { tech: p.tech } : {}),
          ...(p.uses ? { uses: p.uses.map(({ cat, name, by, id }) => ({ cat, name, by, id })) } : {}),
        })),
      })),
      ranking: ranking(s),
    };
  },
  result(s) {
    if (!s.over) return null;
    const scores = s.firmOf.map((i) => s.firms[i].value);
    const top = ranking(s)[0]?.key;
    const alone = s.coop || s.firmOf.length === 1;
    if (s.gone.every(Boolean)) return { winners: [], scores, reason: 'Game finished' };
    if (s.firms.every((f) => f.bust)) return { winners: [], scores, reason: 'Bankrupt' };
    // Allein oder zusammen gewinnt, wer am Ende die wertvollste Firma aller Zeiten hat
    if (alone) return { winners: top === 'f0' ? range(s.firmOf.length) : [], scores, reason: top === 'f0' ? 'Most valuable hardware company of all' : 'A competitor is worth more' };
    const left = range(scores.length).filter((i) => !s.gone[i] && !s.firms[i].bust);
    const max = Math.max(...left.map((i) => scores[i]));
    return { winners: left.filter((i) => scores[i] === max), scores, reason: 'Most valuable company wins' };
  },
  auto: () => ({ t: 'ready', help: true }),
  checkpoint: (s) => Math.floor(s.q / 4),
  info: (s) => ({ year: Math.floor(s.q / 4), quarter: (s.q % 4) + 1, coop: s.coop, firms: s.firms.map((f) => f.name), value: Math.max(...s.firms.map((f) => f.value)) }),
  reseat(s, keep) {
    s.gone = s.gone.map((g, i) => g || !keep[i]);
    s.firms.forEach((f, i) => (f.auto = !s.firmOf.some((x, seat) => x === i && !s.gone[seat])));
    s.ready = s.gone.map((g, i) => g || s.firms[s.firmOf[i]].bust);
  },
};
