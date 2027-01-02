// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Spiel-Block ("gameBlock"): ein Mini-Game mit festen Einstellungen auf der Seite. Im Dokument steht nur, welches
 * Spiel es ist. Gespielt wird pro Person, der Spielstand liegt wie bei allen Mini-Games auf dem Server.
 */
import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { lt4FieldDragStop, lt4UnlockBlockDrag } from '../lt4-field-drag';
import { type GameBlockAttributes, gameBlockToPlainLines, normalizeGameBlockId, normalizeGameBots, normalizeGameOptions } from './game-block-utils';

export interface GameBlockNodeOptions {
  HTMLAttributes: Record<string, any>;
  view: any;
  /** Öffentliche Freigabe: ohne Konto lässt sich nicht spielen */
  shared: boolean;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    gameBlock: {
      insertGameBlock: (opts?: Partial<GameBlockAttributes>) => ReturnType;
    };
  }
}

const text = (attr: string, key: string) => ({
  default: '',
  parseHTML: (el: HTMLElement) => el.getAttribute(attr) ?? '',
  renderHTML: (attrs: Record<string, any>) => (attrs[key] ? { [attr]: String(attrs[key]) } : {}),
});

export const GameBlock = Node.create<GameBlockNodeOptions>({
  name: 'gameBlock',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  isolating: true,

  addOptions() {
    return { HTMLAttributes: {}, view: null, shared: false };
  },

  addAttributes() {
    return {
      game: { ...text('data-game', 'game'), parseHTML: (el: HTMLElement) => normalizeGameBlockId(el.getAttribute('data-game')) },
      label: text('data-label', 'label'),
      options: {
        default: {},
        parseHTML: (el: HTMLElement) => normalizeGameOptions(el.getAttribute('data-options')),
        renderHTML: (attrs: Record<string, any>) => {
          const options = normalizeGameOptions(attrs.options);
          return Object.keys(options).length ? { 'data-options': JSON.stringify(options) } : {};
        },
      },
      bots: {
        default: 0,
        parseHTML: (el: HTMLElement) => normalizeGameBots(el.getAttribute('data-bots')),
        renderHTML: (attrs: Record<string, any>) => (normalizeGameBots(attrs.bots) ? { 'data-bots': String(normalizeGameBots(attrs.bots)) } : {}),
      },
      note: text('data-note', 'note'),
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="gameBlock"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      'div',
      mergeAttributes({ 'data-type': 'gameBlock' }, this.options.HTMLAttributes, HTMLAttributes),
      ...gameBlockToPlainLines(node.attrs).map((line, i) => ['p', {}, i ? line : ['strong', {}, line]]),
    ] as any;
  },

  renderText({ node }) {
    return gameBlockToPlainLines(node.attrs).join('\n');
  },

  addNodeView() {
    return ReactNodeViewRenderer(this.options.view, {
      stopEvent: ({ event }) => {
        const target = event.target as HTMLElement | null;
        if (!target) return false;
        const fieldDrag = lt4FieldDragStop(event);
        if (fieldDrag !== null) return fieldDrag;
        // Ein laufendes Spiel gehört ganz sich selbst: Ziehen auf dem Brett darf nicht den Block verschieben
        if (target.closest?.('[data-game-play]')) {
          if (event.type === 'mousedown') lt4UnlockBlockDrag(target);
          return true;
        }
        if (event.type === 'dragstart' || event.type === 'drop') return false;
        return !!target.closest?.('input, textarea, select, button, label, a');
      },
      ignoreMutation: () => true,
    });
  },

  addCommands() {
    return {
      insertGameBlock:
        (opts = {}) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { game: '', label: '', options: {}, bots: 0, note: '', ...opts } }),
    };
  },
});
