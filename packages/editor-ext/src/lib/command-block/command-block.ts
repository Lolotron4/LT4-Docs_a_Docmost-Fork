// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Befehlsblock-Editor ("commandBlock"): Minecraft-Befehle mit Farben,
 * Autovervollständigung und Prüfung bearbeiten, als Kette von Befehlsblöcken.
 * Alles steht in den Attributen; geprüft wird im Browser
 * (apps/client/src/lt4/command-block). Im HTML stehen die Befehle zusätzlich
 * als <pre>, damit Export und Suche sie sehen.
 */
import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { lt4FieldDragStop } from '../lt4-field-drag';
import {
  createMcEntry,
  createMcEntryId,
  mcCommandLines,
  mcCommandsToPlainText,
  normalizeMcEntries,
  normalizeMcVersion,
  type McCommandEntry,
  type McCommandVersion,
} from './command-block-utils';

export interface CommandBlockAttributes {
  blockId: string | null;
  title: string;
  version: McCommandVersion;
  entries: McCommandEntry[];
}

export interface CommandBlockOptions {
  HTMLAttributes: Record<string, any>;
  view: any;
}

export type CommandBlockStorage = {
  /** Nach dem Einfügen gleich ins erste Befehlsfeld springen */
  autoFocusId: string | null;
};

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    commandBlock: {
      insertCommandBlock: (opts?: Partial<CommandBlockAttributes>) => ReturnType;
    };
  }
  interface Storage {
    commandBlock: CommandBlockStorage;
  }
}

export const CommandBlock = Node.create<CommandBlockOptions, CommandBlockStorage>({
  name: 'commandBlock',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  isolating: true,

  addOptions() {
    return { HTMLAttributes: {}, view: null };
  },

  addStorage() {
    return { autoFocusId: null };
  },

  addAttributes() {
    return {
      blockId: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute('data-block-id'),
        renderHTML: (attrs: Record<string, any>) => (attrs.blockId ? { 'data-block-id': attrs.blockId } : {}),
      },
      title: {
        default: '',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-title') ?? '',
        renderHTML: (attrs: Record<string, any>) => (attrs.title ? { 'data-title': String(attrs.title) } : {}),
      },
      version: {
        default: normalizeMcVersion(null),
        parseHTML: (el: HTMLElement) => normalizeMcVersion(el.getAttribute('data-version')),
        renderHTML: (attrs: Record<string, any>) => ({ 'data-version': normalizeMcVersion(attrs.version) }),
      },
      entries: {
        default: [],
        parseHTML: (el: HTMLElement) => {
          try {
            return normalizeMcEntries(JSON.parse(el.getAttribute('data-entries') || '[]'));
          } catch {
            return [];
          }
        },
        renderHTML: (attrs: Record<string, any>) => ({
          'data-entries': JSON.stringify(normalizeMcEntries(attrs.entries)),
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="commandBlock"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const lines = mcCommandLines(normalizeMcEntries(node.attrs.entries));
    return [
      'div',
      mergeAttributes(
        { 'data-type': 'commandBlock', class: 'lt4-command-block' },
        this.options.HTMLAttributes,
        HTMLAttributes,
      ),
      ['pre', {}, ['code', {}, lines.map((l) => `# ${l.label}\n${l.command}`).join('\n')]],
    ];
  },

  renderText({ node }) {
    return mcCommandsToPlainText(String(node.attrs.title ?? ''), normalizeMcEntries(node.attrs.entries));
  },

  addNodeView() {
    return ReactNodeViewRenderer(this.options.view, {
      stopEvent: ({ event }) => {
        const target = event.target as HTMLElement | null;
        if (!target) return false;
        const fieldDrag = lt4FieldDragStop(event);
        if (fieldDrag !== null) return fieldDrag;
        if (event.type === 'dragstart' || event.type === 'drop') return false;
        return !!target.closest?.('input, textarea, select, button, label, [data-mc-interactive]');
      },
      ignoreMutation: () => true,
    });
  },

  addCommands() {
    return {
      insertCommandBlock:
        (opts = {}) =>
        ({ commands }) => {
          const blockId = createMcEntryId();
          this.storage.autoFocusId = blockId;
          return commands.insertContent({
            type: this.name,
            attrs: { title: '', version: normalizeMcVersion(null), entries: [createMcEntry()], ...opts, blockId },
          });
        },
    };
  },
});
