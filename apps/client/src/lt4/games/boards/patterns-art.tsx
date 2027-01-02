// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Zeichnet "Musterwerk": Fliesen, Farbtropfen, Gebäude und die Fabrik. Alles selbst gezeichnet, keine Bilder.
import { useEffect, useRef } from "react";
import {
  PW, PW_BELT_SPEED, PW_CUT, PW_DX, PW_DY, PW_GROUND, PW_KINDS, PW_LEN, PW_PAINT, PW_SIZE, PW_TECH, pwCell, pwHall, pwHallBox, pwIsPaint, PwKind, PwPlaced, pwNext, pwOrder, pwOutputs, pwRowMax, pwRowPlace, pwTunnelEnd, PwWorld,
} from "@docmost/editor-ext";

export const STONES = ["", "#e9dfca", "#e0444a", "#f4c20d", "#3778d8", "#ee7f22", "#37a058", "#9a55c6"];
const BODY: Record<number, string> = {
  [PW.miner]: "#5b6b7f", [PW.saw]: "#c8643c", [PW.turner]: "#2f8f8a", [PW.mirror]: "#4a7fa8", [PW.press]: "#8a5a9e", [PW.painter]: "#c04a78", [PW.mixer]: "#7a6bd0", [PW.splitter]: "#4f8f4a", [PW.trash]: "#5a5550", [PW.sorter]: "#a8842c", [PW.tunnel]: "#566273", [PW.exit]: "#566273",
};
const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;

