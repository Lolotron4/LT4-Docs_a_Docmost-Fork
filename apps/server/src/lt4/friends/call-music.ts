// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Regeln der gemeinsamen Wiedergabeliste im Voice-Chat (ohne Datenbank, darum gut testbar).
import { BadRequestException } from '@nestjs/common';
import { CallMusic, musicPosition } from './call.service';

/** Springt "zurück" nach so vielen Sekunden an den Anfang statt zum vorigen Titel. */
const RESTART_SEC = 3;

export const seconds = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(24 * 3600, Math.max(0, n)) : 0;
};

export function cleanStreamUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 2000) return null;
  try {
    const url = new URL(raw);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

/** Ändert den Stand; true = es hat sich etwas geändert. */
export function applyMusic(
  m: CallMusic,
  cmd: { action?: unknown; trackId?: unknown; sec?: unknown },
  now = Date.now(),
): boolean {
  const go = (index: number, pos: number, playing: boolean) => {
    Object.assign(m, { index, pos, playing, at: now });
    return true;
  };
  const at = m.tracks.findIndex((t) => t.trackId === cmd.trackId);
  const current = m.tracks[m.index];
  switch (cmd.action) {
    case 'play':
      if (at >= 0) return go(at, 0, true);
      return !m.playing && go(m.index, m.pos, true);
    case 'pause':
      return m.playing && go(m.index, musicPosition(m, now), false);
    case 'seek':
      return current.kind === 'file' && go(m.index, seconds(cmd.sec), m.playing);
    case 'next':
      return go((m.index + 1) % m.tracks.length, 0, true);
    case 'prev':
      if (current.kind === 'file' && musicPosition(m, now) > RESTART_SEC) return go(m.index, 0, m.playing);
      return go(Math.max(0, m.index - 1), 0, true);
    case 'ended':
      // Meldet jeder Browser; nur die erste Meldung zum laufenden Titel zählt
      if (at !== m.index || !m.playing) return false;
      return m.index + 1 < m.tracks.length ? go(m.index + 1, 0, true) : go(0, 0, false);
    case 'remove': {
      if (at < 0) return false;
      m.tracks.splice(at, 1);
      if (at < m.index) m.index -= 1;
      else if (at === m.index) {
        const more = m.index < m.tracks.length;
        go(more ? m.index : 0, 0, more && m.playing);
      }
      return true;
    }
    case 'clear':
      m.tracks = [];
      return go(0, 0, false);
    default:
      throw new BadRequestException('Unknown command');
  }
}

/** "bytes=0-99" -> Bereich; null = ganze Datei, 'invalid' = nicht erfüllbar. */
export function parseRange(header: string | undefined, size: number) {
  const m = header?.match(/^bytes=(\d*)-(\d*)$/);
  if (!m || (!m[1] && !m[2])) return null;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return start >= size || start > end ? ('invalid' as const) : { start, end };
}
