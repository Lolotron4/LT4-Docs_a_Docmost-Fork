// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Hilfsfunktionen für den Musik-Player-Block ("musicPlayer" mit Titeln
 * "musicTrack"). Ein Titel ist entweder eine Datei auf dem Server (normaler
 * Anhang, also auch auf einem externen Speicher) oder ein Web-Stream
 * (Webradio, MP3-/AAC-/OGG-Stream oder HLS).
 */

export type MusicTrackKind = 'file' | 'stream';
export type MusicRepeat = 'off' | 'all' | 'one';

export interface MusicTrack {
  trackId: string;
  kind: MusicTrackKind;
  src: string;
  attachmentId: string | null;
  name: string;
  artist: string;
  fileName: string;
  mime: string;
  size: number;
  durationSec: number;
}

/**
 * Albumbild (eigener Knoten "musicCover" im Block). `trackId` leer = Bild für
 * die ganze Liste, sonst nur für diesen Titel.
 */
export interface MusicCover {
  trackId: string;
  src: string;
  attachmentId: string | null;
}

/**
 * Playlist innerhalb eines Musik-Players: eine benannte Auswahl der Titel in
 * eigener Reihenfolge. Sie verweist nur auf die Titel, die Dateien liegen also
 * weiter genau einmal im Block.
 */
export interface MusicPlaylist {
  id: string;
  name: string;
  trackIds: string[];
}

export interface MusicPlayerSettings {
  playerId: string | null;
  title: string;
  shuffle: boolean;
  repeat: MusicRepeat;
  autoNext: boolean;
  allowDownload: boolean;
  mode?: 'personal' | 'shared';
}

export const MUSIC_MAX_TRACKS = 500;
export const MUSIC_MAX_PLAYLISTS = 50;
export const MUSIC_PLAYLIST_NAME_MAX = 100;
export const MUSIC_AUDIO_EXTENSIONS = [
  'mp3', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'wav', 'flac', 'webm', 'weba', 'mp4', 'm4b', 'aiff', 'aif',
];

export function createMusicId() {
  const c: any = (globalThis as any).crypto;
  if (c?.randomUUID) return c.randomUUID() as string;
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Ist das eine Audiodatei, die der Player annimmt (MIME-Typ oder Endung)? */
export function isMusicFile(file: { name?: string; type?: string }): boolean {
  const type = String(file?.type || '').toLowerCase();
  if (type.startsWith('audio/')) return true;
  const ext = String(file?.name || '').toLowerCase().split('.').pop() || '';
  return MUSIC_AUDIO_EXTENSIONS.includes(ext);
}

/** Dateiname ohne Endung, "_" und "-" lesbar gemacht. */
export function titleFromFileName(fileName: string): { name: string; artist: string } {
  let base = String(fileName || '').replace(/\.[a-z0-9]{1,5}$/i, '').replace(/_/g, ' ').trim();
  base = base.replace(/^\d{1,3}[\s.)-]+(?=\S)/, '').trim(); // "01 - Titel" -> "Titel"
  const m = base.match(/^(.+?)\s+[-–]\s+(.+)$/);
  if (m) return { artist: m[1].trim(), name: m[2].trim() };
  return { name: base || 'Titel', artist: '' };
}

/** Stream-Adresse prüfen: nur http(s), keine Zugangsdaten in der Adresse. */
export function normalizeStreamUrl(input: string): string | null {
  const raw = String(input || '').trim();
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  if (!url.hostname) return null;
  return url.href;
}

/** HLS-Wiedergabeliste (.m3u8)? */
export function isHlsUrl(src: string): boolean {
  try {
    return /\.m3u8$/i.test(new URL(src, 'https://x').pathname);
  } catch {
    return /\.m3u8(\?|$)/i.test(src);
  }
}

/** Wiedergabeliste (.m3u / .pls / .xspf), die erst aufgelöst werden muss? */
export function isPlaylistUrl(src: string): boolean {
  try {
    return /\.(m3u|pls|xspf|asx)$/i.test(new URL(src, 'https://x').pathname);
  } catch {
    return false;
  }
}

