// LT4-Fork: Tests für die Abfragen weiterer Spiele (Protokolle gegen nachgebaute Server).
import * as net from 'node:net';
import * as http from 'node:http';
import * as dgram from 'node:dgram';
import {
  combineMcEditions,
  emptyMcResult,
  hytaleRequest,
  isQuicVersionReply,
  isTerrariaReply,
  joinA2sPackets,
  mcStatusToPlainText,
  parseA2sInfo,
  parseHttpResponse,
  parseVelorenReply,
  quicProbe,
  terrariaHello,
  velorenRequest,
} from '@docmost/editor-ext';
import { htmlToJson, jsonToHtml } from '../../collaboration/collaboration.util';
import { palworldAccess, queryGameServer } from './game-io';
import { queryMinecraft } from './minecraft-ping';
import { MinecraftService } from './minecraft.service';

const z = (s: string) => Buffer.from(s + '\0');
const l = (s: string) => {
  const b = Buffer.from(s);
  const n = Buffer.alloc(2);
  n.writeUInt16LE(b.length);
  return Buffer.concat([n, b]);
};
const u32 = (n: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
};
const HEAD = Buffer.from('ffffffff', 'hex');

const a2sInfo = Buffer.concat([
  HEAD, Buffer.from([0x49, 17]), z('LT4 CS'), z('de_dust2'), z('csgo'), z('Counter-Strike 2'),
  Buffer.from([730 & 255, 730 >> 8, 5, 16, 2, 100, 108, 1, 1]), z('1.41.0.1'), Buffer.from([0x80, 0x87, 0x69]),
]);

const closers: (() => void)[] = [];
afterAll(() => closers.forEach((c) => c()));

async function udpServer(reply: (m: Buffer, port: number) => Buffer[] | null) {
  const s = dgram.createSocket('udp4');
  s.on('message', (m, r) => reply(m, r.port)?.forEach((b) => s.send(b, r.port, r.address)));
  await new Promise<void>((ok) => s.bind(0, '127.0.0.1', () => ok()));
  closers.push(() => s.close());
  return s.address().port;
}

async function tcpServer(s: net.Server) {
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', () => ok()));
  closers.push(() => s.close());
  return (s.address() as net.AddressInfo).port;
}

const query = (game: any, port: number, queryPort = 0) =>
  queryGameServer({ game, host: '127.0.0.1', port, queryPort, allowPrivate: true, timeoutMs: 1000 });

describe('Steam-Abfrage', () => {
  it('Counter-Strike: Prüfzahl, aufgeteilte Spielerliste vom gleichen Port', async () => {
    const challenge = Buffer.from([1, 2, 3, 4]);
    let clientPort = 0;
    const port = await udpServer((m, from) => {
      const ok = m.subarray(-4).equals(challenge);
      if (!ok) {
        clientPort = from;
        return [Buffer.concat([HEAD, Buffer.from([0x41]), challenge])];
      }
      if (from !== clientPort) return null;
      if (m[4] === 0x54) return [a2sInfo];
      const list = Buffer.concat([
        HEAD, Buffer.from([0x44, 3]),
        ...['Mario', 'Max Players', 'Alex'].map((n) => Buffer.concat([Buffer.from([0]), z(n), Buffer.alloc(8)])),
      ]);
      const part = (i: number, b: Buffer) =>
        Buffer.concat([Buffer.from('feffffff', 'hex'), Buffer.from([9, 0, 0, 0, 2, i, 0xe0, 4]), b]);
      return [part(1, list.subarray(20)), part(0, list.subarray(0, 20))];
    });
    expect(await query('cs', port)).toMatchObject({
      online: true, game: 'cs', motd: 'LT4 CS', map: 'de_dust2', version: 'Counter-Strike 2 · 1.41.0.1',
      playersOnline: 5, playersMax: 16, bots: 2, password: true, players: ['Mario', 'Alex'],
    });
  });

  it('7 Days to Die findet den Port neben dem Spielport', async () => {
    const port = await udpServer((m) => (m[4] === 0x54 ? [a2sInfo] : null));
    expect(await query('7dtd', port - 1)).toMatchObject({ online: true, port: port - 1, playersMax: 16 });
  });

  it('unvollständige Teile und fremde Pakete', () => {
    const p = Buffer.from('feffffff0900000002000000ffffffff44', 'hex');
    expect(joinA2sPackets([p], false)).toBeNull();
    expect(() => parseA2sInfo(Buffer.from('HTTP/1.1 400'))).toThrow();
  });
});

