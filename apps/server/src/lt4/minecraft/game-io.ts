// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Abfrage der Spiele außer Minecraft, mit Adressprüfung und Palworld-Zugang. */
import {
  type GameId,
  type McStatusResult,
  type PalworldRest,
  GAMES,
  emptyGameResult,
  parseMcAddress,
  queryGame,
} from '@docmost/editor-ext';
import { McPingError, resolveMcTarget } from './minecraft-ping';
import { nodeGameIo } from './node-game-io';

export interface PalworldAccess {
  host: string;
  port: number;
  password: string;
}

/**
 * LT4_PALWORLD_REST: "Adresse im Block|REST-Adresse|Admin-Passwort", mehrere
 * mit ";" getrennt. Das Passwort steht nur hier, nie auf einer Seite, und geht
 * nur an die REST-Adresse, die der Admin dazu eingetragen hat.
 */
export function palworldAccess(blockHost: string, env = process.env.LT4_PALWORLD_REST): PalworldAccess | null {
  for (const entry of String(env ?? '').split(';')) {
    const [name, rest, ...pw] = entry.trim().split('|');
    if (!rest || !pw.length || parseMcAddress(name)?.host !== blockHost) continue;
    const addr = parseMcAddress(rest);
    if (addr) return { host: addr.host, port: addr.port || 8212, password: pw.join('|') };
  }
  return null;
}

export async function queryGameServer(opts: {
  game: Exclude<GameId, 'minecraft'>;
  host: string;
  port: number;
  queryPort?: number;
  allowPrivate: boolean;
  timeoutMs?: number;
}): Promise<McStatusResult> {
  const { game, host, queryPort } = opts;
  const port = opts.port || GAMES[game].port;
  try {
    // "bedrock": ohne die Minecraft-eigenen SRV-Einträge
    const target = await resolveMcTarget(host, port, 'bedrock', opts.allowPrivate);
    let palworld: PalworldRest | null = null;
    const access = game === 'palworld' ? palworldAccess(host) : null;
    if (access) {
      // Vom Admin eingetragen, darum auch im eigenen Netz erlaubt
      const rest = await resolveMcTarget(access.host, access.port, 'bedrock', true).catch(() => null);
      if (rest) {
        palworld = {
          io: nodeGameIo(rest.ip, 2500),
          host: access.host,
          port: access.port,
          authorization: `Basic ${Buffer.from(`admin:${access.password}`).toString('base64')}`,
        };
      }
    }
    return await queryGame(game, {
      host,
      port,
      queryPort,
      io: nodeGameIo(target.ip, opts.timeoutMs),
      palworld,
    });
  } catch (e) {
    return emptyGameResult(game, host, port, e instanceof McPingError ? e.code : 'refused');
  }
}
