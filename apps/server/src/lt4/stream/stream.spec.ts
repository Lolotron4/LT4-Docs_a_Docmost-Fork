// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
import {
  parseStreamLinks,
  parseStreamRef,
  parseYoutubeLive,
  parseYoutubeTab,
  pickStreamVideo,
  streamEmbedUrl,
  streamPageUrl,
} from '@docmost/editor-ext';
import { generateJSON } from '../../common/helpers/prosemirror/html';
import { tiptapExtensions } from '../../collaboration/collaboration.util';
import { StreamService, findStreamBlock } from './stream.service';

const CLAIM = 'a'.repeat(40);
const VIDEO = 'b'.repeat(40);
const UC = `UC${'x'.repeat(22)}`;
const ref = (platform: string, kind: string, id: string, start?: number) =>
  start ? { platform, kind, id, start } : { platform, kind, id };

describe('parseStreamRef', () => {
  it.each([
    ['twitch.tv/Gronkh', ref('twitch', 'channel', 'gronkh')],
    ['https://m.twitch.tv/gronkh/videos', ref('twitch', 'channel', 'gronkh')],
    ['https://www.twitch.tv/videos/123456789?t=1h2m3s', ref('twitch', 'video', '123456789', 3723)],
    ['https://player.twitch.tv/?video=v123456789&parent=x.de', ref('twitch', 'video', '123456789')],
    ['https://www.twitch.tv/gronkh/clip/Lustiger-Clip_1', ref('twitch', 'clip', 'Lustiger-Clip_1')],
    ['https://youtu.be/dQw4w9WgXcQ?t=43', ref('youtube', 'video', 'dQw4w9WgXcQ', 43)],
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1', ref('youtube', 'video', 'dQw4w9WgXcQ')],
    ['youtube.com/@Gronkh/streams', ref('youtube', 'channel', '@Gronkh')],
    ['https://www.youtube.com/@K%C3%BCche', ref('youtube', 'channel', '@Küche')],
    [`https://www.youtube.com/channel/${UC}/live`, ref('youtube', 'channel', UC)],
    ['https://www.youtube.com/c/Name', ref('youtube', 'channel', 'c/Name')],
    ['https://odysee.com/@Odysee:8', ref('odysee', 'channel', '@Odysee:8')],
    ['https://odysee.com/@Odysee:8/video:1?r=abc', ref('odysee', 'video', '@Odysee:8/video:1')],
    ['https://odysee.com/%24/embed/%40Odysee%3A8%2Fvideo%3A1', ref('odysee', 'video', '@Odysee:8/video:1')],
    [`https://odysee.com/$/embed/video/${VIDEO}`, ref('odysee', 'video', `video/${VIDEO}`)],
    ['https://live.example.de/hls/a.m3u8', ref('direct', 'video', 'https://live.example.de/hls/a.m3u8')],
  ])('%s', (url, want) => {
    expect(parseStreamRef(url)).toEqual(want);
    // Die gebaute Seitenadresse führt wieder zum selben Ziel
    expect(parseStreamRef(streamPageUrl(want as any))).toMatchObject({ platform: want.platform, kind: want.kind });
  });

  it.each(['', 'gronkh', 'javascript:alert(1)', 'rtmp://a.de/live', 'https://www.twitch.tv/directory', 'https://www.youtube.com/', 'https://odysee.com/$/latest'])(
    'lehnt %p ab',
    (url) => expect(parseStreamRef(url)).toBeNull(),
  );
});

