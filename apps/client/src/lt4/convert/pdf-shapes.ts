// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Farbige Flächen und Linien einer PDF-Seite aus der pdf.js-Operatorliste lesen.
// Damit bekommt PDF -> Word Hervorhebungen (Textmarker), Zellfarben und
// Unterstreichungen, die im PDF nur als gezeichnete Rechtecke/Linien vorliegen.

export interface PdfRect {
  /** Seitenkoordinaten in pt, Ursprung oben links */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** "#rrggbb" */
  color: string;
  kind: "fill" | "stroke";
}

type M = [number, number, number, number, number, number];

function mul(m: M, n: M): M {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

function apply(m: M, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function hex(v: number) {
  return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
}

function toHex(color: unknown): string | null {
  if (typeof color === "string") {
    if (/^#[0-9a-f]{6}$/i.test(color)) return color.toLowerCase();
    return null;
  }
  if (Array.isArray(color) || ArrayBuffer.isView(color)) {
    const c = Array.from(color as ArrayLike<number>);
    if (c.length >= 3) {
      const scale = c.some((x) => x > 1) ? 1 : 255;
      return `#${hex(c[0] * scale)}${hex(c[1] * scale)}${hex(c[2] * scale)}`;
    }
  }
  return null;
}

/**
 * Rechtecke (Begrenzungsrahmen) aller gefüllten und gezeichneten Pfade.
 * viewportTransform: page.getViewport({ scale: 1 }).transform
 */
export function extractRects(
  opList: { fnArray: number[]; argsArray: any[] },
  OPS: Record<string, number>,
  viewportTransform: number[],
): PdfRect[] {
  const out: PdfRect[] = [];
  let ctm: M = viewportTransform.slice(0, 6) as M;
  let fill = "#000000";
  let stroke = "#000000";
  let lineWidth = 1;
  const stack: { ctm: M; fill: string; stroke: string; lineWidth: number }[] = [];
  const fillOps = new Set([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  const strokeOps = new Set([OPS.stroke, OPS.closeStroke]);

  const { fnArray, argsArray } = opList;
  for (let i = 0; i < fnArray.length && out.length < 5000; i++) {
    const fn = fnArray[i];
    const args = argsArray[i];
    switch (fn) {
      case OPS.save:
        stack.push({ ctm, fill, stroke, lineWidth });
        break;
      case OPS.restore: {
        const s = stack.pop();
        if (s) ({ ctm, fill, stroke, lineWidth } = s);
        break;
      }
      case OPS.transform:
        ctm = mul(ctm, args as M);
        break;
      case OPS.paintFormXObjectBegin:
        stack.push({ ctm, fill, stroke, lineWidth });
        if (Array.isArray(args?.[0]) || ArrayBuffer.isView(args?.[0])) ctm = mul(ctm, Array.from(args[0] as ArrayLike<number>) as M);
        break;
      case OPS.paintFormXObjectEnd: {
        const s = stack.pop();
        if (s) ({ ctm, fill, stroke, lineWidth } = s);
        break;
      }
      case OPS.setLineWidth:
        lineWidth = Number(args?.[0]) || 0;
        break;
      case OPS.setFillRGBColor:
        fill = toHex(args?.[0]) ?? toHex(args) ?? fill;
        break;
      case OPS.setStrokeRGBColor:
        stroke = toHex(args?.[0]) ?? toHex(args) ?? stroke;
        break;
      case OPS.setFillGray:
        fill = toHex([args?.[0] ?? 0, args?.[0] ?? 0, args?.[0] ?? 0]) ?? fill;
        break;
      case OPS.setStrokeGray:
        stroke = toHex([args?.[0] ?? 0, args?.[0] ?? 0, args?.[0] ?? 0]) ?? stroke;
        break;
      case OPS.constructPath: {
        const op = args?.[0];
        const minMax = args?.[2];
        if (!minMax || minMax.length < 4) break;
        const isFill = fillOps.has(op);
        const isStroke = strokeOps.has(op);
        if (!isFill && !isStroke) break;
        const pts = [
          apply(ctm, minMax[0], minMax[1]),
          apply(ctm, minMax[2], minMax[1]),
          apply(ctm, minMax[0], minMax[3]),
          apply(ctm, minMax[2], minMax[3]),
        ];
        let x0 = Math.min(...pts.map((p) => p[0]));
        let x1 = Math.max(...pts.map((p) => p[0]));
        let y0 = Math.min(...pts.map((p) => p[1]));
        let y1 = Math.max(...pts.map((p) => p[1]));
        if (isStroke) {
          // Linienstärke (ungefähr in Seitenpunkten) dazurechnen
          const w = Math.abs(lineWidth * Math.hypot(ctm[0], ctm[1])) / 2;
          x0 -= w;
          x1 += w;
          y0 -= w;
          y1 += w;
        }
        if (!Number.isFinite(x0 + x1 + y0 + y1)) break;
        out.push({ x0, y0, x1, y1, color: isFill ? fill : stroke, kind: isFill ? "fill" : "stroke" });
        break;
      }
    }
  }
  return out;
}

function isWhite(c: string) {
  return /^#(f[a-f]){3}$|^#ffffff$/i.test(c) || c === "#fefefe";
}

function isDark(c: string) {
  const r = parseInt(c.slice(1, 3), 16);
  const g = parseInt(c.slice(3, 5), 16);
  const b = parseInt(c.slice(5, 7), 16);
  return r + g + b < 200;
}

export interface StyledBox {
  x: number;
  /** Grundlinie von oben */
  y: number;
  width: number;
  fontSize: number;
}

/**
 * Hintergrundfarbe (Textmarker/Zellfarbe) und Unterstreichung für ein Textstück.
 */
export interface PageShapes {
  fills: PdfRect[];
  /** dünne waagerechte Linien, die keine Tabellenrahmen sind */
  hlines: PdfRect[];
}

export function pageShapes(rects: PdfRect[]): PageShapes {
  const fills = rects.filter((r) => r.kind === "fill" && !isWhite(r.color) && r.y1 - r.y0 > 3 && r.x1 - r.x0 > 2);
  const thin = rects.filter((r) => r.y1 - r.y0 <= 2 && r.x1 - r.x0 >= 3);
  const vertical = rects.filter((r) => r.x1 - r.x0 <= 2 && r.y1 - r.y0 > 4);
  const hlines = thin.filter((l) => !isGridLine(l, vertical));
  return { fills, hlines };
}

export function styleForText(
  box: StyledBox,
  shapes: PageShapes,
  /** Linie darf breiter als das Textstück sein (einzelne Zeichen) */
  loose = false,
): { highlight?: string; underline?: boolean } {
  const rects = [...shapes.fills, ...shapes.hlines];
  const top = box.y - box.fontSize * 0.8;
  const bottom = box.y + box.fontSize * 0.2;
  const cx = box.x + box.width / 2;
  const cy = (top + bottom) / 2;
  let highlight: string | undefined;
  let bestArea = Infinity;
  let underline = false;
  for (const r of rects) {
    const w = r.x1 - r.x0;
    const h = r.y1 - r.y0;
    if (r.kind === "fill" && h > box.fontSize * 0.6 && w > 2) {
      // Fläche hinter dem Text (kleinste nehmen = am genauesten)
      if (cx >= r.x0 && cx <= r.x1 && cy >= r.y0 && cy <= r.y1 && h < box.fontSize * 6) {
        const area = w * h;
        if (area < bestArea && !isDark(r.color)) {
          bestArea = area;
          highlight = r.color;
        }
      }
    }
    // dünne waagerechte Linie knapp unter der Grundlinie
    if (shapes.hlines.includes(r) && h <= Math.max(1.6, box.fontSize * 0.12) && w >= Math.min(box.width * 0.6, 6)) {
      const below = r.y0 - box.y;
      const overlap = Math.min(r.x1, box.x + box.width) - Math.max(r.x0, box.x);
      if (below >= -1 && below <= box.fontSize * 0.35 && overlap >= box.width * 0.5 && (loose || w <= box.width + box.fontSize * 1.2)) {
        underline = true;
      }
    }
  }
  return { highlight, underline: underline || undefined };
}

/** Tabellenrahmen: senkrechte Linien in der Nähe eines Endes heben eine Unterstreichung auf. */
export function isGridLine(line: PdfRect, vertical: PdfRect[]): boolean {
  return vertical.some(
    (r) =>
      (Math.abs(r.x0 - line.x0) < 2.5 || Math.abs(r.x1 - line.x1) < 2.5) &&
      r.y0 <= line.y1 + 2 &&
      r.y1 >= line.y0 - 2,
  );
}

/** Zeichenbreiten einer üblichen serifenlosen Schrift (Browser), sonst undefined */
export function makeCharWidth(): ((ch: string) => number) | undefined {
  try {
    const canvas: any =
      typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(8, 8) : document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;
    ctx.font = "20px Arial, Helvetica, sans-serif";
    const cache = new Map<string, number>();
    return (ch) => {
      let w = cache.get(ch);
      if (w === undefined) {
        w = ctx.measureText(ch).width || 10;
        cache.set(ch, w);
      }
      return w;
    };
  } catch {
    return undefined;
  }
}

export interface StyledPart {
  text: string;
  /** Versatz ab linker Kante in pt (geschätzt, gleich breite Zeichen angenommen) */
  dx: number;
  width: number;
  highlight?: string;
  underline?: boolean;
}

/**
 * Text eines Stücks nach Hintergrundfarbe/Unterstreichung aufteilen
 * (z. B. "SNM: 255.255.255.?" mit gelbem und pinkem Textmarker).
 */
export function splitByStyle(
  box: StyledBox,
  text: string,
  shapes: PageShapes,
  /** relative Zeichenbreite (z. B. per Canvas gemessen); ohne: alle gleich breit */
  charWidth?: (ch: string) => number,
): StyledPart[] {
  const chars = Array.from(text);
  if (!chars.length || box.width <= 0 || (!shapes.fills.length && !shapes.hlines.length)) {
    return [{ text, dx: 0, width: box.width, ...styleForText(box, shapes) }];
  }
  const whole = styleForText(box, shapes);
  const rel = chars.map((ch) => Math.max(0.01, charWidth?.(ch) ?? 1));
  const sum = rel.reduce((a, b) => a + b, 0);
  const parts: StyledPart[] = [];
  let pos = 0;
  chars.forEach((ch, i) => {
    const cw = (rel[i] / sum) * box.width;
    const dx = pos;
    pos += cw;
    const st = ch.trim()
      ? styleForText({ x: box.x + dx, y: box.y, width: cw, fontSize: box.fontSize }, shapes, true)
      : null;
    if (st && !whole.underline) st.underline = undefined;
    const last = parts[parts.length - 1];
    // Leerzeichen bleiben beim vorigen Teil
    if (last && (!st || (last.highlight === st.highlight && !!last.underline === !!st.underline))) {
      last.text += ch;
      last.width += cw;
    } else {
      parts.push({ text: ch, dx, width: cw, highlight: st?.highlight, underline: st?.underline });
    }
  });
  return parts;
}
