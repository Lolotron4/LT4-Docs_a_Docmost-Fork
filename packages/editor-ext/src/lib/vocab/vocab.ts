// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Vokabeltrainer-Block ("vocab"): eine Vokabel- oder Fachwörterliste, die man
 * eintippt, auswählt oder als Karteikarte lernt. Die Liste steht im Dokument,
 * der Lernstand pro Person auf dem Server (gleiche Tabelle wie die Lernkarten,
 * deckId = dieser Block) bzw. lokal ohne Anmeldung und in der Client-App.
 */
import { mergeAttributes, Node } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { ReactNodeViewRenderer } from '@tiptap/react';
import {
  createFlashcardDeckId,
  FLASHCARD_DIRECTIONS,
  type FlashcardDirection,
} from '../flashcards/flashcards-utils';
import {
  newVocabEntry,
  normalizeVocabEntries,
  normalizeVocabHardDays,
  normalizeVocabIntervals,
  VOCAB_DEFAULT_HARD_DAYS,
  VOCAB_DEFAULT_INTERVALS,
  VOCAB_ACCENTS,
  VOCAB_KINDS,
  VOCAB_MODES,
  VOCAB_SAVE_MODES,
  vocabToPlainText,
  vocabUsableEntries,
  type VocabAccents,
  type VocabEntry,
  type VocabKind,
  type VocabMode,
  type VocabSaveMode,
} from './vocab-utils';
import { lt4FieldDragStop } from '../lt4-field-drag';

export interface VocabAttributes {
  deckId: string | null;
  title: string;
  instruction: string;
  kind: VocabKind;
  entries: VocabEntry[];
  /** front = Wort zeigen, Bedeutung gesucht; back = umgekehrt; both = beides */
  direction: FlashcardDirection;
  /** erlaubte Abfragearten, die erste ist voreingestellt */
  modes: VocabMode[];
  /** Sprache der Wörter (Seite A) und der Bedeutungen (Seite B), z. B. en-GB */
  langA: string;
  langB: string;
  /** eigene Spaltennamen (leer = aus Sprache bzw. Begriff/Erklärung) */
  labelA: string;
  labelB: string;
  ignoreCase: boolean;
  accents: VocabAccents;
  typos: boolean;
  shuffle: boolean;
  saveMode: VocabSaveMode;
  /** höchstens so viele neue Wörter pro Lernrunde (0 = alle) */
  newPerSession: number;
  /** Karteikasten mit Fächern (Wiederholung nach Lernstand); false = nur üben, Fächer ausgeblendet */
  useBoxes: boolean;
  /** Tage bis zur Wiederholung für Fach 1–5 */
  intervals: number[];
  /** Tage bis zur Wiederholung bei "Unsicher" / fast richtig */
  hardDays: number;
}

export interface VocabOptions {
  HTMLAttributes: Record<string, any>;
  view: any;
}

export type VocabStorage = {
  /** Nach dem Einfügen per Slash-Befehl gleich den Bearbeiten-Dialog öffnen. */
  autoOpenId: string | null;
};

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    vocab: {
      insertVocab: (attrs?: Partial<VocabAttributes>) => ReturnType;
    };
  }
  interface Storage {
    vocab: VocabStorage;
  }
}

const str = (attr: string, key: string, def = '') => ({
  default: def,
  parseHTML: (el: HTMLElement) => el.getAttribute(attr) ?? def,
  renderHTML: (attrs: Record<string, any>) => (attrs[key] ? { [attr]: String(attrs[key]) } : {}),
});

const bool = (attr: string, key: string, def: boolean) => ({
  default: def,
  parseHTML: (el: HTMLElement) => {
    const v = el.getAttribute(attr);
    return v == null ? def : v === 'true';
  },
  renderHTML: (attrs: Record<string, any>) => ({ [attr]: String(!!attrs[key]) }),
});

