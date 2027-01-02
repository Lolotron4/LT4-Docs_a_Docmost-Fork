// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Hacker-Abwehr": Alle bauen gleichzeitig ihre Firewall-Regeln, dann läuft der Tag ab. Jede Person hat ihr eigenes Netz,
// aber alle bekommen dieselben Verbindungen und Angriffe. Regelprüfung, Aufträge und Preise: lib/arcade/firewall.ts.
import {
  FW_ADDRESS, FW_ASSETS, FW_ATTACKS, FW_HOSTS, FW_NEEDS, FW_SCORE, FW_UPGRADE_IDS, fwAllowed, FwAsset, fwAttack, FwAttack, fwBanAfter, fwCert, fwCleanRule, fwDamageShare, fwDay, fwDecide, FwEnd, FwEntry,
  fwHeal, fwInNet, fwInsurance, fwIpText, fwLevel, FwLevels, FwNeed, FwNet, fwNetText, fwParseNet, FwPlace, fwRaidPrice, fwRaids, FwRule, fwService, fwSlots, FW_SPARE_HP, fwSpare, fwStop,
  fwTarget, fwTrustShare, FwUpgradeId, fwUpgradePrice,
} from '@docmost/editor-ext';
import { best, fail, GameEngine, GameResult, index, log, LogEntry, pick, range, Rng, shuffle } from '../types';

interface Level {
  groups: number;
  grow: number;
  dmg: number;
  /** Chance in %, dass ein Angriff ohne Aufklärung vorher bekannt wird */
  hint: number;
  money: number;
}
const LEVELS: Record<string, Level> = {
  medium: { groups: 2, grow: 0.6, dmg: 1.4, hint: 50, money: 12 },
  easy: { groups: 2, grow: 0.3, dmg: 0.8, hint: 100, money: 20 },
  hard: { groups: 3, grow: 0.7, dmg: 2, hint: 30, money: 10 },
};
const MAX_GROUPS = 9;
const PER_NEED = 2;
/** Netze der Angreifer: ab diesem Tag (bei zehn Tagen) aktiv */
const NET_FROM = [1, 4, 7];

/** Verbindung eines Tages, noch ohne Prüfung */
interface Flow {
  s: FwEnd;
  d: FwEnd;
  p: string;
  need: string | null;
  atk: string | null;
  /** 0–99 für den Ausbau, für alle gleich */
  luck: number;
  raid?: number;
}
export interface FwSeat {
  rules: FwRule[];
  up: FwLevels;
  money: number;
  trust: number;
  hp: Record<FwAsset, number>;
  /** fällt heute aus */
  down: FwAsset[];
  score: number;
  ready: boolean;
  out: boolean;
  raid: string | null;
  last: FwEntry[];
  /** Zusammenfassung des letzten Tages */
  sum: { day: number; money: number; trust: number; score: number; clean: boolean; hp: Record<FwAsset, number>; down: FwAsset[];
    /** Einnahmen aus dem Ausbau, fehlt in Partien von früher */
    extra?: { service: number; insure: number; cert: number } } | null;
}
export interface FwState {
  level: string;
  mode: 'same' | 'raid';
  days: number;
  day: number;
  /** Netze der Angreifer; geheim, bis Aufklärung oder leichte Stufe sie zeigen */
  nets: FwNet[];
  /** gesehene Adressen je Netz */
  seen: number[][];
  needs: FwNeed[];
  /** Angriffe des laufenden Tages, geheim bis auf hint */
  plan: { id: string; net: number; hint: boolean; old?: string }[];
  /** Großangriff heute? */
  big: boolean;
  seats: FwSeat[];
  over: GameResult | null;
  log: LogEntry[];
}

const chance = (rng: Rng, p: number) => rng.int(100) < p;
const start = (text: string) => fwParseNet(text)!.ip;
const hostIn = (n: FwNet, rng: Rng) => n.ip + 1 + rng.int(2 ** (32 - n.bits) - 2);
const activeNeeds = (s: FwState) => s.needs.filter((n) => n.from <= s.day && (!n.to || n.to >= s.day));
const netsUp = (s: FwState) => range(s.nets.length).filter((i) => fwDay(NET_FROM[i], s.days) <= s.day);

