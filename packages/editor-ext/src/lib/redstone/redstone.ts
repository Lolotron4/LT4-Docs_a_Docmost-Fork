// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Redstone-Simulator-Block ("redstone"): Schaltungen in 2D (Ebenen) und 3D
 * bauen und simulieren. Gespeichert wird nur der Bauplan (Attribut "blocks",
 * siehe redstone-model.ts); die Simulation läuft bei jeder Person im Browser.
 */
import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { createSciId, sciBoolAttr, sciNumAttr, sciStopEvent, sciStrAttr } from '../science/science-common';
import { encodeRsMap, redstoneToPlainText, RS_DEFAULT_SIZE } from './redstone-model';
import { redstoneExample } from './redstone-examples';

export type RedstoneViewMode = '2d' | '3d' | 'split';
export const normalizeRedstoneView = (v: unknown): RedstoneViewMode =>
  v === '2d' || v === '3d' || v === 'split' ? v : 'split';

export interface RedstoneAttributes {
  redstoneId: string | null;
  title: string;
  prompt: string;
  /** Bauplan im Kurzformat (encodeRsMap) */
  blocks: string;
  /** Größe des Bauplatzes: Breite (x), Höhe (Ebenen), Tiefe (z) */
  width: number;
  layers: number;
  depth: number;
  /** Ansicht beim Öffnen */
  view: RedstoneViewMode;
  /** Höhe der Ansicht im Dokument in Pixeln */
  height: number;
  /** Geschwindigkeit (1 = 20 Spielticks je Sekunde) */
  speed: number;
  showPower: boolean;
  /** Lesende dürfen an einer eigenen Kopie weiterbauen */
  allowExplore: boolean;
}

export interface RedstoneOptions {
  HTMLAttributes: Record<string, any>;
  view: any;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    redstone: {
      insertRedstone: (opts?: Partial<RedstoneAttributes> & { example?: string }) => ReturnType;
    };
  }
}

export const Redstone = Node.create<RedstoneOptions>({
  name: 'redstone',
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
      redstoneId: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute('data-redstone-id'),
        renderHTML: (attrs: Record<string, any>) => (attrs.redstoneId ? { 'data-redstone-id': attrs.redstoneId } : {}),
      },
      title: sciStrAttr('data-title', 'title'),
      prompt: sciStrAttr('data-prompt', 'prompt'),
      blocks: sciStrAttr('data-blocks', 'blocks', '1'),
      width: sciNumAttr('data-width', 'width', RS_DEFAULT_SIZE.w),
      layers: sciNumAttr('data-layers', 'layers', RS_DEFAULT_SIZE.h),
      depth: sciNumAttr('data-depth', 'depth', RS_DEFAULT_SIZE.l),
      view: {
        default: 'split',
        parseHTML: (el: HTMLElement) => normalizeRedstoneView(el.getAttribute('data-view')),
        renderHTML: (attrs: Record<string, any>) => ({ 'data-view': normalizeRedstoneView(attrs.view) }),
      },
      height: sciNumAttr('data-height', 'height', 420),
      speed: sciNumAttr('data-speed', 'speed', 1),
      showPower: sciBoolAttr('data-show-power', 'showPower', true),
      allowExplore: sciBoolAttr('data-allow-explore', 'allowExplore', true),
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="redstone"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      'div',
      mergeAttributes({ 'data-type': 'redstone', class: 'lt4-redstone' }, this.options.HTMLAttributes, HTMLAttributes),
      ['p', {}, redstoneToPlainText(node.attrs as any)],
    ];
  },

  renderText({ node }) {
    return redstoneToPlainText(node.attrs as any);
  },

  addNodeView() {
    return ReactNodeViewRenderer(this.options.view, {
      stopEvent: sciStopEvent('data-redstone-interactive'),
      ignoreMutation: () => true,
    });
  },

  addCommands() {
    return {
      insertRedstone:
        (opts = {}) =>
        ({ commands }) => {
          const { example, ...rest } = opts;
          const ex = redstoneExample(example || 'lamp');
          const size = ex?.size ?? RS_DEFAULT_SIZE;
          return commands.insertContent({
            type: this.name,
            attrs: {
              title: ex?.title ?? '',
              prompt: ex?.prompt ?? '',
              blocks: ex ? encodeRsMap(ex.blocks) : '1',
              width: Math.max(size.w, RS_DEFAULT_SIZE.w),
              layers: Math.max(size.h, RS_DEFAULT_SIZE.h),
              depth: Math.max(size.l, RS_DEFAULT_SIZE.l),
              ...rest,
              redstoneId: createSciId(),
            },
          });
        },
    };
  },
});
