// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Fragt Twitch, YouTube und Odysee, ob ein Kanal gerade live ist und welche
 * Videos er hat, ohne Konto und ohne API-Schlüssel. Läuft auf dem LT4-Server
 * und in der Client-App; die eigentliche HTTP-Abfrage reicht der Aufrufer herein.
 * Die Anbieter dürfen das Format jederzeit ändern: Was sich nicht lesen lässt,
 * ist "unknown" und nie "offline".
 */
import type {
  StreamLiveResult,
  StreamLookupError,
  StreamRef,
  StreamVideo,
  StreamVideosResult,
} from './stream-player-utils';

export interface StreamHttpRequest {
  url: string;
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
}
export type StreamHttp = (req: StreamHttpRequest) => Promise<{ status: number; text: string }>;

/** Nur mit diesen Servern spricht die Abfrage. */
export const STREAM_API_HOSTS = [
  'www.youtube.com',
  'gql.twitch.tv',
  'api.na-backend.odysee.com',
  'api.odysee.live',
];

/** Kennung der Twitch-Webseite selbst, öffentlich und für alle gleich */
const TWITCH_CLIENT_ID = 'kimne78kx3ncx6brgo4mv6wki5h1ko';
const MAX_VIDEOS = 120;

class LookupError extends Error {
  constructor(readonly code: StreamLookupError) {
    super(code);
  }
}

function parseJson(text: string): any {
  try {
    return JSON.parse(text);
  } catch {
    throw new LookupError('unavailable');
  }
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 300) : undefined);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);

// ---- Twitch ----

async function twitch(http: StreamHttp, query: string, login: string): Promise<any> {
  const res = await http({
    url: 'https://gql.twitch.tv/gql',
    method: 'POST',
    headers: { 'client-id': TWITCH_CLIENT_ID, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables: { login } }),
  });
  if (res.status !== 200) throw new LookupError('unavailable');
  const data = parseJson(res.text)?.data;
  if (!data || !('user' in data)) throw new LookupError('unavailable');
  if (!data.user) throw new LookupError('not_found');
  return data.user;
}

async function twitchLive(http: StreamHttp, ref: StreamRef): Promise<Omit<StreamLiveResult, 'checkedAt'>> {
  const user = await twitch(
    http,
    'query($login:String!){user(login:$login){displayName broadcastSettings{title} stream{id type viewersCount game{displayName}}}}',
    ref.id,
  );
  if (!('stream' in user)) throw new LookupError('unavailable');
  return {
    status: user.stream ? 'live' : 'offline',
    channelName: str(user.displayName),
    title: user.stream ? str(user.broadcastSettings?.title) : undefined,
    category: str(user.stream?.game?.displayName),
    viewers: num(user.stream?.viewersCount),
  };
}

async function twitchVideos(http: StreamHttp, ref: StreamRef): Promise<StreamVideo[]> {
  const user = await twitch(
    http,
    'query($login:String!){user(login:$login){videos(first:100,sort:TIME){edges{node{id title lengthSeconds status}}}}}',
    ref.id,
  );
  if (!Array.isArray(user.videos?.edges)) throw new LookupError('unavailable');
  return user.videos.edges
    .map((e: any) => e?.node)
    .filter((n: any) => /^\d+$/.test(String(n?.id ?? '')) && n.status !== 'RECORDING')
    .map((n: any) => ({
      ref: { platform: 'twitch', kind: 'video', id: String(n.id) },
      title: str(n.title) ?? '',
      durationSec: num(n.lengthSeconds),
    }));
}

// ---- YouTube ----

/** Liest das JSON-Objekt hinter `name = {…}` aus dem Quelltext der Seite. */
export function extractPageJson(html: string, name: string): any {
  const re = new RegExp(`${name}\\s*(?:"\\])?\\s*=\\s*\\{`, 'g');
  for (let m = re.exec(html); m; m = re.exec(html)) {
    const begin = m.index + m[0].length - 1;
    let depth = 0;
    let inString = false;
    for (let i = begin; i < html.length; i++) {
      const c = html[i];
      if (inString) {
        if (c === '\\') i++;
        else if (c === '"') inString = false;
      } else if (c === '"') inString = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) {
        try {
          return JSON.parse(html.slice(begin, i + 1));
        } catch {
          break;
        }
      }
    }
  }
  return null;
}

