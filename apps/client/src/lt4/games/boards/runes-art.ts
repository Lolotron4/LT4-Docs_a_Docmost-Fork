// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Runenwerkstatt": zeichnet Raum, Figuren, Zauber und Effekte. Alles entsteht im Browser aus Formen.
import {
  FOES, RUNE_AUTO, runeBookOf, RuneBorn, runeDir, RuneEvent, runeFoeSize, runeOf, runeRects, runeRegion, RUNES, RUNES_H, RUNES_W, runeSpikes, RuneFoe, RuneMage, RuneShot, RuneWorld, RUNE_TILE, specOfShot, spikeState, unpackRunes,
} from "@docmost/editor-ext";
import { SEAT_COLORS } from "../catalog";
import { KIND_COLORS, RUNE_PATHS, SHOT_COLORS } from "./runes-names";

type C = CanvasRenderingContext2D;
export interface RuneFx { e: RuneEvent; at: number }
const FX_MS: Record<string, number> = { hit: 620, crit: 850, hurt: 800, boom: 380, blast: 420, dead: 520, bossdead: 1500, arc: 190, fizz: 220, heal: 900, mend: 600, born: 300, blink: 350, rise: 900, shell: 500, slam: 450, dry: 500, wave: 0, clear: 0, dash: 260, cast: 90, spit: 120, pew: 90, down: 900 };

interface Theme { floor: string; tile: string; crack: string; top: string; face: string; edge: string; glow: string; outside: string }
const THEMES: Theme[] = [
  { floor: "#2f4237", tile: "#35493d", crack: "#26362d", top: "#6d7f63", face: "#434f3e", edge: "#93a880", glow: "#a8e08a", outside: "#18211c" },
  { floor: "#3f3630", tile: "#483e37", crack: "#322a25", top: "#9a7a52", face: "#5d4630", edge: "#c79d63", glow: "#ffb866", outside: "#1f1a17" },
  { floor: "#272d49", tile: "#2e3556", crack: "#1f243c", top: "#6a74ab", face: "#3c4473", edge: "#99a5e6", glow: "#a8b8ff", outside: "#12152a" },
];
export const runeTheme = (depth: number) => THEMES[runeRegion(depth) % THEMES.length];

const disc = (c: C, x: number, y: number, r: number, fill?: string | CanvasGradient) => {
  if (fill) c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, Math.max(0, r), 0, 7);
  c.fill();
};
const ring = (c: C, x: number, y: number, r: number, color: string, width: number) => {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.arc(x, y, Math.max(0, r), 0, 7);
  c.stroke();
};
/** Kleiner fester Zufall für Muster auf dem Boden */
const speck = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

/** Boden und Wände, die sich im Raum nicht ändern */
export function drawRoom(w: { depth: number; layout: number }, px: number): HTMLCanvasElement {
  const el = document.createElement("canvas");
  el.width = RUNES_W * px;
  el.height = RUNES_H * px;
  const c = el.getContext("2d")!;
  c.scale(px, px);
  const th = runeTheme(w.depth);
  const region = runeRegion(w.depth) % 3;
  c.fillStyle = th.floor;
  c.fillRect(0, 0, RUNES_W, RUNES_H);
  for (let y = 0; y < 15; y++) for (let x = 0; x < 24; x++) {
    const s = speck(x * 31 + y * 77 + w.depth * 13);
    c.fillStyle = s > 0.55 ? th.tile : th.floor;
    c.beginPath();
    c.roundRect(x * RUNE_TILE + 1.5, y * RUNE_TILE + 1.5, RUNE_TILE - 3, RUNE_TILE - 3, 5);
    c.fill();
    c.strokeStyle = c.fillStyle = th.crack;
    c.lineWidth = 1.5;
    const [px0, py0] = [x * RUNE_TILE + 8 + speck(s * 91) * 22, y * RUNE_TILE + 8 + speck(s * 57) * 22];
    if (s < 0.12) {
      c.beginPath();
      if (region === 0) for (const d of [-5, 0, 5]) { c.moveTo(px0, py0 + 6); c.quadraticCurveTo(px0 + d / 2, py0, px0 + d, py0 - 7); }
      else if (region === 1) { c.arc(px0, py0, 7, 0, 7); c.moveTo(px0 + 2, py0); c.arc(px0, py0, 2, 0, 7); }
      else { c.moveTo(px0 - 6, py0); c.lineTo(px0 + 6, py0); c.moveTo(px0, py0 - 6); c.lineTo(px0, py0 + 6); }
      if (region === 0) c.strokeStyle = "#5c8a55";
      c.stroke();
    } else if (s < 0.22) {
      c.beginPath();
      c.moveTo(px0, py0);
      c.lineTo(px0 + 7, py0 + 5);
      c.lineTo(px0 + 5, py0 + 12);
      c.stroke();
    }
  }
  // Runenkreis in der Mitte
  c.globalAlpha = 0.13;
  ring(c, RUNES_W / 2, RUNES_H / 2, 118, th.glow, 3);
  ring(c, RUNES_W / 2, RUNES_H / 2, 88, th.glow, 2);
  const marks = Object.keys(RUNE_PATHS);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    glyph(c, marks[(i * 5 + w.depth) % marks.length], RUNES_W / 2 + Math.cos(a) * 103, RUNES_H / 2 + Math.sin(a) * 103, 20, th.glow, 2);
  }
  c.globalAlpha = 1;
  // Schatten zum Rand hin
  const dark = c.createRadialGradient(RUNES_W / 2, RUNES_H / 2, 260, RUNES_W / 2, RUNES_H / 2, 620);
  dark.addColorStop(0, "#0000");
  dark.addColorStop(1, "#000a");
  c.fillStyle = dark;
  c.fillRect(0, 0, RUNES_W, RUNES_H);
  for (const [x, y, a, b] of runeSpikes(w)) {
    for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) {
      c.fillStyle = "#1115";
      c.beginPath();
      c.roundRect((x + i) * RUNE_TILE + 2, (y + j) * RUNE_TILE + 2, RUNE_TILE - 4, RUNE_TILE - 4, 6);
      c.fill();
    }
  }
  for (const [x, y, a, b] of runeRects(w.layout)) {
    const [X, Y, W, H] = [x * RUNE_TILE, y * RUNE_TILE, a * RUNE_TILE, b * RUNE_TILE];
    c.fillStyle = "#0006";
    c.beginPath();
    c.roundRect(X + 3, Y + 6, W, H + 4, 9);
    c.fill();
    c.fillStyle = th.face;
    c.beginPath();
    c.roundRect(X, Y, W, H, 8);
    c.fill();
    c.fillStyle = th.top;
    c.beginPath();
    c.roundRect(X, Y - 8, W, H - 4, 8);
    c.fill();
    c.strokeStyle = th.edge;
    c.lineWidth = 2;
    c.stroke();
    c.globalAlpha = 0.45;
    for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) if ((i + j + x) % 2 === 0) glyph(c, marks[(x * 7 + y * 3 + i * 11 + j * 5) % marks.length], X + (i + 0.5) * RUNE_TILE, Y + (j + 0.5) * RUNE_TILE - 10, 20, th.face, 2.4);
    c.globalAlpha = 1;
  }
  c.strokeStyle = th.outside;
  c.lineWidth = 14;
  c.strokeRect(0, 0, RUNES_W, RUNES_H);
  c.strokeStyle = th.top;
  c.lineWidth = 3;
  c.strokeRect(6, 6, RUNES_W - 12, RUNES_H - 12);
  return el;
}

