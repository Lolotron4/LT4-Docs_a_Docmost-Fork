// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Druckvorlagen: Papierformat, Ränder, hell/dunkel, Kopf- und Fußzeile.
// Von Server (Prüfung beim Speichern) und Web-App (Druckdialog) gemeinsam genutzt.

export type PrintFormat = "A3" | "A4" | "A5" | "A6" | "Letter" | "custom";
export type PrintOrientation = "portrait" | "landscape";
export type PrintScheme = "light" | "dark";

export interface PrintLine {
  left: string;
  center: string;
  right: string;
}

export interface PrintConfig {
  format: PrintFormat;
  /** Nur bei format = "custom": Breite und Höhe in mm (wie angegeben, ohne Drehung). */
  width: number;
  height: number;
  orientation: PrintOrientation;
  scheme: PrintScheme;
  /** Ränder in mm */
  margins: { top: number; right: number; bottom: number; left: number };
  /** Schriftgröße/Skalierung des Inhalts in Prozent */
  scale: number;
  header: PrintLine;
  footer: PrintLine;
  showTitle: boolean;
  /** Zeile unter dem Titel: Autor und Stand */
  showInfo: boolean;
  /** Arbeitsblatt-Kopf: Name, Klasse, Datum zum Ausfüllen */
  nameLine: boolean;
  /** Jede Überschrift 1 beginnt auf einer neuen Seite */
  headingBreak: boolean;
  /** Zugeklappte Aufklappbereiche mitdrucken */
  openDetails: boolean;
}

/** Papiermaße in mm (Hochformat) */
export const PRINT_FORMATS: Record<Exclude<PrintFormat, "custom">, [number, number]> = {
  A3: [297, 420],
  A4: [210, 297],
  A5: [148, 210],
  A6: [105, 148],
  Letter: [215.9, 279.4],
};

export const PRINT_LIMITS = {
  minSize: 50,
  maxSize: 1200,
  maxMargin: 100,
  /** So viel Platz (mm) bleibt immer für den Inhalt übrig. */
  minContent: 30,
  minScale: 50,
  maxScale: 200,
  maxText: 200,
  maxName: 60,
};

export const DEFAULT_PRINT_CONFIG: PrintConfig = {
  format: "A4",
  width: 210,
  height: 297,
  orientation: "portrait",
  scheme: "light",
  margins: { top: 20, right: 18, bottom: 20, left: 18 },
  scale: 100,
  header: { left: "", center: "", right: "" },
  footer: { left: "{title}", center: "", right: "{page} / {pages}" },
  showTitle: true,
  showInfo: false,
  nameLine: false,
  headingBreak: false,
  openDetails: true,
};

const num = (v: unknown, min: number, max: number, fallback: number) => {
  const n = typeof v === "number" ? v : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.min(max, Math.max(min, n)) * 10) / 10;
};
const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

function line(raw: unknown, fallback: PrintLine): PrintLine {
  const r = obj(raw);
  const text = (v: unknown, fb: string) =>
    typeof v === "string" ? v.replace(/\s+/g, " ").slice(0, PRINT_LIMITS.maxText) : fb;
  return {
    left: text(r.left, fallback.left),
    center: text(r.center, fallback.center),
    right: text(r.right, fallback.right),
  };
}

/** Beliebige Eingabe in eine gültige Druckvorlage umwandeln. */
export function normalizePrintConfig(raw: unknown): PrintConfig {
  const r = obj(raw);
  const d = DEFAULT_PRINT_CONFIG;
  const m = obj(r.margins);
  const cfg: PrintConfig = {
    format: r.format === "custom" || Object.hasOwn(PRINT_FORMATS, String(r.format))
      ? (r.format as PrintFormat)
      : d.format,
    width: num(r.width, PRINT_LIMITS.minSize, PRINT_LIMITS.maxSize, d.width),
    height: num(r.height, PRINT_LIMITS.minSize, PRINT_LIMITS.maxSize, d.height),
    orientation: r.orientation === "landscape" ? "landscape" : "portrait",
    scheme: r.scheme === "dark" ? "dark" : "light",
    margins: {
      top: num(m.top, 0, PRINT_LIMITS.maxMargin, d.margins.top),
      right: num(m.right, 0, PRINT_LIMITS.maxMargin, d.margins.right),
      bottom: num(m.bottom, 0, PRINT_LIMITS.maxMargin, d.margins.bottom),
      left: num(m.left, 0, PRINT_LIMITS.maxMargin, d.margins.left),
    },
    scale: num(r.scale, PRINT_LIMITS.minScale, PRINT_LIMITS.maxScale, d.scale),
    header: line(r.header, d.header),
    footer: line(r.footer, d.footer),
    showTitle: bool(r.showTitle, d.showTitle),
    showInfo: bool(r.showInfo, d.showInfo),
    nameLine: bool(r.nameLine, d.nameLine),
    headingBreak: bool(r.headingBreak, d.headingBreak),
    openDetails: bool(r.openDetails, d.openDetails),
  };
  // Ränder dürfen den Inhalt nicht auffressen (z. B. A3-Ränder auf A6)
  const { width, height } = printPageSize(cfg);
  const fit = (a: number, b: number, total: number): [number, number] => {
    const max = total - PRINT_LIMITS.minContent;
    if (a + b <= max) return [a, b];
    const f = max / (a + b);
    return [Math.floor(a * f * 10) / 10, Math.floor(b * f * 10) / 10];
  };
  const [left, right] = fit(cfg.margins.left, cfg.margins.right, width);
  const [top, bottom] = fit(cfg.margins.top, cfg.margins.bottom, height);
  cfg.margins = { top, right, bottom, left };
  return cfg;
}

/** Tatsächliche Seitengröße in mm, Querformat berücksichtigt. */
export function printPageSize(
  cfg: Pick<PrintConfig, "format" | "width" | "height" | "orientation">,
): { width: number; height: number } {
  const [w, h] = cfg.format === "custom" ? [cfg.width, cfg.height] : PRINT_FORMATS[cfg.format];
  return cfg.orientation === "landscape" ? { width: h, height: w } : { width: w, height: h };
}
