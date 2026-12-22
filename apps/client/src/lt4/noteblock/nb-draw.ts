// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Eigene, schlichte Blockgrafiken für den Notenblock-Block (Canvas).
 * Bewusst selbst gezeichnet: keine Texturen aus dem Spiel.
 */
import { nbPitchColor } from "@docmost/editor-ext";

type Ctx = CanvasRenderingContext2D;

/** Grundfarbe, Musterfarbe, Muster je Unterlage (Reihenfolge wie NB_INSTRUMENTS) */
const BASES: [string, string, "dots" | "planks" | "cracks" | "frame" | "weave" | "stripes" | "face" | "gem" | "plain"][] = [
  ["#8a6244", "#6d4a31", "dots"],
  ["#b98d58", "#8f6839", "planks"],
  ["#8b8f94", "#6b6f75", "cracks"],
  ["#e3d5a1", "#c7b67c", "dots"],
  ["#d9edf5", "#94bccc", "frame"],
  ["#eceef0", "#c4c9ce", "weave"],
  ["#a3abba", "#8891a3", "plain"],
  ["#f6cf3f", "#d19f16", "frame"],
  ["#a9ccf6", "#7ea9e2", "cracks"],
  ["#e9e4cd", "#bfb794", "stripes"],
  ["#dfe2e5", "#adb3b9", "frame"],
  ["#5a4437", "#3d2c23", "dots"],
  ["#e08a24", "#5e3408", "face"],
  ["#3fce73", "#1f9a4c", "gem"],
  ["#d2ae2c", "#a4452c", "stripes"],
  ["#f3ce78", "#a87536", "dots"],
  ["#c96f4e", "#9b4d32", "frame"],
  ["#a98270", "#7f5e4f", "frame"],
  ["#6f9c78", "#4d7657", "frame"],
  ["#52a38b", "#347a66", "frame"],
];

const DOTS = [[0.15, 0.2], [0.55, 0.12], [0.78, 0.4], [0.32, 0.5], [0.6, 0.68], [0.12, 0.76]];

export function drawBase(c: Ctx, x: number, y: number, w: number, h: number, instrument: number) {
  const [base, mark, kind] = BASES[instrument] ?? BASES[0];
  const u = Math.max(1, w / 14);
  c.save();
  c.beginPath();
  c.roundRect(x, y, w, h, u * 1.5);
  c.clip();
  c.fillStyle = base;
  c.fillRect(x, y, w, h);
  c.fillStyle = mark;
  c.strokeStyle = mark;
  c.lineWidth = u;
  const rect = (rx: number, ry: number, rw: number, rh: number) => c.fillRect(x + rx * w, y + ry * h, rw * w, rh * h);
  if (kind === "dots") for (const [dx, dy] of DOTS) rect(dx, dy, 0.14, 0.16);
  if (kind === "planks") {
    rect(0, 0.32, 1, 0.07);
    rect(0, 0.66, 1, 0.07);
    rect(0.6, 0, 0.06, 0.32);
    rect(0.25, 0.36, 0.06, 0.32);
    rect(0.7, 0.7, 0.06, 0.32);
  }
  if (kind === "cracks") {
    c.beginPath();
    for (const [a, b, d, e] of [[0.1, 0.3, 0.45, 0.2], [0.5, 0.55, 0.9, 0.45], [0.2, 0.8, 0.55, 0.75]]) {
      c.moveTo(x + a * w, y + b * h);
      c.lineTo(x + d * w, y + e * h);
    }
    c.stroke();
  }
  if (kind === "weave") for (let k = 0; k < 9; k++) rect((k % 3) * 0.34 + 0.06, Math.floor(k / 3) * 0.34 + 0.06, 0.2, 0.1);
  if (kind === "stripes") for (const s of [0.18, 0.5, 0.8]) rect(s, 0, 0.09, 1);
  if (kind === "face") {
    rect(0.2, 0.22, 0.18, 0.22);
    rect(0.62, 0.22, 0.18, 0.22);
    rect(0.2, 0.62, 0.6, 0.16);
  }
  if (kind === "gem") {
    c.beginPath();
    c.moveTo(x + w / 2, y + h * 0.15);
    c.lineTo(x + w * 0.8, y + h / 2);
    c.lineTo(x + w / 2, y + h * 0.85);
    c.lineTo(x + w * 0.2, y + h / 2);
    c.closePath();
    c.fill();
  }
  if (kind === "frame") c.strokeRect(x + u, y + u, w - 2 * u, h - 2 * u);
  c.restore();
}

