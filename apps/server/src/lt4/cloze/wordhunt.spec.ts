// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import {
  buildWordHuntText,
  parseWordHunt,
  scoreWordHunt,
  setWordHuntNote,
  toggleWordHuntTarget,
  wordHuntMarks,
} from '@docmost/editor-ext';
import { htmlToJson, jsonToHtml } from '../../collaboration/collaboration.util';
import { sanitizeAttrs } from '../exam/exam-sanitize';

const TEXT =
  'Eine [Diode|Lässt Strom nur in eine Richtung durch] sperrt.\nDas [ohmsche Gesetz] gilt bei 3,5 V nicht [...] immer.';
const words = (text: string) => parseWordHunt(text).tokens.map((x) => x.text);

describe('Wort-Detektiv', () => {
  it('zerlegt den Text in Wörter und gesuchte Stellen', () => {
    const task = parseWordHunt(TEXT);
    expect(task.plain).toBe(
      'Eine Diode sperrt.\nDas ohmsche Gesetz gilt bei 3,5 V nicht [...] immer.',
    );
    expect(task.targets.map((x) => [x.text, x.note, x.tokens])).toEqual([
      ['Diode', 'Lässt Strom nur in eine Richtung durch', [1]],
      ['ohmsche Gesetz', '', [4, 5]],
    ]);
  });

  it('hält zusammengehörige Wörter zusammen', () => {
    expect(words('E-Mail Schüler*innen 3,5 V, C++ und C#. Ende. Strom/Spannung')).toEqual([
      'E-Mail', 'Schüler*innen', '3,5', 'V', 'C++', 'und', 'C#', 'Ende', 'Strom', 'Spannung',
    ]);
  });

  it('nimmt bei halben Wörtern das ganze Wort', () => {
    const task = parseWordHunt('Der [Strom]kreis ist [offen');
    expect(task.targets.map((x) => x.text)).toEqual(['Stromkreis']);
    expect(task.plain).toBe('Der Stromkreis ist [offen');
  });

  it('übersteht Text -> Klammern -> Text', () => {
    for (const text of [TEXT, 'Quelle \\[1\\] und [Wort|mit \\[Klammer\\]] [...]', '']) {
      const task = parseWordHunt(text);
      expect(buildWordHuntText(task.plain, task.targets.map((x) => x.range))).toBe(text);
    }
    const slash = setWordHuntNote('[Pfad] da', 0, 'C:\\');
    expect(parseWordHunt(slash).targets).toHaveLength(1);
    expect(parseWordHunt(slash).plain).toBe('Pfad da');
  });

  it('wählt Wörter per Klick an und ab', () => {
    const all = toggleWordHuntTarget('Strom fließt, strom ruht', 0, 0, true);
    expect(all).toBe('[Strom] fließt, [strom] ruht');
    expect(toggleWordHuntTarget(all, 2, 2, true)).toBe('Strom fließt, strom ruht');
    expect(toggleWordHuntTarget(all, 0)).toBe('Strom fließt, [strom] ruht');
    // Ziehen über mehrere Wörter ersetzt enthaltene Einzelwörter
    expect(toggleWordHuntTarget(all, 1, 0)).toBe('[Strom fließt], [strom] ruht');
  });

  it('teilt eine Erklärung zwischen gleichen Wörtern', () => {
    expect(setWordHuntNote('[Strom] und [strom], [Diode]', 1, 'fließt')).toBe(
      '[Strom|fließt] und [strom|fließt], [Diode]',
    );
  });

  it('bewertet mit und ohne Punktabzug', () => {
    const answers = ['1=Diode', '4=ohmsche', '0=Eine'];
    // "Gesetz" fehlt noch: der Begriff zählt nicht, ist aber auch nicht falsch
    expect(scoreWordHunt({ text: TEXT }, answers)).toMatchObject({
      correct: 0, found: 1, total: 2, filled: 3, results: [true, false], wrong: ['Eine'],
    });
    expect(scoreWordHunt({ text: TEXT, penalty: false }, answers).correct).toBe(1);
    expect(scoreWordHunt({ text: TEXT }, ['1=Diode', '4=ohmsche', '5=Gesetz']).correct).toBe(2);
    expect(scoreWordHunt({ text: TEXT }, ['999=Quatsch', 'x', 7]).filled).toBe(0);
  });

  it('findet Markierungen nach Textänderungen wieder', () => {
    const task = parseWordHunt('Neu davor: Eine [Diode] sperrt.');
    expect([...wordHuntMarks(task, { '1': 'Diode' })]).toEqual([3]);
    expect(wordHuntMarks(task, { '1': 'Gelöscht' }).size).toBe(0);
  });

  it('entfernt in Prüfungen die Lösung, aber nicht die Anzahl', () => {
    const a = sanitizeAttrs('wordhunt', { text: TEXT, showCount: true, allowCheck: true }, Math.random);
    expect(parseWordHunt(a.text).targets).toHaveLength(0);
    expect(JSON.stringify(a)).not.toContain('Richtung');
    expect(a).toMatchObject({ hiddenCount: 2, allowCheck: false, allowSolution: false });
    // Wörter behalten ihre Nummer, sonst passt die Auswertung nicht
    expect(words(a.text)).toEqual(words(TEXT));
    expect(sanitizeAttrs('wordhunt', { text: TEXT, showCount: false }, Math.random).hiddenCount).toBeNull();
  });

  it('übersteht HTML hin und zurück, ohne Lösungen im sichtbaren Text', () => {
    const attrs = { wordHuntId: 'w-1', title: 'Elektro', text: TEXT, penalty: false, saveMode: 'group', groupIds: ['g1'] };
    const html = jsonToHtml({ type: 'doc', content: [{ type: 'wordhunt', attrs }] });
    expect(html.replace(/<[^>]*>/g, ' ')).toContain('Eine Diode sperrt.');
    expect(html.replace(/<[^>]*>/g, ' ')).toContain('Gesucht: 2');
    const node = (htmlToJson(html) as any).content[0];
    expect(node.type).toBe('wordhunt');
    expect(node.attrs).toMatchObject(attrs);
  });
});
