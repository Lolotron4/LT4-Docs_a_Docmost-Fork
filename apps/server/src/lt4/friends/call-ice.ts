// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// STUN-/TURN-Server für den Voice-Chat (reine Funktionen).
//
// - STUN zeigt dem Browser nur seine öffentliche Adresse (kein Ton läuft darüber).
// - TURN leitet den Ton weiter, wenn zwei Netze keine direkte Verbindung erlauben
//   (z. B. Schulnetz <-> Mobilfunk). Zugangsdaten werden pro Anruf aus dem
//   gemeinsamen Geheimnis erzeugt (coturn "use-auth-secret") und laufen ab.
import { createHmac, randomBytes } from 'crypto';

export const FALLBACK_STUN = 'stun:stun.cloudflare.com:3478';
export const MAX_ICE_URLS = 4;
/** Gültigkeit der TURN-Zugangsdaten; laufende Verbindungen werden damit auch verlängert. */
export const TURN_TTL_SECONDS = 12 * 60 * 60;

const HOST = String.raw`(?:\[[0-9a-fA-F:.]+\]|[A-Za-z0-9](?:[A-Za-z0-9.-]{0,252}[A-Za-z0-9])?)`;
const STUN_RE = new RegExp(`^stuns?:${HOST}(?::\\d{1,5})?$`);
const TURN_RE = new RegExp(`^turns?:${HOST}(?::\\d{1,5})?(?:\\?transport=(?:udp|tcp))?$`);

export interface IceServer {
  urls: string[];
  username?: string;
  credential?: string;
}

export interface IceSettings {
  /** null = Standard (LT4_STUN_URLS oder Cloudflare), '' = kein STUN */
  callStunUrls: string | null;
  /** '' = LT4_TURN_URLS verwenden */
  callTurnUrls: string;
  /** '' = LT4_TURN_SECRET verwenden */
  callTurnSecret: string;
  callRelayOnly: boolean;
}

function split(raw: unknown): string[] {
  return typeof raw === 'string' ? raw.split(/[\s,]+/).filter(Boolean) : [];
}

export function invalidIceUrls(raw: unknown, kind: 'stun' | 'turn'): string[] {
  const re = kind === 'stun' ? STUN_RE : TURN_RE;
  return split(raw).filter((u) => !re.test(u));
}

/** Nur gültige Adressen, mit Komma getrennt. */
export function cleanIceUrls(raw: unknown, kind: 'stun' | 'turn'): string {
  const re = kind === 'stun' ? STUN_RE : TURN_RE;
  return [...new Set(split(raw).filter((u) => re.test(u)))].slice(0, MAX_ICE_URLS).join(', ');
}

export function defaultStunUrls(env: NodeJS.ProcessEnv = process.env): string {
  const raw = (env.LT4_STUN_URLS ?? '').trim();
  if (raw.toLowerCase() === 'none') return '';
  return cleanIceUrls(raw, 'stun') || FALLBACK_STUN;
}

export function turnConfig(s: IceSettings, env: NodeJS.ProcessEnv = process.env) {
  const urls = split(s.callTurnUrls || cleanIceUrls(env.LT4_TURN_URLS, 'turn'));
  const secret = s.callTurnSecret || (env.LT4_TURN_SECRET ?? '').trim();
  return urls.length && secret ? { urls, secret } : null;
}

/** Konfiguration für RTCPeerConnection mit frischen TURN-Zugangsdaten. */
export function iceConfig(s: IceSettings, env: NodeJS.ProcessEnv = process.env, now = Date.now()) {
  const iceServers: IceServer[] = [];
  const stun = split(s.callStunUrls ?? defaultStunUrls(env));
  const turn = turnConfig(s, env);
  if (stun.length) iceServers.push({ urls: stun });
  if (turn) {
    // Zufallswert statt Personen-ID: der TURN-Server soll nicht wissen, wer telefoniert
    const username = `${Math.floor(now / 1000) + TURN_TTL_SECONDS}:${randomBytes(6).toString('hex')}`;
    iceServers.push({
      urls: turn.urls,
      username,
      credential: createHmac('sha1', turn.secret).update(username).digest('base64'),
    });
  }
  return {
    iceServers,
    // Ohne TURN gäbe es bei "relay" gar keine Verbindung
    iceTransportPolicy: s.callRelayOnly && turn ? ('relay' as const) : ('all' as const),
  };
}
