// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Hardware-Tycoon": Regionen, Personal, Dienste, Ereignisse, Patente, Meilensteine und Museum einer Firma.
// Zahlen und Formeln stehen in lib/arcade/tycoon-extra.
import {
  bestLevel, effectMoney, fansFor, hireCost, isComponent, isSoftware, niceMoney, patchedDefect, poachCost, popularity, regionCost, labUsed, researchOf, reviewOf, serviceCost, serviceGoal, serviceIncome, staffSkill, TYCOON_CHOICES, TYCOON_EXHIBITS, TYCOON_GOALS,
  TYCOON_JOINT_RATE, TYCOON_LINES, TYCOON_MAX_STAFF, TYCOON_MIN_STAY, TYCOON_PATENT_LEAD, TYCOON_PATENT_RATE, TYCOON_PATENT_TIME, TYCOON_PEOPLE, TYCOON_REGION_RATE, TYCOON_REGIONS, TYCOON_RESEARCH, TYCOON_ROLES, TYCOON_SERVICE_COST, TYCOON_SERVICES, TycoonEffect,
  TycoonLine, tycoonParts, TycoonProduct, tycoonScale, tycoonTime, wageOf,
} from '@docmost/editor-ext';
import { fail, index, pick, range, Rng } from '../types';
import { chance, news, note, ownOf, pay, ranking, TycoonFirm, TycoonState } from './tycoon';

const find = <T>(list: T[] | undefined, ok: (x: T) => boolean): T => list?.find(ok) ?? fail();

// --------------------------------------------------------------- Produkte

/** Alles rund um den Verkaufsstart: Testbericht und Platz im Museum */
export function present(s: TycoonState, f: TycoonFirm, p: TycoonProduct) {
  p.review = reviewOf(p, tycoonTime(s.q));
  if (p.review.n >= 90) news(s, 'The press is thrilled: {{n}} of 100 points for {{name}} by {{firm}}', { n: p.review.n, name: p.name, firm: f.name });
  const item = { id: p.id, name: p.name, cat: p.cat, color: p.color, since: s.q, sold: 0, n: p.review.n };
  f.museum = [...(f.museum ?? []).filter((x) => x.id !== p.id), item];
  // Ist das Museum voll, geht das am wenigsten verkaufte Stück, das nicht mehr im Handel ist
  if (f.museum.length > TYCOON_EXHIBITS) {
    const [worst] = f.museum.filter((x) => !f.products.some((y) => y.id === x.id) && x !== item).sort((a, b) => a.sold - b.sold);
    if (worst) f.museum = f.museum.filter((x) => x !== worst);
  }
}
/** Verkaufszahlen im Museum nachführen */
export function exhibit(f: TycoonFirm) {
  for (const x of f.museum ?? []) {
    const p = f.products.find((y) => y.id === x.id);
    if (p) x.sold = p.sold;
  }
}
export function setPlan(f: TycoonFirm, m: any) {
  const p = find(f.products, (x) => x.id === m.id);
  if (isSoftware(p.cat)) fail();
  if (m.n === null) {
    delete p.plan;
    return;
  }
  if (!Number.isInteger(m.n) || m.n < 0 || m.n > 1e9) fail();
  p.plan = m.n;
}

// --------------------------------------------------------------- Regionen

export function openRegion(s: TycoonState, f: TycoonFirm, i: unknown) {
  const n = index(i, TYCOON_REGIONS.length);
  if (!f.regions || f.regions.includes(n)) fail();
  pay(f, regionCost(ownOf(f), tycoonTime(s.q)));
  f.regions = [...f.regions!, n].sort((a, b) => a - b);
  news(s, '{{firm}} now also sells in this region: {{region}}', { firm: f.name, region: TYCOON_REGIONS[n].name });
}

// --------------------------------------------------------------- Personal

