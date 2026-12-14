// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Seitenregeln aus dem Rollensystem, Prüfungen für den Docmost-Kern:
//  - Hauptseiten erstellen nur mit Rollenrecht "pages_root"
//  - Seiten direkt löschen nur mit Rollenrecht "pages_delete", sonst Löschanfrage
//  - Seitenschutz pro Seite: nicht kopieren / offline / anderer Bereich / Export
//
// Bereichs-Admins und Personen mit dem Rollenrecht "Bereiche verwalten"
// ("Verwaltungs-Admins") sind von allen drei Regeln ausgenommen: sie
// bestätigen Löschanfragen und stellen den Seitenschutz ein.
//
// Der Kern ruft diese Funktionen auf, ohne den Dienst per Dependency
// Injection zu kennen (wie bei Lernpfaden). Der Dienst meldet sich beim Start
// an. Ist keiner angemeldet (z. B. in Unit-Tests), ist nichts gesperrt.
import { ForbiddenException } from '@nestjs/common';
import { hasPermission } from '../roles/role-store';

export type ProtectedAction = 'copy' | 'offline' | 'otherSpace' | 'export';

export interface ProtectionFlags {
  noCopy: boolean;
  noOffline: boolean;
  noOtherSpace: boolean;
  noExport: boolean;
}

export const NO_PROTECTION: ProtectionFlags = {
  noCopy: false,
  noOffline: false,
  noOtherSpace: false,
  noExport: false,
};

export const FLAG_OF: Record<ProtectedAction, keyof ProtectionFlags> = {
  copy: 'noCopy',
  offline: 'noOffline',
  otherSpace: 'noOtherSpace',
  export: 'noExport',
};

export const ROOT_PAGE_FORBIDDEN = 'LT4_ROOT_PAGE_FORBIDDEN';
export const DELETE_REQUEST_REQUIRED = 'LT4_DELETE_REQUEST_REQUIRED';
export const PAGE_PROTECTED = 'LT4_PAGE_PROTECTED';

type UserLike = { id: string; role?: string | null; workspaceId?: string | null };
type PageLike = { id: string; spaceId: string; parentPageId?: string | null };

export interface PagePolicyGate {
  /** Bereichs-Admin oder Rollenrecht "Bereiche verwalten" */
  isManager(user: UserLike, spaceId: string): Promise<boolean>;
  /** Wirksamer Schutz einer Seite (eigener + geerbter von Vorfahren) */
  effectiveProtection(pageId: string): Promise<ProtectionFlags>;
  /** Ist die Seite, ein schützender Vorfahre oder eine Unterseite gesperrt? */
  treeBlocked(pageId: string, action: ProtectedAction): Promise<boolean>;
  /** Welche Seiten der Liste (Teilbaum ab rootId) sind für die Aktion gesperrt? */
  blockedInList(
    rootId: string,
    pages: { id: string; parentPageId?: string | null }[],
    action: ProtectedAction,
  ): Promise<Set<string>>;
  /** Löschanfrage entfernen (Seite wurde direkt gelöscht) */
  clearDeleteRequest(pageId: string): Promise<void>;
}

let gate: PagePolicyGate | null = null;

export function setPagePolicyGate(value: PagePolicyGate | null) {
  gate = value;
}

export class PagePolicyException extends ForbiddenException {
  constructor(code: string, message: string, extra?: Record<string, unknown>) {
    super({ statusCode: 403, error: 'Forbidden', message, lt4Code: code, ...extra });
  }
}

export async function isPageManager(user: UserLike, spaceId: string): Promise<boolean> {
  if (hasPermission(user, 'spaces')) return true;
  if (!gate) return false;
  return gate.isManager(user, spaceId);
}

/** Darf die Person in diesem Bereich eine Hauptseite (ohne Elternseite) anlegen? */
export async function canCreateRootPage(user: UserLike, spaceId: string): Promise<boolean> {
  if (!gate) return true;
  if (hasPermission(user, 'pages_root')) return true;
  return isPageManager(user, spaceId);
}

export async function assertCanCreateRootPage(user: UserLike, spaceId: string) {
  if (await canCreateRootPage(user, spaceId)) return;
  throw new PagePolicyException(
    ROOT_PAGE_FORBIDDEN,
    'Your role can only create subpages. Create the page inside an existing page.',
  );
}

/** Darf die Person die Seite direkt in den Papierkorb legen? */
export async function canDeleteDirectly(user: UserLike, page: PageLike): Promise<boolean> {
  if (!gate) return true;
  if (hasPermission(user, 'pages_delete')) return true;
  return isPageManager(user, page.spaceId);
}

export async function assertCanDeleteDirectly(user: UserLike, page: PageLike) {
  if (await canDeleteDirectly(user, page)) return;
  throw new PagePolicyException(
    DELETE_REQUEST_REQUIRED,
    'Your role cannot delete pages directly. Mark the page for deletion instead.',
  );
}

/** Wirksamer Seitenschutz für diese Person (Admins: kein Schutz). */
export async function protectionFor(user: UserLike, page: PageLike): Promise<ProtectionFlags> {
  if (!gate) return { ...NO_PROTECTION };
  const flags = await gate.effectiveProtection(page.id);
  if (!Object.values(flags).some(Boolean)) return flags;
  if (await isPageManager(user, page.spaceId)) return { ...NO_PROTECTION };
  return flags;
}

const ACTION_TEXT: Record<ProtectedAction, string> = {
  copy: 'This page is protected and cannot be copied.',
  offline: 'This page is protected and cannot be saved offline.',
  otherSpace: 'This page is protected and cannot be moved or copied to another space.',
  export: 'This page is protected and cannot be exported.',
};

/**
 * Wirft, wenn die Seite (oder bei withChildren auch eine Unterseite) für
 * eine der Aktionen gesperrt ist. Admins des Bereichs sind ausgenommen.
 */
export async function assertNotProtected(
  user: UserLike,
  page: PageLike,
  actions: ProtectedAction[],
  opts: { withChildren?: boolean } = {},
) {
  if (!gate) return;
  for (const action of actions) {
    const blocked = opts.withChildren
      ? await gate.treeBlocked(page.id, action)
      : (await gate.effectiveProtection(page.id))[FLAG_OF[action]];
    if (!blocked) continue;
    if (await isPageManager(user, page.spaceId)) return;
    throw new PagePolicyException(PAGE_PROTECTED, ACTION_TEXT[action], { lt4Action: action });
  }
}

/** Entfernt beim Export geschützte Seiten (samt geerbtem Schutz) aus der Liste. */
export async function filterProtectedPages<T extends { id: string; parentPageId?: string | null }>(
  user: UserLike,
  spaceId: string,
  rootId: string,
  pages: T[],
  action: ProtectedAction,
): Promise<T[]> {
  if (!gate || pages.length === 0) return pages;
  const blocked = await gate.blockedInList(rootId, pages, action);
  if (blocked.size === 0) return pages;
  if (await isPageManager(user, spaceId)) return pages;
  return pages.filter((p) => !blocked.has(p.id));
}

/** Nach direktem Löschen: offene Löschanfrage der Seite entfernen. */
export async function clearDeleteRequest(pageId: string) {
  if (!gate) return;
  try {
    await gate.clearDeleteRequest(pageId);
  } catch {
    // nicht kritisch
  }
}

/** Schutz für Gäste auf geteilten Seiten (keine Ausnahmen). */
export async function guestProtection(pageId: string): Promise<ProtectionFlags> {
  if (!gate) return { ...NO_PROTECTION };
  return gate.effectiveProtection(pageId);
}
