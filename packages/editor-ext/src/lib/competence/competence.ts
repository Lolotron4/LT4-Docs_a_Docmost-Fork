// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Kompetenzraster & Selbsteinschätzung ("competence"): Kompetenzen mit
 * Stufen, in denen sich Lernende selbst einschätzen. Lehrkräfte sehen die
 * Auswertung und geben eine eigene Einschätzung dazu. Im Dokument steht nur
 * das Raster, die Einschätzungen liegen auf dem Server.
 */
import { mergeAttributes, Node } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { ReactNodeViewRenderer } from '@tiptap/react';
import {
  COMPETENCE_PRESETS,
  type CompetencePresetId,
  competenceAreas,
  competenceLevelsFromNames,
  competenceToPlainText,
  createCompetenceId,
  normalizeCompetenceAttrs,
} from './competence-utils';
import { lt4FieldDragStop } from '../lt4-field-drag';

export interface CompetenceOptions {
  HTMLAttributes: Record<string, any>;
  view: any;
}

export type CompetenceStorage = {
  /** Nach dem Einfügen per Slash-Befehl gleich den Dialog öffnen. */
  autoOpenId: string | null;
};

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    competence: {
      insertCompetence: (opts?: { title?: string; preset?: CompetencePresetId }) => ReturnType;
    };
  }
  interface Storage {
    competence: CompetenceStorage;
  }
}

const json = (attr: string, key: string) => ({
  default: [],
  parseHTML: (el: HTMLElement) => {
    try {
      return JSON.parse(el.getAttribute(attr) || '[]');
    } catch {
      return [];
    }
  },
  renderHTML: (attrs: Record<string, any>) =>
    Array.isArray(attrs[key]) && attrs[key].length ? { [attr]: JSON.stringify(attrs[key]) } : {},
});

const text = (attr: string, key: string, def = '') => ({
  default: def,
  parseHTML: (el: HTMLElement) => el.getAttribute(attr) ?? def,
  renderHTML: (attrs: Record<string, any>) => (attrs[key] ? { [attr]: String(attrs[key]) } : {}),
});

export const Competence = Node.create<CompetenceOptions, CompetenceStorage>({
  name: 'competence',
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
      competenceId: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute('data-competence-id'),
        renderHTML: (attrs: Record<string, any>) =>
          attrs.competenceId ? { 'data-competence-id': attrs.competenceId } : {},
      },
      title: text('data-title', 'title'),
      description: text('data-description', 'description'),
      levels: json('data-levels', 'levels'),
      rows: json('data-rows', 'rows'),
      allowComment: {
        default: true,
        parseHTML: (el: HTMLElement) => el.getAttribute('data-allow-comment') !== 'false',
        renderHTML: (attrs: Record<string, any>) => ({
          'data-allow-comment': String(attrs.allowComment !== false),
        }),
      },
      teacherVisibility: text('data-teacher-visibility', 'teacherVisibility', 'afterSelf'),
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="competence"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    // Lesbare Fassung (ohne Einschätzungen) für HTML-/Markdown-Export und Druck.
    const a = normalizeCompetenceAttrs(node.attrs);
    const td = { style: 'border:1px solid #999;padding:4px 8px;vertical-align:top' };
    const rows: any[] = [];
    for (const g of competenceAreas(a.rows)) {
      if (g.area) {
        rows.push([
          'tr',
          {},
          ['td', { ...td, colspan: String(a.levels.length + 1) }, ['strong', {}, g.area]],
        ]);
      }
      for (const r of g.rows) {
        rows.push([
          'tr',
          {},
          ['td', td, r.text || ' '],
          ...a.levels.map((l) => ['td', td, r.cells[l.id] ? `☐ ${r.cells[l.id]}` : '☐']),
        ]);
      }
    }
    const children: any[] = [['p', {}, ['strong', {}, a.title || 'Kompetenzraster']]];
    if (a.description.trim()) children.push(['p', {}, a.description]);
    children.push([
      'table',
      { style: 'border-collapse:collapse' },
      [
        'tbody',
        {},
        ['tr', {}, ['th', td, 'Kompetenz'], ...a.levels.map((l) => ['th', td, l.name])],
        ...rows,
      ],
    ]);
    return [
      'div',
      mergeAttributes(
        { 'data-type': 'competence', class: 'lt4-competence' },
        this.options.HTMLAttributes,
        HTMLAttributes,
      ),
      ...children,
    ];
  },

  renderText({ node }) {
    return competenceToPlainText(normalizeCompetenceAttrs(node.attrs));
  },

  addNodeView() {
    return ReactNodeViewRenderer(this.options.view, {
      stopEvent: ({ event }) => {
        const target = event.target as HTMLElement | null;
        if (!target) return false;
        const fieldDrag = lt4FieldDragStop(event);
        if (fieldDrag !== null) return fieldDrag;
        if (event.type === 'dragstart' || event.type === 'drop') return false;
        return !!target.closest?.(
          'input, textarea, select, button, label, a, [data-competence-interactive]',
        );
      },
      ignoreMutation: () => true,
    });
  },

  addCommands() {
    return {
      insertCompetence:
        (opts = {}) =>
        ({ commands }) => {
          const competenceId = createCompetenceId();
          this.storage.autoOpenId = competenceId;
          return commands.insertContent({
            type: this.name,
            attrs: {
              competenceId,
              title: opts.title ?? '',
              levels: competenceLevelsFromNames(COMPETENCE_PRESETS[opts.preset ?? 'grid3']),
              rows: [],
            },
          });
        },
    };
  },

  addProseMirrorPlugins() {
    const type = this.name;
    return [
      // Jeder Block braucht eine eigene ID (Einschätzungen hängen daran). Beim
      // Kopieren/Einfügen entstehen Doppelte; die bekommen eine neue ID.
      new Plugin({
        key: new PluginKey('lt4CompetenceIds'),
        appendTransaction: (transactions, _old, state) => {
          if (!transactions.some((tr) => tr.docChanged)) return null;
          if (transactions.some((tr) => tr.getMeta('y-sync$'))) return null;
          const seen = new Set<string>();
          const fixes: { pos: number; attrs: any }[] = [];
          state.doc.descendants((node, pos) => {
            if (node.type.name !== type) return;
            const id = node.attrs.competenceId;
            if (!id || seen.has(id)) {
              fixes.push({ pos, attrs: { ...node.attrs, competenceId: createCompetenceId() } });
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
