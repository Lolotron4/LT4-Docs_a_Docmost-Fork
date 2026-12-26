// LT4-Fork: Tests für den Musik-Player (Wiedergabelisten, ICY-Metadaten, Knoten, Anhänge).
import * as http from 'node:http';
import { AddressInfo } from 'node:net';
import { Agent } from 'undici';
import {
  nextPosition,
  normalizeStreamUrl,
  parseIcyStreamTitle,
  parsePlaylistText,
  prevPosition,
  shuffledOrder,
  titleFromFileName,
  musicPlayerToPlainText,
  normalizeMusicTrack,
  sharedExpected,
  isMusicCoverFile,
  pruneMusicCovers,
  withMusicCover,
  musicListTracks,
  normalizeMusicPlaylists,
  pruneMusicPlaylists,
} from '@docmost/editor-ext';
import { htmlToJson, jsonToHtml, jsonToNode } from '../../collaboration/collaboration.util';
import { getAttachmentIds, replaceAttachmentIds } from '../../common/helpers/prosemirror/utils';
import { classifyContentType, extractIcyMeta, isHlsText, MusicService } from './music.service';

describe('Musik-Player: Hilfsfunktionen', () => {
  it('prüft Stream-Adressen', () => {
    expect(normalizeStreamUrl('stream.example.org/live.mp3')).toBe('https://stream.example.org/live.mp3');
    expect(normalizeStreamUrl('http://radio.example.org:8000/stream')).toBe('http://radio.example.org:8000/stream');
    expect(normalizeStreamUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeStreamUrl('ftp://x.org/a.mp3')).toBeNull();
    expect(normalizeStreamUrl('https://user:pw@x.org/a.mp3')).toBeNull();
    expect(normalizeStreamUrl('')).toBeNull();
  });

  it('liest M3U, PLS und XSPF', () => {
    const m3u = '#EXTM3U\n#EXTINF:-1,Schulradio\nhttps://a.example.org/live.mp3\n\nrelativ.aac\n';
    expect(parsePlaylistText(m3u, 'https://a.example.org/list/radio.m3u')).toEqual([
      { url: 'https://a.example.org/live.mp3', title: 'Schulradio' },
      { url: 'https://a.example.org/list/relativ.aac', title: '' },
    ]);
    const pls = '[playlist]\nNumberOfEntries=2\nFile2=https://b.example.org/2\nTitle2=Zwei\nFile1=https://b.example.org/1\nTitle1=Eins\n';
    expect(parsePlaylistText(pls)).toEqual([
      { url: 'https://b.example.org/1', title: 'Eins' },
      { url: 'https://b.example.org/2', title: 'Zwei' },
    ]);
    const xspf = '<playlist><trackList><track><location>https://c.example.org/x.ogg</location></track></trackList></playlist>';
    expect(parsePlaylistText(xspf)).toEqual([{ url: 'https://c.example.org/x.ogg', title: '' }]);
    expect(parsePlaylistText('javascript:alert(1)\nfile:///etc/passwd')).toEqual([]);
  });

  it('erkennt HLS und Inhaltstypen', () => {
    expect(isHlsText('#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:6\nseg1.ts')).toBe(true);
    expect(isHlsText('#EXTM3U\n#EXTINF:-1,Radio\nhttps://x/y.mp3')).toBe(false);
    expect(classifyContentType('audio/mpeg', 'https://x/live')).toBe('audio');
    expect(classifyContentType('audio/x-scpls', 'https://x/a')).toBe('playlist');
    expect(classifyContentType('text/plain', 'https://x/radio.m3u')).toBe('playlist');
    expect(classifyContentType('text/html', 'https://x/')).toBe('unknown');
  });

  it('liest ICY-Metadaten', () => {
    const meta = "StreamTitle='Band - Lied';StreamUrl='';";
    const padded = Buffer.alloc(Math.ceil(meta.length / 16) * 16);
    padded.write(meta);
    const buf = Buffer.concat([Buffer.alloc(8, 1), Buffer.from([padded.length / 16]), padded]);
    expect(parseIcyStreamTitle(extractIcyMeta(buf, 8)!)).toBe('Band - Lied');
    expect(extractIcyMeta(buf.subarray(0, 12), 8)).toBeNull();
    expect(extractIcyMeta(Buffer.concat([Buffer.alloc(8), Buffer.from([0])]), 8)).toBe('');
  });

  it('Reihenfolge, Weiter/Zurück, Zufall', () => {
    expect(nextPosition(0, 3, 'off', false)).toBe(1);
    expect(nextPosition(2, 3, 'off', false)).toBe(-1);
    expect(nextPosition(2, 3, 'all', false)).toBe(0);
    expect(nextPosition(1, 3, 'one', false)).toBe(1);
    expect(nextPosition(2, 3, 'one', true)).toBe(0);
    expect(prevPosition(0, 3, 'off')).toBe(0);
    expect(prevPosition(0, 3, 'all')).toBe(2);
    const order = shuffledOrder(10, 4);
    expect(order[0]).toBe(4);
    expect([...order].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('Titel aus Dateinamen', () => {
    expect(titleFromFileName('01 - Die Band - Mein_Lied.mp3')).toEqual({ artist: 'Die Band', name: 'Mein Lied' });
    expect(titleFromFileName('Pausenmusik.ogg')).toEqual({ artist: '', name: 'Pausenmusik' });
  });
});

describe('Musik-Player: Knoten und Anhänge', () => {
  const doc = {
    type: 'doc',
    content: [
      {
        type: 'musicPlayer',
        attrs: { playerId: 'p1', title: 'Pausenmusik', shuffle: true, repeat: 'all', autoNext: true, allowDownload: false },
        content: [
          {
            type: 'musicTrack',
            attrs: {
              trackId: 't1',
              kind: 'file',
              src: '/api/files/0193b1a4-1111-7000-8000-000000000001/lied.mp3',
              attachmentId: '0193b1a4-1111-7000-8000-000000000001',
              name: 'Lied',
              artist: 'Band',
              fileName: 'lied.mp3',
              mime: 'audio/mpeg',
              size: 1234,
              durationSec: 183,
            },
          },
          {
            type: 'musicTrack',
            attrs: { trackId: 't2', kind: 'stream', src: 'https://radio.example.org/live.mp3', name: 'Schulradio' },
          },
        ],
      },
    ],
  };

  it('übersteht HTML hin und zurück', () => {
    const html = jsonToHtml(doc);
    expect(html).toContain('data-type="musicPlayer"');
    const back = htmlToJson(html);
    const player = back.content[0];
    expect(player.type).toBe('musicPlayer');
    expect(player.attrs).toMatchObject({ playerId: 'p1', title: 'Pausenmusik', shuffle: true, repeat: 'all', allowDownload: false });
    expect(player.content).toHaveLength(2);
    expect(player.content[0].attrs).toMatchObject({ kind: 'file', attachmentId: '0193b1a4-1111-7000-8000-000000000001', durationSec: 183, artist: 'Band' });
    expect(player.content[1].attrs).toMatchObject({ kind: 'stream', src: 'https://radio.example.org/live.mp3' });
  });

  it('verwirft gefährliche Adressen beim Einlesen', () => {
    const html = '<div data-type="musicPlayer"><div data-type="musicTrack" data-kind="stream" data-src="javascript:alert(1)"></div></div>';
    const back = htmlToJson(html);
    expect(back.content[0].content[0].attrs.src).toBe('');
  });

  it('meldet Datei-Titel als Anhänge (Freigaben, Kopieren, Export)', () => {
    expect(getAttachmentIds(doc)).toEqual(['0193b1a4-1111-7000-8000-000000000001']);
    expect(jsonToNode(doc).textContent).toBe('');
  });

  it('Text für Suche und Export', () => {
    const text = musicPlayerToPlainText('Pausenmusik', doc.content[0].content.map((c) => normalizeMusicTrack(c.attrs as any)));
    expect(text).toContain('1. Band – Lied (3:03)');
    expect(text).toContain('[Stream: https://radio.example.org/live.mp3]');
  });
});

describe('Musik-Player: Albumbild', () => {
  const listId = '0193b1a4-1111-7000-8000-00000000000a';
  const trackImgId = '0193b1a4-1111-7000-8000-00000000000b';
  const doc = {
    type: 'doc',
    content: [
      {
        type: 'musicPlayer',
        attrs: { playerId: 'p1', title: 'Album' },
        content: [
          { type: 'musicTrack', attrs: { trackId: 't1', kind: 'stream', src: 'https://radio.example.org/live.mp3', name: 'Radio' } },
          { type: 'musicCover', attrs: { trackId: '', src: `/api/files/${listId}/album.png`, attachmentId: listId } },
          { type: 'musicCover', attrs: { trackId: 't1', src: `/api/files/${trackImgId}/titel.png`, attachmentId: trackImgId } },
        ],
      },
    ],
  };

  it('übersteht HTML hin und zurück und zählt als Anhang', () => {
    const back = htmlToJson(jsonToHtml(doc));
    expect(back.content[0].content.slice(1)).toMatchObject([
      { type: 'musicCover', attrs: { trackId: '', src: `/api/files/${listId}/album.png`, attachmentId: listId } },
      { type: 'musicCover', attrs: { trackId: 't1', src: `/api/files/${trackImgId}/titel.png`, attachmentId: trackImgId } },
    ]);
    expect(getAttachmentIds(doc)).toEqual([listId, trackImgId]);
  });

  it('bekommt beim Kopieren der Seite die neue Datei', () => {
    const newId = '0193b1a4-1111-7000-8000-00000000000c';
    const copy = replaceAttachmentIds(doc, new Map([[listId, newId]]));
    expect(copy.content[0].content[1].attrs).toEqual({ trackId: '', src: `/api/files/${newId}/album.png`, attachmentId: newId });
  });

  it('setzt, ersetzt und entfernt Bilder', () => {
    const list = withMusicCover([], '', { src: 'a', attachmentId: '1' });
    const both = withMusicCover(list, 't1', { src: 'b', attachmentId: '2' });
    expect(withMusicCover(both, '', { src: 'c', attachmentId: '3' }).map((c) => c.src).sort()).toEqual(['b', 'c']);
    expect(withMusicCover(both, '', null).map((c) => c.src)).toEqual(['b']);
    // Titel t1 gelöscht: nur das Bild der Liste bleibt
    expect(pruneMusicCovers(both, [{ trackId: 't2' }]).map((c) => c.src)).toEqual(['a']);
  });

  it('nimmt nur gängige Bildformate', () => {
    expect(isMusicCoverFile({ name: 'a.png', type: 'image/png' })).toBe(true);
    expect(isMusicCoverFile({ name: 'a.JPG', type: '' })).toBe(true);
    expect(isMusicCoverFile({ name: 'a.svg', type: 'image/svg+xml' })).toBe(false);
    expect(isMusicCoverFile({ name: 'a.mp3', type: 'audio/mpeg' })).toBe(false);
  });
});

describe('Musik-Player: Stream-Prüfung über HTTP', () => {
  let server: http.Server;
  let base = '';
  const service = new MusicService(
    { lease: async () => ({ dispatcher: new Agent(), release: async () => undefined }) } as any,
  );

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      if (req.url === '/live') {
        const meta = "StreamTitle='Künstler - Titel';";
        const block = Buffer.alloc(Math.ceil(meta.length / 16) * 16);
        block.write(meta, 'utf8');
        res.writeHead(200, { 'content-type': 'audio/mpeg', 'icy-name': 'Testradio', 'icy-br': '128', 'icy-metaint': '1000' });
        res.write(Buffer.alloc(1000, 0xff));
        res.write(Buffer.from([block.length / 16]));
        res.write(block);
        const timer = setInterval(() => res.write(Buffer.alloc(1000, 0xff)), 50);
        req.on('close', () => clearInterval(timer));
        return;
      }
      if (req.url === '/radio.pls') {
        res.writeHead(200, { 'content-type': 'audio/x-scpls' });
        res.end(`[playlist]\nFile1=${base}/live\nTitle1=Live\n`);
        return;
      }
      if (req.url === '/weiter') {
        res.writeHead(302, { location: '/live' });
        res.end();
        return;
      }
      if (req.url === '/hls.m3u8') {
        res.writeHead(200, { 'content-type': 'application/vnd.apple.mpegurl' });
        res.end('#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:6\nseg.ts\n');
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('<html></html>');
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((r) => server.close(() => r()));
  });

  it('erkennt einen Audio-Stream mit Sendername', async () => {
    const info = await service.inspect(`${base}/weiter`, 'u:test');
    expect(info).toMatchObject({ kind: 'audio', url: `${base}/live`, name: 'Testradio', bitrate: 128, icyMeta: true });
  });

  it('löst eine PLS-Liste auf und erkennt HLS', async () => {
    const info = await service.inspect(`${base}/radio.pls`, 'u:test');
    expect(info.kind).toBe('playlist');
    expect(info.entries).toEqual([{ url: `${base}/live`, title: 'Live' }]);
    expect((await service.inspect(`${base}/hls.m3u8`, 'u:test')).kind).toBe('hls');
    expect((await service.inspect(`${base}/seite`, 'u:test')).kind).toBe('unknown');
  });

  it('liest den laufenden Titel', async () => {
    expect(await service.nowPlaying(`${base}/live`, 'u:test')).toEqual({ title: 'Künstler - Titel' });
  });
});

describe('Musik-Player: gemeinsame Wiedergabe', () => {
  const tr = (id: string, d: number, kind: 'file' | 'stream' = 'file') => normalizeMusicTrack({ trackId: id, kind, durationSec: d });
  const T0 = 1_000_000;
  const list = [tr('a', 60), tr('b', 30), tr('c', 90)];
  const st = (id: string, status: any, pos: number, at: number) => ({ sharedTrackId: id, sharedStatus: status, sharedPos: pos, sharedAt: at + T0 });

  it('rechnet Stelle und Titelwechsel aus', () => {
    expect(sharedExpected(st('a', 'playing', 10, 0), list, 'off', true, T0 + 20_000)).toEqual({ index: 0, pos: 30, playing: true });
    expect(sharedExpected(st('a', 'playing', 0, 0), list, 'off', true, T0 + 75_000)).toEqual({ index: 1, pos: 15, playing: true });
    expect(sharedExpected(st('a', 'playing', 0, 0), list, 'off', true, T0 + 500_000)).toEqual({ index: 2, pos: 90, playing: false });
    expect(sharedExpected(st('a', 'playing', 0, 0), list, 'all', true, T0 + 185_000)).toEqual({ index: 0, pos: 5, playing: true });
    expect(sharedExpected(st('b', 'playing', 0, 0), list, 'one', true, T0 + 35_000)).toEqual({ index: 1, pos: 5, playing: true });
    expect(sharedExpected(st('a', 'playing', 0, 0), list, 'off', false, T0 + 70_000)).toEqual({ index: 0, pos: 60, playing: false });
  });

  it('Pause, Stopp, gelöschte Titel, Streams', () => {
    expect(sharedExpected(st('b', 'paused', 12, 0), list, 'off', true, T0 + 99_000)).toEqual({ index: 1, pos: 12, playing: false });
    expect(sharedExpected(st('b', 'stopped', 0, 0), list, 'off', true, T0 + 1)).toBeNull();
    expect(sharedExpected(st('weg', 'playing', 0, 0), list, 'off', true, T0 + 1)).toBeNull();
    expect(sharedExpected(st('s', 'playing', 0, 0), [tr('s', 0, 'stream')], 'off', true, T0 + 9e9)?.index).toBe(0);
  });
});

describe('Musik-Player: Playlisten', () => {
  const tracks = ['a', 'b', 'c'].map((id) => normalizeMusicTrack({ trackId: id, name: id.toUpperCase() }));
  const lists = [{ id: 'p1', name: 'Ruhig', trackIds: ['c', 'weg', 'a'] }];
  const ids = (l: { trackId: string }[]) => l.map((t) => t.trackId);

  it('räumt beliebige Daten auf', () => {
    expect(
      normalizeMusicPlaylists([
        { id: 'p1', name: '  Rock ', trackIds: ['a', 'a', 5, ''] },
        { id: 'p1', name: 'doppelt', trackIds: [] },
        null,
        { id: 'p2' },
      ]),
    ).toEqual([
      { id: 'p1', name: 'Rock', trackIds: ['a'] },
      { id: 'p2', name: 'Playlist', trackIds: [] },
    ]);
    expect(normalizeMusicPlaylists('kein json')).toEqual([]);
    expect(normalizeMusicPlaylists(undefined)).toEqual([]);
  });

  it('liefert die Titel in der Reihenfolge der Playlist, gelöschte fehlen', () => {
    expect(ids(musicListTracks('p1', lists, tracks))).toEqual(['c', 'a']);
    expect(ids(musicListTracks('', lists, tracks))).toEqual(['a', 'b', 'c']);
    expect(ids(musicListTracks('gibt-es-nicht', lists, tracks))).toEqual(['a', 'b', 'c']);
    expect(pruneMusicPlaylists(lists, tracks)[0].trackIds).toEqual(['c', 'a']);
  });

  it('übersteht HTML hin und zurück und steht im Suchtext', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'musicPlayer',
          attrs: { playerId: 'x', title: 'Musik', playlists: [{ id: 'p1', name: 'Rock "&" <Pop>', trackIds: ['a'] }], sharedPlaylistId: 'p1' },
          content: [{ type: 'musicTrack', attrs: { trackId: 'a', name: 'A', src: '/api/files/1/a.mp3' } }],
        },
      ],
    };
    const attrs = htmlToJson(jsonToHtml(doc as any)).content[0].attrs;
    expect(attrs.playlists).toEqual(doc.content[0].attrs.playlists);
    expect(attrs.sharedPlaylistId).toBe('p1');
    expect(musicPlayerToPlainText('Musik', tracks, lists)).toContain('Playlisten: Ruhig');
  });
});
