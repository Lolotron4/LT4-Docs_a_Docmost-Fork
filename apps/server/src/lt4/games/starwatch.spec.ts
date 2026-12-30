// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import {
  copyStar, finishStar, newStarLevel, newStarRun, packStar, pickStar, replayStar, runStar, STAR_BOSS_EVERY, STAR_FOES, STAR_MAX_INPUT, STAR_SHIP_Y, STAR_UPGRADES, STAR_W, starBoss, StarRecorder, starSetup, StarSetup, starStyleOf,
  StarWorld, stepStar, unpackStar, validStarInput,
} from '@docmost/editor-ext';
import { starwatch, StarwatchState } from './engines/starwatch';
import { cleanOptions } from './registry';
import { Rng } from './types';

const rng: Rng = { int: (n) => 12345 % n };
const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));
/** Fährt hin und her und schießt, ab und zu mit Nova */
const patrol = (tick: number) => packStar({ dir: 3, fire: true, nova: tick % 300 === 299, to: 10 + Math.abs(((tick >> 2) % 140) - 70) });
const STRONG = { cannon: 3, power: 6, rate: 5, rocket: 4, spread: 3, pierce: 3, crit: 4, burst: 3, frost: 2, drone: 2, shield: 3, hunter: 3, barrier: 3, salvage: 2, engine: 3, nova: 3 };
const setup = (o: Partial<StarSetup> = {}): StarSetup => ({ seed: 7, depth: 3, style: 'line', level: 'medium', ships: [{ lives: 90, max: 90, novas: 3, up: {} }], ...o });
function fight(s: StarSetup): { keys: string; w: StarWorld } {
  const w = newStarLevel(s);
  const rec = new StarRecorder();
  while (!w.over) {
    const i = rec.push(w.tick, patrol(w.tick));
    stepStar(w, i === undefined ? {} : { 0: i });
  }
  return { keys: rec.toString(), w };
}
const make = (n: number, o: object = {}) => starwatch.setup(n, cleanOptions(starwatch, o), rng, 1000) as StarwatchState;
const go = (s: StarwatchState, seat: number, m: any, now = 1000) => starwatch.move(s, seat, json(m), rng, now);

