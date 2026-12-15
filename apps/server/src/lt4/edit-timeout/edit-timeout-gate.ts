// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// Bearbeitungssperren ("Editor-Timeouts") gegen Trolle: Personen oder Gruppen
// dürfen für eine Zeit keine Seiten bearbeiten, anlegen, verschieben oder
// löschen (optional auch nicht kommentieren). Lesen bleibt erlaubt.
//
// Wie bei Lernpfaden und Prüfungsmodus ruft der Kern nur diese Funktionen auf
// (SpaceAbilityFactory, PageAccessService, Collaboration). Der Dienst meldet
// sich beim Start an; ohne ihn (z. B. in Unit-Tests) ist nichts gesperrt.
import { ForbiddenException } from '@nestjs/common';

export const EDIT_TIMEOUT = 'LT4_EDIT_TIMEOUT';

export interface ActiveEditTimeout {
  id: string;
  /** null = alle Bereiche */
  spaceId: string | null;
  /** null = unbefristet (bis zur Aufhebung) */
  endsAt: string | null;
  reason: string | null;
  blockComments: boolean;
  /** über eine Gruppe verhängt */
  groupId: string | null;
}

type UserLike = { id: string; role?: string | null; workspaceId?: string | null };

export interface EditTimeoutGate {
  /** Wirksame Sperre der Person im Bereich (spaceId null = irgendeine Sperre). */
  activeFor(user: UserLike, spaceId: string | null): Promise<ActiveEditTimeout | null>;
}

let gate: EditTimeoutGate | null = null;

export function setEditTimeoutGate(value: EditTimeoutGate | null) {
  gate = value;
}

export async function editTimeoutFor(
  user: UserLike | null | undefined,
  spaceId: string | null,
): Promise<ActiveEditTimeout | null> {
  if (!gate || !user?.id) return null;
  try {
    return await gate.activeFor(user, spaceId);
  } catch {
    // Im Zweifel nichts sperren (z. B. Tabelle fehlt kurz nach dem Update)
    return null;
  }
}

export async function isEditTimedOut(
  user: UserLike | null | undefined,
  spaceId: string | null,
): Promise<boolean> {
  return !!(await editTimeoutFor(user, spaceId));
}

export async function assertNotEditTimedOut(
  user: UserLike | null | undefined,
  spaceId: string | null,
): Promise<void> {
  if (await isEditTimedOut(user, spaceId)) {
    throw new ForbiddenException(EDIT_TIMEOUT);
  }
}

/** Kommentieren gesperrt? (nur Sperren mit "Kommentare auch sperren") */
export async function assertCanCommentDespiteTimeout(
  user: UserLike | null | undefined,
  spaceId: string | null,
): Promise<void> {
  const t = await editTimeoutFor(user, spaceId);
  if (t?.blockComments) throw new ForbiddenException(EDIT_TIMEOUT);
}