const inUse = (s: TycoonState) => new Set(s.firms.flatMap((f) => [...(f.staff ?? []), ...(f.hires ?? [])]).map((p) => p.name));
/** Einmal im Jahr bewerben sich neue Leute */
export function applicants(s: TycoonState, f: TycoonFirm, rng: Rng) {
  f.hires = [];
  for (let i = 0; i < 3; i++) {
    const used = inUse(s);
    const free = TYCOON_PEOPLE.filter((n) => !used.has(n));
    if (!free.length) return;
    const luck = rng.int(100);
    f.hires.push({ id: s.next++, name: pick(free, rng), role: rng.int(TYCOON_ROLES.length), skill: luck < 50 ? 1 : luck < 85 ? 2 : 3, until: s.q + 32 + rng.int(33) });
  }
}
export function hire(s: TycoonState, f: TycoonFirm, m: any) {
  const t = tycoonTime(s.q);
  if ((f.staff?.length ?? 0) >= TYCOON_MAX_STAFF) fail('Your management team is complete');
  if (m.from === undefined) {
    const p = find(f.hires, (x) => x.id === m.id);
    pay(f, hireCost(p, ownOf(f), t));
    f.hires = f.hires!.filter((x) => x !== p);
    f.staff = [...(f.staff ?? []), { ...p, since: s.q }];
    return;
  }
  // Abwerben bei einer anderen gespielten Firma; wer gerade erst angefangen hat, bleibt
  const other = s.firms[index(m.from, s.firms.length)];
  const p = find(other.staff, (x) => x.id === m.id);
  if (other === f || s.q - (p.since ?? 0) < TYCOON_MIN_STAY) fail('This person has only just started there');
  pay(f, poachCost(p, ownOf(other), t));
  other.staff = other.staff!.filter((x) => x !== p);
  f.staff = [...(f.staff ?? []), { ...p, since: s.q }];
  note(other, -1, '{{firm}} has hired {{name}} away from you.', { firm: f.name, name: p.name });
  news(s, '{{name}} moves to {{firm}}', { name: p.name, firm: f.name });
}
export function dismiss(f: TycoonFirm, id: unknown) {
  const p = find(f.staff, (x) => x.id === id);
  f.staff = f.staff!.filter((x) => x !== p);
}

// ----------------------------------------------------------------- Dienste

export function startService(s: TycoonState, f: TycoonFirm, m: any) {
  const t = tycoonTime(s.q);
  const i = index(m.i, TYCOON_SERVICES.length);
  const price = index(m.price ?? 1, 3);
  const old = f.services?.find((x) => x.i === i);
  if (m.stop === true) {
    if (!old) fail();
    f.services = f.services!.filter((x) => x !== old);
    return;
  }
  if (old) {
    old.price = price;
    return;
  }
  if (t < TYCOON_SERVICES[i].from) fail();
  pay(f, serviceCost(ownOf(f), t));
  f.services = [...(f.services ?? []), { i, users: 0, price, since: s.q, earned: 0 }];
  news(s, '{{firm}} starts a new service: {{service}}', { firm: f.name, service: TYCOON_SERVICES[i].name });
}
/** Zulauf und Einnahmen der Dienste in diesem Quartal */
function serviceMoney(f: TycoonFirm): number {
  const games = f.products.filter((p) => p.cat === 'game').length;
  let money = 0;
  for (const x of f.services ?? []) {
    const goal = serviceGoal(x.i, x.price, f.base, games);
    x.users = Math.max(0, Math.round(x.users + (goal - x.users) * (goal > x.users ? 0.15 : 0.25)));
    const n = Math.round(serviceIncome(x) * (1 - TYCOON_SERVICE_COST));
    x.earned += n;
    money += n;
  }
  return money;
}

// --------------------------------------------------------------- Ereignisse

