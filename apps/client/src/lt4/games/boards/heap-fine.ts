// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Strippenzieher, Modus „Hohe Details“: feiner gemalte Flächen je Halle, Schränke mit Lüftern und Steckern, Rinnen aus
// Draht, Rohre und Lampen. Alles ist selbst gemalt; Spiegelungen, Schatten und Staub kommen aus vault-fine.ts.
import {
  AdditiveBlending, BoxGeometry, CylinderGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, Texture, Vector3,
} from "three";
import { HpHall, hpRandom, HP_RACK } from "@docmost/editor-ext";
import { noise, paint } from "./vault-fine";

type Ctx = CanvasRenderingContext2D;
type Tone = (k: number) => string;
const toned = (color: string): Tone => (k) => `#${new Color(color).multiplyScalar(k).getHexString()}`;
/** Höhen: 1 entspricht der glatten Fläche */
const grey: Tone = (k) => {
  const v = Math.round(Math.max(0, Math.min(1, k * 0.6)) * 255);
  return `rgb(${v},${v},${v})`;
};
const SIZE = 1024;
const box = (c: Ctx, color: string, x: number, y: number, w: number, h: number) => {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
};
const grain = (c: Ctx, n: number, k = 0.05) => {
  for (let i = 0; i < n; i++) box(c, noise(i, 1) < 0.5 ? `rgba(255,255,255,${k})` : `rgba(0,0,0,${k * 1.3})`, noise(i, 2) * SIZE, noise(i, 3) * SIZE, 1 + noise(i, 4) * 4, 1 + noise(i, 5) * 3);
};
/** Weicher Fleck */
const blot = (c: Ctx, x: number, y: number, r: number, color: string) => {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "#0000");
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
};

