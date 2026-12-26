// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import {
  PHONE_CRISIS, PHONE_NEAR, PHONE_REGIONS, PHONE_SITES, phoneAlly, phoneCoupChance, phoneIncome, phoneOrderProblem, phonePlanProblem, phoneRegion, phoneScore, phoneWarChance,
} from '@docmost/editor-ext';
import { PHONE_EVENTS, PhoneState, redphone } from './engines/redphone';
import { cleanOptions } from './registry';
import { Rng } from './types';

const rngOf = (seed: number): Rng => {
  let a = seed;
  return { int: (n) => (a = (Math.imul(a, 1103515245) + 12345) & 0x7fffffff) % n };
};
/** Würfel, der immer gelingt (0) oder nie (99) */
const fixed = (x: number): Rng => ({ int: (n) => Math.min(x, n - 1) });
const start = (o: object = {}): PhoneState => redphone.setup(2, cleanOptions(redphone, { side: 'usa', ...o }), rngOf(1), 0);
const plan = (s: PhoneState, a: object[], b: object[], rng = rngOf(2)) => {
  for (const [seat, orders] of redphone.active(s).length === 1 ? [[1, b], [0, a]] as const : [[0, a], [1, b]] as const) {
    if (redphone.active(s).includes(seat)) redphone.move(s, seat, { t: 'plan', orders }, rng, 0);
  }
};
const R = phoneRegion;

