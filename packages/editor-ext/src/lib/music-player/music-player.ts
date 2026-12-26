// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Musik-Player-Block ("musicPlayer") mit einer Wiedergabeliste aus Titeln
 * ("musicTrack"). Jeder Titel ist ein eigener Knoten mit `attachmentId`/`src`,
 * damit der Server ihn wie jeden anderen Anhang behandelt: Freigaben bekommen
 * öffentliche Links, Kopieren/Export/Vorlagen nehmen die Dateien mit, und ein
 * externer Speicher funktioniert über die normale Anhang-Schnittstelle.
 * Web-Streams sind Titel ohne Anhang mit einer http(s)-Adresse.
 */
import { mergeAttributes, Node, type Editor } from '@tiptap/core';
import { Fragment } from '@tiptap/pm/model';
import { ReactNodeViewRenderer } from '@tiptap/react';
import {
  createMusicId,
  musicPlayerToPlainText,
  normalizeMusicCover,
  normalizeMusicPlaylists,
  normalizeMusicTrack,
  pruneMusicCovers,
  type MusicCover,
  type MusicPlayerSettings,
  type MusicPlaylist,
  type MusicRepeat,
  type MusicTrack,
  MUSIC_MAX_TRACKS,
} from './music-player-utils';
import { lt4FieldDragStop } from '../lt4-field-drag';

export interface MusicPlayerOptions {
  HTMLAttributes: Record<string, any>;
  view: any;
  /** Öffentliche Freigabe: nur abspielen, keine Server-Abfragen */
  shared: boolean;
}

export type MusicPlayerStorage = {
  /** Nach dem Einfügen per Slash-Befehl gleich "Titel hinzufügen" öffnen. */
  autoOpenId: string | null;
  /** Gewünschter Startdialog: Dateien hochladen oder Stream eintragen. */
  autoOpenMode: 'files' | 'stream' | null;
};

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    musicPlayer: {
      insertMusicPlayer: (opts?: Partial<MusicPlayerSettings> & { open?: 'files' | 'stream' }) => ReturnType;
    };
  }
  interface Storage {
    musicPlayer: MusicPlayerStorage;
  }
}

const str = (attr: string, key: string, def = '') => ({
  default: def,
  parseHTML: (el: HTMLElement) => el.getAttribute(attr) ?? def,
  renderHTML: (attrs: Record<string, any>) =>
    attrs[key] !== undefined && attrs[key] !== null && attrs[key] !== '' ? { [attr]: String(attrs[key]) } : {},
});

const num = (attr: string, key: string) => ({
  default: 0,
  parseHTML: (el: HTMLElement) => {
    const v = Number(el.getAttribute(attr));
    return Number.isFinite(v) && v > 0 ? v : 0;
  },
  renderHTML: (attrs: Record<string, any>) => (Number(attrs[key]) > 0 ? { [attr]: String(Number(attrs[key])) } : {}),
});

const bool = (attr: string, key: string, def: boolean) => ({
  default: def,
  parseHTML: (el: HTMLElement) => {
    const v = el.getAttribute(attr);
    return v === null ? def : v === 'true';
  },
  renderHTML: (attrs: Record<string, any>) => ({ [attr]: String(attrs[key] ?? def) }),
});

/** `src` + `attachmentId`, wie sie der Server bei jedem Anhang-Knoten erwartet. */
const fileAttributes = () => ({
  src: {
    default: '',
    parseHTML: (el: HTMLElement) => {
      const v = el.getAttribute('data-src') || '';
      // nur eigene Dateien oder http(s)-Streams, nie javascript: o. ä.
      return /^(\/api\/files\/|\/files\/|https?:\/\/|local-attachment\/)/i.test(v) ? v : '';
    },
    renderHTML: (attrs: Record<string, any>) => (attrs.src ? { 'data-src': String(attrs.src) } : {}),
  },
  attachmentId: {
    default: null,
    parseHTML: (el: HTMLElement) => el.getAttribute('data-attachment-id') || null,
    renderHTML: (attrs: Record<string, any>) =>
      attrs.attachmentId ? { 'data-attachment-id': String(attrs.attachmentId) } : {},
  },
});

