// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Sichtbarkeit von Mitgliedern, Gruppen, E-Mail-Adressen und Einladungen nach
// Rolle (Rechte members_*, groups_*, siehe role-store.ts).
//
// Bei Personen mit mehreren Rollen (eigene + Gruppen-Rollen) gelten für die
// betrachtende Person die weitesten Rechte; bei der betrachteten Person zählt
// ihre höchste Rolle. Sonst sähe z. B. jedes "Mitglied" auch Lehrkräfte, deren
// eigene Rolle "Mitglied" ist und die ihre Rechte über eine Gruppe haben.

import { RawBuilder, sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { getWorkspaceRoles, hasPermission, rankOf, roleKeysOf } from './role-store';

export interface Viewer {
  id: string;
  role?: string | null;
  workspaceId: string;
}

export type MemberVisibility = 'all' | 'lower' | 'same' | 'none';
export type GroupVisibility = 'all' | 'own' | 'none';

export function memberVisibility(viewer: Viewer): MemberVisibility {
  if (hasPermission(viewer, 'members_all')) return 'all';
  if (hasPermission(viewer, 'members_lower')) return 'lower';
  if (hasPermission(viewer, 'members_same')) return 'same';
  return 'none';
}

export function groupVisibility(viewer: Viewer): GroupVisibility {
  if (hasPermission(viewer, 'groups_all')) return 'all';
  if (hasPermission(viewer, 'groups_own')) return 'own';
  return 'none';
}

export function canSeeEmails(viewer: Viewer): boolean {
  return hasPermission(viewer, 'members_email');
}

/** Rang der höchsten Rolle von users.* (0 = Owner, unbekannte Rollen ganz unten). */
function topRankSql(workspaceId: string): RawBuilder<number> {
  const roles = getWorkspaceRoles(workspaceId);
  const rows = roles.map((r, i) => sql`(${r.key}::text, ${sql.lit(i)}::int)`);
  return sql<number>`coalesce((
    select min(lt4_rank.pos)
    from (values ${sql.join(rows)}) as lt4_rank(role_key, pos)
    where lt4_rank.role_key = users.role
       or (lt4_rank.role_key <> 'owner' and lt4_rank.role_key in (
         select gr.role_key from lt4_group_roles gr
         inner join group_users gu on gu.group_id = gr.group_id
         where gu.user_id = users.id))
  ), ${sql.lit(roles.length)}::int)`;
}

/**
 * Bedingung für Abfragen auf "users": Wen darf die Person in der
 * Mitgliederliste sehen? undefined = keine Einschränkung. Sich selbst sieht
 * man immer.
 */
export function visibleMembersWhere(viewer: Viewer): RawBuilder<boolean> | undefined {
  const level = memberVisibility(viewer);
  if (level === 'all') return undefined;
  const self = sql<boolean>`users.id = ${viewer.id}`;
  if (level === 'none') return self;

  const myRanks = roleKeysOf(viewer).map((k) => rankOf(viewer.workspaceId, k));
  if (!myRanks.length) return self;
  const rank = topRankSql(viewer.workspaceId);
  if (level === 'lower') {
    return sql<boolean>`(${self} or ${rank} >= ${sql.lit(Math.min(...myRanks))})`;
  }
  return sql<boolean>`(${self} or ${rank} in (${sql.join(myRanks.map((r) => sql.lit(r)))}))`;
}

/** Gemeinsame Gruppe, die nicht die Standardgruppe (alle) ist. */
const sharesGroup = (viewer: Viewer) => sql<boolean>`exists (
  select 1 from group_users mine
  inner join group_users theirs on theirs.group_id = mine.group_id
  inner join groups g on g.id = mine.group_id and g.is_default = false
  where mine.user_id = ${viewer.id} and theirs.user_id = users.id)`;

/** Gemeinsamer Bereich, direkt oder über Gruppen. */
const sharesSpace = (viewer: Viewer) => sql<boolean>`exists (
  select 1 from space_members mine
  inner join space_members theirs on theirs.space_id = mine.space_id
  where (mine.user_id = ${viewer.id}
      or mine.group_id in (select group_id from group_users where user_id = ${viewer.id}))
    and (theirs.user_id = users.id
      or theirs.group_id in (select group_id from group_users where user_id = users.id)))`;

/**
 * Wie visibleMembersWhere, dazu Personen aus gemeinsamen Bereichen und
 * Gruppen. Für @-Erwähnungen, Auswahlfelder und Profilkarten, damit die
 * Zusammenarbeit auf Seiten auch bei eingeschränkter Mitgliederliste klappt.
 */
export function reachableMembersWhere(viewer: Viewer): RawBuilder<boolean> | undefined {
  const visible = visibleMembersWhere(viewer);
  if (!visible) return undefined;
  return sql<boolean>`(${visible} or ${sharesGroup(viewer)} or ${sharesSpace(viewer)})`;
}

const inOwnGroup = (viewer: Viewer) =>
  sql<boolean>`groups.id in (select group_id from group_users where user_id = ${viewer.id})`;

/** Bedingung für Abfragen auf "groups" in der Gruppenliste. undefined = alle. */
export function visibleGroupsWhere(viewer: Viewer): RawBuilder<boolean> | undefined {
  const level = groupVisibility(viewer);
  if (level === 'all') return undefined;
  return level === 'own' ? inOwnGroup(viewer) : sql<boolean>`false`;
}

/** Für Auswahlfelder (z. B. Seitenrechte): eigene Gruppen bleiben immer wählbar. */
export function reachableGroupsWhere(viewer: Viewer): RawBuilder<boolean> | undefined {
  return groupVisibility(viewer) === 'all' ? undefined : inOwnGroup(viewer);
}

export async function canReachMember(
  db: KyselyDB,
  viewer: Viewer,
  userId: string,
): Promise<boolean> {
  const where = reachableMembersWhere(viewer);
  if (!where || userId === viewer.id) return true;
  const row = await db
    .selectFrom('users')
    .select('users.id')
    .where('users.id', '=', userId)
    .where('users.workspaceId', '=', viewer.workspaceId)
    .where(where)
    .executeTakeFirst();
  return !!row;
}

export async function canSeeGroup(
  db: KyselyDB,
  viewer: Viewer,
  groupId: string,
): Promise<boolean> {
  const where = visibleGroupsWhere(viewer);
  if (!where) return true;
  const row = await db
    .selectFrom('groups')
    .select('groups.id')
    .where('groups.id', '=', groupId)
    .where('groups.workspaceId', '=', viewer.workspaceId)
    .where(where)
    .executeTakeFirst();
  return !!row;
}

/**
 * Welche Mitglieder einer (sichtbaren) Gruppe darf die Person sehen? In einer
 * eigenen Gruppe alle, sonst (und in der Standardgruppe "Everyone") gilt
 * dieselbe Regel wie für die Mitgliederliste.
 */
export function visibleGroupMembersWhere(
  viewer: Viewer,
  groupId: string,
): RawBuilder<boolean> | undefined {
  const visible = visibleMembersWhere(viewer);
  if (!visible) return undefined;
  return sql<boolean>`(${visible} or exists (
    select 1 from group_users mine
    inner join groups g on g.id = mine.group_id and g.is_default = false
    where mine.group_id = ${groupId} and mine.user_id = ${viewer.id}))`;
}

/** Entfernt fremde E-Mail-Adressen aus einer Personenliste. */
export function hideEmails<T extends { id?: string; email?: string | null }>(
  viewer: Viewer,
  items: T[],
): T[] {
  if (canSeeEmails(viewer)) return items;
  return items.map((item) =>
    item.email === undefined || item.id === viewer.id ? item : { ...item, email: null },
  );
}

/** "anna.b@schule.de" -> "a•••@schule.de" (Einladungen haben sonst keinen Namen). */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return '•••';
  return `${email[0]}•••${email.slice(at)}`;
}
