// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Cookie für den erweiterten Zugriff: <ablauf>.<passwortId>.<gastId>.<name>.<signatur>
// Die Signatur enthält auch den Passwort-Hash. Wird ein Passwort gelöscht, gilt das
// Cookie sofort nicht mehr.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { isUUID } from 'class-validator';

export type GuestToken = {
  exp: number;
  passwordId: string;
  guestId: string;
  name: string;
};

function body(token: GuestToken) {
  const name = Buffer.from(token.name, 'utf8').toString('base64url');
  return `${token.exp}.${token.passwordId}.${token.guestId}.${name}`;
}

function sign(payload: string, shareId: string, passwordHash: string, secret: string) {
  return createHmac('sha256', secret)
    .update(`lt4-guest-write:${shareId}:${passwordHash}:${payload}`)
    .digest('base64url');
}

export function createGuestToken(
  token: GuestToken,
  shareId: string,
  passwordHash: string,
  secret: string,
) {
  const payload = body(token);
  return `${payload}.${sign(payload, shareId, passwordHash, secret)}`;
}

/** Liest den Inhalt ohne Prüfung der Signatur (um den passenden Hash zu finden). */
export function parseGuestToken(raw: unknown): (GuestToken & { signature: string }) | null {
  if (typeof raw !== 'string' || raw.length > 1000) return null;
  const parts = raw.split('.');
  if (parts.length !== 5) return null;
  const [exp, passwordId, guestId, name, signature] = parts;
  if (!/^\d{1,16}$/.test(exp) || !isUUID(passwordId) || !isUUID(guestId)) return null;
  return {
    exp: Number(exp),
    passwordId,
    guestId,
    name: Buffer.from(name, 'base64url').toString('utf8'),
    signature,
  };
}

export function verifyGuestToken(
  token: GuestToken & { signature: string },
  shareId: string,
  passwordHash: string,
  secret: string,
  now = Date.now(),
) {
  if (token.exp <= now) return false;
  const expected = Buffer.from(sign(body(token), shareId, passwordHash, secret));
  const given = Buffer.from(token.signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
