// LT4-Fork: Tests für die Rechenaufgaben mit Zufallszahlen.
import {
  checkMathAnswer,
  decodeMathAnswers,
  drawMathValues,
  encodeMathAnswers,
  evalCondition,
  fillMathTextPlain,
  mathTaskConfig,
  mathTaskItems,
  mathTaskPreset,
  mathTaskToPlainText,
  mathTaskTotal,
  mathTaskHasRandom,
  parseFixedTasks,
  parseMathInput,
  scoreMathTask,
  type MathVar,
  calcChain,
  convertSteps,
  convertValue,
  formatInBase,
  mathSteps,
  parseInBase,
  writtenAddition,
  writtenDivision,
  writtenMultiplication,
  writtenSubtraction,
  formatMathNumber,
  normalizeMathQuestions,
  wordSteps,
  wordAnswerSentence,
} from '@docmost/editor-ext';
import { htmlToJson, jsonToHtml } from '../../collaboration/collaboration.util';

const v = (name: string, patch: Partial<MathVar> = {}): MathVar => ({
  id: name,
  name,
  kind: 'range',
  min: 1,
  max: 10,
  step: 1,
  exclude: '',
  list: '',
  formula: '',
  unit: '',
  label: '',
  ...patch,
});

const attrs = (extra: Record<string, unknown> = {}) => ({
  mathTaskId: 'blk1',
  variables: [v('a', { min: 10, max: 99 }), v('b', { min: 10, max: 99 })],
  conditions: 'a > b',
  questions: [
    { id: 'q1', text: '{a} + {b} =', answer: 'a + b', unit: '', decimals: null, tolerance: 0 },
    { id: 'q2', text: '{a} − {b} =', answer: 'a - b', unit: '', decimals: null, tolerance: 0 },
  ],
  rounds: 3,
  ...extra,
});

describe('LT4 Rechenaufgaben: Zufallszahlen', () => {
  it('liefert pro Schlüssel stabile, pro Person verschiedene Zahlen', () => {
    const cfg = mathTaskConfig(attrs());
    const a1 = mathTaskItems(cfg, 'u:anna');
    const a2 = mathTaskItems(cfg, 'u:anna');
    const b = mathTaskItems(cfg, 'u:ben');
    expect(a1.map((i) => i.values)).toEqual(a2.map((i) => i.values));
    expect(a1.map((i) => i.text)).not.toEqual(b.map((i) => i.text));
    expect(a1).toHaveLength(6);
  });

  it('hält Bedingungen, Bereiche, Ausnahmen und Schritte ein', () => {
    for (let i = 0; i < 200; i++) {
      const d = drawMathValues(
        [v('a', { min: 0, max: 5, exclude: '0; 3' }), v('b', { min: 0.5, max: 2, step: 0.5 })],
        ['a > b'],
        `s${i}`,
      );
      expect(d.conditionFailed).toBe(false);
      expect([1, 2, 4, 5]).toContain(d.values.a);
      expect([0.5, 1, 1.5, 2]).toContain(d.values.b);
      expect(d.values.a).toBeGreaterThan(d.values.b);
    }
  });

  it('kennt Listen und Formeln (Teilen ohne Rest)', () => {
    const cfg = mathTaskConfig({ mathTaskId: 'x', ...(mathTaskPreset('division') as any) });
    for (const it of mathTaskItems(cfg, 'u:test')) {
      expect(Number.isInteger(it.solution)).toBe(true);
      expect(it.values.a).toBe(it.values.b * it.values.c);
    }
    const d = drawMathValues([v('p', { kind: 'list', list: '5; 10; 2,5' })], [], 'z');
    expect([5, 10, 2.5]).toContain(d.values.p);
  });

  it('meldet unerfüllbare Bedingungen', () => {
    const d = drawMathValues([v('a', { min: 1, max: 3 })], ['a > 5'], 'q');
    expect(d.conditionFailed).toBe(true);
  });

  it('wertet Bedingungen aus', () => {
    expect(evalCondition('a ≠ b', { a: 1, b: 2 })).toBe(true);
    expect(evalCondition('a + b <= 10', { a: 4, b: 6 })).toBe(true);
    expect(evalCondition('a >= b', { a: 1, b: 2 })).toBe(false);
  });

  it('setzt Zahlen und Rechnungen in den Text ein', () => {
    expect(fillMathTextPlain('{a} · {b} = {a*b}?', { a: 3, b: 2.5 })).toBe('3 · 2,5 = 7,5?');
  });
});

