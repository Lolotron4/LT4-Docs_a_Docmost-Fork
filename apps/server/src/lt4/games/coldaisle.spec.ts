// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import {
  CA_DAY, CA_HZ, CA_KINDS, CA_LEVELS, caApply, CaCommand, caDay, caFit, caKeep, caKindIndex, caLayout, caLink, caLoad, caMix, caRun, caSave, caSell, caStored, caValid, CaWorld, newCaSave,
} from '@docmost/editor-ext';
import { cleanOptions, engineOf } from './registry';
import { range, Rng } from './types';

const kind = caKindIndex;
const seeded = (seed: number): Rng => {
  let a = seed;
  return { int: (n) => Math.floor((((a = (Math.imul(a, 1103515245) + 12345) >>> 0) / 4294967296) * n)) };
};
const run = (w: CaWorld, steps: number) => caRun(w, [], w.s.t + steps);
const act = (w: CaWorld, type: string, ...args: number[]) => caApply(w, [type, w.s.t, ...args] as CaCommand);
/** Garage mit einem Rack, das Strom, Netz und kalte Luft hat; 3 = Rack, 4 = Verteiler, 5 = Switch, 6 = Klimaanlage */
function garage(cooled = true, seed = 7) {
  const w = caLoad(newCaSave(seed));
  w.s.cash = 50_000_000;
  // Ohne Zufall: kein Stromausfall
  w.s.nextDark = 1e9;
  w.s.offers.forEach((o) => (o.i += 900));
  w.s.next = 3;
  act(w, 'b', kind('rack'), 3, 2, 1);
  act(w, 'b', kind('pdu'), 0, 2, 0);
  act(w, 'b', kind('switch'), 0, 3, 0);
  if (cooled) act(w, 'b', kind('cooler'), 1, 3, 0);
  caMix(6, 1, 1).forEach((m, i) => act(w, 'm', 3, i, m));
  for (const [t, a, b] of [[0, 1, 4], [0, 4, 3], [0, 4, 5], [1, 2, 5], [1, 5, 3], ...(cooled ? [[0, 4, 6]] : [])]) act(w, 'c', t, a, b);
  return w;
}
const info = (w: CaWorld, id = 3) => w.info.get(id)!;
const start = (n: number, o: object = {}) => {
  const e = engineOf('coldaisle');
  const s = e.setup(n, cleanOptions(e, o), seeded(3), 0);
  return { e, s, go: (seat: number, m: object, now: number) => e.move(s, seat, m, seeded(1), now) };
};