describe('Veloren', () => {
  // Antworten mitgeschnitten vom offiziellen Paket veloren-query-server 0.1.0
  const init = Buffer.from('000000024749af51b26650fd0000', 'hex');
  const info = Buffer.from('0000000100000001abcdef120000000068e778000007006402', 'hex');

  it('Anfrage und Antwort', async () => {
    const port = await udpServer((m) =>
      m.length !== 263 ? null : m.subarray(2, 10).equals(init.subarray(4, 12)) && m[13] === 2 ? [info] : [init],
    );
    expect(velorenRequest(null)).toHaveLength(263);
    expect(parseVelorenReply(init)).toHaveProperty('challenge');
    expect(await query('veloren', 0, port)).toMatchObject({
      online: true, playersOnline: 7, playersMax: 100, gameMode: 'PvE', version: 'abcdef12 · 2025-10-09',
    });
  });
});

describe('Terraria', () => {
  it('ohne TShock nur online, belegt keinen Platz', async () => {
    let hello: Buffer = Buffer.alloc(0);
    const port = await tcpServer(
      net.createServer((s) => {
        s.on('error', () => undefined);
        s.on('data', (d: Buffer) => {
          hello = d;
          s.write(Buffer.from([5, 0, 2, 0, 0]));
        });
      }),
    );
    expect(await query('terraria', port, 1)).toMatchObject({ online: true, playersOnline: null });
    expect(hello.equals(Buffer.from(terrariaHello()))).toBe(true);
    expect(hello.readUInt16LE(0)).toBe(hello.length);
    expect(isTerrariaReply(Buffer.from('HTTP/1.1'))).toBe(false);
  });

  it('mit TShock Zahlen und Namen', async () => {
    const port = await tcpServer(
      http.createServer((req, res) => {
        expect(req.url).toBe('/v2/server/status?players=true');
        // ohne Länge: Node schickt Stücke (chunked)
        res.write('{"status":"200","name":"LT4","playercount":1,"maxplayers":8,');
        res.end('"world":"Ähre","players":[{"nickname":"Mario"}]}');
      }),
    );
    expect(await query('terraria', 1, port)).toMatchObject({
      online: true, motd: 'LT4', playersOnline: 1, playersMax: 8, players: ['Mario'], map: 'Ähre',
    });
  });
});

describe('Hytale', () => {
  const head = (type: number) =>
    Buffer.concat([Buffer.from('HYREPLY\0'), Buffer.from([type]), l('LT4'), l('Hallo'), u32(1), u32(20)]);
  const names = Buffer.concat([u32(1), l('Mario'), Buffer.alloc(16), u32(0)]);

  it.each([
    ['4-Byte-Port', Buffer.concat([u32(5520), l('1.2'), names])],
    ['2-Byte-Port', Buffer.concat([u32(5520).subarray(0, 2), l('1.2'), u32(1), l('hash'), names])],
  ])('Plugin-Antwort mit %s', async (_n, tail) => {
    const port = await udpServer((m) => (m.equals(Buffer.from(hytaleRequest(true))) ? [Buffer.concat([head(1), tail])] : null));
    expect(await query('hytale', port, 1)).toMatchObject({
      online: true, motd: 'LT4\nHallo', version: '1.2', playersOnline: 1, playersMax: 20, players: ['Mario'],
    });
  });

  it('ohne Plugin: QUIC-Versionsantwort', async () => {
    const port = await udpServer((m) =>
      m.length === 1200
        ? [Buffer.concat([Buffer.from([0x80, 0, 0, 0, 0, 8]), m.subarray(15, 23), Buffer.from([8]), m.subarray(6, 14), u32(1)])]
        : null,
    );
    expect(await query('hytale', port, 1)).toMatchObject({ online: true, playersOnline: null });
    expect(isQuicVersionReply(Buffer.alloc(40, 0x80), quicProbe())).toBe(false);
  });
});

describe('Palworld', () => {
  afterEach(() => delete process.env.LT4_PALWORLD_REST);

  it('REST-Zugang nur für die eingetragene Adresse', async () => {
    const seen: string[] = [];
    const port = await tcpServer(
      http.createServer((req, res) => {
        seen.push(String(req.headers.authorization));
        const body: any = {
          '/v1/api/info': { version: 'v1.0', servername: 'LT4 Pal', description: '' },
          '/v1/api/metrics': { currentplayernum: 2, maxplayernum: 32 },
          '/v1/api/players': { players: [{ name: 'Mario' }, { name: 'Alex' }] },
        };
        res.end(JSON.stringify(body[req.url!]));
      }),
    );
    process.env.LT4_PALWORLD_REST = `x.de|1.1.1.1|a; 127.0.0.1|127.0.0.1:${port}|ge|heim`;
    expect(await query('palworld', 0)).toMatchObject({
      online: true, motd: 'LT4 Pal', playersOnline: 2, playersMax: 32, players: ['Mario', 'Alex'],
    });
    expect(seen[0]).toBe('Basic ' + Buffer.from('admin:ge|heim').toString('base64'));
    expect(palworldAccess('andere.de')).toBeNull();
    expect(palworldAccess('x.de')).toEqual({ host: '1.1.1.1', port: 8212, password: 'a' });
  });
});