// ------------------------------------------------------------ Boden, Wand, Decke
type Surface = (c: Ctx, tone: Tone, relief: boolean) => void;
/** Estrich mit Fugen, Rissen und Ölflecken */
const concrete: Surface = (c, tone, relief) => {
  box(c, tone(1), 0, 0, SIZE, SIZE);
  grain(c, 9000);
  if (!relief) for (let i = 0; i < 9; i++) blot(c, 150 + noise(i, 7) * 724, 150 + noise(i, 8) * 724, 60 + noise(i, 9) * 90, i % 3 ? "#00000018" : "#0000003c");
  c.strokeStyle = tone(0.45);
  for (let i = 0; i < 5; i++) {
    let [x, y, a] = [noise(i, 11) * SIZE, noise(i, 12) * SIZE, noise(i, 13) * 6.3];
    c.lineWidth = 1.5 + noise(i, 14) * 1.5;
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k < 22; k++) {
      a += (noise(i, k + 20) - 0.5) * 1.3;
      x += Math.cos(a) * 14;
      y += Math.sin(a) * 14;
      c.lineTo(x, y);
    }
    c.stroke();
  }
  box(c, tone(0.5), 0, 0, SIZE, 7);
  box(c, tone(0.5), 0, 0, 7, SIZE);
};
/** Kacheln in zwei Tönen; n je Seite */
const tiles = (n: number, second: number, gap: number): Surface => (c, tone, relief) => {
  const s = SIZE / n;
  box(c, tone(0.55), 0, 0, SIZE, SIZE);
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
    const k = ((x + y) % 2 ? second : 1) * (relief ? 1 : 0.95 + noise(x, y + 3) * 0.1);
    box(c, tone(relief ? 1 : k), x * s + gap, y * s + gap, s - gap * 2, s - gap * 2);
    if (relief) continue;
    // helle Kante oben links, dunkle unten rechts
    box(c, "#ffffff1c", x * s + gap, y * s + gap, s - gap * 2, 3);
    box(c, "#0000002a", x * s + gap, (y + 1) * s - gap - 3, s - gap * 2, 3);
    c.strokeStyle = "#ffffff14";
    c.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const [px, py] = [x * s + gap + noise(x * 9 + i, y) * s * 0.7, y * s + gap + noise(x, y * 9 + i) * s * 0.7];
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(px + s * 0.2, py + s * 0.12 * noise(i, x + y));
      c.stroke();
    }
  }
  grain(c, 5000, 0.035);
};
/** Dielen mit Maserung */
const planks: Surface = (c, tone, relief) => {
  const s = SIZE / 8;
  for (let y = 0; y < 8; y++) {
    const cut = noise(y, 31) * SIZE;
    for (const part of [0, 1]) {
      const [x, w] = part ? [cut, SIZE - cut] : [0, cut];
      box(c, tone(relief ? 1 : 0.82 + noise(y, part + 40) * 0.34), x, y * s, w, s);
    }
    for (let i = 0; i < 46; i++) box(c, i % 2 ? "#00000016" : "#ffffff10", noise(y, i + 50) * SIZE, y * s + noise(i, y + 60) * s, 80 + noise(i, y) * 300, 1.5);
    box(c, tone(0.35), cut - 2, y * s, 4, s);
    box(c, tone(0.35), 0, y * s, SIZE, 4);
  }
};
/** Doppelboden eines Rechenzentrums: 60-cm-Platten, manche mit Luftlöchern */
const raised: Surface = (c, tone, relief) => {
  tiles(4, 1, 3)(c, tone, relief);
  const s = SIZE / 4;
  for (const [x, y] of [[1, 0], [1, 2], [3, 1], [3, 3]]) {
    c.fillStyle = tone(0.22);
    for (let i = 0; i < 14; i++) for (let k = 0; k < 14; k++) {
      c.beginPath();
      c.arc(x * s + 30 + i * 15, y * s + 30 + k * 15, 4.5, 0, 7);
      c.fill();
    }
  }
};
const bricks: Surface = (c, tone, relief) => {
  box(c, tone(relief ? 0.55 : 0.72), 0, 0, SIZE, SIZE);
  const [w, h] = [SIZE / 8, SIZE / 24];
  for (let y = 0; y < 24; y++) for (let x = -1; x < 8; x++) {
    // Die letzte halbe Steinbreite gehört zur ersten der nächsten Wiederholung
    const k = relief ? 0.95 : 0.84 + noise((x + 8) % 8, y) * 0.34;
    box(c, tone(k), x * w + (y % 2 ? w / 2 : 0) + 4, y * h + 4, w - 8, h - 8);
  }
  grain(c, 9000, 0.06);
};
/** unten Fliesen, oben Putz */
const tiledWall: Surface = (c, tone, relief) => {
  box(c, tone(1.06), 0, 0, SIZE, SIZE);
  grain(c, 7000, 0.035);
  const [s, from] = [SIZE / 20, SIZE * 0.7];
  box(c, tone(0.6), 0, from, SIZE, SIZE - from);
  for (let x = 0; x < 20; x++) for (let y = 0; y < 6; y++) {
    box(c, tone(relief ? 1.1 : 1.18 + noise(x, y) * 0.1), x * s + 2, from + y * s + 2, s - 4, s - 4);
    if (!relief) box(c, "#ffffff30", x * s + 5, from + y * s + 5, s * 0.4, 3);
  }
};
/** Holztäfelung mit Kassetten */
const panels: Surface = (c, tone, relief) => {
  box(c, tone(1), 0, 0, SIZE, SIZE);
  for (let i = 0; i < 700; i++) box(c, i % 2 ? "#00000012" : "#ffffff0e", noise(i, 71) * SIZE, noise(i, 72) * SIZE, 1.5, 60 + noise(i, 73) * 200);
  for (let x = 0; x < 3; x++) for (const [y, h] of [[40, 560], [700, 260]]) {
    const [px, w] = [x * (SIZE / 3) + 34, SIZE / 3 - 68];
    box(c, tone(0.5), px, y, w, h);
    box(c, tone(relief ? 1.25 : 1.3), px + 6, y + 6, w - 6, h - 6);
    box(c, tone(0.86), px + 20, y + 20, w - 40, h - 40);
  }
};
/** Blechkassetten mit Schrauben */
const plates: Surface = (c, tone, relief) => {
  const s = SIZE / 3;
  for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) {
    box(c, tone(0.4), x * s, y * s, s, s);
    box(c, tone(relief ? 1 : 0.94 + noise(x, y + 80) * 0.14), x * s + 4, y * s + 4, s - 8, s - 8);
    if (!relief) box(c, "#ffffff22", x * s + 4, y * s + 4, s - 8, 3);
    for (const [a, b] of [[22, 22], [s - 22, 22], [22, s - 22], [s - 22, s - 22]]) {
      c.fillStyle = tone(relief ? 1.5 : 0.6);
      c.beginPath();
      c.arc(x * s + a, y * s + b, 6, 0, 7);
      c.fill();
    }
  }
  grain(c, 3000, 0.03);
};
/** Rasterdecke */
const ceiling: Surface = (c, tone, relief) => {
  const s = SIZE / 4;
  box(c, tone(1.25), 0, 0, SIZE, SIZE);
  for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
    box(c, tone(relief ? 0.8 : 0.92 + noise(x, y + 90) * 0.1), x * s + 7, y * s + 7, s - 14, s - 14);
    c.fillStyle = tone(0.6);
    for (let i = 0; i < 90; i++) c.fillRect(x * s + 14 + noise(i, x + y * 4) * (s - 30), y * s + 14 + noise(x + y * 4, i) * (s - 30), 3, 3);
  }
};
/** Boden, Rauheit des Bodens, Wand, Stärke der Höhen in der Wand */
const LOOKS: [Surface, number, Surface, number][] = [
  [concrete, 0.55, bricks, 5],
  [tiles(4, 0.78, 3), 0.28, tiledWall, 2],
  [planks, 0.32, panels, 4],
  [raised, 0.3, plates, 2],
  [raised, 0.2, plates, 2],
];
export function surfaces(hall: number, floor: string, wall: string) {
  const [ground, rough, side, deep] = LOOKS[hall];
  const pair = (s: Surface, color: string) => ({ map: paint(SIZE, (c) => s(c, toned(color), false)), bump: paint(SIZE, (c) => s(c, grey, true), true, false) });
  return { floor: pair(ground, floor), wall: pair(side, wall), ceiling: pair(ceiling, "#59606b"), rough, deep };
}
/** Karton mit Klebeband und Aufdruck */
export const carton = () =>
  paint(256, (c) => {
    box(c, "#b08a5e", 0, 0, 256, 256);
    for (let i = 0; i < 300; i++) box(c, "#00000010", noise(i, 1) * 256, 0, 1, 256);
    box(c, "#d9c08a", 108, 0, 40, 256);
    box(c, "#00000030", 126, 0, 3, 256);
    c.strokeStyle = "#5a4226";
    c.lineWidth = 4;
    c.strokeRect(22, 170, 62, 58);
    for (const x of [38, 68]) {
      box(c, "#5a4226", x - 2, 184, 4, 34);
      c.beginPath();
      c.moveTo(x - 9, 192);
      c.lineTo(x, 180);
      c.lineTo(x + 9, 192);
      c.fill();
    }
    c.strokeStyle = "#00000040";
    c.strokeRect(0, 0, 256, 256);
  }, false);