describe('Sternenwacht: Level', () => {
  it('packt Eingaben verlustfrei', () => {
    for (const k of [{ dir: 1, fire: true, nova: false, to: 0 }, { dir: 3, fire: false, nova: true, to: 90 }]) expect(unpackStar(packStar(k))).toEqual(k);
    expect(validStarInput(packStar({ dir: 3, fire: true, nova: true, to: 90 }))).toBe(true);
    for (const x of [-1, 1.5, '3', 91 * 16, null]) expect(validStarInput(x)).toBe(false);
  });
  it('kommt beim Nachspielen in beiden Spielarten und bei allen Bossen auf denselben Stand', () => {
    for (const style of ['line', 'dive'] as const) for (const depth of [1, 2, 8, 5, 10, 15, 20]) {
      const s = setup({ style, depth, ships: [{ lives: 90, max: 90, novas: 3, up: depth > 2 ? STRONG : {} }] });
      const { keys, w } = fight(s);
      expect(JSON.stringify(replayStar(s, keys))).toBe(JSON.stringify(w));
      expect([style, depth, w.over]).toEqual([style, depth, 1]);
      expect(w.score).toBeGreaterThan(0);
    }
    for (const bad of ['x', '1.zzz', '1.a.b', ',', 'a'.repeat(STAR_MAX_INPUT + 1)]) expect(replayStar(setup(), bad)).toBeNull();
  });
  it('rechnet nach Kopieren und Speichern gleich weiter', () => {
    const ship = { lives: 30, max: 30, novas: 3, up: STRONG };
    const a = newStarLevel(setup({ style: 'dive', depth: 13, level: 'hard', ships: [ship, ship, ship, ship] }));
    let b = json(a);
    for (let k = 0; k < 900 && !a.over; k++) {
      const input = { 0: patrol(k), 1: patrol(k + 60), 2: patrol(k * 3), 3: patrol(k + 200) };
      stepStar(a, input);
      stepStar(b, input);
      if (k % 97 === 0) b = json(copyStar(b));
    }
    b.ev = a.ev = [];
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });
  it('endet immer, auch wenn niemand etwas tut, und hält die Mengen klein', () => {
    for (const style of ['line', 'dive'] as const) for (const depth of [1, 7, 10, 20, 33]) {
      const w = newStarLevel(setup({ style, depth, level: 'hard', ships: [{ lives: 6, max: 6, novas: 0, up: { shield: 3 } }] }));
      let most = 0;
      while (!w.over && w.tick < 12_000) {
        stepStar(w);
        most = Math.max(most, w.shots.length + w.bads.length + w.foes.length);
      }
      expect([style, depth, w.over]).toEqual([style, depth, 2]);
      expect(most).toBeLessThan(260);
      expect(JSON.stringify(w)).not.toMatch(/null|NaN/);
    }
  });
  it('hält Schiffe im Feld und die Formation sichtbar', () => {
    const w = newStarLevel(setup({ depth: 4 }));
    for (let k = 0; k < 1500 && !w.over; k++) {
      stepStar(w, { 0: packStar({ dir: k % 400 < 200 ? 1 : 2, fire: false, nova: false, to: 0 }) });
      expect(w.ships[0].x).toBeGreaterThanOrEqual(18);
      expect(w.ships[0].x).toBeLessThanOrEqual(STAR_W - 18);
      for (const f of w.foes) if (f.s === 2 && (f.x < 0 || f.x > STAR_W)) throw new Error(`Gegner außerhalb: ${f.x} in Bild ${k}`);
    }
  });
  it('gibt ein gefangenes Schiff als Begleiter zurück', () => {
    const w = newStarLevel(setup({ style: 'dive', depth: 2, ships: [{ lives: 3, max: 4, novas: 0, up: {} }] }));
    w.foes = [{ ...w.foes[0], k: 'catcher', s: 4, t: 18, x: w.ships[0].x, y: 300, p: 0, hp: 5, max: 5 }, { ...w.foes[1], s: 2 }];
    w.ships[0].inv = 0;
    for (let k = 0; k < 40 && w.foes[0].held < 0; k++) stepStar(w);
    expect([w.foes[0].held, w.ships[0].lives]).toEqual([0, 2]);
    w.shots = [{ o: 0, x: w.foes[0].x, y: w.foes[0].y + 10, vx: 0, vy: -2, d: 50, p: 0, h: [] }];
    stepStar(w);
    expect(w.ships[0].twin).toBe(true);
    // Ein Treffer kostet erst den Begleiter
    w.ships[0].inv = 0;
    w.bads = [{ x: w.ships[0].x, y: STAR_SHIP_Y, vx: 0, vy: 0, r: 5 }];
    stepStar(w);
    expect([w.ships[0].twin, w.ships[0].lives]).toEqual([false, 2]);
  });
});

describe('Sternenwacht: Aufstieg', () => {
  it('bietet passende Aufrüstungen an und verbucht sie', () => {
    for (const style of ['line', 'dive', 'mixed']) {
      const r = newStarRun(11, 1, style, 'medium', 0);
      for (let n = 0; n < 70; n++) {
        const offer = r.heroes[0].offer!;
        expect(offer.length).toBeGreaterThan(0);
        expect(new Set(offer).size).toBe(offer.length);
        if (style !== 'mixed') for (const id of offer) expect([undefined, style]).toContain(STAR_UPGRADES[id].only);
        expect(pickStar(r, 0, offer.length)).toBe(false);
        expect(pickStar(r, 0, n % offer.length)).toBe(true);
        expect(pickStar(r, 0, 0)).toBe(false);
        r.live = true;
        const w = newStarLevel(starSetup(r));
        w.over = 1;
        finishStar(r, w);
      }
      for (const [id, n] of Object.entries(r.heroes[0].up)) expect(n).toBeLessThanOrEqual(STAR_UPGRADES[id].max);
    }
  });
  it('wechselt gemischt die Spielart und bringt jedes fünfte Level einen Boss', () => {
    expect([1, 2, 3].map((n) => starStyleOf({ style: 'mixed' }, n))).toEqual(['line', 'dive', 'line']);
    for (let n = 1; n < 45; n++) expect(!!starBoss(n)).toBe(n % STAR_BOSS_EVERY === 0);
    for (const f of Object.values(STAR_FOES)) expect(f.hp > 0 && f.size > 0).toBe(true);
  });
  it('holt Abgeschossene im nächsten Level zurück', () => {
    const r = newStarRun(3, 2, 'line', 'medium', 0);
    r.live = true;
    const w = newStarLevel(starSetup(r));
    Object.assign(w.ships[1], { down: true, lives: 0 });
    w.over = 1;
    finishStar(r, w);
    expect(r.heroes.map((h) => h.lives)).toEqual([4, 1]);
  });
});

