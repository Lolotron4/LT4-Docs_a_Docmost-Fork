// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Nach dem Ersetzen einer Datei: Name, Adresse und Größe in den Knoten der
// Seiten nachziehen. Die Datei-ID bleibt, alte Adressen funktionieren weiter.
import * as Y from 'yjs';

export interface ReplacedFile {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
}

/** Welche Attribute eines Knotens Adresse, Dateiname, Art und Größe enthalten. */
const FILE_NODES: Record<string, { url: string; name: string; mime?: string; size: string }> = {
  attachment: { url: 'url', name: 'name', mime: 'mime', size: 'size' },
  audio: { url: 'src', name: 'name', size: 'size' },
  musicTrack: { url: 'src', name: 'fileName', mime: 'mime', size: 'size' },
};

export const fileUrl = (id: string, fileName: string) => `/api/files/${id}/${encodeURIComponent(fileName)}`;

/** Aktualisiert alle Knoten mit dieser Datei-ID und gibt ihre Anzahl zurück. */
export function updateFileNodes(root: Y.XmlElement | Y.XmlFragment, file: ReplacedFile): number {
  let count = 0;
  for (const child of root.toArray()) {
    if (!(child instanceof Y.XmlElement)) continue;
    const attrs = FILE_NODES[child.nodeName];
    if (attrs && child.getAttribute('attachmentId') === file.id) {
      const set = (key: string, value: unknown) => child.setAttribute(key, value as any);
      set(attrs.url, fileUrl(file.id, file.fileName));
      set(attrs.name, file.fileName);
      if (attrs.mime) set(attrs.mime, file.mimeType);
      set(attrs.size, file.fileSize);
      count++;
    }
    count += updateFileNodes(child, file);
  }
  return count;
}
