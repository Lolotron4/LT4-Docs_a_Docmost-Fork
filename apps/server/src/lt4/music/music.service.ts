// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Hilfen für Web-Streams im Musik-Player:
 *  - inspect: prüft eine Adresse (Audio-Stream, HLS, Wiedergabeliste .m3u/.pls)
 *    und liest Sendername/Genre/Bitrate aus den ICY-Kopfzeilen.
 *  - nowPlaying: liest den laufenden Titel ("StreamTitle") aus den
 *    ICY-Metadaten eines Webradios (zwischengespeichert).
 * Der Ton selbst läuft nie über den Server, nur diese kleinen Abfragen.
 * Abfragen gehen über den SSRF-Schutz (nur öffentliche Adressen, außer
 * ALLOWED_PRIVATE_NETWORKS erlaubt mehr).
 */
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  Optional,
  Inject,
} from '@nestjs/common';
import { fetch as undiciFetch } from 'undici';
import { normalizeStreamUrl, parseIcyStreamTitle, parsePlaylistText } from '@docmost/editor-ext';
import { OutboundAgentFactory } from '../../integrations/outbound/outbound-agent.factory';
import { OutboundUrlError } from '../../integrations/outbound/outbound-url.guard';

export const MUSIC_FETCH = 'LT4_MUSIC_FETCH';

const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 8_000;
const PLAYLIST_MAX_BYTES = 64 * 1024;
/** Höchstens so viel Ton lesen, um an die erste Metadaten-Stelle zu kommen */
const META_MAX_BYTES = 256 * 1024;
const NOW_TTL_MS = 20_000;
const NOW_TTL_NO_META_MS = 5 * 60_000;
const MAX_FRESH_PER_MIN = 30;
const MAX_CACHE = 300;
const USER_AGENT = 'LT4-Docs-MusicPlayer/1.0';

export interface MusicStreamInfo {
  kind: 'audio' | 'hls' | 'playlist' | 'unknown';
  url: string;
  contentType?: string;
  name?: string;
  genre?: string;
  bitrate?: number;
  entries?: { url: string; title: string }[];
  icyMeta?: boolean;
}

const PLAYLIST_TYPES = [
  'audio/x-mpegurl',
  'audio/mpegurl',
  'application/x-mpegurl',
  'application/vnd.apple.mpegurl',
  'audio/x-scpls',
  'audio/scpls',
  'application/pls+xml',
  'application/xspf+xml',
  'video/x-ms-asf',
  'audio/x-ms-wax',
];

export function classifyContentType(contentType: string, url: string): 'audio' | 'playlist' | 'unknown' {
  const ct = (contentType || '').split(';')[0].trim().toLowerCase();
  if (PLAYLIST_TYPES.includes(ct)) return 'playlist';
  let path = '';
  try {
    path = new URL(url).pathname.toLowerCase();
  } catch {
    /* egal */
  }
  if (/\.(m3u8?|pls|xspf|asx)$/.test(path) && (!ct || ct.startsWith('text/') || ct === 'application/octet-stream')) {
    return 'playlist';
  }
  if (ct.startsWith('audio/') || ct === 'application/ogg' || ct === 'video/mp2t' || ct === 'application/aacp') return 'audio';
  return 'unknown';
}

/** HLS-Wiedergabeliste (statt einfacher M3U-Liste mit Stream-Adressen)? */
export function isHlsText(text: string): boolean {
  return /^\s*#EXTM3U/i.test(text) && /#EXT-X-(TARGETDURATION|STREAM-INF|MEDIA-SEQUENCE|VERSION)/i.test(text);
}

/**
 * Liest aus einem ICY-Datenstrom (Ton + Metadaten alle `metaint` Bytes) den
 * ersten Metadatenblock. Gibt null zurück, wenn noch Bytes fehlen.
 */
