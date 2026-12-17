// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Lädt verschlüsselte Anhänge über Rust und hält Objekt-URLs im Speicher.
import { base64ToBytes, files } from "../lib/native";

const cache = new Map<string, Promise<string | null>>();

export function attachmentUrl(id: string, mimeType = "application/octet-stream") {
  if (!cache.has(id)) {
    cache.set(
      id,
      files.read(id).then((b64) => {
        if (!b64) return null;
        const bytes = base64ToBytes(b64);
        const blob = new Blob([bytes as BlobPart], { type: sniffSvg(bytes, mimeType) });
        return URL.createObjectURL(blob);
      }),
    );
  }
  return cache.get(id)!;
}

/** Beim Sperren alle entschlüsselten Bilder aus dem Speicher werfen. */
export function clearAttachmentCache() {
  for (const p of cache.values()) {
    p.then((u) => u && URL.revokeObjectURL(u)).catch(() => undefined);
  }
  cache.clear();
}

/**
 * SVG wird von Browsern nur mit passendem Typ als Bild angezeigt (kein Sniffing).
 * Wichtig für Platzhalter-Bilder (externer Speicher war beim Herunterladen weg).
 */
export function sniffSvg(bytes: Uint8Array, mimeType: string): string {
  if (mimeType !== "application/octet-stream") return mimeType;
  const head = new TextDecoder().decode(bytes.subarray(0, 256)).trimStart();
  return /^(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(head) ? "image/svg+xml" : mimeType;
}
