// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Status-Abfragen für weitere Spiele im Server-Status-Block. Hier stehen nur
 * die Protokolle (Pakete bauen, Antworten lesen). Das Senden übernimmt ein
 * `GameIo`: im LT4-Server Node-Sockets, in der LT4-Docs-App der Rust-Teil.
 */
import {
  type GameId,
  type McErrorCode,
  type McStatusResult,
  GAMES,
  MC_MAX_SAMPLE,
  emptyGameResult,
  parseMcBedrockJoin,
} from './minecraft-status-utils';

export interface GameUdpReply {
  /** Meist ein Paket; mehrere nur bei aufgeteilten Steam-Antworten */
  packets: Uint8Array[];
  ms: number;
  /** Eigener Port: Folgeanfragen müssen vom gleichen Port kommen */
  localPort: number;
}

export interface GameIo {
  udp(
    port: number,
    payload: Uint8Array,
    opts?: { localPort?: number; timeoutMs?: number },
  ): Promise<GameUdpReply>;
  /** Sendet und liest eine Antwort: ein Terraria-Paket oder eine HTTP-Antwort bis zum Ende */
  tcp(
    port: number,
    payload: Uint8Array,
    mode: 'terraria' | 'http',
    opts?: { tls?: boolean; timeoutMs?: number },
  ): Promise<{ data: Uint8Array; ms: number }>;
  /** Kann dieser Weg TLS? (App: nein) */
  tls: boolean;
}

export class GameQueryError extends Error {
  constructor(readonly code: McErrorCode) {
    super(code);
  }
}

const protocolError = () => new GameQueryError('protocol');

function errorCode(e: unknown): McErrorCode {
  const code = (e as any)?.code ?? e;
  return code === 'timeout' || code === 'protocol' ? code : 'refused';
}

// ---------------------------------------------------------------- Bytes

const utf8 = new TextDecoder('utf-8');
const bytesOf = (s: string) => new TextEncoder().encode(s);

