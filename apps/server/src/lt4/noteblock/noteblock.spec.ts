// LT4-Fork: Tests für die Notenblock-Musik (Speicherformat, .nbs, Bauplan, HTML-Rundreise).
import {
  buildNbs,
  decodeNbNotes,
  encodeNbNotes,
  NB_INSTRUMENTS,
  nbMaterials,
  nbNoteName,
  nbRepeaters,
  nbSongLength,
  nbSteps,
  noteblockExample,
  noteblockToPlainText,
  parseNbs,
} from '@docmost/editor-ext';
import { htmlToJson, jsonToHtml } from '../../collaboration/collaboration.util';

describe('LT4 Notenblock-Musik: Speicherformat', () => {
  it('speichert sortiert und ohne Doppelte', () => {
    const raw = encodeNbNotes([
      { t: 4, i: 0, p: 14 },
      { t: 0, i: 1, p: 12 },
      { t: 0, i: 0, p: 12 },
      { t: 0, i: 0, p: 12 },
      { t: 8, i: 19, p: 24 },
    ]);
    expect(raw).toBe('0:0c1c;4:0e;8:jo');
    expect(encodeNbNotes(decodeNbNotes(raw))).toBe(raw);
  });

  it('übergeht ungültige Einträge', () => {
    expect(decodeNbNotes('0:0c;x;5:zz;7:0p;99999:0c;-1:0c;6:0')).toEqual([{ t: 0, i: 0, p: 12 }]);
    expect(decodeNbNotes(null)).toEqual([]);
    expect(decodeNbNotes({})).toEqual([]);
  });

  it('kennt Tonnamen je Instrument', () => {
    const idx = (id: string) => NB_INSTRUMENTS.findIndex((x) => x.id === id);
    expect(nbNoteName(idx('harp'), 0)).toBe('F♯3');
    expect(nbNoteName(idx('harp'), 24)).toBe('F♯5');
    expect(nbNoteName(idx('bass'), 0)).toBe('F♯1');
    expect(nbNoteName(idx('bell'), 6)).toBe('C6');
    expect(nbNoteName(idx('harp'), 5, true)).toBe('H3');
  });
});

describe('LT4 Notenblock-Musik: Bauplan', () => {
  it('teilt lange Pausen auf Verstärker auf', () => {
    expect(nbRepeaters(1)).toEqual([1]);
    expect(nbRepeaters(10)).toEqual([4, 4, 2]);
  });

  it('rechnet Schritte in Redstone-Ticks um', () => {
    const notes = decodeNbNotes('2:0c;3:0c1c;6:0c');
    const five = nbSteps(notes, 5);
    expect(five.exact).toBe(true);
    expect(five.steps.map((s) => s.delay)).toEqual([0, 2, 6]);
    expect(nbSteps(notes, 10 / 3).exact).toBe(true);
    expect(nbSteps(notes, 7).exact).toBe(false);
    // Schneller als ein Redstone-Tick: nicht baubar
    expect(nbSteps(notes, 20).exact).toBe(false);
    expect(nbMaterials(notes, 5)).toEqual({ noteBlocks: 4, repeaters: 3, bases: [{ i: 0, count: 3 }, { i: 1, count: 1 }] });
  });

  it('rundet die Länge auf ganze Takte', () => {
    expect(nbSongLength([], 16)).toBe(0);
    expect(nbSongLength(decodeNbNotes('15:0c'), 16)).toBe(16);
    expect(nbSongLength(decodeNbNotes('16:0c'), 16)).toBe(32);
  });
});

describe('LT4 Notenblock-Musik: .nbs', () => {
  it.each(['ode', 'entchen', 'beat'] as const)('Beispiel %s übersteht Export und Import', (id) => {
    const song = noteblockExample(id);
    expect(song.notes.length).toBeGreaterThan(30);
    const back = parseNbs(buildNbs(song, { bass: 60 }));
    expect(back.notes).toEqual(song.notes);
    expect(back).toMatchObject({ title: song.title, author: song.author, tempo: song.tempo, loop: song.loop, shifted: 0, custom: 0, dropped: 0 });
    expect(back.volumes).toEqual({ bass: 60 });
  });

  it('nutzt Version 6 nur für Trompeten', () => {
    const song = noteblockExample('ode');
    expect([...buildNbs(song).slice(0, 4)]).toEqual([0, 0, 5, 16]);
    const brass = { ...song, notes: [{ t: 0, i: 16, p: 3 }] };
    expect([...buildNbs(brass).slice(0, 4)]).toEqual([0, 0, 6, 20]);
    expect(parseNbs(buildNbs(brass)).notes).toEqual(brass.notes);
  });

  it('liest das alte Format, holt Töne in den Bereich und zählt eigene Klänge', () => {
    const str = (s: string) => [s.length, 0, 0, 0, ...Buffer.from(s, 'latin1')];
    const file = Uint8Array.from([
      2, 0, 1, 0, // Länge 2, eine Ebene
      ...str('Stück'), ...str(''), ...str('Mia'), ...str(''),
      0xe8, 3, 0, 10, 4, ...new Array(20).fill(0), ...str(''),
      1, 0, 1, 0, 0, 33 - 12, 0, 0, // Schritt 0: Harfe, eine Oktave zu tief
      2, 0, 1, 0, 12, 40, 0, 0, // Schritt 2: eigenes Instrument
      0, 0,
    ]);
    expect(parseNbs(file)).toMatchObject({
      title: 'Stück', author: 'Mia', tempo: 10, shifted: 1, custom: 1,
      notes: [{ t: 0, i: 0, p: 0 }, { t: 2, i: 0, p: 7 }],
    });
  });

  it('weist kaputte Dateien ab', () => {
    expect(() => parseNbs(new Uint8Array())).toThrow();
    expect(() => parseNbs(Uint8Array.from(Buffer.from('MThd kein nbs')))).toThrow();
    const good = buildNbs(noteblockExample('beat'));
    expect(() => parseNbs(good.slice(0, 90))).toThrow();
  });
});

describe('LT4 Notenblock-Musik: Seite', () => {
  it('übersteht HTML hin und zurück', () => {
    const attrs = { title: 'Türmelodie', author: 'Anna', tempo: 2.5, bar: 12, loop: true, notes: '0:0c1c;6:jo', volumes: { bass: 40 } };
    const doc = { type: 'doc', content: [{ type: 'noteblock', attrs }] };
    const html = jsonToHtml(doc as any);
    expect(html).toContain('Notenblock-Musik: Türmelodie');
    expect(htmlToJson(html).content[0]).toMatchObject({ type: 'noteblock', attrs });
  });

  it('beschreibt das Stück als Text', () => {
    expect(noteblockToPlainText({ title: '', notes: '', tempo: 5 })).toBe('Notenblock-Musik (leer)');
    expect(noteblockToPlainText({ title: 'X', notes: '0:0c2a', tempo: 2.5 })).toBe(
      'Notenblock-Musik: X (2 Noten, 2,5 Schritte/s; Harfe, Große Trommel)',
    );
  });
});
