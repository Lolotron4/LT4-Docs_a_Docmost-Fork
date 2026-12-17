// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Antwort, wenn eine Datei auf einem externen Speicher liegt, der gerade nicht
// erreichbar ist: Bilder als gleich großes SVG, alles andere als Hinweis (503).
import { FastifyReply } from 'fastify';
import { ExternalFileUnavailableError } from './external-storage.router';
import { placeholderHtml, placeholderSvg } from './placeholder';
import { kindOf } from './storage-settings';

export function isExternalUnavailable(err: unknown): err is ExternalFileUnavailableError {
  return err instanceof ExternalFileUnavailableError;
}

export function sendExternalPlaceholder(res: FastifyReply, err: unknown, fileName?: string | null): boolean {
  if (!isExternalUnavailable(err) || res.sent) return false;
  const m = err.meta;
  res.removeHeader('Content-Disposition');
  res.removeHeader('Content-Length');
  res.removeHeader('Content-Range');
  res.removeHeader('Accept-Ranges');
  res.header('Cache-Control', 'no-store');
  res.header('X-LT4-Placeholder', 'external-unavailable');
  if (kindOf(fileName ?? m.filePath, m.mimeType) === 'image') {
    res.status(200);
    res.header('Content-Type', 'image/svg+xml; charset=utf-8');
    res.send(placeholderSvg({ width: m.width, height: m.height, fileName, targetName: m.targetName }));
    return true;
  }
  res.status(503);
  res.header('Retry-After', '60');
  res.header('Content-Type', 'text/html; charset=utf-8');
  res.send(placeholderHtml(fileName ?? null, m.targetName));
  return true;
}
