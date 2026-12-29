// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import {
  copyMarch, landing, MARCH_COST, MARCH_HOME_GAP, MARCH_KINDS, marchAllied, MarchCommand, marchDist, marchHomeOk, marchLimit, marchMap, MarchOrder, marchSite, marchWay, MarchWorld, newMarch, packMarch, runMarch, seaRoute, unpackMarch,
} from '@docmost/editor-ext';
import { cleanOptions, engineOf } from './registry';
import { range, Rng } from './types';

const seeded = (seed: number): Rng => {
  let a = seed;
  return { int: (n) => Math.floor((((a = (Math.imul(a, 1103515245) + 12345) >>> 0) / 4294967296) * n)) };
};
const start = (n: number, o: object = {}, seed = 5) => {
  const e = engineOf('march');
  const s = e.setup(n, cleanOptions(e, { size: 'small', map: 'continent', ...o }), seeded(seed), 0);
  return { e, s, go: (seat: number, m: object, now: number) => e.move(s, seat, m, seeded(1), now) };
};
/** Welt ohne Computer und ohne Zufallsgegner */
const world = (humans = 2, o: object = {}): MarchWorld => newMarch({ ...start(humans, { computers: 0, tribes: 'none', ...o }).s.set, nations: 0 });
let count = 0;
const give = (w: MarchWorld, s: number, m: MarchCommand, ticks = 1) => runMarch(w, [{ ...m, n: (count = Math.max(count, w.done) + 1), k: w.t, s } as MarchOrder], w.t + ticks);
const counts = (w: MarchWorld) => w.pl.map((_, s) => w.owner.reduce((n, o) => n + (o === s + 1 ? 1 : 0), 0));
/** Alles Land außer dem von Reich 1 an Reich 0 */
const conquer = (w: MarchWorld, keep: (c: number) => boolean) => {
  w.map.ground.forEach((g, c) => (w.owner[c] = g ? (keep(c) ? 2 : 1) : 0));
  counts(w).forEach((n, s) => (w.pl[s].land = n));
  // Sonst wäre das Spiel mit so viel Land sofort gewonnen
  w.set.goal = 101;
};

