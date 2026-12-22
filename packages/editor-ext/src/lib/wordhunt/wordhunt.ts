// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Wort-Detektiv ("wordhunt"): Wörter in einem Text suchen und anklicken.
 * Antworten liegen wie bei den anderen Aufgaben nicht im Dokument, sondern in
 * lt4_cloze_answers (/api/cloze/*). Keine Migration.
 */
import { mergeAttributes, Node } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { ReactNodeViewRenderer } from '@tiptap/react';
import {
  createSciId,
  normalizeSciSaveMode,
  sciBoolAttr,
  sciGroupIdsAttr,
  sciStopEvent,
  sciStrAttr,
  type SciSaveMode,
} from '../science/science-common';
import { wordHuntToPlainLines } from './wordhunt-utils';

export const WORDHUNT_DEFAULT_INSTRUCTION = 'Finde alle Fachwörter im Text und klicke sie an.';

export interface WordHuntAttributes {
  wordHuntId: string | null;
  title: string;
  instruction: string;
  /** Text mit gesuchten Wörtern in eckigen Klammern (siehe wordhunt-utils) */
  text: string;
  /** Lesende sehen, wie viele Wörter gesucht sind */
  showCount: boolean;
  /** Falsch markierte Wörter ziehen einen Punkt ab */
  penalty: boolean;
  /** Nur in Kopien ohne Lösung: Anzahl der gesuchten Wörter */
  hiddenCount: number | null;
  saveMode: SciSaveMode;
  groupIds: string[];
  allowCheck: boolean;
  allowSolution: boolean;
}

export interface WordHuntOptions {
  HTMLAttributes: Record<string, any>;
  view: any;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    wordhunt: {
      insertWordHunt: (opts?: Partial<WordHuntAttributes>) => ReturnType;
    };
  }
  interface Storage {
    wordhunt: { autoOpenId: string | null };
  }
}

export const WordHunt = Node.create<WordHuntOptions, { autoOpenId: string | null }>({
  name: 'wordhunt',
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
      wordHuntId: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute('data-wordhunt-id'),
        renderHTML: (attrs: Record<string, any>) => (attrs.wordHuntId ? { 'data-wordhunt-id': attrs.wordHuntId } : {}),
      },
      title: sciStrAttr('data-title', 'title'),
      instruction: sciStrAttr('data-instruction', 'instruction'),
      text: sciStrAttr('data-text', 'text'),
      showCount: sciBoolAttr('data-show-count', 'showCount', true),
      penalty: sciBoolAttr('data-penalty', 'penalty', true),
      hiddenCount: {
        default: null,
        parseHTML: (el: HTMLElement) => {
          const n = parseInt(el.getAttribute('data-hidden-count') ?? '', 10);
          return Number.isFinite(n) ? n : null;
        },
        renderHTML: (attrs: Record<string, any>) =>
          typeof attrs.hiddenCount === 'number' ? { 'data-hidden-count': String(attrs.hiddenCount) } : {},
      },
      saveMode: {
        default: 'person',
        parseHTML: (el: HTMLElement) => normalizeSciSaveMode(el.getAttribute('data-save-mode')),
        renderHTML: (attrs: Record<string, any>) => ({ 'data-save-mode': normalizeSciSaveMode(attrs.saveMode) }),
      },
      groupIds: sciGroupIdsAttr(),
      allowCheck: sciBoolAttr('data-allow-check', 'allowCheck', true),
      allowSolution: sciBoolAttr('data-allow-solution', 'allowSolution', false),
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="wordhunt"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    // Lesbare Fassung (ohne Lösungen) für HTML-/Markdown-Export und Druck
    const [title, ...lines] = wordHuntToPlainLines(node.attrs);
    return [
      'div',
      mergeAttributes({ 'data-type': 'wordhunt', class: 'lt4-wordhunt' }, this.options.HTMLAttributes, HTMLAttributes),
      ['p', {}, ['strong', {}, title]],
      ...lines.map((l) => ['p', {}, l] as any),
    ];
  },

  renderText({ node }) {
    return wordHuntToPlainLines(node.attrs).join('\n');
  },

  addNodeView() {
    return ReactNodeViewRenderer(this.options.view, {
      stopEvent: sciStopEvent('data-sci-interactive'),
      ignoreMutation: () => true,
    });
  },

  addCommands() {
    return {
      insertWordHunt:
        (opts = {}) =>
        ({ commands }) => {
          const wordHuntId = createSciId();
          this.storage.autoOpenId = wordHuntId;
          return commands.insertContent({
            type: this.name,
            attrs: { instruction: WORDHUNT_DEFAULT_INSTRUCTION, ...opts, wordHuntId },
          });
        },
    };
  },

  addProseMirrorPlugins() {
    const type = this.name;
    return [
      // Jeder Block braucht eine eigene ID (Antworten hängen daran); Kopien
      // bekommen beim Einfügen eine neue.
      new Plugin({
        key: new PluginKey('lt4WordHuntIds'),
        appendTransaction: (transactions, _old, state) => {
          if (!transactions.some((tr) => tr.docChanged)) return null;
          if (transactions.some((tr) => tr.getMeta('y-sync$'))) return null;
          const seen = new Set<string>();
          const tr = state.tr;
          state.doc.descendants((node, pos) => {
            if (node.type.name !== type) return;
            const id = node.attrs.wordHuntId;
            if (!id || seen.has(id)) tr.setNodeMarkup(pos, undefined, { ...node.attrs, wordHuntId: createSciId() });
            else seen.add(id);
          });
          return tr.docChanged ? tr : null;
        },
      }),
    ];
  },
});
