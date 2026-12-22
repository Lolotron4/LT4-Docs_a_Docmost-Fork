// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";

/** Zettel auf der Seite anzeigen (pro Browser) */
export const notesVisibleAtom = atomWithStorage("lt4-notes-visible", true);

/** Von Hand eingeklappte Zettel (pro Browser, bleibt gespeichert) */
export const collapsedNotesAtom = atomWithStorage<string[]>("lt4-notes-collapsed", []);

/** Von Hand geöffnete Zettel, gilt auch bei Platzmangel (nur bis zum Neuladen) */
export const openedNotesAtom = atom<string[]>([]);

/** Zettel, der gerade kurz hervorgehoben wird (Klick in der Leiste) */
export const highlightedNoteAtom = atom("");

const MAX_REMEMBERED = 300;

/** Zettel auf- oder zuklappen und merken. */
export const setNoteOpenAtom = atom(
  null,
  (get, set, { id, open }: { id: string; open: boolean }) => {
    const without = (list: string[]) => list.filter((n) => n !== id);
    const collapsed = without(get(collapsedNotesAtom));
    const opened = without(get(openedNotesAtom));
    set(collapsedNotesAtom, open ? collapsed : [...collapsed, id].slice(-MAX_REMEMBERED));
    set(openedNotesAtom, open ? [...opened, id] : opened);
  },
);
