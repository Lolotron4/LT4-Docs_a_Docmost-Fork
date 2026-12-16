// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.

/** Endungen, die LibreOffice in PDF umwandeln soll (Liste wie im Browser-Teil). */
export const OFFICE_EXTENSIONS = [
  'docx', 'doc', 'odt', 'rtf', 'txt',
  'pptx', 'ppt', 'odp',
  'xlsx', 'xls', 'ods', 'csv',
];

export function officeServiceUrl(): string | null {
  const raw = String(process.env.LT4_OFFICE_URL ?? '').trim();
  if (!raw) return null;
  if (!/^https?:\/\//i.test(raw)) return null;
  return raw.replace(/\/+$/, '');
}

export function extensionOf(name: string): string {
  const file = String(name || '').split(/[\\/]/).pop() || '';
  const dot = file.lastIndexOf('.');
  return dot > 0 ? file.slice(dot + 1).toLowerCase() : '';
}

export function isOfficeConvertible(name: string): boolean {
  return OFFICE_EXTENSIONS.includes(extensionOf(name));
}

export function pdfFileName(name: string): string {
  const file = String(name || '').split(/[\\/]/).pop() || 'dokument';
  const dot = file.lastIndexOf('.');
  const base = (dot > 0 ? file.slice(0, dot) : file).replace(/["\r\n]/g, '').trim() || 'dokument';
  return `${base}.pdf`;
}