/**
 * Liest eine M3U-/PLS-/XSPF-Wiedergabeliste und gibt die enthaltenen Adressen
 * mit Titel zurück (höchstens 100). Relative Einträge werden aufgelöst.
 */
export function parsePlaylistText(
  text: string,
  baseUrl?: string,
): { url: string; title: string }[] {
  const out: { url: string; title: string }[] = [];
  const add = (u: string, title = '') => {
    let abs = u.trim();
    try {
      abs = new URL(abs, baseUrl || undefined).href;
    } catch {
      return;
    }
    const norm = normalizeStreamUrl(abs);
    if (norm && !out.some((e) => e.url === norm)) out.push({ url: norm, title: title.trim() });
  };
  const src = String(text || '').slice(0, 256 * 1024);
  if (/^\s*\[playlist\]/i.test(src)) {
    const files = new Map<string, string>();
    const titles = new Map<string, string>();
    for (const line of src.split(/\r?\n/)) {
      const m = line.match(/^\s*(File|Title)(\d+)\s*=\s*(.*)$/i);
      if (!m) continue;
      (m[1].toLowerCase() === 'file' ? files : titles).set(m[2], m[3]);
    }
    [...files.keys()]
      .sort((a, b) => Number(a) - Number(b))
      .forEach((k) => add(files.get(k)!, titles.get(k) || ''));
  } else if (/<playlist[\s>]/i.test(src) || /<asx[\s>]/i.test(src)) {
    const re = /<(?:location>|ref\s+href=")\s*([^<"]+)/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(src))) add(m[1].replace(/&amp;/g, '&'));
  } else {
    let title = '';
    for (const line of src.split(/\r?\n/)) {
      const l = line.trim();
      if (!l) continue;
      if (l.startsWith('#')) {
        const inf = l.match(/^#EXTINF:[^,]*,(.*)$/i);
        if (inf) title = inf[1];
        continue;
      }
      add(l, title);
      title = '';
    }
  }
  return out.slice(0, 100);
}

/** "StreamTitle='Interpret - Titel';" aus ICY-Metadaten. */
export function parseIcyStreamTitle(meta: string): string {
  const m = String(meta || '').match(/StreamTitle='([\s\S]*?)';/);
  return (m ? m[1] : '').replace(/\0/g, '').trim();
}

/** Zeit "m:ss" bzw. "h:mm:ss". */
export function formatMusicTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** Gesamtdauer der Dateien in Sekunden (Streams zählen nicht). */
export function musicTotalSec(tracks: MusicTrack[]): number {
  return tracks.reduce((s, t) => s + (t.kind === 'file' ? Math.max(0, Number(t.durationSec) || 0) : 0), 0);
}

/** Anzeigename eines Titels: "Interpret – Titel" oder nur Titel. */
export function musicTrackLabel(t: Pick<MusicTrack, 'name' | 'artist' | 'fileName'>): string {
  const name = t.name || t.fileName || 'Titel';
  return t.artist ? `${t.artist} – ${name}` : name;
}

/**
 * Zufällige Reihenfolge (Fisher-Yates), `first` bleibt vorne, damit der
 * gerade angeklickte Titel zuerst kommt. `rand` ist austauschbar für Tests.
 */
export function shuffledOrder(length: number, first = -1, rand: () => number = Math.random): number[] {
  const rest = Array.from({ length }, (_, i) => i).filter((i) => i !== first);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return first >= 0 && first < length ? [first, ...rest] : rest;
}

/**
 * Nächste Position in der Abspielreihenfolge. Gibt -1 zurück, wenn die Liste
 * zu Ende ist. `manual` = per Knopf (dann springt "Titel wiederholen" weiter).
 */
export function nextPosition(pos: number, length: number, repeat: MusicRepeat, manual: boolean): number {
  if (length <= 0) return -1;
  if (repeat === 'one' && !manual) return pos;
  if (pos + 1 < length) return pos + 1;
  return repeat === 'all' || (manual && repeat === 'one') ? 0 : -1;
}

export function prevPosition(pos: number, length: number, repeat: MusicRepeat): number {
  if (length <= 0) return -1;
  if (pos > 0) return pos - 1;
  return repeat === 'off' ? 0 : length - 1;
}

