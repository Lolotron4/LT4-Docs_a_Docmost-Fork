// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import {
  checkVocabAnswer,
  normalizeVocabEntries,
  parseVocabBulk,
  vocabAcceptedAnswers,
  vocabAsFlashcards,
  vocabAutoHint,
  vocabChoices,
  vocabItems,
  vocabUnits,
} from '@docmost/editor-ext';
import { jsonToHtml, htmlToJson } from '../../collaboration/collaboration.util';

const entries = normalizeVocabEntries([
  { id: 'a', term: 'house', answer: 'Haus; Gebäude', unit: 'Unit 1' },
  { id: 'b', term: '(to) go', answer: 'gehen', unit: 'Unit 1' },
  { id: 'c', term: 'café', answer: 'Café', unit: 'Unit 2' },
  { id: 'd', term: 'friendly', answer: 'freundlich', unit: 'Unit 2' },
  { id: 'e', term: 'nur links', answer: '' },
]);

describe('Vokabeltrainer', () => {
  it('liest erlaubte Antworten mit ; und optionalen Klammern', () => {
    expect(vocabAcceptedAnswers('Haus; Gebäude')).toEqual(['Haus', 'Gebäude']);
    expect(vocabAcceptedAnswers('(to) go')).toEqual(['to go', 'go']);
    expect(vocabAcceptedAnswers('der Hund (die Hunde)')).toEqual(['der Hund die Hunde', 'der Hund']);
  });

  it('prüft eingetippte Antworten tolerant', () => {
    expect(checkVocabAnswer('haus', 'Haus; Gebäude').result).toBe('correct');
    expect(checkVocabAnswer(' Gebäude! ', 'Haus; Gebäude').result).toBe('correct');
    expect(checkVocabAnswer('go', '(to) go').result).toBe('correct');
    expect(checkVocabAnswer('to go', '(to) go').result).toBe('correct');
    // Akzente
    expect(checkVocabAnswer('cafe', 'café')).toMatchObject({ result: 'almost', reason: 'accent' });
    expect(checkVocabAnswer('cafe', 'café', { accents: 'ignore' }).result).toBe('correct');
    expect(checkVocabAnswer('cafe', 'café', { accents: 'strict' }).result).toBe('wrong');
    expect(checkVocabAnswer('Gebaeude', 'Gebäude')).toMatchObject({ result: 'almost', reason: 'accent' });
    expect(checkVocabAnswer('Gebaude', 'Gebäude')).toMatchObject({ result: 'almost', reason: 'accent' });
    expect(checkVocabAnswer('Strasse', 'Straße')).toMatchObject({ result: 'almost', reason: 'accent' });
    // Tippfehler
    expect(checkVocabAnswer('freundlcih', 'freundlich')).toMatchObject({ result: 'almost', reason: 'typo' });
    expect(checkVocabAnswer('freundlcih', 'freundlich', { typos: false }).result).toBe('wrong');
    expect(checkVocabAnswer('hus', 'Haus').result).toBe('wrong'); // kurze Wörter: kein Tippfehler erlaubt
    expect(checkVocabAnswer('Katze', 'Haus').result).toBe('wrong');
    expect(checkVocabAnswer('', 'Haus').result).toBe('wrong');
    // Groß-/Kleinschreibung zählt, wenn eingestellt
    expect(checkVocabAnswer('haus', 'Haus', { ignoreCase: false })).toMatchObject({ result: 'almost', reason: 'case' });
    expect(checkVocabAnswer('Haus', 'Haus', { ignoreCase: false }).result).toBe('correct');
    expect(checkVocabAnswer('Cafe', 'Café', { ignoreCase: false, accents: 'ignore' }).result).toBe('correct');
  });

  it('baut Abfragen nach Richtung und Lektion', () => {
    expect(vocabItems(entries, 'front').map((i) => i.key)).toEqual(['a', 'b', 'c', 'd']);
    expect(vocabItems(entries, 'both', ['Unit 2']).map((i) => i.key)).toEqual(['c', 'c~r', 'd', 'd~r']);
    expect(vocabUnits(entries)).toEqual(['Unit 1', 'Unit 2']);
    expect(vocabAsFlashcards(entries).map((c) => c.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('wählt Antwortmöglichkeiten ohne Doppelte, die richtige ist immer dabei', () => {
    const item = vocabItems(entries, 'front')[0];
    const choices = vocabChoices(item, entries, 'seed');
    expect(choices).toHaveLength(4);
    expect(choices).toContain('Haus; Gebäude');
    expect(new Set(choices).size).toBe(4);
    expect(vocabChoices(item, entries, 'seed')).toEqual(choices);
  });

  it('liest eingefügte Listen mit Lektionen und Beispielsätzen', () => {
    const list = parseVocabBulk(
      '# Unit 3\nhouse = Haus\n(to) go - gehen; fahren\nfriendly\tfreundlich\tShe is friendly.\nnice = nett | That is nice.\nkaputt\n# Unit 4\ndog: Hund',
    );
    expect(list.map((e) => [e.term, e.answer, e.unit, e.example])).toEqual([
      ['house', 'Haus', 'Unit 3', ''],
      ['(to) go', 'gehen; fahren', 'Unit 3', ''],
      ['friendly', 'freundlich', 'Unit 3', 'She is friendly.'],
      ['nice', 'nett', 'Unit 3', 'That is nice.'],
      ['dog', 'Hund', 'Unit 4', ''],
    ]);
    expect(parseVocabBulk('Haus;house').map((e) => [e.term, e.answer])).toEqual([['Haus', 'house']]);
  });

  it('gibt einen Tipp mit Anfangsbuchstaben', () => {
    expect(vocabAutoHint('to go; to walk')).toBe('t· g·');
    expect(vocabAutoHint('Haus')).toBe('H···');
  });

  it('übersteht HTML hin und zurück (Export/Import)', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'vocab',
          attrs: {
            deckId: 'v1',
            title: 'Englisch',
            kind: 'language',
            entries,
            modes: ['type', 'cards'],
            langA: 'en-GB',
            langB: 'de-DE',
            accents: 'strict',
            ignoreCase: false,
            direction: 'front',
          },
        },
      ],
    };
    const html = jsonToHtml(doc as any);
    expect(html).toContain('data-type="vocab"');
    expect(html).toContain('<td>house</td>');
    const back = htmlToJson(html) as any;
    const node = back.content[0];
    expect(node.type).toBe('vocab');
    expect(node.attrs.deckId).toBe('v1');
    expect(node.attrs.modes).toEqual(['type', 'cards']);
    expect(node.attrs.accents).toBe('strict');
    expect(node.attrs.ignoreCase).toBe(false);
    expect(node.attrs.direction).toBe('front');
    expect(node.attrs.entries.map((e: any) => e.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
});

describe('Vokabeltrainer: eigene Wiederholungsabstände', () => {
  it('nutzt die Tage aus dem Block', () => {
    const { rateFlashcard, normalizeVocabIntervals, normalizeVocabHardDays } = require('@docmost/editor-ext');
    const schedule = { boxes: [2, 4, 6, 8, 10], hard: 3 };
    const now = new Date('2026-12-15T10:00:00Z');
    let e = rateFlashcard(null, 'good', '2026-12-15', now, schedule);
    expect(e).toMatchObject({ b: 1, d: '2026-12-17' });
    e = rateFlashcard(e, 'good', '2026-12-17', now, schedule);
    expect(e).toMatchObject({ b: 2, d: '2026-12-21' });
    expect(rateFlashcard(e, 'hard', '2026-12-21', now, schedule)).toMatchObject({ b: 2, d: '2026-12-24' });
    // ohne Zeitplan wie bisher
    expect(rateFlashcard(null, 'good', '2026-12-15', now)).toMatchObject({ b: 1, d: '2026-12-16' });
    expect(normalizeVocabIntervals('1,2,3')).toEqual([1, 3, 7, 14, 30]);
    expect(normalizeVocabIntervals([0, 1, 999, -4, 'x'])).toEqual([0, 1, 365, 0, 30]);
    expect(normalizeVocabHardDays(undefined)).toBe(1);
    expect(normalizeVocabHardDays('0')).toBe(0);
  });
});