describe('Hilfen', () => {
  const o = { autoplay: true, muted: true, parent: 'docs.example.de', origin: 'https://docs.example.de' };
  it('baut die Adressen zum Einbetten', () => {
    expect(streamEmbedUrl(parseStreamRef('twitch.tv/gronkh')!, o)).toBe(
      'https://player.twitch.tv/?channel=gronkh&parent=docs.example.de&autoplay=true&muted=true',
    );
    expect(streamEmbedUrl(parseStreamRef('youtu.be/dQw4w9WgXcQ')!, { ...o, loop: true })).toContain('loop=1&playlist=dQw4w9WgXcQ');
    expect(streamEmbedUrl(parseStreamRef('youtube.com/@x')!, o)).toBeNull();
    expect(streamEmbedUrl(parseStreamRef('https://odysee.com/@Odysee:8/video:1')!, o)).toBe(
      'https://odysee.com/$/embed/@Odysee:8/video:1?autoplay=1',
    );
  });

  it('liest Links mit und ohne Namen', () => {
    expect(parseStreamLinks('twitch.tv/a\nUnser Discord: https://discord.gg/x\n\njavascript:alert(1)\nnur Text\nhttps://www.youtube.com/@a')).toEqual([
      { label: 'Twitch', url: 'https://twitch.tv/a' },
      { label: 'Unser Discord', url: 'https://discord.gg/x' },
      { label: 'YouTube', url: 'https://www.youtube.com/@a' },
    ]);
  });

  it('zeigt nicht zweimal dasselbe Video', () => {
    const v = ['1', '2', '3'].map((id) => ({ ref: { platform: 'twitch', kind: 'video', id } as const, title: id }));
    expect(pickStreamVideo(v, ['1', '2'], () => 0)!.ref.id).toBe('3');
    expect(pickStreamVideo(v, ['1', '2', '3'], () => 0.99)!.ref.id).toBe('2');
    expect(pickStreamVideo(v.slice(0, 1), ['1'])!.ref.id).toBe('1');
    expect(pickStreamVideo([], [])).toBeNull();
  });
});

const watch = (details: object, extra = '') =>
  `<link rel="canonical" href="https://www.youtube.com/watch?v=dQw4w9WgXcQ">${extra}<script>var ytInitialPlayerResponse = ${JSON.stringify({
    videoDetails: { videoId: 'dQw4w9WgXcQ', title: 'Ein "Stream" };', author: 'Kanal', ...details },
  })};var x = {};</script>`;
const page = (data: object) => `<script>var ytInitialData = ${JSON.stringify(data)};</script>`;
const channelPage = page({ metadata: { channelMetadataRenderer: { title: 'Kanal' } } });
const tab = (url: string, content: object) =>
  page({ contents: { twoColumnBrowseResultsRenderer: { tabs: [{ tabRenderer: {} }, { tabRenderer: { selected: true, endpoint: { commandMetadata: { webCommandMetadata: { url } } }, content } }] } } });
const lockup = (contentId: string, badge: string) => ({
  richItemRenderer: {
    content: {
      lockupViewModel: {
        contentId,
        contentImage: { thumbnailViewModel: { overlays: [{ badge: { text: badge } }] } },
        metadata: { lockupMetadataViewModel: { title: { content: `Titel ${contentId}` } } },
      },
    },
  },
});