describe('Rotes Telefon', () => {
  it('Weltkarte: Nachbarn gelten in beide Richtungen, alle Regionen der Schlagzeilen gibt es', () => {
    PHONE_REGIONS.forEach((r, i) => {
      expect(r.near.every((n) => ['usa', 'sov'].includes(n) || R(n) >= 0)).toBe(true);
      for (const n of PHONE_NEAR[i]) expect(PHONE_NEAR[n]).toContain(i);
    });
    for (const e of PHONE_EVENTS) for (const id of [...Object.keys(e.shift ?? {}), ...(e.calm ?? []), ...(e.hot ? [e.hot] : [])]) expect(R(id)).toBeGreaterThanOrEqual(0);
    for (const side of PHONE_SITES) expect(side.reduce((n, x) => n + x.pop, 0)).toBe(40);
    expect(new Set(PHONE_EVENTS.map((e) => e.id)).size).toBe(PHONE_EVENTS.length);
  });

  it('die Seite richtet sich nach der Einstellung', () => {
    expect(start({ side: 'usa' }).side).toEqual([0, 1]);
    expect(start({ side: 'sov' }).side).toEqual([1, 0]);
  });

  it('Verhandlungen beider Seiten heben sich auf, Hilfe wirkt doppelt', () => {
    const s = start();
    s.c[R('bra')] = 0;
    s.c[R('zaf')] = 0;
    s.money = [20, 20];
    plan(s, [{ t: 'talk', r: R('bra') }, { t: 'aid', r: R('zaf') }], [{ t: 'talk', r: R('bra') }]);
    expect(s.report.filter((e) => e.r === R('bra')).map((e) => [e.to, e.ok])).toEqual([[0, false], [0, false]]);
    expect(s.report.find((e) => e.r === R('zaf'))).toMatchObject({ a: 0, to: 2, ok: true });
    expect(s.round).toBe(1);
  });

  it('prüft Befehle, Geld und Anzahl', () => {
    const s = start();
    s.money = [8, 8];
    s.c[R('bra')] = 0;
    s.c[R('ind')] = -1;
    s.b[R('ang')] = [0, 1];
    s.c[R('ang')] = -1;
    const bad = (t: any, id: string, side = 0) => phoneOrderProblem(s, side, { t, r: R(id) });
    expect(bad('talk', 'gdr')).toBeTruthy();
    expect(bad('aid', 'ind')).toBeTruthy();
    expect(bad('talk', 'ind')).toBeNull();
    expect(bad('talk', 'ang')).toMatch(/base/);
    expect(bad('coup', 'can')).toBeTruthy();
    expect(bad('base', 'bra')).toBeTruthy();
    expect(bad('base', 'can')).toBeNull();
    expect(bad('war', 'bra')).toMatch(/border/);
    expect(bad('war', 'pol', 1)).toBeTruthy();
    expect(phonePlanProblem(s, 0, [{ t: 'arms' }, { t: 'arms' }])).toMatch(/once/);
    expect(phonePlanProblem(s, 0, [{ t: 'aid', r: R('bra') }, { t: 'space' }, { t: 'phone' }])).toBe('Not enough money');
    for (const orders of ['x', null, [{ t: 'talk', r: 999 }], [{ t: 'talk' }], [{ t: 'arms', r: 1 }], [{ t: 'constructor' }], [null], Array(5).fill({ t: 'phone' })]) {
      expect(() => redphone.move(s, 0, { t: 'plan', orders }, rngOf(1), 0)).toThrow();
    }
    expect(s.plans).toEqual([null, null]);
  });

  it('Truppen schützen vor Umsturz und Krieg', () => {
    const s = start();
    const i = R('egy');
    s.c[i] = 1;
    const before = [phoneCoupChance(s, i, 1), phoneWarChance(s, i, 1)];
    s.b[i][0] = 2;
    expect(phoneCoupChance(s, i, 1)).toBeLessThan(before[0]);
    expect(phoneWarChance(s, i, 1)).toBeLessThan(before[1]);
  });

  it('gelungener Umsturz verschiebt zwei Schritte und vertreibt Truppen, ein aufgeflogener kostet Ansehen', () => {
    const run = (x: number) => {
      const s = start();
      s.c[R('egy')] = -1;
      s.b[R('egy')] = [0, 1];
      s.money = [20, 20];
      plan(s, [{ t: 'coup', r: R('egy') }], [], fixed(x));
      return s;
    };
    const good = run(0);
    expect(good.report.find((e) => e.k === 'coup')).toMatchObject({ to: 1 });
    expect(good.b[R('egy')]).toEqual([0, 0]);
    expect(run(99).report.find((e) => e.k === 'exposed')).toMatchObject({ n: -3, to: -1 });
  });

  it('das Rote Telefon wirkt zu zweit stärker und rüstet ab', () => {
    const one = start();
    const two = start();
    for (const s of [one, two]) {
      s.ten = 60;
      s.money = [20, 20];
      s.used = PHONE_EVENTS.map((e) => e.id);
    }
    plan(one, [{ t: 'phone' }], []);
    plan(two, [{ t: 'phone' }], [{ t: 'phone' }]);
    expect(two.ten).toBeLessThan(one.ten);
    expect(two.ars).toEqual([1, 1]);
  });

  it('Geheimdienst: plant danach als Zweiter und sieht genau zwei Befehle, die andere Seite sieht nichts', () => {
    const s = start();
    s.money = [20, 20];
    plan(s, [{ t: 'spy' }], []);
    s.money = [20, 20];
    expect(redphone.active(s)).toEqual([1]);
    expect(() => redphone.move(s, 1, { t: 'plan', orders: [{ t: 'arms' }, { t: 'space' }, { t: 'phone' }] }, rngOf(3), 0)).not.toThrow();
    expect(redphone.active(s)).toEqual([0]);
    expect(redphone.view(s, 0).leak).toHaveLength(2);
    expect(redphone.view(s, 0).plan).toBeNull();
    expect(redphone.view(s, 1).leak).toEqual([]);
    expect(redphone.view(s, null).leak).toEqual([]);
    expect(redphone.view(s, null).plan).toBeNull();
  });

  it('verrät weder Befehle noch Haltung in der Krise', () => {
    const s = start();
    redphone.move(s, 0, { t: 'plan', orders: [{ t: 'arms' }] }, rngOf(3), 0);
    expect(JSON.stringify(redphone.view(s, 1))).not.toContain('"arms"');
    expect(redphone.view(s, 1).ready).toEqual([true, false]);
    const c = crisis();
    redphone.move(c, 0, { t: 'stance', x: 'push' }, rngOf(3), 0);
    expect(JSON.stringify(redphone.view(c, 1))).not.toContain('push');
    const w = start({ mode: 'hot' });
    redphone.move(w, 0, { t: 'strike', hit: [5, ...Array(11).fill(0)], def: Array(12).fill(0), peace: true }, rngOf(1), 0);
    expect(redphone.view(w, 1).war.plan).toBeNull();
    expect(redphone.view(w, 1).war.peace).toEqual([false, false]);
  });

  const crisis = (o: object = {}) => {
    const s = start(o);
    s.ten = PHONE_CRISIS;
    s.money = [20, 20];
    plan(s, [], []);
    expect(s.phase).toBe('crisis');
    return s;
  };
  const stance = (s: PhoneState, a: string, b: string, rng: Rng) => {
    redphone.move(s, 0, { t: 'stance', x: a }, rng, 0);
    redphone.move(s, 1, { t: 'stance', x: b }, rng, 0);
  };
  it('Krise: Wer allein nachgibt, verliert; beide nachgeben beruhigt', () => {
    const s = crisis();
    const before = [...s.pres];
    stance(s, 'yield', 'firm', rngOf(1));
    expect(s.pres[0]).toBeLessThan(before[0]);
    expect(s.pres[1]).toBeGreaterThan(before[1]);
    expect(s.phase).toBe('plan');
    const both = crisis();
    const old = [...both.pres];
    stance(both, 'yield', 'yield', rngOf(1));
    expect(both.pres).toEqual(old);
    expect(both.lastCrisis?.out).toBe('calm');
  });
  it('Krise: eskalieren beide, gibt es Krieg und keinen Sieger', () => {
    const s = crisis();
    stance(s, 'push', 'push', fixed(99));
    expect(redphone.result(s)).toMatchObject({ winners: [] });
    const f = crisis({ ending: 'fight' });
    stance(f, 'push', 'push', fixed(99));
    expect(f.phase).toBe('war');
    expect(redphone.result(f)).toBeNull();
  });
  it('Krise: höchstens drei Stufen', () => {
    const s = crisis();
    for (let k = 0; k < 3; k++) stance(s, 'firm', 'firm', fixed(99));
    expect(s.phase).toBe('plan');
    expect(s.lastCrisis?.out).toBe('step');
  });

  it('Roter Alarm: Treffer halbieren, Abfangraketen schützen, Frieden gewinnt für beide', () => {
    const none = Array(12).fill(0);
    const s = start({ mode: 'hot' });
    const hit = [2, ...Array(7).fill(0), 1, 0, 0, 0];
    redphone.move(s, 0, { t: 'strike', hit, def: none }, fixed(0), 0);
    redphone.move(s, 1, { t: 'strike', hit, def: [2, ...Array(11).fill(0)] }, fixed(0), 0);
    expect(s.war!.pop[0][0]).toBe(2.5);
    expect(s.war!.pop[1][0]).toBe(10);
    expect(s.war!.silo[0]).toEqual([false, true, true, true]);
    expect(redphone.view(s, 0).war.launches[0]).toBe(8);
    expect(() => redphone.move(s, 0, { t: 'strike', hit: [9, ...Array(11).fill(0)], def: none }, fixed(0), 0)).toThrow('Too many missiles');
    expect(() => redphone.move(s, 0, { t: 'strike', hit: [-1, 1, ...Array(10).fill(0)], def: none }, fixed(0), 0)).toThrow();
    expect(() => redphone.move(s, 0, { t: 'strike', hit: none.slice(1), def: none }, fixed(0), 0)).toThrow();
    for (const seat of [0, 1]) redphone.move(s, seat, { t: 'strike', hit: none, def: none, peace: true }, fixed(0), 0);
    expect(redphone.result(s)!.winners).toEqual([0, 1]);
  });

  it('Wertung und Einnahmen: Kontinent, Brennpunkt, Öl', () => {
    const s = start();
    s.c = s.c.map(() => 0);
    s.hot = [R('sau')];
    s.ev = null;
    const home = phoneIncome(s, 0).total;
    s.c[R('sau')] = 2;
    expect(phoneScore(s, 0)).toMatchObject({ regions: 2, hot: 4, areas: [], total: 6 });
    s.c[R('irn')] = 3;
    s.c[R('irq')] = 2;
    expect(phoneScore(s, 0).areas).toEqual(['orient']);
    expect(phoneIncome(s, 0).total).toBe(home + 3);
    s.ev = 'oil';
    expect(phoneIncome(s, 0).total).toBe(home + 9);
    expect(phoneAlly(s, R('sau'), 1)).toBe(false);
  });

  it('der starke Computer schlägt meistens den leichten, auf beiden Seiten', () => {
    for (const strong of [0, 1]) {
      let won = 0;
      for (let k = 1; k <= 30; k++) {
        const rng = rngOf(k * 977);
        const s = start({ rounds: 10 });
        while (!redphone.result(s)) {
          const seat = redphone.active(s)[0];
          s.level = seat === strong ? 'hard' : 'easy';
          redphone.move(s, seat, redphone.auto(s, seat, rng), rng, 0);
        }
        if (redphone.result(s)!.winners[0] === strong) won++;
      }
      expect(won).toBeGreaterThan(17);
    }
  });
});