export function extractIcyMeta(buf: Buffer, metaint: number): string | null {
  if (buf.length <= metaint) return null;
  const len = buf[metaint] * 16;
  if (len === 0) return '';
  if (buf.length < metaint + 1 + len) return null;
  return buf.subarray(metaint + 1, metaint + 1 + len).toString('utf8');
}

type Opened = { response: Response; finalUrl: string; release: () => Promise<void> };

@Injectable()
export class MusicService {
  private readonly logger = new Logger(MusicService.name);
  private readonly fetchFn: typeof fetch;
  private readonly nowCache = new Map<string, { at: number; ttl: number; title: string | null }>();
  private readonly inflight = new Map<string, Promise<string | null>>();
  private readonly fresh = new Map<string, number[]>();

  constructor(
    private readonly agentFactory: OutboundAgentFactory,
    @Optional() @Inject(MUSIC_FETCH) fetchFn?: typeof fetch,
  ) {
    this.fetchFn = fetchFn ?? (undiciFetch as unknown as typeof fetch);
  }

  private rateLimit(who: string) {
    const now = Date.now();
    const list = (this.fresh.get(who) ?? []).filter((t) => now - t < 60_000);
    if (list.length >= MAX_FRESH_PER_MIN) {
      throw new HttpException('Too many requests', HttpStatus.TOO_MANY_REQUESTS);
    }
    list.push(now);
    this.fresh.set(who, list);
    if (this.fresh.size > 2000) {
      for (const [k, v] of this.fresh) if (!v.some((t) => now - t < 60_000)) this.fresh.delete(k);
    }
  }

  private normalize(url: string): string {
    const norm = normalizeStreamUrl(url);
    if (!norm) throw new BadRequestException('Please enter an http(s) address.');
    return norm;
  }