const paths = new Map<string, Path2D>();
/** Runenzeichen, x/y = Mitte */
export function glyph(c: C, id: string, x: number, y: number, size: number, color: string, width = 2) {
  let p = paths.get(id);
  if (!p) paths.set(id, (p = new Path2D(RUNE_PATHS[id])));
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 24, size / 24);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = "round";
  c.stroke(p);
  c.restore();
}

function eyes(c: C, x: number, y: number, gap: number, r: number, dx: number, dy: number, white = "#fff", dark = "#1b1b24") {
  for (const s of [-1, 1]) {
    disc(c, x + s * gap, y, r, white);
    disc(c, x + s * gap + dx * r * 0.45, y + dy * r * 0.45, r * 0.55, dark);
  }
}
function shadow(c: C, x: number, y: number, r: number) {
  c.fillStyle = "#0005";
  c.beginPath();
  c.ellipse(x, y, r, r * 0.38, 0, 0, 7);
  c.fill();
}

/** Figur: Runenschmied mit Kapuze, Schürze und Stab */
export function drawMage(c: C, m: RuneMage, x: number, y: number, seat: number, me: boolean, now: number, moving: boolean) {
  const color = SEAT_COLORS[seat];
  const [ax, ay] = runeDir(m.a);
  const hop = moving ? Math.abs(Math.sin(now / 85)) * 4 : Math.sin(now / 420) * 1.2;
  shadow(c, x, y + 15, 14);
  if (m.down) {
    c.globalAlpha = 0.75;
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y + 9, 17, 9, 0, 0, 7);
    c.fill();
    disc(c, x + 13, y + 7, 7, "#e9c8a4");
    c.globalAlpha = 1;
    if (!m.gone && m.rise) {
      c.strokeStyle = "#8ce99a";
      c.lineWidth = 5;
      c.beginPath();
      c.arc(x, y, 30, -Math.PI / 2, -Math.PI / 2 + (m.rise / 80) * Math.PI * 2);
      c.stroke();
    }
    return;
  }
  if (m.inv > 0 && m.inv % 6 < 3 && !m.dash) c.globalAlpha = 0.45;
  if (me) ring(c, x, y + 14, 17, "#fff9", 1.5);
  const Y = y - hop;
  const back = ay < -0.3;
  const wand = () => {
    const [wx, wy] = [x + ax * 14, Y + 3 + ay * 10];
    c.strokeStyle = "#5b3a21";
    c.lineWidth = 4;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(wx - ax * 5, wy - ay * 5);
    c.lineTo(wx + ax * 15, wy + ay * 15);
    c.stroke();
    const own = m.wands[m.held];
    const first = own?.s.find((r) => r && RUNES[runeOf(r)].kind === "shot");
    const tip = first ? SHOT_COLORS[runeOf(first)] : "#adb5bd";
    disc(c, wx + ax * 17, wy + ay * 17, 7, tip + "55");
    disc(c, wx + ax * 17, wy + ay * 17, 3.6, tip);
  };
  if (back) wand();
  // Kutte
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x - 7, Y - 6);
  c.quadraticCurveTo(x - 15, Y + 10, x - 12, Y + 16);
  c.quadraticCurveTo(x, Y + 20, x + 12, Y + 16);
  c.quadraticCurveTo(x + 15, Y + 10, x + 7, Y - 6);
  c.fill();
  c.strokeStyle = "#14141c";
  c.lineWidth = 2;
  c.stroke();
  if (!back) {
    // Lederschürze
    c.fillStyle = "#7a5230";
    c.beginPath();
    c.roundRect(x - 6 + ax * 2, Y + 1, 12, 14, 3);
    c.fill();
    c.fillStyle = "#e8c06a";
    c.fillRect(x - 2 + ax * 2, Y + 4, 4, 3);
  }
  // Kapuze mit leuchtenden Augen
  disc(c, x, Y - 10, 12.5, "#14141c");
  disc(c, x, Y - 10, 11, color);
  if (!back) {
    disc(c, x + ax * 2.5, Y - 8.5 + ay * 1.5, 8, "#191722");
    for (const s of [-1, 1]) disc(c, x + ax * 4 + s * 3.4, Y - 9 + ay * 2, 1.9, "#ffe9a8");
  }
  if (!back) wand();
  c.globalAlpha = 1;
}

