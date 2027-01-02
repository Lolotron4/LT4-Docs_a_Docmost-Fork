// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Adressen für den Stream-Player: erkennt Kanäle und Videos von Twitch,
 * YouTube und Odysee sowie direkte Adressen (HLS, MP4 …) und baut daraus die
 * Adresse des eingebetteten Players.
 */

export type StreamPlatform = 'twitch' | 'youtube' | 'odysee' | 'direct';

export interface StreamRef {
  platform: StreamPlatform;
  kind: 'channel' | 'video' | 'clip';
  /**
   * Twitch: Kanalname, Video-Nummer oder Clip-Name. YouTube: "UC…", "@name",
   * "c/name", "user/name" oder Video-ID. Odysee: "@kanal:1", "@kanal:1/video:2"
   * oder "video/<claimId>". Direkt: die ganze Adresse.
   */
  id: string;
  /** Startzeit in Sekunden (nur Videos) */
  start?: number;
}

export type StreamFallback = 'message' | 'video' | 'random';
export const STREAM_FALLBACKS: StreamFallback[] = ['message', 'video', 'random'];
/** Wie oft geprüft wird, ob der Stream läuft (Sekunden, 0 = nur beim Öffnen) */
export const STREAM_REFRESH_CHOICES_SEC = [0, 30, 60, 120, 300];

export const STREAM_PLATFORM_LABEL: Record<StreamPlatform, string> = {
  twitch: 'Twitch',
  youtube: 'YouTube',
  odysee: 'Odysee',
  direct: 'Stream',
};

export interface StreamVideo {
  ref: StreamRef;
  title: string;
  durationSec?: number;
}

export type StreamLookupError = 'not_found' | 'unavailable' | 'invalid';

export interface StreamLiveResult {
  /** "unknown": der Anbieter hat nicht oder unverständlich geantwortet */
  status: 'live' | 'offline' | 'unknown';
  title?: string;
  channelName?: string;
  category?: string;
  viewers?: number;
  /** YouTube/Odysee: das Video, in dem der Stream gerade läuft */
  video?: StreamRef;
  error?: StreamLookupError;
  checkedAt: string;
}

export interface StreamVideosResult {
  videos: StreamVideo[];
  error?: StreamLookupError;
}

export function normalizeStreamFallback(v: unknown): StreamFallback {
  return STREAM_FALLBACKS.includes(v as StreamFallback) ? (v as StreamFallback) : 'message';
}

export function normalizeStreamRefresh(v: unknown): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return STREAM_REFRESH_CHOICES_SEC.slice(1).reduce((best, c) => (Math.abs(c - n) < Math.abs(best - n) ? c : best));
}

