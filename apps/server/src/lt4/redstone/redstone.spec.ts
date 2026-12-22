// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Tests für den Redstone-Simulator: Speicherformat, Bauregeln, Bausteine, Beispiele.
import {
  decodeRsMap,
  encodeRsMap,
  redstoneExample,
  RedstoneSim,
  RS_EXAMPLES,
  type RsBlock,
  rsCleanup,
  rsCopyArea,
  type RsMap,
  rsPasteArea,
  rsPlace,
  rsRemove,
  rsRotateBlock,
  rsRotateClip,
  type RsSize,
} from '@docmost/editor-ext';
import { htmlToJson, jsonToHtml } from '../../collaboration/collaboration.util';

const SIZE: RsSize = { w: 24, h: 8, l: 12 };
const build = (list: [number, number, number, RsBlock][]): RsMap =>
  new Map(list.map(([x, y, z, b]) => [`${x},${y},${z}`, b]));
const run = (s: RedstoneSim, n: number) => {
  for (let i = 0; i < n; i++) s.tick();
};
const example = (id: string) => {
  const ex = redstoneExample(id)!;
  const sim = new RedstoneSim(ex.blocks, ex.size);
  const find = (t: string, nth = 0) =>
    [...ex.blocks].filter(([, b]) => b.t === t).map(([k]) => k.split(',').map(Number) as [number, number, number])[nth];
  const lit = (t = 'lamp', nth = 0) => sim.at(...find(t, nth))!.on;
  return { ex, sim, find, lit };
};
const dustLine = (from: number, to: number, y = 0, z = 1) =>
  Array.from({ length: to - from + 1 }, (_, i) => [from + i, y, z, { t: 'dust' }] as [number, number, number, RsBlock]);

describe('LT4 Redstone – Format und Bauregeln', () => {
  it('Speicherformat hin und zurück, auch über HTML', () => {
    for (const id of RS_EXAMPLES) {
      const ex = redstoneExample(id)!;
      const raw = encodeRsMap(ex.blocks);
      expect(encodeRsMap(decodeRsMap(raw))).toBe(raw);
      expect(decodeRsMap(raw).size).toBe(ex.blocks.size);
      const doc = {
        type: 'doc',
        content: [{ type: 'redstone', attrs: { redstoneId: 'r1', title: 'T "1"', blocks: raw, width: 20, view: '3d' } }],
      };
      const back = (htmlToJson(jsonToHtml(doc as any)) as any).content[0];
      expect(back.type).toBe('redstone');
      expect(back.attrs).toMatchObject({ title: 'T "1"', blocks: raw, width: 20, view: '3d' });
    }
  });

  it('kaputte Daten werden ignoriert', () => {
    expect(decodeRsMap(null).size).toBe(0);
    expect(decodeRsMap('1;foo:000;dust:!!!;repeater.d9.n99:000').get('0,0,0')).toEqual({ t: 'repeater', d: 2, n: 4 });
  });

  it('Beispiele passen in ihren Bauplatz und haben überall Halt', () => {
    for (const id of RS_EXAMPLES) {
      const ex = redstoneExample(id)!;
      expect(decodeRsMap(encodeRsMap(ex.blocks), ex.size).size).toBe(ex.blocks.size);
      const copy = new Map(ex.blocks);
      rsCleanup(copy);
      expect(copy.size).toBe(ex.blocks.size);
    }
  });

  it('Setzen ergänzt Halt, Entfernen räumt Loses auf', () => {
    let m = rsPlace(new Map(), SIZE, 2, 1, 2, { t: 'dust' })!;
    expect(m.get('2,0,2')?.t).toBe('solid');
    m = rsRemove(m, 2, 0, 2);
    expect(m.size).toBe(0);
    expect(rsPlace(new Map(), SIZE, 2, 1, 2, { t: 'torch', d: 4 })).toBeNull();
    const door = rsPlace(new Map(), SIZE, 1, 0, 1, { t: 'door', d: 2 })!;
    expect(door.size).toBe(2);
    expect(rsRemove(door, 1, 1, 1).size).toBe(0);
  });

  it('Drehen, Kopieren und Einfügen', () => {
    let m = rsPlace(new Map(), SIZE, 0, 0, 0, { t: 'repeater', d: 5, n: 3 })!;
    expect(rsRotateBlock(m, 0, 0, 0).get('0,0,0')).toMatchObject({ d: 3, n: 3 });
    m = rsPlace(m, SIZE, 1, 0, 0, { t: 'dust' })!;
    const clip = rsRotateClip(rsCopyArea(m, [0, 0, 0], [1, 0, 0]), 1);
    expect(clip.get('0,0,0')).toMatchObject({ t: 'repeater', d: 3 });
    expect(clip.get('0,0,1')?.t).toBe('dust');
    expect(rsPasteArea(m, SIZE, clip, 5, 0, 5)!.size).toBe(4);
  });
});

