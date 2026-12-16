// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { atom, PrimitiveAtom } from "jotai";

/** Ist das Freunde-Menü offen? */
export const friendsDrawerAtom: PrimitiveAtom<boolean> = atom(false);

/** Person, deren Chat gerade offen ist (null = Liste). */
export interface ActiveChat {
  conversationId: string;
  kind: "direct" | "group";
  name: string | null;
  avatarUrl: string | null;
  /** bei Einzelchats: die andere Person */
  otherUserId: string | null;
}
export const activeChatAtom: PrimitiveAtom<ActiveChat | null> = atom<ActiveChat | null>(
  null,
) as PrimitiveAtom<ActiveChat | null>;