function round(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
/** Fliese oder Farbtropfen mittig auf (0, 0) in ein Quadrat der Kantenlänge s */
function drawItem(c: Ctx, item: number, s: number) {
  if (pwIsPaint(item)) {
    const r = s * 0.3;
    c.beginPath();
    c.moveTo(0, -s * 0.46);
    c.bezierCurveTo(r * 0.5, -s * 0.2, r, -s * 0.02, r, s * 0.13);
    c.arc(0, s * 0.13, r, 0, Math.PI);
    c.bezierCurveTo(-r, -s * 0.02, -r * 0.5, -s * 0.2, 0, -s * 0.46);
    c.fillStyle = STONES[item - PW_PAINT];
    c.fill();
    c.lineWidth = Math.max(0.6, s * 0.05);
    c.strokeStyle = "#0006";
    c.stroke();
    c.beginPath();
    c.arc(-r * 0.4, s * 0.16, r * 0.25, 0, TAU);
    c.fillStyle = "#fff9";
    c.fill();
    return;
  }
  round(c, -s / 2, -s / 2, s, s, s * 0.12);
  c.fillStyle = "#39404d";
  c.fill();
  const u = s / 3.25;
  for (let i = 0; i < 9; i++) {
    const color = pwCell(item, i);
    if (!color) continue;
    const x = ((i % 3) - 1.5) * u;
    const y = (Math.floor(i / 3) - 1.5) * u;
    c.fillStyle = STONES[color];
    round(c, x + u * 0.06, y + u * 0.06, u * 0.88, u * 0.88, u * 0.2);
    c.fill();
    if (s < 14) continue;
    c.fillStyle = "#ffffff50";
    c.fillRect(x + u * 0.2, y + u * 0.14, u * 0.6, u * 0.14);
  }
}
const sprites = new Map<string, HTMLCanvasElement>();
function sprite(item: number, size: number) {
  const key = `${item}:${size}`;
  let el = sprites.get(key);
  if (!el) {
    if (sprites.size > 500) sprites.clear();
    el = document.createElement("canvas");
    el.width = el.height = size;
    const c = el.getContext("2d")!;
    c.translate(size / 2, size / 2);
    drawItem(c, item, size * 0.96);
    sprites.set(key, el);
  }
  return el;
}

/** Sägemuster als Fliese: Das Ausgesägte ist orange, der Rest roh */
export const cutPicture = (cut: number) => Array.from({ length: 9 }, (_, i) => ((cut >> i) & 1 ? 5 : 1) * 8 ** i).reduce((a, b) => a + b, 0);
/** Achteldrehungen als Text */
export const turnText = (eighths: number) => (eighths === 4 ? "180°" : eighths < 4 ? `${eighths * 45}° ↻` : `${(8 - eighths) * 45}° ↺`);

/** Tunnelportal: Eingang verdeckt die vordere Hälfte des Feldes, Ausgang die hintere. Das Band darunter zeichnet drawBelt */
function drawPortal(c: Ctx, kind: number) {
  if (kind === PW.exit) c.scale(-1, 1);
  round(c, -0.06, -0.46, 0.54, 0.92, 0.14);
  c.fillStyle = BODY[kind];
  c.fill();
  c.lineWidth = 0.04;
  c.strokeStyle = "#0006";
  c.stroke();
  c.beginPath();
  c.ellipse(-0.04, 0, 0.13, 0.33, 0, 0, TAU);
  c.fillStyle = "#14171d";
  c.fill();
  if (kind === PW.exit) c.scale(-1, 1);
  c.beginPath();
  const x = kind === PW.exit ? -0.3 : 0.24;
  c.moveTo(x - 0.05, -0.13);
  c.lineTo(x + 0.08, 0);
  c.lineTo(x - 0.05, 0.13);
  c.lineWidth = 0.08;
  c.strokeStyle = "#ffd34d";
  c.stroke();
}

/** Gebäude in ein Einheitsfeld um (0, 0), Blick nach rechts; turn = Bewegung 0–1, null = steht */
function drawBuilding(c: Ctx, kind: number, turn: number | null) {
  const spin = (turn ?? 0) * TAU;
  c.lineCap = "round";
  c.lineJoin = "round";
  if (kind === PW.belt || kind === PW.cross) {
    c.fillStyle = "#5d6675";
    c.fillRect(-0.5, -0.36, 1, 0.72);
    if (kind === PW.cross) {
      c.fillRect(-0.36, -0.5, 0.72, 1);
      c.fillStyle = "#79859a";
      for (const [x, y] of [[-0.5, -0.5], [0.36, -0.5], [-0.5, 0.36], [0.36, 0.36]]) c.fillRect(x, y, 0.14, 0.14);
      chevron(c, 0.33, 0, 0);
      chevron(c, 0, 0.33, Math.PI / 2);
      chevron(c, -0.3, 0, 0);
      chevron(c, 0, -0.3, Math.PI / 2);
      return;
    }
    chevron(c, ((turn ?? 0.5) % 1) - 0.5, 0, 0);
    return;
  }
  if (kind === PW.tunnel || kind === PW.exit) {
    c.fillStyle = "#5d6675";
    c.fillRect(-0.5, -0.36, 1, 0.72);
    return drawPortal(c, kind);
  }
  // Auslässe
  c.fillStyle = "#2b303a";
  for (const d of pwOutputs(kind, 0)) {
    c.save();
    c.rotate((d * Math.PI) / 2);
    c.beginPath();
    c.moveTo(0.38, -0.2);
    c.lineTo(0.5, 0);
    c.lineTo(0.38, 0.2);
    c.fill();
    c.restore();
  }
  round(c, -0.42, -0.42, 0.84, 0.84, 0.16);
  c.fillStyle = BODY[kind];
  c.fill();
  c.lineWidth = 0.04;
  c.strokeStyle = "#0005";
  c.stroke();
  c.strokeStyle = "#fff";
  c.fillStyle = "#fff";
  c.lineWidth = 0.07;
  if (kind === PW.miner) {
    c.save();
    c.rotate(spin);
    for (let k = 0; k < 3; k++) {
      c.rotate(TAU / 3);
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0.24, 0);
      c.lineTo(0.16, 0.12);
      c.stroke();
    }
    c.restore();
  } else if (kind === PW.saw) {
    c.save();
    c.translate(0, -0.05);
    c.rotate(spin);
    c.beginPath();
    for (let k = 0; k < 16; k++) c[k ? "lineTo" : "moveTo"](Math.cos((k * TAU) / 16) * (k % 2 ? 0.2 : 0.29), Math.sin((k * TAU) / 16) * (k % 2 ? 0.2 : 0.29));
    c.closePath();
    c.fill();
    c.beginPath();
    c.arc(0, 0, 0.07, 0, TAU);
    c.fillStyle = BODY[kind];
    c.fill();
    c.restore();
  } else if (kind === PW.turner) {
    c.rotate(spin / 4);
    c.beginPath();
    c.arc(0, 0, 0.2, -2.6, 1.6);
    c.stroke();
    c.beginPath();
    c.moveTo(-0.13, 0.2);
    c.lineTo(0.02, 0.09);
    c.lineTo(0.02, 0.31);
    c.fill();
    c.rotate(-spin / 4);
  } else if (kind === PW.mirror) {
    c.setLineDash([0.09, 0.1]);
    c.beginPath();
    c.moveTo(0, -0.28);
    c.lineTo(0, 0.28);
    c.stroke();
    c.setLineDash([]);
    for (const x of [-1, 1]) {
      c.beginPath();
      c.moveTo(0.09 * x, -0.17);
      c.lineTo(0.29 * x, 0.17);
      c.lineTo(0.09 * x, 0.17);
      c.closePath();
      c[x < 0 ? "fill" : "stroke"]();
    }
  } else if (kind === PW.press) {
    const down = Math.sin(((turn ?? 0) * TAU) / 2) * 0.12;
    c.fillRect(-0.25, 0.14, 0.5, 0.1);
    c.fillRect(-0.25, -0.12 + down, 0.5, 0.1);
    c.fillRect(-0.05, -0.29, 0.1, 0.2 + down);
  } else if (kind === PW.painter) {
    c.fillRect(-0.26, -0.24, 0.42, 0.16);
    c.beginPath();
    c.moveTo(0.18, -0.16);
    c.lineTo(0.27, -0.16);
    c.lineTo(0.27, 0.02);
    c.lineTo(0, 0.02);
    c.lineTo(0, 0.26);
    c.stroke();
  } else if (kind === PW.mixer) {
    c.rotate(spin);
    [STONES[2], STONES[3], STONES[4]].forEach((color, k) => {
      c.beginPath();
      c.arc(Math.cos((k * TAU) / 3) * 0.15, Math.sin((k * TAU) / 3) * 0.15, 0.13, 0, TAU);
      c.fillStyle = color;
      c.fill();
    });
    c.rotate(-spin);
  } else if (kind === PW.splitter) {
    c.beginPath();
    c.moveTo(-0.26, 0);
    c.lineTo(0.26, 0);
    c.moveTo(0, -0.26);
    c.lineTo(0, 0.26);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 0.1, 0, TAU);
    c.fill();
  } else if (kind === PW.sorter) {
    c.beginPath();
    c.moveTo(-0.24, -0.22);
    c.lineTo(0.24, -0.22);
    c.lineTo(0.05, 0.04);
    c.lineTo(0.05, 0.27);
    c.lineTo(-0.05, 0.2);
    c.lineTo(-0.05, 0.04);
    c.closePath();
    c.fill();
  } else {
    c.beginPath();
    c.moveTo(-0.2, -0.2);
    c.lineTo(0.2, 0.2);
    c.moveTo(0.2, -0.2);
    c.lineTo(-0.2, 0.2);
    c.stroke();
  }
}
function chevron(c: Ctx, x: number, y: number, angle: number) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.beginPath();
  c.moveTo(-0.08, -0.15);
  c.lineTo(0.08, 0);
  c.lineTo(-0.08, 0.15);
  c.lineWidth = 0.07;
  c.strokeStyle = "#a9b4c4";
  c.stroke();
  c.restore();
}

