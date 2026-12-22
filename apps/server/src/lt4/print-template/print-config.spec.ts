import {
  DEFAULT_PRINT_CONFIG,
  normalizePrintConfig,
  PRINT_LIMITS,
  printPageSize,
} from '@docmost/editor-ext';

describe('Druckvorlagen: Einstellungen prüfen', () => {
  it('füllt fehlende oder falsche Werte mit dem Standard', () => {
    expect(normalizePrintConfig(null)).toEqual(DEFAULT_PRINT_CONFIG);
    expect(
      normalizePrintConfig({ format: 'toString', scale: 'x', margins: [], showTitle: 1 }),
    ).toEqual(DEFAULT_PRINT_CONFIG);
  });

  it('ist stabil: gültige Vorlagen bleiben unverändert', () => {
    const cfg = normalizePrintConfig({ format: 'A5', scheme: 'dark', orientation: 'landscape' });
    expect(normalizePrintConfig(cfg)).toEqual(cfg);
    expect(cfg.scheme).toBe('dark');
  });

  it('rechnet die Seitengröße inkl. Querformat und eigenem Format aus', () => {
    const size = (raw: object) => printPageSize(normalizePrintConfig(raw));
    expect(size({ format: 'A3', orientation: 'landscape' })).toEqual({ width: 420, height: 297 });
    expect(size({ format: 'custom', width: 100, height: 250.55 })).toEqual({
      width: 100,
      height: 250.6,
    });
    expect(size({ format: 'custom', width: 1, height: 99999 })).toEqual({
      width: PRINT_LIMITS.minSize,
      height: PRINT_LIMITS.maxSize,
    });
  });

  it('lässt immer Platz für den Inhalt', () => {
    const cfg = normalizePrintConfig({
      format: 'A6',
      margins: { top: 100, right: 100, bottom: 100, left: 50 },
    });
    expect(105 - cfg.margins.left - cfg.margins.right).toBeGreaterThanOrEqual(30);
    expect(148 - cfg.margins.top - cfg.margins.bottom).toBeGreaterThanOrEqual(30);
  });
});