describe('Kaltgang', () => {
  it('ein Rack läuft erst mit Modulen, Strom und Netz', () => {
    const w = garage();
    expect(info(w)).toMatchObject({ on: true, net: true, run: true });
    expect(w.sum.cpu).toBeGreaterThanOrEqual(30);
    act(w, 'x', 1, 5, 3);
    expect(info(w).run).toBe(false);
    expect(info(w).why).toContain('No network');
    act(w, 'c', 1, 3, 5);
    expect(info(w).run).toBe(true);
    act(w, 'x', 0, 1, 4);
    expect(info(w).why).toContain('No power');
    expect(info(w, 5).on).toBe(false);
  });

  it('Kühlung hält das Rack kalt, ohne sie wird es heiß und langsamer', () => {
    const [cold, hot] = [garage(), garage(false)];
    run(cold, 200);
    run(hot, 400);
    expect(cold.byId.get(3)!.T).toBeLessThan(2600);
    expect(hot.byId.get(3)!.T).toBeGreaterThan(4500);
    expect(info(hot).cpu).toBeLessThan(info(cold).cpu);
    hot.byId.get(3)!.T = 6300;
    run(hot, 2);
    expect(info(hot).why).toContain('Emergency shutdown, too hot');
  });

  it('nennt den Grund, wenn ein Kabel nicht passt', () => {
    const w = garage();
    expect(caLink(w, 0, 3, 3)).toBe('Choose two different devices.');
    expect(caLink(w, 1, 1, 3)).toBe('This cable does not fit between these two devices.');
    expect(caLink(w, 0, 4, 3)).toBe('These two are already connected.');
    act(w, 'b', kind('pdu'), 5, 5, 0);
    act(w, 'c', 0, 4, 7);
    expect(caLink(w, 0, 7, 4)).toBe('The input of this device is already in use.');
    act(w, 'x', 0, 1, 4);
    expect(caLink(w, 0, 7, 4)).toBe('That would be a loop.');
    w.s.cash = 0;
    act(w, 'b', kind('rack'), 6, 5, 0);
    expect(w.s.dev).toHaveLength(7);
    expect(caLink(w, 0, 1, 4)).toBe('Not enough money.');
  });

  it('eine überlastete Sicherung springt heraus und lässt sich zurücksetzen', () => {
    const w = garage();
    Object.assign(w.s, { lvl: 9, feed: 3 });
    range(6).forEach((i) => act(w, 'm', 3, i, i < 3 ? 25 : i === 3 ? 35 : 45));
    expect(info(w, 4).load).toBeGreaterThan(6000);
    run(w, 4 * CA_HZ);
    expect(w.byId.get(4)!.o).toBe(1);
    expect(info(w).run).toBe(false);
    act(w, 'm', 3, 0, 0);
    act(w, 'm', 3, 1, 0);
    act(w, 'r', 4);
    run(w, 2 * CA_HZ);
    expect(w.byId.get(4)!.o).toBe(0);
  });

  it('bei Stromausfall überbrückt der Akku, dann hilft der Generator', () => {
    const w = garage();
    w.s.lvl = 4;
    act(w, 'b', kind('ups'), 6, 0, 1);
    act(w, 'b', kind('generator'), 7, 0, 1);
    act(w, 'x', 0, 4, 3);
    act(w, 'c', 0, 4, 7);
    act(w, 'c', 0, 7, 3);
    act(w, 'c', 0, 8, 1);
    expect(info(w).on).toBe(true);
    w.s.dark = w.s.t + 60 * CA_HZ;
    run(w, 5 * CA_HZ);
    expect(info(w, 4).on).toBe(false);
    expect(info(w).on).toBe(true);
    act(w, 'r', 8);
    expect(info(w, 4).on).toBe(true);
    run(w, 56 * CA_HZ);
    expect(w.sum.mains).toBe(true);
    expect(w.byId.get(8)!.o).toBe(0);
  });

  it('erfüllte Aufträge bringen Geld und Ansehen, geplatzte kosten Ansehen', () => {
    const w = garage();
    const o = { ...w.s.offers[0], cpu: 10, gpu: 0, sla: 250 };
    w.s.offers = [o, { ...o, i: 800, cpu: 9999 }];
    w.s.rep = 5;
    act(w, 'a', o.i);
    expect(w.s.jobs).toHaveLength(1);
    // Störungen aus, damit nur der Auftrag zählt
    range(o.time + 5).forEach(() => {
      run(w, 1);
      w.s.dev.forEach((d) => ((d.f = d.o = 0), (d.m = d.m?.map(Math.abs))));
    });
    expect([w.s.won, w.s.lost]).toEqual([1, 0]);
    expect(w.s.rep).toBe(5 + o.rep);
    expect(w.s.earned).toBeGreaterThan((o.pay * o.time * 0.95) / CA_DAY);
    act(w, 'b', kind('rack'), 6, 5, 0);
    w.s.offers = [{ ...o, i: 800, cpu: 9999 }];
    act(w, 'a', 800);
    run(w, o.time + CA_DAY + 5);
    expect(w.s.lost).toBe(1);
  });

  it('Mining, KI und Verkauf erst ab der nötigen Stufe', () => {
    const w = garage();
    act(w, 's', 3, 1);
    act(w, 'm', 3, 0, 21);
    act(w, 't', 0, 0);
    expect([w.byId.get(3)!.s, w.byId.get(3)!.m![0], w.s.ai.project]).toEqual([0, 11, null]);
    w.s.lvl = 4;
    caMix(6, 2, 1).forEach((m, i) => act(w, 'm', 3, i, m));
    act(w, 's', 3, 1);
    run(w, 100);
    expect(w.s.coin.held).toBeGreaterThan(0);
    const before = w.s.cash;
    act(w, 'y');
    expect(w.s.cash).toBeGreaterThan(before);
    act(w, 's', 3, 2);
    act(w, 't', 0, 0);
    run(w, 10);
    expect(w.s.ai.project!.done).toBeGreaterThan(0);
    w.s.ai.project!.done = w.s.ai.project!.need;
    run(w, 1);
    expect(w.s.ai.products).toHaveLength(1);
    const earned = w.s.earned;
    run(w, 50);
    expect(w.s.earned).toBeGreaterThan(earned);
  });

  it('Personal repariert, reinigt und setzt zurück', () => {
    const w = garage();
    w.s.lvl = 3;
    [0, 1, 2].forEach((r) => act(w, 'h', r, 1));
    act(w, 'h', 2, 1);
    act(w, 'h', 2, 1);
    expect(w.s.staff.filter((p) => p.r === 2)).toHaveLength(2);
    w.byId.get(6)!.f = 1;
    w.byId.get(5)!.f = 1;
    w.byId.get(3)!.u = 800;
    run(w, 120);
    expect([w.byId.get(6)!.f, w.byId.get(5)!.f]).toEqual([0, 0]);
    expect(w.byId.get(3)!.u).toBeLessThan(100);
  });

  it('Module lassen sich im Rack verschieben und tauschen, ohne dass sich Geld oder Leistung ändern', () => {
    const w = garage();
    const rack = w.byId.get(3)!;
    act(w, 'm', 3, 5, 0);
    rack.m = [11, 31, -41, 41, 12, 0];
    act(w, 'w', 3, 0, 5);
    const [cash, before] = [w.s.cash, info(w).watt];
    act(w, 'w', 3, 2, 1);
    expect(rack.m).toEqual([0, -41, 31, 41, 12, 11]);
    expect(w.s.cash).toBe(cash);
    expect(info(w).watt).toBe(before);
    // Platz gibt es nicht, kein Rack, gleicher Platz
    act(w, 'w', 3, 0, 9);
    act(w, 'w', 4, 0, 1);
    act(w, 'w', 3, 1, 1);
    expect(rack.m).toEqual([0, -41, 31, 41, 12, 11]);
  });

  it('ohne Lager werden ausgebaute Module verkauft, mit Lager aufgehoben und zuerst wieder verwendet', () => {
    const w = garage();
    w.s.lvl = 3;
    const rack = w.byId.get(3)!;
    rack.m = [11, 11, 31, 41, -11, 0];
    let cash = w.s.cash;
    act(w, 'm', 3, 0, 12);
    // Gen 1 für 400 € gekauft: 60 % zurück, Gen 2 kostet 900 €
    expect(w.s.cash).toBe(cash + 24_000 - 90_000);
    expect(w.s.stock).toBeUndefined();
    act(w, 'u', 4);
    cash = w.s.cash;
    act(w, 'm', 3, 1, 12);
    expect(w.s.cash).toBe(cash - 90_000);
    expect(w.s.stock).toEqual([[11, 1]]);
    // Defektes wird Schrott, das eingelagerte kostet nichts
    act(w, 'm', 3, 4, 11);
    expect(w.s.cash).toBe(cash - 90_000 + 8_000);
    expect(w.s.stock).toEqual([]);
    // Volles Lager: verkaufen; Tausch gegen ein eingelagertes geht trotzdem auf
    w.s.stock = [[11, 12]];
    cash = w.s.cash;
    act(w, 'm', 3, 2, 0);
    expect(w.s.cash).toBe(cash + 15_000);
    act(w, 'm', 3, 0, 11);
    expect(w.s.cash).toBe(cash + 15_000);
    expect(w.s.stock).toEqual([[11, 11], [12, 1]]);
    act(w, 'g', 11, 99);
    expect(w.s.stock).toEqual([[12, 1]]);
    expect(w.s.cash).toBe(cash + 15_000 + 11 * 24_000);
  });

  it('Abbau und Kopie eines Racks gehen über das Lager, passende Module bleiben beim Füllen stecken', () => {
    const w = garage();
    act(w, 'u', 4);
    const mods = w.byId.get(3)!.m!.filter(Boolean).length;
    act(w, 'b', kind('rack'), 5, 2, 1, 3);
    let cash = w.s.cash;
    act(w, 'd', w.s.next - 1);
    expect(w.s.cash).toBe(cash + 45_000);
    expect(w.s.stock!.reduce((n, x) => n + x[1], 0)).toBe(mods);
    cash = w.s.cash;
    act(w, 'b', kind('rack'), 5, 2, 1, 3);
    expect(w.s.cash).toBe(cash - 60_000);
    expect(w.s.stock).toEqual([]);
    expect(caFit([31, 12, -11, 0, 11, 41], [11, 11, 11, 31, 41, 0])).toEqual([31, 11, 11, 0, 11, 41]);
  });

  it('Stromanschlüsse am Rack kommen von den Netzteilen, das Doppelnetzteil hat zwei', () => {
    const w = garage();
    Object.assign(w.s, { lvl: 3 });
    act(w, 'b', kind('pdu'), 7, 4, 0);
    const pdu = w.s.next - 1;
    act(w, 'c', 0, 1, pdu);
    act(w, 'b', kind('rack'), 5, 2, 1);
    const id = w.s.next - 1;
    expect(caLink(w, 0, pdu, id)).toMatch(/no power supply unit/);
    [11, 31, 41].forEach((m, i) => act(w, 'm', id, i, m));
    act(w, 'c', 0, 4, id);
    expect(info(w, id).on).toBe(true);
    expect(caLink(w, 0, pdu, id)).toMatch(/All sockets are taken/);
    // Doppelnetzteil: zweites Kabel übernimmt, wenn der erste Verteiler ausfällt
    act(w, 'm', id, 2, 51);
    act(w, 'c', 0, pdu, id);
    w.byId.get(4)!.o = 1;
    act(w, 's', id, 0);
    expect(info(w, id).on).toBe(true);
    // Nur noch ein Anschluss: Das zweite Kabel hängt lose, bleibt aber liegen
    act(w, 'm', id, 2, 41);
    expect(info(w, id).on).toBe(false);
    act(w, 'm', id, 3, 41);
    expect(info(w, id).on).toBe(true);
    [2, 3].forEach((slot) => act(w, 'm', id, slot, 0));
    expect(info(w, id).why).toEqual(['No power supply unit']);
    expect(w.s.cab.filter((c) => c[0] === 0 && c[2] === id)).toHaveLength(2);
    expect(caFit([51, 11, 0], [12, 32, 42])).toEqual([12, 32, 52]);
  });

  it('jedes Modul braucht Netz: eigenes Kabel oder Platz am Rack-Switch', () => {
    const w = garage();
    act(w, 'b', kind('rack'), 5, 2, 1);
    const id = w.s.next - 1;
    expect(caLink(w, 1, 5, id)).toMatch(/no module with a network socket/);
    [11, 31, 11, 41].forEach((m, i) => act(w, 'm', id, i, m));
    act(w, 'c', 0, 4, id);
    act(w, 'c', 1, 5, id);
    // Ein Kabel: nur der Prozessor oben, ohne Speicher rechnet nichts
    expect(info(w, id)).toMatchObject({ lan: 1, mods: 3, run: false });
    expect(info(w, id).why).toContain('Some modules have no network');
    act(w, 'c', 1, 5, id);
    expect(info(w, id)).toMatchObject({ lan: 2, run: true, cpu: 10 });
    act(w, 'c', 1, 5, id);
    expect(info(w, id)).toMatchObject({ lan: 3, cpu: 20 });
    expect(caLink(w, 1, 5, id)).toMatch(/All network sockets/);
    // Mit Rack-Switch reicht ein Kabel, die übrigen hängen lose und lassen sich einzeln abziehen
    act(w, 'm', id, 4, 61);
    act(w, 'x', 1, 5, id);
    act(w, 'x', 1, 5, id);
    expect(w.s.cab.filter((c) => c[0] === 1 && c[2] === id)).toHaveLength(1);
    expect(info(w, id)).toMatchObject({ lan: 3, cpu: 20, why: [] });
    w.byId.get(id)!.m![4] = -61;
    act(w, 's', id, 0);
    expect(info(w, id)).toMatchObject({ lan: 0, run: false });
  });

  it('Racks und einzelne Module lassen sich ausschalten', () => {
    const w = garage();
    w.s.lvl = 3;
    const rack = w.byId.get(3)!;
    const { cpu, watt } = info(w);
    // Der Schalter wandert beim Verschieben mit
    act(w, 'n', 3, 0, 0);
    act(w, 'w', 3, 0, 2);
    expect(info(w)).toMatchObject({ run: true, cpu: cpu - 10, mods: 3, lan: 3, why: [] });
    expect(info(w).watt).toBeLessThan(watt);
    expect(rack.z).toBe(4);
    // Ein neues Modul ist an
    act(w, 'm', 3, 2, 12);
    expect(rack.z).toBeUndefined();
    act(w, 'm', 3, 2, 11);
    // Netzteil und Rack-Switch aus
    for (const [code, why] of [[41, 'No power supply unit'], [61, 'No network']] as const) {
      act(w, 'n', 3, rack.m!.indexOf(code), 0);
      expect(info(w).run).toBe(false);
      expect(info(w).why).toContain(why);
      act(w, 'n', 3, rack.m!.indexOf(code), 1);
    }
    act(w, 'n', 3, 10, 0);
    expect(info(w)).toMatchObject({ on: false, run: false, cpu: 0, watt: 0, heat: 0, why: ['Switched off'] });
    expect(w.sum.cpu).toBe(0);
    expect(caLoad(caSave(w)).info.get(3)!.on).toBe(false);
    act(w, 'n', 3, 10, 1);
    expect(info(w)).toMatchObject({ on: true, run: true, cpu, watt });
    // Leerer Platz und andere Geräte haben keinen Schalter
    act(w, 'n', 4, 10, 0);
    act(w, 'n', 3, 9, 0);
    expect([w.byId.get(4)!.p, rack.z]).toEqual([undefined, undefined]);
  });

  it('Geräte lassen sich einlagern, brauchen mehr Platz als Module und kosten beim Aufstellen nichts', () => {
    const w = garage();
    const code = (id: string) => 100 + kind(id);
    expect(caKeep(w.s, w.byId.get(6)!)).toMatch(/storage room/);
    act(w, 'i', 6);
    expect(w.byId.has(6)).toBe(true);
    act(w, 'u', 4);
    let cash = w.s.cash;
    // Defektes erst reparieren
    w.byId.get(6)!.f = 1;
    act(w, 'i', 6);
    expect(w.byId.has(6)).toBe(true);
    w.byId.get(6)!.f = 0;
    act(w, 'i', 6);
    expect([w.byId.has(6), w.s.cab.some((c) => c[2] === 6), w.s.cash]).toEqual([false, false, cash]);
    expect(w.s.stock).toEqual([[code('cooler'), 1]]);
    // Rack 4 Plätze, dann seine Module: 3 + 4 + 5 von 12, der Rest wird verkauft
    w.byId.get(3)!.m = [11, 11, 11, 31, 41, 61];
    act(w, 'i', 3);
    expect(caStored(w.s)).toBe(12);
    expect(w.s.cash).toBe(cash + 150 * 60);
    expect(caKeep(w.s, w.byId.get(5)!)).toBe('Not enough room in storage.');
    act(w, 'i', 5);
    act(w, 'i', 1);
    expect([w.byId.has(5), w.byId.has(1)]).toEqual([true, true]);
    cash = w.s.cash;
    act(w, 'b', kind('rack'), 3, 2, 1);
    expect(w.s.cash).toBe(cash);
    expect(caStored(w.s)).toBe(8);
    act(w, 'b', kind('rack'), 4, 2, 1);
    expect(w.s.cash).toBe(cash - 60_000);
    // Einlagern und Aufstellen bringt kein Geld, Verkaufen aus dem Lager so viel wie sonst
    act(w, 'g', code('cooler'), 1);
    expect(w.s.cash).toBe(cash - 60_000 + 60_000);
    // Aufrüsten nimmt das größere Gerät aus dem Lager
    Object.assign(w.s, { lvl: 5, stock: [[code('bigswitch'), 1]] });
    cash = w.s.cash;
    act(w, 'e', 5);
    expect([w.byId.get(5)!.k, w.s.cash, w.s.stock]).toEqual([kind('bigswitch'), cash + 18_750, []]);
  });

  it('Belegung einfügen: ein Schritt, vorhandene Module ziehen nur um', () => {
    const w = garage();
    w.s.lvl = 5;
    const rack = w.byId.get(3)!;
    const layout = [41, 61, 31, 11, 12, 0];
    rack.m = [11, 11, -31, 41, 0, 61];
    act(w, 'n', 3, 0, 0);
    let cash = w.s.cash;
    // Neu: Speicher 250 €, Prozessor 2 900 €; weg: Prozessor 1 (60 %), defekter Speicher (20 %)
    act(w, 'p', 3, ...layout);
    expect(rack.m).toEqual(layout);
    expect(rack.z).toBeUndefined();
    expect(w.s.cash).toBe(cash - 25_000 - 90_000 + 24_000 + 5_000);
    expect(info(w).run).toBe(true);
    // Umsortieren kostet nichts
    cash = w.s.cash;
    act(w, 'p', 3, 11, 12, 31, 41, 61, 0);
    expect(w.s.cash).toBe(cash);
    // Falsche Länge, zu hohe Stufe oder zu wenig Geld: nichts passiert
    act(w, 'p', 3, ...Array(10).fill(0));
    act(w, 'p', 3, 15, 0, 0, 0, 0, 0);
    w.s.cash = 0;
    act(w, 'p', 3, 13, 13, 13, 13, 13, 13);
    expect(rack.m).toEqual([11, 12, 31, 41, 61, 0]);
    expect(caLayout([11, 0, 31, 41], [21, 21])).toEqual([21, 21, 31, 41]);
    expect(caLayout([11, 0], [21, 22, 23])).toEqual([21, 22]);
  });

  it('Klimageräte lassen sich ausschalten und kühlen dann nicht', () => {
    const w = garage();
    const { load } = w.sum;
    act(w, 'n', 6, 10, 0);
    expect(info(w, 6)).toMatchObject({ on: false, watt: 0, cool: 0, why: ['Switched off'] });
    expect(w.sum.load).toBe(load - 300);
    run(w, 400);
    expect(w.byId.get(3)!.T).toBeGreaterThan(4500);
    expect(caLoad(caSave(w)).info.get(6)!.on).toBe(false);
    act(w, 'n', 6, 10, 1);
    run(w, 400);
    expect(w.byId.get(3)!.T).toBeLessThan(3000);
    // Einzelne Plätze gibt es nur im Rack
    act(w, 'n', 6, 0, 0);
    expect(w.byId.get(6)!.z).toBeUndefined();
  });

  it('Aufrüsten tauscht am selben Platz gegen das größere Gerät, Kabel und Module bleiben', () => {
    const w = garage();
    act(w, 'e', 4);
    expect(w.byId.get(4)!.k).toBe(kind('pdu'));
    w.s.lvl = 7;
    const { cpu } = info(w);
    const cables = w.s.cab.length;
    let cash = w.s.cash;
    w.byId.get(4)!.o = 1;
    act(w, 'e', 4);
    expect(w.byId.get(4)).toMatchObject({ k: kind('bigpdu'), o: 0, x: 0, y: 2 });
    expect(w.s.cash).toBe(cash - 350_000 + 22_500);
    act(w, 'e', 4);
    act(w, 'e', 4);
    expect(w.byId.get(4)!.k).toBe(kind('busbar'));
    cash = w.s.cash;
    for (const id of [3, 5, 6, 1]) act(w, 'e', id);
    expect([3, 5, 6, 1].map((id) => w.byId.get(id)!.k)).toEqual([kind('bigrack'), kind('bigswitch'), kind('bigcooler'), kind('feed')]);
    expect(w.byId.get(3)!.m).toHaveLength(10);
    expect(info(w)).toMatchObject({ run: true, cpu });
    expect(w.s.cab).toHaveLength(cables);
    w.s.cash = 0;
    act(w, 'b', kind('ups'), 6, 0, 1);
    act(w, 'e', w.s.next - 1);
    expect(w.s.cash).toBe(0);
  });

  it('bestückte Racks aus älteren Ständen laufen mit einem Netzkabel weiter', () => {
    const w = garage();
    w.byId.get(3)!.m = [11, 11, 11, 31, 41, 0];
    act(w, 'b', kind('rack'), 5, 2, 1);
    const old = caSave(w);
    delete old.v;
    const again = caLoad(old);
    expect(info(again)).toMatchObject({ run: true, cpu: 30, lan: 4 });
    expect(caLoad(caSave(again)).byId.get(3)!.g).toBe(1);
    expect(again.byId.get(again.s.next - 1)!.g).toBeUndefined();
    expect(caLoad({ ...old, v: 1 }).info.get(3)!.lan).toBe(1);
  });

  it('Umsetzen kappt zu lange Kabel, Abbau gibt nur einen Teil zurück', () => {
    const w = garage();
    Object.assign(w.s, { lvl: 9, place: 3 });
    act(w, 'v', 3, 25, 17, 0);
    expect(w.s.cab.some((c) => c[1] === 3 || c[2] === 3)).toBe(false);
    const [cash, back] = [w.s.cash, caSell(w.byId.get(3)!)];
    act(w, 'd', 3);
    expect(w.s.cash - cash).toBe(back);
    expect(back).toBeLessThan((600 + 4 * 900) * 100);
    act(w, 'd', 1);
    expect(w.byId.has(1)).toBe(true);
  });

  it('der Kabeltrupp schließt neue Geräte an', () => {
    const w = garage();
    w.s.lvl = 4;
    act(w, 'u', 2);
    act(w, 'b', kind('rack'), 4, 2, 1, 3);
    expect(info(w, 7)).toMatchObject({ on: true, net: true, run: true });
    // Leeres Rack: Strom kommt erst mit dem Netzteil
    act(w, 'b', kind('rack'), 5, 2, 1);
    expect(info(w, 8)).toMatchObject({ on: false, net: false });
    [41, 11, 31].forEach((m, i) => act(w, 'm', 8, i, m));
    expect(info(w, 8)).toMatchObject({ on: true, lan: 2, run: true });
    // Kopie ohne Rack-Switch: je Modul ein Netzkabel
    act(w, 'b', kind('rack'), 6, 2, 1, 8);
    expect(info(w, 9)).toMatchObject({ lan: 2, run: true });
  });

  it('rechnet aus gespeichertem Stand genau gleich weiter', () => {
    const [a, b] = [garage(), garage()];
    a.s.nextDark = b.s.nextDark = 700;
    for (const w of [a, b]) {
      Object.assign(w.s, { lvl: 5, place: 1 });
      act(w, 'h', 0, 1);
      act(w, 'h', 1, 1);
      act(w, 'h', 3, 1);
    }
    run(a, 3000);
    let c = b;
    for (const n of range(30)) {
      run(c, 100);
      if (n % 3 === 0) c = caLoad(caSave(c));
    }
    expect(caSave(c)).toEqual(caSave(a));
    // Die Datenbank wandelt Schlüssel mit Unterstrich um
    expect(JSON.stringify(caSave(a))).not.toMatch(/"[^"]*_[^"]*":/);
  });

  it('nimmt nur wohlgeformte Befehle an', () => {
    for (const c of [['b', 0, 2, 3, 3, 0], ['b', 0, 2, 3, 3, 0, 5], ['m', 1, 3, 0, 0], ['m', 1, 3, 0, 45], ['m', 1, 3, 0, 55], ['m', 1, 3, 0, 61], ['w', 1, 3, 0, 9], ['n', 1, 3, 10, 0], ['p', 1, 3, 11, 0, 31, 41, 61, 0], ['p', 1, 3, ...Array(10).fill(0)], ['e', 1, 3], ['i', 1, 3], ['g', 1, 102, 1], ['g', 1, 11, 5], ['u', 1, 4], ['y', 9]]) expect(caValid(c)).toBe(true);
    for (const c of [['b', 0, 99, 3, 3, 0], ['b', 0, 2, -1, 3, 0], ['m', 1, 3, 0, 16], ['m', 1, 3, 0, 56], ['m', 1, 3, 0, 66], ['m', 1, 3, 0, 71], ['w', 1, 3, 0, 10], ['w', 1, 3, 0], ['n', 1, 3, 11, 0], ['p', 1, 3, 11], ['p', 1, 3, 11, 0, 31, 41, 61, 71], ['n', 1, 3, 1, 2], ['g', 1, 16, 1], ['g', 1, 100, 1], ['g', 1, 116, 1], ['g', 1, 11, 0], ['u', 1, 5], ['l', 0, -5, 1], ['l', 0, 1.5, 1], ['y'], ['?', 0], ['a', 0, '1'], null, 'b', ['constructor', 0, 1]]) expect(caValid(c)).toBe(false);
  });

  it('kein Befehl mit gültiger Form bringt die Rechnung durcheinander', () => {
    const r = seeded(11);
    const w = garage();
    Object.assign(w.s, { lvl: 8, place: 2, cash: 50_000_000 });
    const mods = [0, 11, 21, 31, 41, 13, 23, 33, 43, 51, 53, 61, 63];
    const args: Record<string, () => number[]> = {
      b: () => [r.int(CA_KINDS.length), r.int(18), r.int(13), r.int(4)], v: () => [r.int(60), r.int(20), r.int(14), r.int(4)], d: () => [r.int(60)], c: () => [r.int(3), r.int(60), r.int(60)],
      x: () => [r.int(3), r.int(60), r.int(60)], m: () => [r.int(60), r.int(10), mods[r.int(mods.length)]], w: () => [r.int(60), r.int(10), r.int(10)], p: () => [r.int(60), ...range(r.int(2) ? 6 : 10).map(() => mods[r.int(mods.length)])], n: () => [r.int(60), r.int(11), r.int(2)], i: () => [r.int(60)], g: () => [r.int(2) ? 102 + r.int(14) : mods[1 + r.int(8)], 1 + r.int(3)], s: () => [r.int(60), r.int(3)], r: () => [r.int(60)], k: () => [r.int(60)], e: () => [r.int(60)], a: () => [r.int(90)],
      q: () => [r.int(90)], y: () => [], z: () => [r.int(2)], t: () => [r.int(7), r.int(3)], u: () => [r.int(5)], h: () => [r.int(4), r.int(2)], l: () => [1 + r.int(9000), r.int(2)],
    };
    const names = Object.keys(args).flatMap((n) => Array(n === 'b' || n === 'c' || n === 'm' ? 5 : 1).fill(n) as string[]);
    for (let i = 0; i < 2500; i++) {
      const name = names[r.int(names.length)];
      const c = [name, w.s.t, ...args[name]()];
      expect(caValid(c)).toBe(true);
      caRun(w, [c as CaCommand], w.s.t + r.int(4));
    }
    expect([w.s.cash, w.s.earned, w.s.rep, w.sum.load].every(Number.isFinite)).toBe(true);
    expect(new Set(w.s.dev.map((d) => `${d.x},${d.y}`)).size).toBe(w.s.dev.length);
    expect(w.s.cab.every((c) => w.byId.has(c[1]) && w.byId.has(c[2]))).toBe(true);
    expect(caSave(caLoad(caSave(w)))).toEqual(caSave(w));
  });
});