/** Ein Ereignis, das zur Firma passt; höchstens eines zur gleichen Zeit */
export function raise(s: TycoonState, f: TycoonFirm, rng: Rng) {
  if (f.choice || f.auto || f.bust || s.q - s.start < 4 || !chance(rng, 0.11 * s.step)) return;
  const t = tycoonTime(s.q);
  const goods = f.products.filter((p) => !isComponent(p.cat) && p.units > 0);
  const who = {
    faulty: goods.filter((p) => p.defect > 0.03), staff: f.staff ?? [], product: goods, factory: f.factory ? [{ id: '', name: '' }] : [],
  };
  const list = TYCOON_CHOICES.filter((c) => t >= (c.from ?? 0) && s.q - (f.seen?.[c.id] ?? -99) >= 16 && (!c.needs || who[c.needs].length));
  if (!list.length) return;
  const c = pick(list, rng);
  const x = c.needs ? pick(who[c.needs] as { id: string | number; name: string }[], rng) : null;
  f.choice = { id: c.id, ...(x?.name ? { on: x.id, name: x.name } : {}) };
  f.seen = { ...f.seen, [c.id]: s.q };
}
export function decide(s: TycoonState, f: TycoonFirm, n: number, rng: Rng) {
  const open = f.choice ?? fail();
  const c = TYCOON_CHOICES.find((x) => x.id === open.id)!;
  const o = c.options[index(n, c.options.length)];
  const t = tycoonTime(s.q);
  const apply = (e: TycoonEffect) => {
    if (e.cash) f.cash += effectMoney(e.cash, ownOf(f), t);
    if (e.brand) f.brand = Math.max(0, Math.min(97, f.brand + e.brand));
    if (e.fans) f.fans = Math.round((f.fans ?? fansFor(popularity(f, t), t)) * (1 + e.fans / 100));
    if (e.dear) f.dear = { until: s.q + 4, n: e.dear };
    if (e.leaves) f.staff = f.staff?.filter((p) => p.id !== open.on);
    const p = e.fix && f.products.find((x) => x.id === open.on);
    if (p) p.defect = patchedDefect(p.defect);
  };
  // Wer bewusst Geld ausgibt, muss es auch haben; Folgen einer riskanten Entscheidung zahlt notfalls die Bank
  if (o.effect.cash && f.cash + effectMoney(o.effect.cash, ownOf(f), t) < 0) fail('Not enough money');
  apply(o.effect);
  delete f.choice;
  const bad = !!o.risk && chance(rng, o.risk.chance);
  if (bad) apply(o.risk!.effect);
  f.outcome = { id: c.id, n, bad, ...(open.name ? { name: open.name } : {}) };
}
/** Wer nichts entscheidet, bekommt die letzte Möglichkeit; sie kostet nie sofort Geld */
export const ignore = (s: TycoonState, f: TycoonFirm, rng: Rng) => f.choice && decide(s, f, TYCOON_CHOICES.find((x) => x.id === f.choice!.id)!.options.length - 1, rng);

// ------------------------------------------------- Patente, gemeinsame Forschung

export function patent(s: TycoonState, f: TycoonFirm, line: TycoonLine, level: number) {
  const early = TYCOON_LINES[line][level][0] - tycoonTime(s.q);
  if (early < TYCOON_PATENT_LEAD || s.patents?.some((p) => p.line === line && p.level === level)) return;
  s.patents = [...(s.patents ?? []), { f: s.firms.indexOf(f), line, level, until: s.q + TYCOON_PATENT_TIME }];
  note(f, 1, 'You were first and get the patent: {{tech}}', { tech: TYCOON_LINES[line][level][1] });
  if (s.firms.length > 1) news(s, '{{firm}} patents: {{tech}}', { firm: f.name, tech: TYCOON_LINES[line][level][1] });
}
/** Lizenzgebühren je Firma: Einnahmen positiv, Ausgaben negativ */
export function royalties(s: TycoonState): number[] {
  const t = tycoonTime(s.q);
  const sums = s.firms.map(() => 0);
  s.patents = s.patents?.filter((p) => p.until > s.q && !s.firms[p.f].bust);
  for (const p of s.patents ?? []) {
    if (TYCOON_LINES[p.line][p.level][0] <= t) {
      for (const r of s.rivals) for (const x of r.products) {
        const part = tycoonParts(x.cat).find(([l]) => l === p.line);
        if (part) sums[p.f] += x.units * x.price * part[1] * TYCOON_PATENT_RATE.rivals;
      }
    }
    s.firms.forEach((f, i) => {
      if (i === p.f || f.bust) return;
      for (const x of f.products) {
        const part = x.parts[p.line] === p.level && tycoonParts(x.cat).find(([l]) => l === p.line);
        if (!part) continue;
        const n = x.units * x.price * part[1] * TYCOON_PATENT_RATE.firms;
        sums[p.f] += n;
        sums[i] -= n;
      }
    });
  }
  return sums.map(Math.round);
}
/** Eine andere Firma zur gemeinsamen Forschung einladen */
export function invite(s: TycoonState, f: TycoonFirm, m: any) {
  const other = s.firms[index(m.with, s.firms.length)];
  const line = m.line as TycoonLine;
  const from = s.firms.indexOf(f);
  if (other === f || other.bust || other.auto || !TYCOON_RESEARCH.includes(line)) fail();
  const t = tycoonTime(s.q);
  const level = bestLevel(line, t, f.tech) + 1;
  if (!researchOf(line, level, t, f.lab, ownOf(f)) || f.jobs.some((j) => j.line === line)) fail();
  if (bestLevel(line, t, other.tech) + 1 !== level) fail('Joint research needs the same level of knowledge');
  other.invites = [...(other.invites ?? []).filter((x) => x.from !== from || x.line !== line), { from, line, level, q: s.q }];
}
export function join(s: TycoonState, f: TycoonFirm, m: any) {
  const x = find(f.invites, (y) => y.from === m.from && y.line === m.line);
  f.invites = f.invites!.filter((y) => y !== x);
  if (m.yes !== true) return;
  const t = tycoonTime(s.q);
  const team = [f, s.firms[x.from]];
  const plans = team.map((a) => {
    const r = researchOf(x.line, x.level, t, a.lab, ownOf(a));
    if (!r || a.bust || a.jobs.some((j) => j.line === x.line)) fail();
    if (labUsed(a.jobs) >= a.lab) fail('All labs are busy');
    const cost = niceMoney(r!.cost * TYCOON_JOINT_RATE);
    if (cost > a.cash) fail('Not enough money');
    return { cost, time: r!.time };
  });
  // Beide profitieren vom besseren Labor
  const time = Math.min(...plans.map((p) => p.time));
  team.forEach((a, i) => {
    pay(a, plans[i].cost);
    a.jobs.push({ line: x.line, level: x.level, left: time, total: time, cost: plans[i].cost, joint: s.firms.indexOf(team[1 - i]) });
  });
  note(team[1], 1, '{{firm}} joins your research: {{tech}}', { firm: f.name, tech: TYCOON_LINES[x.line][x.level][1] });
}