export function joinBytes(...parts: (Uint8Array | number[])[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const startsWith = (b: Uint8Array, prefix: ArrayLike<number>) =>
  b.length >= prefix.length && Array.from(prefix).every((v, i) => b[i] === v);

class Reader {
  private readonly view: DataView;
  constructor(
    readonly b: Uint8Array,
    public at = 0,
  ) {
    this.view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  }
  get left() {
    return this.b.length - this.at;
  }
  take(n: number): Uint8Array {
    if (n < 0 || this.left < n) throw protocolError();
    this.at += n;
    return this.b.subarray(this.at - n, this.at);
  }
  u8() {
    return this.take(1)[0];
  }
  u16(little = true) {
    this.take(2);
    return this.view.getUint16(this.at - 2, little);
  }
  u32(little = true) {
    this.take(4);
    return this.view.getUint32(this.at - 4, little);
  }
  i64(little = true) {
    this.take(8);
    return this.view.getBigInt64(this.at - 8, little);
  }
  /** bis zum Null-Byte (Steam) */
  zstr() {
    const end = this.b.indexOf(0, this.at);
    if (end < 0) throw protocolError();
    const s = utf8.decode(this.b.subarray(this.at, end));
    this.at = end + 1;
    return s;
  }
  /** Länge (u16) + Text (Hytale-Abfrage) */
  lstr() {
    return utf8.decode(this.take(this.u16()));
  }
}

const text = (v: unknown, max = 200) =>
  typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim().slice(0, max) : '';

function count(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

function nameList(names: unknown[]): string[] {
  const out: string[] = [];
  for (const n of names) {
    const s = text(n, 40);
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= MC_MAX_SAMPLE) break;
  }
  return out;
}

export type GameInfo = Partial<
  Pick<
    McStatusResult,
    'version' | 'playersOnline' | 'playersMax' | 'players' | 'motd' | 'gameMode' | 'map' | 'bots' | 'password'
  >
> & { latencyMs: number | null };

// ---------------------------------------------------------------- Steam (A2S)

const A2S_HEAD = [0xff, 0xff, 0xff, 0xff];
const A2S_INFO = joinBytes(A2S_HEAD, [0x54], bytesOf('Source Engine Query\0'));

const CS_APPS: Record<number, string> = {
  10: 'Counter-Strike 1.6',
  80: 'Condition Zero',
  240: 'Counter-Strike: Source',
  730: 'Counter-Strike 2',
};

/** Aufgeteilte Antworten zusammensetzen; null = unvollständig oder gepackt. */
export function joinA2sPackets(packets: Uint8Array[], goldsrc: boolean): Uint8Array | null {
  const first = packets[0];
  if (!first) return null;
  if (!startsWith(first, [0xfe, 0xff, 0xff, 0xff])) return first;
  const parts: Uint8Array[] = [];
  let total = 0;
  for (const p of packets) {
    if (p.length < 12 || !startsWith(p, [0xfe, 0xff, 0xff, 0xff])) continue;
    if (goldsrc) {
      total = p[8] & 0x0f;
      parts[p[8] >> 4] = p.subarray(9);
    } else {
      if (p[7] & 0x80) return null; // bzip2, nur sehr alte Server
      total = p[8];
      parts[p[9]] = p.subarray(12);
    }
  }
  for (let i = 0; i < total; i++) if (!parts[i]) return null;
  return total ? joinBytes(...parts.slice(0, total)) : null;
}

export function parseA2sInfo(packet: Uint8Array): GameInfo & { protocol: number; appId: number } {
  if (!startsWith(packet, A2S_HEAD)) throw protocolError();
  const r = new Reader(packet, 4);
  const kind = r.u8();
  if (kind !== 0x49 && kind !== 0x6d) throw protocolError();
  const old = kind === 0x6d; // Half-Life-Server vor 2008
  let protocol = 48;
  if (old) r.zstr();
  else protocol = r.u8();
  const name = r.zstr();
  const map = r.zstr();
  r.zstr(); // Ordner
  const game = r.zstr();
  let appId = old ? 10 : r.u16();
  const online = r.u8();
  const max = r.u8();
  if (old) {
    r.take(3); // Protokoll, Servertyp, Betriebssystem
    const password = r.u8() === 1;
    return {
      protocol, appId, latencyMs: null, motd: text(name), map: text(map, 80) || null,
      version: text(game, 80) || null, playersOnline: online, playersMax: max, password,
    };
  }
  const bots = r.u8();
  r.take(2); // Servertyp, Betriebssystem
  const password = r.u8() === 1;
  r.u8(); // VAC
  const version = text(r.zstr(), 40);
  // Zusatzfelder: nur die App-Nummer (64 Bit) ist hier wichtig
  try {
    const flags = r.left ? r.u8() : 0;
    if (flags & 0x80) r.take(2);
    if (flags & 0x10) r.take(8);
    if (flags & 0x40) {
      r.take(2);
      r.zstr();
    }
    if (flags & 0x20) r.zstr();
    if (flags & 0x01) appId = Number(r.i64() & BigInt(0xffffff)) || appId;
  } catch {
    /* abgeschnitten – Grunddaten reichen */
  }
  return {
    protocol,
    appId,
    latencyMs: null,
    motd: text(name),
    map: text(map, 80) || null,
    version: [CS_APPS[appId], version].filter(Boolean).join(' · ') || null,
    playersOnline: online,
    playersMax: max,
    bots,
    password,
  };
}

export function parseA2sPlayers(packet: Uint8Array): string[] {
  if (!startsWith(packet, [...A2S_HEAD, 0x44])) throw protocolError();
  const r = new Reader(packet, 5);
  const n = r.u8();
  const names: string[] = [];
  try {
    for (let i = 0; i < n; i++) {
      r.u8();
      const name = r.zstr();
      r.take(8); // Punkte, Spielzeit
      // CS schickt statt der Liste einen Platzhalter, wenn sie gesperrt ist
      if (name !== 'Max Players') names.push(name);
    }
  } catch {
    /* abgeschnittene Liste: Namen bis hier behalten */
  }
  return nameList(names);
}

/** Anfrage mit Rückfrage: Der Server antwortet erst mit einer Prüfzahl (0x41). */
async function a2sRequest(io: GameIo, port: number, base: Uint8Array, first: Uint8Array, timeoutMs?: number) {
  let reply = await io.udp(port, first, { timeoutMs });
  for (let i = 0; i < 2; i++) {
    const p = reply.packets[0];
    if (!p || !startsWith(p, [...A2S_HEAD, 0x41]) || p.length < 9) break;
    reply = await io.udp(port, joinBytes(base, p.subarray(5, 9)), { localPort: reply.localPort, timeoutMs });
  }
  return reply;
}

export async function queryA2s(io: GameIo, port: number): Promise<GameInfo> {
  const reply = await a2sRequest(io, port, A2S_INFO, A2S_INFO);
  const packet = joinA2sPackets(reply.packets, false);
  if (!packet) throw protocolError();
  const info = parseA2sInfo(packet);
  info.latencyMs = reply.ms;
  if (info.playersOnline) {
    try {
      const base = joinBytes(A2S_HEAD, [0x55]);
      const list = await a2sRequest(io, port, base, joinBytes(base, A2S_HEAD), 1500);
      const joined = joinA2sPackets(list.packets, info.protocol === 48);
      if (joined) info.players = parseA2sPlayers(joined);
    } catch {
      /* Namen sind freiwillig */
    }
  }
  return info;
}

// ---------------------------------------------------------------- Veloren

const VELOREN_MAGIC = bytesOf('veloren');
const VELOREN_MODES = ['PvP', 'PvE', 'PvP/PvE'];

/** Version (2) + Prüfzahl (8) + Anfrage (4), aufgefüllt auf 256 + "veloren" */
export function velorenRequest(challenge: Uint8Array | null): Uint8Array {
  const b = new Uint8Array(256);
  if (challenge) b.set(challenge, 2);
  b[13] = challenge ? VELOREN_SERVER_INFO : VELOREN_INIT;
  return joinBytes(b, VELOREN_MAGIC);
}
// Die Nummern zählt das Paket "protocol", das Veloren benutzt, ab 1
const VELOREN_INIT = 1;
const VELOREN_SERVER_INFO = 2;

export function parseVelorenReply(b: Uint8Array): { challenge: Uint8Array } | { info: GameInfo } {
  const r = new Reader(b);
  const kind = r.u32(false);
  if (kind === 2) return { challenge: r.take(8) };
  if (kind !== 1 || r.u32(false) !== 1) throw protocolError();
  const hash = r.u32(false).toString(16).padStart(8, '0');
  const at = Number(r.i64(false)) * 1000;
  const online = r.u16(false);
  const max = r.u16(false);
  const mode = r.u8();
  const date = at > 0 && at < 1e14 ? new Date(at).toISOString().slice(0, 10) : '';
  return {
    info: {
      latencyMs: null,
      version: [hash, date].filter(Boolean).join(' · '),
      playersOnline: online,
      playersMax: max,
      gameMode: VELOREN_MODES[mode - 1] ?? null,
    },
  };
}

export async function queryVeloren(io: GameIo, port: number): Promise<GameInfo> {
  let reply = await io.udp(port, velorenRequest(null));
  for (let i = 0; i < 3; i++) {
    const r = parseVelorenReply(reply.packets[0]);
    if ('info' in r) return { ...r.info, latencyMs: reply.ms };
    reply = await io.udp(port, velorenRequest(r.challenge), { localPort: reply.localPort });
  }
  throw protocolError();
}

// ---------------------------------------------------------------- HTTP

export function httpGetRequest(host: string, port: number, path: string, headers: Record<string, string> = {}) {
  const name = host.includes(':') ? `[${host}]` : host;
  const lines = [
    `GET ${path} HTTP/1.1`,
    `Host: ${name}:${port}`,
    'Accept: application/json',
    'User-Agent: LT4-Docs',
    'Connection: close',
    ...Object.entries(headers).map(([k, v]) => `${k}: ${v}`),
  ];
  return bytesOf(lines.join('\r\n') + '\r\n\r\n');
}

export function parseHttpResponse(data: Uint8Array): { status: number; body: string } {
  // Kopf ist ASCII: Zeichen = Bytes, damit die Länge stimmt
  let head = '';
  let at = 0;
  while (at < data.length && at < 32768 && !head.endsWith('\r\n\r\n')) head += String.fromCharCode(data[at++]);
  const m = /^HTTP\/1\.[01] (\d{3})/.exec(head);
  if (!m || !head.endsWith('\r\n\r\n')) throw protocolError();
  let body = data.subarray(at);
  if (/\r\ntransfer-encoding:[^\r]*chunked/i.test(head)) {
    const parts: Uint8Array[] = [];
    let pos = 0;
    while (pos < body.length) {
      let end = pos;
      while (end < body.length && body[end] !== 0x0a) end++;
      const size = parseInt(utf8.decode(body.subarray(pos, end)), 16);
      if (!Number.isFinite(size)) throw protocolError();
      if (size === 0) break;
      parts.push(body.subarray(end + 1, end + 1 + size));
      pos = end + 1 + size + 2;
    }
    body = joinBytes(...parts);
  }
  return { status: Number(m[1]), body: utf8.decode(body) };
}

async function httpJson(
  io: GameIo,
  host: string,
  port: number,
  path: string,
  opts: { tls?: boolean; timeoutMs?: number; headers?: Record<string, string> } = {},
) {
  const r = await io.tcp(port, httpGetRequest(host, port, path, opts.headers), 'http', opts);
  const { status, body } = parseHttpResponse(r.data);
  let json: any = null;
  try {
    json = JSON.parse(body);
  } catch {
    /* kein JSON */
  }
  return { status, json, ms: r.ms };
}

// ---------------------------------------------------------------- Bedrock

/**
 * Bedrock mit NetherNet: Status per HTTP auf dem Spielport (TCP). Meist ohne
 * TLS, nur Server mit eigenem Zertifikat nutzen HTTPS.
 */
export async function queryBedrockJoin(io: GameIo, host: string, port: number): Promise<McStatusResult> {
  const ask = async (tls: boolean) => {
    const r = await httpJson(io, host, port, '/v1/join', { tls, timeoutMs: 2400 });
    if (r.status !== 200) throw protocolError();
    const result = parseMcBedrockJoin(r.json, { host, port, latencyMs: r.ms });
    if (result.error) throw protocolError();
    return result;
  };
  try {
    return await ask(false);
  } catch (e) {
    if (!io.tls) throw e;
    return ask(true);
  }
}

/** Alte und neue Bedrock-Abfrage gleichzeitig, die erste gute Antwort zählt. */
export function firstBedrock(
  raknet: Promise<McStatusResult>,
  join: Promise<McStatusResult>,
): Promise<McStatusResult> {
  return new Promise((resolve, reject) => {
    // Ohne Erfolg gilt der Fehler der alten Abfrage
    join.then(resolve, () => raknet.catch(reject));
    raknet.then(resolve, () => undefined);
  });
}

// ---------------------------------------------------------------- Terraria

/**
 * Beitritts-Gruß mit absichtlich falscher Version: Der Server lehnt sofort ab
 * (Paket 2) und belegt keinen Platz. Mehr verrät Terraria selbst nicht.
 */
export function terrariaHello(): Uint8Array {
  const version = bytesOf('Terraria1');
  const len = 4 + version.length;
  return joinBytes([len & 0xff, len >> 8, 1, version.length], version);
}

export function isTerrariaReply(b: Uint8Array): boolean {
  // 2 = abgelehnt, 3 = angenommen, 37 = Passwort nötig
  return b.length >= 3 && b[0] + (b[1] << 8) >= 3 && [2, 3, 37].includes(b[2]);
}

export function parseTshockStatus(j: any): GameInfo {
  if (!j || String(j.status) !== '200') throw protocolError();
  const players = Array.isArray(j.players)
    ? j.players.map((p: any) => p?.nickname)
    : typeof j.players === 'string'
      ? j.players.split(',')
      : [];
  return {
    latencyMs: null,
    motd: text(j.name),
    version: text(j.serverversion, 40) || null,
    playersOnline: count(j.playercount),
    playersMax: count(j.maxplayers),
    players: nameList(players),
    map: text(j.world, 80) || null,
    password: typeof j.serverpassword === 'boolean' ? j.serverpassword : null,
  };
}

// ---------------------------------------------------------------- Hytale

const HY_REPLY = bytesOf('HYREPLY\0');

export function hytaleRequest(full: boolean): Uint8Array {
  return joinBytes(bytesOf('HYQUERY\0'), [full ? 1 : 0]);
}

/** Antwort der Plugins HyQuery und OneQuery (gleiches Format, Port mal 2, mal 4 Byte). */
export function parseHytaleReply(b: Uint8Array): GameInfo {
  if (!startsWith(b, HY_REPLY)) throw protocolError();
  const r = new Reader(b, HY_REPLY.length);
  const full = r.u8() === 1;
  const name = r.lstr();
  const motd = r.lstr();
  const online = r.u32();
  const max = r.u32();
  const info: GameInfo = {
    latencyMs: null,
    motd: text([name, motd].filter((s, i, a) => s && a.indexOf(s) === i).join('\n'), 600),
    playersOnline: online,
    playersMax: max,
  };
  try {
    const at = r.at;
    r.u16();
    const len = r.u16();
    // 4-Byte-Port: die zweite Hälfte ist 0 und sähe wie ein leerer Text aus
    const wide = len === 0 || len > 500;
    r.at = at + (wide ? 4 : 2);
    info.version = text(r.lstr(), 40) || null;
    if (!wide) {
      r.u32();
      r.lstr();
    }
    if (full) {
      const n = Math.min(r.u32(), 1000);
      const names: string[] = [];
      for (let i = 0; i < n; i++) {
        names.push(r.lstr());
        r.take(16);
      }
      info.players = nameList(names);
    }
  } catch {
    /* ältere Plugin-Fassung: Zahlen reichen */
  }
  return info;
}

export function parseNitradoQuery(j: any): GameInfo {
  const basic = j?.Basic;
  const server = j?.Server;
  const universe = j?.Universe;
  if (!basic && !server && !universe) throw protocolError();
  return {
    latencyMs: null,
    motd: text(server?.Name ?? basic?.Name),
    version: text(server?.Version ?? basic?.Version, 40) || null,
    playersOnline: count(universe?.CurrentPlayers ?? basic?.CurrentPlayers),
    playersMax: count(server?.MaxPlayers ?? basic?.MaxPlayers),
    players: Array.isArray(j.Players) ? nameList(j.Players.map((p: any) => p?.Name)) : [],
    map: text(universe?.DefaultWorld, 80) || null,
  };
}

/**
 * QUIC-Paket mit einer Version, die es nicht gibt: Jeder QUIC-Server nennt
 * darauf seine Versionen. So ist ein Hytale-Server auch ohne Plugin erkennbar.
 */
export function quicProbe(): Uint8Array {
  const b = new Uint8Array(1200);
  b.set([0xc0, 0x1a, 0x2a, 0x3a, 0x4a, 8]);
  for (let i = 0; i < 8; i++) {
    b[6 + i] = Math.floor(Math.random() * 256);
    b[15 + i] = Math.floor(Math.random() * 256);
  }
  b[14] = 8;
  return b;
}

export function isQuicVersionReply(reply: Uint8Array, probe: Uint8Array): boolean {
  if (reply.length < 15 || !(reply[0] & 0x80)) return false;
  if (reply[1] | reply[2] | reply[3] | reply[4]) return false;
  // Der Server schickt unsere Kennung als Ziel zurück
  return reply[5] === 8 && probe.subarray(15, 23).every((v, i) => reply[6 + i] === v);
}

async function queryQuic(io: GameIo, port: number): Promise<GameInfo> {
  const probe = quicProbe();
  const r = await io.udp(port, probe);
  if (!isQuicVersionReply(r.packets[0], probe)) throw protocolError();
  return { latencyMs: r.ms };
}

// ---------------------------------------------------------------- Palworld

export interface PalworldRest {
  io: GameIo;
  host: string;
  port: number;
  /** Wert der Kopfzeile "Authorization" */
  authorization: string;
}

export async function queryPalworldRest(rest: PalworldRest): Promise<GameInfo> {
  const get = async (path: string) => {
    const r = await httpJson(rest.io, rest.host, rest.port, `/v1/api/${path}`, {
      headers: { Authorization: rest.authorization },
    });
    if (r.status !== 200 || !r.json) throw protocolError();
    return r;
  };
  const [info, metrics, players] = await Promise.all([
    get('info'),
    get('metrics'),
    get('players').catch(() => null),
  ]);
  const list = players?.json?.players;
  return {
    latencyMs: info.ms,
    motd: text([info.json.servername, info.json.description].filter(Boolean).join('\n'), 600),
    version: text(info.json.version, 40) || null,
    playersOnline: count(metrics.json.currentplayernum),
    playersMax: count(metrics.json.maxplayernum),
    players: Array.isArray(list) ? nameList(list.map((p: any) => p?.name)) : [],
  };
}

// ---------------------------------------------------------------- Gesamt

type Attempt = Promise<GameInfo>;

/**
 * Nimmt die erste gelungene Abfrage in der Reihenfolge der Liste (alle laufen
 * gleichzeitig). Klappt keine, zählt der aussagekräftigste Fehler.
 */
async function firstOf(attempts: Attempt[]): Promise<GameInfo> {
  const done = attempts.map((a) => a.then((info) => ({ info }), (e) => ({ error: errorCode(e) })));
  const errors: McErrorCode[] = [];
  for (const d of done) {
    const r = await d;
    if ('info' in r) return r.info;
    errors.push(r.error);
  }
  throw new GameQueryError(
    errors.includes('protocol') ? 'protocol' : errors.includes('timeout') ? 'timeout' : 'refused',
  );
}

/** Wie firstOf, aber die schnellste Antwort gewinnt (gleiche Abfrage, mehrere Ports). */
async function anyOf(attempts: Attempt[]): Promise<GameInfo> {
  return new Promise((resolve, reject) => {
    for (const a of attempts) a.then(resolve, () => undefined);
    firstOf(attempts).then(resolve, reject);
  });
}

export async function queryGame(
  game: Exclude<GameId, 'minecraft'>,
  opts: { host: string; port: number; queryPort?: number; io: GameIo; palworld?: PalworldRest | null },
): Promise<McStatusResult> {
  const { host, io } = opts;
  const def = GAMES[game];
  const port = opts.port || def.port;
  const queryPort = opts.queryPort || 0;
  const result = emptyGameResult(game, host, port, null);

  const run = (): Promise<GameInfo> => {
    switch (game) {
      case 'cs':
        return queryA2s(io, queryPort || port);
      case '7dtd':
        // Je nach Version antwortet der Spielport oder einer der beiden danach
        return anyOf(
          (queryPort ? [queryPort] : [port, port + 1, port + 2].filter((p) => p <= 65535)).map((p) =>
            queryA2s(io, p),
          ),
        );
      case 'veloren':
        return queryVeloren(io, queryPort || def.queryPort!);
      case 'terraria':
        return firstOf([
          httpJson(io, host, queryPort || def.queryPort!, '/v2/server/status?players=true', {
            timeoutMs: 2500,
          }).then((r) => ({ ...parseTshockStatus(r.json), latencyMs: r.ms })),
          io.tcp(port, terrariaHello(), 'terraria').then((r) => {
            if (!isTerrariaReply(r.data)) throw protocolError();
            return { latencyMs: r.ms };
          }),
        ]);
      case 'hytale': {
        const webPort = queryPort || Math.min(65535, port + 3);
        const nitrado = (tls: boolean) =>
          httpJson(io, host, webPort, '/Nitrado/Query', { tls, timeoutMs: 2500 }).then((r) => {
            if (r.status !== 200) throw protocolError();
            return { ...parseNitradoQuery(r.json), latencyMs: r.ms };
          });
        const plugin = (full: boolean) =>
          io.udp(port, hytaleRequest(full), { timeoutMs: 2500 }).then((r) => ({
            ...parseHytaleReply(r.packets[0]),
            latencyMs: r.ms,
          }));
        return firstOf([
          plugin(true),
          plugin(false),
          ...(io.tls ? [nitrado(true)] : []),
          nitrado(false),
          queryQuic(io, port),
        ]);
      }
      case 'palworld':
        return firstOf([
          ...(opts.palworld ? [queryPalworldRest(opts.palworld)] : []),
          queryA2s(io, queryPort || def.queryPort!),
          // Ohne Passwort antwortet die REST-API mit 401: Der Server läuft also
          httpJson(io, host, 8212, '/v1/api/info', { timeoutMs: 2500 }).then((r) => {
            if (r.status !== 401 && !(r.status === 200 && r.json?.servername)) throw protocolError();
            return { latencyMs: r.ms };
          }),
        ]);
    }
  };

  try {
    const info = await run();
    return { ...result, ...info, online: true };
  } catch (e) {
    return { ...result, error: errorCode(e) };
  }
}