function layout(rng: Rng) {
  const [a, b, c] = shuffle(['203.0.113.0', '198.51.100.0', '192.0.2.0'], rng).map(start);
  // Dienstleister und Angreifer teilen sich ein /24: Wer zu grob sperrt, trifft beide
  return {
    nets: [{ ip: a, bits: 24 }, { ip: b + 128 + 64 * rng.int(2), bits: 26 }, { ip: c + 128 + 32 * rng.int(4), bits: 27 }],
    agency: fwNetText({ ip: b + 16 * (1 + rng.int(7)), bits: 28 }),
    partner: fwNetText({ ip: c + 32 * rng.int(4), bits: 27 }),
    backup: fwNetText({ ip: start('198.19.0.0') + 256 * rng.int(256) + 8 * rng.int(32), bits: 29 }),
  };
}

function placeOf(s: FwState, sel: string, rng: Rng): FwEnd {
  if (sel === 'inet') {
    // Manche Kundschaft sitzt im selben /24 wie die Angreifer, aber außerhalb ihres Netzes
    if (s.level !== 'easy' && chance(rng, 25)) {
      const near = pick(s.nets.slice(1), rng);
      const taken = [near, ...s.needs.flatMap((n) => [n.s, n.d]).map(fwParseNet).filter((n): n is FwNet => !!n)];
      const base = Math.floor(near.ip / 256) * 256;
      const free = range(254).map((i) => base + i + 1).filter((ip) => !taken.some((n) => fwInNet(ip, n)));
      return { z: 'inet', ip: pick(free, rng) };
    }
    return { z: 'inet', ip: start('198.18.0.0') + 256 * rng.int(256) + 1 + rng.int(254) };
  }
  if (FW_ADDRESS[sel]) {
    const n = fwParseNet(FW_ADDRESS[sel])!;
    return { z: sel as FwPlace, ip: n.bits === 32 ? n.ip : hostIn(n, rng) };
  }
  return { z: 'inet', ip: hostIn(fwParseNet(sel)!, rng) };
}

function attackFlows(s: FwState, a: FwAttack, net: number, old: string | undefined, rng: Rng, raid?: number): Flow[] {
  const gone = old ? s.needs.find((n) => n.id === old) : undefined;
  return range(a.n).map(() => ({
    s: a.s === 'net' ? (net < 0 ? placeOf(s, 'inet', rng) : { z: 'inet' as const, ip: hostIn(s.nets[net], rng) }) : placeOf(s, a.s === 'old' ? gone!.s : a.s, rng),
    d: placeOf(s, a.d === 'old' ? gone!.d : a.d === 'scan' ? pick([...FW_HOSTS], rng) : a.d, rng),
    p: a.d === 'old' ? gone!.p : a.p || pick(['telnet', 'rdp', 'smb', 'ssh'], rng),
    need: null, atk: a.id, luck: rng.int(100), ...(raid === undefined ? {} : { raid }),
  }));
}

/** Legt die Angriffe des Tages fest; gewürfelt werden die Verbindungen erst beim Auswerten */
function newDay(s: FwState, rng: Rng) {
  const lv = LEVELS[s.level];
  s.big = s.day === s.days || s.day % 5 === 0;
  const old = s.needs.filter((n) => n.to && n.to < s.day);
  const open = FW_ATTACKS.filter((a) => fwDay(a.from, s.days) <= s.day && (a.s !== 'old' || old.length));
  const count = Math.min(open.length, MAX_GROUPS, lv.groups + Math.floor(s.day * lv.grow) + (s.big ? 2 : 0));
  const chosen = shuffle(open, rng).slice(0, count);
  // Ein abgelaufener Zugang wird sofort ausprobiert
  const ghost = fwAttack('ghost')!;
  const fresh = old.find((n) => n.to === s.day - 1);
  if (fresh && !chosen.includes(ghost)) chosen[0] = ghost;
  const nets = netsUp(s);
  s.plan = chosen.map((a) => ({ id: a.id, net: a.s === 'net' ? pick(nets, rng) : -1, hint: chance(rng, lv.hint), ...(a.s === 'old' ? { old: (fresh ?? pick(old, rng)).id } : {}) }));
  for (const x of s.seats) {
    x.ready = false;
    x.raid = null;
  }
}