  /** Öffnet die Adresse (folgt Weiterleitungen, jede Station über den SSRF-Schutz). */
  private async open(url: string, signal: AbortSignal, headers: Record<string, string>): Promise<Opened> {
    let current = url;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const lease = await this.agentFactory.lease(current, undefined, { viaProxy: true });
      let response: Response;
      try {
        response = await this.fetchFn(current, {
          redirect: 'manual',
          signal,
          headers: { 'user-agent': USER_AGENT, accept: '*/*', ...headers },
          dispatcher: lease.dispatcher,
        } as RequestInit);
      } catch (err) {
        await lease.release();
        throw err;
      }
      const location = response.headers.get('location');
      if (response.status >= 300 && response.status < 400 && location) {
        try {
          await response.body?.cancel();
        } catch {
          /* egal */
        }
        await lease.release();
        current = this.normalize(new URL(location, current).href);
        continue;
      }
      return { response, finalUrl: current, release: lease.release };
    }
    throw new BadRequestException('Too many redirects.');
  }

  private async readUpTo(response: Response, max: number, done?: (buf: Buffer) => boolean): Promise<Buffer> {
    const reader = response.body?.getReader();
    if (!reader) return Buffer.alloc(0);
    const chunks: Buffer[] = [];
    let size = 0;
    try {
      while (size < max) {
        const { value, done: end } = await reader.read();
        if (end || !value) break;
        chunks.push(Buffer.from(value));
        size += value.length;
        if (done && done(Buffer.concat(chunks))) break;
      }
    } finally {
      try {
        await reader.cancel();
      } catch {
        /* egal */
      }
    }
    return Buffer.concat(chunks).subarray(0, max);
  }

  private explain(err: unknown): never {
    if (err instanceof HttpException) throw err;
    if (err instanceof OutboundUrlError) {
      throw new BadRequestException('This address may not be queried by the server (private or invalid network).');
    }
    const name = (err as any)?.name;
    if (name === 'TimeoutError' || name === 'AbortError') {
      throw new BadRequestException('The stream did not answer in time.');
    }
    this.logger.debug(`Stream check failed: ${(err as any)?.message}`);
    throw new BadRequestException('The stream could not be reached.');
  }

  async inspect(rawUrl: string, who: string): Promise<MusicStreamInfo> {
    const url = this.normalize(rawUrl);
    this.rateLimit(who);
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    let opened: Opened;
    try {
      opened = await this.open(url, signal, { 'icy-metadata': '1' });
    } catch (err) {
      this.explain(err);
    }
    const { response, finalUrl, release } = opened!;
    try {
      if (!response.ok) {
        throw new BadRequestException(`The address answered with HTTP ${response.status}.`);
      }
      const h = response.headers;
      const contentType = (h.get('content-type') || '').split(';')[0].trim();
      const icyName = (h.get('icy-name') || '').trim().slice(0, 200) || undefined;
      const icyGenre = (h.get('icy-genre') || '').trim().slice(0, 200) || undefined;
      const br = parseInt(h.get('icy-br') || '', 10);
      const base: MusicStreamInfo = {
        kind: 'unknown',
        url: finalUrl,
        contentType: contentType || undefined,
        name: icyName,
        genre: icyGenre,
        bitrate: Number.isFinite(br) && br > 0 && br < 10_000 ? br : undefined,
        icyMeta: !!h.get('icy-metaint'),
      };
      let kind = classifyContentType(contentType, finalUrl);
      if (kind === 'unknown' && (icyName || h.get('icy-metaint'))) kind = 'audio';
      if (kind === 'playlist') {
        const text = (await this.readUpTo(response, PLAYLIST_MAX_BYTES)).toString('utf8');
        if (isHlsText(text)) return { ...base, kind: 'hls', icyMeta: false };
        const entries = parsePlaylistText(text, finalUrl);
        if (!entries.length) return { ...base, kind: 'unknown' };
        return { ...base, kind: 'playlist', entries, icyMeta: false };
      }
      return { ...base, kind };
    } catch (err) {
      this.explain(err);
    } finally {
      try {
        await response.body?.cancel();
      } catch {
        /* egal */
      }
      await release();
    }
  }

  /** Laufender Titel eines Webradios (oder null). */
  async nowPlaying(rawUrl: string, who: string): Promise<{ title: string | null }> {
    const url = this.normalize(rawUrl);
    const now = Date.now();
    const hit = this.nowCache.get(url);
    if (hit && now - hit.at < hit.ttl) return { title: hit.title };
    const running = this.inflight.get(url);
    if (running) return { title: await running };
    this.rateLimit(who);
    const p = this.readNowPlaying(url)
      .then(({ title, hasMeta }) => {
        this.nowCache.set(url, { at: Date.now(), ttl: hasMeta ? NOW_TTL_MS : NOW_TTL_NO_META_MS, title });
        if (this.nowCache.size > MAX_CACHE) {
          const oldest = this.nowCache.keys().next().value;
          if (oldest) this.nowCache.delete(oldest);
        }
        return title;
      })
      .catch(() => {
        this.nowCache.set(url, { at: Date.now(), ttl: NOW_TTL_MS, title: null });
        return null;
      })
      .finally(() => this.inflight.delete(url));
    this.inflight.set(url, p);
    return { title: await p };
  }

  private async readNowPlaying(url: string): Promise<{ title: string | null; hasMeta: boolean }> {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    const { response, release } = await this.open(url, signal, { 'icy-metadata': '1' });
    try {
      if (!response.ok) return { title: null, hasMeta: false };
      const metaint = parseInt(response.headers.get('icy-metaint') || '', 10);
      if (!Number.isFinite(metaint) || metaint <= 0 || metaint > META_MAX_BYTES) {
        return { title: null, hasMeta: false };
      }
      const buf = await this.readUpTo(response, Math.min(META_MAX_BYTES, metaint + 1 + 255 * 16), (b) =>
        extractIcyMeta(b, metaint) !== null,
      );
      const meta = extractIcyMeta(buf, metaint);
      const title = meta ? parseIcyStreamTitle(meta).slice(0, 300) : '';
      return { title: title || null, hasMeta: true };
    } finally {
      try {
        await response.body?.cancel();
      } catch {
        /* egal */
      }
      await release();
    }
  }
}
