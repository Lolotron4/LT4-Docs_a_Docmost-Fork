// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Draufsicht der Bausteine auf ein Canvas. Eigene Zeichnungen, je Block ein
 * Feld von 16×16 Einheiten (Ursprung oben links, Norden oben).
 */
import { RS_COLORS, RS_VEC, type RsBlock, type RsCell, type RsDir, rsMakeCell } from "@docmost/editor-ext";

type Ctx = CanvasRenderingContext2D;
export type DustSides = [number, number, number, number];

const mix = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;
/** Farbe von Redstone-Staub je Signalstärke 0–15 */
export const dustColor = (p: number) => (p <= 0 ? "#5a1512" : mix([130, 22, 16], [255, 58, 36], p / 15));

const ON = "#ff4a2e";
const OFF = "#6b1a14";
const STONE = "#a9adb3";
const DARK = "#4b5058";

function box(c: Ctx, x: number, y: number, w: number, h: number, fill: string, stroke?: string) {
  c.fillStyle = fill;
  c.fillRect(x, y, w, h);
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = 0.8;
    c.strokeRect(x + 0.4, y + 0.4, w - 0.8, h - 0.8);
  }
}
function dot(c: Ctx, x: number, y: number, r: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}
function tri(c: Ctx, pts: number[], fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  c.lineTo(pts[2], pts[3]);
  c.lineTo(pts[4], pts[5]);
  c.closePath();
  c.fill();
}
/** So drehen, dass eine nach Norden gezeichnete Form nach d zeigt */
function facing(c: Ctx, d: RsDir) {
  const turn = d === 5 ? 1 : d === 3 ? 2 : d === 4 ? 3 : 0;
  if (!turn) return;
  c.translate(8, 8);
  c.rotate((turn * Math.PI) / 2);
  c.translate(-8, -8);
}

