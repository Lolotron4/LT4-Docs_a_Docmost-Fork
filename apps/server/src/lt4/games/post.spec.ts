// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import {
  actPost, arcadeRandom, ipNumber, ipText, newPostRun, PostAct, postAnswer, postCount, PostFocus, postGates, PostLevel, postLife, postMult, postOffers, postPacket, postPlan, PostRun, PostSet, POST_HZ, POST_LIVES, POST_MAX_TICKS, POST_STOP_TICKS, POST_UPS, PostUp, replayPost, stepPost,
} from '@docmost/editor-ext';
import { cleanOptions, engineOf } from './registry';
import { Rng } from './types';

const seeded = (seed: number): Rng => {
  let a = seed;
  return { int: (n) => Math.floor((((a = (Math.imul(a, 1103515245) + 12345) >>> 0) / 4294967296) * n)) };
};
const set = (o: Partial<PostSet> = {}): PostSet => ({ seed: 11, level: 'medium', focus: 'mixed', shifts: 10, ...o });
const FOCUS: PostFocus[] = ['mixed', 'ip', 'port'];
const LEVELS: PostLevel[] = ['easy', 'medium', 'hard'];
/** Spielt mit fester Denkzeit je Paket und gelegentlichen Fehlern, ein Paket nach dem anderen */
function play(r: PostRun, seconds: number, mistakes = 0, until = Infinity, pick = 0) {
  const acts: PostAct[] = [];
  const luck = arcadeRandom(r.set.seed + 1);
  const act = (a: PostAct) => {
    expect(actPost(r, a)).toBe(true);
    acts.push(a);
  };
  let busy = 0;
  while (r.phase !== 'over' && r.shift < until) {
    if (r.phase === 'break') {
      act([r.tick, 's', postOffers(r).length ? pick : -1]);
      continue;
    }
    const it = r.items.filter((x) => !x.robot).sort((a, b) => a.life - a.at - (b.life - b.at))[0];
    if (it && !r.frozen && ++busy >= seconds * POST_HZ) {
      busy = 0;
      const gates = postGates(r.set, r.shift);
      const right = postAnswer(gates, postPacket(r.set, r.shift, it.n, gates));
      act([r.tick, 'g', it.n, luck(100) < mistakes ? (right + 1) % gates.length : right]);
      if (r.phase !== 'run') continue;
    }
    stepPost(r);
  }
  return acts;
}