export function drawFoe(c: C, f: RuneFoe, x: number, y: number, now: number, mx: number, my: number) {
  const z = runeFoeSize(f);
  const d = Math.hypot(mx - x, my - y) || 1;
  const [dx, dy] = [(mx - x) / d, (my - y) / d];
  const t = now / 1000 + f.id;
  const { boss, fly } = FOES[f.k];
  if (f.k === "hexer" && f.s === 1) {
    c.globalAlpha = 0.35 + 0.25 * Math.sin(now / 40);
    ring(c, x, y, z * (0.4 + f.t / 30), "#d58cff", 3);
    c.globalAlpha = 1;
    return;
  }
  // Der Krötenkönig springt im Bogen
  const lift = f.k === "toad" && f.s % 4 === 1 ? Math.sin((Math.min(30, f.t) / 30) * Math.PI) * 110 : fly ? 10 + Math.sin(t * 4) * 4 : 0;
  shadow(c, x, y + z * 0.85, z * (lift > 40 ? 0.7 : 0.95));
  if (f.elite) {
    c.globalAlpha = 0.4 + 0.2 * Math.sin(now / 160);
    ring(c, x, y - lift, z + 7, "#ffd43b", 4);
    c.globalAlpha = 1;
  }
  c.save();
  c.translate(x, y - lift);
  c.scale(z / 16, z / 16);
  c.lineWidth = 1.8;
  c.strokeStyle = "#15151d";
  c.lineJoin = "round";
  const fill = (color: string) => {
    c.fillStyle = color;
    c.fill();
    c.stroke();
  };
  switch (f.k) {
    case "blob":
    case "droplet": {
      const s = Math.sin(t * 7) * 1.8;
      c.beginPath();
      c.moveTo(-16 - s, 13);
      c.bezierCurveTo(-18 - s, -4 + s, -9, -15 + s, 0, -15 + s);
      c.bezierCurveTo(9, -15 + s, 18 + s, -4 + s, 16 + s, 13);
      c.quadraticCurveTo(0, 17, -16 - s, 13);
      fill(f.k === "blob" ? "#7ccf6a" : "#a6e08c");
      disc(c, -7, -5 + s, 3, "#ffffff66");
      eyes(c, dx * 3, -1, 5, 3.6, dx, dy);
      break;
    }
    case "moth": {
      const flap = 0.5 + 0.5 * Math.abs(Math.sin(t * 14));
      for (const s of [-1, 1]) {
        c.beginPath();
        c.ellipse(s * 11 * flap, -3, 11 * flap, 12, s * 0.4, 0, 7);
        fill("#c9a6e8");
        disc(c, s * 11 * flap, -4, 3 * flap, "#6b4a8f");
      }
      c.beginPath();
      c.ellipse(0, 1, 5, 11, 0, 0, 7);
      fill("#5e4a72");
      eyes(c, 0, -6, 3.4, 2.8, dx, dy, "#ffe066");
      break;
    }
    case "imp":
      c.beginPath();
      c.moveTo(-9, -8); c.lineTo(-15, -19); c.lineTo(-3, -13); c.lineTo(3, -13); c.lineTo(15, -19); c.lineTo(9, -8);
      c.bezierCurveTo(15, 4, 11, 16, 0, 16);
      c.bezierCurveTo(-11, 16, -15, 4, -9, -8);
      fill("#e2674f");
      eyes(c, dx * 2, -3, 5, 4, dx, dy, "#fff3bf");
      c.beginPath();
      c.arc(dx * 2, 6, 4, 0.1, 3);
      c.stroke();
      if (f.t > 46) disc(c, dx * 18, dy * 18, 2 + (f.t - 46) / 4, "#ff8fab");
      break;
    case "burr": {
      const wind = f.s === 1 ? Math.sin(now / 18) * 2 : 0;
      c.save();
      c.translate(wind, 0);
      c.rotate(f.s === 2 ? now / 40 : t * 0.6);
      c.beginPath();
      for (let i = 0; i < 20; i++) {
        const a = (i * Math.PI) / 10;
        const r = i % 2 ? 11 : 18;
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath();
      fill(f.s ? "#ff9f43" : "#a9825a");
      c.restore();
      eyes(c, wind + dx * 2, -1, 4.5, 3.6, dx, dy, f.s ? "#ffe3e3" : "#fff");
      break;
    }
    case "fizzle": {
      const hot = f.s === 1 && Math.floor(now / 60) % 2 === 0;
      disc(c, 0, 2, 13, "#15151d");
      disc(c, 0, 2, 11.5, hot ? "#fff" : "#3d4663");
      c.beginPath();
      c.moveTo(0, -10);
      c.quadraticCurveTo(4, -17, 9, -15);
      c.stroke();
      disc(c, 9 + Math.random() * 2, -15 + Math.random() * 2, 3.4, "#ffc93c");
      eyes(c, dx * 3, 1, 4.6, 3.6, dx, dy, hot ? "#ff6b6b" : "#ffe8cc");
      break;
    }
    case "totem": {
      c.beginPath();
      c.roundRect(-12, -22, 24, 38, 5);
      fill("#8b8f9c");
      const hot = Math.max(0, (f.t - 40) / 26);
      for (const [y0, w] of [[-14, 7], [0, 5]] as const) {
        c.fillStyle = "#2b2d38";
        c.fillRect(-w, y0, w * 2, 8);
        c.fillStyle = `rgba(255,${140 - hot * 80},120,${0.45 + hot * 0.55})`;
        for (const s of [-1, 1]) c.fillRect(s * w * 0.55 - 2, y0 + 2.5, 4, 3.5);
      }
      break;
    }
    case "beetle":
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.moveTo(s * 12, -4 + i * 6);
        c.lineTo(s * 19, -6 + i * 7 + Math.sin(t * 12 + i + s) * 2);
        c.stroke();
      }
      c.beginPath();
      c.arc(dx * 10, dy * 8, 7, 0, 7);
      fill("#3b4a6b");
      c.beginPath();
      c.ellipse(0, 0, 15, 14, 0, 0, 7);
      fill("#4c74b8");
      c.beginPath();
      c.moveTo(0, -14); c.lineTo(0, 14);
      c.stroke();
      disc(c, -6, -6, 3, "#ffffff55");
      eyes(c, dx * 13, dy * 10, 3.4, 2.4, dx, dy);
      break;
    case "lantern": {
      const g = c.createRadialGradient(0, 0, 2, 0, 0, 28);
      g.addColorStop(0, "#8ce99acc");
      g.addColorStop(1, "#8ce99a00");
      disc(c, 0, 0, 28, g);
      c.beginPath();
      c.arc(0, -15, 5, 0, 7);
      c.stroke();
      c.beginPath();
      c.roundRect(-10, -12, 20, 25, 6);
      fill("#c9f7d0");
      c.fillStyle = "#4b5a4d";
      c.fillRect(-11, -14, 22, 4);
      c.fillRect(-11, 11, 22, 4);
      eyes(c, dx * 2, -1, 4, 2.8, dx, dy, "#fff");
      break;
    }
    case "hexer":
      c.beginPath();
      c.moveTo(0, -18);
      c.bezierCurveTo(14, -14, 13, 4, 16, 15);
      c.quadraticCurveTo(10, 11, 6, 16);
      c.quadraticCurveTo(0, 11, -6, 16);
      c.quadraticCurveTo(-10, 11, -16, 15);
      c.bezierCurveTo(-13, 4, -14, -14, 0, -18);
      fill("#7a5bb5");
      disc(c, dx * 2, -5, 8, "#1c1530");
      for (const s of [-1, 1]) disc(c, dx * 4 + s * 3.4, -5 + dy, 2.1, "#ff9df5");
      break;
    case "toad":
      for (const s of [-1, 1]) {
        c.beginPath();
        c.ellipse(s * 12, 9, 6, 7, s * 0.5, 0, 7);
        fill("#5d8a3c");
      }
      c.beginPath();
      c.ellipse(0, 2, 15.5, 13, 0, 0, 7);
      fill("#7fae4a");
      c.beginPath();
      c.ellipse(0, 7, 10, 7, 0, 0, 7);
      c.fillStyle = "#d8e6a5";
      c.fill();
      for (const [a, b, r] of [[-10, -2, 1.6], [9, 0, 2], [4, -7, 1.3], [-4, -8, 1.1]]) disc(c, a, b, r, "#55742f");
      c.lineWidth = 1;
      c.beginPath();
      c.arc(0, 1, 9, 0.35, 2.8);
      c.stroke();
      eyes(c, 0, -9, 7, 4, dx, dy, "#ffec99");
      c.beginPath();
      c.moveTo(-6, -13); c.lineTo(-7, -20); c.lineTo(-3, -16.5); c.lineTo(0, -21); c.lineTo(3, -16.5); c.lineTo(7, -20); c.lineTo(6, -13);
      c.closePath();
      fill("#ffd43b");
      break;
    case "spider":
      c.lineWidth = 1.7;
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
        const a = -0.9 + i * 0.55 + Math.sin(t * 9 + i * 2 + s) * 0.12;
        c.strokeStyle = "#c79d63";
        c.beginPath();
        c.moveTo(s * 7, 0);
        c.lineTo(s * (7 + Math.cos(a) * 9), Math.sin(a) * 9 - 5);
        c.lineTo(s * (7 + Math.cos(a) * 15), Math.sin(a) * 15 + 3);
        c.stroke();
      }
      c.strokeStyle = "#15151d";
      c.save();
      c.rotate(t * 0.8);
      c.beginPath();
      for (let i = 0; i < 32; i++) {
        const r = i % 4 < 2 ? 12 : 9.5;
        c.lineTo(Math.cos((i * Math.PI) / 16) * r, Math.sin((i * Math.PI) / 16) * r);
      }
      c.closePath();
      fill("#b5803f");
      c.restore();
      c.beginPath();
      c.arc(0, 0, 6.5, 0, 7);
      fill("#5d4630");
      for (const [a, b] of [[-3, -2], [3, -2], [-1.5, 2], [1.5, 2]]) disc(c, a + dx, b + dy, 1.3, f.s % 6 === 4 ? "#ff6b6b" : "#ffe066");
      break;
    case "warden": {
      for (let i = 0; i < 3; i++) {
        const a = t * 1.3 + (i * Math.PI * 2) / 3;
        disc(c, Math.cos(a) * 19, Math.sin(a) * 7 - 2, 2.6, "#ffe9a8");
      }
      c.beginPath();
      c.moveTo(0, -19);
      c.bezierCurveTo(12, -16, 10, 2, 15, 15);
      c.quadraticCurveTo(0, 20, -15, 15);
      c.bezierCurveTo(-10, 2, -12, -16, 0, -19);
      fill("#35407a");
      c.beginPath();
      c.arc(0, -5, 8, 0, 7);
      fill("#11142a");
      // Ein einziges großes Auge
      disc(c, dx * 1.5, -5 + dy, 5, "#f8f4ff");
      disc(c, dx * 3, -5 + dy * 2.2, 2.7, f.hp < f.max * 0.45 ? "#ff6b6b" : "#7c8cff");
      disc(c, dx * 3, -5 + dy * 2.2, 1.2, "#11142a");
      break;
    }
    case "dummy":
      c.fillStyle = "#6b4a2b";
      c.fillRect(-2, 6, 4, 14);
      c.beginPath();
      c.roundRect(-10, -8, 20, 19, 6);
      fill("#d9b36c");
      c.beginPath();
      c.arc(0, -13, 7.5, 0, 7);
      fill("#e6c98d");
      ring(c, 0, 1, 5.5, "#c0563f", 2);
      disc(c, 0, 1, 2, "#c0563f");
      break;
  }
  c.restore();
  const top = y - lift - z * 1.25;
  if (f.burnT > 0) for (let i = 0; i < 3; i++) disc(c, x + Math.sin(now / 90 + i * 2) * z * 0.7, y - lift - ((now / 14 + i * 13) % 26), 3.4, "#ff922bcc");
  if (f.slow > 0) {
    c.globalAlpha = 0.35;
    disc(c, x, y - lift, z, "#a5d8ff");
    c.globalAlpha = 1;
  }
  if (f.venom > 0) for (let i = 0; i < 2; i++) disc(c, x + Math.cos(now / 200 + i * 3) * z * 0.6, y - lift + z * 0.4 - ((now / 30 + i * 9) % 14), 2.6, "#94d82d");
  if (!boss && f.k !== "dummy" && f.hp < f.max) {
    c.fillStyle = "#0009";
    c.fillRect(x - 17, top - 5, 34, 5);
    c.fillStyle = f.elite ? "#ffd43b" : "#ff6b6b";
    c.fillRect(x - 16, top - 4, 32 * Math.max(0, f.hp / f.max), 3);
  }
}