/** Ein Titel der Wiedergabeliste (nur innerhalb von "musicPlayer"). */
export const MusicTrackNode = Node.create({
  name: 'musicTrack',
  atom: true,
  selectable: false,
  draggable: false,

  addAttributes() {
    return {
      trackId: str('data-track-id', 'trackId'),
      kind: {
        default: 'file',
        parseHTML: (el: HTMLElement) => (el.getAttribute('data-kind') === 'stream' ? 'stream' : 'file'),
        renderHTML: (attrs: Record<string, any>) => ({ 'data-kind': attrs.kind === 'stream' ? 'stream' : 'file' }),
      },
      ...fileAttributes(),
      name: str('data-name', 'name'),
      artist: str('data-artist', 'artist'),
      fileName: str('data-file-name', 'fileName'),
      mime: str('data-mime', 'mime'),
      size: num('data-size', 'size'),
      durationSec: num('data-duration', 'durationSec'),
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="musicTrack"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const t = normalizeMusicTrack(node.attrs as MusicTrack);
    const label = t.artist ? `${t.artist} – ${t.name || t.fileName}` : t.name || t.fileName || 'Titel';
    return [
      'div',
      mergeAttributes({ 'data-type': 'musicTrack' }, HTMLAttributes),
      t.src ? ['a', { href: t.src }, label] : label,
    ];
  },

  renderText({ node }) {
    const t = normalizeMusicTrack(node.attrs as MusicTrack);
    return t.artist ? `${t.artist} – ${t.name}` : t.name || t.fileName;
  },
});

/**
 * Albumbild der Liste oder eines Titels (nur innerhalb von "musicPlayer").
 * Eigener Knoten, damit auch das Bild als normaler Anhang behandelt wird.
 */
export const MusicCoverNode = Node.create({
  name: 'musicCover',
  atom: true,
  selectable: false,
  draggable: false,

  addAttributes() {
    return {
      trackId: str('data-track-id', 'trackId'),
      ...fileAttributes(),
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="musicCover"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes({ 'data-type': 'musicCover' }, HTMLAttributes)];
  },

  renderText() {
    return '';
  },
});

export const MusicPlayer = Node.create<MusicPlayerOptions, MusicPlayerStorage>({
  name: 'musicPlayer',
  group: 'block',
  content: '(musicTrack | musicCover)*',
  atom: true,
  selectable: true,
  draggable: true,
  isolating: true,

  addOptions() {
    return { HTMLAttributes: {}, view: null, shared: false };
  },

  addStorage() {
    return { autoOpenId: null, autoOpenMode: null };
  },

  addExtensions() {
    return [MusicTrackNode, MusicCoverNode];
  },

  addAttributes() {
    return {
      playerId: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute('data-player-id'),
        renderHTML: (attrs: Record<string, any>) => (attrs.playerId ? { 'data-player-id': attrs.playerId } : {}),
      },
      title: str('data-title', 'title'),
      shuffle: bool('data-shuffle', 'shuffle', false),
      repeat: {
        default: 'off',
        parseHTML: (el: HTMLElement): MusicRepeat => {
          const v = el.getAttribute('data-repeat');
          return v === 'all' || v === 'one' ? v : 'off';
        },
        renderHTML: (attrs: Record<string, any>) => ({ 'data-repeat': attrs.repeat || 'off' }),
      },
      autoNext: bool('data-auto-next', 'autoNext', true),
      allowDownload: bool('data-allow-download', 'allowDownload', true),
      // Pro Person (jede*r hört für sich) oder gemeinsam (alle synchron)
      mode: {
        default: 'personal',
        parseHTML: (el: HTMLElement) => (el.getAttribute('data-mode') === 'shared' ? 'shared' : 'personal'),
        renderHTML: (attrs: Record<string, any>) => ({ 'data-mode': attrs.mode === 'shared' ? 'shared' : 'personal' }),
      },
      // Benannte Auswahlen der Titel (nur Verweise über trackId)
      playlists: {
        default: [],
        parseHTML: (el: HTMLElement) => normalizeMusicPlaylists(el.getAttribute('data-playlists')),
        renderHTML: (attrs: Record<string, any>) => {
          const playlists = normalizeMusicPlaylists(attrs.playlists);
          return playlists.length ? { 'data-playlists': JSON.stringify(playlists) } : {};
        },
      },
      sharedPlaylistId: str('data-shared-playlist', 'sharedPlaylistId'),
      sharedTrackId: str('data-shared-track', 'sharedTrackId'),
      sharedStatus: {
        default: 'stopped',
        parseHTML: (el: HTMLElement) => {
          const v = el.getAttribute('data-shared-status');
          return v === 'playing' || v === 'paused' ? v : 'stopped';
        },
        renderHTML: (attrs: Record<string, any>) =>
          attrs.sharedStatus && attrs.sharedStatus !== 'stopped' ? { 'data-shared-status': attrs.sharedStatus } : {},
      },
      sharedAt: num('data-shared-at', 'sharedAt'),
      sharedPos: {
        default: 0,
        parseHTML: (el: HTMLElement) => Math.max(0, Number(el.getAttribute('data-shared-pos')) || 0),
        renderHTML: (attrs: Record<string, any>) =>
          Number(attrs.sharedPos) > 0 ? { 'data-shared-pos': String(Number(attrs.sharedPos)) } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="musicPlayer"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes({ 'data-type': 'musicPlayer', class: 'lt4-music-player' }, this.options.HTMLAttributes, HTMLAttributes),
      0,
    ];
  },

  renderText({ node }) {
    return musicPlayerToPlainText(node.attrs.title, getMusicTracks(node), getMusicPlaylists(node));
  },

  addNodeView() {
    const view = this.options.view;
    const render = ReactNodeViewRenderer(view, {
      stopEvent: ({ event }) => {
        const target = event.target as HTMLElement | null;
        if (!target) return false;
        const fieldDrag = lt4FieldDragStop(event);
        if (fieldDrag !== null) return fieldDrag;
        if (event.type === 'dragstart' || event.type === 'drop') return false;
        return !!target.closest?.('input, textarea, select, button, label, [data-music-interactive]');
      },
      ignoreMutation: () => true,
    });
    // Die Titel zeichnet der Block selbst; ProseMirror soll sie nicht als
    // bearbeitbaren Inhalt darstellen (sonst unsichtbare Kinder im DOM).
    return (props: any) => {
      const nodeView: any = render(props);
      if (nodeView && typeof nodeView === 'object') {
        Object.defineProperty(nodeView, 'contentDOM', { get: () => null, configurable: true });
      }
      return nodeView;
    };
  },

  addCommands() {
    return {
      insertMusicPlayer:
        (opts = {}) =>
        ({ commands }) => {
          const playerId = createMusicId();
          this.storage.autoOpenId = playerId;
          this.storage.autoOpenMode = opts.open ?? 'files';
          const { open: _open, ...rest } = opts;
          return commands.insertContent({
            type: this.name,
            attrs: {
              title: opts.open === 'stream' ? 'Webradio' : 'Musik',
              shuffle: false,
              repeat: 'off',
              autoNext: true,
              allowDownload: true,
              ...rest,
              playerId,
            },
          });
        },
    };
  },
});

/** Titel eines Musik-Player-Knotens als Liste. */
export function getMusicTracks(node: { content?: any; forEach?: any } | null | undefined): MusicTrack[] {
  const out: MusicTrack[] = [];
  (node as any)?.forEach?.((child: any) => {
    if (child.type?.name === 'musicTrack') out.push(normalizeMusicTrack(child.attrs));
  });
  return out;
}

/** Albumbilder eines Musik-Player-Knotens (Liste und einzelne Titel). */
export function getMusicCovers(node: { forEach?: any } | null | undefined): MusicCover[] {
  const out: MusicCover[] = [];
  (node as any)?.forEach?.((child: any) => {
    if (child.type?.name === 'musicCover') out.push(normalizeMusicCover(child.attrs));
  });
  return out;
}

/** Playlisten eines Musik-Player-Knotens. */
export function getMusicPlaylists(node: { attrs?: any } | null | undefined): MusicPlaylist[] {
  return normalizeMusicPlaylists(node?.attrs?.playlists);
}

/**
 * Ersetzt Titel und Albumbilder eines Musik-Players an Position `pos` (eine
 * Transaktion, geht über die gemeinsame Bearbeitung an alle). Funktioniert
 * auch im Lesemodus für Schreibberechtigte. Ohne `covers` bleiben die
 * vorhandenen Bilder; Bilder entfernter Titel fallen weg. Mit `playlists`
 * ändern sich die Playlisten im selben Schritt (ein Rückgängig für beides).
 */
export function setMusicTracks(
  editor: Editor,
  pos: number,
  tracks: MusicTrack[],
  covers?: MusicCover[],
  playlists?: MusicPlaylist[],
): boolean {
  const { state, view } = editor;
  const node = state.doc.nodeAt(pos);
  if (!node || node.type.name !== 'musicPlayer') return false;
  const { musicTrack, musicCover } = state.schema.nodes;
  if (!musicTrack || !musicCover) return false;
  const kept = tracks.slice(0, MUSIC_MAX_TRACKS);
  const children = [
    ...kept.map((t) => musicTrack.create(normalizeMusicTrack(t))),
    ...pruneMusicCovers(covers ?? getMusicCovers(node), kept).map((c) => musicCover.create(normalizeMusicCover(c))),
  ];
  const tr = state.tr.replaceWith(pos + 1, pos + node.nodeSize - 1, Fragment.from(children));
  if (playlists) tr.setNodeMarkup(pos, undefined, { ...node.attrs, playlists: normalizeMusicPlaylists(playlists) });
  view.dispatch(tr);
  return true;
}
