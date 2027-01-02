// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Abfragen für den Stream-Player: Läuft der Kanal, und welche Videos hat er?
 * Zwischengespeichert, damit 30 Leute auf derselben Seite nur eine Abfrage
 * auslösen. Der Server spricht nur mit den festen Adressen aus STREAM_API_HOSTS,
 * das Bild selbst läuft nie über ihn. Direkte Adressen prüft der Browser.
 */
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { FastifyRequest } from 'fastify';
import { fetch as undiciFetch } from 'undici';
import {
  STREAM_API_HOSTS,
  type StreamHttp,
  type StreamLiveResult,
  type StreamRef,
  type StreamVideosResult,
  isChannelRef,
  isLiveSource,
  lookupStreamLive,
  lookupStreamVideos,
  parseStreamRef,
} from '@docmost/editor-ext';
import { OutboundAgentFactory } from '../../integrations/outbound/outbound-agent.factory';
import { ShareService } from '../../core/share/share.service';
import { ShareGuardService } from '../share-guard/share-guard.service';

export const STREAM_FETCH = 'LT4_STREAM_FETCH';

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const LIVE_TTL_MS = 25_000;
const VIDEOS_TTL_MS = 15 * 60_000;
const FAILED_TTL_MS = 60_000;
const MAX_CACHE = 300;
/** Neue (nicht zwischengespeicherte) Abfragen pro Person/IP und Minute */
const MAX_FRESH_PER_MIN = 30;
/** YouTube liefert unbekannten Programmen eine andere Seite */
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';

type Entry = { at: number; ttl: number; result: unknown };

/** Attribute eines Stream-Players im gespeicherten Seiteninhalt */
export function findStreamBlock(content: any, blockId: string): any {
  if (!content || typeof content !== 'object') return null;
  if (content.type === 'streamPlayer' && content.attrs?.blockId === blockId) return content.attrs;
  for (const child of Array.isArray(content.content) ? content.content : []) {
    const hit = findStreamBlock(child, blockId);
    if (hit) return hit;
  }
  return null;
}

@Injectable()
export class StreamService {
  private readonly logger = new Logger(StreamService.name);
  private readonly fetchFn: typeof fetch;
  private readonly cache = new Map<string, Entry>();
  private readonly inflight = new Map<string, Promise<unknown>>();
  private readonly fresh = new Map<string, number[]>();

  constructor(
    private readonly agentFactory: OutboundAgentFactory,
    private readonly shareService: ShareService,
    private readonly shareGuard: ShareGuardService,
    @Optional() @Inject(STREAM_FETCH) fetchFn?: typeof fetch,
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

  private readonly http: StreamHttp = async ({ url, method = 'GET', headers, body }) => {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    let current = url;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const { hostname, protocol } = new URL(current);
      if (protocol !== 'https:' || !STREAM_API_HOSTS.includes(hostname)) break;
      const lease = await this.agentFactory.lease(current, undefined, { viaProxy: true });
      try {
        const res = await this.fetchFn(current, {
          method,
          body,
          redirect: 'manual',
          signal,
          headers: { 'user-agent': USER_AGENT, ...headers },
          dispatcher: lease.dispatcher,
        } as RequestInit);
        const location = res.headers.get('location');
        if (res.status >= 300 && res.status < 400 && location) {
          await res.body?.cancel().catch(() => undefined);
          current = new URL(location, current).href;
          continue;
        }
        return { status: res.status, text: await this.read(res) };
      } finally {
        await lease.release();
      }
    }
    throw new Error(`Unexpected redirect to ${new URL(current).hostname}`);
  };

  private async read(res: Response): Promise<string> {
    const reader = res.body?.getReader();
    if (!reader) return '';
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      size += value.length;
      if (size > MAX_BYTES) {
        await reader.cancel().catch(() => undefined);
        break;
      }
    }
    return Buffer.concat(chunks).toString('utf8');
  }

  private async cached<T extends { error?: string }>(
    key: string,
    ttl: number,
    who: string,
    load: () => Promise<T>,
  ): Promise<T> {
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < hit.ttl) return hit.result as T;
    const running = this.inflight.get(key);
    if (running) return running as Promise<T>;
    this.rateLimit(who);
    const p = load()
      .then((result) => {
        if (result.error) this.logger.debug(`Stream lookup ${key}: ${result.error}`);
        this.cache.delete(key);
        this.cache.set(key, { at: Date.now(), ttl: result.error ? Math.min(ttl, FAILED_TTL_MS) : ttl, result });
        if (this.cache.size > MAX_CACHE) this.cache.delete(this.cache.keys().next().value as string);
        return result;
      })
      .finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }

  live(url: string, who: string): Promise<StreamLiveResult> {
    const ref = parseStreamRef(url);
    if (!isLiveSource(ref) || ref.platform === 'direct') throw new BadRequestException('Not a known channel');
    return this.cached(`live|${ref.platform}|${ref.id}`, LIVE_TTL_MS, who, () => lookupStreamLive(this.http, ref));
  }

  videos(url: string, who: string): Promise<StreamVideosResult> {
    const ref: StreamRef | null = parseStreamRef(url);
    if (!isChannelRef(ref)) throw new BadRequestException('Not a known channel');
    return this.cached(`videos|${ref.platform}|${ref.id}`, VIDEOS_TTL_MS, who, () => lookupStreamVideos(this.http, ref));
  }

  /** Öffentliche Freigabe: Adressen kommen aus dem gespeicherten Block, nicht vom Browser. */
  async share(
    dto: { pageId: string; blockId: string; what: 'live' | 'videos' },
    workspaceId: string,
    req: FastifyRequest,
  ): Promise<StreamLiveResult | StreamVideosResult> {
    const { page, share } = await this.shareService.getSharedPage({ pageId: dto.pageId } as any, workspaceId);
    const allowed = await this.shareService.isSharingAllowed(workspaceId, share.spaceId);
    if (!allowed) throw new NotFoundException('Shared page not found');
    await this.shareGuard.assertAccess({ id: share.id, workspaceId }, req);
    const attrs = findStreamBlock(page.content, dto.blockId);
    if (!attrs) throw new NotFoundException('Block not found');
    const who = `ip:${req.ip}`;
    return dto.what === 'live'
      ? this.live(String(attrs.source ?? ''), who)
      : this.videos(String(attrs.channelUrl || attrs.source || ''), who);
  }
}
