// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { createGuestPlayToken, findGameBlock, IDLE_MS, mayReplace, pageKey, parsePageKey, readGuestPlayToken } from './page-games';

const PAGE = '0190aaaa-bbbb-7ccc-8ddd-eeeeeeeeeeee';
const GUEST = '11111111-2222-4333-8444-555555555555';

describe('Gemeinsames Spiel eines Spiel-Blocks', () => {
  it('merkt sich Seite und Block in der Unterhaltung', () => {
    const key = { pageId: PAGE, blockId: 'gabc12345' };
    expect(parsePageKey(pageKey(key))).toEqual(key);
    for (const raw of [null, '', `${PAGE}:${GUEST}`, `page:${PAGE}:kurz`, `page:${PAGE}:mit leer zeichen`]) expect(parsePageKey(raw)).toBeNull();
  });

  it('findet den Block auch in Spalten und nimmt nur die eigene Kennung', () => {
    const block = (blockId: string, attrs = {}) => ({ type: 'gameBlock', attrs: { blockId, game: 'chess', ...attrs } });
    const doc = { type: 'doc', content: [block('aaaaaa'), { type: 'columns', content: [{ type: 'column', content: [block('bbbbbb', { mode: 'together', choose: true })] }] }] };
    expect(findGameBlock(doc, 'bbbbbb')).toMatchObject({ mode: 'together', choose: true, game: 'chess' });
    expect(findGameBlock(doc, 'aaaaaa')).toMatchObject({ mode: 'local', choose: false });
    expect(findGameBlock(doc, 'cccccc')).toBeNull();
    expect(findGameBlock(null, 'aaaaaa')).toBeNull();
  });

  it('beendet keine Partie, an der andere noch spielen', () => {
    const now = 1_000_000_000;
    const seats = [{ u: 'a', at: now - 1000 }, { u: 'b', at: now - 1000 }];
    expect(mayReplace(seats, 'a', false, now)).toBe(false);
    expect(mayReplace(seats, 'a', true, now)).toBe(true);
    expect(mayReplace(seats, 'a', false, now + IDLE_MS)).toBe(true);
    expect(mayReplace([seats[0], { ...seats[1], left: true }], 'a', false, now)).toBe(true);
    expect(mayReplace([seats[0], { u: null, bot: true }], 'a', false, now)).toBe(true);
  });

  it('erkennt Gäste nur am unveränderten Cookie dieses Workspace', () => {
    const now = Date.now();
    const token = createGuestPlayToken({ id: GUEST, name: 'Zoë ☆', exp: now + 1000 }, 'w1', 'geheim');
    expect(readGuestPlayToken(token, 'w1', 'geheim', now)).toEqual({ id: GUEST, name: 'Zoë ☆' });
    expect(readGuestPlayToken(token, 'w2', 'geheim', now)).toBeNull();
    expect(readGuestPlayToken(token, 'w1', 'anders', now)).toBeNull();
    expect(readGuestPlayToken(token, 'w1', 'geheim', now + 2000)).toBeNull();
    expect(readGuestPlayToken(token.replace(GUEST, GUEST.replace('1', '2')), 'w1', 'geheim', now)).toBeNull();
    for (const raw of [undefined, '', '.', 'a.b.c.d']) expect(readGuestPlayToken(raw, 'w1', 'geheim', now)).toBeNull();
  });
});
