// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import {
  canLeave, copyRunes, enterDoor, finishRoom, forge, FOES, newRuneRoom, newRuneRun, newWand, packRunes, RELIC_IDS, replayRunes, RUNE_AUTO, runeRects, runeBook, runeDps, RuneRecorder, RuneRun, RUNES, runeSetup, RuneWorld, runRunes, stepRunes, unpackRunes,
  validRuneInput, WAND_IDS,
} from '@docmost/editor-ext';
import { runes, RunesState } from './engines/runes';
import { cleanOptions } from './registry';
import { Rng } from './types';

const rng: Rng = { int: (n) => 12345 % n };
const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const HOLD = { move: 0, fire: true, dash: false, wand: 0, aim: RUNE_AUTO };
/** Läuft im Kreis und schießt */
const circle = (tick: number) => packRunes({ ...HOLD, move: 1 + (Math.floor(tick / 9) % 16), dash: tick % 50 === 0 });
/** Starke Ausrüstung, mit der auch ein Kreisläufer durchkommt */
function strong(r: RuneRun) {
  for (const h of r.heroes) Object.assign(h, { hp: 5000, max: 5000, offer: null, wands: [{ ...newWand('comet', 2), s: ['seek3', 'storm3', 'spark3', 'seek3', 'power3', 'spark3', 'seek2', 'spark3', 'spark3'] }] });
}
function fight(r: RuneRun): { keys: string; w: RuneWorld } {
  const w = newRuneRoom(runeSetup(r));
  const rec = new RuneRecorder();
  while (!w.over) stepRunes(w, { 0: rec.push(w.tick, circle(w.tick)) });
  return { keys: rec.toString(), w };
}
const make = (n: number, o: object = {}) => runes.setup(n, cleanOptions(runes, o), rng, 1000) as RunesState;
const go = (s: RunesState, seat: number, m: any, now = 1000) => runes.move(s, seat, json(m), rng, now);

describe('Runenwerkstatt: Zauber', () => {
  const book = (...s: string[]) => runeBook(newWand('birch', 0, s), []);
  it('liest Stäbe von links nach rechts', () => {
    const plain = book('spark').specs[0];
    const b = book('power', 'spark', 'spark');
    expect(b.casts.map((c) => c.slots)).toEqual([[0, 1], [2]]);
    expect(b.specs[0].dmg).toBeGreaterThan(plain.dmg * 1.4);
    expect(b.specs[1].dmg).toBe(plain.dmg);
    expect(b.casts[0].mana).toBe(RUNES.power.mana + RUNES.spark.mana);
    expect(book('spark2').specs[0].dmg).toBeGreaterThan(plain.dmg * 1.4);
  });
  it('fasst Geschosse zusammen und setzt Ladungen frei', () => {
    const duo = book('duo', 'fire', 'spark', 'bubble');
    expect(duo.casts).toHaveLength(1);
    expect(duo.casts[0].shots).toEqual([0, 1]);
    // Der Verstärker steht hinter dem Verbinder und gilt nur für das nächste Geschoss
    expect(duo.specs.map((x) => x.burn > 0)).toEqual([true, false]);
    const fuse = book('fuse', 'spark', 'ember');
    expect(fuse.casts).toHaveLength(1);
    expect(fuse.casts[0].shots).toEqual([0]);
    expect(fuse.specs[0].load.map((i) => fuse.specs[i].r)).toEqual(['ember']);
    expect(book('power', 'fire').casts).toEqual([]);
    expect(book('thrift', 'spark').casts[0].mana).toBe(1);
  });
  it('macht mit jedem Geschoss, Verstärker, Stab und Relikt Schaden', () => {
    const shots = Object.keys(RUNES).filter((r) => RUNES[r].kind === 'shot');
    for (const r of shots) {
      expect([r, runeDps(newWand('birch', 0, [r]), []) > 3]).toEqual([r, true]);
    }
    const base = runeDps(newWand('birch', 0, ['spark']), []);
    for (const r of ['power', 'fire', 'venom', 'storm', 'luck', 'split']) expect([r, runeDps(newWand('birch', 0, [r, 'spark']), []) > base]).toEqual([r, true]);
    for (const k of WAND_IDS) expect(runeDps(newWand(k, 0, ['spark', 'fuse', 'spark']), [])).toBeGreaterThan(10);
    for (const r of RELIC_IDS) expect(runeDps(newWand('oak', 0, ['spark']), [r])).toBeGreaterThan(5);
  });
});

