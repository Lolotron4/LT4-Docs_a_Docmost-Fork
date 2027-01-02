// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { FW_ATTACKS, FW_NEEDS, FW_UPGRADE_GROUPS, FW_UPGRADE_IDS, FW_UPGRADES, fwAttack, fwCleanRule, fwDay, fwDecide, fwInNet, fwIpText, fwNeedState, fwNetText, fwParseNet, FwRule, fwSlots } from '@docmost/editor-ext';
import { firewall, FwState } from './engines/firewall';
import { cleanOptions } from './registry';
import { range, Rng } from './types';

const rngOf = (seed: number): Rng => {
  let a = seed;
  return {
    int(n) {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
    },
  };
};
const start = (n = 1, o: object = {}, seed = 1): FwState => firewall.setup(n, cleanOptions(firewall, o), rngOf(seed), 0);
const allow = (s: string, d: string, p = 'any'): FwRule => ({ a: 1, s, d, p });
const deny = (s: string, d = 'any', p = 'any'): FwRule => ({ a: 0, s, d, p });
const ip = (text: string) => fwParseNet(text)!.ip;
const current = (s: FwState) => s.needs.filter((n) => n.from <= s.day && (!n.to || n.to >= s.day));
const exact = (s: FwState) => current(s).map((n) => allow(n.s, n.d, n.p));
const go = (s: FwState, seat: number, rules: unknown, extra: object = {}, seed = 7) => firewall.move(s, seat, { t: 'go', d: s.day, rules, ...extra }, rngOf(seed), 0);