/** Bild einer Fliese, eines Farbtropfens oder eines Gebäudes für Knöpfe und Karten */
export function PatternPicture({ item, kind, size, label }: { item?: number; kind?: PwKind; size: number; label?: string }) {
  const el = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const px = Math.min(3, window.devicePixelRatio || 1);
    const c = el.current!.getContext("2d")!;
    el.current!.width = el.current!.height = size * px;
    c.scale(px, px);
    c.translate(size / 2, size / 2);
    if (item) drawItem(c, item, size * 0.96);
    if (kind) {
      c.scale(size, size);
      drawBuilding(c, PW[kind], null);
    }
  }, [item, kind, size]);
  return <canvas ref={el} style={{ width: size, height: size, display: "block", flexShrink: 0 }} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })} />;
}

// ---------------------------------------------------------------- Fabrik
export interface Look {
  z: number;
  x: number;
  y: number;
}
export interface Ghost {
  cells: PwPlaced[];
  ok: (cell: number, kind: number) => boolean;
  /** Halle beim Verschieben: neue Mitte */
  hall?: number;
}
/** Richtung, aus der ein Band gespeist wird: gerade, oder um die Ecke, wenn nur eine Seite liefert */
export function beltEntry(w: PwWorld, cell: number): number {
  const dir = w.dir[cell];
  const feeds = (d: number) => {
    const from = pwNext(cell, (d + 2) % 4);
    return from >= 0 && w.kind[from] > 0 && pwOutputs(w.kind[from], w.dir[from]).includes(d);
  };
  if (feeds(dir)) return dir;
  const [left, right] = [feeds((dir + 1) % 4), feeds((dir + 3) % 4)];
  return left === right ? dir : left ? (dir + 1) % 4 : (dir + 3) % 4;
}
function drawBelt(c: Ctx, dir: number, entry: number, phase: number) {
  c.rotate((dir * Math.PI) / 2);
  if (dir === entry) return drawBuilding(c, PW.belt, phase);
  // Kurve: im gedrehten Feld kommt die Fliese von oben oder unten und geht nach rechts
  if (entry === (dir + 3) % 4) c.scale(1, -1);
  c.beginPath();
  c.arc(0.5, -0.5, 0.5, Math.PI / 2, Math.PI);
  c.lineWidth = 0.72;
  c.lineCap = "butt";
  c.strokeStyle = "#5d6675";
  c.stroke();
  c.lineCap = "round";
  const a = Math.PI - (phase * Math.PI) / 2;
  chevron(c, 0.5 + Math.cos(a) * 0.5, -0.5 + Math.sin(a) * 0.5, a - Math.PI / 2);
}
/** Ort auf dem Feld nach p Bandschritten, Mitte = 0 */
function along(from: number, to: number, p: number): [number, number] {
  const u = p / PW_LEN;
  if (from === to || u < 0) return [PW_DX[from] * (u - 0.5), PW_DY[from] * (u - 0.5)];
  const [a, b] = [(1 - u) ** 2, u ** 2];
  return [(-PW_DX[from] * a + PW_DX[to] * b) / 2, (-PW_DY[from] * a + PW_DY[to] * b) / 2];
}