describe('YouTube', () => {
  it('erkennt live, geplant und offline', () => {
    expect(parseYoutubeLive(watch({ isLive: true }))).toMatchObject({ status: 'live', title: 'Ein "Stream" };', video: { id: 'dQw4w9WgXcQ' } });
    expect(parseYoutubeLive(watch({ isLive: true, isUpcoming: true })).status).toBe('offline');
    expect(parseYoutubeLive(watch({})).status).toBe('offline');
    expect(parseYoutubeLive(channelPage)).toMatchObject({ status: 'offline', channelName: 'Kanal' });
  });

  it('kommt ohne den Player-Teil aus (Bot-Prüfung)', () => {
    const bot = (count: string, date: string) =>
      `<link rel="canonical" href="undefined"><script>var ytInitialPlayerResponse = {"playabilityStatus":{"status":"LOGIN_REQUIRED"}};</script>${page({
        currentVideoEndpoint: { watchEndpoint: { videoId: '4t4AQ15yj1M' } },
        contents: {
          twoColumnWatchNextResults: {
            results: {
              results: {
                contents: [
                  {
                    videoPrimaryInfoRenderer: {
                      title: { runs: [{ text: 'lofi ' }, { text: 'radio' }] },
                      viewCount: { videoViewCountRenderer: { viewCount: { runs: [{ text: '2,145' }, { text: count }] }, isLive: true } },
                      dateText: { simpleText: date },
                    },
                  },
                  { videoSecondaryInfoRenderer: { owner: { videoOwnerRenderer: { title: { runs: [{ text: 'Lofi Girl' }] } } } } },
                ],
              },
            },
          },
        },
      })}`;
    expect(parseYoutubeLive(bot(' watching now', 'Started streaming on Dec 1, 2026'))).toEqual({
      status: 'live',
      title: 'lofi radio',
      channelName: 'Lofi Girl',
      video: { platform: 'youtube', kind: 'video', id: '4t4AQ15yj1M' },
    });
    expect(parseYoutubeLive(bot(' waiting', 'Scheduled for Jan 3, 2027')).status).toBe('offline');
  });

  it('hält eine fremde Seite nicht für offline', () => {
    expect(() => parseYoutubeLive('<html>Before you continue to YouTube</html>')).toThrow();
  });

  it('nimmt nur fertige Videos aus dem richtigen Reiter', () => {
    const items = { richGridRenderer: { contents: [lockup('aaaaaaaaaaa', '12:34'), lockup('bbbbbbbbbbb', 'LIVE'), lockup('ccccccccccc', '1:02:03')] } };
    const videos = parseYoutubeTab(tab('/@x/videos', items), 'videos')!;
    expect(videos.map((v) => [v.ref.id, v.durationSec])).toEqual([['aaaaaaaaaaa', 754], ['ccccccccccc', 3723]]);
    expect(parseYoutubeTab(tab('/@x/featured', items), 'videos')).toEqual([]);
  });
});

