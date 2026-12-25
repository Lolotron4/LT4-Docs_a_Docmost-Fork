// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * 3D-Formen der Bausteine aus einfachen Quadern (eigene Gestaltung, keine
 * fremden Texturen oder Modelle). Maße in Sechzehnteln eines Blocks.
 */
import { RS_COLORS, RS_VEC, type RsCell, type RsDir } from "@docmost/editor-ext";
import { dustColor, type DustSides } from "./redstone-draw2d";

export type ShapeLook = "lit" | "glow" | "clear";
export interface ShapeBox {
  /** x0, y0, z0, x1, y1, z1 */
  b: [number, number, number, number, number, number];
  color: string;
  look: ShapeLook;
}

const WOOD = "#8a6239";
const ON = "#ff5a3c";
const OFF = "#6b1a14";

/** Quader in Blickrichtung Norden (-z) nach d drehen */
function turn(b: ShapeBox["b"], d: RsDir): ShapeBox["b"] {
  const [x0, y0, z0, x1, y1, z1] = b;
  switch (d) {
    case 3:
      return [16 - x1, y0, 16 - z1, 16 - x0, y1, 16 - z0];
    case 5:
      return [16 - z1, y0, x0, 16 - z0, y1, x1];
    case 4:
      return [z0, y0, 16 - x1, z1, y1, 16 - x0];
    case 1:
      return [x0, 16 - z1, y0, x1, 16 - z0, y1];
    case 0:
      return [x0, z0, 16 - y1, x1, z1, 16 - y0];
    default:
      return b;
  }
}