export function paintFactory({ c, width, height, px, look, w, was, part, ms, dark, ghost, area, mark }: {
  c: Ctx; width: number; height: number; px: number; look: Look; w: PwWorld; was: { a: Int32Array; b: Int32Array; w: Int32Array; d: Int32Array }; part: number; ms: number; dark: boolean;
  ghost: Ghost | null; area: [number, number] | null; mark: number | null;
}) {
  const { z } = look;
  c.setTransform(px, 0, 0, px, 0, 0);
  c.fillStyle = dark ? "#11141a" : "#cfd5dc";
  c.fillRect(0, 0, width, height);
  c.translate(look.x, look.y);
  c.fillStyle = dark ? "#1f242d" : "#f0f2f4";
  c.fillRect(0, 0, PW_SIZE * z, PW_SIZE * z);
  const x0 = Math.max(0, Math.floor(-look.x / z));
  const y0 = Math.max(0, Math.floor(-look.y / z));
  const x1 = Math.min(PW_SIZE - 1, Math.ceil((width - look.x) / z));
  const y1 = Math.min(PW_SIZE - 1, Math.ceil((height - look.y) / z));
  if (z >= 11) {
    c.beginPath();
    for (let x = x0; x <= x1 + 1; x++) c.rect(x * z - 0.5, y0 * z, 1, (y1 - y0 + 1) * z);
    for (let y = y0; y <= y1 + 1; y++) c.rect(x0 * z, y * z - 0.5, (x1 - x0 + 1) * z, 1);
    c.fillStyle = dark ? "#2a303b" : "#e0e4e9";
    c.fill();
  }
  const s = Math.max(4, Math.round(z * px * 0.66));
  const put = (item: number, x: number, y: number, size = s / px) => c.drawImage(sprite(item, Math.round(size * px)), x * z - size / 2, y * z - size / 2, size, size);
  const cells: number[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * PW_SIZE + x;
    const g = w.ground[i];
    if (g) {
      const item = PW_GROUND[g];
      c.fillStyle = pwIsPaint(item) ? STONES[item - PW_PAINT] : dark ? "#8f866f" : "#b9ab8b";
      c.globalAlpha = pwIsPaint(item) ? 0.38 : 0.45;
      c.fillRect(x * z, y * z, z, z);
      if (z >= 9 && !w.kind[i]) {
        c.globalAlpha = 0.62;
        put(item, x + 0.5, y + 0.5);
      }
      c.globalAlpha = 1;
    }
    if (w.kind[i]) cells.push(i);
  }
  const at = (i: number, draw: () => void) => {
    c.save();
    c.translate(((i % PW_SIZE) + 0.5) * z, (Math.floor(i / PW_SIZE) + 0.5) * z);
    c.scale(z, z);
    draw();
    c.restore();
  };
  const speed = PW_BELT_SPEED[w.lvl[0]];
  const phase = (((w.t + part) * speed) / PW_LEN) % 1;
  for (const i of cells) {
    if (w.kind[i] === PW.tunnel || w.kind[i] === PW.exit) at(i, () => drawBelt(c, w.dir[i], w.dir[i], phase));
    if (w.kind[i] === PW.belt) at(i, () => drawBelt(c, w.dir[i], beltEntry(w, i), phase));
    if (w.kind[i] === PW.cross) at(i, () => drawBuilding(c, PW.cross, null));
  }
  const moving = (i: number, item: Int32Array, way: Int32Array, oldItem: Int32Array, oldWay: Int32Array, from: number, to: number) => {
    if (!item[i]) return;
    const start = oldItem[i] === item[i] && oldWay[i] <= way[i] ? oldWay[i] : way[i] - speed;
    const [dx, dy] = along(from, to, start + (way[i] - start) * part);
    put(item[i], (i % PW_SIZE) + 0.5 + dx, Math.floor(i / PW_SIZE) + 0.5 + dy);
  };
  if (z >= 6) for (const i of cells) {
    if (w.kind[i] === PW.belt || w.kind[i] === PW.tunnel || w.kind[i] === PW.exit) moving(i, w.a, w.w, was.a, was.w, w.f[i], w.dir[i]);
    if (w.kind[i] === PW.cross) {
      moving(i, w.a, w.w, was.a, was.w, w.f[i] & 3, w.f[i] & 3);
      moving(i, w.b, w.d, was.b, was.d, (w.f[i] >> 2) & 3, (w.f[i] >> 2) & 3);
    }
  }
  /** Ohne Wirkung: Tunnel ohne Gegenstück, Förderer zu weit hinten in der Reihe */
  const warn: number[] = [];
  const tunnels: [number, number][] = [];
  const rowMax = pwRowMax(w.lvl[PW_TECH.row]);
  for (const i of cells) {
    const kind = w.kind[i];
    if (kind === PW.belt || kind === PW.cross) continue;
    if (kind === PW.tunnel || kind === PW.exit) {
      const end = pwTunnelEnd(w, i);
      at(i, () => {
        c.rotate((w.dir[i] * Math.PI) / 2);
        drawPortal(c, kind);
      });
      if (end < 0) warn.push(i);
      else if (kind === PW.tunnel) tunnels.push([i, end]);
      continue;
    }
    // Bewegt sich nur, solange die Maschine arbeitet
    const works = w.w[i] !== was.w[i];
    at(i, () => {
      c.rotate((w.dir[i] * Math.PI) / 2);
      drawBuilding(c, kind, works && kind !== PW.splitter && kind !== PW.sorter ? (ms / 900) % 1 : null);
    });
    if (kind === PW.miner && pwRowPlace(w, i) > rowMax) warn.push(i);
    const [mx, my] = [(i % PW_SIZE) + 0.5, Math.floor(i / PW_SIZE) + 0.5];
    if (kind === PW.sorter && w.b[i] && z >= 14) put(w.b[i], mx, my, z * 0.46);
    if (kind === PW.saw && w.b[i] && w.b[i] !== PW_CUT && z >= 14) put(cutPicture(w.b[i]), mx, my, z * 0.46);
    if (kind === PW.turner && w.b[i] && w.b[i] !== 2 && z >= 18) {
      c.font = `700 ${z * 0.24}px sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillStyle = "#10303a";
      round(c, mx * z - z * 0.38, my * z + z * 0.1, z * 0.76, z * 0.3, z * 0.1);
      c.fill();
      c.fillStyle = "#fff";
      c.fillText(turnText(w.b[i]), mx * z, my * z + z * 0.26);
    }
  }
  // Unterirdischer Weg als gestrichelte Linie
  c.lineWidth = Math.max(1, z * 0.07);
  c.setLineDash([z * 0.2, z * 0.2]);
  c.strokeStyle = "#ffd34d90";
  for (const [a, b] of tunnels) {
    const [dx, dy] = [PW_DX[w.dir[a]], PW_DY[w.dir[a]]];
    c.beginPath();
    c.moveTo(((a % PW_SIZE) + 0.5 + dx * 0.5) * z, (Math.floor(a / PW_SIZE) + 0.5 + dy * 0.5) * z);
    c.lineTo(((b % PW_SIZE) + 0.5 - dx * 0.5) * z, (Math.floor(b / PW_SIZE) + 0.5 - dy * 0.5) * z);
    c.stroke();
  }
  c.setLineDash([]);
  for (const i of warn) at(i, () => {
    c.beginPath();
    c.arc(0.3, -0.3, 0.17, 0, TAU);
    c.fillStyle = "#e0444a";
    c.fill();
    c.fillStyle = "#fff";
    c.fillRect(0.275, -0.4, 0.05, 0.12);
    c.fillRect(0.275, -0.25, 0.05, 0.05);
  });

  // Halle mit dem gesuchten Muster auf dem Dach
  const { x: hallX, y: hallY, size } = pwHallBox(w);
  const k = (size / 4) * z;
  const [hx, hy, hs] = [hallX * z, hallY * z, size * z];
  round(c, hx + z * 0.06, hy + z * 0.06, hs - z * 0.12, hs - z * 0.12, z * 0.35);
  c.fillStyle = "#2c5f7c";
  c.fill();
  c.lineWidth = z * 0.12;
  c.strokeStyle = "#8fc1dc";
  c.stroke();
  const order = pwOrder(w.seed, w.order);
  put(order.pattern, hallX + size / 2, hallY + size * 0.4125, k * 2.3);
  const share = Math.min(1, w.have / order.need);
  round(c, hx + k * 0.5, hy + k * 3.15, k * 3, k * 0.4, k * 0.2);
  c.fillStyle = "#0006";
  c.fill();
  if (share > 0) {
    round(c, hx + k * 0.5, hy + k * 3.15, k * Math.max(0.4, 3 * share), k * 0.4, k * 0.2);
    c.fillStyle = "#ffd34d";
    c.fill();
  }

  if (ghost?.hall !== undefined) {
    const box = pwHallBox(w, ghost.hall);
    round(c, box.x * z + z * 0.06, box.y * z + z * 0.06, hs - z * 0.12, hs - z * 0.12, z * 0.35);
    c.fillStyle = ghost.ok(ghost.hall, 0) ? "#2fbf7180" : "#e0444a80";
    c.fill();
    c.stroke();
    // Was hier steht, wird abgerissen
    c.fillStyle = "#e0444ab0";
    for (const i of cells) if (pwHall(w, i, ghost.hall)) c.fillRect((i % PW_SIZE) * z, Math.floor(i / PW_SIZE) * z, z, z);
  }
  if (ghost) for (const [i, kind, dir] of ghost.cells) {
    const good = ghost.ok(i, kind);
    c.globalAlpha = 0.65;
    at(i, () => {
      if (kind) {
        c.rotate((dir * Math.PI) / 2);
        drawBuilding(c, kind, null);
      }
      c.fillStyle = good ? "#2fbf7166" : "#e0444a99";
      c.fillRect(-0.5, -0.5, 1, 1);
    });
    c.globalAlpha = 1;
  }
  const frame = (a: number, b: number) => {
    const [ax, ay, bx, by] = [a % PW_SIZE, Math.floor(a / PW_SIZE), b % PW_SIZE, Math.floor(b / PW_SIZE)];
    c.lineWidth = 2;
    c.strokeStyle = "#2f8bff";
    c.fillStyle = "#2f8bff22";
    c.beginPath();
    c.rect(Math.min(ax, bx) * z, Math.min(ay, by) * z, (Math.abs(ax - bx) + 1) * z, (Math.abs(ay - by) + 1) * z);
    c.fill();
    c.stroke();
  };
  if (area) frame(area[0], area[1]);
  if (mark !== null) pwHall(w, mark) ? frame(hallY * PW_SIZE + hallX, (hallY + size - 1) * PW_SIZE + hallX + size - 1) : frame(mark, mark);
}
export const kindName = (kind: number) => PW_KINDS[kind - 1];