describe('Allgemein', () => {
  it('private Adressen gesperrt, stiller Server = keine Antwort', async () => {
    expect(await queryGameServer({ game: 'cs', host: '127.0.0.1', port: 0, allowPrivate: false })).toMatchObject({
      online: false, error: 'blocked', game: 'cs',
    });
    const silent = await udpServer(() => null);
    expect(await query('cs', silent)).toMatchObject({ online: false, error: 'timeout' });
  });

  it('HTTP-Antworten', () => {
    expect(parseHttpResponse(Buffer.from('HTTP/1.1 401 No\r\nA: b\r\n\r\nx'))).toEqual({ status: 401, body: 'x' });
    expect(() => parseHttpResponse(Buffer.from('SSH-2.0'))).toThrow();
  });

  it('beide Minecraft-Editionen', async () => {
    const java = { ...emptyMcResult('java', 'a', 25565, 'refused') };
    const bedrock = { ...emptyMcResult('bedrock', 'b', 19132, null), online: true, playersOnline: 3 };
    expect(combineMcEditions(java, bedrock)).toMatchObject({ online: true, edition: 'both', playersOnline: 3, parts: [java, bedrock] });

    const service = new MinecraftService(null as any, null as any);
    const r = await service.status({ host: '10.0.0.1', edition: 'both', host2: '10.0.0.2', port2: 5 }, 'u');
    expect(r.parts!.map((p) => [p.edition, p.host, p.port, p.error])).toEqual([
      ['java', '10.0.0.1', 25565, 'blocked'],
      ['bedrock', '10.0.0.2', 5, 'blocked'],
    ]);
  });

  it('HTML-Rundreise und Text', () => {
    const attrs = { blockId: 'b', host: 'a.de', port: 0, game: 'minecraft', edition: 'both', host2: 'b.de', port2: 19133, queryPort: 0, version: '1.21.11', version2: '1.21.130' };
    const back = (a: any) => htmlToJson(jsonToHtml({ type: 'doc', content: [{ type: 'minecraftStatus', attrs: a }] })).content[0].attrs;
    expect(back(attrs)).toMatchObject(attrs);
    expect(back({ ...attrs, game: '7dtd', queryPort: 26901 })).toMatchObject({ game: '7dtd', queryPort: 26901 });
    expect(mcStatusToPlainText(attrs)).toBe('Minecraft-Server: a.de (Java), b.de:19133 (Bedrock)');
    expect(mcStatusToPlainText({ game: 'cs', host: 'c.de', port: 27016 })).toBe('Counter-Strike-Server: c.de:27016 (Counter-Strike)');
  });
});

describe('Bedrock mit NetherNet', () => {
  const body = { name: '§aLT4Craft', protocol: 2225, version: '26.62', level: 'Geyser', players: 3, maxPlayers: 100, gameType: 0 };
  const ask = async (handler: http.RequestListener) => {
    const server = http.createServer(handler);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const port = (server.address() as net.AddressInfo).port;
    try {
      return await queryMinecraft({ host: '127.0.0.1', port, edition: 'bedrock', allowPrivate: true, timeoutMs: 800 });
    } finally {
      server.closeAllConnections();
      server.close();
    }
  };

  it('liest den Status per HTTP, wenn UDP schweigt', async () => {
    let url = '';
    const r = await ask((req, res) => {
      url = `${req.method} ${req.url}`;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(body));
    });
    expect(url).toBe('GET /v1/join');
    expect(r).toMatchObject({
      online: true,
      edition: 'bedrock',
      version: '26.62',
      playersOnline: 3,
      playersMax: 100,
      gameMode: 'Survival',
      motd: '§aLT4Craft\nGeyser',
      error: null,
    });
  });

  it('ein fremder Webserver ist kein Minecraft-Server', async () => {
    expect(await ask((_req, res) => res.end('{}'))).toMatchObject({ online: false, error: 'timeout' });
    expect(await ask((_req, res) => res.writeHead(404).end())).toMatchObject({ online: false, error: 'timeout' });
  });
});