function drawShot(c: C, w: RuneWorld, s: RuneShot, part: number, now: number) {
  const spec = specOfShot(w, s);
  if (!spec) return;
  const color = SHOT_COLORS[spec.r];
  const small = s.q > 0;
  const back = 1 - part;
  if (spec.r === "beam" && !small) {
    c.lineCap = "round";
    c.globalAlpha = Math.max(0, (s.l - 1 + part) / spec.life);
    for (const [width, col] of [[spec.size * 2.4, color + "44"], [spec.size * 1.2, color], [spec.size * 0.5, "#fff"]] as const) {
      c.strokeStyle = col;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(s.vx, s.vy);
      c.lineTo(s.x, s.y);
      c.stroke();
    }
    c.globalAlpha = 1;
    return;
  }
  if (!small && (spec.r === "trap" || spec.r === "star" || spec.r === "sentry")) {
    if (spec.r === "star") {
      const k = 1 - (s.l - part) / spec.life;
      ring(c, s.x, s.y, spec.boom * (1 - k * 0.25), color + "88", 2);
      c.globalAlpha = 0.16;
      disc(c, s.x, s.y, spec.boom * k, color);
      c.globalAlpha = 1;
      const [sx, sy] = [s.x + (1 - k) * 90, s.y - (1 - k) * 420];
      c.strokeStyle = color + "88";
      c.lineWidth = 8;
      c.beginPath();
      c.moveTo(sx, sy);
      c.lineTo(sx + 16, sy - 74);
      c.stroke();
      c.fillStyle = color;
      star(c, sx, sy, spec.size, now / 120);
      return;
    }
    if (spec.r === "trap") {
      c.globalAlpha = s.t > 12 ? 1 : 0.5;
      ring(c, s.x, s.y, spec.size, color, 2.5);
      glyph(c, "trap", s.x, s.y, spec.size * 1.3, color, 2.6);
      c.globalAlpha = 0.12 + 0.08 * Math.sin(now / 120);
      disc(c, s.x, s.y, spec.boom * 0.55, color);
      c.globalAlpha = 1;
      return;
    }
    shadow(c, s.x, s.y + 12, 12);
    c.fillStyle = "#f8e6cf";
    c.strokeStyle = "#15151d";
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(s.x - 6, s.y - 2, 12, 14, 4);
    c.fill();
    c.stroke();
    c.beginPath();
    c.arc(s.x, s.y, spec.size, Math.PI, 0);
    c.closePath();
    c.fillStyle = "#e5535f";
    c.fill();
    c.stroke();
    for (const [a, b] of [[-6, -5], [5, -6], [0, -10]]) disc(c, s.x + a, s.y + b, 2, "#fff");
    c.globalAlpha = 0.5;
    c.fillStyle = "#fff";
    c.fillRect(s.x - 12, s.y + 17, 24 * (s.l / spec.life), 2.5);
    c.globalAlpha = 1;
    return;
  }
  if (!small && spec.r === "blades") {
    const m = w.mages[s.o];
    const [cx, cy] = s.c ?? [m.x, m.y];
    const a = ((s.vx - 7 * back) * Math.PI) / 128;
    c.save();
    c.translate(cx + Math.cos(a) * 66, cy + Math.sin(a) * 66);
    c.rotate(a * 3);
    c.fillStyle = color;
    c.strokeStyle = "#46506b";
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(0, -spec.size * 1.9);
    c.quadraticCurveTo(spec.size, 0, 0, spec.size * 1.9);
    c.quadraticCurveTo(spec.size * 0.2, 0, 0, -spec.size * 1.9);
    c.fill();
    c.stroke();
    c.restore();
    return;
  }
  const [x, y] = [s.x - s.vx * back, s.y - s.vy * back];
  const v = Math.hypot(s.vx, s.vy) || 1;
  const r = small ? 4.5 : spec.size;
  if (!small && spec.r === "vortex") {
    for (let i = 0; i < 3; i++) {
      c.strokeStyle = color + ["ff", "aa", "55"][i];
      c.lineWidth = 4;
      c.beginPath();
      c.arc(x, y, r + i * 11, now / 120 + i, now / 120 + i + 4);
      c.stroke();
    }
    disc(c, x, y, r, "#160b2b");
    ring(c, x, y, r, color, 2);
    return;
  }
  if (!small && spec.r === "bubble") {
    disc(c, x, y, r, "#b8f0ff33");
    ring(c, x, y, r, color, 2);
    c.beginPath();
    c.arc(x, y, r * 0.65, 3.5, 4.6);
    c.strokeStyle = "#fff";
    c.stroke();
    return;
  }
  // Schweif
  c.lineCap = "round";
  c.strokeStyle = color + "66";
  c.lineWidth = r * 1.5;
  c.beginPath();
  c.moveTo(x, y);
  const tail = Math.min(30, v * 1.6);
  c.lineTo(x - (s.vx / v) * tail, y - (s.vy / v) * tail);
  c.stroke();
  if (!small && spec.r === "boulder") {
    c.save();
    c.translate(x, y);
    c.rotate(now / 110);
    c.fillStyle = color;
    c.strokeStyle = "#4d4236";
    c.lineWidth = 2.5;
    c.beginPath();
    for (let i = 0; i < 7; i++) c.lineTo(Math.cos(i * 0.9) * r * (i % 2 ? 1.05 : 0.85), Math.sin(i * 0.9) * r * (i % 2 ? 1.05 : 0.85));
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
    return;
  }
  if (!small && spec.r === "leaf") {
    c.save();
    c.translate(x, y);
    c.rotate(now / 60);
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(-r * 1.4, 0);
    c.quadraticCurveTo(0, -r * 1.3, r * 1.4, 0);
    c.quadraticCurveTo(0, r * 0.4, -r * 1.4, 0);
    c.fill();
    c.restore();
    return;
  }
  if (!small && (spec.r === "bolt" || spec.r === "shards")) {
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(s.vy, s.vx));
    c.fillStyle = "#fff";
    c.strokeStyle = color;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(r * 2.3, 0);
    c.lineTo(0, -r * 0.8);
    c.lineTo(-r * 1.4, 0);
    c.lineTo(0, r * 0.8);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
    return;
  }
  disc(c, x, y, r * 1.25, color + "77");
  disc(c, x, y, r * 0.9, color);
  disc(c, x, y, r * 0.45, "#fff");
}
function star(c: C, x: number, y: number, r: number, turn: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) c.lineTo(x + Math.cos(turn + (i * Math.PI) / 5) * r * (i % 2 ? 0.45 : 1), y + Math.sin(turn + (i * Math.PI) / 5) * r * (i % 2 ? 0.45 : 1));
  c.closePath();
  c.fill();
}
function drawBorn(c: C, b: RuneBorn, tick: number, now: number) {
  const k = Math.max(0, 1 - (b.at - tick) / 40);
  const r = FOES[b.k].size + 8;
  c.globalAlpha = 0.35 + 0.4 * k;
  ring(c, b.x, b.y, r, b.elite || FOES[b.k].boss ? "#ffd43b" : "#ff8787", 2.5);
  c.beginPath();
  c.arc(b.x, b.y, r * 0.7, now / 160, now / 160 + 4.4);
  c.stroke();
  c.globalAlpha = 1;
}