// -------------------------------------------------------------------- Schränke
/** Lochblech für Seiten und Rückwand */
export const vents = () =>
  paint(512, (c) => {
    box(c, "#2b313b", 0, 0, 512, 512);
    box(c, "#39414e", 14, 14, 484, 484);
    box(c, "#2f3641", 20, 20, 472, 472);
    for (let y = 0; y < 36; y++) for (let x = 0; x < 30; x++) {
      c.fillStyle = "#12161c";
      c.beginPath();
      c.arc(40 + x * 15 + (y % 2) * 7, 40 + y * 12.4, 4, 0, 7);
      c.fill();
    }
  }, false);

/** Grund der Vorderseite: gebürstetes Blech, Lochschienen, unten Geräte mit Lüftungsschlitzen und Lämpchen */
export function rackBase(c: Ctx, w: number, h: number, free: number, seed: number, broken: boolean) {
  const g = c.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, "#161b22");
  g.addColorStop(0.5, "#242b36");
  g.addColorStop(1, "#161b22");
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 1.5) box(c, noise(y, seed) < 0.5 ? "#ffffff06" : "#00000012", 0, y, w, 1);
  for (const x of [0, w - 11]) {
    box(c, "#4a5462", x, 0, 11, h);
    box(c, "#6b7787", x, 0, 1.5, h);
    for (let y = 96; y < h - 8; y += 13) box(c, "#0d1116", x + 3, y, 5, 6);
  }
  for (let y = free; y + 48 < h - 6; y += 54) {
    box(c, "#0b0e13", 13, y, w - 26, 50);
    box(c, "#333c49", 15, y + 2, w - 30, 45);
    box(c, "#55606f", 15, y + 2, w - 30, 1.5);
    if (Math.floor(noise(y, seed + 5) * 3)) for (let x = 78; x < w - 92; x += 7) box(c, "#0e1218", x, y + 10, 4, 29);
    else for (let k = 0; k < 4; k++) {
      box(c, "#171c24", 78 + k * 50, y + 9, 45, 31);
      box(c, "#5f6b7b", 82 + k * 50, y + 13, 5, 23);
      box(c, broken ? "#5b2320" : "#4dff88", 113 + k * 50, y + 32, 5, 3);
    }
    for (let k = 0; k < 3; k++) box(c, broken ? "#5b2320" : ["#4dff88", "#49b6ff", "#ffd43b"][(k + Math.floor(noise(y, seed) * 3)) % 3], 28 + k * 11, y + 21, 6, 6);
    box(c, "#8693a5", w - 66, y + 12, 8, 26);
    for (const x of [20, w - 24]) for (const d of [7, 41]) box(c, "#8693a5", x, y + d, 3, 3);
  }
}
/** Ein Anschluss: Rahmen, Kontakte und leuchtendes Lämpchen; 0 frei, 1 halb, 2 verbunden */
export function rackPort(c: Ctx, x: number, y: number, n: number, color: string, on: number) {
  const plate = (dx: number, fill: string | CanvasGradient) => {
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(x - 36 + dx, y - 36 + dx, 72 - dx * 2, 62 - dx * 2, 8);
    c.fill();
  };
  plate(-2, "#0a0d12");
  const g = c.createLinearGradient(0, y - 36, 0, y + 26);
  g.addColorStop(0, on ? "#323c4a" : "#eef2f6");
  g.addColorStop(1, on ? "#1b222c" : "#b3bcc8");
  plate(0, g);
  box(c, on ? "#5b6777" : "#ffffff", x - 29, y - 35, 58, 1.5);
  c.fillStyle = on ? "#a3afbf" : "#11151b";
  c.font = "800 30px system-ui, sans-serif";
  c.fillText(String(n), x, y - 19);
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x - 24, y - 7, 48, 30, 5);
  c.fill();
  box(c, "#05070a", x - 19, y - 2, 38, 20);
  for (let k = 0; k < 8; k++) box(c, "#d9a441", x - 15 + k * 4, y - 2, 2, 7);
  box(c, "#05070a", x - 8, y + 17, 16, 4);
  const lit = on === 2 ? "#4dff88" : on ? "#ffd43b" : "#7a2e2e";
  c.save();
  c.shadowColor = lit;
  c.shadowBlur = on ? 14 : 0;
  c.fillStyle = lit;
  c.beginPath();
  c.arc(x + 30, y + 17, 4.5, 0, 7);
  c.fill();
  c.restore();
}