describe('LT4 Rechenaufgaben: Prüfen und Bewerten', () => {
  it('versteht Komma, Brüche, Minus, Tausenderpunkte und Einheiten', () => {
    expect(parseMathInput('3,5').value).toBe(3.5);
    expect(parseMathInput('−4').value).toBe(-4);
    expect(parseMathInput('3/4').value).toBe(0.75);
    expect(parseMathInput('1.000.000').value).toBe(1000000);
    expect(parseMathInput('12 cm', 'cm').value).toBe(12);
    expect(parseMathInput('abc').error).toBeTruthy();
    expect(parseMathInput('  ').empty).toBe(true);
  });

  it('berücksichtigt Rundung und Toleranz', () => {
    const cfg = mathTaskConfig({
      mathTaskId: 'p',
      variables: [v('a', { min: 3, max: 3 }), v('b', { min: 4, max: 5, exclude: '4' })],
      questions: [{ id: 'q', text: '', answer: 'sqrt(a^2+b^2)', unit: 'cm', decimals: 1, tolerance: 0 }],
    });
    const [it] = mathTaskItems(cfg, 'u:x');
    // √34 = 5,830…
    expect(it.solution).toBe(5.8);
    expect(checkMathAnswer(it, '5,8').ok).toBe(true);
    expect(checkMathAnswer(it, '5,83').ok).toBe(true);
    expect(checkMathAnswer(it, '5,9').ok).toBe(false);
    expect(checkMathAnswer(it, '5,8 cm').ok).toBe(true);
  });

  it('zählt Punkte mit den Zahlen des Speicherschlüssels', () => {
    const a = attrs();
    const cfg = mathTaskConfig(a);
    const items = mathTaskItems(cfg, 'u:anna');
    const values: Record<string, string> = {};
    items.forEach((it, i) => (values[it.key] = i === 0 ? '0' : String(it.solution).replace('.', ',')));
    const enc = encodeMathAnswers({ variant: 0, values });
    expect(scoreMathTask(a, enc, 'u:anna')).toMatchObject({ correct: 5, total: 6, filled: 6 });
    // Andere Person hat andere Zahlen -> dieselben Antworten passen nicht
    expect(scoreMathTask(a, enc, 'u:ben').correct).toBeLessThan(5);
    expect(mathTaskTotal(a)).toBe(6);
  });

  it('speichert die Variante für neue Zahlen', () => {
    const enc = encodeMathAnswers({ variant: 2, values: { 'q1#0': '12' } });
    expect(enc).toEqual(['_v=2', 'q1#0=12']);
    expect(decodeMathAnswers(enc)).toEqual({ variant: 2, values: { 'q1#0': '12' } });
    const a = attrs();
    const v0 = mathTaskItems(mathTaskConfig(a), 'u:anna', 0).map((i) => i.text);
    const v2 = mathTaskItems(mathTaskConfig(a), 'u:anna', 2).map((i) => i.text);
    expect(v0).not.toEqual(v2);
  });
});