describe('StreamService', () => {
  const setup = (answer: (url: string, body: any) => { status?: number; text: string; location?: string }) => {
    const calls: string[] = [];
    const fetchFn = jest.fn(async (url: string, init: any) => {
      calls.push(url);
      const a = answer(url, init.body ? JSON.parse(init.body) : null);
      return new Response(a.text, { status: a.status ?? 200, headers: a.location ? { location: a.location } : {} });
    });
    const agents = { lease: jest.fn(async () => ({ dispatcher: undefined, release: async () => undefined })) };
    const shares = {
      getSharedPage: async () => ({
        page: { content: { type: 'doc', content: [{ type: 'streamPlayer', attrs: { blockId: 'b1', source: 'twitch.tv/aus_dem_block' } }] } },
        share: { id: 's', spaceId: 'sp' },
      }),
      isSharingAllowed: async () => true,
    };
    const guard = { assertAccess: jest.fn(async () => undefined) };
    return { service: new StreamService(agents as any, shares as any, guard as any, fetchFn as any), calls, fetchFn, guard };
  };
  const json = (v: unknown) => ({ text: JSON.stringify(v) });

  it('fragt Twitch nur einmal für alle', async () => {
    const { service, fetchFn } = setup(() =>
      json({ data: { user: { displayName: 'Gronkh', broadcastSettings: { title: 'Hallo' }, stream: { id: '1', viewersCount: 12, game: null } } } }),
    );
    const [a] = await Promise.all([service.live('twitch.tv/gronkh', 'u:1'), service.live('https://twitch.tv/Gronkh', 'u:2')]);
    await service.live('twitch.tv/gronkh', 'u:3');
    expect(a).toMatchObject({ status: 'live', title: 'Hallo', viewers: 12, channelName: 'Gronkh' });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('unterscheidet offline, unbekannter Kanal und Störung', async () => {
    const live = (a: any) => setup(() => a).service.live('twitch.tv/gronkh', 'u');
    expect(await live(json({ data: { user: { displayName: 'G', stream: null } } }))).toMatchObject({ status: 'offline' });
    expect(await live(json({ data: { user: null } }))).toMatchObject({ status: 'unknown', error: 'not_found' });
    expect(await live(json({ errors: [{ message: 'x' }] }))).toMatchObject({ status: 'unknown', error: 'unavailable' });
    expect(await live({ status: 503, text: '' })).toMatchObject({ status: 'unknown', error: 'unavailable' });
  });

  it('findet Stream und Videos auf Odysee', async () => {
    const { service } = setup((url, body) => {
      if (url.includes('is_live')) {
        expect(url).toContain(CLAIM);
        return json({ success: true, data: { Live: true, ViewerCount: 3, ActiveClaim: { CanonicalURL: 'lbry://@Odysee#8/jetzt#1' } } });
      }
      if (body.method === 'resolve') {
        expect(body.params.urls).toEqual(['lbry://@Odysee#8']);
        return json({ result: { 'lbry://@Odysee#8': { claim_id: CLAIM, value_type: 'channel', value: { title: 'Odysee' } } } });
      }
      expect(body.params.channel_ids).toEqual([CLAIM]);
      return json({ result: { items: [{ name: 'video', claim_id: VIDEO, value: { title: 'V', video: { duration: 9 } } }] } });
    });
    expect(await service.live('odysee.com/@Odysee:8', 'u')).toMatchObject({ status: 'live', video: { id: '@Odysee:8/jetzt:1' } });
    expect((await service.videos('odysee.com/@Odysee:8', 'u')).videos).toEqual([
      { ref: { platform: 'odysee', kind: 'video', id: `video/${VIDEO}` }, title: 'V', durationSec: 9 },
    ]);
  });

  it('nimmt bei YouTube den Feed, wenn die Seite nichts hergibt', async () => {
    const { service, calls } = setup((url) =>
      url.includes('feeds')
        ? { text: '<feed><title>K</title><entry><yt:videoId>aaaaaaaaaaa</yt:videoId><title>A &amp; B</title></entry></feed>' }
        : { text: `"externalId":"${UC}"` },
    );
    const { videos } = await service.videos('youtube.com/@x', 'u');
    expect(videos).toEqual([{ ref: { platform: 'youtube', kind: 'video', id: 'aaaaaaaaaaa' }, title: 'A & B' }]);
    expect(calls).toContain(`https://www.youtube.com/feeds/videos.xml?channel_id=${UC}`);
  });

  it('folgt keiner Weiterleitung zu fremden Servern', async () => {
    const { service, calls } = setup(() => ({ status: 302, text: '', location: 'http://127.0.0.1/geheim' }));
    expect(await service.live('youtube.com/@x', 'u')).toMatchObject({ status: 'unknown' });
    expect(calls).toEqual(['https://www.youtube.com/@x/live']);
  });

  it('nimmt auf Freigaben die Adresse aus der Seite', async () => {
    const { service, guard } = setup((_u, body) => json({ data: { user: { displayName: body.variables.login, stream: null } } }));
    const r = await service.share({ pageId: 'p', blockId: 'b1', what: 'live' }, 'w', { ip: '1.1.1.1' } as any);
    expect(r).toMatchObject({ channelName: 'aus_dem_block' });
    expect(guard.assertAccess).toHaveBeenCalled();
    await expect(service.share({ pageId: 'p', blockId: 'fremd', what: 'live' }, 'w', { ip: '1' } as any)).rejects.toThrow();
  });
});

it('Knoten: gefährliche Adressen fallen beim Einlesen weg', () => {
  const html =
    '<div data-type="streamPlayer" data-block-id="b" data-source="javascript:alert(1)" data-video-url="https://youtu.be/dQw4w9WgXcQ" data-src="https://fremd.example/x.mp4" data-muted="false"></div>';
  const doc = generateJSON(html, tiptapExtensions as any);
  expect(findStreamBlock(doc, 'b')).toMatchObject({ source: '', videoUrl: 'https://youtu.be/dQw4w9WgXcQ', src: '', muted: false, autoplay: true });
});
