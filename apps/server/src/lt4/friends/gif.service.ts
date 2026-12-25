// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
//
// GIF-Suche für den Chat. Anbieter (GIPHY oder KLIPY) und API-Schlüssel stellt
// ein Admin unter Einstellungen > Freunde und Chat ein (Tenor wurde 2026 von
// Google eingestellt). Die Suche läuft über den Server, damit der Schlüssel
// geheim bleibt. Die GIFs selbst lädt der Browser ebenfalls über den Server
// (/api/lt4-friends/gif/media), so sehen GIPHY/KLIPY keine IP-Adressen der
// Schülerinnen und Schüler.
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User } from '@docmost/db/types/entity.types';
import { proxyFetch } from '../../common/proxy-fetch';
import { FriendsService } from './friends.service';
import { ChatSettings } from './chat-settings';

/** Hosts, von denen GIFs geladen werden dürfen. */
const GIF_HOSTS = ['giphy.com', 'klipy.com', 'klipy.co'];
const MAX_GIF_BYTES = 15 * 1024 * 1024;
const CACHE_MS = 10 * 60_000;
const CACHE_MAX = 300;

export function isAllowedGifUrl(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return GIF_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

/**
 * Kennung eines GIFs aus seiner Adresse. GIPHY hängt je Suche andere Zusätze an
 * (…/media/v1.<Zusatz>/<ID>/200.gif?cid=…), gleich bleibt nur die ID.
 */
export function gifKey(url: string): string {
  const u = new URL(url);
  const parts = u.pathname.split('/').filter(Boolean);
  if (/(^|\.)giphy\.com$/i.test(u.hostname) && parts.length >= 2) {
    return `giphy:${parts[parts.length - 2]}`;
  }
  return `${u.hostname}${u.pathname}`;
}

export const MAX_GIF_FAVORITES = 200;

export interface GifItem {
  id: string;
  title: string;
  url: string;
  width: number;
  height: number;
  previewUrl: string;
  previewWidth: number;
  previewHeight: number;
}

type Rendition = { url: string; width: number; height: number };

function rendition(v: any): Rendition | null {
  if (!v || typeof v !== 'object') return null;
  const url = typeof v.url === 'string' ? v.url : null;
  if (!url || !isAllowedGifUrl(url)) return null;
  return { url, width: Number(v.width) || 200, height: Number(v.height) || 200 };
}

export function parseGiphy(json: any): GifItem[] {
  const list: any[] = Array.isArray(json?.data) ? json.data : [];
  const out: GifItem[] = [];
  for (const g of list) {
    const img = g?.images ?? {};
    const main = rendition(img.fixed_height) ?? rendition(img.downsized) ?? rendition(img.original);
    const prev = rendition(img.fixed_width_small) ?? rendition(img.fixed_height_small) ?? main;
    if (!main || !prev) continue;
    out.push({
      id: String(g.id ?? main.url),
      title: String(g.title ?? '').slice(0, 140),
      url: main.url,
      width: main.width,
      height: main.height,
      previewUrl: prev.url,
      previewWidth: prev.width,
      previewHeight: prev.height,
    });
  }
  return out;
}

/** KLIPY: file.{hd,md,sm,xs}.{gif,webp}.{url,width,height} – vorsichtig auslesen. */
export function parseKlipy(json: any): GifItem[] {
  const list: any[] = Array.isArray(json?.data?.data)
    ? json.data.data
    : Array.isArray(json?.data)
      ? json.data
      : [];
  const out: GifItem[] = [];
  for (const g of list) {
    const files = g?.file ?? g?.files ?? {};
    const pick = (size: string) =>
      rendition(files?.[size]?.gif) ?? rendition(files?.[size]?.webp) ?? rendition(files?.[size]);
    const main = pick('md') ?? pick('hd') ?? pick('sm');
    const prev = pick('sm') ?? pick('xs') ?? main;
    if (!main || !prev) continue;
    out.push({
      id: String(g.id ?? g.slug ?? main.url),
      title: String(g.title ?? '').slice(0, 140),
      url: main.url,
      width: main.width,
      height: main.height,
      previewUrl: prev.url,
      previewWidth: prev.width,
      previewHeight: prev.height,
    });
  }
  return out;
}

@Injectable()
export class GifService {
  private readonly logger = new Logger(GifService.name);
  private cache = new Map<string, { at: number; items: GifItem[] }>();

  constructor(
    private readonly friends: FriendsService,
    @InjectKysely() private readonly db: KyselyDB,
  ) {}

  // ----------------------------------------------------------- Favoriten

  /** Neueste zuerst; `id` ist die Kennung aus gifKey(). */
  async favorites(user: User): Promise<{ items: GifItem[] }> {
    await this.settings(user);
    const rows = await this.db
      .selectFrom('lt4GifFavorites')
      .select(['gifKey', 'title', 'url', 'width', 'height', 'previewUrl'])
      .where('userId', '=', user.id)
      .orderBy('createdAt', 'desc')
      .execute();
    return {
      items: rows.map(({ gifKey: id, ...r }) => ({
        ...r,
        id,
        previewWidth: r.width,
        previewHeight: r.height,
      })),
    };
  }

  async setFavorite(
    user: User,
    gif: { url: string; previewUrl?: string; title?: string; width?: number; height?: number },
    on: boolean,
  ) {
    await this.settings(user);
    if (!isAllowedGifUrl(gif.url)) throw new BadRequestException('Invalid GIF');
    const key = gifKey(gif.url).slice(0, 500);
    if (!on) {
      await this.db
        .deleteFrom('lt4GifFavorites')
        .where('userId', '=', user.id)
        .where('gifKey', '=', key)
        .execute();
      return { ok: true };
    }
    const { items } = await this.favorites(user);
    if (items.length >= MAX_GIF_FAVORITES) {
      throw new BadRequestException('You have too many favorite GIFs. Remove one first.');
    }
    const size = (n: number | undefined) => Math.min(2000, Math.max(1, Math.round(n || 200)));
    await this.db
      .insertInto('lt4GifFavorites')
      .values({
        userId: user.id,
        gifKey: key,
        title: (gif.title ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 140),
        url: gif.url,
        width: size(gif.width),
        height: size(gif.height),
        previewUrl: gif.previewUrl && isAllowedGifUrl(gif.previewUrl) ? gif.previewUrl : gif.url,
      })
      .onConflict((oc) => oc.columns(['userId', 'gifKey']).doNothing())
      .execute();
    return { ok: true };
  }

  private async settings(user: User): Promise<ChatSettings> {
    this.friends.assertCanUse(user);
    const s = await this.friends.chatSettings(user.workspaceId);
    if (s.gifProvider === 'none' || !s.gifApiKey) throw new ForbiddenException('GIFs are turned off');
    return s;
  }

  private buildUrl(s: ChatSettings, query: string, offset: number): string {
    const q = query.trim();
    if (s.gifProvider === 'giphy') {
      const p = new URLSearchParams({
        api_key: s.gifApiKey,
        limit: '24',
        offset: String(offset),
        rating: s.gifRating,
        lang: 'de',
        bundle: 'messaging_non_clips',
      });
      if (q) p.set('q', q);
      return `https://api.giphy.com/v1/gifs/${q ? 'search' : 'trending'}?${p}`;
    }
    const p = new URLSearchParams({
      per_page: '24',
      page: String(Math.floor(offset / 24) + 1),
      rating: s.gifRating,
      locale: 'de',
    });
    if (q) p.set('q', q);
    return `https://api.klipy.com/api/v1/${encodeURIComponent(s.gifApiKey)}/gifs/${q ? 'search' : 'trending'}?${p}`;
  }

  async search(user: User, query: string, offset = 0) {
    const s = await this.settings(user);
    const q = query.trim().slice(0, 100);
    const key = `${user.workspaceId}|${s.gifProvider}|${s.gifRating}|${q.toLowerCase()}|${offset}`;
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return { items: hit.items };
    let res: Response;
    try {
      res = await proxyFetch(this.buildUrl(s, q, offset), {
        signal: AbortSignal.timeout(8000),
        headers: { accept: 'application/json' },
      });
    } catch (err) {
      this.logger.warn(`GIF search failed: ${(err as Error).message}`);
      throw new ServiceUnavailableException('GIF search is not reachable');
    }
    if (!res.ok) {
      this.logger.warn(`GIF search failed with status ${res.status}`);
      throw new ServiceUnavailableException(
        res.status === 401 || res.status === 403
          ? 'The GIF API key was rejected'
          : 'GIF search is not reachable',
      );
    }
    const json = await res.json().catch(() => null);
    const items = s.gifProvider === 'giphy' ? parseGiphy(json) : parseKlipy(json);
    if (this.cache.size > CACHE_MAX) this.cache.clear();
    this.cache.set(key, { at: Date.now(), items });
    return { items };
  }

  /** Lädt ein GIF für den Browser (nur erlaubte Hosts). */
  async media(user: User, url: string): Promise<{ body: Buffer; type: string }> {
    this.friends.assertCanUse(user);
    if (!isAllowedGifUrl(url)) throw new BadRequestException('Invalid GIF');
    let res: Response;
    try {
      res = await proxyFetch(url, { signal: AbortSignal.timeout(10000), redirect: 'error' });
    } catch {
      throw new ServiceUnavailableException('GIF not reachable');
    }
    if (!res.ok) throw new ServiceUnavailableException('GIF not reachable');
    const type = (res.headers.get('content-type') || '').split(';')[0].trim();
    if (!/^(image\/(gif|webp|png|jpeg)|video\/mp4)$/.test(type)) {
      throw new BadRequestException('Not an image');
    }
    const len = Number(res.headers.get('content-length') || 0);
    if (len > MAX_GIF_BYTES) throw new BadRequestException('GIF too large');
    const body = Buffer.from(await res.arrayBuffer());
    if (body.length > MAX_GIF_BYTES) throw new BadRequestException('GIF too large');
    return { body, type };
  }
}
