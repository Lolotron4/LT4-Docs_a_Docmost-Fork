// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Stream-Player-Block ("streamPlayer"): zeigt einen Livestream (Twitch, YouTube,
 * Odysee oder direkte Adresse) und, solange er offline ist, ein festes Video, ein
 * zufälliges Video eines Kanals oder eine Nachricht. Gespeichert werden nur
 * Adressen und Einstellungen. Ein hochgeladenes Ersatzvideo steht in
 * `attachmentId`/`src`, damit Freigaben, Kopien und Export es wie jeden Anhang behandeln.
 */
import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import {
  type StreamFallback,
  createStreamBlockId,
  normalizeStreamFallback,
  normalizeStreamRefresh,
  parseStreamRef,
  streamPageUrl,
  streamPlayerToPlainText,
} from './stream-player-utils';
import { lt4FieldDragStop } from '../lt4-field-drag';

export interface StreamPlayerAttributes {
  blockId: string | null;
  title: string;
  /** Adresse des Kanals, Streams oder der HLS-Liste */
  source: string;
  fallback: StreamFallback;
  /** Ersatz "video": Adresse, wenn keine Datei hochgeladen ist */
  videoUrl: string;
  /** Ersatz "video": hochgeladene Datei */
  src: string;
  attachmentId: string | null;
  fileName: string;
  /** Ersatz "random": Adresse des Kanals, leer = Kanal des Streams */
  channelUrl: string;
  /** Offline-Nachricht (auch, wenn das Ersatzvideo nicht geht), leer = Standardtext */
  offlineTitle: string;
  message: string;
  /** Links unter der Nachricht, eine Zeile je Link */
  links: string;
  autoplay: boolean;
  muted: boolean;
  /** Ersatzvideo von vorn beginnen */
  loop: boolean;
  /** Mitten im Ersatzvideo zum Stream wechseln, sobald er startet */
  autoSwitch: boolean;
  refreshSec: number;
}

export interface StreamPlayerOptions {
  HTMLAttributes: Record<string, any>;
  view: any;
  /** Nur öffentliche Freigaben: Seite, über die der Server die Adressen liest */
  sharePageId: string | null;
  /** Öffentliche Seite ohne Freigabelink: keine Server-Abfragen */
  noLookup: boolean;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    streamPlayer: {
      insertStreamPlayer: (opts?: Partial<StreamPlayerAttributes>) => ReturnType;
    };
  }
  interface Storage {
    streamPlayer: { autoOpenId: string | null };
  }
}

const text = (attr: string, key: string, clean: (v: string) => string = (v) => v) => ({
  default: '',
  parseHTML: (el: HTMLElement) => clean(el.getAttribute(attr) ?? ''),
  renderHTML: (attrs: Record<string, any>) => (attrs[key] ? { [attr]: String(attrs[key]) } : {}),
});

const bool = (attr: string, key: string, def: boolean) => ({
  default: def,
  parseHTML: (el: HTMLElement) => {
    const v = el.getAttribute(attr);
    return v === null ? def : v === 'true';
  },
  renderHTML: (attrs: Record<string, any>) => ({ [attr]: String(attrs[key] ?? def) }),
});

const webOnly = (v: string) => (parseStreamRef(v) ? v : '');
const fileOnly = (v: string) => (/^(\/api\/files\/|\/files\/|local-attachment\/)/i.test(v) ? v : '');

export const StreamPlayer = Node.create<StreamPlayerOptions, { autoOpenId: string | null }>({
  name: 'streamPlayer',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  isolating: true,

  addOptions() {
    return { HTMLAttributes: {}, view: null, sharePageId: null, noLookup: false };
  },

  addStorage() {
    return { autoOpenId: null };
  },

  addAttributes() {
    return {
      blockId: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute('data-block-id'),
        renderHTML: (attrs: Record<string, any>) => (attrs.blockId ? { 'data-block-id': attrs.blockId } : {}),
      },
      title: text('data-title', 'title'),
      source: text('data-source', 'source', webOnly),
      fallback: {
        default: 'message',
        parseHTML: (el: HTMLElement) => normalizeStreamFallback(el.getAttribute('data-fallback')),
        renderHTML: (attrs: Record<string, any>) => ({ 'data-fallback': normalizeStreamFallback(attrs.fallback) }),
      },
      videoUrl: text('data-video-url', 'videoUrl', webOnly),
      src: text('data-src', 'src', fileOnly),
      attachmentId: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute('data-attachment-id') || null,
        renderHTML: (attrs: Record<string, any>) =>
          attrs.attachmentId ? { 'data-attachment-id': String(attrs.attachmentId) } : {},
      },
      fileName: text('data-file-name', 'fileName'),
      channelUrl: text('data-channel-url', 'channelUrl', webOnly),
      offlineTitle: text('data-offline-title', 'offlineTitle'),
      message: text('data-message', 'message'),
      links: text('data-links', 'links'),
      autoplay: bool('data-autoplay', 'autoplay', true),
      muted: bool('data-muted', 'muted', true),
      loop: bool('data-loop', 'loop', true),
      autoSwitch: bool('data-auto-switch', 'autoSwitch', true),
      refreshSec: {
        default: 60,
        parseHTML: (el: HTMLElement) => {
          const v = el.getAttribute('data-refresh');
          return v === null ? 60 : normalizeStreamRefresh(v);
        },
        renderHTML: (attrs: Record<string, any>) => ({ 'data-refresh': String(normalizeStreamRefresh(attrs.refreshSec)) }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="streamPlayer"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const ref = parseStreamRef(node.attrs.source);
    const label = streamPlayerToPlainText(node.attrs);
    return [
      'div',
      mergeAttributes({ 'data-type': 'streamPlayer', class: 'lt4-stream-player' }, this.options.HTMLAttributes, HTMLAttributes),
      ['p', {}, ref ? ['a', { href: streamPageUrl(ref) }, label] : label],
    ];
  },

  renderText({ node }) {
    return streamPlayerToPlainText(node.attrs);
  },

  addNodeView() {
    return ReactNodeViewRenderer(this.options.view, {
      stopEvent: ({ event }) => {
        const target = event.target as HTMLElement | null;
        if (!target) return false;
        const fieldDrag = lt4FieldDragStop(event);
        if (fieldDrag !== null) return fieldDrag;
        if (event.type === 'dragstart' || event.type === 'drop') return false;
        return !!target.closest?.('input, textarea, select, button, label, a, video, [data-stream-interactive]');
      },
      ignoreMutation: () => true,
    });
  },

  addCommands() {
    return {
      insertStreamPlayer:
        (opts = {}) =>
        ({ commands }) => {
          const blockId = createStreamBlockId();
          this.storage.autoOpenId = blockId;
          return commands.insertContent({ type: this.name, attrs: { ...opts, blockId } });
        },
    };
  },
});
