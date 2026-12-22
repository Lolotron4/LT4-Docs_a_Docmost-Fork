// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Papierformat einer PDF erraten (erste MediaBox). Nur ein Vorschlag für das
// Formular; steckt die Angabe komprimiert in der Datei, bleibt es bei A4.
import { PRINT_FORMATS, type PrintConfig, type PrintFormat } from "@docmost/editor-ext";

const MM_PER_PT = 25.4 / 72;

export function formatFromSize(width: number, height: number): Partial<PrintConfig> {
  const orientation = width > height ? "landscape" : "portrait";
  const [short, long] = width > height ? [height, width] : [width, height];
  const known = Object.entries(PRINT_FORMATS).find(
    ([, [w, h]]) => Math.abs(w - short) < 2 && Math.abs(h - long) < 2,
  );
  return known
    ? { format: known[0] as PrintFormat, orientation }
    : { format: "custom", width: short, height: long, orientation };
}

export function guessPdfFormat(data: ArrayBuffer): Partial<PrintConfig> {
  const text = new TextDecoder("latin1").decode(data);
  const box = text.match(/\/MediaBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/);
  if (!box) return {};
  const [x1, y1, x2, y2] = box.slice(1).map(Number);
  const width = Math.abs(x2 - x1) * MM_PER_PT;
  const height = Math.abs(y2 - y1) * MM_PER_PT;
  return width > 0 && height > 0 ? formatFromSize(width, height) : {};
}
