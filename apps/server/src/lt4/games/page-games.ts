// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Gemeinsames Spiel eines Spiel-Blocks ("Zusammen"): Alle, die die Seite sehen, spielen dieselbe Partie.
//
// Jeder Block hat eine eigene Unterhaltung der Art 'game'. Ihr pair_key nennt Seite und Block und ist eindeutig,
// so gibt es pro Block nie zwei Partien, und es braucht keine neue Tabelle. Mitglieder sind nur angemeldete Personen mit
// Platz. Gäste geteilter Seiten haben kein Konto: Ihre Kennung steckt in einem signierten Cookie, ihr Name im Platz.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { isUUID } from 'class-validator';
import { User } from '@docmost/db/types/entity.types';
import { type GameBlockAttributes, normalizeGameBlockAttrs } from '@docmost/editor-ext';
import type { Seat } from './game-summary';

/** Gast einer geteilten Seite. Der Zugriff auf genau diese Seite ist schon geprüft. */
export interface GuestPlayer {
  id: string;
  workspaceId: string;
  /** leer = schaut nur zu */
  name: string;
  guestPage: string;
}
export type Player = User | GuestPlayer;
export const isGuest = (p: Player): p is GuestPlayer => 'guestPage' in p;

export interface PageKey {
  pageId: string;
  blockId: string;
}
export const pageKey = (k: PageKey) => `page:${k.pageId}:${k.blockId}`;
export function parsePageKey(raw: string | null | undefined): PageKey | null {
  const m = /^page:([0-9a-f-]{36}):([\w-]{6,40})$/i.exec(raw ?? '');
  return m ? { pageId: m[1], blockId: m[2] } : null;
}

/** Block mit dieser Kennung im gespeicherten Seiteninhalt */
export function findGameBlock(content: any, blockId: string): GameBlockAttributes | null {
  if (!content || typeof content !== 'object') return null;
  if (content.type === 'gameBlock') return content.attrs?.blockId === blockId ? normalizeGameBlockAttrs(content.attrs) : null;
  if (Array.isArray(content.content)) {
    for (const child of content.content) {
      const found = findGameBlock(child, blockId);
      if (found) return found;
    }
  }
  return null;
}

/** Hat so lange niemand etwas gemacht, darf jede Person eine neue Partie beginnen */
export const IDLE_MS = 10 * 60_000;
/**
 * Darf diese Person die angefangene Partie durch eine neue ersetzen? Nicht über den Kopf anderer hinweg, die noch spielen.
 * Züge des Computers zählen nicht, sonst bliebe eine verlassene Partie ewig stehen.
 */
export function mayReplace(seats: Seat[], playerId: string, canEdit: boolean, now: number): boolean {
  return canEdit || !seats.some((s) => s.u && !s.left && !s.away && s.u !== playerId && now - (s.at ?? 0) < IDLE_MS);
}

// ------------------------------------------------------------ Cookie der Gäste

export const GUEST_PLAY_COOKIE = 'lt4guestplay';
export const GUEST_PLAY_DAYS = 30;
const sign = (payload: string, workspaceId: string, secret: string) =>
  createHmac('sha256', secret).update(`lt4-page-games:${workspaceId}:${payload}`).digest('base64url');

export function createGuestPlayToken(t: { id: string; name: string; exp: number }, workspaceId: string, secret: string) {
  const payload = `${t.exp}.${t.id}.${Buffer.from(t.name, 'utf8').toString('base64url')}`;
  return `${payload}.${sign(payload, workspaceId, secret)}`;
}

export function readGuestPlayToken(raw: unknown, workspaceId: string, secret: string, now = Date.now()): { id: string; name: string } | null {
  if (typeof raw !== 'string' || raw.length > 600) return null;
  const at = raw.lastIndexOf('.');
  const payload = raw.slice(0, at);
  const [exp, id, name, more] = payload.split('.');
  if (at < 0 || more !== undefined || !isUUID(id) || !(Number(exp) > now)) return null;
  const given = Buffer.from(raw.slice(at + 1));
  const expected = Buffer.from(sign(payload, workspaceId, secret));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return { id, name: Buffer.from(name ?? '', 'base64url').toString('utf8') };
}
