// LT4-Fork: Tests für Kompetenzraster & Selbsteinschätzung.
import {
  applyCompetencePreset,
  cleanCompetenceLink,
  competenceCsv,
  competenceHistory,
  competenceLevelColor,
  competenceRowsFromText,
  competenceStats,
  latestCompetenceRatings,
  normalizeCompetenceAttrs,
  type CompetenceRating,
} from '@docmost/editor-ext';
import { htmlToJson, jsonToHtml } from '../../collaboration/collaboration.util';
import { cleanCompetenceEntries, findCompetence, visibleTeacherRatings } from './competence.service';

const block = normalizeCompetenceAttrs({
  competenceId: 'c1',
  title: 'Brüche',
  levels: [
    { id: 'l1', name: 'Noch nicht' },
    { id: 'l2', name: 'Teilweise' },
    { id: 'l3', name: 'Sicher' },
    { id: 'l3', name: 'Doppelt' },
  ],
  rows: [
    { id: 'r1', area: 'Rechnen', text: 'Ich kann kürzen', cells: { l1: 'mit "Hilfe"' }, link: 'javascript:alert(1)' },
    { id: 'r2', area: 'Rechnen', text: '=1+1; Test', cells: {}, link: '/s/mathe/p/ueben' },
    { id: 'r1', text: 'Doppelt' },
  ],
});

const rating = (p: Partial<CompetenceRating>): CompetenceRating => ({
  userId: 'u1',
  kind: 'self',
  rowId: 'r1',
  levelId: 'l1',
  comment: '',
  date: '2026-12-01',
  ...p,
});

describe('Kompetenzraster: Attribute', () => {
  it('entfernt Doppelte und unsichere Links', () => {
    expect(block.levels.map((l) => l.id)).toEqual(['l1', 'l2', 'l3']);
    expect(block.rows.map((r) => [r.id, r.link])).toEqual([
      ['r1', ''],
      ['r2', '/s/mathe/p/ueben'],
    ]);
    expect(cleanCompetenceLink('//evil.example')).toBe('');
    expect(cleanCompetenceLink('/\\evil.example')).toBe('');
    expect(cleanCompetenceLink('https://a.example/x')).toBe('https://a.example/x');
  });

  it('hat immer mindestens zwei Stufen mit festen IDs', () => {
    const a = normalizeCompetenceAttrs({}).levels;
    expect(a).toHaveLength(2);
    expect(normalizeCompetenceAttrs({}).levels).toEqual(a);
  });

  it('behält IDs beim Wechsel der Vorlage', () => {
    const next = applyCompetencePreset(block.levels, 'self4');
    expect(next.slice(0, 3).map((l) => l.id)).toEqual(['l1', 'l2', 'l3']);
    expect(next).toHaveLength(4);
  });

  it('liest Listen und Tabellen', () => {
    const rows = competenceRowsFromText(
      '# Bruchrechnung\nIch kann "kürzen"\t"Zeile 1\nZeile 2"\tb\tc\n\n# Geometrie\nIch kann messen',
      block.levels,
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      area: 'Bruchrechnung',
      text: 'Ich kann "kürzen"',
      cells: { l1: 'Zeile 1\nZeile 2', l2: 'b', l3: 'c' },
    });
    expect(rows[1].area).toBe('Geometrie');
  });

  it('übersteht HTML hin und zurück', () => {
    const doc = { type: 'doc', content: [{ type: 'competence', attrs: block }] };
    const html = jsonToHtml(doc);
    expect(html).toContain('Ich kann kürzen');
    const back = htmlToJson(html);
    expect(findCompetence(back, 'c1')).toEqual(block);
    expect(findCompetence(back, 'x')).toBeNull();
  });

  it('gibt jeder Stufe eine eigene Farbe', () => {
    for (let n = 2; n <= 6; n += 1) {
      const colors = Array.from({ length: n }, (_, i) => competenceLevelColor(i, n));
      expect(new Set(colors).size).toBe(n);
      expect(colors[0]).toBe('red');
    }
  });
});

describe('Kompetenzraster: Einschätzungen', () => {
  it('prüft Einträge gegen den Block', () => {
    expect(
      cleanCompetenceEntries([{ rowId: 'r1', levelId: 'l2', comment: ' ok ' }], block, { allowComment: true }),
    ).toEqual([{ rowId: 'r1', levelId: 'l2', comment: 'ok' }]);
    expect(
      cleanCompetenceEntries([{ rowId: 'r1', levelId: null, comment: 'x' }], block, { allowComment: false }),
    ).toEqual([{ rowId: 'r1', levelId: null, comment: '' }]);
    const run = (e: unknown) => () => cleanCompetenceEntries(e, block, { allowComment: true });
    expect(run([{ rowId: 'nope', levelId: 'l1' }])).toThrow('Unknown competence');
    expect(run([{ rowId: 'r1', levelId: 'l9' }])).toThrow('Unknown level');
    expect(run('x')).toThrow();
  });

  it('zeigt die Lehrkraft-Einschätzung erst nach der eigenen', () => {
    const teacher = [rating({ kind: 'teacher', levelId: 'l3' }), rating({ kind: 'teacher', rowId: 'r2' })];
    const own = [rating({})];
    expect(visibleTeacherRatings(block, own, teacher).map((r) => r.rowId)).toEqual(['r1']);
    // zurückgenommen = wieder verborgen
    const cleared = [...own, rating({ levelId: null, date: '2026-12-02' })];
    expect(visibleTeacherRatings(block, cleared, teacher)).toEqual([]);
    expect(visibleTeacherRatings({ ...block, teacherVisibility: 'always' }, [], teacher)).toHaveLength(2);
    expect(visibleTeacherRatings({ ...block, teacherVisibility: 'never' }, own, teacher)).toEqual([]);
  });

  it('wertet Verlauf und Verteilung aus', () => {
    const list = [
      rating({ date: '2026-12-05', levelId: 'l3' }),
      rating({}),
      rating({ userId: 'u2', levelId: 'l2' }),
      rating({ userId: 'u3', levelId: 'weg' }),
    ];
    expect(competenceHistory(list, 'u1', 'self', 'r1', block.levels).map((h) => h.level)).toEqual([0, 2]);
    const [s] = competenceStats(block, latestCompetenceRatings(list), ['u1', 'u2', 'u3'], 'self');
    expect(s).toEqual({ rowId: 'r1', counts: [0, 1, 1], rated: 2, average: 2.5 });
  });

  it('schreibt CSV ohne ausführbare Formeln', () => {
    const csv = competenceCsv(block, [rating({ comment: '@SUM(1)' })], [{ id: 'u1', name: 'Anna' }]);
    const lines = csv.split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe("Anna;Rechnen;Ich kann kürzen;Noch nicht;2026-12-01;'@SUM(1);;;");
    expect(lines[2]).toContain('"\'=1+1; Test"');
  });
});
