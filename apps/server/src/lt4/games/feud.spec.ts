// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import {
  copyFeud, feudAge, FEUD_AGES, FEUD_CROWD, FEUD_HZ, feudKind, FeudOrder, FEUD_QUEUE, FEUD_SPECIAL_REST, FEUD_SPECIAL_TIME, feudUnit, FEUD_W, FeudWorld, FEUD_XP, newFeud, runFeud,
} from '@docmost/editor-ext';
import { cleanOptions, engineOf } from './registry';
import { range, Rng } from './types';

const seeded = (seed: number): Rng => {
  let a = seed;
  return { int: (n) => Math.floor((((a = (Math.imul(a, 1103515245) + 12345) >>> 0) / 4294967296) * n)) };
};
const start = (n: number, o: object = {}) => {
  const e = engineOf('feud');
  const s = e.setup(n, cleanOptions(e, o), seeded(5), 0);
  return { e, s, go: (seat: number, m: object, now: number) => e.move(s, seat, m, seeded(1), now) };
};
/** Zwei Menschen ohne Computer */
const duel = (o: object = {}): FeudWorld => newFeud({ seed: 7, sides: [0, 1], humans: 2, level: 'medium', pace: 1, minutes: 25, ...o });
const put = (w: FeudWorld, d: number, role: number, p: number, age = 0) => {
  const k = feudKind(age, role);
  const u = { id: w.id++, s: w.set.sides.indexOf(d), d, k, p, hp: feudUnit(k).hp, at: 0, hit: -99 };
  w.units.push(u);
  return u;
};