describe('Sternenwacht: Server', () => {
  it('prüft Aufstieg und Level allein', () => {
    const s = make(1, { goal: 5 });
    expect(s.until).toBeNull();
    expect(() => go(s, 0, { t: 'level', depth: 0, keys: '' })).toThrow();
    expect(() => go(s, 0, { t: 'pick', depth: 0, i: 7 })).toThrow();
    go(s, 0, { t: 'pick', depth: 0, i: 0 });
    go(s, 0, { t: 'pick', depth: 0, i: 1 });
    expect(Object.values(s.runs[0].heroes[0].up)).toEqual([1]);
    expect(() => go(s, 0, { t: 'level', depth: 0, keys: 'nix' })).toThrow();
    const h = s.runs[0].heroes[0];
    const { lives } = h;
    go(s, 0, { t: 'again' });
    expect(h.lives).toBe(lives - 1);
    h.lives = h.max = 50;
    const { keys, w } = fight(starSetup(s.runs[0]));
    go(s, 0, { t: 'level', depth: 0, keys });
    go(s, 0, { t: 'level', depth: 0, keys });
    expect([s.runs[0].depth, s.runs[0].score]).toEqual([1, w.score + 50]);
    expect(starwatch.result(s)).toBeNull();
    go(s, 0, { t: 'giveup' });
    expect(starwatch.result(s)).toMatchObject({ winners: [] });
  });
  it('wertet um die Wette nach Punkten und bietet allen dasselbe an', () => {
    const s = make(4, { mode: 'versus', style: 'dive' });
    expect(s.runs).toHaveLength(4);
    expect(s.runs[1]).toEqual(s.runs[3]);
    s.runs[1].score = 40;
    for (const i of [0, 1, 2, 3]) go(s, i, { t: 'giveup' });
    expect(starwatch.result(s)).toMatchObject({ winners: [1], scores: [0, 40, 0, 0] });
  });
  it('wählt gemeinsam nach Ablauf der Zeit von selbst', () => {
    const s = make(2);
    go(s, 0, { t: 'pick', depth: 0, i: 0 });
    expect(s.live).toBeNull();
    const due = starwatch.deadline!(s)!;
    expect(starwatch.tick!(s, due - 1, rng)).toBe(false);
    expect(starwatch.tick!(s, due, rng)).toBe(true);
    expect(s.live!.start).toBe(due + 3500);
    // Wer jetzt erst wählt, stört nicht
    const before = json(s);
    go(s, 1, { t: 'pick', depth: 0, i: 0 }, due);
    expect(s).toEqual(before);
  });
  it('spielt gemeinsam in einem Level', () => {
    let s = make(4, { style: 'mixed' });
    expect(s.runs).toHaveLength(1);
    s.runs[0].heroes.forEach((h) => Object.assign(h, { lives: 50, max: 50 }));
    for (const i of [0, 1, 2]) go(s, i, { t: 'pick', depth: 0, i: 0 });
    // Die letzte Person steigt aus, statt zu wählen: Es geht trotzdem los
    go(s, 3, { t: 'giveup' }, 2000);
    expect(s.live!.start).toBe(5500);
    expect(s.live!.base.ships[3].gone).toBe(true);
    expect(() => go(s, 0, { t: 'turn', k: 0, i: 5000 }, 5600)).toThrow();
    const seen = copyStar(s.live!.base);
    const all: any[] = [];
    let now = 5600;
    while (s.live && now < 250_000) {
      now += 150;
      s = json(s);
      const k = Math.floor(((now - 5500) * 30) / 1000);
      for (const i of [0, 1, 2]) {
        const turn = { k, s: i, i: patrol(k + i * 90) };
        all.push(turn);
        if (s.live) go(s, i, { t: 'turn', ...turn }, now);
      }
      const due = starwatch.deadline!(s);
      if (s.live && due && due <= now) starwatch.tick!(s, now, rng);
    }
    expect(s.runs[0].depth).toBe(1);
    runStar(seen, all, 99_999);
    expect(seen.over).toBe(1);
    expect(s.runs[0].kills).toBe(seen.kills);
    expect(s.runs[0].heroes.slice(0, 3).map((h) => h.lives)).toEqual(seen.ships.slice(0, 3).map((x) => x.lives));
    expect(starwatch.active(s)).toEqual([0, 1, 2]);
    for (const i of [0, 1, 2]) go(s, i, { t: 'giveup' }, now);
    expect(starwatch.result(s)).toMatchObject({ winners: [] });
  });
});