function runSeat(s: FwState, seat: number, flows: Flow[]) {
  const x = s.seats[seat];
  const lv = LEVELS[s.level];
  const before = { money: x.money, trust: x.trust, score: x.score, hp: { ...x.hp } };
  const { down } = x;
  let clean = true;
  /** durchgekommene Verbindungen je Angriff; Sabotage zählt für sich */
  const passed: Record<string, number> = {};
  x.last = flows.map((f): FwEntry => {
    const r = fwDecide(x.rules, f.s, f.d, f.p);
    const e = { s: f.s, d: f.d, p: f.p, need: f.need, atk: f.atk, r, ...(f.raid === undefined ? {} : { raid: f.raid }) };
    const off = [f.s.z, f.d.z].some((z) => down.includes(z as FwAsset));
    const through = fwAllowed(x.rules, r);
    if (f.need) {
      const { pay } = s.needs.find((n) => n.id === f.need)!;
      if (through && !off) {
        x.money += pay;
        x.score += pay * 3;
        return { ...e, o: 'ok' };
      }
      x.trust -= pay;
      clean = false;
      return { ...e, o: through ? 'down' : 'lost' };
    }
    const a = fwAttack(f.atk!)!;
    if (!through) {
      x.score += FW_SCORE.attack;
      return { ...e, o: 'stop' };
    }
    if (off) return { ...e, o: 'down' };
    const own = fwStop(x.up, a.by);
    if (f.luck < own || (f.luck * 37 + 11) % 100 < fwStop(x.up, 'ips')) {
      x.score += FW_SCORE.attack;
      return { ...e, o: 'tech', by: f.luck < own ? a.by : 'ips' };
    }
    const key = `${a.id}/${f.raid ?? ''}`;
    if ((passed[key] ?? 0) >= fwBanAfter(x.up)) {
      x.score += FW_SCORE.attack;
      return { ...e, o: 'tech', by: 'autoban' };
    }
    passed[key] = (passed[key] ?? 0) + 1;
    const target = fwTarget(a.id, f.d.z);
    const dmg = Math.round(a.dmg * lv.dmg * fwDamageShare(x.up, target));
    x.hp[target] = Math.max(0, x.hp[target] - dmg);
    x.trust -= Math.ceil((dmg / 5) * fwTrustShare(x.up));
    clean = false;
    if (f.raid !== undefined) s.seats[f.raid].score += FW_SCORE.raid;
    return { ...e, o: 'hit', dmg };
  });
  const [perHit, most] = fwInsurance(x.up);
  const [bonus, praise] = fwCert(x.up);
  const extra = { service: fwService(x.up), insure: Math.min(most, perHit * x.last.filter((e) => e.o === 'hit').length), cert: clean ? bonus : 0 };
  x.money += extra.service + extra.insure + extra.cert;
  if (clean) {
    x.score += FW_SCORE.clean;
    x.money += 5;
    x.trust += 4 + praise;
  }
  x.trust = Math.max(0, Math.min(100, x.trust));
  // Wer heute ausfiel, läuft morgen wieder; wer heute auf 0 fiel, fällt morgen aus
  const broken = FW_ASSETS.filter((h) => x.hp[h] <= 0 && !down.includes(h));
  x.down = broken.filter((h) => !fwSpare(x.up, h));
  for (const h of FW_ASSETS) {
    if (down.includes(h)) x.hp[h] = 60;
    else if (broken.includes(h) && !x.down.includes(h)) x.hp[h] = FW_SPARE_HP;
    else if (x.hp[h] > 0) x.hp[h] = Math.min(100, x.hp[h] + fwHeal(x.up));
  }
  x.sum = { day: s.day, money: x.money - before.money, trust: x.trust - before.trust, score: x.score - before.score, clean, hp: before.hp, down, extra };
}

function endDay(s: FwState, rng: Rng) {
  const flows: Flow[] = activeNeeds(s).flatMap((n) =>
    range(PER_NEED).map(() => ({ s: placeOf(s, n.s, rng), d: placeOf(s, n.d, rng), p: n.p, need: n.id, atk: null, luck: 0 })));
  for (const { id, net, old } of s.plan) {
    const list = attackFlows(s, fwAttack(id)!, net, old, rng);
    flows.push(...list);
    if (net >= 0) s.seen[net] = [...new Set([...s.seen[net], ...list.map((f) => f.s.ip)])].slice(-12);
  }
  const extra: Flow[][] = s.seats.map(() => []);
  const inPlay = range(s.seats.length).filter((i) => !s.seats[i].out);
  for (const i of inPlay) {
    const id = s.seats[i].raid;
    if (!id || inPlay.length < 2) continue;
    // Ziel ist immer die nächste Person, die noch dabei ist
    const goal = inPlay[(inPlay.indexOf(i) + 1) % inPlay.length];
    extra[goal].push(...attackFlows(s, fwAttack(id)!, -1, undefined, rng, i));
  }
  const mixed = shuffle(flows, rng);
  for (const i of inPlay) {
    const x = s.seats[i];
    const list = [...mixed];
    for (const f of extra[i]) list.splice(rng.int(list.length + 1), 0, f);
    runSeat(s, i, list);
    const hits = x.last.filter((e) => e.o === 'hit').length;
    log(s, i, 'Day {{day}}: {{n}} points, {{hits}} attacks got through', { day: s.day, n: x.sum!.score, hits });
  }
  // Erst nach allen, weil Sabotage noch Punkte bringt
  for (const i of inPlay) {
    if (s.seats[i].trust > 0) continue;
    s.seats[i].out = true;
    log(s, i, 'loses the trust of the company and is dismissed on day {{n}}', { n: s.day });
  }
  if (s.day >= s.days || s.seats.every((x) => x.out)) {
    const scores = s.seats.map((x) => x.score);
    const solo = scores.length === 1;
    s.over = {
      winners: solo ? (s.seats[0].out ? [] : [0]) : best(scores), scores,
      reason: solo ? (s.seats[0].out ? 'The company has lost its trust in you' : 'The network has survived all attacks') : 'Most points win',
    };
    return;
  }
  s.day++;
  newDay(s, rng);
}