describe('Vormarsch', () => {
  it('erzeugt brauchbare Karten mit fairen Startplätzen', () => {
    for (const map of MARCH_KINDS) {
      const { s } = start(8, { map, size: 'medium' });
      const m = marchMap(s.set.seed, s.set.kind, s.set.size);
      expect(m.land / m.ground.length).toBeGreaterThan(0.25);
      expect(m.land / m.ground.length).toBeLessThan(0.7);
      expect(m.coast.length).toBeGreaterThan(200);
      s.set.homes.forEach((h: number, i: number) => {
        expect(marchHomeOk(m, h)).toBe(true);
        for (const o of s.set.homes.slice(0, i)) expect(marchDist(m, h, o)).toBeGreaterThanOrEqual(MARCH_HOME_GAP ** 2);
      });
    }
  });

  it('Seewege bleiben auf dem Wasser und schneiden keine Ecken', () => {
    const m = marchMap(3, 'islands', 'medium');
    const wet = m.coast.map((c) => [c + 1, c - 1, c + m.w, c - m.w].find((n) => m.sea[n] === 1)).filter((c) => c !== undefined);
    let found = 0;
    for (const i of range(20)) {
      const way = seaRoute(m, wet[(i * 97) % wet.length]!, wet[(i * 211 + 50) % wet.length]!);
      if (way.length) found++;
      way.forEach((c, k) => {
        expect(m.sea[c]).toBeGreaterThan(0);
        if (k) expect(marchDist(m, c, way[k - 1])).toBeLessThanOrEqual(2);
      });
    }
    expect(found).toBe(20);
  });

  it('rechnet aus gepacktem Stand und aus Kopien genau gleich weiter', () => {
    const { s } = start(2, { map: 'islands', computers: 5, level: 'hard', tribes: 'many' });
    const a = newMarch(s.set);
    a.pl.forEach((p) => (p.auto = true));
    a.set = { ...a.set, humans: 2 };
    // Beide Menschen lenkt der Computer, ein weiterer Platz hält das Spiel offen
    a.pl[0].auto = false;
    const orders: MarchOrder[] = [
      { n: 1, k: 3, s: 0, t: 'go', c: a.pl[1].home, p: 50 }, { n: 2, k: 400, s: 0, t: 'build', b: 'city', c: a.pl[0].home }, { n: 3, k: 905, s: 0, t: 'ask', to: 3 }, { n: 4, k: 1300, s: 0, t: 'go', c: a.pl[2].home, p: 60 },
    ];
    runMarch(a, orders, 900);
    const b = unpackMarch(a.set, packMarch(a));
    const c = copyMarch(a);
    for (const t of [910, 1307, 1800]) {
      runMarch(a, orders, t);
      runMarch(b, orders, t);
      // In kleinen Schritten wie im Browser
      while (c.t < t && !c.over) runMarch(c, orders, c.t + 1);
      expect(packMarch(b)).toBe(packMarch(a));
      expect(packMarch(c)).toBe(packMarch(a));
    }
    expect(counts(a)).toEqual(a.pl.map((p) => p.land));
    expect(a.pl.every((p) => p.troops >= 0 && p.gold >= 0 && Number.isFinite(p.troops))).toBe(true);
    expect(a.ships.length + a.builds.length).toBeGreaterThan(0);
  });

  it('erobert freies Land, Reste kehren heim, Rückzug kostet ein Zehntel', () => {
    const w = world();
    const troops = w.pl[0].troops;
    const near = w.map.ground.findIndex((g, c) => g && !w.owner[c] && marchDist(w.map, c, w.pl[0].home) < 60);
    expect(marchWay(w, 0, near)).toBe('land');
    give(w, 0, { t: 'go', c: near, p: 40 });
    expect(w.fronts).toHaveLength(1);
    const before = w.pl[0].land;
    runMarch(w, [], 60);
    expect(w.pl[0].land).toBeGreaterThan(before + 50);
    expect(w.pl[0].land).toBeLessThan(before + troops * 0.4);
    give(w, 0, { t: 'go', c: near, p: 40 });
    const front = w.fronts[0]?.n ?? 0;
    const own = w.pl[0].troops;
    if (front) {
      give(w, 0, { t: 'stop', to: -1 });
      expect(w.fronts).toHaveLength(0);
      expect(w.pl[0].troops).toBeGreaterThan(own + front * 0.85);
    }
  });

  it('Festung bremst, Verrat schwächt, Verbündete sind geschützt', () => {
    const loss = (change: (w: MarchWorld) => void) => {
      const w = world();
      const home = w.pl[1].home;
      conquer(w, (c) => marchDist(w.map, c, home) < 260);
      w.pl[0].troops = 20000;
      w.pl[1].troops = 9000;
      change(w);
      give(w, 0, { t: 'go', c: home, p: 80 }, 40);
      return w.pl[1].land;
    };
    const plain = loss(() => {});
    expect(loss((w) => w.builds.push({ id: 900, b: 'fort', c: w.pl[1].home, s: 1, lv: 1, at: 0, rest: 0 }))).toBeGreaterThan(plain);
    const w = world();
    conquer(w, (c) => marchDist(w.map, c, w.pl[1].home) < 260);
    give(w, 0, { t: 'ask', to: 1 });
    expect(marchAllied(w, 0, 1)).toBe(false);
    give(w, 1, { t: 'ask', to: 0 });
    expect(marchAllied(w, 0, 1)).toBe(true);
    give(w, 0, { t: 'go', c: w.pl[1].home, p: 50 });
    expect(w.fronts).toHaveLength(0);
    const [mine, yours] = [w.pl[0].gold, w.pl[1].gold];
    give(w, 0, { t: 'give', to: 1, gold: true, p: 50 });
    expect(w.pl[0].gold).toBeLessThan(mine);
    expect(w.pl[1].gold).toBeGreaterThan(yours + mine * 0.4);
    give(w, 0, { t: 'leave', to: 1 });
    expect(marchAllied(w, 0, 1)).toBe(false);
    expect(w.pl[0].traitor).toBeGreaterThan(w.t);
  });

  it('Boote landen, Bauwerke kosten Gold, Abwehr hält Raketen auf', () => {
    const w = world(2, { map: 'strait', size: 'medium' });
    const m = w.map;
    // Reich 0 bekommt die linke Hälfte, die rechte bleibt frei
    w.map.ground.forEach((g, c) => (w.owner[c] = g && c % m.w < m.w * 0.3 ? 1 : 0));
    counts(w).forEach((n, s) => (w.pl[s].land = n));
    w.pl[1].land = 1;
    const far = m.coast.find((c) => c % m.w > m.w * 0.8 && marchWay(w, 0, c) === 'sea')!;
    expect(landing(w, 0, far)).not.toBeNull();
    give(w, 0, { t: 'go', c: far, p: 30 });
    expect(w.ships[0].b).toBe('boat');
    w.pl[1].dead = false;
    for (let i = 0; i < 1200 && w.ships.some((x) => x.b === 'boat'); i++) runMarch(w, [], w.t + 1);
    expect(w.owner[w.map.coast.find((c) => c % m.w > m.w * 0.6 && w.owner[c] === 1)!]).toBe(1);

    const spot = m.ground.findIndex((g, c) => g && w.owner[c] === 1 && !!marchSite(w, 0, 'base', c));
    w.pl[0].gold = MARCH_COST.base - 1;
    give(w, 0, { t: 'build', b: 'base', c: spot });
    expect(w.builds).toHaveLength(0);
    w.pl[0].gold = 20000;
    give(w, 0, { t: 'build', b: 'base', c: spot }, 60);
    expect(w.builds).toHaveLength(1);
    const goal = w.map.ground.findIndex((g, c) => g && w.owner[c] === 0 && c % m.w > m.w * 0.55);
    const shoot = (guard: boolean) => {
      const x = copyMarch(w);
      x.owner[goal] = 2;
      x.pl[1] = { ...x.pl[1], land: 1, troops: 100, dead: false };
      if (guard) x.builds.push({ id: 901, b: 'shield', c: goal, s: 1, lv: 1, at: 0, rest: 0 });
      give(x, 0, { t: 'fire', b: 'rocket', c: goal });
      const seen: string[] = [];
      for (let i = 0; i < 100; i++) {
        x.events = [];
        runMarch(x, [], x.t + 1);
        seen.push(...x.events.map((e) => e.e));
      }
      return seen;
    };
    expect(shoot(false)).toContain('blast');
    expect(shoot(true)).toContain('stopped');
    expect(shoot(true)).not.toContain('blast');
  });

  it('Bevölkerung bleibt unter der Grenze, Städte heben sie an', () => {
    const w = world();
    const limit = marchLimit(w, 0);
    runMarch(w, [], 1500);
    expect(w.pl[0].troops).toBeLessThanOrEqual(limit);
    expect(w.pl[0].troops).toBeGreaterThan(limit * 0.8);
    give(w, 0, { t: 'build', b: 'city', c: w.pl[0].home }, 60);
    expect(marchLimit(w, 0)).toBeGreaterThan(limit + 5000);
  });

  it('Ablauf: Startplatz, bereit, Befehle, Pause nur allein, neuer Grundstand, Ergebnis', () => {
    const { e, s, go } = start(2, { computers: 3 });
    expect(() => go(0, { t: 'home', c: s.set.homes[1] }, 10)).toThrow('Too close');
    go(0, { t: 'ready' }, 20);
    expect(s.started).toBe(false);
    go(1, { t: 'ready' }, 30);
    expect(s.started).toBe(true);
    expect(() => go(0, { t: 'order', o: { t: 'go', c: 5, p: 50 } }, 100)).toThrow('Wait for the start');
    expect(() => go(0, { t: 'rate', n: 0 }, 5000)).toThrow();
    for (const bad of [{ t: 'go', c: -1, p: 50 }, { t: 'go', c: 5, p: 101 }, { t: 'build', b: 'x', c: 5 }, { t: 'ask', to: 99 }, { t: 'hack' }]) expect(() => go(0, { t: 'order', o: bad }, 5000)).toThrow();
    go(0, { t: 'order', o: { t: 'go', c: s.set.homes[1], p: 50, extra: 1 } }, 5000);
    expect(s.orders[0]).toEqual({ t: 'go', c: s.set.homes[1], p: 50, n: 1, k: 21, s: 0 });
    expect(() => range(30).forEach(() => go(0, { t: 'order', o: { t: 'say', e: 1 } }, 5100))).toThrow('Too many orders');
    expect(e.tick!(s, 50_000, seeded(1))).toBe(true);
    expect(s.orders).toEqual([]);
    expect(s.baseAt % 10).toBe(0);
    expect(JSON.stringify(s)).not.toMatch(/"\w*_\w*":/);
    // Nach einem Neustart fehlt der Zwischenspeicher: dieselbe Welt aus dem gespeicherten Stand
    const copy = JSON.parse(JSON.stringify(s));
    copy.id = 'restart';
    e.tick!(s, 90_000, seeded(1));
    e.tick!(copy, 90_000, seeded(1));
    expect(copy.base).toBe(s.base);
    go(0, { t: 'giveup' }, 91_000);
    expect(e.result(s)).toBeNull();
    for (let now = 95_000; !e.result(s); now += 5000) e.tick!(s, now, seeded(1));
    expect(e.result(s)!.winners).not.toContain(0);
    expect(e.active(s)).toEqual([]);
  }, 60_000);

  it('allein: Pause hält die Zeit an, Befehle wirken trotzdem, Aufgeben beendet das Spiel', () => {
    const { e, s, go } = start(1, { computers: 1 });
    go(0, { t: 'ready' }, 0);
    go(0, { t: 'rate', n: 0 }, 4000);
    expect(s.tick).toBe(10);
    expect(e.deadline!(s)).toBeNull();
    go(0, { t: 'order', o: { t: 'say', e: 2 } }, 60_000);
    expect(s.orders[0].k).toBe(10);
    go(0, { t: 'rate', n: 3 }, 60_000);
    e.tick!(s, 61_000, seeded(1));
    go(0, { t: 'rate', n: 1 }, 61_000);
    expect(s.tick).toBe(50);
    go(0, { t: 'giveup' }, 62_000);
    expect(e.result(s)!.winners).toEqual([]);
  });
});