async function youtubePage(http: StreamHttp, path: string): Promise<string> {
  const res = await http({
    url: `https://www.youtube.com/${path}`,
    // Ohne diesen Keks zeigt YouTube in der EU nur die Einwilligungsseite
    headers: { cookie: 'SOCS=CAI', 'accept-language': 'en' },
  });
  if (res.status === 404) throw new LookupError('not_found');
  if (res.status !== 200) throw new LookupError('unavailable');
  return res.text;
}

const ytPath = (id: string) =>
  id.startsWith('UC') ? `channel/${id}` : id.split('/').map((s) => encodeURIComponent(s).replace('%40', '@')).join('/');

/** Ergebnis aus der Seite "…/live" eines Kanals oder aus der Seite eines Videos. */
export function parseYoutubeLive(html: string): Omit<StreamLiveResult, 'checkedAt'> {
  const canonical = /<link rel="canonical" href="https?:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})/.exec(html)?.[1];
  const player = extractPageJson(html, 'ytInitialPlayerResponse');
  const details = player?.videoDetails;
  // Rechenzentren bekommen den Player-Teil oft nicht ("Bestätige, dass du kein Bot bist").
  // Die Seite drumherum mit Titel und Zuschauerzeile kommt trotzdem.
  const data = details ? null : extractPageJson(html, 'ytInitialData');
  const id: string | undefined = details?.videoId ?? canonical ?? data?.currentVideoEndpoint?.watchEndpoint?.videoId;
  if (!id) {
    // Kanalseite statt Video: gerade kein Stream. Alles andere ist keine richtige Antwort.
    const meta = data?.metadata?.channelMetadataRenderer;
    if (meta) return { status: 'offline', channelName: str(meta.title) };
    throw new LookupError('unavailable');
  }
  if (details) {
    const broadcast = player.microformat?.playerMicroformatRenderer?.liveBroadcastDetails;
    return liveVideo(
      id,
      !details.isUpcoming && (details.isLive === true || broadcast?.isLiveNow === true),
      details.title,
      details.author,
    );
  }
  const parts: any[] = data?.contents?.twoColumnWatchNextResults?.results?.results?.contents ?? [];
  const info = parts.find((c) => c?.videoPrimaryInfoRenderer)?.videoPrimaryInfoRenderer;
  const owner = parts.find((c) => c?.videoSecondaryInfoRenderer)?.videoSecondaryInfoRenderer?.owner?.videoOwnerRenderer;
  const views = info?.viewCount?.videoViewCountRenderer;
  if (!views) throw new LookupError('unavailable');
  // Geplante Streams tragen auch isLive, dort heißt es aber "12 waiting" und "Scheduled for …"
  const planned = /\bwaiting\b/i.test(runs(views.viewCount)) || /^(scheduled|premieres)\b/i.test(runs(info.dateText));
  return liveVideo(id, views.isLive === true && !planned, runs(info.title), runs(owner?.title));
}

const runs = (t: any): string =>
  t?.simpleText ?? (Array.isArray(t?.runs) ? t.runs.map((r: any) => r?.text ?? '').join('') : '');

const liveVideo = (id: string, live: boolean, title: unknown, author: unknown): Omit<StreamLiveResult, 'checkedAt'> => ({
  status: live ? 'live' : 'offline',
  channelName: str(author),
  title: live ? str(title) : undefined,
  video: live ? { platform: 'youtube', kind: 'video', id } : undefined,
});

function clock(text: string): number | undefined {
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/.exec(text.trim());
  return m ? Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : undefined;
}

/**
 * Videos aus dem Reiter "Videos" oder "Live" einer Kanalseite. Fehlt der Reiter,
 * zeigt YouTube die Startseite des Kanals mit Videos anderer Kanäle: dann nichts.
 * Laufende und geplante Streams haben keine Länge und fallen weg.
 */