describe('Kaltgang: Partie', () => {
  it('der Server rechnet höchstens so weit, wie Zeit vergangen ist', () => {
    const { s, go } = start(1);
    go(0, { t: 'go', from: 0, to: 99999, q: [] }, 10_000);
    expect(s.worlds[0].w.t).toBeLessThanOrEqual(12 * CA_HZ);
    expect(s.worlds[0].w.t).toBeGreaterThanOrEqual(10 * CA_HZ);
    // Fenster lange zu: nichts läuft nach
    go(0, { t: 'go', from: 0, to: 9e6, q: [] }, 3_600_000);
    expect(s.worlds[0].w.t).toBeLessThan(80 * CA_HZ);
  });

  it('Pause: die Zeit steht, gebaut wird trotzdem, danach geht es ohne Sprung weiter', () => {
    const { s, go } = start(1);
    go(0, { t: 'go', from: 0, to: 20, q: [] }, 10_000);
    for (let now = 18_000; now < 600_000; now += 8_000) go(0, { t: 'go', from: 0, to: 20, q: [] }, now);
    go(0, { t: 'go', from: 0, to: 20, q: [['b', 20, kind('rack'), 3, 2, 1]] }, 600_000);
    expect(s.worlds[0].w.t).toBe(20);
    expect(s.worlds[0].w.dev).toHaveLength(3);
    go(0, { t: 'go', from: 1, to: 25, q: [] }, 601_000);
    expect(s.worlds[0].w.t).toBe(25);
  });

  it('doppelt geschickte Befehle zählen einmal, ungültige gar nicht', () => {
    const { s, go } = start(1);
    const q = [['b', 0, kind('rack'), 3, 2, 1]];
    go(0, { t: 'go', from: 0, to: 5, q }, 1000);
    go(0, { t: 'go', from: 0, to: 8, q: [...q, ['b', 6, kind('pdu'), 0, 2, 0]] }, 2000);
    expect(s.worlds[0].w.dev).toHaveLength(4);
    for (const m of [{ t: 'go', from: 5, to: 9, q: [] }, { t: 'go', from: 2, to: 9, q: [['b']] }, { t: 'go', from: 2, to: 9, q: 'x' }, { t: 'other' }, null]) expect(() => go(0, m as object, 3000)).toThrow();
  });

  it('gemeinsam bauen alle im selben Raum, sonst jede Person im eigenen', () => {
    const a = start(2, { mode: 'coop' });
    a.go(0, { t: 'go', from: 0, to: 5, q: [['b', 0, kind('rack'), 3, 2, 1]], pos: [300, 200, 0] }, 1000);
    a.go(1, { t: 'go', from: 0, to: 8, q: [['b', 6, kind('pdu'), 0, 2, 0]] }, 2000);
    expect(a.s.worlds).toHaveLength(1);
    expect(a.s.worlds[0].w.dev).toHaveLength(4);
    expect(a.e.view(a.s, 1).seats[0].pos).toEqual([300, 200, 0]);
    const b = start(2, { mode: 'own' });
    b.go(0, { t: 'go', from: 0, to: 5, q: [['b', 0, kind('rack'), 3, 2, 1]], pos: [1, 2, 3] }, 1000);
    expect(b.s.worlds.map((x: { w: { dev: unknown[] } }) => x.w.dev.length)).toEqual([3, 2]);
    expect(b.e.view(b.s, 1).own.dev).toHaveLength(2);
    expect(b.e.view(b.s, 1).seats[0].pos).toBeNull();
  });

  it('endet mit dem Ziel oder nach der Zeit', () => {
    const a = start(2, { mode: 'own', end: 'e5' });
    a.s.worlds[0].w.earned = 10_000_000;
    a.go(0, { t: 'go', from: 0, to: 5, q: [] }, 1000);
    expect(a.e.active(a.s)).toEqual([1]);
    a.go(1, { t: 'giveup' }, 2000);
    expect(a.e.result(a.s)).toMatchObject({ winners: [0], scores: [100_000, 0] });
    const b = start(2, { mode: 'own', end: 'm30' });
    b.s.worlds.forEach((x: { w: { t: number; earned: number } }, i: number) => Object.assign(x.w, { t: 30 * 60 * CA_HZ - 2, earned: i * 1000 }));
    [0, 1].forEach((i) => b.go(i, { t: 'go', from: 0, to: 99999, q: [] }, 1000));
    expect(b.e.result(b.s)).toMatchObject({ winners: [1] });
    const c = start(3, { mode: 'coop', end: 'e5' });
    c.s.worlds[0].w.earned = 10_000_000;
    c.go(2, { t: 'go', from: 0, to: 5, q: [] }, 1000);
    expect(c.e.result(c.s)).toMatchObject({ winners: [0, 1, 2], reason: 'Goal reached together' });
  });

  it('ein großes Rechenzentrum bleibt schnell und der Stand klein', () => {
    const w = garage();
    Object.assign(w.s, { lvl: CA_LEVELS.length, place: 3, feed: 5, line: 5, crew: 1, cash: 1e12 });
    for (const y of [5, 8, 11, 14]) for (const x of range(20)) act(w, 'b', x % 5 === 0 ? kind('busbar') : kind('bigrack'), x + 3, y, 1);
    for (const d of w.s.dev) if (d.m) caMix(d.m.length, 1, 5).forEach((m, i) => act(w, 'm', d.i, i, m));
    const from = Date.now();
    run(w, 60 * CA_HZ);
    expect(Date.now() - from).toBeLessThan(1500);
    expect(JSON.stringify(caSave(w)).length).toBeLessThan(40_000);
    expect(caDay(w.s)).toBe(1);
  });
});
