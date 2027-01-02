// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Steckbrief-Block ("factSheet"): Karten nebeneinander mit Bezeichnung/Wert,
 * z. B. PC-Setup, Server-Hardware oder Personen. Alles steht in den Attributen.
 * Das HTML enthält die Karten zusätzlich als Listen, damit Export, Druck in der
 * Client-App und Suche sie ohne die React-Ansicht zeigen.
 */
import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { lt4FieldDragStop } from '../lt4-field-drag';
import {
  createFactId,
  factRowHref,
  factSheetToPlainText,
  normalizeFactBaseline,
  normalizeFactCards,
  normalizeFactColumns,
  normalizeFactSections,
  readFactContent,
  viewFactSections,
  type FactBaseline,
  type FactCard,
  type FactRowView,
  type FactSection,
  type FactSectionView,
} from './fact-sheet-utils';

export interface FactSheetAttributes {
  blockId: string | null;
  title: string;
  /** "Stand", freier Text wie 07/2026 */
  asOf: string;
  /** Karten pro Reihe, 0 = automatisch */
  columns: number;
  cards: FactCard[];
  baseline: FactBaseline | null;
  /** Erst ab zwei Abschnitten gefüllt; title, asOf und columns sind immer die des ersten */
  sections: FactSection[];
}

export interface FactSheetOptions {
  HTMLAttributes: Record<string, any>;
  view: any;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    factSheet: {
      insertFactSheet: (opts?: Partial<FactSheetAttributes>) => ReturnType;
    };
  }
}

const str = (attr: string, key: string) => ({
  default: '',
  parseHTML: (el: HTMLElement) => el.getAttribute(attr) ?? '',
  renderHTML: (attrs: Record<string, any>) => (attrs[key] ? { [attr]: String(attrs[key]) } : {}),
});

const parseJson = (v: string | null): unknown => {
  try {
    return JSON.parse(v || 'null');
  } catch {
    return null;
  }
};

function rowSpec({ row, change, oldLabel, oldValue }: FactRowView): any[] {
  if (change === 'removed') return ['li', {}, ['s', {}, row.label ? `${row.label}: ${row.value}` : row.value]];
  const href = factRowHref(row);
  const out: any[] = ['li', {}];
  if (row.label) out.push(['strong', {}, `${row.label}:`], ' ');
  if (oldLabel || oldValue) out.push(['s', {}, oldValue || oldLabel], ' → ');
  out.push(href ? ['a', { href, target: '_blank', rel: 'noopener noreferrer' }, row.value] : row.value);
  return out;
}

function sectionSpec({ section, cards }: FactSectionView): any[] {
  const { title, asOf } = section;
  const head = [title && ['strong', {}, title], asOf && `${title ? ' – ' : ''}Stand ${asOf}`].filter(Boolean);
  const specs = cards.map((c) => {
    const out: any[] = ['div', { class: 'lt4-fact-card' }];
    if (c.card.title) out.push(['p', {}, [c.change === 'removed' ? 's' : 'strong', {}, c.card.title]]);
    let list: any[] | null = null;
    for (const r of c.rows) {
      if (r.row.kind === 'heading') {
        list = null;
        out.push(['p', {}, [r.change === 'removed' ? 's' : 'strong', {}, r.row.label]]);
        continue;
      }
      if (!list) out.push((list = ['ul', {}]));
      list.push(rowSpec(r));
    }
    return out;
  });
  return [
    'div',
    { class: 'lt4-fact-section' },
    ...(head.length ? [['p', {}, ...head]] : []),
    ['div', { class: 'lt4-fact-cards' }, ...specs],
  ];
}

export const FactSheet = Node.create<FactSheetOptions>({
  name: 'factSheet',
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
      blockId: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute('data-block-id'),
        renderHTML: (attrs: Record<string, any>) => (attrs.blockId ? { 'data-block-id': attrs.blockId } : {}),
      },
      title: str('data-title', 'title'),
      asOf: str('data-as-of', 'asOf'),
      columns: {
        default: 0,
        parseHTML: (el: HTMLElement) => normalizeFactColumns(el.getAttribute('data-columns')),
        renderHTML: (attrs: Record<string, any>) =>
          attrs.columns ? { 'data-columns': String(normalizeFactColumns(attrs.columns)) } : {},
      },
      cards: {
        default: [],
        parseHTML: (el: HTMLElement) => normalizeFactCards(parseJson(el.getAttribute('data-cards'))),
        renderHTML: (attrs: Record<string, any>) => ({
          'data-cards': JSON.stringify(normalizeFactCards(attrs.cards)),
        }),
      },
      sections: {
        default: [],
        parseHTML: (el: HTMLElement) => normalizeFactSections(parseJson(el.getAttribute('data-sections'))),
        renderHTML: (attrs: Record<string, any>) => {
          const sections = normalizeFactSections(attrs.sections);
          return sections.length ? { 'data-sections': JSON.stringify(sections) } : {};
        },
      },
      baseline: {
        default: null,
        parseHTML: (el: HTMLElement) => normalizeFactBaseline(parseJson(el.getAttribute('data-baseline'))),
        renderHTML: (attrs: Record<string, any>) => {
          const baseline = normalizeFactBaseline(attrs.baseline);
          return baseline ? { 'data-baseline': JSON.stringify(baseline) } : {};
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="factSheet"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const rows = viewFactSections(readFactContent(node.attrs));
    return [
      'div',
      mergeAttributes(
        { 'data-type': 'factSheet', class: 'lt4-fact-sheet' },
        this.options.HTMLAttributes,
        HTMLAttributes,
      ),
      ...rows.map((row) => ['div', { class: 'lt4-fact-row' }, ...row.map(sectionSpec)]),
    ] as any;
  },

  renderText({ node }) {
    return factSheetToPlainText(readFactContent(node.attrs));
  },

  addNodeView() {
    return ReactNodeViewRenderer(this.options.view, {
      stopEvent: ({ event }) => {
        const target = event.target as HTMLElement | null;
        if (!target) return false;
        const fieldDrag = lt4FieldDragStop(event);
        if (fieldDrag !== null) return fieldDrag;
        if (event.type === 'dragstart' || event.type === 'drop') return false;
        return !!target.closest?.('input, textarea, select, button, label, a, [data-fact-interactive]');
      },
      ignoreMutation: () => true,
    });
  },

  addCommands() {
    return {
      insertFactSheet:
        (opts = {}) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: { title: '', asOf: '', columns: 0, cards: [], baseline: null, sections: [], ...opts, blockId: createFactId() },
          }),
    };
  },
});