// ----------------------------------------------------------------- Quartal

/** Löhne, Vertrieb in weiteren Regionen und Dienste: was die Firma in diesem Quartal zusätzlich kostet und einbringt */
export function companyMoney(s: TycoonState, f: TycoonFirm, revenue: number): { cost: number; income: number } {
  const t = tycoonTime(s.q);
  const own = ownOf(f);
  for (const p of f.staff ?? []) if (p.until <= s.q) note(f, 0, '{{name}} retires.', { name: p.name });
  f.staff = f.staff?.filter((p) => p.until > s.q);
  const wages = (f.staff ?? []).reduce((a, p) => a + wageOf(p, own, t), 0);
  const saved = revenue * 0.007 * staffSkill(own, 4);
  return { cost: Math.round(wages + revenue * TYCOON_REGION_RATE * Math.max(0, (f.regions?.length ?? 1) - 1) - saved), income: serviceMoney(f) };
}
/** Neue Meilensteine; jeder bringt etwas Ansehen und Fans */
export function milestones(s: TycoonState) {
  const [first] = ranking(s);
  s.firms.forEach((f, i) => {
    if (f.bust) return;
    const facts = { place: first?.key === `f${i}` ? 1 : 2, patents: (s.patents ?? []).filter((p) => p.f === i).length, value: f.value };
    for (const g of TYCOON_GOALS) {
      if (f.goals?.some((x) => x[0] === g.id) || !g.done(f, facts)) continue;
      f.goals = [...(f.goals ?? []), [g.id, s.q]];
      f.brand = Math.min(97, f.brand + 1);
      f.fans = Math.round((f.fans ?? 0) * 1.02);
      note(f, 1, 'Milestone: {{goal}}', { goal: g.name });
    }
  });
}

/** Führung durch den Computer: ausbauen, was sich lohnt */
export function manageCompany(s: TycoonState, f: TycoonFirm, attempt: (fn: () => void) => boolean, rng: Rng) {
  const t = tycoonTime(s.q);
  const own = ownOf(f);
  if (f.choice) if (!attempt(() => decide(s, f, 0, rng))) ignore(s, f, rng);
  const next = f.regions && range(TYCOON_REGIONS.length).find((i) => !f.regions!.includes(i));
  if (next !== undefined && f.products.length > 1 && regionCost(own, t) < f.cash * 0.4) attempt(() => openRegion(s, f, next));
  const [best] = [...(f.hires ?? [])].sort((a, b) => b.skill - a.skill);
  if (best && (f.staff?.length ?? 0) < TYCOON_MAX_STAFF && staffSkill(own, best.role) < 3 && f.cash > 40_000 * tycoonScale(t) && hireCost(best, own, t) < f.cash * 0.1) attempt(() => hire(s, f, { id: best.id }));
  const free = range(TYCOON_SERVICES.length).find((i) => t >= TYCOON_SERVICES[i].from && !f.services?.some((x) => x.i === i));
  if (free !== undefined && serviceIncome({ i: free, price: 1, users: serviceGoal(free, 1, f.base, 1) }) * 6 > serviceCost(own, t) && serviceCost(own, t) < f.cash * 0.2) attempt(() => startService(s, f, { i: free }));
}