export const createStreamBlockId = () =>
  `sp${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const YT_ID = /^[\w-]{11}$/;
/** Seiten von Twitch, die keine Kanäle sind */
const TWITCH_PAGES = ['videos', 'directory', 'settings', 'downloads', 'p', 'jobs', 'search', 'subscriptions', 'wallet', 'drops'];

/** "1h2m3s", "90s" oder "90" in Sekunden */
export function parseStreamTime(v: string | null | undefined): number | undefined {
  if (!v) return undefined;
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(v.trim());
  if (!m) return undefined;
  const n = Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
  return n > 0 ? n : undefined;
}

function decode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

const withStart = (ref: StreamRef, start?: number): StreamRef => (start ? { ...ref, start } : ref);

function parseTwitch(host: string, parts: string[], q: URLSearchParams): StreamRef | null {
  const start = parseStreamTime(q.get('t') ?? q.get('time'));
  const video = (id?: string | null) => {
    const n = /^v?(\d{5,20})$/.exec(id ?? '')?.[1];
    return n ? withStart({ platform: 'twitch', kind: 'video', id: n }, start) : null;
  };
  const clip = (id?: string | null): StreamRef | null =>
    id && /^[\w-]{3,120}$/.test(id) ? { platform: 'twitch', kind: 'clip', id } : null;
  const channel = (id?: string | null): StreamRef | null =>
    id && /^\w{2,25}$/.test(id) && !TWITCH_PAGES.includes(id.toLowerCase())
      ? { platform: 'twitch', kind: 'channel', id: id.toLowerCase() }
      : null;

  if (host === 'clips.twitch.tv') return clip(parts[0] === 'embed' ? q.get('clip') : parts[0]);
  if (host === 'player.twitch.tv') return q.get('video') ? video(q.get('video')) : channel(q.get('channel'));
  if (parts[0] === 'videos') return video(parts[1]);
  if (parts[1] === 'clip') return clip(parts[2]);
  if ((parts[1] === 'v' || parts[1] === 'video') && parts[2]) return video(parts[2]);
  if (parts[0] === 'popout' || parts[0] === 'embed') return channel(parts[1]);
  return channel(parts[0]);
}

function parseYoutube(host: string, parts: string[], q: URLSearchParams): StreamRef | null {
  const start = parseStreamTime(q.get('t') ?? q.get('start'));
  const video = (id?: string | null) =>
    id && YT_ID.test(id) ? withStart({ platform: 'youtube', kind: 'video', id }, start) : null;
  const channel = (id: string): StreamRef => ({ platform: 'youtube', kind: 'channel', id });
  if (host === 'youtu.be') return video(parts[0]);
  const [a, b] = parts;
  if (a === 'watch') return video(q.get('v'));
  if (a === 'embed' && b === 'live_stream') {
    const c = q.get('channel') ?? '';
    return /^UC[\w-]{22}$/.test(c) ? channel(c) : null;
  }
  if (['embed', 'live', 'shorts', 'v'].includes(a)) return video(b);
  if (a === 'channel') return /^UC[\w-]{22}$/.test(b ?? '') ? channel(b) : null;
  if (a?.startsWith('@') && a.length > 1 && a.length <= 101 && !/[\s?#&]/.test(a)) return channel(a);
  if ((a === 'c' || a === 'user') && b && b.length <= 100 && !/[\s?#&]/.test(b)) return channel(`${a}/${b}`);
  return null;
}

function parseOdysee(parts: string[]): StreamRef | null {
  let p = parts;
  if (p[0] === '$') {
    if (p[1] !== 'embed') return null;
    p = p.slice(2);
  }
  // Der Player schreibt "@kanal:1/video:2" auch als ein Stück mit %2F
  p = p.flatMap((s) => s.split('/')).filter(Boolean);
  if (!p.length || p.length > 2 || p.some((s) => s.length > 300 || /[\s?&"<>\\]/.test(s))) return null;
  const clean = p.map((s) => s.replace('#', ':'));
  if (clean[0].startsWith('@')) {
    if (clean[0].length < 2) return null;
    return { platform: 'odysee', kind: clean.length === 1 ? 'channel' : 'video', id: clean.join('/') };
  }
  if (clean.length === 2 && !/^[0-9a-f]{1,40}$/.test(clean[1])) return null;
  return { platform: 'odysee', kind: 'video', id: clean.join('/') };
}

/** Erkennt die eingetragene Adresse (auch ohne "https://"); null = nicht verstanden. */
export function parseStreamRef(input: unknown): StreamRef | null {
  let raw = String(input ?? '').trim();
  if (!raw || raw.length > 2000 || /\s/.test(raw)) return null;
  if (!/^https?:\/\//i.test(raw)) {
    if (/^[a-z][a-z\d+.-]*:(?!\d)/i.test(raw)) return null; // javascript:, rtmp: …
    raw = `https://${raw.replace(/^\/\//, '')}`;
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (!url.hostname.includes('.') && url.hostname !== 'localhost' && !url.hostname.startsWith('[')) return null;
  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  const parts = url.pathname.split('/').filter(Boolean).map(decode);
  if (host === 'twitch.tv' || host === 'player.twitch.tv' || host === 'clips.twitch.tv') {
    return parseTwitch(host, parts, url.searchParams);
  }
  if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'youtu.be') {
    return parseYoutube(host, parts, url.searchParams);
  }
  if (host === 'odysee.com') return parseOdysee(parts);
  return { platform: 'direct', kind: 'video', id: url.href };
}

/** Kann das als Live-Quelle dienen? (Twitch-Aufzeichnungen und Clips sind nie live.) */
export function isLiveSource(ref: StreamRef | null): ref is StreamRef {
  return !!ref && !(ref.platform === 'twitch' && ref.kind !== 'channel');
}

export const isVideoRef = (ref: StreamRef | null): ref is StreamRef => !!ref && ref.kind !== 'channel';
export const isChannelRef = (ref: StreamRef | null): ref is StreamRef => !!ref && ref.kind === 'channel';

const encodePath = (id: string) => id.split('/').map((s) => encodeURIComponent(s).replace(/%3A/g, ':').replace(/%40/g, '@')).join('/');

/** Adresse zum Öffnen beim Anbieter */
export function streamPageUrl(ref: StreamRef): string {
  const { id, kind, start } = ref;
  switch (ref.platform) {
    case 'twitch':
      if (kind === 'video') return `https://www.twitch.tv/videos/${id}${start ? `?t=${start}s` : ''}`;
      return kind === 'clip' ? `https://clips.twitch.tv/${id}` : `https://www.twitch.tv/${id}`;
    case 'youtube':
      if (kind === 'video') return `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ''}`;
      return `https://www.youtube.com/${id.startsWith('UC') ? `channel/${id}` : encodePath(id)}`;
    case 'odysee':
      return `https://odysee.com/${encodePath(/^[^@][^/]*\/[0-9a-f]{1,40}$/.test(id) ? id.replace('/', ':') : id)}`;
    default:
      return id;
  }
}