/** Achtelnote */
export function drawNoteGlyph(c: Ctx, x: number, y: number, size: number, color: string) {
  c.save();
  c.fillStyle = color;
  c.strokeStyle = color;
  c.lineWidth = Math.max(1.5, size * 0.12);
  c.lineCap = "round";
  c.beginPath();
  c.ellipse(x - size * 0.14, y + size * 0.32, size * 0.22, size * 0.16, -0.35, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.moveTo(x + size * 0.05, y + size * 0.28);
  c.lineTo(x + size * 0.05, y - size * 0.42);
  c.quadraticCurveTo(x + size * 0.32, y - size * 0.3, x + size * 0.28, y - size * 0.02);
  c.stroke();
  c.restore();
}

/** Notenblock mit Unterlage; glow 0–1 = gerade gespielt */
export function drawNoteBlock(c: Ctx, x: number, y: number, size: number, instrument: number, pitch: number, glow: number) {
  const baseH = Math.round(size * 0.36);
  drawBase(c, x, y + size, size, baseH, instrument);
  c.save();
  c.beginPath();
  c.roundRect(x, y, size, size, size * 0.12);
  c.fillStyle = "#6e4630";
  c.fill();
  c.beginPath();
  c.roundRect(x + size * 0.11, y + size * 0.11, size * 0.78, size * 0.78, size * 0.08);
  c.fillStyle = glow > 0 ? "#53321f" : "#432818";
  c.fill();
  c.restore();
  const color = nbPitchColor(pitch);
  drawNoteGlyph(c, x + size / 2, y + size * 0.5, size * 0.62, color);
  if (glow > 0) {
    c.save();
    c.globalAlpha = glow;
    c.strokeStyle = color;
    c.lineWidth = 3;
    c.beginPath();
    c.roundRect(x - 1.5, y - 1.5, size + 3, size + 3, size * 0.14);
    c.stroke();
    drawNoteGlyph(c, x + size / 2, y - size * 0.1 - (1 - glow) * size * 0.35, size * 0.5, color);
    c.restore();
  }
}

/** Redstone-Verstärker von oben mit eingestellter Stufe 1–4 */
export function drawRepeater(c: Ctx, x: number, y: number, size: number, level: number, lit: boolean) {
  c.save();
  c.fillStyle = "#aeb2b7";
  c.beginPath();
  c.roundRect(x, y, size, size, size * 0.1);
  c.fill();
  c.fillStyle = lit ? "#ff3b2f" : "#7d1a14";
  c.fillRect(x + size * 0.1, y + size * 0.46, size * 0.8, size * 0.08);
  c.beginPath();
  c.arc(x + size * 0.84, y + size * 0.5, size * 0.12, 0, Math.PI * 2);
  c.fill();
  // Der verschiebbare Stift: je weiter links, desto länger die Verzögerung
  c.beginPath();
  c.arc(x + size * (0.7 - level * 0.13), y + size * 0.5, size * 0.12, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#24272b";
  c.font = `600 ${Math.round(size * 0.36)}px sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "top";
  c.fillText(String(level), x + size / 2, y + size * 0.62);
  c.restore();
}

export interface NbTheme {
  bg: string;
  alt: string;
  line: string;
  strong: string;
  text: string;
  dim: string;
  primary: string;
}

export function readTheme(el: Element): NbTheme {
  const s = getComputedStyle(el);
  const v = (name: string, fallback: string) => s.getPropertyValue(name).trim() || fallback;
  return {
    bg: v("--lt4-nb-bg", "#fff"),
    alt: v("--lt4-nb-alt", "#f1f3f5"),
    line: v("--lt4-nb-line", "#dee2e6"),
    strong: v("--lt4-nb-strong", "#adb5bd"),
    text: v("--lt4-nb-text", "#212529"),
    dim: v("--lt4-nb-dim", "#868e96"),
    primary: v("--lt4-nb-primary", "#228be6"),
  };
}

/** Canvas auf die Anzeigegröße bringen; liefert den Kontext in CSS-Pixeln */
export function prepareCanvas(canvas: HTMLCanvasElement, w: number, h: number): Ctx | null {
  const ratio = Math.min(3, window.devicePixelRatio || 1);
  const pw = Math.round(w * ratio);
  const ph = Math.round(h * ratio);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  }
  const c = canvas.getContext("2d");
  c?.setTransform(ratio, 0, 0, ratio, 0, 0);
  return c;
}