describe('Runenwerkstatt: Räume', () => {
  it('packt Eingaben verlustfrei', () => {
    for (const k of [HOLD, { move: 16, fire: false, dash: true, wand: 2, aim: 63 }]) expect(unpackRunes(packRunes(k))).toEqual(k);
    expect(validRuneInput(packRunes({ ...HOLD, move: 16, wand: 2 }))).toBe(true);
    for (const x of [-1, 1.5, '3', 17, 3 * 128, 65 * 512]) expect(validRuneInput(x)).toBe(false);
  });
  it('kommt beim Nachspielen auf denselben Stand', () => {
    for (const door of ['rune', 'elite', 'boss'] as const) {
      const r = newRuneRun(77, 1, 'medium', 15);
      strong(r);
      Object.assign(r, { depth: door === 'boss' ? 4 : 7, room: door });
      const { keys, w } = fight(r);
      expect(JSON.stringify(replayRunes(runeSetup(r), keys))).toBe(JSON.stringify(w));
      expect(w.over).toBe(1);
    }
    const r = newRuneRun(77, 1, 'medium', 15);
    strong(r);
    r.room = 'rune';
    for (const bad of ['x', '1.zzzz', '1.a.b', ',', 'a'.repeat(100_000)]) expect(replayRunes(runeSetup(r), bad)).toBeNull();
  });
  it('rechnet nach Kopieren und Speichern gleich weiter', () => {
    const r = newRuneRun(5, 3, 'hard', 15);
    strong(r);
    Object.assign(r, { depth: 12, room: 'elite' });
    const a = newRuneRoom(runeSetup(r));
    let b = json(a);
    for (let k = 0; k < 900 && !a.over; k++) {
      const input = { 0: circle(k), 1: circle(k + 60), 2: circle(k * 3) };
      stepRunes(a, input);
      stepRunes(b, input);
      if (k % 97 === 0) b = json(copyRunes(b));
    }
    b.ev = a.ev = [];
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });
  it('endet immer, auch wenn niemand etwas tut, und hält die Mengen klein', () => {
    for (const depth of [4, 9, 14, 23]) {
      const r = newRuneRun(depth * 31, 1, 'hard', 0);
      strong(r);
      r.heroes[0].hp = r.heroes[0].max = 100;
      r.heroes[0].wands = [newWand('comet', 0, ['split3', 'twin3', 'swarm3', 'trio', 'twin3', 'shards3', 'sentry3', 'vortex3'])];
      Object.assign(r, { depth, room: depth % 5 === 4 ? 'boss' : 'rune' });
      const w = newRuneRoom(runeSetup(r));
      let most = 0;
      while (!w.over) {
        stepRunes(w, { 0: packRunes(HOLD) });
        most = Math.max(most, w.shots.length + w.bads.length + w.foes.length * 5);
      }
      expect(w.tick).toBeLessThan(9001);
      expect(most).toBeLessThan(700);
      expect(JSON.stringify(w)).not.toMatch(/null,"y"|NaN/);
    }
  });
  it('lässt keinen Gegner in einer Mauer stehen', () => {
    for (let n = 0; n < 14; n++) {
      const r = newRuneRun(n * 77, 1, 'medium', 15);
      strong(r);
      Object.assign(r, { depth: n < 12 ? 3 + n : 4, room: 'rune' });
      if (r.depth % 5 === 4) r.room = 'boss';
      const w = newRuneRoom(runeSetup(r));
      while (!w.over) {
        stepRunes(w, { 0: circle(w.tick) });
        const walls = runeRects(w.layout);
        // Motten fliegen über Mauern, Bosse ragen weit darüber hinaus
        for (const f of w.foes) if (!FOES[f.k].boss && !FOES[f.k].fly && walls.some(([a, b, c, d]) => f.x > a * 40 && f.y > b * 40 && f.x < (a + c) * 40 && f.y < (b + d) * 40)) throw new Error(`${f.k} in Mauer, Raum ${r.depth}, Bild ${w.tick}`);
      }
    }
  });
  it('hilft Gefallenen gemeinsam auf', () => {
    const r = newRuneRun(3, 2, 'easy', 5);
    strong(r);
    r.room = 'rune';
    const w = newRuneRoom(runeSetup(r));
    Object.assign(w.mages[1], { down: true, hp: 0, x: w.mages[0].x, y: w.mages[0].y + 20 });
    for (let k = 0; k < 85; k++) stepRunes(w);
    expect(w.mages[1].down).toBe(false);
    expect(w.mages[1].hp).toBeGreaterThan(1000);
  });
});