describe('LT4 Rechenaufgaben: feste Aufgaben', () => {
  it('liest feste Aufgaben aus Text', () => {
    const { questions, errors } = parseFixedTasks('24 · 15\n12 · 7 = 84\nWie viele Beine haben 3 Hunde? | 12\n3,5 + 1,2 = 4,7 kg\nQuatsch | abc\n\n');
    expect(errors).toEqual(['Quatsch | abc']);
    expect(questions.map((q) => [q.text, q.answer, q.unit])).toEqual([
      ['24 · 15 =', '24 · 15', ''],
      ['12 · 7 =', '84', ''],
      ['Wie viele Beine haben 3 Hunde?', '12', ''],
      ['3,5 + 1,2 =', '4,7', 'kg'],
    ]);
  });

  it('gibt allen dieselben Aufgaben und bewertet sie', () => {
    const a = { mathTaskId: 'f', ...(mathTaskPreset('fixed') as any) };
    const cfg = mathTaskConfig(a);
    expect(mathTaskHasRandom(cfg)).toBe(false);
    const anna = mathTaskItems(cfg, 'u:anna');
    expect(anna.map((i) => i.text)).toEqual(mathTaskItems(cfg, 'u:ben').map((i) => i.text));
    expect(anna[2].solution).toBe(360);
    const enc = encodeMathAnswers({ variant: 0, values: { [anna[2].key]: '360' } });
    expect(scoreMathTask(a, enc, 'u:ben')).toMatchObject({ correct: 1, filled: 1, total: 4 });
  });

  it('kennt feste Werte für Buchstaben', () => {
    const d = drawMathValues([v('a', { kind: 'fixed', formula: '12' }), v('b', { min: 2, max: 3 })], [], 's');
    expect(d.values.a).toBe(12);
    expect(mathTaskHasRandom({ variables: [v('a', { kind: 'fixed', formula: '12' })] })).toBe(false);
  });
});

describe('LT4 Rechenaufgaben: Knoten', () => {
  it('übersteht HTML-Rundreise und liefert Text', () => {
    const doc = {
      type: 'doc',
      content: [{ type: 'mathtask', attrs: { ...attrs(), title: 'Test', saveMode: 'group', groupIds: ['g1'], allowNewNumbers: true } }],
    };
    const back = htmlToJson(jsonToHtml(doc as any)) as any;
    const node = back.content[0];
    expect(node.type).toBe('mathtask');
    expect(node.attrs.mathTaskId).toBe('blk1');
    expect(node.attrs.rounds).toBe(3);
    expect(node.attrs.saveMode).toBe('group');
    expect(node.attrs.groupIds).toEqual(['g1']);
    expect(node.attrs.allowNewNumbers).toBe(true);
    expect(node.attrs.questions[1].answer).toBe('a - b');
    expect(mathTaskToPlainText(node.attrs)).toContain('Test:');
  });
});