export function shapeOf(cell: RsCell, sides?: DustSides): ShapeBox[] {
  const out: ShapeBox[] = [];
  const add = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: string, look: ShapeLook = "lit", d?: RsDir) =>
    out.push({ b: d === undefined ? [x0, y0, z0, x1, y1, z1] : turn([x0, y0, z0, x1, y1, z1], d), color, look });
  const signal = cell.on ? ON : OFF;
  const glow: ShapeLook = cell.on ? "glow" : "lit";
  const d = cell.d;
  switch (cell.t) {
    case "solid":
      add(0, 0, 0, 16, 16, 16, RS_COLORS[cell.c] ?? RS_COLORS[0]);
      break;
    case "obsidian":
      add(0, 0, 0, 16, 16, 16, "#2c2140");
      break;
    case "glass":
      add(0.05, 0.05, 0.05, 15.95, 15.95, 15.95, "#bfe6f5", "clear");
      break;
    case "slime":
    case "honey": {
      const s = cell.t === "slime";
      add(0.05, 0.05, 0.05, 15.95, 15.95, 15.95, s ? "#7ed067" : "#f0ad3a", "clear");
      add(3, 3, 3, 13, 13, 13, s ? "#5eaa4b" : "#d98b1f");
      break;
    }
    case "dust": {
      const color = dustColor(cell.p);
      const look = cell.p > 0 ? "glow" : "lit";
      const s = sides ?? [1, 1, 1, 1];
      add(5.5, 0, 5.5, 10.5, 0.8, 10.5, color, look);
      ([2, 3, 4, 5] as RsDir[]).forEach((dir, i) => {
        if (!s[i]) return;
        add(6.5, 0, 0, 9.5, 0.7, 5.5, color, look, dir);
        if (s[i] === 2) add(6.5, 0, 0, 9.5, 16.5, 0.7, color, look, dir);
      });
      break;
    }
    case "torch": {
      const tip = cell.burnt ? "#2b2b2b" : signal;
      if (d < 2) {
        add(7, 0, 7, 9, 8, 9, WOOD);
        add(6.6, 8, 6.6, 9.4, 11, 9.4, tip, glow);
      } else {
        add(7, 3, 0, 9, 5, 3, WOOD, "lit", d);
        add(7, 4, 2, 9, 10, 4, WOOD, "lit", d);
        add(6.6, 10, 1.6, 9.4, 13, 4.4, tip, glow, d);
      }
      break;
    }
    case "repeater":
      add(0, 0, 0, 16, 2, 16, "#a9adb3");
      add(7, 2, 2, 9, 2.3, 14, signal, glow, d);
      add(6.8, 2, 2, 9.2, 7, 4.4, signal, glow, d);
      if (cell.lock) add(2, 2, 4 + cell.n * 2, 14, 4, 6 + cell.n * 2, "#3a3d42", "lit", d);
      else add(6.8, 2, 3.8 + cell.n * 2.2, 9.2, 7, 6.2 + cell.n * 2.2, signal, glow, d);
      break;
    case "comparator":
      add(0, 0, 0, 16, 2, 16, "#a9adb3");
      add(5, 2, 5, 11, 2.3, 11, signal, glow, d);
      add(3, 2, 11, 5.4, 7, 13.4, signal, glow, d);
      add(10.6, 2, 11, 13, 7, 13.4, signal, glow, d);
      add(6.8, 2, 2, 9.2, cell.m ? 5.5 : 3.5, 4.4, cell.m ? ON : OFF, cell.m ? "glow" : "lit", d);
      break;
    case "lever":
      // Form wie an der Nordwand, Boden und Decke werden mitgedreht
      add(5, 4, 0, 11, 12, 3, "#7d8188", "lit", d);
      add(7, cell.on ? 8.5 : 2.5, 3, 9, cell.on ? 10.5 : 4.5, 8, WOOD, "lit", d);
      add(7, cell.on ? 10 : 1, 7, 9, cell.on ? 13 : 4, 10.5, cell.on ? ON : WOOD, glow, d);
      break;
    case "button":
      add(5, 6, 0, 11, 10, cell.on ? 1 : 2.4, cell.m ? "#b98a55" : "#8f949b", "lit", d);
      break;
    case "plate":
      add(1, 0, 1, 15, cell.on ? 0.5 : 1.2, 15, cell.on ? "#d98078" : "#b4b8be");
      break;
    case "rsblock":
      add(0, 0, 0, 16, 16, 16, "#d02a1c");
      break;
    case "lamp":
      add(0, 0, 0, 16, 16, 16, cell.on ? "#ffdf8a" : "#6e4a2b", glow);
      break;
    case "bulb":
      add(0.6, 0.6, 0.6, 15.4, 15.4, 15.4, cell.on ? "#ffe9a3" : "#4a2a18", glow);
      for (const y of [0, 14]) add(0, y, 0, 16, y + 2, 16, "#c0703f");
      for (const [x, z] of [[0, 0], [14, 0], [0, 14], [14, 14]]) add(x, 2, z, x + 2, 14, z + 2, "#c0703f");
      if (cell.pow) add(7, 16, 7, 9, 16.4, 9, ON, "glow");
      break;
    case "piston":
      add(0, 0, 4, 16, 16, 16, "#7d8188", "lit", d);
      if (cell.ext) add(6, 6, 0, 10, 10, 4, WOOD, "lit", d);
      else {
        add(0, 0, 0, 16, 16, 4, "#c59a62", "lit", d);
        if (cell.m) add(2, 2, -0.3, 14, 14, 0, "#7dc169", "lit", d);
      }
      break;
    case "head":
      add(6, 6, 4, 10, 10, 16, WOOD, "lit", d);
      add(0, 0, 0, 16, 16, 4, "#c59a62", "lit", d);
      if (cell.m) add(2, 2, -0.3, 14, 14, 0, "#7dc169", "lit", d);
      break;
    case "observer":
      add(0, 0, 0, 16, 16, 16, "#6c7178");
      add(2, 8, -0.2, 6, 12, 0, "#1e2125", "lit", d);
      add(10, 8, -0.2, 14, 12, 0, "#1e2125", "lit", d);
      add(4, 3, -0.2, 12, 5, 0, "#1e2125", "lit", d);
      add(6, 6, 16, 10, 10, 16.2, signal, glow, d);
      break;
    case "note":
      add(0, 0, 0, 16, 16, 16, "#7a4a2c");
      add(3, 16, 3, 13, 16.2, 13, cell.pow ? "#9fe870" : "#4a2a16", cell.pow ? "glow" : "lit");
      break;
    case "barrel":
      add(0, 0, 0, 16, 16, 16, "#9a6b3d");
      for (const y of [2, 12]) add(-0.2, y, -0.2, 16.2, y + 2, 16.2, "#6d7076");
      add(3, 16, 3, 13, 16.2, 13, "#4a2f17");
      if (cell.n) add(3, 16.2, 13 - (10 * cell.n) / 15, 13, 16.3, 13, "#d9b06a");
      break;
    case "door": {
      const side = cell.on ? ([0, 1, 5, 4, 2, 3] as RsDir[])[d] : d;
      add(0, 0, 0, 16, 16, 3, "#d5d9de", "lit", side);
      if (cell.m) add(3, 5, -0.1, 13, 12, 3.1, "#6d7680", "lit", side);
      else add(12, 11, -0.6, 14, 13, 3.6, "#6d7680", "lit", side);
      break;
    }
    case "trapdoor":
      if (cell.on) add(0, 0, 0, 16, 16, 3, "#d5d9de", "lit", d);
      else {
        add(0, 0, 0, 16, 3, 16, "#d5d9de");
        add(4, 3, 4, 12, 3.1, 12, "#7c858f");
      }
      break;
    default:
  }
  return out;
}

/** Alle Quader einer Zelle samt Versatz während einer Bewegung (in Blöcken) */
export function shapesAt(cell: RsCell, alpha: number, sides?: DustSides): { boxes: ShapeBox[]; offset: [number, number, number] }[] {
  if (cell.t !== "moving" || !cell.inner) return [{ boxes: shapeOf(cell, sides), offset: [0, 0, 0] }];
  const p = (cell.lastProg ?? 0) + ((cell.prog ?? 0) - (cell.lastProg ?? 0)) * alpha;
  const v = RS_VEC[cell.d];
  const k = 1 - p;
  if (cell.source && !cell.extending)
    return [
      { boxes: shapeOf({ ...cell.inner, t: "head" }), offset: [v[0] * k, v[1] * k, v[2] * k] },
      { boxes: shapeOf({ ...cell.inner, ext: true }), offset: [0, 0, 0] },
    ];
  return [{ boxes: shapeOf(cell.inner), offset: [-v[0] * k, -v[1] * k, -v[2] * k] }];
}