describe('Runenwerkstatt: Werkstatt', () => {
  const start = () => {
    const r = newRuneRun(9, 1, 'medium', 15);
    expect(forge(r, 0, { t: 'pick', i: -1 })).toBe(false);
    expect(forge(r, 0, { t: 'pick', i: 0 })).toBe(true);
    return r;
  };
  it('verteilt nur Runen, die da sind', () => {
    const r = start();
    const h = r.heroes[0];
    expect(h.wands[0].s).toEqual(['spark', 'power', 'spark', null]);
    expect(forge(r, 0, { t: 'lay', wands: [['bounce', 'spark', 'power', 'spark']], bag: [] })).toBe(true);
    expect(h.n).toBe(2);
    for (const bad of [
      { wands: [['spark3', 'spark', 'power', 'bounce']], bag: [] }, { wands: [['spark', 'spark', 'power', null]], bag: [] }, { wands: [['spark', 'spark', 'power']], bag: ['bounce'] },
      { wands: [['spark', 'spark', 'power', 'constructor']], bag: [] }, { wands: [], bag: ['spark', 'spark', 'power', 'bounce'] }, { wands: 1, bag: null },
    ]) expect(forge(r, 0, { t: 'lay', ...bad })).toBe(false);
    expect(h.wands[0].s).toEqual(['bounce', 'spark', 'power', 'spark']);
  });
  it('verschmilzt, verkauft und handelt', () => {
    const r = start();
    const h = r.heroes[0];
    h.bag = ['fire', 'spark', 'fire'];
    expect(forge(r, 0, { t: 'merge', r: 'spark' })).toBe(false);
    expect(forge(r, 0, { t: 'merge', r: 'fire' })).toBe(true);
    expect(h.bag).toEqual(['fire2', 'spark']);
    expect(forge(r, 0, { t: 'sell', r: 'fire2' })).toBe(true);
    expect(h.gold).toBe(12);
    expect(forge(r, 0, { t: 'drop', i: 0 })).toBe(false);
    r.doors = ['shop'];
    enterDoor(r, 0);
    expect([r.depth, r.room, h.offer!.t]).toEqual([1, null, 'shop']);
    expect(forge(r, 0, { t: 'buy', i: 0 })).toBe(false);
    h.gold = 500;
    expect(forge(r, 0, { t: 'buy', i: 0 })).toBe(true);
    expect(forge(r, 0, { t: 'buy', i: 0 })).toBe(false);
    expect(h.bag).toHaveLength(2);
    expect(canLeave(h)).toBe(true);
  });
  it('gibt um die Wette allen dieselben Angebote', () => {
    const play = () => {
      const r = start();
      strong(r);
      enterDoor(r, 0);
      finishRoom(r, fight(r).w);
      return r;
    };
    expect(play()).toEqual(play());
    expect(play().heroes[0].offer!.gifts).toHaveLength(3);
  });
  it('führt bis zum letzten Raum', () => {
    const r = start();
    while (!r.over) {
      strong(r);
      enterDoor(r, 0);
      if (!r.room) continue;
      const w = newRuneRoom(runeSetup(r));
      w.over = 1;
      finishRoom(r, w);
    }
    expect([r.won, r.depth]).toEqual([true, 15]);
  });
});