describe('LT4 Rechenaufgaben: Zahlensysteme und Rechenwege (v1.36.0)', () => {
  const conv = (answer: string, fromBase: number, toBase: number, id = 'c1') => ({
    id,
    kind: 'convert',
    text: '',
    answer,
    unit: '',
    decimals: null,
    tolerance: 0,
    fromBase,
    toBase,
    steps: '',
  });

  it('liest und schreibt Zahlen in anderen Basen', () => {
    expect(parseInBase('1100 1010', 2).value).toBe(202);
    expect(parseInBase('0xca', 16).value).toBe(202);
    expect(parseInBase('CAh', 16).value).toBe(202);
    expect(parseInBase('(312)₈', 8).value).toBe(202);
    expect(parseInBase('12', 2).error).toContain('0 und 1');
    expect(parseInBase('0x12', 2).error).toBeTruthy();
    expect(formatInBase(202, 2)).toBe('1100 1010');
    expect(formatInBase(202, 16)).toBe('CA');
  });

  it('versteht Umrechnungen in der Liste fester Aufgaben', () => {
    const { questions, errors } = parseFixedTasks('202 -> 2\nCA_16 -> 10\n0b1011 -> hex\n(777)₈ -> 2\n24 · 15\nCA -> 10');
    expect(errors).toEqual(['CA -> 10']);
    expect(questions.map((q) => [q.kind, q.answer, q.fromBase, q.toBase])).toEqual([
      ['convert', '202', 10, 2],
      ['convert', 'CA', 16, 10],
      ['convert', '1011', 2, 16],
      ['convert', '777', 8, 2],
      ['calc', '24 · 15', 10, 2],
    ]);
  });

  it('bewertet Umrechnungen mit Zufallszahlen auf dem Server', () => {
    const a = {
      mathTaskId: 'zs',
      variables: [v('a', { min: 16, max: 255 })],
      questions: [conv('a', 10, 2, 'q1'), conv('a', 16, 10, 'q2')],
      rounds: 1,
    };
    const items = mathTaskItems(mathTaskConfig(a), 'u:anna');
    const n = items[0].values.a;
    expect(items[0].solution).toBe(n);
    expect(items[0].text).toContain(`(${n})₁₀`);
    expect(items[1].text).toContain(`(${n.toString(16).toUpperCase()})₁₆`);
    const enc = encodeMathAnswers({ variant: 0, values: { 'q1#0': n.toString(2), 'q2#0': String(n + 1) } });
    expect(scoreMathTask(a, enc, 'u:anna')).toMatchObject({ correct: 1, total: 2, filled: 2 });
    expect(checkMathAnswer(items[0], '2').error).toBeTruthy();
  });

  it('nimmt Buchstaben vor Ziffern, wenn es die Variable gibt', () => {
    expect(convertValue({ answer: 'a', fromBase: 16 }, { a: 5 })).toBe(5);
    expect(convertValue({ answer: 'a', fromBase: 16 }, {})).toBe(10);
    expect(convertValue({ answer: '1011', fromBase: 2 }, {})).toBe(11);
  });

  it('rechnet Schritt für Schritt (Klammer vor Punkt vor Strich)', () => {
    expect(calcChain('(3 + 4) · 2 - 6 : 3', {}).join(' = ')).toBe('(3 + 4) · 2 − 6 : 3 = 7 · 2 − 6 : 3 = 14 − 2 = 12');
    expect(calcChain('1 + 2 + (3 + 4)', {}).join(' = ')).toBe('1 + 2 + (3 + 4) = 1 + 2 + 7 = 3 + 7 = 10');
    expect(calcChain('sqrt(a^2 + b^2)', { a: 5, b: 12 }).join(' = ')).toBe('√(5² + 12²) = √(25 + 144) = √(169) = 13');
    expect(calcChain('a - b', { a: 3, b: -5 }).join(' = ')).toBe('3 − (−5) = 8');
  });

  it('liefert schriftliche Rechnungen', () => {
    const cells = (s: any) => s.rows.map((r: any) => r.cells.join('').trim());
    expect(cells(writtenAddition(125, 378))).toEqual(['125', '+378', '11', '503']);
    expect(cells(writtenSubtraction(1000, 456))).toEqual(['1000', '−456', '111', '544']);
    expect(cells(writtenMultiplication(24, 15))).toEqual(['24·15', '24', '120', '', '360']);
    expect(cells(writtenDivision(144, 12))).toEqual(['144:12=12', '−12', '24', '−24', '0']);
  });

  it('erklärt Umrechnungen mit dem passenden Verfahren', () => {
    const kinds = (n: number, f: number, t: number) => JSON.stringify(convertSteps(n, f, t));
    expect(kinds(202, 10, 2)).toContain('Divisionsrestverfahren');
    expect(kinds(202, 16, 10)).toContain('Stellenwert');
    expect(kinds(202, 2, 16)).toContain('Vierergruppen');
    expect(kinds(202, 8, 2)).toContain('3 Binärstellen');
    expect(kinds(511, 8, 16)).toContain('über das Binärsystem');
    expect(kinds(100, 5, 3)).toContain('Über das Dezimalsystem');
  });

  it('nutzt den eigenen Rechenweg der Lehrkraft mit Platzhaltern', () => {
    const cfg = mathTaskConfig({
      mathTaskId: 'x',
      variables: [v('a', { kind: 'fixed', formula: '6' })],
      questions: [{ id: 'q', text: '{a} · 7 =', answer: 'a · 7', steps: '{a} · 7 = {a} · 5 + {a} · 2\n= 30 + 12 = 42' }],
    });
    const steps = mathSteps(mathTaskItems(cfg, 'all')[0]);
    expect(steps).toEqual([
      { t: 'eq', text: '6 · 7 = 6 · 5 + 6 · 2' },
      { t: 'eq', text: '= 30 + 12 = 42' },
    ]);
  });

  it('behält Art, Basen und Rechenweg in der HTML-Rundreise', () => {
    const doc = {
      type: 'doc',
      content: [{ type: 'mathtask', attrs: { mathTaskId: 'b', questions: [conv('CA', 16, 2)], showSteps: false } }],
    };
    const node = (htmlToJson(jsonToHtml(doc as any)) as any).content[0];
    expect(node.attrs.showSteps).toBe(false);
    expect(node.attrs.questions[0]).toMatchObject({ kind: 'convert', answer: 'CA', fromBase: 16, toBase: 2 });
    expect(mathTaskToPlainText(node.attrs)).toContain('(CA)₁₆');
  });
});

