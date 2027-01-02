// LT4-Fork: Tests für den Musik-Player in der Kopfzeile (ausgeschlossene Dateien).
import { excludedIds, exclusion } from './space-music.rules';

describe('Musik im Bereich: Dateien ausschließen', () => {
  const set = (...ids: string[]) => new Set(ids);

  it('liest die Liste auch aus leeren oder kaputten Einstellungen', () => {
    expect([...excludedIds(null)]).toEqual([]);
    expect([...excludedIds({ musicExcluded: 'x' })]).toEqual([]);
    expect([...excludedIds({ musicExcluded: ['a', 1, 'b'] })]).toEqual(['a', 'b']);
  });

  it('liefert für alle ausgeschlossene Dateien nur an Schreibberechtigte', () => {
    expect(exclusion('a', set('a'), set(), false)).toEqual({ excluded: 'all', visible: false });
    expect(exclusion('a', set('a'), set('a'), true)).toEqual({ excluded: 'all', visible: true });
  });

  it('zeigt selbst ausgeblendete Dateien weiter an, damit man sie zurückholen kann', () => {
    expect(exclusion('a', set(), set('a'), false)).toEqual({ excluded: 'me', visible: true });
    expect(exclusion('b', set('a'), set('a'), false)).toEqual({ excluded: null, visible: true });
  });
});