export function parseYoutubeTab(html: string, tab: 'videos' | 'streams'): StreamVideo[] | null {
  const data = extractPageJson(html, 'ytInitialData');
  if (!data) return null;
  const tabs: any[] = data.contents?.twoColumnBrowseResultsRenderer?.tabs ?? [];
  const selected = tabs.map((t) => t?.tabRenderer).find((t) => t?.selected);
  const url: string = selected?.endpoint?.commandMetadata?.webCommandMetadata?.url ?? '';
  if (!selected || !url.endsWith(`/${tab}`)) return [];
  const out: StreamVideo[] = [];
  const firstClock = (node: any): number | undefined => {
    if (typeof node === 'string') return clock(node);
    if (!node || typeof node !== 'object') return undefined;
    for (const v of Object.values(node)) {
      const c = firstClock(v);
      if (c !== undefined) return c;
    }
    return undefined;
  };
  const walk = (node: any) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(walk);
    const lockup = node.lockupViewModel;
    const old = node.videoRenderer ?? node.gridVideoRenderer;
    if (lockup || old) {
      const id = lockup ? lockup.contentId : old.videoId;
      const durationSec = lockup ? firstClock(lockup.contentImage) : firstClock(old.lengthText ?? old.thumbnailOverlays);
      const title = lockup
        ? lockup.metadata?.lockupMetadataViewModel?.title?.content
        : (old.title?.runs?.[0]?.text ?? old.title?.simpleText);
      if (/^[\w-]{11}$/.test(id ?? '') && durationSec) {
        out.push({ ref: { platform: 'youtube', kind: 'video', id }, title: str(title) ?? '', durationSec });
      }
      return;
    }
    Object.values(node).forEach(walk);
  };
  walk(selected.content);
  return out;
}

const unescapeXml = (s: string) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

export function parseYoutubeFeed(xml: string): StreamVideo[] {
  return [...xml.matchAll(/<entry>([^]*?)<\/entry>/g)].flatMap(([, e]) => {
    const id = /<yt:videoId>([\w-]{11})<\/yt:videoId>/.exec(e)?.[1];
    return id
      ? [{ ref: { platform: 'youtube', kind: 'video', id } as StreamRef, title: unescapeXml(/<title>([^<]*)/.exec(e)?.[1] ?? '') }]
      : [];
  });
}

async function youtubeVideos(http: StreamHttp, ref: StreamRef): Promise<StreamVideo[]> {
  const path = ytPath(ref.id);
  const pages = await Promise.allSettled([youtubePage(http, `${path}/videos`), youtubePage(http, `${path}/streams`)]);
  const [videos, streams] = pages.map((p, i) =>
    p.status === 'fulfilled' ? parseYoutubeTab(p.value, i ? 'streams' : 'videos') : null,
  );
  const found = [...(videos ?? []), ...(streams ?? [])];
  if (found.length) return found;
  // Ersatz: der Feed des Kanals mit den letzten 15 Videos
  const html = pages.map((p) => (p.status === 'fulfilled' ? p.value : '')).join('');
  const channelId = ref.id.startsWith('UC') ? ref.id : /"externalId":"(UC[\w-]{22})"/.exec(html)?.[1];
  if (channelId) {
    const feed = await http({ url: `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}` });
    if (feed.status === 200) return parseYoutubeFeed(feed.text);
  }
  const failed = pages.find((p): p is PromiseRejectedResult => p.status === 'rejected');
  if (failed) throw failed.reason;
  if (!videos && !streams) throw new LookupError('unavailable');
  return [];
}

// ---- Odysee ----