/** Eine Zelle zeichnen. `c` ist schon auf das Feld verschoben und skaliert. */
export function drawCell(c: Ctx, cell: RsCell, sides?: DustSides) {
  c.save();
  switch (cell.t) {
    case "solid":
      box(c, 0, 0, 16, 16, RS_COLORS[cell.c] ?? RS_COLORS[0], "rgba(0,0,0,.28)");
      c.fillStyle = "rgba(255,255,255,.16)";
      c.fillRect(0.8, 0.8, 14.4, 1.4);
      break;
    case "obsidian":
      box(c, 0, 0, 16, 16, "#231a33", "#0d0915");
      for (const [x, y] of [[3, 4], [10, 3], [6, 9], [12, 11], [3, 13]]) box(c, x, y, 2, 1, "#5a4585");
      break;
    case "glass":
      box(c, 0, 0, 16, 16, "rgba(170,215,235,.28)", "#8fc3da");
      c.strokeStyle = "rgba(255,255,255,.8)";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(3, 8);
      c.lineTo(8, 3);
      c.moveTo(4, 12);
      c.lineTo(12, 4);
      c.stroke();
      break;
    case "slime":
    case "honey": {
      const s = cell.t === "slime";
      box(c, 0, 0, 16, 16, s ? "rgba(112,196,92,.7)" : "rgba(236,166,45,.75)", s ? "#4f9440" : "#b8741a");
      box(c, 4, 4, 8, 8, s ? "#5eaa4b" : "#d98b1f");
      break;
    }
    case "dust": {
      const col = dustColor(cell.p);
      const s = sides ?? [1, 1, 1, 1];
      if (s[0]) box(c, 6.5, 0, 3, 8, col);
      if (s[1]) box(c, 6.5, 8, 3, 8, col);
      if (s[2]) box(c, 0, 6.5, 8, 3, col);
      if (s[3]) box(c, 8, 6.5, 8, 3, col);
      dot(c, 8, 8, 3, col);
      // Staub, der an einer Wand hochklettert
      c.fillStyle = "rgba(255,255,255,.75)";
      if (s[0] === 2) c.fillRect(6.5, 0, 3, 1.2);
      if (s[1] === 2) c.fillRect(6.5, 14.8, 3, 1.2);
      if (s[2] === 2) c.fillRect(0, 6.5, 1.2, 3);
      if (s[3] === 2) c.fillRect(14.8, 6.5, 1.2, 3);
      break;
    }
    case "torch": {
      const col = cell.burnt ? "#2b2b2b" : cell.on ? ON : OFF;
      if (cell.on) dot(c, 8, 8, 6.5, "rgba(255,90,50,.28)");
      if (cell.d >= 2) {
        facing(c, cell.d);
        box(c, 7, 0, 2, 8, "#8a6239");
        dot(c, 8, 8, 2.8, col);
      } else {
        dot(c, 8, 8, 4, "#8a6239");
        dot(c, 8, 8, 2.8, col);
      }
      break;
    }
    case "repeater":
    case "comparator": {
      facing(c, cell.d);
      box(c, 0.5, 0.5, 15, 15, STONE, DARK);
      const col = cell.on ? ON : OFF;
      if (cell.t === "repeater") {
        tri(c, [8, 1, 4.5, 5, 11.5, 5], col);
        box(c, 7, 5, 2, 9, col);
        const y = 5.6 + cell.n * 2;
        if (cell.lock) box(c, 2, y - 1, 12, 2.4, "#3a3d42");
        else box(c, 5.6, y - 1, 4.8, 2.2, cell.on ? "#ffd2c4" : "#2a0d0a");
      } else {
        tri(c, [8, 5, 3, 12, 13, 12], col);
        dot(c, 4, 13, 1.7, col);
        dot(c, 12, 13, 1.7, col);
        dot(c, 8, 3, 1.9, cell.m ? ON : "#3c1512");
      }
      break;
    }
    case "lever": {
      const att = cell.d;
      if (att >= 2) facing(c, att);
      box(c, att >= 2 ? 4 : 5, att >= 2 ? 0 : 4, att >= 2 ? 8 : 6, att >= 2 ? 3.5 : 8, "#7d8188", DARK);
      c.strokeStyle = "#8a6239";
      c.lineWidth = 2.2;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(8, att >= 2 ? 3 : 8);
      c.lineTo(cell.on ? 12.5 : 3.5, att >= 2 ? 9 : cell.on ? 4 : 12);
      c.stroke();
      dot(c, cell.on ? 12.5 : 3.5, att >= 2 ? 9 : cell.on ? 4 : 12, 2, cell.on ? ON : OFF);
      break;
    }
    case "button": {
      const col = cell.m ? "#b98a55" : "#8f949b";
      if (cell.d >= 2) {
        facing(c, cell.d);
        box(c, 4.5, 0, 7, cell.on ? 1.6 : 3.2, col, DARK);
      } else box(c, 4.5, 5.5, 7, 5, col, cell.on ? ON : DARK);
      break;
    }
    case "plate":
      box(c, 1.5, 1.5, 13, 13, cell.on ? "#7f848b" : "#b4b8be", cell.on ? ON : DARK);
      break;
    case "rsblock":
      box(c, 0, 0, 16, 16, "#c4261a", "#6d100a");
      c.strokeStyle = "#ff6a52";
      c.lineWidth = 1;
      c.strokeRect(3, 3, 10, 10);
      c.strokeRect(6, 6, 4, 4);
      break;
    case "lamp":
      box(c, 0, 0, 16, 16, cell.on ? "#ffd977" : "#6e4a2b", cell.on ? "#d9902f" : "#3f2a18");
      box(c, 3, 3, 10, 10, cell.on ? "#fff1bd" : "#8a603b");
      break;
    case "bulb":
      box(c, 0, 0, 16, 16, "#c0703f", "#743c1c");
      dot(c, 8, 8, 5, cell.on ? "#ffe9a3" : "#5b341f");
      if (cell.pow) dot(c, 8, 8, 1.6, ON);
      break;
    case "piston":
    case "head": {
      const head = cell.t === "head";
      const plate = cell.m ? "#7dc169" : "#c59a62";
      if (cell.d < 2) {
        if (cell.d === 1) {
          box(c, 0, 0, 16, 16, cell.ext ? "#7d8188" : plate, DARK);
          if (cell.ext) box(c, 5.5, 5.5, 5, 5, "#8a6239");
          else c.strokeRect(4, 4, 8, 8);
        } else {
          box(c, 0, 0, 16, 16, head ? "#c59a62" : "#7d8188", DARK);
          dot(c, 8, 8, 2, DARK);
        }
        break;
      }
      facing(c, cell.d);
      if (head) {
        box(c, 6, 4, 4, 12, "#8a6239");
        box(c, 0, 0, 16, 4, plate, DARK);
      } else {
        box(c, 0, 4, 16, 12, "#7d8188", DARK);
        if (cell.ext) box(c, 6, 0, 4, 5, "#8a6239");
        else box(c, 0, 0, 16, 4, plate, DARK);
      }
      break;
    }
    case "observer": {
      if (cell.d >= 2) facing(c, cell.d);
      box(c, 0, 0, 16, 16, "#6c7178", "#33373d");
      if (cell.d === 0) {
        dot(c, 8, 8, 3, cell.on ? ON : OFF);
      } else if (cell.d === 1) {
        box(c, 3, 4, 3, 3, "#1e2125");
        box(c, 10, 4, 3, 3, "#1e2125");
        box(c, 4, 10, 8, 2, "#1e2125");
      } else {
        // Augen nach vorn, roter Ausgang hinten
        box(c, 2.5, 1, 3.5, 3, "#1e2125");
        box(c, 10, 1, 3.5, 3, "#1e2125");
        tri(c, [8, 6, 5, 10, 11, 10], "#b9bec5");
        dot(c, 8, 13.4, 1.9, cell.on ? ON : OFF);
      }
      break;
    }
    case "note":
      box(c, 0, 0, 16, 16, "#7a4a2c", "#40230f");
      c.fillStyle = cell.pow ? "#9fe870" : "#e6c9a8";
      c.beginPath();
      c.ellipse(6, 11.5, 2.4, 1.8, 0, 0, Math.PI * 2);
      c.fill();
      c.fillRect(7.4, 3.5, 1.2, 8);
      c.fillRect(7.4, 3.5, 4, 2);
      break;
    case "barrel":
      box(c, 0, 0, 16, 16, "#9a6b3d", "#4d3218");
      box(c, 3, 3, 10, 10, "#5a3b1f");
      if (cell.n) box(c, 3, 3 + 10 * (1 - cell.n / 15), 10, (10 * cell.n) / 15, "#d9b06a");
      break;
    case "door":
      facing(c, cell.on ? (([0, 1, 5, 4, 2, 3] as RsDir[])[cell.d] as RsDir) : cell.d);
      box(c, 0, 0, 16, 3.4, "#d5d9de", DARK);
      if (cell.m) box(c, 5, 1, 6, 1.4, "#6d7680");
      break;
    case "trapdoor":
      facing(c, cell.d);
      if (cell.on) box(c, 0, 0, 16, 3.4, "#d5d9de", DARK);
      else {
        box(c, 0, 0, 16, 16, "#d5d9de", DARK);
        for (const [x, y] of [[3, 3], [9, 3], [3, 9], [9, 9]]) box(c, x, y, 4, 4, "#7c858f");
      }
      break;
    default:
  }
  c.restore();
}

