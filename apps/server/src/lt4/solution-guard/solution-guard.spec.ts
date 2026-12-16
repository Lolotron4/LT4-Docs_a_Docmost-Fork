// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import {
  hasProtectedSolutions,
  protectedByAttrs,
  readerContent,
  setSolutionGate,
} from './solution-guard';

const cloze = (attrs: Record<string, any>) => ({
  type: 'cloze',
  attrs: { clozeId: 'c1', text: 'Die [Sonne] scheint, der [Mond] nicht.', saveMode: 'person', ...attrs },
});
const doc = (...nodes: any[]) => ({ type: 'doc', content: [{ type: 'paragraph' }, ...nodes] });

describe('Lösungsschutz', () => {
  beforeAll(() => {
    // Wie SolutionGuardService, aber ohne Notenquellen: gewertet = person/group
    setSolutionGate({
      isProtected: (node) =>
        (node.attrs?.saveMode ?? 'person') !== 'none' &&
        node.attrs?.saveMode !== 'all' &&
        protectedByAttrs(node.type, node.attrs ?? {}),
    });
  });
  afterAll(() => setSolutionGate(null));

  it('schützt nur Aufgaben ohne Prüfen und ohne Lösung', () => {
    expect(protectedByAttrs('cloze', { allowCheck: true, allowSolution: false })).toBe(false);
    expect(protectedByAttrs('cloze', { allowCheck: false, allowSolution: true })).toBe(false);
    expect(protectedByAttrs('cloze', { allowCheck: false, allowSolution: false })).toBe(true);
    // Standard ist "Prüfen erlaubt"
    expect(protectedByAttrs('quiz', {})).toBe(false);
    expect(protectedByAttrs('plot', { task: { allowCheck: false } })).toBe(true);
    expect(protectedByAttrs('freetext', { sampleSolution: 'x', solutionMode: 'always' })).toBe(false);
    expect(protectedByAttrs('freetext', { sampleSolution: 'x', solutionMode: 'afterGrading' })).toBe(true);
    expect(protectedByAttrs('freetext', { sampleSolution: '', solutionMode: 'never' })).toBe(false);
  });

  it('entfernt die Lösungen aus dem Lückentext', () => {
    const content = doc(cloze({ allowCheck: false, allowSolution: false, showWordBank: false }));
    expect(hasProtectedSolutions(content, 'p1')).toBe(true);
    const r = readerContent(content, 'p1');
    expect(r.changed).toBe(true);
    const text = r.content.content[1].attrs.text;
    expect(text).not.toContain('Sonne');
    expect(text).not.toContain('Mond');
    // Original bleibt unverändert
    expect(content.content[1].attrs.text).toContain('Sonne');
  });

  it('lässt übende Blöcke und nicht gewertete Blöcke unverändert', () => {
    const content = doc(cloze({ allowCheck: true }), cloze({ allowCheck: false, saveMode: 'none' }));
    const r = readerContent(content, 'p1');
    expect(r.changed).toBe(false);
    expect(r.content).toBe(content);
  });

  it('verteilt die Wortliste pro Seite immer gleich', () => {
    const content = doc(cloze({ allowCheck: false, allowSolution: false }));
    const a = readerContent(content, 'p1').content.content[1].attrs.text;
    const b = readerContent(content, 'p1').content.content[1].attrs.text;
    expect(a).toBe(b);
  });
});
