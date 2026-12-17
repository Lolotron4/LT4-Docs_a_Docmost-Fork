// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Platzhalter für Exporte (.lt4docs, Client-App offline), wenn eine Datei auf
// einem nicht erreichbaren externen Speicher liegt.
import { isExternalUnavailable } from './placeholder-response';
import { placeholderSvg, placeholderText } from './placeholder';
import { kindOf } from './storage-settings';

export function lt4ExportPlaceholder(
  a: { fileName: string; mimeType?: string | null },
  err: unknown,
): { data: string; mimeType: string } | null {
  if (!isExternalUnavailable(err)) return null;
  const m = err.meta;
  if (kindOf(a.fileName, a.mimeType) === 'image') {
    return {
      data: placeholderSvg({ width: m.width, height: m.height, fileName: a.fileName, targetName: m.targetName }),
      mimeType: 'image/svg+xml',
    };
  }
  return { data: placeholderText(a.fileName, m.targetName), mimeType: 'text/plain' };
}