describe('LT4 Redstone – Bausteine', () => {
  it('Staub verliert je Block eine Stufe und reicht 15 weit', () => {
    const s = new RedstoneSim(build([[0, 0, 1, { t: 'lever', d: 0, s: 1 }], ...dustLine(1, 17)]), SIZE);
    expect(s.at(1, 0, 1)!.p).toBe(15);
    expect(s.at(15, 0, 1)!.p).toBe(1);
    expect(s.at(16, 0, 1)!.p).toBe(0);
    s.use(0, 0, 1);
    expect(s.at(1, 0, 1)!.p).toBe(0);
    expect(s.at(15, 0, 1)!.p).toBe(0);
  });

  it('Staub klettert Stufen; Glas lässt nur nach oben durch, ein Dach schneidet ab', () => {
    const up = (t: 'solid' | 'glass'): [number, number, number, RsBlock][] => [
      [1, 0, 1, { t: 'dust' }],
      [2, 0, 1, { t }],
      [2, 1, 1, { t: 'dust' }],
    ];
    expect(new RedstoneSim(build([[0, 0, 1, { t: 'rsblock' }], ...up('solid')]), SIZE).at(2, 1, 1)!.p).toBe(14);
    expect(new RedstoneSim(build([[0, 0, 1, { t: 'rsblock' }], ...up('glass')]), SIZE).at(2, 1, 1)!.p).toBe(14);
    expect(
      new RedstoneSim(build([[0, 0, 1, { t: 'rsblock' }], ...up('solid'), [1, 1, 1, { t: 'solid' }]]), SIZE).at(2, 1, 1)!.p,
    ).toBe(0);
    // von oben nach unten: fester Block ja, Glas nein
    const src: [number, number, number, RsBlock] = [2, 1, 0, { t: 'rsblock' }];
    expect(new RedstoneSim(build([src, ...up('solid')]), SIZE).at(1, 0, 1)!.p).toBe(14);
    expect(new RedstoneSim(build([src, ...up('glass')]), SIZE).at(1, 0, 1)!.p).toBe(0);
  });

  it('schwach versorgter Block schaltet Bauteile, aber keinen Staub; Verstärker versorgt stark', () => {
    const weak = new RedstoneSim(
      build([[0, 0, 1, { t: 'rsblock' }], [1, 0, 1, { t: 'dust' }], [2, 0, 1, { t: 'solid' }], [3, 0, 1, { t: 'dust' }], [2, 1, 1, { t: 'lamp' }]]),
      SIZE,
    );
    expect(weak.at(3, 0, 1)!.p).toBe(0);
    expect(weak.at(2, 1, 1)!.on).toBe(true);
    const strong = new RedstoneSim(
      build([[0, 0, 1, { t: 'rsblock' }], [1, 0, 1, { t: 'repeater', d: 5, n: 1 }], [2, 0, 1, { t: 'solid' }], [3, 0, 1, { t: 'dust' }]]),
      SIZE,
    );
    run(strong, 2);
    expect(strong.at(3, 0, 1)!.p).toBe(15);
  });

  it('Verstärker: Verzögerung 1–4 Redstone-Ticks, kurze Impulse werden verlängert', () => {
    for (const n of [1, 2, 3, 4]) {
      const s = new RedstoneSim(build([[0, 0, 1, { t: 'lever', d: 0 }], [1, 0, 1, { t: 'repeater', d: 5, n }]]), SIZE);
      s.use(0, 0, 1);
      run(s, 2 * n - 1);
      expect(s.at(1, 0, 1)!.on).toBe(false);
      run(s, 1);
      expect(s.at(1, 0, 1)!.on).toBe(true);
      s.use(0, 0, 1);
      run(s, 2 * n);
      expect(s.at(1, 0, 1)!.on).toBe(false);
    }
    const s = new RedstoneSim(build([[0, 0, 1, { t: 'lever', d: 0 }], [1, 0, 1, { t: 'repeater', d: 5, n: 4 }]]), SIZE);
    s.use(0, 0, 1);
    s.tick();
    s.use(0, 0, 1);
    run(s, 7);
    expect(s.at(1, 0, 1)!.on).toBe(true);
    run(s, 8);
    expect(s.at(1, 0, 1)!.on).toBe(false);
  });

  it('Komparator vergleicht, subtrahiert und liest Fässer (auch durch einen Block)', () => {
    const cmp = (m: number, side: number) => {
      const s = new RedstoneSim(
        build([
          [1, 0, 1, { t: 'barrel', n: 10 }],
          [2, 0, 1, { t: 'comparator', d: 5, m }],
          [3, 0, 1, { t: 'dust' }],
          // Seitensignal: zweiter Komparator mit Fass
          [2, 0, 4, { t: 'barrel', n: side }],
          [2, 0, 3, { t: 'comparator', d: 2 }],
          [2, 0, 2, { t: 'dust' }],
        ]),
        SIZE,
      );
      run(s, 8);
      return s.at(3, 0, 1)!.p;
    };
    expect(cmp(0, 6)).toBe(10);
    expect(cmp(0, 10)).toBe(10);
    expect(cmp(0, 12)).toBe(0);
    expect(cmp(1, 6)).toBe(4);
    expect(cmp(1, 12)).toBe(0);
    const through = new RedstoneSim(
      build([[0, 0, 1, { t: 'barrel', n: 7 }], [1, 0, 1, { t: 'solid' }], [2, 0, 1, { t: 'comparator', d: 5 }]]),
      SIZE,
    );
    run(through, 4);
    expect(through.level(through.idx(2, 0, 1))).toBe(7);
  });

  it('Fackel brennt bei zu schnellem Takt durch', () => {
    // Fackel schaltet sich über den Staub auf ihrem eigenen Block selbst ab
    const s = new RedstoneSim(
      build([
        [1, 0, 1, { t: 'solid' }],
        [2, 0, 1, { t: 'torch', d: 4 }],
        [2, 1, 1, { t: 'solid' }],
        [1, 1, 1, { t: 'dust' }],
      ]),
      SIZE,
    );
    run(s, 59);
    expect(s.at(2, 0, 1)!.burnt).toBe(true);
    expect(s.at(2, 0, 1)!.on).toBe(false);
  });

  it('Knopf: Stein 20, Holz 30 Spielticks; Lampe geht 4 Ticks später aus', () => {
    for (const m of [0, 1]) {
      const s = new RedstoneSim(build([[0, 0, 1, { t: 'button', d: 0, m }], [1, 0, 1, { t: 'lamp' }]]), SIZE);
      s.use(0, 0, 1);
      expect(s.at(1, 0, 1)!.on).toBe(true);
      const len = m ? 30 : 20;
      run(s, len - 1);
      expect(s.at(0, 0, 1)!.on).toBe(true);
      run(s, 1);
      expect(s.at(0, 0, 1)!.on).toBe(false);
      run(s, 3);
      expect(s.at(1, 0, 1)!.on).toBe(true);
      run(s, 1);
      expect(s.at(1, 0, 1)!.on).toBe(false);
    }
  });

  it('Kolben schiebt bis 12 Blöcke, Obsidian und Fässer nicht', () => {
    const push = (n: number, last?: RsBlock) => {
      const list: [number, number, number, RsBlock][] = [
        [0, 0, 1, { t: 'lever', d: 0, s: 1 }],
        [1, 0, 1, { t: 'piston', d: 5, m: 0 }],
      ];
      for (let i = 0; i < n; i++) list.push([2 + i, 0, 1, { t: 'solid' }]);
      if (last) list.push([2 + n, 0, 1, last]);
      const s = new RedstoneSim(build(list), SIZE);
      run(s, 4);
      return s;
    };
    const ok = push(12);
    expect(ok.at(1, 0, 1)!.ext).toBe(true);
    expect(ok.at(2, 0, 1)!.t).toBe('head');
    expect(ok.at(14, 0, 1)!.t).toBe('solid');
    expect(push(13).at(1, 0, 1)!.ext).toBe(false);
    expect(push(2, { t: 'obsidian' }).at(1, 0, 1)!.ext).toBe(false);
    expect(push(2, { t: 'barrel' }).at(1, 0, 1)!.ext).toBe(false);
    // Staub im Weg fällt ab
    const broke = push(2, { t: 'dust' });
    expect(broke.at(4, 0, 1)!.t).toBe('solid');
  });

  it('Quasi-Konnektivität: Strom über dem Kolben wirkt', () => {
    const s = new RedstoneSim(build([[1, 0, 1, { t: 'piston', d: 5 }], [2, 2, 1, { t: 'solid' }], [1, 2, 1, { t: 'rsblock' }]]), SIZE);
    run(s, 4);
    expect(s.at(1, 0, 1)!.ext).toBe(true);
  });

  it('klebriger Kolben zieht zurück, normaler nicht; 1-Tick-Impuls lässt den Block liegen', () => {
    const mk = (m: number) =>
      new RedstoneSim(
        build([[0, 0, 1, { t: 'lever', d: 0 }], [1, 0, 1, { t: 'piston', d: 5, m }], [2, 0, 1, { t: 'solid' }]]),
        SIZE,
      );
    for (const m of [0, 1]) {
      const s = mk(m);
      s.use(0, 0, 1);
      run(s, 5);
      expect(s.at(3, 0, 1)!.t).toBe('solid');
      s.use(0, 0, 1);
      run(s, 5);
      expect(s.at(1, 0, 1)).toMatchObject({ t: 'piston', ext: false });
      expect(s.at(2, 0, 1)?.t).toBe(m ? 'solid' : undefined);
      expect(s.at(3, 0, 1)?.t).toBe(m ? undefined : 'solid');
    }
    const s = mk(1);
    s.use(0, 0, 1);
    s.tick();
    s.use(0, 0, 1);
    run(s, 6);
    expect(s.at(3, 0, 1)?.t).toBe('solid');
    expect(s.at(2, 0, 1)).toBeNull();
  });

  it('Schleim nimmt Nachbarn mit, Honig klebt nicht an Schleim', () => {
    const mk = (t: 'slime' | 'honey', other: RsBlock) => {
      const s = new RedstoneSim(
        build([
          [0, 1, 1, { t: 'lever', d: 5, s: 1 }],
          [1, 1, 1, { t: 'piston', d: 5 }],
          [2, 1, 1, { t }],
          [2, 2, 1, other],
        ]),
        SIZE,
      );
      run(s, 4);
      return s;
    };
    expect(mk('slime', { t: 'solid' }).at(3, 2, 1)?.t).toBe('solid');
    expect(mk('honey', { t: 'solid' }).at(3, 2, 1)?.t).toBe('solid');
    const apart = mk('slime', { t: 'honey' });
    expect(apart.at(3, 1, 1)?.t).toBe('slime');
    expect(apart.at(2, 2, 1)?.t).toBe('honey');
  });

  it('Beobachter: 2 Ticks später ein 2 Ticks langer Impuls', () => {
    const s = new RedstoneSim(
      build([[0, 0, 1, { t: 'lever', d: 0 }], [1, 0, 1, { t: 'observer', d: 4 }], [2, 0, 1, { t: 'dust' }]]),
      SIZE,
    );
    run(s, 5);
    s.use(0, 0, 1);
    const seen: number[] = [];
    for (let i = 0; i < 6; i++) {
      s.tick();
      seen.push(s.at(2, 0, 1)!.p);
    }
    expect(seen).toEqual([0, 15, 15, 0, 0, 0]);
  });

  it('zwei Beobachter, die sich ansehen, takten nach einer Änderung dauerhaft', () => {
    const before = build([[1, 0, 1, { t: 'observer', d: 5 }]]);
    const after = build([[1, 0, 1, { t: 'observer', d: 5 }], [2, 0, 1, { t: 'observer', d: 4 }]]);
    const s = new RedstoneSim(before, SIZE);
    s.applyEdit(before, after);
    let flips = 0;
    let last = false;
    for (let i = 0; i < 80; i++) {
      s.tick();
      if (s.at(2, 0, 1)!.on !== last) flips++;
      last = s.at(2, 0, 1)!.on;
    }
    expect(flips).toBeGreaterThan(20);
  });

  it('Bauänderung während des Laufens behält den Zustand', () => {
    const { ex, sim, find } = example('latch');
    run(sim, 20);
    const before = sim.at(...find('lamp', 0))!.on;
    const next = rsPlace(ex.blocks, ex.size, 7, 0, 4, { t: 'solid', c: 3 })!;
    sim.applyEdit(ex.blocks, next);
    run(sim, 10);
    expect(sim.at(...find('lamp', 0))!.on).toBe(before);
  });
});