/** Normalisiert einen Titel aus beliebigen Daten (z. B. aus HTML/JSON). */
export function normalizeMusicTrack(raw: Partial<MusicTrack> | null | undefined): MusicTrack {
  const r = raw || {};
  const kind: MusicTrackKind = r.kind === 'stream' ? 'stream' : 'file';
  return {
    trackId: String(r.trackId || createMusicId()),
    kind,
    src: String(r.src || ''),
    attachmentId: r.attachmentId ? String(r.attachmentId) : null,
    name: String(r.name || '').slice(0, 300),
    artist: String(r.artist || '').slice(0, 300),
    fileName: String(r.fileName || '').slice(0, 300),
    mime: String(r.mime || '').slice(0, 100),
    size: Math.max(0, Number(r.size) || 0),
    durationSec: Math.max(0, Number(r.durationSec) || 0),
  };
}

export function normalizeMusicCover(raw: Partial<MusicCover> | null | undefined): MusicCover {
  return {
    trackId: String(raw?.trackId || ''),
    src: String(raw?.src || ''),
    attachmentId: raw?.attachmentId ? String(raw.attachmentId) : null,
  };
}

const MUSIC_COVER_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'];

/** Bild, das als Albumbild taugt (Formate, die jeder Browser anzeigt; kein SVG). */
export function isMusicCoverFile(file: { name?: string; type?: string }): boolean {
  const type = String(file?.type || '').toLowerCase();
  if (type) return MUSIC_COVER_TYPES.includes(type);
  return /\.(png|jpe?g|webp|gif|avif)$/i.test(String(file?.name || ''));
}

/** Setzt das Bild für `trackId` (leer = ganze Liste); `null` entfernt es. */
export function withMusicCover(covers: MusicCover[], trackId: string, cover: Omit<MusicCover, 'trackId'> | null): MusicCover[] {
  const rest = covers.filter((c) => c.trackId !== trackId);
  return cover ? [...rest, normalizeMusicCover({ ...cover, trackId })] : rest;
}

/** Nur Bilder behalten, deren Titel es noch gibt (das der ganzen Liste bleibt immer). */
export function pruneMusicCovers(covers: MusicCover[], tracks: Pick<MusicTrack, 'trackId'>[]): MusicCover[] {
  return covers.filter((c) => c.src && (!c.trackId || tracks.some((t) => t.trackId === c.trackId)));
}

