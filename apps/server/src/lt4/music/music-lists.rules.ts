// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Rechte und Eingaben von Playlisten und Alben (ohne Datenbank, darum gut testbar).
import { User } from '@docmost/db/types/entity.types';
import { hasPermission } from '../roles/role-store';

export const cleanText = (v: unknown, max: number) =>
  typeof v === 'string' ? [...v.replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, max).join('').trim() : '';

export const cleanDuration = (v: unknown) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(24 * 3600, Math.max(0, n)) : 0;
};

/**
 * Musik eines Mini-Games. Es gibt keine Datei dazu, der Browser berechnet das Stück.
 * In der Datenbank steht sie wie ein Stream mit dieser eigenen Adresse.
 */
export const GAME_SRC = 'lt4-game:';
export const gameSrc = (game: unknown) =>
  typeof game === 'string' && /^[a-z0-9]{1,30}$/.test(game) ? GAME_SRC + game : null;

/** Das mitgelieferte Album kennt nur der Browser, merken lässt es sich trotzdem. */
export const GAME_ALBUM_ID = 'mini-games';

/** Gemerkte Alben einer Person (in users.settings), neue zuerst. */
export const savedAlbums = (user: User): string[] => {
  const ids = (user.settings as any)?.savedAlbums;
  return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
};

export const canManageAlbums = (user: User) => hasPermission(user, 'albums');
export const canCreateAlbums = (user: User) => canManageAlbums(user) || hasPermission(user, 'albums_create');

export type ListRow = { type: string; userId: string | null };

export function canReadList(user: User, list: ListRow) {
  return list.type === 'album' || list.userId === user.id;
}

export function canEditList(user: User, list: ListRow) {
  if (list.type !== 'album') return list.userId === user.id;
  return canManageAlbums(user) || (list.userId === user.id && canCreateAlbums(user));
}