describe('Paketpost', () => {
  it('rechnet Adressen richtig', () => {
    expect(ipText(ipNumber(192, 168, 1, 77))).toBe('192.168.1.77');
    const gates = [{ net: ipNumber(10, 0, 0, 0), len: 8 }, { net: ipNumber(10, 5, 0, 0), len: 16 }, { net: ipNumber(10, 5, 1, 64), len: 26 }, { net: 0, len: 0 }, { ttl: true }];
    const to = (ip: number, ttl = 64) => postAnswer(gates, { ip, port: 80, ttl });
    expect([to(ipNumber(10, 5, 1, 64)), to(ipNumber(10, 5, 1, 127)), to(ipNumber(10, 5, 1, 128)), to(ipNumber(10, 6, 0, 1)), to(ipNumber(223, 1, 1, 1)), to(ipNumber(10, 5, 1, 70), 0)]).toEqual([2, 2, 1, 0, 3, 4]);
  });

  it('hat in jeder Schicht verschiedene Rohre, und jedes Paket passt genau in eins', () => {
    for (const focus of FOCUS) for (const level of LEVELS) for (let seed = 1; seed < 40; seed += 6) for (let k = 0; k < 16; k++) {
      const s = set({ focus, level, seed: seed * 7919, shifts: 0 });
      const gates = postGates(s, k);
      const where = `${focus} ${level} ${seed} ${postPlan(s, k)}`;
      expect(gates.length).toBeGreaterThanOrEqual(3);
      expect(gates.length).toBeLessThanOrEqual(6);
      expect(new Set(gates.map((g) => JSON.stringify(g))).size).toBe(gates.length);
      const used = gates.map(() => 0);
      for (let n = 0; n < 130; n++) {
        const p = postPacket(s, k, n, gates);
        const a = postAnswer(gates, p);
        if (a < 0) throw new Error(`${where}: ${ipText(p.ip)}:${p.port}`);
        used[a]++;
        // Weder Netz- noch Broadcastadresse des Rohrs, und nie ein zweites gleich gutes Rohr
        const same = gates.filter((g) => !g.ttl && !gates[a].ttl && postAnswer([g], p) === 0 && (g.len ?? 0) === (gates[a].len ?? 0));
        expect(same.length).toBeLessThanOrEqual(1);
        const g = gates[a];
        if (g.len) expect(p.ip).toBeGreaterThan(g.net!);
      }
      if (Math.min(...used) === 0) throw new Error(`${where}: ein Rohr bleibt leer ${used}`);
    }
  });

  it('kommt beim Nachspielen in Häppchen auf denselben Stand', () => {
    for (const pick of [0, 1, 2]) {
      const a = newPostRun(set({ level: 'hard', seed: 5 + pick }));
      const acts = play(a, 0.7, 4, Infinity, pick);
      const b = newPostRun(set({ level: 'hard', seed: 5 + pick }));
      for (let i = 0; b.phase !== 'over'; ) {
        const to = Math.min(a.tick, b.tick + 173);
        const part = acts.slice(i).filter((x) => x[0] <= to);
        expect(replayPost(b, JSON.parse(JSON.stringify(part)), to)).toBe(true);
        i += part.length;
      }
      expect(b).toEqual(a);
    }
  });

  it('ist zu schaffen, wird aber schneller', () => {
    const run = (level: PostLevel, seconds: number, mistakes: number) => [1, 2, 3, 4, 5, 6].map((seed) => {
      const r = newPostRun(set({ level, seed: seed * 101, shifts: 0 }));
      play(r, seconds, mistakes, 40);
      return r.shift;
    });
    const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
    if (process.env.POST_BALANCE) for (const l of LEVELS) for (const s of [1, 1.5, 2, 2.5, 3]) console.log(l, s, run(l, s, 3).join(' '));
    expect(Math.min(...run('easy', 1.5, 0))).toBeGreaterThanOrEqual(10);
    expect(mean(run('hard', 2.5, 3))).toBeLessThan(mean(run('easy', 2.5, 3)));
    const [early, late] = [newPostRun(set()), { ...newPostRun(set()), shift: 9 }];
    expect(postLife({ ...late, set: set({ focus: 'port' }) })).toBeLessThan(postLife(early));
  });

  it('zählt Serie, Eilpost, Versicherung und Not-Halt', () => {
    const r = newPostRun(set());
    expect(actPost(r, [0, 's', 0])).toBe(false);
    expect(actPost(r, [0, 's', -1])).toBe(true);
    while (!r.items.length) stepPost(r);
    const { n } = r.items[0];
    const gates = postGates(r.set, 0);
    const right = postAnswer(gates, postPacket(r.set, 0, n));
    expect(actPost(r, [r.tick, 'g', n, 99])).toBe(false);
    expect(actPost(r, [r.tick, 'f'])).toBe(true);
    const { at } = r.items[0];
    for (let i = 0; i < POST_STOP_TICKS; i++) stepPost(r);
    expect(r.items[0].at).toBe(at);
    expect(actPost(r, [r.tick, 'f'])).toBe(false);
    r.combo = 9;
    actPost(r, [r.tick, 'g', n, right]);
    expect(postMult(r)).toBe(3);
    expect(r.score).toBe(60);
    while (!r.items.length) stepPost(r);
    r.shields = 1;
    const bad = (postAnswer(gates, postPacket(r.set, 0, r.items[0].n)) + 1) % gates.length;
    actPost(r, [r.tick, 'g', r.items[0].n, bad]);
    expect(r).toMatchObject({ lives: POST_LIVES, shields: 0, combo: 0, bad: 1 });
    while (r.phase === 'run') stepPost(r);
    expect(r).toMatchObject({ phase: 'over', lives: 0, won: false });
    expect(r.faults[0]).toMatchObject({ s: 0, g: bad });
  });

  it('bietet nur Verbesserungen an, die noch gehen', () => {
    for (let k = 1; k < 30; k++) {
      const r = { ...newPostRun(set({ seed: k })), shift: k };
      const offers = postOffers(r);
      expect(new Set(offers).size).toBe(3);
      const full = { ...r, lives: 8, ups: Object.fromEntries(Object.entries(POST_UPS)) as Record<PostUp, number> };
      expect(postOffers(full)).toEqual(['bonus']);
    }
    expect(postOffers(newPostRun(set()))).toEqual([]);
  });

  it('prüft auf dem Server alles nach und wertet mehrere Personen', () => {
    const e = engineOf('post');
    const s = e.setup(2, cleanOptions(e, { level: 'easy', shifts: 5 }), seeded(4), 0);
    const go = (seat: number, m: any) => e.move(s, seat, JSON.parse(JSON.stringify(m)), seeded(1), 0);
    const mine = structuredClone(s.seats[0].run);
    const acts = play(mine, 1);
    expect(mine).toMatchObject({ won: true, shift: 5 });
    expect(acts.length).toBe([0, 1, 2, 3, 4].reduce((a, k) => a + postCount(k) + 1, 0) - (mine.sent - acts.filter((a) => a[1] === 'g').length));
    const before = JSON.stringify(s);
    for (const bad of [{}, { from: 1, to: 0, acts: [] }, { from: 0, to: 9, acts: [] }, { from: 0, to: -1, acts: [] }, { from: 0, to: 5, acts: [[0, 's', 2]] }, { from: 0, to: POST_MAX_TICKS * 2, acts: [[0, 's']] }, { from: 0, to: 0, acts: [[0, '__proto__']] }, { from: 0, to: 0, acts: [null] }]) {
      expect(() => go(0, { t: 'run', ...bad })).toThrow();
    }
    expect(JSON.stringify(s)).toBe(before);
    for (let to = 0; !s.seats[0].done; ) {
      const { acts: from } = s.seats[0].run;
      to = Math.min(mine.tick, to + 400);
      const part = { t: 'run', from: Math.max(0, from - 1), to, acts: acts.slice(Math.max(0, from - 1)).filter((x) => x[0] <= to) };
      go(0, part);
    }
    expect(s.seats[0].run).toEqual(mine);
    expect(e.active(s)).toEqual([1]);
    expect(e.view(s, 1).run.score).toBe(0);
    expect(e.view(s, null).run).toBeNull();
    go(1, { t: 'giveup' });
    expect(e.result(s)).toMatchObject({ winners: [0], scores: [mine.score, 0] });
  });
});
