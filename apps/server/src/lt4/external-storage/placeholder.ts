// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Platzhalter für Dateien, deren externer Speicher gerade nicht erreichbar ist.
// Bilder bekommen ein SVG in genau der Originalgröße, damit sich die Seite nicht
// verschiebt; alle anderen Dateien eine kurze Erklärung.

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function placeholderSvg(opts: {
  width?: number | null;
  height?: number | null;
  fileName?: string | null;
  targetName?: string | null;
}): string {
  const w = Math.max(16, Math.min(20000, Math.round(opts.width || 640)));
  const h = Math.max(16, Math.min(20000, Math.round(opts.height || 360)));
  // Schrift relativ zur kleineren Kante, damit es auch in kleinen Bildern passt
  const fs = Math.max(8, Math.min(28, Math.round(Math.min(w, h) / 12)));
  const lines = [
    'Datei gerade nicht erreichbar',
    opts.targetName ? `Externer Speicher: ${opts.targetName}` : 'Externer Speicher',
    opts.fileName ?? '',
  ].filter(Boolean);
  const startY = h / 2 - ((lines.length - 1) * fs * 1.4) / 2;
  const text = lines
    .map(
      (l, i) =>
        `<text x="50%" y="${(startY + i * fs * 1.4).toFixed(1)}" font-size="${i === 0 ? fs : Math.round(fs * 0.8)}"${i === 0 ? ' font-weight="600"' : ''}>${esc(l.length > 60 ? l.slice(0, 57) + '…' : l)}</text>`,
    )
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${Math.min(12, w / 10)}" fill="#f1f3f5" stroke="#adb5bd" stroke-width="2" stroke-dasharray="8 6"/>` +
    `<g fill="#495057" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" text-anchor="middle" dominant-baseline="middle">${text}</g>` +
    `</svg>`
  );
}

export function placeholderHtml(fileName: string | null, targetName: string | null): string {
  return (
    '<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Datei nicht erreichbar</title>' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
    '<body style="font-family:system-ui,sans-serif;max-width:40rem;margin:4rem auto;padding:0 1rem;color:#333">' +
    '<h1 style="font-size:1.4rem">Datei gerade nicht erreichbar</h1>' +
    `<p>${fileName ? `<b>${esc(fileName)}</b> liegt` : 'Diese Datei liegt'} auf einem externen Speicher` +
    `${targetName ? ` (<b>${esc(targetName)}</b>)` : ''}, der im Moment nicht antwortet.</p>` +
    '<p>Bitte später noch einmal versuchen. Wenn das länger so bleibt, kann eine Person mit dem Recht ' +
    '„Externen Speicher verwalten“ unter Einstellungen &gt; Externer Speicher nachsehen.</p>' +
    '</body></html>'
  );
}

/** Platzhalter-Textdatei für Exporte (Client-App, .lt4docs). */
export function placeholderText(fileName: string | null, targetName: string | null): string {
  return [
    'LT4-Docs: Platzhalter',
    '',
    `Die Datei ${fileName ?? ''} lag beim Herunterladen auf einem externen Speicher${targetName ? ` (${targetName})` : ''},`,
    'der nicht erreichbar war. Lade die Seite später erneut herunter, um die echte Datei zu bekommen.',
    '',
  ].join('\n');
}