describe('Runenwerkstatt: Server', () => {
  it('prüft Handgriffe und Kämpfe allein', () => {
    const s = make(1, { rooms: 5 });
    expect(() => go(s, 0, { t: 'door', i: 0 })).toThrow();
    go(s, 0, { t: 'hands', from: 0, steps: [{ t: 'pick', i: 0 }] });
    // Dieselben Handgriffe noch einmal zählen nicht doppelt
    go(s, 0, { t: 'hands', from: 0, steps: [{ t: 'pick', i: 0 }, { t: 'sell', r: 'bounce' }] });
    expect(s.runs[0].heroes[0].gold).toBe(5);
    expect(() => go(s, 0, { t: 'hands', from: 9, steps: [] })).toThrow();
    strong(s.runs[0]);
    go(s, 0, { t: 'door', i: 0 });
    expect(() => go(s, 0, { t: 'hands', from: 2, steps: [{ t: 'sell', r: 'spark' }] })).toThrow();
    expect(() => go(s, 0, { t: 'fight', depth: 0, keys: 'nix' })).toThrow();
    const { hp } = s.runs[0].heroes[0];
    go(s, 0, { t: 'again' });
    expect(s.runs[0].heroes[0].hp).toBe(hp - 10);
    const { keys, w } = fight(s.runs[0]);
    go(s, 0, { t: 'fight', depth: 0, keys });
    go(s, 0, { t: 'fight', depth: 0, keys });
    expect([s.runs[0].depth, s.runs[0].kills]).toEqual([1, w.kills]);
    expect(runes.result(s)).toBeNull();
    go(s, 0, { t: 'giveup' });
    expect(runes.result(s)).toMatchObject({ winners: [] });
  });
  it('wertet um die Wette nach Punkten', () => {
    const s = make(3, { mode: 'versus' });
    expect(s.runs).toHaveLength(3);
    s.runs[1].score = 40;
    for (const i of [0, 1, 2]) go(s, i, { t: 'giveup' });
    expect(runes.result(s)).toMatchObject({ winners: [1], scores: [0, 40, 0] });
  });
  it('spielt gemeinsam in einem Raum', () => {
    let s = make(3, { rooms: 5 });
    expect(s.runs).toHaveLength(1);
    for (const i of [0, 1, 2]) go(s, i, { t: 'hands', from: 0, steps: [{ t: 'pick', i }] });
    strong(s.runs[0]);
    go(s, 0, { t: 'door', i: 0 });
    go(s, 1, { t: 'door', i: 1 });
    go(s, 1, { t: 'door', i: null });
    go(s, 1, { t: 'door', i: 1 });
    expect(s.live).toBeNull();
    go(s, 2, { t: 'door', i: 1 }, 2000);
    expect(s.runs[0].room).toBe('relic');
    expect(s.live!.start).toBe(5500);
    expect(() => go(s, 0, { t: 'turn', k: 0, i: 17 }, 5600)).toThrow();
    let now = 5600;
    go(s, 2, { t: 'giveup' }, now);
    // Zwei spielen weiter; ein Mitspieler rechnet nebenher, was sein Browser zeigen würde
    const seen = copyRunes(s.live!.base);
    const all: any[] = [];
    while (s.live && now < 200_000) {
      now += 150;
      s = json(s);
      const k = Math.floor(((now - 5500) * 30) / 1000);
      for (const i of [0, 1]) {
        const turn = { k, s: i, i: circle(k + i * 40) };
        all.push(turn);
        if (s.live) go(s, i, { t: 'turn', ...turn }, now);
      }
      const due = runes.deadline!(s);
      if (due && due <= now) runes.tick!(s, now, rng);
    }
    expect(s.runs[0].depth).toBe(1);
    runRunes(seen, all, 99_999);
    expect(seen.over).toBe(1);
    expect(s.runs[0].kills).toBe(seen.kills);
    expect(s.runs[0].heroes[0].hp).toBe(seen.mages[0].hp);
    expect(runes.active(s)).toEqual([0, 1]);
    // Geben die Letzten auf, ist der Lauf vorbei
    go(s, 0, { t: 'giveup' }, now);
    expect(runes.result(s)).toBeNull();
    go(s, 1, { t: 'giveup' }, now);
    expect(runes.result(s)).toMatchObject({ winners: [] });
  });
  it('kennt zu jedem Gegner Werte', () => {
    for (const f of Object.values(FOES)) expect(f.hp > 0 && f.size > 0).toBe(true);
  });
});