export interface RuneScene {
  room: HTMLCanvasElement;
  fx: RuneFx[];
  /** eigener Platz, null = nur zuschauen */
  seat: number | null;
  names?: string[];
  /** Fadenkreuz der Maus */
  aim: { x: number; y: number } | null;
}
const text = (c: C, s: string, x: number, y: number, size: number, color: string, weight = 700) => {
  c.font = `${weight} ${size}px system-ui, sans-serif`;
  c.lineWidth = size / 4.5;
  c.strokeStyle = "#0d0d14";
  c.lineJoin = "round";
  c.strokeText(s, x, y);
  c.fillStyle = color;
  c.fillText(s, x, y);
};

/** Ein Bild der Welt. before = Stand einen Schritt davor, part = Anteil des laufenden Schritts */
export function paintRunes(c: C, w: RuneWorld, before: RuneWorld, part: number, scene: RuneScene) {
  const now = performance.now();
  scene.fx = scene.fx.filter((f) => now - f.at < (FX_MS[f.e[0]] ?? 300));
  const shake = scene.fx.reduce((n, { e, at }) => {
    const x = e[0] === "slam" ? 9 : e[0] === "hurt" ? 5 : e[0] === "bossdead" ? 12 : e[0] === "boom" && e[3]! > 80 ? 4 : 0;
    return Math.max(n, x * (1 - (now - at) / 350));
  }, 0);
  c.save();
  if (shake > 0) c.translate(Math.sin(now / 17) * shake, Math.cos(now / 13) * shake);
  c.drawImage(scene.room, 0, 0, RUNES_W, RUNES_H);
  c.textAlign = "center";
  const spikes = spikeState(w.tick);
  for (const [x, y, a, b] of runeSpikes(w)) for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) for (const [p, q] of [[12, 16], [28, 16], [12, 32], [28, 32]]) {
    const [X, Y] = [(x + i) * RUNE_TILE + p, (y + j) * RUNE_TILE + q];
    const h = spikes === 2 ? 16 : spikes === 1 ? 5 + Math.sin(now / 30) : 0;
    disc(c, X, Y, 4, "#0008");
    if (!h) continue;
    c.fillStyle = spikes === 2 ? "#e9ecef" : "#ffa8a8";
    c.beginPath();
    c.moveTo(X - 4, Y);
    c.lineTo(X, Y - h);
    c.lineTo(X + 4, Y);
    c.fill();
  }
  for (const z of w.zones) {
    const k = Math.max(0, Math.min(1, 1 - (z.at - w.tick - part) / 30));
    c.fillStyle = "#ff4d4d2e";
    disc(c, z.x, z.y, z.r);
    c.fillStyle = "#ff4d4d3c";
    disc(c, z.x, z.y, z.r * k);
    ring(c, z.x, z.y, z.r, "#ff8787", 2.5);
  }
  for (const b of w.born) drawBorn(c, b, w.tick, now);
  for (const h of w.hearts) {
    const y = h.y + Math.sin(now / 200) * 3;
    if (h.l < 90 && Math.floor(now / 100) % 2) continue;
    c.fillStyle = "#ff6b81";
    c.beginPath();
    c.moveTo(h.x, y + 9);
    c.bezierCurveTo(h.x - 14, y, h.x - 9, y - 11, h.x, y - 4);
    c.bezierCurveTo(h.x + 9, y - 11, h.x + 14, y, h.x, y + 9);
    c.fill();
    c.strokeStyle = "#fff";
    c.lineWidth = 1.5;
    c.stroke();
  }
  const flat = (s: RuneShot) => s.q === 0 && ["trap", "star", "vortex"].includes(specOfShot(w, s)?.r);
  for (const s of w.shots) if (flat(s)) drawShot(c, w, s, part, now);
  const old = new Map(before.foes.map((f) => [f.id, f]));
  const at = (now0: { x: number; y: number }, was?: { x: number; y: number }): [number, number] => {
    if (!was || Math.abs(now0.x - was.x) + Math.abs(now0.y - was.y) > 90) return [now0.x, now0.y];
    return [was.x + (now0.x - was.x) * part, was.y + (now0.y - was.y) * part];
  };
  const spots = w.mages.map((m, i) => at(m, before.mages[i]));
  const target = w.mages.map((m, i) => ({ m, p: spots[i] })).filter((x) => !x.m.down);
  // Von hinten nach vorn
  const all: { y: number; go: () => void }[] = [];
  for (const f of w.foes) {
    const [x, y] = at(f, old.get(f.id));
    const near = target.reduce<[number, number]>((b, t) => (Math.hypot(t.p[0] - x, t.p[1] - y) < Math.hypot(b[0] - x, b[1] - y) ? t.p : b), target[0]?.p ?? [x, y + 1]);
    all.push({ y: y + runeFoeSize(f) * 0.6, go: () => drawFoe(c, f, x, y, now, near[0], near[1]) });
  }
  w.mages.forEach((m, i) => {
    if (m.gone) return;
    const [x, y] = spots[i];
    all.push({ y: y + 12, go: () => {
      if (m.dash > 0) {
        c.globalAlpha = 0.35;
        disc(c, x - m.dx * 18, y - m.dy * 18, 12, SEAT_COLORS[i]);
        disc(c, x - m.dx * 34, y - m.dy * 34, 8, SEAT_COLORS[i]);
        c.globalAlpha = 1;
      }
      drawMage(c, m, x, y, i, i === scene.seat && w.mages.length > 1, now, unpackRunes(m.i).move > 0);
      if (m.relics.includes("shell") && w.tick >= m.shell && !m.down) ring(c, x, y - 2, 24, "#a5d8ffaa", 2);
    } });
  });
  all.sort((a, b) => a.y - b.y).forEach((x) => x.go());
  for (const s of w.shots) if (!flat(s)) drawShot(c, w, s, part, now);
  for (const b of w.bads) {
    const [x, y] = [b.x - b.vx * (1 - part), b.y - b.vy * (1 - part)];
    // Gegnerische Geschosse: immer dunkler Kern mit hellem Rand, damit man sie nie mit eigenen verwechselt
    disc(c, x, y, b.r + 3, "#ff4d6d55");
    disc(c, x, y, b.r, "#fff");
    disc(c, x, y, b.r - 2, "#d6336c");
    disc(c, x, y, b.r - 5, "#3b0717");
  }
  for (const { e, at: t0 } of scene.fx) drawFx(c, w, e, (now - t0) / (FX_MS[e[0]] || 300));
  if (scene.names && w.mages.length > 1) w.mages.forEach((m, i) => {
    if (m.gone) return;
    const [x, y] = spots[i];
    text(c, scene.names![i], Math.max(50, Math.min(RUNES_W - 50, x)), y < 60 ? y + 36 : y - 34, 12, "#fff");
    if (i === scene.seat) return;
    c.fillStyle = "#0009";
    c.fillRect(x - 18, y - 30, 36, 5);
    c.fillStyle = "#69db7c";
    c.fillRect(x - 17, y - 29, 34 * (m.hp / m.max), 3);
  });
  const me = scene.seat === null ? null : w.mages[scene.seat];
  if (scene.aim && me && !me.down && unpackRunes(me.i).aim !== RUNE_AUTO) {
    ring(c, scene.aim.x, scene.aim.y, 11, "#fff", 2);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      c.beginPath();
      c.moveTo(scene.aim.x + a * 7, scene.aim.y + b * 7);
      c.lineTo(scene.aim.x + a * 15, scene.aim.y + b * 15);
      c.stroke();
    }
  }
  c.restore();
}
function drawFx(c: C, w: RuneWorld, [k, x, y, n = 0, id]: RuneEvent, q: number) {
  c.globalAlpha = Math.max(0, 1 - q);
  switch (k) {
    case "hit": text(c, String(Math.max(1, Math.round(n))), x + Math.sin(n * 7 + y) * 12, y - 4 - q * 26, 13, "#fff"); break;
    case "crit": text(c, `${Math.round(n)}!`, x, y - 8 - q * 34, 21, "#ffd43b", 800); break;
    case "hurt": text(c, `−${n}`, x, y - 26 - q * 30, 20, "#ff6b6b", 800); break;
    case "heal": text(c, `+${n}`, x, y - 26 - q * 30, 18, "#69db7c", 800); break;
    case "dry": glyph(c, "thrift", x, y - 38 - q * 10, 20, "#74c0fc", 3); break;
    case "boom":
      disc(c, x, y, n * (0.55 + q * 0.45), (SHOT_COLORS[id ?? ""] ?? "#ffa94d") + "88");
      ring(c, x, y, n * (0.6 + q * 0.4), "#fff", 5 * (1 - q));
      break;
    case "blast":
      disc(c, x, y, n * (0.6 + q * 0.4), "#ff6b6b99");
      ring(c, x, y, n, "#ffe3e3", 5 * (1 - q));
      break;
    case "slam": ring(c, x, y, 60 + q * 130, "#ffe8cc", 12 * (1 - q)); break;
    case "mend": ring(c, x, y, n * q, "#8ce99a", 4); break;
    case "rise": ring(c, x, y, 20 + q * 70, "#ffd43b", 8 * (1 - q)); break;
    case "shell": ring(c, x, y, 20 + q * 22, "#a5d8ff", 6 * (1 - q)); break;
    case "blink": ring(c, x, y, 30 * (1 - q), "#d58cff", 4); break;
    case "born": ring(c, x, y, 16 + q * 26, "#ff8787", 3); break;
    case "fizz": disc(c, x, y, 5 + q * 9, (SHOT_COLORS[id ?? ""] ?? "#ffffff") + "99"); break;
    case "arc": {
      // n = Richtung + 1000 · Länge
      const a = ((n % 1000) * Math.PI) / 128;
      const l = Math.floor(n / 1000);
      c.strokeStyle = "#a5c8ff";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(x, y);
      for (let i = 1; i <= 5; i++) {
        const j = i < 5 ? Math.sin(i * 9 + l) * 9 : 0;
        c.lineTo(x + Math.cos(a) * ((l * i) / 5) - Math.sin(a) * j, y + Math.sin(a) * ((l * i) / 5) + Math.cos(a) * j);
      }
      c.stroke();
      break;
    }
    case "dead":
    case "bossdead":
      for (let i = 0; i < (k === "dead" ? 9 : 26); i++) {
        const a = i * 2.4;
        const r = n * (0.3 + q * (1.2 + (i % 4) * 0.5));
        disc(c, x + Math.cos(a) * r, y + Math.sin(a) * r, (k === "dead" ? 5 : 9) * (1 - q), ["#ffe066", "#fff", runeTheme(w.depth).glow][i % 3]);
      }
      break;
  }
  c.globalAlpha = 1;
}