describe('Ewige Feinde', () => {
  it('rechnet aus Kopien, aus JSON und in kleinen Schritten genau gleich', () => {
    const a = duel({ sides: [0, 1, 0, 1], humans: 1, level: 'hard' });
    const orders: FeudOrder[] = [{ k: 3, s: 0, c: 'train', r: 0 }, { k: 40, s: 0, c: 'tower', i: 0, b: 0 }, { k: 420, s: 0, c: 'special' }, { k: 700, s: 0, c: 'train', r: 3 }];
    runFeud(a, orders, 500);
    const b: FeudWorld = JSON.parse(JSON.stringify(a));
    const c = copyFeud(a);
    runFeud(a, orders, 4000);
    runFeud(b, orders, 4000);
    while (c.tick < 4000 && !c.over) runFeud(c, orders, c.tick + 7 > 4000 ? 4000 : c.tick + 7);
    const text = (w: FeudWorld) => JSON.stringify({ ...w, events: [] });
    expect(text(b)).toBe(text(a));
    expect(text(c)).toBe(text(a));
    expect(text(a)).not.toMatch(/"\w*_\w*":/);
  });

  it('ist für beide Seiten gleich', () => {
    const w = duel();
    const both = (k: number, r: number): FeudOrder[] => [0, 1].map((s) => ({ k, s, c: 'train', r }));
    runFeud(w, [...both(0, 0), ...both(1, 1), ...both(60, 0), ...both(61, 2)], 900);
    expect(w.sides[0].hp).toBe(w.sides[1].hp);
    expect(w.pl[0].gold).toBeCloseTo(w.pl[1].gold);
    expect(w.pl[0].killed).toBe(w.pl[1].killed);
    expect(w.pl[0].killed).toBeGreaterThan(0);
  });

  it('Ausbildung: kostet Gold, höchstens fünf, Abbruch gibt alles zurück, niemand überholt', () => {
    const w = duel();
    w.pl[0].gold = 1000;
    runFeud(w, range(7).map((): FeudOrder => ({ k: 0, s: 0, c: 'train', r: 0 })), 1);
    expect(w.pl[0].queue).toHaveLength(FEUD_QUEUE);
    const gold = w.pl[0].gold;
    runFeud(w, [{ k: 1, s: 0, c: 'cancel', i: 4 }], 2);
    expect(w.pl[0].queue).toHaveLength(4);
    expect(w.pl[0].gold).toBeGreaterThanOrEqual(gold + feudUnit(0).cost);
    // Der Koloss kommt erst im letzten Zeitalter
    runFeud(w, [{ k: 2, s: 0, c: 'train', r: 4 }], 3);
    expect(w.pl[0].queue).toHaveLength(4);
    for (let t = 4; t < 300; t++) {
      runFeud(w, [], t);
      w.units.slice(1).forEach((u, i) => expect(w.units[i].p - u.p).toBeGreaterThanOrEqual(39.9));
    }
    expect(w.pl[0].sent).toBe(4);
  });

  it('Speerträger schlagen Schwere, Schwere schlagen Nahkämpfer, und Gegner gehen nicht durcheinander hindurch', () => {
    const fight = (a: number, n: number, b: number) => {
      const w = duel();
      range(n).forEach((i) => put(w, 0, a, 700 - i * 45));
      put(w, 1, b, 750);
      while (w.units.some((u) => u.d === 0) && w.units.some((u) => u.d === 1) && w.tick < 2000) {
        runFeud(w, [], w.tick + 1);
        const [x, y] = [0, 1].map((d) => w.units.find((u) => u.d === d));
        if (x && y) expect(x.p + y.p).toBeLessThanOrEqual(FEUD_W);
      }
      return w.units[0]?.d;
    };
    expect(fight(2, 2, 3)).toBe(0);
    expect(fight(0, 2, 3)).toBe(1);
  });

  it('Aufstieg: nur mit genug Erfahrung, stärkt die Festung, Beute für die ganze Seite', () => {
    const w = duel({ sides: [0, 1, 0], humans: 3 });
    runFeud(w, [{ k: 0, s: 0, c: 'age' }], 1);
    expect(w.pl[0].age).toBe(0);
    w.pl[0].xp = FEUD_XP[1];
    const max = w.sides[0].max;
    runFeud(w, [{ k: 1, s: 0, c: 'age' }], 2);
    expect(w.pl.map((p) => p.age)).toEqual([1, 0, 0]);
    expect(feudAge(w, 0)).toBe(1);
    expect(w.sides[0].max).toBeGreaterThan(max);
    put(w, 0, 3, 780);
    put(w, 1, 0, 780);
    const gold = w.pl.map((p) => p.gold);
    runFeud(w, [], 100);
    expect(w.pl[2].gold).toBeGreaterThan(gold[2] + 100 * 0.2);
    expect(w.pl[2].killed).toBe(0.5);
  });

  it('Türme: Platz kaufen, ersetzen, verkaufen, fremde bleiben stehen, Geschosse treffen', () => {
    const w = duel({ sides: [0, 1, 0], humans: 3 });
    const give = (s: number, o: object) => runFeud(w, [{ k: w.tick, s, ...o } as FeudOrder], w.tick + 1);
    w.pl.forEach((p) => (p.gold = 5000));
    give(0, { c: 'tower', i: 1, b: 0 });
    expect(w.sides[0].towers[1]).toBeNull();
    give(0, { c: 'slot' });
    give(0, { c: 'tower', i: 1, b: 0 });
    expect(w.sides[0].towers[1]).toMatchObject({ k: 0, s: 0 });
    give(2, { c: 'tower', i: 1, b: 1 });
    give(2, { c: 'sell', i: 1 });
    expect(w.sides[0].towers[1]).toMatchObject({ k: 0, s: 0 });
    const gold = w.pl[0].gold;
    give(0, { c: 'tower', i: 1, b: 1 });
    expect(gold - w.pl[0].gold).toBeLessThan(170);
    const foe = put(w, 1, 3, FEUD_W - 400);
    runFeud(w, [], w.tick + 40);
    expect(foe.hp).toBeLessThan(feudUnit(foe.k).hp);
    give(0, { c: 'sell', i: 1 });
    expect(w.sides[0].towers[1]).toBeNull();
  });

  it('Spezialangriffe wirken in jedem Zeitalter und brauchen eine Pause', () => {
    for (const age of range(FEUD_AGES)) {
      const w = duel();
      w.tick = 1000;
      w.pl[0].age = age;
      const foes = range(8).map((i) => put(w, 1, 0, 1000 - i * 50, age));
      const own = put(w, 0, 3, 100, age);
      own.hp = 1;
      runFeud(w, [{ k: 1000, s: 0, c: 'special' }], 1001);
      expect(w.pl[0].rest).toBe(1000 + FEUD_SPECIAL_REST);
      runFeud(w, [{ k: 1001, s: 0, c: 'special' }], 1000 + FEUD_SPECIAL_TIME[age]);
      if (age === 2) expect(own.hp).toBeGreaterThan(feudUnit(own.k).hp * 0.5);
      else expect(foes.filter((u) => u.hp < feudUnit(u.k).hp).length).toBeGreaterThan(3);
      expect(w.fx).toHaveLength(0);
    }
  });

  it('Computer spielen jede Stärke zu Ende, bleiben in den Grenzen, und schwer ist schwerer als leicht', () => {
    const play = (seed: number, level: string) => {
      // Links lenkt die Vertretung ohne Auf- oder Abschlag
      const w = duel({ humans: 1, level, seed });
      w.pl[0].auto = true;
      while (!w.over) {
        runFeud(w, [], w.tick + 50);
        w.events = [];
        expect(w.units.length).toBeLessThanOrEqual(2 * FEUD_CROWD);
        expect(w.pl.every((p) => p.gold >= 0 && Number.isFinite(p.gold))).toBe(true);
      }
      expect(w.tick).toBeLessThanOrEqual(25 * 60 * FEUD_HZ);
      return w.best;
    };
    const lost = (level: string) => range(8).filter((i) => play(i * 77 + 3, level) === 1).length;
    expect(lost('easy')).toBeLessThan(lost('hard'));
  });

  it('Seiten: abwechselnd, der Computer füllt auf, gemeinsam gegen gleich viele Computer', () => {
    expect(start(1).s.base.set.sides).toEqual([0, 1]);
    expect(start(2).s.base.set.sides).toEqual([0, 1]);
    expect(start(3).s.base.set.sides).toEqual([0, 1, 0, 1]);
    expect(start(4).s.base.set.sides).toEqual([0, 1, 0, 1]);
    expect(start(2, { mode: 'coop' }).s.base.set.sides).toEqual([0, 0, 1, 1]);
  });

  it('Ablauf: bereit, Befehle mit Nachsicht, ungültige abgewiesen, Aufgeben entscheidet', () => {
    const { e, s, go } = start(2);
    go(0, { t: 'ready' }, 10);
    expect(() => go(0, { t: 'turn', k: 0, c: 'train', r: 0 }, 20)).toThrow('Wait for the start');
    go(1, { t: 'ready' }, 20);
    expect(s.start).toBe(3520);
    expect(() => go(0, { t: 'rate', n: 0 }, 5000)).toThrow();
    for (const bad of [{ c: 'train', r: 9 }, { c: 'tower', i: 9, b: 0 }, { c: 'tower', i: 0, b: -1 }, { c: 'x' }, { c: 'sell' }]) expect(() => go(0, { t: 'turn', k: 5, ...bad }, 5000)).toThrow();
    // Kommt verspätet an und gilt trotzdem zu seinem Schritt; Zusätze fallen weg
    go(0, { t: 'turn', k: 8, c: 'train', r: 0, extra: 1 }, 5000);
    expect(s.turns).toEqual([{ k: 8, s: 0, c: 'train', r: 0 }]);
    // Weit in die Zukunft geht nicht
    go(1, { t: 'turn', k: 9999, c: 'train', r: 1 }, 5000);
    expect(s.turns[1].k).toBe(18);
    go(0, { t: 'check' }, 9000);
    expect(s.turns).toEqual([]);
    expect(s.base.pl.map((p: any) => p.sent)).toEqual([1, 1]);
    expect(() => range(30).forEach(() => go(0, { t: 'turn', k: 60, c: 'train', r: 0 }, 9100))).toThrow('Too many orders');
    go(1, { t: 'giveup' }, 9200);
    expect(e.result(s)).toEqual({ winners: [0], reason: 'The other side has given up' });
    expect(e.active(s)).toEqual([]);
  });

  it('allein: Pause hält die Zeit an, Tempo zählt mit, der Server beendet das Spiel von selbst', () => {
    const { e, s, go } = start(1, { minutes: 15 });
    go(0, { t: 'ready' }, 0);
    go(0, { t: 'rate', n: 0 }, 4500);
    expect(s.tick).toBe(10);
    expect(e.deadline!(s)).toBeNull();
    expect(() => go(0, { t: 'turn', k: 10, c: 'train', r: 0 }, 60_000)).toThrow();
    go(0, { t: 'rate', n: 3 }, 60_000);
    go(0, { t: 'rate', n: 1 }, 61_000);
    expect(s.tick).toBe(50);
    let now = 61_000;
    while (!e.result(s) && now < 3_600_000) e.tick!(s, (now = e.deadline!(s)!), seeded(1));
    expect(e.result(s)).toEqual({ winners: [], reason: 'A fortress has fallen' });
  });

  it('gibt eine Person im Team auf, übernimmt der Computer ihre Truppen', () => {
    const { e, s, go } = start(4);
    range(4).forEach((i) => go(i, { t: 'ready' }, 0));
    go(2, { t: 'giveup' }, 10_000);
    expect(e.result(s)).toBeNull();
    expect(s.base.pl[2].auto).toBe(true);
    go(0, { t: 'giveup' }, 11_000);
    expect(e.result(s)!.winners).toEqual([1, 3]);
  });
});