/** Playlisten aus beliebigen Daten (Knoten-Attribut, HTML, Import). */
export function normalizeMusicPlaylists(raw: unknown): MusicPlaylist[] {
  let list = raw;
  if (typeof list === 'string') {
    try {
      list = JSON.parse(list);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: MusicPlaylist[] = [];
  for (const p of list) {
    if (!p || typeof p !== 'object') continue;
    const id = String(p.id || createMusicId());
    if (seen.has(id)) continue;
    seen.add(id);
    const ids: unknown[] = Array.isArray(p.trackIds) ? p.trackIds : [];
    out.push({
      id,
      name: String(p.name || '').trim().slice(0, MUSIC_PLAYLIST_NAME_MAX) || 'Playlist',
      trackIds: [...new Set(ids.filter((x): x is string => typeof x === 'string' && !!x))].slice(0, MUSIC_MAX_TRACKS),
    });
    if (out.length >= MUSIC_MAX_PLAYLISTS) break;
  }
  return out;
}

/** Titel einer Playlist in ihrer Reihenfolge; gelöschte Titel fehlen einfach. */
export function musicPlaylistTracks(playlist: Pick<MusicPlaylist, 'trackIds'>, tracks: MusicTrack[]): MusicTrack[] {
  const byId = new Map(tracks.map((t) => [t.trackId, t]));
  return playlist.trackIds.flatMap((id) => byId.get(id) ?? []);
}

/** Titel der gewählten Liste. Leere oder unbekannte `listId` = alle Titel. */
export function musicListTracks(listId: string | null | undefined, playlists: MusicPlaylist[], tracks: MusicTrack[]): MusicTrack[] {
  const playlist = listId ? playlists.find((p) => p.id === listId) : undefined;
  return playlist ? musicPlaylistTracks(playlist, tracks) : tracks;
}

/** Verweise auf Titel entfernen, die es im Block nicht mehr gibt. */
export function pruneMusicPlaylists(playlists: MusicPlaylist[], tracks: Pick<MusicTrack, 'trackId'>[]): MusicPlaylist[] {
  const known = new Set(tracks.map((t) => t.trackId));
  return playlists.map((p) => ({ ...p, trackIds: p.trackIds.filter((id) => known.has(id)) }));
}

/** Text für Suche, Export und Druck. */
export function musicPlayerToPlainText(title: string, tracks: MusicTrack[], playlists: MusicPlaylist[] = []): string {
  const head = `♫ ${title || 'Musik'}`;
  if (!tracks.length) return head;
  return [
    head,
    ...tracks.map((t, i) => {
      const dur = t.kind === 'file' && t.durationSec > 0 ? ` (${formatMusicTime(t.durationSec)})` : '';
      const tag = t.kind === 'stream' ? ` [Stream: ${t.src}]` : '';
      return `${i + 1}. ${musicTrackLabel(t)}${dur}${tag}`;
    }),
    ...(playlists.length ? [`Playlisten: ${playlists.map((p) => p.name).join(', ')}`] : []),
  ].join('\n');
}

/* ---------- Gemeinsame Wiedergabe ("shared") ---------- */

export type MusicPlaybackMode = 'personal' | 'shared';
export type MusicSharedStatus = 'stopped' | 'playing' | 'paused';

/**
 * Zustand der gemeinsamen Wiedergabe in den Knoten-Attributen: welcher Titel,
 * ob er läuft und an welcher Stelle (`sharedPos` Sekunden zum Zeitpunkt
 * `sharedAt`, Server-Zeit in ms). Alle Geräte rechnen daraus selbst aus, was
 * gerade laufen muss – auch über das Titelende hinaus.
 */
export interface MusicSharedState {
  sharedTrackId: string;
  /** Playlist, die gemeinsam läuft (leer = alle Titel) */
  sharedPlaylistId?: string;
  sharedStatus: MusicSharedStatus;
  sharedAt: number;
  sharedPos: number;
}

export interface MusicSharedTarget {
  index: number;
  pos: number;
  playing: boolean;
}

const trackLen = (t: MusicTrack | undefined) =>
  t && t.kind === 'file' && Number(t.durationSec) > 0 ? Number(t.durationSec) : 0;

/** Was jetzt laufen muss (oder null, wenn gestoppt / Titel nicht mehr da). */
export function sharedExpected(
  s: MusicSharedState,
  tracks: MusicTrack[],
  repeat: MusicRepeat,
  autoNext: boolean,
  now: number,
): MusicSharedTarget | null {
  if (!s || s.sharedStatus === 'stopped' || !tracks.length) return null;
  let index = tracks.findIndex((t) => t.trackId === s.sharedTrackId);
  if (index < 0) return null;
  let pos = Math.max(0, Number(s.sharedPos) || 0);
  if (s.sharedStatus === 'paused') return { index, pos, playing: false };
  pos += Math.max(0, now - (Number(s.sharedAt) || now)) / 1000;

  const len = trackLen(tracks[index]);
  if (!len || pos < len) return { index, pos, playing: true };
  if (repeat === 'one') return { index, pos: pos % len, playing: true };
  if (!autoNext) return { index, pos: len, playing: false };

  // ganze Runden überspringen, wenn alle Längen bekannt sind
  if (repeat === 'all' && tracks.every((t) => trackLen(t) > 0)) {
    const total = tracks.reduce((a, t) => a + trackLen(t), 0);
    const before = tracks.slice(0, index).reduce((a, t) => a + trackLen(t), 0);
    pos = (before + pos) % total;
    index = 0;
  }
  for (let guard = 0; guard < tracks.length * 2 + 2; guard++) {
    const l = trackLen(tracks[index]);
    if (!l || pos < l) return { index, pos, playing: true };
    pos -= l;
    if (index + 1 < tracks.length) index++;
    else if (repeat === 'all') index = 0;
    else return { index, pos: l, playing: false };
  }
  return { index, pos: 0, playing: true };
}