function oneOf<T extends string>(attr: string, key: string, list: T[], def: T) {
  return {
    default: def,
    parseHTML: (el: HTMLElement) => {
      const v = el.getAttribute(attr) as T;
      return list.includes(v) ? v : def;
    },
    renderHTML: (attrs: Record<string, any>) => ({ [attr]: attrs[key] || def }),
  };
}

export function normalizeVocabModes(value: unknown): VocabMode[] {
  let raw: unknown = value;
  if (typeof raw === 'string') raw = raw.split(',');
  if (!Array.isArray(raw)) return [...VOCAB_MODES];
  const out = raw.filter((m): m is VocabMode => VOCAB_MODES.includes(m as VocabMode));
  return out.length ? [...new Set(out)] : [...VOCAB_MODES];
}

export const Vocab = Node.create<VocabOptions, VocabStorage>({
  name: 'vocab',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  isolating: true,

  addOptions() {
    return { HTMLAttributes: {}, view: null };
  },

  addStorage() {
    return { autoOpenId: null };
  },

  addAttributes() {
    return {
      deckId: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute('data-deck-id'),
        renderHTML: (attrs: Record<string, any>) =>
          attrs.deckId ? { 'data-deck-id': attrs.deckId } : {},
      },
      title: str('data-title', 'title'),
      instruction: str('data-instruction', 'instruction'),
      kind: oneOf('data-kind', 'kind', VOCAB_KINDS, 'language'),
      entries: {
        default: [],
        parseHTML: (el: HTMLElement) => normalizeVocabEntries(el.getAttribute('data-entries') || '[]'),
        renderHTML: (attrs: Record<string, any>) => ({
          'data-entries': JSON.stringify(normalizeVocabEntries(attrs.entries)),
        }),
      },
      direction: oneOf('data-direction', 'direction', FLASHCARD_DIRECTIONS, 'both'),
      modes: {
        default: [...VOCAB_MODES],
        parseHTML: (el: HTMLElement) => normalizeVocabModes(el.getAttribute('data-modes') || ''),
        renderHTML: (attrs: Record<string, any>) => ({
          'data-modes': normalizeVocabModes(attrs.modes).join(','),
        }),
      },
      langA: str('data-lang-a', 'langA', 'en-GB'),
      langB: str('data-lang-b', 'langB', 'de-DE'),
      labelA: str('data-label-a', 'labelA'),
      labelB: str('data-label-b', 'labelB'),
      ignoreCase: bool('data-ignore-case', 'ignoreCase', true),
      accents: oneOf('data-accents', 'accents', VOCAB_ACCENTS, 'almost'),
      typos: bool('data-typos', 'typos', true),
      shuffle: bool('data-shuffle', 'shuffle', true),
      saveMode: oneOf('data-save-mode', 'saveMode', VOCAB_SAVE_MODES, 'person'),
      useBoxes: bool('data-use-boxes', 'useBoxes', true),
      intervals: {
        default: [...VOCAB_DEFAULT_INTERVALS],
        parseHTML: (el: HTMLElement) => normalizeVocabIntervals(el.getAttribute('data-intervals') || ''),
        renderHTML: (attrs: Record<string, any>) => ({
          'data-intervals': normalizeVocabIntervals(attrs.intervals).join(','),
        }),
      },
      hardDays: {
        default: VOCAB_DEFAULT_HARD_DAYS,
        parseHTML: (el: HTMLElement) => normalizeVocabHardDays(el.getAttribute('data-hard-days')),
        renderHTML: (attrs: Record<string, any>) => ({
          'data-hard-days': String(normalizeVocabHardDays(attrs.hardDays)),
        }),
      },
      newPerSession: {
        default: 0,
        parseHTML: (el: HTMLElement) => {
          const n = Number(el.getAttribute('data-new-per-session'));
          return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
        },
        renderHTML: (attrs: Record<string, any>) =>
          attrs.newPerSession > 0 ? { 'data-new-per-session': String(attrs.newPerSession) } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="vocab"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    // Lesbare Fassung für HTML-/Markdown-Export und Druck: Tabelle Wort/Bedeutung.
    const a = node.attrs as VocabAttributes;
    const entries = vocabUsableEntries(normalizeVocabEntries(a.entries));
    const children: any[] = [
      ['p', { class: 'vocab-title' }, ['strong', {}, a.title || (a.kind === 'terms' ? 'Fachwörter' : 'Vokabeln')]],
    ];
    if (a.instruction) children.push(['p', { class: 'vocab-instruction' }, a.instruction]);
    if (entries.length) {
      const hasUnits = entries.some((e) => e.unit);
      children.push([
        'table',
        { class: 'vocab-table' },
        [
          'tbody',
          {},
          [
            'tr',
            {},
            ...(hasUnits ? [['th', {}, 'Lektion']] : []),
            ['th', {}, a.kind === 'terms' ? 'Begriff' : 'Wort'],
            ['th', {}, a.kind === 'terms' ? 'Erklärung' : 'Bedeutung'],
          ],
          ...entries.map((e) => [
            'tr',
            {},
            ...(hasUnits ? [['td', {}, e.unit]] : []),
            ['td', {}, e.term],
            ['td', {}, e.answer],
          ]),
        ],
      ]);
    }
    return [
      'div',
      mergeAttributes(
        { 'data-type': 'vocab', class: 'lt4-vocab' },
        this.options.HTMLAttributes,
        HTMLAttributes,
      ),
      ...children,
    ];
  },

  renderText({ node }) {
    const a = node.attrs as VocabAttributes;
    return vocabToPlainText(a.title, a.instruction, normalizeVocabEntries(a.entries));
  },

  addNodeView() {
    const view = this.options.view;
    return ReactNodeViewRenderer(view, {
      stopEvent: ({ event }) => {
        const target = event.target as HTMLElement | null;
        if (!target) return false;
        const fieldDrag = lt4FieldDragStop(event);
        if (fieldDrag !== null) return fieldDrag;
        if (event.type === 'dragstart' || event.type === 'drop') return false;
        return !!target.closest?.('input, textarea, select, button, label, [data-vocab-interactive]');
      },
      ignoreMutation: () => true,
    });
  },

  addCommands() {
    return {
      insertVocab:
        (attrs = {}) =>
        ({ commands }) => {
          const deckId = createFlashcardDeckId();
          this.storage.autoOpenId = deckId;
          const terms = attrs.kind === 'terms';
          return commands.insertContent({
            type: this.name,
            attrs: {
              instruction: terms
                ? 'Lerne die Fachbegriffe. Wörter, die du noch nicht kannst, kommen öfter dran.'
                : 'Lerne die Vokabeln. Wörter, die du noch nicht kannst, kommen öfter dran.',
              entries: [newVocabEntry(), newVocabEntry()],
              ...(terms
                ? { langA: 'de-DE', langB: 'de-DE', direction: 'back', modes: ['choice', 'cards', 'type'] }
                : {}),
              ...attrs,
              deckId,
            },
          });
        },
    };
  },

  addProseMirrorPlugins() {
    const type = this.name;
    return [
      // Jeder Block braucht eine eigene ID (der Lernstand hängt daran). Beim
      // Kopieren/Einfügen entstehen Doppelte; die bekommen eine neue ID.
      new Plugin({
        key: new PluginKey('lt4VocabIds'),
        appendTransaction: (transactions, _old, state) => {
          if (!transactions.some((tr) => tr.docChanged)) return null;
          if (transactions.some((tr) => tr.getMeta('y-sync$'))) return null;
          const seen = new Set<string>();
          const fixes: { pos: number; attrs: any }[] = [];
          state.doc.descendants((node, pos) => {
            if (node.type.name !== type) return;
            const id = node.attrs.deckId;
            if (!id || seen.has(id)) {
              fixes.push({ pos, attrs: { ...node.attrs, deckId: createFlashcardDeckId() } });
            } else {
              seen.add(id);
            }
          });
          if (!fixes.length) return null;
          const tr = state.tr;
          for (const f of fixes) tr.setNodeMarkup(f.pos, undefined, f.attrs);
          return tr;
        },
      }),
    ];
  },
});