function buy(x: FwSeat, id: unknown) {
  if (!FW_UPGRADE_IDS.includes(id as FwUpgradeId)) fail();
  const price = fwUpgradePrice(x.up, id as FwUpgradeId);
  if (price === null) fail();
  if (price! > x.money) fail('Not enough money');
  x.money -= price!;
  x.up[id as FwUpgradeId] = fwLevel(x.up, id as FwUpgradeId) + 1;
}
function rulesOf(raw: unknown, x: FwSeat): FwRule[] {
  if (!Array.isArray(raw)) fail();
  if ((raw as unknown[]).length > fwSlots(x.up)) fail('Too many rules');
  return (raw as unknown[]).map((r) => fwCleanRule(r) ?? fail('This address is not valid'));
}
const newLevels = () => Object.fromEntries(FW_UPGRADE_IDS.map((k) => [k, 0])) as FwLevels;

// ---------------------------------------------------------------- Computer

/** Kennt nur, was auch eine Person sieht: Aufträge und die Adressen aus dem Protokoll */
function botPlan(s: FwState, x: FwSeat, rng: Rng) {
  const up = { ...x.up };
  let { money } = x;
  const bought: FwUpgradeId[] = [];
  const get = (id: FwUpgradeId) => {
    const price = fwUpgradePrice(up, id);
    if (price === null || price > money) return;
    money -= price;
    up[id] = fwLevel(up, id) + 1;
    bought.push(id);
  };
  const needs = activeNeeds(s).sort((a, b) => b.pay - a.pay);
  const bad = range(s.nets.length).filter((i) => s.seen[i].length);
  while (needs.length + bad.length > fwSlots(up)) {
    const n = bought.length;
    get('slots');
    if (bought.length === n) break;
  }
  // Ab und zu wird gespart
  if (chance(rng, 80)) shuffle(FW_UPGRADE_IDS.filter((id) => !['slots', 'intel'].includes(id)), rng).slice(0, 2).forEach(get);
  const sloppy = { easy: 30, medium: 15, hard: 5 }[s.level] ?? 15;
  const allow = needs.map((n): FwRule => ({ a: 1, s: n.s, d: n.d, p: chance(rng, sloppy) ? 'any' : n.p }));
  const deny = bad.map((i): FwRule => {
    // Aus wenigen Adressen lässt sich das Netz nur schätzen
    const net = s.seen[i].length >= 3 ? s.nets[i] : fwParseNet(`${fwIpText(s.seen[i][0])}/28`)!;
    return { a: 0, s: fwNetText(net), d: 'any', p: 'any' };
  });
  const room = fwSlots(up);
  const denied = deny.slice(0, Math.max(0, Math.min(deny.length, room - Math.min(allow.length, room - 1))));
  const raids = s.mode === 'raid' && s.seats.filter((y) => !y.out).length > 1 && chance(rng, 45) ? fwRaids(s.day, s.days).filter((a) => fwRaidPrice(a) <= money) : [];
  return { t: 'go', d: s.day, buy: bought, rules: [...denied, ...allow].slice(0, room), raid: raids.length ? pick(raids, rng).id : null };
}