describe('Textaufgaben', () => {
  const ladung = () =>
    mathTaskConfig({
      mathTaskId: 'w',
      variables: [
        v('n', { kind: 'fixed', formula: '1000', label: 'Anzahl' }),
        v('e', { kind: 'fixed', formula: '1,602 · 10^(-19)', unit: 'C', label: 'Elementarladung' } as any),
      ],
      questions: [
        {
          id: 'q',
          kind: 'word',
          text: 'Eine Ladung besteht aus **{n} Elementarladungen**.\n\nWie groß ist die Ladungsmenge?',
          answer: 'n · e',
          unit: 'C',
          symbol: 'Q',
          symbolLabel: 'Ladungsmenge',
          relTolerance: 1,
          sentence: 'Die Ladungsmenge beträgt {Lösung}.',
        },
      ],
    });

  it('zeigt kleine und große Zahlen als Zehnerpotenz', () => {
    expect(formatMathNumber(1.602e-19)).toBe('1,602 · 10⁻¹⁹');
    expect(formatMathNumber(6.022e23)).toBe('6,022 · 10²³');
    expect(formatMathNumber(1e-6)).toBe('10⁻⁶');
    expect(formatMathNumber(0.5)).toBe('0,5');
    expect(formatMathNumber(2.998e8)).toBe('2,998 · 10⁸');
    expect(formatMathNumber(123456789)).toBe('123456789');
    expect(formatMathNumber(50000)).toBe('50000');
  });

  it('rechnet die Ladungsmenge und erkennt Schreibweisen der Antwort', () => {
    const it0 = mathTaskItems(ladung(), 'all')[0];
    expect(it0.text).toBe('Eine Ladung besteht aus 1000 Elementarladungen.\n\nWie groß ist die Ladungsmenge?');
    expect(it0.solution).toBeCloseTo(1.602e-16, 25);
    for (const a of ['1,602 · 10^-16', '1,602e-16', '1.602E-16 C', '1,602·10⁻¹⁶ C', '1,6 x 10^-16', '0,1602 fC', '160,2 aC'.replace('aC', 'zC')]) {
      // zC gibt es nicht -> letzte Eingabe ist falsch
      const ok = checkMathAnswer(it0, a).ok;
      expect([a, ok]).toEqual([a, !a.includes('zC')]);
    }
    expect(checkMathAnswer(it0, '1,5 · 10^-16').ok).toBe(false);
    expect(checkMathAnswer(it0, '160,2 · 10^-18').ok).toBe(true);
  });

  it('versteht Vorsilben nur bei Buchstaben-Einheiten', () => {
    expect(parseMathInput('160 mC', 'C').value).toBeCloseTo(0.16);
    expect(parseMathInput('2 km', 'm').value).toBe(2000);
    expect(parseMathInput('3 cm²', 'm²').value).toBeCloseTo(0.0003);
    expect(parseMathInput('5 m€', '€').error).not.toBeNull();
  });

  it('baut den Rechenweg mit Gegeben, Gesucht, Formel, Rechnung und Antwort', () => {
    const cfg = ladung();
    const it0 = mathTaskItems(cfg, 'all')[0];
    const steps = wordSteps(it0, cfg.variables);
    expect(steps.map((s: any) => s.text)).toEqual([
      'Gegeben: n = 1000 (Anzahl); e = 1,602 · 10⁻¹⁹ C (Elementarladung)',
      'Gesucht: Ladungsmenge Q in C',
      'Formel: Q = n · e',
      'Rechnung: Q = 1000 · 1,602 · 10⁻¹⁹ = 1,602 · 10⁻¹⁶ C',
      'Antwort: Die Ladungsmenge beträgt 1,602 · 10⁻¹⁶ C.',
    ]);
    expect(wordAnswerSentence(it0.question, it0.values)).toBe('Die Ladungsmenge beträgt 1,602 · 10⁻¹⁶ C.');
  });

  it('bewertet Textaufgaben wie andere Aufgaben', () => {
    const cfg = ladung();
    const attrs = { mathTaskId: 'w', variables: cfg.variables, questions: cfg.questions };
    expect(scoreMathTask(attrs, ['q#0=1,602e-16 C'], 'u:x').correct).toBe(1);
    expect(mathTaskToPlainText(attrs)).toContain('Q = ____ C');
  });

  it('übernimmt alte Aufgaben ohne neue Felder', () => {
    const [q] = normalizeMathQuestions([{ id: 'a', text: '1 + 1 =', answer: '2' }]);
    expect(q).toMatchObject({ kind: 'calc', relTolerance: 0, symbol: '', sentence: '' });
  });

  it('Vorlage Textaufgaben ist gültig', () => {
    const p = mathTaskPreset('word') as any;
    const items = mathTaskItems(mathTaskConfig({ mathTaskId: 'x', ...p }), 'u:1');
    expect(items).toHaveLength(2);
    expect(items.every((i) => Number.isFinite(i.solution) && !i.conditionFailed)).toBe(true);
  });

  it('rundet Zehnerpotenzen auf Nachkommastellen vor dem · 10ⁿ', () => {
    const cfg = mathTaskConfig({
      mathTaskId: 'n',
      variables: [
        v('Q', { kind: 'fixed', formula: '0,2' }),
        v('e', { kind: 'fixed', formula: '1,602 · 10^(-19)', unit: 'C', label: 'Elementarladung' } as any),
      ],
      questions: [{ id: 'q', kind: 'word', text: 'Wie viele?', answer: 'Q / e', symbolLabel: 'N', decimals: 2 }],
    });
    const it0 = mathTaskItems(cfg, 'all')[0];
    expect(it0.solution).toBe(1.25e18);
    expect(formatMathNumber(it0.solution, 2)).toBe('1,25 · 10¹⁸');
    expect(checkMathAnswer(it0, '1,25e18').ok).toBe(true);
    expect(checkMathAnswer(it0, '1,248 · 10^18').ok).toBe(true);
    expect(checkMathAnswer(it0, '1,3e18').ok).toBe(false);
    const texts = wordSteps(it0, cfg.variables).map((s: any) => s.text);
    expect(texts).toContain('Gesucht: N');
    expect(texts).toContain('Formel: N = Q : e');
    expect(texts.find((t: string) => t.startsWith('Rechnung'))).toBe('Rechnung: N = 0,2 : (1,602 · 10⁻¹⁹) = 1,24844 · 10¹⁸ ≈ 1,25 · 10¹⁸');
  });
});
