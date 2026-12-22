// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/** Gäste schreiben reinen Text; daraus wird ein einfaches Editor-Dokument ohne Links und Bilder. */
export function textToCommentDoc(text: string) {
  return {
    type: 'doc',
    content: text
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((line) => ({
        type: 'paragraph',
        ...(line ? { content: [{ type: 'text', text: line }] } : {}),
      })),
  };
}