async function odysee(http: StreamHttp, method: string, params: Record<string, unknown>): Promise<any> {
  const res = await http({
    url: `https://api.na-backend.odysee.com/api/v1/proxy?m=${method}`,
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (res.status !== 200) throw new LookupError('unavailable');
  const result = parseJson(res.text)?.result;
  if (!result) throw new LookupError('unavailable');
  return result;
}

/** Kanal (oder Kanal des Videos) mit voller ID */
async function odyseeChannel(http: StreamHttp, ref: StreamRef): Promise<{ claimId: string; name?: string }> {
  // "video/<claimId>" und "@kanal:1/video:2" -> lbry://video#… bzw. lbry://@kanal#1/video#2
  const url = `lbry://${/^[^@][^/]*\/[0-9a-f]{1,40}$/.test(ref.id) ? ref.id.replace('/', '#') : ref.id.replace(/:/g, '#')}`;
  const claim = (await odysee(http, 'resolve', { urls: [url] }))[url];
  if (!claim || claim.error) {
    if (claim?.error && claim.error.name !== 'NOT_FOUND') throw new LookupError('unavailable');
    throw new LookupError('not_found');
  }
  const channel = claim.value_type === 'channel' ? claim : claim.signing_channel;
  if (!/^[0-9a-f]{40}$/.test(channel?.claim_id ?? '')) throw new LookupError('not_found');
  return { claimId: channel.claim_id, name: str(channel.value?.title) ?? str(channel.name) };
}

async function odyseeLive(http: StreamHttp, ref: StreamRef): Promise<Omit<StreamLiveResult, 'checkedAt'>> {
  const channel = await odyseeChannel(http, ref);
  const res = await http({ url: `https://api.odysee.live/livestream/is_live?channel_claim_id=${channel.claimId}` });
  // Kanäle, die noch nie gestreamt haben, kennt der Dienst nicht
  if (res.status === 404) return { status: 'offline', channelName: channel.name };
  if (res.status !== 200) throw new LookupError('unavailable');
  const data = parseJson(res.text)?.data;
  if (!data || typeof data.Live !== 'boolean') throw new LookupError('unavailable');
  if (!data.Live) return { status: 'offline', channelName: channel.name };
  const claim = data.ActiveClaim;
  const path = /^lbry:\/\/([^?]+)$/.exec(claim?.CanonicalURL ?? '')?.[1]?.replace(/#/g, ':');
  if (!path) throw new LookupError('unavailable');
  return {
    status: 'live',
    channelName: channel.name,
    title: str(claim.Title) ?? path.split('/').pop()?.split(':')[0],
    viewers: num(data.ViewerCount),
    video: { platform: 'odysee', kind: 'video', id: path },
  };
}

async function odyseeVideos(http: StreamHttp, ref: StreamRef): Promise<StreamVideo[]> {
  const { claimId } = await odyseeChannel(http, ref);
  const result = await odysee(http, 'claim_search', {
    channel_ids: [claimId],
    claim_type: ['stream'],
    stream_types: ['video'],
    fee_amount: '<=0',
    order_by: ['release_time'],
    no_totals: true,
    page: 1,
    page_size: 50,
  });
  if (!Array.isArray(result.items)) throw new LookupError('unavailable');
  return result.items
    .filter((c: any) => typeof c?.name === 'string' && /^[0-9a-f]{40}$/.test(c.claim_id ?? ''))
    .map((c: any) => ({
      ref: { platform: 'odysee', kind: 'video', id: `${c.name}/${c.claim_id}` },
      title: str(c.value?.title) ?? c.name,
      durationSec: num(c.value?.video?.duration),
    }));
}

// ---- Einstieg ----

const codeOf = (e: unknown): StreamLookupError => (e instanceof LookupError ? e.code : 'unavailable');

export async function lookupStreamLive(http: StreamHttp, ref: StreamRef): Promise<StreamLiveResult> {
  const checkedAt = new Date().toISOString();
  try {
    if (ref.platform === 'twitch' && ref.kind === 'channel') return { ...(await twitchLive(http, ref)), checkedAt };
    if (ref.platform === 'odysee') return { ...(await odyseeLive(http, ref)), checkedAt };
    if (ref.platform === 'youtube') {
      const path = ref.kind === 'video' ? `watch?v=${ref.id}` : `${ytPath(ref.id)}/live`;
      return { ...parseYoutubeLive(await youtubePage(http, path)), checkedAt };
    }
    return { status: 'unknown', error: 'invalid', checkedAt };
  } catch (e) {
    return { status: 'unknown', error: codeOf(e), checkedAt };
  }
}

export async function lookupStreamVideos(http: StreamHttp, ref: StreamRef): Promise<StreamVideosResult> {
  if (ref.kind !== 'channel') return { videos: [], error: 'invalid' };
  try {
    const load = { twitch: twitchVideos, youtube: youtubeVideos, odysee: odyseeVideos }[ref.platform as 'twitch'];
    const seen = new Set<string>();
    const videos = (await load(http, ref)).filter((v) => !seen.has(v.ref.id) && seen.add(v.ref.id));
    return { videos: videos.slice(0, MAX_VIDEOS) };
  } catch (e) {
    return { videos: [], error: codeOf(e) };
  }
}