describe('Hacker-Abwehr', () => {
  it('rechnet mit Netzadressen und Masken', () => {
    expect(fwNetText(fwParseNet('203.0.113.77/26')!)).toBe('203.0.113.64/26');
    expect(fwNetText(fwParseNet(' 10.0.3.7 ')!)).toBe('10.0.3.7/32');
    expect(fwNetText(fwParseNet('255.255.255.255/0')!)).toBe('0.0.0.0/0');
    for (const bad of ['', '1.2.3', '1.2.3.256', '1.2.3.4/33', '1.2.3.4/', 'x', null, 5, '1.2.3.4/8/8']) expect(fwParseNet(bad)).toBeNull();
    const net = fwParseNet('203.0.113.64/26')!;
    expect(['203.0.113.63', '203.0.113.64', '203.0.113.127', '203.0.113.128'].map((x) => fwInNet(ip(x), net))).toEqual([false, true, true, false]);
  });

  it('die erste passende Regel gilt, ohne passende wird gesperrt', () => {
    const src = { z: 'inet' as const, ip: ip('203.0.113.70') };
    const web = { z: 'web' as const, ip: ip('10.0.1.10') };
    expect(fwDecide([], src, web, 'https')).toBe(-1);
    expect(fwDecide([deny('203.0.113.64/26'), allow('inet', 'web', 'https')], src, web, 'https')).toBe(0);
    expect(fwDecide([allow('inet', 'web', 'ssh'), allow('inet', 'dmz', 'https')], src, web, 'https')).toBe(1);
    expect(fwDecide([allow('lan', 'any'), allow('any', 'srv'), allow('10.0.1.10', 'any')], src, web, 'https')).toBe(-1);
    expect(fwDecide([allow('any', '10.0.1.0/24', 'https')], src, web, 'https')).toBe(0);
  });

  it('weist ungültige Regeln ab', () => {
    for (const bad of [null, 1, {}, { a: 2, s: 'any', d: 'any', p: 'any' }, { a: 1, s: 'mars', d: 'any', p: 'any' }, { a: 1, s: 'any', d: 'any', p: 'constructor' }, { a: 1, s: ['any'], d: 'any', p: 'any' }]) expect(fwCleanRule(bad)).toBeNull();
    const s = start();
    expect(() => go(s, 0, [{ ...allow('1.2.3.300', 'any') }])).toThrow('This address is not valid');
    expect(() => go(s, 0, 'x')).toThrow();
    expect(() => go(s, 0, Array(6).fill(allow('any', 'any')))).toThrow('Too many rules');
    expect(() => firewall.move(s, 0, { t: 'go', d: 2, rules: [] }, rngOf(1), 0)).toThrow();
    expect(s.day).toBe(1);
  });

  it('jeder Auftrag geht mit seiner eigenen Regel durch, eine halbe Sperre wird angezeigt', () => {
    const s = start();
    for (const n of s.needs) {
      expect(fwNeedState([allow(n.s, n.d, n.p)], n)).toBe('ok');
      expect(fwNeedState([], n)).toBe('no');
    }
    const agency = s.needs.find((n) => n.id === 'agency')!;
    const half = fwNetText({ ip: fwParseNet(agency.s)!.ip, bits: 29 });
    expect(fwNeedState([deny(half), allow('inet', 'web', 'ssh')], agency)).toBe('part');
  });

  it('Dienstleister und Angreifer teilen sich ein /24, überschneiden sich aber nie', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const s = start(1, {}, seed);
      for (const n of ['agency', 'partner'].map((id) => fwParseNet(s.needs.find((x) => x.id === id)!.s)!)) {
        expect(s.nets.some((bad) => fwInNet(bad.ip, n) || fwInNet(n.ip, bad))).toBe(false);
      }
      expect(s.nets.filter((bad) => ['agency', 'partner'].some((id) => fwInNet(fwParseNet(s.needs.find((x) => x.id === id)!.s)!.ip, { ip: bad.ip - (bad.ip % 256), bits: 24 })))).toHaveLength(2);
    }
  });

  it('alles offen lässt Angriffe durch, genaue Regeln halten die vermeidbaren ab', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const open = start(1, {}, seed);
      go(open, 0, [allow('any', 'any')], {}, seed);
      expect(open.seats[0].last.some((e) => e.o === 'hit')).toBe(true);
      expect(open.seats[0].trust).toBeLessThan(100);
      const good = start(1, {}, seed);
      go(good, 0, exact(good), {}, seed);
      expect(good.seats[0].last.every((e) => (e.need ? e.o === 'ok' : e.o === 'stop'))).toBe(true);
      expect(good.seats[0].sum).toMatchObject({ clean: true });
      expect(good.seats[0].score).toBeGreaterThan(open.seats[0].score);
    }
  });

  it('gleiche Verbindungen für alle, erst wenn alle fertig sind', () => {
    const s = start(3);
    go(s, 0, exact(s));
    expect(firewall.active(s)).toEqual([1, 2]);
    expect(() => go(s, 0, [])).toThrow();
    go(s, 1, []);
    go(s, 2, exact(s));
    expect(s.day).toBe(2);
    const flows = s.seats.map((x) => x.last.map((e) => [e.s.ip, e.d.ip, e.p, e.atk]));
    expect(flows[1]).toEqual(flows[0]);
    expect(s.seats[2].score).toBe(s.seats[0].score);
    expect(s.seats[1].score).toBeLessThan(s.seats[0].score);
  });

  it('Ausbau kostet Geld, ein abgelehnter Zug nichts', () => {
    const s = start();
    const before = s.seats[0].money;
    firewall.move(s, 0, { t: 'buy', d: 1, id: 'slots', rules: [deny('any')] }, rngOf(1), 0);
    expect(s.seats[0]).toMatchObject({ money: before - FW_UPGRADES.slots.cost[0], rules: [deny('any')] });
    expect(fwSlots(s.seats[0].up)).toBe(7);
    const money = s.seats[0].money;
    expect(() => firewall.move(s, 0, { t: 'buy', d: 1, id: 'ips' }, rngOf(1), 0)).toThrow('Not enough money');
    expect(() => firewall.move(s, 0, { t: 'buy', d: 1, id: 'constructor' }, rngOf(1), 0)).toThrow();
    s.seats[0].money = 9;
    expect(() => go(s, 0, 'x', { buy: ['slots'] })).toThrow();
    expect(s.seats[0]).toMatchObject({ money: 9, ready: false });
    expect(s.seats[0].up.slots).toBe(1);
    expect(money).toBeGreaterThanOrEqual(0);
  });

  it('Entwürfe gelten nur für den laufenden Tag', () => {
    const s = start();
    firewall.move(s, 0, { t: 'draft', d: 1, rules: exact(s) }, rngOf(1), 0);
    expect(s.seats[0].rules).toHaveLength(3);
    go(s, 0, exact(s));
    firewall.move(s, 0, { t: 'draft', d: 1, rules: [] }, rngOf(1), 0);
    expect(s.seats[0].rules).toHaveLength(3);
  });

  it('abgelaufene Zugänge werden am nächsten Tag ausprobiert', () => {
    const s = start(1, { level: 'easy' }, 3);
    const agency = s.needs.find((n) => n.id === 'agency')!;
    while (s.day <= agency.to) {
      s.seats[0].up.slots = 4;
      go(s, 0, exact(s), {}, s.day);
    }
    expect(s.plan.map((p) => p.id)).toContain('ghost');
    s.seats[0].up.slots = 4;
    go(s, 0, [...exact(s), allow(agency.s, agency.d, agency.p)]);
    const ghosts = s.seats[0].last.filter((e) => e.atk === 'ghost');
    expect(ghosts).toHaveLength(2);
    expect(ghosts.every((e) => e.o === 'hit')).toBe(true);
  });

  it('verrät weder Angriffe noch Netze noch die Regeln der anderen', () => {
    const s = start(2, { level: 'hard' }, 4);
    s.plan = [{ id: 'flood', net: 0, hint: false }, { id: 'worm', net: -1, hint: true }];
    s.seen[0] = [s.nets[0].ip + 5];
    s.seats[0].rules = [deny('1.2.3.4')];
    const v = firewall.view(s, 1);
    expect(v.warn).toEqual([{ id: 'worm', net: null }]);
    expect(v.hidden).toBe(1);
    expect(v.nets).toEqual([{ ips: [s.nets[0].ip + 5], net: null }]);
    expect(JSON.stringify(v)).not.toContain('1.2.3.4');
    expect(v.plan).toBeUndefined();
    expect(firewall.view(s, null).me).toBeNull();
    s.seats[1].up.intel = 2;
    expect(firewall.view(s, 1).warn[0]).toEqual({ id: 'flood', net: fwNetText(s.nets[0]) });
    expect(firewall.view(s, 0).warn).toHaveLength(1);
  });

  it('Sabotage trifft die nächste Person und bringt Punkte, wenn sie durchkommt', () => {
    const s = start(3, { mode: 'raid' });
    for (const i of range(3)) go(s, i, exact(s));
    for (const x of s.seats) x.money = 50;
    s.seats[1].out = true;
    const score = s.seats[0].score;
    go(s, 0, [], { raid: 'worm' });
    expect(firewall.view(s, 2).seats[0]).not.toHaveProperty('raid');
    go(s, 2, [allow('any', 'any')]);
    const raid = s.seats[2].last.filter((e) => e.raid === 0);
    expect(raid.map((e) => e.o)).toEqual(['hit', 'hit', 'hit']);
    expect(s.seats[0].score).toBeGreaterThanOrEqual(score + 36);
    expect(s.seats[0].last.some((e) => e.raid !== undefined)).toBe(false);
    const same = start(2);
    same.day = 2;
    same.seats[0].money = 99;
    expect(() => go(same, 0, [], { raid: 'worm' })).toThrow();
  });

  it('Gerät auf 0 fällt einen Tag aus und läuft dann wieder', () => {
    const s = start();
    s.seats[0].hp.web = 1;
    s.plan = [{ id: 'worm', net: -1, hint: false }];
    go(s, 0, [allow('any', 'any')]);
    expect(s.seats[0].down).toEqual(['web']);
    s.plan = [];
    go(s, 0, [allow('any', 'any')]);
    expect(s.seats[0].last.filter((e) => e.need === 'shop').every((e) => e.o === 'down')).toBe(true);
    expect(s.seats[0].down).toEqual([]);
    expect(s.seats[0].hp.web).toBe(60);
  });

  describe('Ausbau', () => {
    /** Ein Tag mit genau diesen Angriffen, alles offen */
    const day = (up: object, plan: string[], hp: object = {}) => {
      const s = start();
      const x = s.seats[0];
      Object.assign(x.up, up);
      Object.assign(x.hp, hp);
      x.trust = 80;
      s.plan = plan.map((id) => ({ id, net: fwAttack(id)!.s === 'net' ? 0 : -1, hint: false }));
      go(s, 0, [allow('any', 'any')]);
      return { x, atk: x.last.filter((e) => e.atk) };
    };

    it('jeder Ausbau steht in genau einer Gruppe, jeder Schutz hilft gegen etwas', () => {
      expect(FW_UPGRADE_GROUPS.flatMap((g) => g.list).sort()).toEqual([...FW_UPGRADE_IDS].sort());
      for (const id of FW_UPGRADE_IDS.filter((k) => FW_UPGRADES[k].stop)) {
        expect(FW_UPGRADES[id].stop).toHaveLength(FW_UPGRADES[id].cost.length);
        if (id !== 'ips') expect(FW_ATTACKS.some((a) => a.by === id)).toBe(true);
      }
    });

    it('automatische Sperre lässt zwei, dann eine Verbindung durch', () => {
      expect(day({}, ['worm']).atk.map((e) => e.o)).toEqual(['hit', 'hit', 'hit']);
      const one = day({ autoban: 1 }, ['worm']).atk;
      expect(one.map((e) => e.o)).toEqual(['hit', 'hit', 'tech']);
      expect(one[2].by).toBe('autoban');
      expect(day({ autoban: 2 }, ['worm']).atk.map((e) => e.o)).toEqual(['hit', 'tech', 'tech']);
    });

    it('Updates und Sicherungen senken den Schaden, der Notfallplan den Vertrauensverlust', () => {
      const dmg = (up: object) => day(up, ['dbsteal']).atk[0].dmg!;
      expect(dmg({ patch: 1 })).toBeLessThan(dmg({}));
      expect(dmg({ patch: 1, backup: 1 })).toBeLessThan(dmg({ patch: 1 }));
      expect(dmg({ patch: 3, backup: 3 })).toBeGreaterThan(0);
      expect(day({ crisis: 2 }, ['dbsteal']).x.trust).toBeGreaterThan(day({}, ['dbsteal']).x.trust);
    });

    it('Ersatzgeräte verhindern den Ausfall, Stufe 1 nur in der DMZ', () => {
      expect(day({}, ['worm'], { web: 1 }).x.down).toEqual(['web']);
      expect(day({ spare: 1 }, ['worm'], { web: 1 }).x).toMatchObject({ down: [], hp: { web: 40 } });
      expect(day({ spare: 1 }, ['dbsteal'], { db: 1 }).x.down).toEqual(['db']);
      expect(day({ spare: 2 }, ['dbsteal'], { db: 1 }).x.down).toEqual([]);
    });

    it('Versicherung, Servicevertrag und Zertifikat zahlen aus', () => {
      const plain = day({}, ['worm']).x.sum!;
      const paid = day({ insure: 1, service: 2, cert: 2 }, ['worm']).x.sum!;
      expect(paid.extra).toEqual({ service: 7, insure: 6, cert: 0 });
      expect(paid.money).toBe(plain.money + 13);
      expect(day({ insure: 1 }, ['worm', 'rdp']).x.sum!.extra!.insure).toBe(8);
      const perfect = day({ cert: 2 }, []).x.sum!;
      expect(perfect).toMatchObject({ clean: true, extra: { cert: 11 }, trust: 6 });
    });

    it('Partien von früher laufen mit den neuen Ausbauten weiter', () => {
      const s = start();
      const x = s.seats[0];
      x.up = { slots: 1, waf: 0, ddos: 0, spam: 0, mfa: 0, train: 0, ips: 0, backup: 0, intel: 0 };
      x.money = 50;
      firewall.move(s, 0, { t: 'buy', d: 1, id: 'patch' }, rngOf(1), 0);
      expect(x.up.patch).toBe(1);
      go(s, 0, [allow('any', 'any')]);
      for (const n of [x.money, x.trust, x.score, ...Object.values(x.hp)]) expect(Number.isFinite(n)).toBe(true);
      expect(() => firewall.auto(s, 0, rngOf(1))).not.toThrow();
    });
  });

  it('kennt zu jedem Auftrag und Angriff gültige Orte', () => {
    expect(new Set(FW_ATTACKS.map((a) => a.id)).size).toBe(FW_ATTACKS.length);
    expect(new Set(FW_NEEDS.map((a) => a.id)).size).toBe(FW_NEEDS.length);
    for (const days of [6, 10, 15]) for (const x of [...FW_NEEDS, ...FW_ATTACKS]) expect(fwDay(x.from, days)).toBeLessThanOrEqual(days);
    expect(fwAttack('sqli')!.by).toBe('waf');
  });

  /** Spielt allein bis zum Ende; play liefert den Zug */
  const solo = (level: string, days: number, seed: number, play: (s: FwState, rng: Rng) => any) => {
    const rng = rngOf(seed);
    const s = start(1, { level, days }, seed);
    while (!s.over) firewall.move(s, 0, play(s, rng), rng, 0);
    return s;
  };
  it('Balance: alles offen verliert, der Computer schafft es auf Leicht meistens und auf Schwer seltener', () => {
    const rate = (level: string, play: (s: FwState, rng: Rng) => any) => range(30).filter((k) => !solo(level, 10, k + 1, play).seats[0].out).length;
    const lazy = (s: FwState) => ({ t: 'go', d: s.day, rules: s.seats[0].rules });
    const bot = (s: FwState, rng: Rng) => firewall.auto(s, 0, rng);
    const table = ['easy', 'medium', 'hard'].map((l) => [l, rate(l, lazy), rate(l, bot)]);
    if (process.env.FW_BALANCE) {
      for (const d of [6, 10, 15]) console.log(d, table, ['easy', 'medium', 'hard'].map((l) => range(8).map((k) => { const s = solo(l, d, k + 50, bot); const x = s.seats[0]; return [s.day, x.score, x.trust, x.money, Object.values(x.up).join('')].join(' '); }).join('\n')).join('\n--\n'));
    }
    expect(table[0][1]).toBeLessThanOrEqual(3);
    expect(table[1][1]).toBe(0);
    expect(table[0][2]).toBeGreaterThan(20);
    expect(table[2][2]).toBeLessThan(table[0][2] as number);
  });
});