/** Leben, Mana und Stäbe unten im Bild, Raum und Boss oben */
export function paintHud(c: C, w: RuneWorld, seat: number, labels: { room: string; boss: string; dark: string; clear: string; again: string }) {
  const m = w.mages[seat];
  if (!m) return;
  c.textAlign = "left";
  const bar = (x: number, y: number, W: number, H: number, k: number, color: string) => {
    c.fillStyle = "#0d0d14cc";
    c.beginPath();
    c.roundRect(x, y, W, H, H / 2);
    c.fill();
    if (k > 0) {
      c.fillStyle = color;
      c.beginPath();
      c.roundRect(x + 2, y + 2, Math.max(H - 4, (W - 4) * Math.min(1, k)), H - 4, (H - 4) / 2);
      c.fill();
    }
  };
  bar(18, 18, 230, 22, m.hp / m.max, m.hp / m.max < 0.3 ? "#ff6b6b" : "#e8590c");
  text(c, `${Math.ceil(m.hp)} / ${m.max}`, 30, 34, 14, "#fff");
  // Ausweichen bereit?
  bar(18, 44, 90, 9, 1 - m.cool / 47, m.cool ? "#868e96" : "#e9ecef");
  c.textAlign = "right";
  text(c, labels.room, RUNES_W - 20, 34, 15, "#fff");
  text(c, `🪙 ${w.gold}`, RUNES_W - 20, 56, 14, "#ffd43b");
  c.textAlign = "center";
  const boss = w.foes.find((f) => FOES[f.k].boss);
  if (boss) {
    bar(RUNES_W / 2 - 190, 34, 380, 16, boss.hp / boss.max, "#f03e3e");
    text(c, labels.boss, RUNES_W / 2, 28, 15, "#ffe3e3");
  } else if (w.wave && !w.clear) {
    w.waves.forEach((_, i) => disc(c, RUNES_W / 2 + (i - (w.waves.length - 1) / 2) * 18, 26, 5, i < w.wave ? "#ffd43b" : "#ffffff44"));
  }
  if (w.tick > 150 * 30 && !w.clear) text(c, labels.dark, RUNES_W / 2, 76, 17, "#ff8787");
  if (w.clear && w.mages.some((x) => !x.down)) text(c, labels.clear, RUNES_W / 2, 250, 44, "#ffe066", 800);
  else if (m.down && !m.gone && w.mages.length > 1) text(c, labels.again, RUNES_W / 2, 100, 18, "#fff");
  m.wands.forEach((wand, k) => {
    const held = k === m.held;
    const b = runeBookOf(m, k);
    const size = held ? 26 : 19;
    const W = 34 + wand.s.length * size;
    const y = RUNES_H - 22 - (m.wands.length - k) * 42;
    c.globalAlpha = held ? 0.95 : 0.6;
    c.fillStyle = "#14141ccc";
    c.beginPath();
    c.roundRect(16, y, W + 6, 36, 8);
    c.fill();
    c.strokeStyle = held ? "#ffd43b" : "#fff3";
    c.lineWidth = held ? 2 : 1;
    c.stroke();
    c.textAlign = "center";
    text(c, String(k + 1), 29, y + 19, 13, held ? "#ffd43b" : "#ced4da");
    const next = b.casts[wand.at]?.slots ?? [];
    wand.s.forEach((r, i) => {
      const X = 42 + (i + 0.5) * size;
      if (r) glyph(c, runeOf(r), X, y + 14, size * 0.72, KIND_COLORS[RUNES[runeOf(r)].kind], held && next.includes(i) ? 3.4 : 1.9);
      else disc(c, X, y + 14, 2, "#ffffff44");
    });
    c.fillStyle = "#0008";
    c.fillRect(24, y + 28, W - 10, 4);
    c.fillStyle = "#4dabf7";
    c.fillRect(24, y + 28, (W - 10) * (wand.mana / b.mana), 4);
    c.globalAlpha = 1;
  });
}
