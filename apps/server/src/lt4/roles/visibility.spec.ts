import {
  BASIC_PERMISSIONS,
  clearRoleCache,
  defaultRoles,
  hasPermission,
  Lt4Permission,
  normalizeLevels,
  permissionsOf,
  sanitizePermissions,
  setGroupRoleData,
  setWorkspaceRoles,
} from './role-store';
import {
  canSeeEmails,
  groupVisibility,
  hideEmails,
  maskEmail,
  memberVisibility,
  visibleMembersWhere,
} from './visibility';

const WS = 'ws-1';
const role = (key: string, position: number, permissions: Lt4Permission[]) => ({
  key,
  name: key,
  description: null,
  position,
  permissions,
  isSystem: false,
});
const user = (r: string, id = 'u1') => ({ id, role: r, workspaceId: WS });

describe('Sichtbarkeit nach Rolle', () => {
  beforeEach(() => {
    setGroupRoleData(new Map(), new Map());
    setWorkspaceRoles(WS, [
      role('teacher', 200, ['members_lower', 'groups_own']),
      role('student', 300, ['members_same']),
      role('guest', 400, []),
      role('manager', 150, ['members', 'groups', 'api', 'files']),
    ]);
  });
  afterEach(() => {
    clearRoleCache();
    setGroupRoleData(new Map(), new Map());
  });

  it('gibt Standardrollen alles wie bisher', () => {
    for (const key of ['owner', 'admin', 'member']) {
      expect(memberVisibility(user(key))).toBe('all');
      expect(groupVisibility(user(key))).toBe('all');
      expect(canSeeEmails(user(key))).toBe(true);
      for (const p of BASIC_PERMISSIONS) expect(hasPermission(user(key), p)).toBe(true);
    }
    expect(visibleMembersWhere(user('member'))).toBeUndefined();
  });

  it('liest die Stufe aus der Rolle', () => {
    expect(memberVisibility(user('teacher'))).toBe('lower');
    expect(memberVisibility(user('student'))).toBe('same');
    expect(memberVisibility(user('guest'))).toBe('none');
    expect(groupVisibility(user('teacher'))).toBe('own');
    expect(groupVisibility(user('guest'))).toBe('none');
    expect(hasPermission(user('guest'), 'api_use')).toBe(false);
    expect(hasPermission(user('guest'), 'files_use')).toBe(false);
  });

  it('nimmt bei mehreren Rollen die weiteste Stufe', () => {
    setGroupRoleData(new Map(), new Map([['u1', ['teacher']]]));
    expect(memberVisibility(user('student'))).toBe('lower');
  });

  it('schließt Grundrechte in Verwaltungsrechten ein, aber keine E-Mail-Adressen', () => {
    const m = user('manager');
    expect(memberVisibility(m)).toBe('all');
    expect(groupVisibility(m)).toBe('all');
    expect(permissionsOf(m)).toEqual(
      expect.arrayContaining(['members_invites', 'api_use', 'files_use']),
    );
    expect(canSeeEmails(m)).toBe(false);
  });

  it('speichert nur die weiteste Stufe', () => {
    expect(normalizeLevels(['members_all', 'members_same', 'groups_own'])).toEqual([
      'members_all',
      'groups_own',
    ]);
    expect(sanitizePermissions(['members_lower', 'members_same', 'x'])).toEqual(['members_lower']);
    for (const r of defaultRoles()) {
      expect(r.permissions).not.toContain('members_lower');
      expect(r.permissions).not.toContain('groups_own');
    }
  });

  it('blendet fremde E-Mail-Adressen aus, die eigene nicht', () => {
    const list = [
      { id: 'u1', email: 'ich@x.de' },
      { id: 'u2', email: 'anna@x.de' },
      { id: 'g1' } as { id: string; email?: string },
    ];
    expect(hideEmails(user('guest'), list)).toEqual([
      { id: 'u1', email: 'ich@x.de' },
      { id: 'u2', email: null },
      { id: 'g1' },
    ]);
    expect(hideEmails(user('member'), list)).toBe(list);
    expect(maskEmail('anna.b@schule.de')).toBe('a•••@schule.de');
  });
});
