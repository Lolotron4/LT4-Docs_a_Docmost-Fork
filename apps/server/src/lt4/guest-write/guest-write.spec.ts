// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { createGuestToken, parseGuestToken, verifyGuestToken } from './guest-token';
import { FailedAttempts } from './failed-attempts';
import { textToCommentDoc } from './guest-comment-text';

const token = {
  exp: Date.now() + 60_000,
  passwordId: '0190a1b2-0000-7000-8000-000000000001',
  guestId: '0190a1b2-0000-4000-8000-000000000002',
  name: 'Jörg.Ü 😀',
};
const raw = createGuestToken(token, 'share1', 'hash1', 'secret');

describe('Gast-Cookie', () => {
  it('liest und bestätigt ein gültiges Cookie, auch mit Umlauten und Punkt im Namen', () => {
    const parsed = parseGuestToken(raw)!;
    expect(parsed).toMatchObject(token);
    expect(verifyGuestToken(parsed, 'share1', 'hash1', 'secret')).toBe(true);
  });

  it('gilt nicht für andere Freigaben, andere Passwörter oder nach Ablauf', () => {
    const parsed = parseGuestToken(raw)!;
    expect(verifyGuestToken(parsed, 'share2', 'hash1', 'secret')).toBe(false);
    expect(verifyGuestToken(parsed, 'share1', 'hash2', 'secret')).toBe(false);
    expect(verifyGuestToken(parsed, 'share1', 'hash1', 'secret', token.exp)).toBe(false);
  });

  it('erkennt einen veränderten Namen oder eine fremde Gast-ID', () => {
    const parsed = parseGuestToken(raw)!;
    expect(verifyGuestToken({ ...parsed, name: 'Lehrkraft' }, 'share1', 'hash1', 'secret')).toBe(false);
    expect(
      verifyGuestToken({ ...parsed, guestId: token.passwordId }, 'share1', 'hash1', 'secret'),
    ).toBe(false);
  });

  it.each([undefined, '', 'a.b.c', '1.x.y.z.s', 'x'.repeat(2000)])('verwirft %p', (value) => {
    expect(parseGuestToken(value)).toBeNull();
  });
});

describe('FailedAttempts', () => {
  it('sperrt erst nach zu vielen Fehlern und gibt nach dem Zeitfenster wieder frei', () => {
    const f = new FailedAttempts(2, 1000);
    f.add('a', 0);
    expect(f.isBlocked('a', 1)).toBe(false);
    f.add('a', 2);
    expect(f.isBlocked('a', 3)).toBe(true);
    expect(f.isBlocked('b', 3)).toBe(false);
    expect(f.isBlocked('a', 1000)).toBe(false);
  });
});

describe('textToCommentDoc', () => {
  it('macht aus Zeilen Absätze und legt keine leeren Textknoten an', () => {
    expect(textToCommentDoc('eins\r\n\r\n<b>zwei</b>')).toEqual({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'eins' }] },
        { type: 'paragraph' },
        { type: 'paragraph', content: [{ type: 'text', text: '<b>zwei</b>' }] },
      ],
    });
  });
});