export const firewall: GameEngine<FwState> = {
  id: 'firewall',
  min: 1,
  max: 6,
  bots: true,
  undo: false,
  options: { days: [10, 6, 15], level: Object.keys(LEVELS), mode: ['same', 'raid'] },
  setup(n, o, rng) {
    const net = layout(rng);
    const days = Number(o.days);
    const level = String(o.level);
    const own: Record<string, Partial<FwNeed>> = { agency: { s: net.agency }, partner: { s: net.partner }, backup: { d: net.backup } };
    const s: FwState = {
      level, mode: o.mode as FwState['mode'], days, day: 1, nets: net.nets, seen: net.nets.map(() => []), plan: [], big: false, over: null, log: [],
      needs: FW_NEEDS.map(({ days: length, ...x }) => {
        const from = fwDay(x.from, days);
        return { ...x, ...own[x.id], from, to: length ? from + length - 1 : 0 };
      }),
      seats: range(n).map(() => ({
        // Die Vorgängerin hat alles offen gelassen
        rules: [{ a: 1, s: 'any', d: 'any', p: 'any' }], up: newLevels(), money: LEVELS[level].money, trust: 100,
        hp: Object.fromEntries(FW_ASSETS.map((h) => [h, 100])) as Record<FwAsset, number>, down: [], score: 0, ready: false, out: false, raid: null, last: [], sum: null,
      })),
    };
    newDay(s, rng);
    return s;
  },
  active: (s) => (s.over ? [] : range(s.seats.length).filter((i) => !s.seats[i].out && !s.seats[i].ready)),
  move(s, seat, m, rng) {
    const x = s.seats[seat];
    // Kommt ein Entwurf erst an, wenn die Regeln schon gelten oder der Tag vorbei ist, zählt er nicht mehr
    if (m?.t === 'draft' && (x.ready || m.d !== s.day)) return;
    if (x.out || x.ready || s.over || m?.d !== s.day) fail();
    if (m.t === 'draft') {
      x.rules = rulesOf(m.rules, x);
      return;
    }
    // Erst alles an einer Kopie prüfen: Ein Fehler darf kein Geld kosten
    const next = { ...x, up: { ...x.up } };
    if (m.t === 'buy') {
      buy(next, m.id);
      if (m.rules !== undefined) next.rules = rulesOf(m.rules, next);
      Object.assign(x, next);
      return;
    }
    if (m.t !== 'go') fail();
    if (m.buy !== undefined && (!Array.isArray(m.buy) || m.buy.length > 20)) fail();
    for (const id of m.buy ?? []) buy(next, id);
    next.rules = rulesOf(m.rules, next);
    if (m.raid) {
      const a = s.mode === 'raid' && s.seats.length > 1 ? fwRaids(s.day, s.days).find((r) => r.id === m.raid) : undefined;
      if (!a) fail();
      if (fwRaidPrice(a!) > next.money) fail('Not enough money');
      next.money -= fwRaidPrice(a!);
      next.raid = a!.id;
    }
    next.ready = true;
    Object.assign(x, next);
    if (s.seats.every((y) => y.ready || y.out)) endDay(s, rng);
  },
  quiet: (m) => (m?.t === 'draft' ? true : m?.t === 'buy' ? 'own' : false),
  view(s, seat) {
    const x = seat === null ? null : s.seats[seat];
    const shown = (i: number) => !!s.over || s.level === 'easy' || (x?.up.intel ?? 0) > 1 ? fwNetText(s.nets[i]) : null;
    return {
      level: s.level, mode: s.mode, days: s.days, day: s.day, big: s.big, log: s.log,
      needs: activeNeeds(s),
      // Aufträge, die gerade abgelaufen sind: Zeit, die Regel zu löschen
      ended: s.needs.filter((n) => n.to && n.to === s.day - 1),
      warn: s.over ? [] : s.plan.filter((p) => p.hint || (x?.up.intel ?? 0) > 0).map((p) => ({ id: p.id, net: p.net >= 0 && (x?.up.intel ?? 0) > 1 ? fwNetText(s.nets[p.net]) : null })),
      hidden: s.over ? 0 : s.plan.filter((p) => !p.hint && !x?.up.intel).length,
      nets: range(s.nets.length).filter((i) => s.seen[i].length).map((i) => ({ ips: s.seen[i], net: shown(i) })),
      seats: s.seats.map(({ trust, score, out, ready, hp, down }) => ({ trust, score, out, ready, hp, down })),
      me: x && { rules: x.rules, up: x.up, money: x.money, raid: x.raid, last: x.last, sum: x.sum },
    };
  },
  result: (s) => s.over,
  auto: (s, seat, rng) => botPlan(s, s.seats[seat], rng),
};