/** Zelle samt Bewegung (Kolben, geschobene Blöcke) */
export function drawAt(c: Ctx, cell: RsCell, px: number, pz: number, scale: number, alpha: number, sides?: DustSides) {
  const at = (x: number, z: number, what: RsCell) => {
    c.save();
    c.translate(px + x * scale, pz + z * scale);
    c.scale(scale / 16, scale / 16);
    drawCell(c, what, sides);
    c.restore();
  };
  if (cell.t !== "moving" || !cell.inner) {
    at(0, 0, cell);
    return;
  }
  const p = (cell.lastProg ?? 0) + ((cell.prog ?? 0) - (cell.lastProg ?? 0)) * alpha;
  const v = RS_VEC[cell.d];
  if (cell.source && !cell.extending) {
    // Einfahrender Kolben: Stange wandert zurück zum Gehäuse
    at(v[0] * (1 - p), v[2] * (1 - p), { ...cell.inner, t: "head", ext: false });
    at(0, 0, { ...cell.inner, ext: true });
    return;
  }
  at(-v[0] * (1 - p), -v[2] * (1 - p), cell.inner);
}

/** Bild für den Baukasten */
export function drawIcon(canvas: HTMLCanvasElement, block: RsBlock, dir: RsDir) {
  const c = canvas.getContext("2d");
  if (!c) return;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.scale(canvas.width / 16, canvas.height / 16);
  const cell = rsMakeCell({ ...block, d: block.d ?? dir });
  if (block.t === "dust") cell.p = 12;
  if (block.t === "door") cell.m = 1;
  drawCell(c, cell);
}