// ------------------------------------------------------------------- Einbauten
/** Viele gleichartige Kleinteile in einem Zug zeichnen */
class Parts {
  private list: { m: Matrix4; c: Color }[] = [];
  add(x: number, y: number, z: number, w: number, h: number, d: number, color: string, turn?: [number, number, number]) {
    const q = new Quaternion();
    if (turn) q.setFromAxisAngle(new Vector3(...turn).normalize(), Math.PI / 2);
    this.list.push({ m: new Matrix4().compose(new Vector3(x, y, z), q, new Vector3(w, h, d)), c: new Color(color) });
  }
  build(shape: BoxGeometry | CylinderGeometry, metalness: number, roughness: number) {
    const mesh = new InstancedMesh(shape, new MeshStandardMaterial({ metalness, roughness }), this.list.length);
    this.list.forEach(({ m, c }, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c);
    });
    return mesh;
  }
}
export const STEEL = "#aab4c2";
/** Schrankrahmen, Lüfter, Drahtrinnen, Rohre, Tür und Feuerlöscher. Nichts davon steht im Weg oder ändert das Spiel. */
export function fittings(h: HpHall, wallH: number, accent: string, lamps: [number, number][], seed: number): Group {
  const metal = new Parts();
  const dull = new Parts();
  const round = new Parts();
  const frames = new Parts();
  const { w, d, h: top } = HP_RACK;
  for (const r of h.racks) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) metal.add(r.x + sx * (d / 2 - 0.012), top / 2, r.z + sz * (w / 2 - 0.006), 0.034, top, 0.02, "#59636f");
    dull.add(r.x, 0.03, r.z, d + 0.012, 0.06, w + 0.012, "#12151a");
    dull.add(r.x, top + 0.008, r.z, d, 0.016, w, "#3a424e");
    for (const s of [-1, 1]) {
      round.add(r.x, top + 0.028, r.z + s * 0.28, 0.4, 0.03, 0.4, "#1a1f27");
      round.add(r.x, top + 0.036, r.z + s * 0.28, 0.13, 0.034, 0.13, "#717d8c");
      for (const a of [0, 1]) metal.add(r.x, top + 0.046, r.z + s * 0.28, a ? 0.4 : 0.008, 0.006, a ? 0.008 : 0.4, STEEL);
    }
  }
  // Rinnen aus Draht: Ränder, Querstäbe, Aufhängung
  const tray = (x: number, z: number, wide: number, long: number, alongX: boolean) => {
    const bar = (a: number, y: number, b: number, sa: number, sy: number, sb: number) => (alongX ? metal.add(x + b, y, z + a, sb, sy, sa, STEEL) : metal.add(x + a, y, z + b, sa, sy, sb, STEEL));
    for (const s of [-1, 1]) for (const y of [2.965, 3.03, 3.09]) bar((s * wide) / 2, y, 0, 0.012, 0.012, long);
    for (const k of [-0.25, 0, 0.25]) bar(k * wide, 2.965, 0, 0.01, 0.01, long);
    const n = Math.ceil(long / 0.16);
    for (let i = 0; i <= n; i++) {
      const b = (i / n - 0.5) * long;
      bar(0, 2.958, b, wide, 0.009, 0.009);
      for (const s of [-1, 1]) bar((s * wide) / 2, 3.025, b, 0.009, 0.13, 0.009);
    }
    const rods = Math.max(2, Math.round(long / 1.8));
    for (let i = 0; i < rods; i++) for (const s of [-1, 1]) bar((s * wide) / 2, (wallH + 2.95) / 2, ((i + 0.5) / rods - 0.5) * long, 0.014, wallH - 2.95, 0.014);
  };
  const rows = [...new Set(h.racks.map((r) => r.x))];
  const span = Math.max(...h.racks.map((r) => Math.abs(r.z))) + 0.6;
  for (const x of rows) tray(x, 0, 0.62, span * 2, false);
  tray(0, 0, 0.7, Math.max(...rows) * 2, true);
  for (const [x, z] of lamps) frames.add(x, wallH - 0.025, z, 1.2, 0.05, 0.38, "#c9d0d8");
  // Rohre und Kabelkanal an den langen Wänden
  for (const s of [-1, 1]) {
    for (const [y, r, color] of [[3.45, 0.11, "#8d97a5"], [3.3, 0.06, accent], [3.2, 0.045, "#b06a3c"]] as [number, number, string][]) {
      round.add(s * (h.hx - 0.14), y, 0, r, h.hz * 2, r, color, [1, 0, 0]);
      for (let z = -h.hz + 0.6; z < h.hz; z += 1.7) metal.add(s * (h.hx - 0.1), y, z, 0.2, r + 0.03, 0.03, "#59636f");
    }
    dull.add(s * (h.hx - 0.02), 0.42, 0, 0.04, 0.09, h.hz * 2, "#d5dae0");
    for (let z = -h.hz + 1; z < h.hz; z += 2.4) dull.add(s * (h.hx - 0.03), 0.42, z, 0.06, 0.12, 0.22, "#eef1f4");
  }
  // Tür mit Rahmen, Feldern, Drücker und Schild, daneben der Feuerlöscher
  const door = h.hz - 0.05;
  for (const s of [-1, 1]) metal.add(s * 0.69, 1.12, door, 0.09, 2.3, 0.1, "#6d7886");
  metal.add(0, 2.26, door, 1.47, 0.09, 0.1, "#6d7886");
  for (const y of [0.55, 1.62]) for (const k of [0, 1]) dull.add(0, y, h.hz - 0.055 - k * 0.008, 0.98 - k * 0.1, 0.84 - k * 0.1, 0.012, toned(accent)(k ? 1.1 : 0.55));
  metal.add(0.5, 1.08, h.hz - 0.085, 0.15, 0.025, 0.025, STEEL);
  dull.add(0, 2.44, h.hz - 0.04, 0.5, 0.2, 0.06, "#1fae5b");
  round.add(1.15, 0.72, h.hz - 0.13, 0.17, 0.46, 0.17, "#d6332b");
  round.add(1.15, 0.99, h.hz - 0.13, 0.06, 0.09, 0.06, "#15181e");
  metal.add(1.15, 1.05, h.hz - 0.16, 0.03, 0.025, 0.14, "#15181e");
  // Werkzeug und Kabelreste auf dem Boden vor der Wand
  const rnd = hpRandom(seed + 77);
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    dull.add(side * (h.hx - 0.06 - rnd(16) / 100), 0.006, (rnd(200) / 100 - 1) * (h.hz - 1), 0.012, 0.01, 0.03 + rnd(6) / 100, ["#f2c14e", "#4dabf7", "#ff7b72", "#dfe3e8"][rnd(4)]);
  }
  const all = new Group();
  const [a, b, c] = [metal.build(new BoxGeometry(1, 1, 1), 0.85, 0.35), dull.build(new BoxGeometry(1, 1, 1), 0.1, 0.55), round.build(new CylinderGeometry(0.5, 0.5, 1, 24), 0.35, 0.4)];
  for (const m of [a, b, c]) {
    m.castShadow = m.receiveShadow = true;
    // Die Teile liegen über die ganze Halle verteilt
    m.frustumCulled = false;
  }
  // Die Lampen sitzen vor dem Licht, das die Schatten wirft
  const f = frames.build(new BoxGeometry(1, 1, 1), 0.1, 0.5);
  f.frustumCulled = false;
  return all.add(a, b, c, f);
}
/** Lichtschein unter jeder Lampe an der Decke und sein Spiegelbild auf dem Boden; Farbe über `setColorAt` */
export function glows(lamps: [number, number][], wallH: number) {
  const dot = paint(128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "#fff");
    g.addColorStop(0.35, "#8a8a8a");
    g.addColorStop(1, "#000");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  }, false);
  const mesh = new InstancedMesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: dot, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false }), lamps.length * 2);
  const q = new Quaternion();
  lamps.forEach(([x, z], i) => {
    for (const k of [0, 1]) {
      q.setFromAxisAngle(new Vector3(1, 0, 0), k ? -Math.PI / 2 : Math.PI / 2);
      mesh.setMatrixAt(i * 2 + k, new Matrix4().compose(new Vector3(x, k ? 0.006 : wallH - 0.008, z), q, k ? new Vector3(2.6, 2.1, 1) : new Vector3(2.5, 1.7, 1)));
      mesh.setColorAt(i * 2 + k, new Color(0));
    }
  });
  mesh.frustumCulled = false;
  return mesh;
}
/** Stecker in den Anschlüssen: Gehäuse und Knickschutz. Platz für `n`, gezeigt werden `count`. */
export function plugs(n: number) {
  const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ roughness: 0.35 }), n * 2);
  mesh.count = 0;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
/** Eine Wandfläche nimmt das Muster so oft, wie sie lang ist */
export const repeated = (t: Texture, x: number, y: number) => {
  const next = t.clone();
  next.repeat.set(Math.max(1, Math.round(x)), Math.max(1, Math.round(y)));
  return next;
};
/** Warnweste und Gesicht der Mitspielenden */
export function dress(group: Group) {
  const band = new MeshStandardMaterial({ color: 0xe8f0c8, emissive: 0xd8ff5a, emissiveIntensity: 0.35, roughness: 0.4 });
  for (const y of [0.85, 1.12]) {
    const m = new Mesh(new CylinderGeometry(0.246, 0.246, 0.05, 32, 1, true), band);
    m.position.y = y;
    group.add(m);
  }
  const eye = new MeshStandardMaterial({ color: 0x1b2029, roughness: 0.2 });
  for (const s of [-1, 1]) {
    const m = new Mesh(new CylinderGeometry(0.018, 0.018, 0.012, 16).rotateX(Math.PI / 2), eye);
    m.position.set(s * 0.065, 1.6, -0.18);
    group.add(m);
  }
}
