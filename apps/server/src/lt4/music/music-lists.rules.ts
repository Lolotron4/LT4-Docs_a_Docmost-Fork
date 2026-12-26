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