describe('LT4 Redstone – Beispiele', () => {
  const settle = 20;
  it('Lampe, NICHT, ODER, UND', () => {
    const lamp = example('lamp');
    expect(lamp.lit()).toBe(false);
    lamp.sim.use(...lamp.find('lever'));
    expect(lamp.lit()).toBe(true);

    const not = example('not');
    run(not.sim, settle);
    expect(not.lit()).toBe(true);
    not.sim.use(...not.find('lever'));
    run(not.sim, settle);
    expect(not.lit()).toBe(false);

    for (const [id, f] of [
      ['or', (a: boolean, b: boolean) => a || b],
      ['and', (a: boolean, b: boolean) => a && b],
    ] as const)
      for (const a of [false, true])
        for (const b of [false, true]) {
          const g = example(id);
          if (a) g.sim.use(...g.find('lever', 0));
          if (b) g.sim.use(...g.find('lever', 1));
          run(g.sim, settle);
          expect(`${id} ${a} ${b} ${g.lit()}`).toBe(`${id} ${a} ${b} ${f(a, b)}`);
        }
  });

  it('RS-Speicher merkt sich den letzten Knopf', () => {
    const l = example('latch');
    for (const k of [0, 1, 0, 0, 1]) {
      l.sim.use(...l.find('button', k));
      run(l.sim, 60);
      expect([l.lit('lamp', 0), l.lit('lamp', 1)]).toEqual(k === 0 ? [false, true] : [true, false]);
    }
  });

  it('Stromstoßschalter und Beobachter schalten die Birne um', () => {
    const t = example('toggle');
    for (const want of [true, false, true]) {
      t.sim.use(...t.find('button'));
      run(t.sim, 60);
      expect(t.lit('bulb')).toBe(want);
      expect(t.lit('lamp')).toBe(want);
    }
    const o = example('observer');
    for (const want of [true, false]) {
      o.sim.use(...o.find('lever'));
      run(o.sim, 10);
      expect(o.lit('bulb')).toBe(want);
    }
  });

  it('Taktgeber läuft gleichmäßig ohne Durchbrennen', () => {
    const c = example('clock');
    const flips: number[] = [];
    let last = c.lit();
    for (let i = 0; i < 400; i++) {
      c.sim.tick();
      if (c.lit() !== last) flips.push(i);
      last = c.lit();
    }
    expect(flips.length).toBeGreaterThan(30);
    expect(c.sim.at(...c.find('torch'))!.burnt).toBe(false);
  });

  it('Füllstandsanzeige: 9 von 15 = 5 Lampen', () => {
    const l = example('level');
    run(l.sim, 10);
    expect(l.sim.cells.filter((c) => c?.t === 'lamp' && c.on).length).toBe(5);
  });

  it('gesperrter Verstärker hält seinen Zustand', () => {
    const l = example('lock');
    l.sim.use(...l.find('lever', 0));
    run(l.sim, settle);
    expect(l.lit()).toBe(true);
    l.sim.use(...l.find('lever', 1));
    run(l.sim, settle);
    l.sim.use(...l.find('lever', 0));
    run(l.sim, settle);
    expect(l.lit()).toBe(true);
    l.sim.use(...l.find('lever', 1));
    run(l.sim, settle);
    expect(l.lit()).toBe(false);
  });

  it('Kolbentür schließt und öffnet mehrmals', () => {
    const d = example('pistondoor');
    const closed = () => [5, 6].every((x) => [0, 1].every((y) => d.sim.at(x, y, 2)?.t === 'solid'));
    const open = () => [5, 6].every((x) => [0, 1].every((y) => !d.sim.at(x, y, 2)));
    expect(open()).toBe(true);
    for (let i = 0; i < 3; i++) {
      d.sim.use(...d.find('lever'));
      run(d.sim, 10);
      expect(closed()).toBe(true);
      d.sim.use(...d.find('lever'));
      run(d.sim, 10);
      expect(open()).toBe(true);
    }
  });

  it('Flugmaschine fliegt nach dem Hebel bis zum Rand', () => {
    const f = example('flyer');
    const left = () => Math.min(...f.sim.cells.flatMap((c, i) => (c?.t === 'slime' ? [f.sim.pos(i)[0]] : [])));
    run(f.sim, 40);
    expect(left()).toBe(3);
    f.sim.use(...f.find('lever'));
    run(f.sim, 300);
    expect(left()).toBeGreaterThan(18);
    expect(f.sim.cells.filter((c) => c?.t === 'observer').length).toBe(2);
  });

  it('Eisentür öffnet durch die Druckplatte und schließt wieder', () => {
    const d = example('door');
    d.sim.use(...d.find('plate'));
    expect(d.lit('door', 0) && d.lit('door', 1)).toBe(true);
    run(d.sim, 21);
    expect(d.lit('door', 0) || d.lit('door', 1)).toBe(false);
  });
});
