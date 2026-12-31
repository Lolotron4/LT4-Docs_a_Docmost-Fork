// LT4-Fork: Tests für Playlisten und Alben (Rechte und Eingaben).
import { canEditList, canReadList, cleanDuration, cleanText, gameSrc } from './music-lists.rules';
import { Lt4Permission, setWorkspaceRoles } from '../roles/role-store';

const WS = 'ws-music';
/** Person mit einer eigenen Rolle, die genau diese Rechte hat. */
const person = (id: string, permissions: Lt4Permission[] = []) => {
  const key = `role-${id}`;
  setWorkspaceRoles(WS, [{ key, name: key, description: null, position: 500, permissions, isSystem: false }]);
  return { id, role: key, workspaceId: WS } as any;
};

describe('Musik: Playlisten und Alben', () => {
  const playlist = { type: 'playlist', userId: 'a' };
  const album = { type: 'album', userId: 'a' };

  it('zeigt Playlisten nur der eigenen Person, auch Admins nicht', () => {
    expect(canReadList(person('a'), playlist)).toBe(true);
    expect(canReadList(person('b', ['albums', 'files', 'settings']), playlist)).toBe(false);
    expect(canEditList(person('b', ['albums']), playlist)).toBe(false);
    expect(canEditList(person('a'), playlist)).toBe(true);
  });

  it('zeigt Alben allen, ändern dürfen sie nur Berechtigte', () => {
    expect(canReadList(person('b'), album)).toBe(true);
    expect(canEditList(person('b', ['albums_create']), album)).toBe(false);
    expect(canEditList(person('b', ['albums']), album)).toBe(true);
    expect(canEditList(person('a', ['albums_create']), album)).toBe(true);
    // Recht wieder entzogen: auch das eigene Album ist dann nur noch lesbar
    expect(canEditList(person('a', ['friends']), album)).toBe(false);
  });

  it('gehört ein Album niemandem mehr, bleibt es lesbar', () => {
    expect(canReadList(person('b'), { type: 'album', userId: null })).toBe(true);
    expect(canReadList(person('b'), { type: 'playlist', userId: null })).toBe(false);
  });

  it('nimmt für Spielmusik nur Kennungen an', () => {
    expect(gameSrc('2048')).toBe('lt4-game:2048');
    for (const x of [undefined, '', 'a/b', 'http://x', 'A']) expect(gameSrc(x)).toBeNull();
  });

  it('räumt Eingaben auf', () => {
    expect(cleanText('  Rock\n\u0000 Pop ', 120)).toBe('Rock Pop');
    expect(cleanText('abcdef', 3)).toBe('abc');
    expect(cleanText(5, 10)).toBe('');
    expect(cleanDuration('61.6')).toBe(62);
    expect(cleanDuration(-5)).toBe(0);
    expect(cleanDuration('x')).toBe(0);
  });
});