export interface StreamEmbedOptions {
  autoplay: boolean;
  muted: boolean;
  loop?: boolean;
  /** Domain der Seite: Twitch spielt nur, wenn sie genannt wird */
  parent: string;
  /** z. B. "https://docs.example.de", für die Rückmeldungen von YouTube */
  origin?: string;
}

/** Adresse für den iframe; null bei direkten Adressen und Kanälen ohne laufendes Video. */
export function streamEmbedUrl(ref: StreamRef, o: StreamEmbedOptions): string | null {
  if (ref.platform === 'twitch') {
    const q = new URLSearchParams();
    if (ref.kind === 'clip') q.set('clip', ref.id);
    else q.set(ref.kind === 'channel' ? 'channel' : 'video', ref.id);
    q.set('parent', o.parent);
    q.set('autoplay', String(o.autoplay));
    q.set('muted', String(o.muted));
    if (ref.start && ref.kind === 'video') q.set('time', `${ref.start}s`);
    return ref.kind === 'clip' ? `https://clips.twitch.tv/embed?${q}` : `https://player.twitch.tv/?${q}`;
  }
  if (ref.platform === 'youtube') {
    const q = new URLSearchParams({ rel: '0', playsinline: '1', enablejsapi: '1' });
    if (o.autoplay) q.set('autoplay', '1');
    if (o.muted) q.set('mute', '1');
    if (o.origin) q.set('origin', o.origin);
    if (ref.start) q.set('start', String(ref.start));
    if (ref.kind === 'channel') {
      // Ohne Abfrage kennt YouTube den laufenden Stream nur über die Kanal-ID
      if (!ref.id.startsWith('UC')) return null;
      q.set('channel', ref.id);
      return `https://www.youtube-nocookie.com/embed/live_stream?${q}`;
    }
    if (o.loop) {
      q.set('loop', '1');
      q.set('playlist', ref.id);
    }
    return `https://www.youtube-nocookie.com/embed/${ref.id}?${q}`;
  }
  if (ref.platform === 'odysee' && ref.kind === 'video') {
    return `https://odysee.com/$/embed/${encodePath(ref.id)}${o.autoplay ? '?autoplay=1' : ''}`;
  }
  return null;
}

/** Anzeigename ohne Abfrage, z. B. "gronkh" */
export function streamRefLabel(ref: StreamRef | null): string {
  if (!ref) return '';
  if (ref.platform === 'direct') {
    try {
      return new URL(ref.id).hostname;
    } catch {
      return ref.id;
    }
  }
  if (ref.platform === 'odysee') return ref.id.split('/')[0].split(':')[0];
  if (ref.platform === 'youtube' && ref.id.includes('/')) return ref.id.split('/')[1];
  return ref.kind === 'channel' && !ref.id.startsWith('UC') ? ref.id : STREAM_PLATFORM_LABEL[ref.platform];
}

/** Zufälliges Video, möglichst keins der zuletzt gezeigten. */
export function pickStreamVideo(videos: StreamVideo[], recent: string[], random = Math.random): StreamVideo | null {
  if (!videos.length) return null;
  const fresh = videos.filter((v) => !recent.includes(v.ref.id));
  const last = recent[recent.length - 1];
  const rest = videos.filter((v) => v.ref.id !== last);
  const pool = fresh.length ? fresh : rest.length ? rest : videos;
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
}

export interface StreamLink {
  label: string;
  url: string;
}

/** Links unter der Offline-Nachricht: je Zeile eine Adresse, auf Wunsch mit Namen davor. */
export function parseStreamLinks(text: unknown): StreamLink[] {
  return String(text ?? '')
    .split('\n')
    .flatMap((line) => {
      const m = /^(.*?)\s*(\S+)$/.exec(line.trim());
      if (!m) return [];
      const url = /^https?:\/\//i.test(m[2]) ? m[2] : `https://${m[2]}`;
      let host: string;
      try {
        host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
      } catch {
        return [];
      }
      if (!host.includes('.') || /^[a-z][a-z\d+.-]*:(?![\d/])/i.test(m[2])) return [];
      const label = m[1].replace(/[:|–-]+$/, '').trim();
      const known = { 'twitch.tv': 'Twitch', 'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'odysee.com': 'Odysee' }[host];
      return [{ label: label || known || host, url }];
    })
    .slice(0, 8);
}

/** Zeile für Export, Suche und Word */
export function streamPlayerToPlainText(a: { title?: string; source?: string }): string {
  const ref = parseStreamRef(a.source);
  const url = ref ? streamPageUrl(ref) : '';
  const title = a.title?.trim() || (ref ? streamRefLabel(ref) : '');
  return ['Stream', title, url].filter(Boolean).join(' – ').replace('Stream – ', 'Stream: ');
}
