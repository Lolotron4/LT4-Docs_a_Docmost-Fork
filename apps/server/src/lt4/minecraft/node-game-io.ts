// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Sendeweg für die Spiele-Abfragen (packages/editor-ext, game-query.ts).
 * Verbunden wird immer mit der vorher aufgelösten und geprüften IP-Adresse.
 */
import * as net from 'node:net';
import * as tls from 'node:tls';
import * as dgram from 'node:dgram';
import { type GameIo, type GameUdpReply, GameQueryError } from '@docmost/editor-ext';

const MAX_TCP_BYTES = 256 * 1024;
const MAX_UDP_PACKETS = 16;
/** So lange auf weitere Teile einer aufgeteilten Steam-Antwort warten */
const SPLIT_WAIT_MS = 300;

export function nodeGameIo(ip: string, defaultTimeoutMs = 5000): GameIo {
  return {
    tls: true,

    udp(port, payload, opts = {}) {
      return new Promise<GameUdpReply>((resolve, reject) => {
        const socket = dgram.createSocket(net.isIPv6(ip) ? 'udp6' : 'udp4');
        const packets: Uint8Array[] = [];
        let sentAt = 0;
        let ms = 0;
        let done = false;
        let split: NodeJS.Timeout | null = null;
        let retry: NodeJS.Timeout | null = null;
        const finish = (err?: GameQueryError) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          if (split) clearTimeout(split);
          if (retry) clearInterval(retry);
          let localPort = 0;
          try {
            localPort = socket.address().port;
            socket.close();
          } catch {
            /* nicht geöffnet */
          }
          if (err) reject(err);
          else resolve({ packets, ms, localPort });
        };
        const timer = setTimeout(
          () => finish(packets.length ? undefined : new GameQueryError('timeout')),
          opts.timeoutMs ?? defaultTimeoutMs,
        );
        socket.on('error', () => finish(new GameQueryError('refused')));
        socket.on('message', (msg, rinfo) => {
          if (rinfo.port !== port) return;
          if (!packets.length) ms = Date.now() - sentAt;
          packets.push(new Uint8Array(msg));
          const isSplit = msg.length > 4 && msg.readInt32LE(0) === -2;
          if (!isSplit || packets.length >= MAX_UDP_PACKETS) return finish();
          if (split) clearTimeout(split);
          split = setTimeout(() => finish(), SPLIT_WAIT_MS);
        });
        const send = () => {
          if (done || packets.length) return;
          sentAt = Date.now();
          socket.send(payload, port, ip, () => undefined);
        };
        socket.bind(opts.localPort ?? 0, () => {
          send();
          // UDP kann verloren gehen: noch zweimal nachfragen
          let tries = 1;
          retry = setInterval(() => {
            if (tries++ < 3) send();
          }, 1200);
        });
      });
    },

    tcp(port, payload, mode, opts = {}) {
      return new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        let size = 0;
        let sentAt = 0;
        let ms = 0;
        let done = false;
        const finish = (err?: GameQueryError) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          socket.destroy();
          if (err) reject(err);
          else resolve({ data: new Uint8Array(Buffer.concat(chunks)), ms });
        };
        const timer = setTimeout(
          () => finish(new GameQueryError('timeout')),
          opts.timeoutMs ?? defaultTimeoutMs,
        );
        const onConnect = () => {
          sentAt = Date.now();
          socket.write(payload);
        };
        // Spielserver haben meist selbst ausgestellte Zertifikate. Gelesen werden
        // nur öffentliche Statusangaben, gesendet wird dabei nie ein Passwort.
        const socket: net.Socket = opts.tls
          ? tls.connect({ host: ip, port, rejectUnauthorized: false }, onConnect)
          : net.connect({ host: ip, port }, onConnect);
        socket.on('error', (e: any) =>
          finish(new GameQueryError(e?.code === 'ETIMEDOUT' ? 'timeout' : 'refused')),
        );
        socket.on('close', () => finish(size ? undefined : new GameQueryError('protocol')));
        socket.on('data', (d: Buffer) => {
          if (!size) ms = Date.now() - sentAt;
          size += d.length;
          if (size > MAX_TCP_BYTES) return finish(new GameQueryError('protocol'));
          chunks.push(d);
          if (mode === 'terraria' ? size >= 3 : httpComplete(Buffer.concat(chunks))) finish();
        });
      });
    },
  };
}

/** Manche Server halten die Verbindung trotz "Connection: close" offen. */
function httpComplete(buf: Buffer) {
  const end = buf.indexOf('\r\n\r\n');
  if (end < 0) return false;
  const head = buf.subarray(0, end + 2).toString('latin1');
  const length = /\r\ncontent-length:\s*(\d+)/i.exec(head);
  if (length) return buf.length >= end + 4 + Number(length[1]);
  return /\r\ntransfer-encoding:[^\r]*chunked/i.test(head) && buf.subarray(-5).toString() === '0\r\n\r\n';
}
