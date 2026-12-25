// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Notenblock-Musik ("noteblock"): Musik mit den Instrumenten der
 * Minecraft-Notenblöcke komponieren und abspielen. Das ganze Stück steht in
 * den Attributen (kompakter Text, siehe encodeNbNotes), darum laufen Export,
 * Freigaben, Verlauf und Client-App ohne Sonderweg. Klänge und Grafiken
 * erzeugt der Block selbst, es sind keine Dateien aus dem Spiel enthalten.
 */
import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { lt4FieldDragStop } from '../lt4-field-drag';
import {
  clampNbBar,
  clampNbTempo,
  decodeNbNotes,
  encodeNbNotes,
  NB_DEFAULT_BAR,
  NB_DEFAULT_TEMPO,
  normalizeNbVolumes,
  noteblockToPlainText,
  type NbVolumes,
} from './noteblock-utils';

export interface NoteblockAttributes {
  title: string;
  author: string;
  /** Schritte pro Sekunde */
  tempo: number;
  /** Schritte pro Takt */
  bar: number;
  loop: boolean;
  /** Noten im Format von encodeNbNotes */
  notes: string;
  volumes: NbVolumes;
}

export interface NoteblockOptions {
  HTMLAttributes: Record<string, any>;
  view: any;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    noteblock: {
      insertNoteblock: (attrs?: Partial<NoteblockAttributes>) => ReturnType;
    };
  }
}

const text = (attr: string, key: string) => ({
  default: '',
  parseHTML: (el: HTMLElement) => (el.getAttribute(attr) ?? '').slice(0, 200),
  renderHTML: (attrs: Record<string, any>) => (attrs[key] ? { [attr]: String(attrs[key]) } : {}),
});

export const Noteblock = Node.create<NoteblockOptions>({
  name: 'noteblock',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  isolating: true,

  addOptions() {
    return { HTMLAttributes: {}, view: null };
  },

  addAttributes() {
    return {
      title: text('data-title', 'title'),
      author: text('data-author', 'author'),
      tempo: {
        default: NB_DEFAULT_TEMPO,
        parseHTML: (el: HTMLElement) => clampNbTempo(el.getAttribute('data-tempo')),
        renderHTML: (attrs: Record<string, any>) => ({ 'data-tempo': String(clampNbTempo(attrs.tempo)) }),
      },
      bar: {
        default: NB_DEFAULT_BAR,
        parseHTML: (el: HTMLElement) => clampNbBar(el.getAttribute('data-bar')),
        renderHTML: (attrs: Record<string, any>) => ({ 'data-bar': String(clampNbBar(attrs.bar)) }),
      },
      loop: {
        default: false,
        parseHTML: (el: HTMLElement) => el.getAttribute('data-loop') === 'true',
        renderHTML: (attrs: Record<string, any>) => (attrs.loop ? { 'data-loop': 'true' } : {}),
      },
      notes: {
        default: '',
        parseHTML: (el: HTMLElement) => encodeNbNotes(decodeNbNotes(el.getAttribute('data-notes'))),
        renderHTML: (attrs: Record<string, any>) => (attrs.notes ? { 'data-notes': String(attrs.notes) } : {}),
      },
      volumes: {
        default: {},
        parseHTML: (el: HTMLElement) => {
          try {
            return normalizeNbVolumes(JSON.parse(el.getAttribute('data-volumes') || '{}'));
          } catch {
            return {};
          }
        },
        renderHTML: (attrs: Record<string, any>) => {
          const v = normalizeNbVolumes(attrs.volumes);
          return Object.keys(v).length ? { 'data-volumes': JSON.stringify(v) } : {};
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="noteblock"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      'div',
      mergeAttributes({ 'data-type': 'noteblock', class: 'lt4-noteblock' }, this.options.HTMLAttributes, HTMLAttributes),
      ['p', {}, noteblockToPlainText(node.attrs as any)],
    ];
  },

  renderText({ node }) {
    return noteblockToPlainText(node.attrs as any);
  },

  addNodeView() {
    return ReactNodeViewRenderer(this.options.view, {
      stopEvent: ({ event }) => {
        const target = event.target as HTMLElement | null;
        if (!target) return false;
        const fieldDrag = lt4FieldDragStop(event);
        if (fieldDrag !== null) return fieldDrag;
        const inside = !!target.closest?.('input, textarea, select, button, label, [data-noteblock-interactive]');
        // Zeichnen im Raster darf nicht als Verschieben des Blocks zählen
        if (event.type === 'dragstart' && target.closest?.('[data-noteblock-interactive]')) {
          event.preventDefault();
          return true;
        }
        if (event.type === 'dragstart' || event.type === 'drop') return false;
        return inside;
      },
      ignoreMutation: () => true,
    });
  },

  addCommands() {
    return {
      insertNoteblock:
        (attrs = {}) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs }),
    };
  },
});
