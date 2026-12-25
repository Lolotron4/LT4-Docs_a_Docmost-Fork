// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Hardware Defence": Platine, Geräte, Schädlinge und Effekte, alles selbst gezeichnet (Draufsicht).
import { DEFENSE_H, DEFENSE_MAPS, DEFENSE_W, defenseAt, defenseLength, DefenseShot, Enemy, EnemyKind, TowerKind } from "@docmost/editor-ext";

export const S = 50;
export const W = DEFENSE_W * S;
export const H = DEFENSE_H * S;
type C = CanvasRenderingContext2D;
type XY = [number, number];
const TAU = Math.PI * 2;
export const COLOR: Record<TowerKind, string> = { firewall: "#ff922b", fan: "#4dd4ec", scanner: "#b197fc", antenna: "#ff6b6b", psu: "#ffe066" };
export const center = (c: number): XY => [(c % DEFENSE_W) * S + S / 2, Math.floor(c / DEFENSE_W) * S + S / 2];
export const spot = ([x, y]: XY): XY => [x * S + S / 2, y * S + S / 2];

function disc(c: C, x: number, y: number, r: number, fill: string | CanvasGradient) {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}
function box(c: C, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient, line?: string, width = 1.5) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (!line) return;
  c.strokeStyle = line;
  c.lineWidth = width;
  c.stroke();
}
function path(c: C, points: XY[], stroke: string, width: number) {
  c.strokeStyle = stroke;
  c.lineWidth = width;
  c.beginPath();
  points.forEach(([x, y]) => c.lineTo(x, y));
  c.stroke();
}
function glow(c: C, x: number, y: number, r: number, color: string, alpha = 1) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, `${color}00`);
  const was = c.globalAlpha;
  c.globalAlpha = was * alpha;
  disc(c, x, y, r, g);
  c.globalAlpha = was;
}
const vertical = (c: C, y0: number, y1: number, a: string, b: string) => {
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  return g;
};
/** immer gleicher Zufall, damit die Platine bei allen gleich aussieht */
const rand = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

// ---- Platine ----

const BOARDS: Record<string, { a: string; b: string; trace: string; via: string; silk: string }> = {
  board: { a: "#0f5a43", b: "#06281f", trace: "#1c7d5e", via: "#d8b25a", silk: "#d7f5e6" },
  rack: { a: "#1d3f73", b: "#0a1731", trace: "#3264a8", via: "#c9d6e8", silk: "#dbe9ff" },
  spiral: { a: "#4b2b6b", b: "#1a0d2c", trace: "#74469f", via: "#e3b7ff", silk: "#f0ddff" },
};
/** Alles, was sich nicht bewegt */
export function paintBoard(c: C, map: string, road: Set<number>) {
  const look = BOARDS[map] ?? BOARDS.board;
  const bg = c.createRadialGradient(W * 0.45, H * 0.35, 40, W / 2, H / 2, W * 0.65);
  bg.addColorStop(0, look.a);
  bg.addColorStop(1, look.b);
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  c.lineJoin = "round";
  c.lineCap = "round";
  // Leiterbahnen: Bündel mit 45-Grad-Knicken, die an Bohrungen enden
  for (let i = 0; i < 26; i++) {
    const y = rand(i) * H;
    const x = rand(i + 50) * W;
    const long = 60 + rand(i + 100) * 150;
    const turn = (rand(i + 150) > 0.5 ? 1 : -1) * (20 + rand(i + 200) * 45);
    const lanes = 1 + Math.floor(rand(i + 250) * 4);
    c.globalAlpha = 0.55;
    for (let k = 0; k < lanes; k++) {
      const o = k * 7;
      const line: XY[] = [[x, y + o], [x + long, y + o], [x + long + Math.abs(turn), y + o + turn], [x + long + Math.abs(turn) + 50, y + o + turn]];
      path(c, line, look.trace, 2.4);
      for (const [px, py] of [line[0], line[3]]) {
        disc(c, px, py, 3.6, look.via);
        disc(c, px, py, 1.5, look.b);
      }
    }
    c.globalAlpha = 1;
  }
  // Bauplätze: aufgedruckte Rahmen mit Lötpunkten
  for (let i = 0; i < DEFENSE_W * DEFENSE_H; i++) {
    if (road.has(i)) continue;
    const [x, y] = center(i);
    c.globalAlpha = 0.1;
    c.strokeStyle = look.silk;
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect(x - 21, y - 21, 42, 42, 6);
    c.stroke();
    // Ein paar aufgedruckte Bauteile, flach genug, um sie nicht für Hindernisse zu halten
    const what = rand(i + 700);
    c.globalAlpha = 0.2;
    if (what < 0.1) {
      c.strokeRect(x - 12, y - 8, 24, 16);
      for (let k = 0; k < 4; k++) for (const side of [-12, 8]) c.fillRect(x - 11 + k * 6, y + side, 3, 4);
    } else if (what < 0.18) {
      c.beginPath();
      c.arc(x, y, 10, 0, TAU);
      c.moveTo(x - 4, y);
      c.lineTo(x + 4, y);
      c.moveTo(x, y - 4);
      c.lineTo(x, y + 4);
      c.stroke();
    } else if (what < 0.26) {
      c.fillStyle = look.silk;
      c.font = "600 9px monospace";
      c.textAlign = "center";
      c.fillText(`${"RCUL"[i % 4]}${i + 10}`, x, y + 3);
    }
    c.globalAlpha = 1;
  }
  // Datenleitung: Schatten, Kupferrand, dunkles Band und vier feine Adern
  const line = DEFENSE_MAPS[map].map(spot);
  c.lineCap = "butt";
  path(c, line.map(([x, y]) => [x, y + 4]), "#0006", 47);
  path(c, line, "#6e4716", 44);
  path(c, line, "#dda94f", 41);
  path(c, line, "#8a5a1f", 36);
  path(c, line, "#141b24", 33);
  path(c, line, "#1f2a37", 27);
  for (const [width, color] of [[21, "#36506b"], [18.6, "#1f2a37"], [8, "#36506b"], [5.6, "#1f2a37"]] as const) path(c, line, color, width);
  // Anschluss, durch den alles hereinkommt
  const [, sy] = line[0];
  box(c, -10, sy - 27, 32, 54, 6, vertical(c, sy - 27, sy + 27, "#adb5bd", "#495057"), "#212529", 2);
  box(c, -6, sy - 19, 22, 38, 3, "#0b0f14");
  for (let k = 0; k < 6; k++) box(c, -2, sy - 16 + k * 5.8, 14, 2.4, 1, "#e8b64c");
  // Rand der Platine
  const edge = c.createRadialGradient(W / 2, H / 2, H * 0.55, W / 2, H / 2, W * 0.62);
  edge.addColorStop(0, "#0000");
  edge.addColorStop(1, "#0009");
  c.fillStyle = edge;
  c.fillRect(0, 0, W, H);
  c.lineCap = "round";
}
/** Datenpakete, die über die Leitung laufen, damit die Richtung klar ist */
export function paintFlow(c: C, map: string, time: number) {
  const end = defenseLength(map);
  for (let d = (time / 900) % 1.5; d < end - 0.5; d += 1.5) {
    const [x, y] = spot(defenseAt(map, d));
    const [bx, by] = spot(defenseAt(map, Math.max(0, d - 0.28)));
    path(c, [[bx, by], [x, y]], "#5eead455", 3);
    disc(c, x, y, 2.4, "#99f6e4");
  }
}
/** Der Server am Ende der Leitung */
export function paintServer(c: C, map: string, lives: number, time: number, hurt: number) {
  const line = DEFENSE_MAPS[map];
  const [x, y] = spot(line[line.length - 1]);
  const low = lives < 8;
  const color = lives <= 0 ? "#495057" : low ? "#ff6b6b" : "#69db7c";
  glow(c, x, y, 46, color, 0.3 + 0.12 * Math.sin(time / (low ? 140 : 500)));
  box(c, x - 21, y - 29, 42, 62, 6, "#0007");
  box(c, x - 21, y - 32, 42, 62, 6, vertical(c, y - 32, y + 30, "#4b5563", "#1b2230"), "#0b0f16", 2);
  for (let k = 0; k < 4; k++) {
    const top = y - 27 + k * 13.6;
    box(c, x - 17, top, 34, 11, 2, "#0d131d", "#374151", 1);
    for (let i = 0; i < 4; i++) c.fillRect(x - 14 + i * 4, top + 3, 2, 5);
    const on = lives > 0 && (Math.sin(time / (170 + k * 60) + k * 2) > -0.3 || lives > 14);
    disc(c, x + 7, top + 5.5, 2, on ? color : "#343a40");
    disc(c, x + 13, top + 5.5, 2, lives > 0 && Math.sin(time / (90 + k * 35) + k) > 0 ? "#74c0fc" : "#343a40");
  }
  if (hurt > 0) {
    c.globalAlpha = hurt;
    c.strokeStyle = "#ff6b6b";
    c.lineWidth = 5;
    c.beginPath();
    c.arc(x, y, 30 + (1 - hurt) * 34, 0, TAU);
    c.stroke();
    c.globalAlpha = 1;
  }
}

// ---- Geräte ----

export interface Aim {
  angle: number;
  /** letzter Schuss */
  at: number;
}
/** Gemeinsamer Sockel mit Schrauben und Stufe */
function plate(c: C, color: string, lv: number) {
  box(c, -21, -17, 42, 42, 8, "#0006");
  box(c, -21, -21, 42, 42, 8, vertical(c, -21, 21, "#4a5363", "#1c222d"), lv > 2 ? "#ffd43b" : lv > 1 ? "#ced4da" : "#0b0f16", lv > 1 ? 2.5 : 2);
  box(c, -18, -18, 36, 36, 6, "#0000", `${color}88`, 1.2);
  for (const [x, y] of [[-16, -16], [16, -16], [-16, 16], [16, 16]]) disc(c, x, y, 1.7, "#adb5bd");
}
/** Zeichnet ein Gerät um (0, 0), 42 breit */
export function paintTower(c: C, kind: TowerKind, lv: number, time: number, aim: Aim, on: boolean) {
  const color = COLOR[kind];
  const since = time - aim.at;
  const kick = Math.max(0, 1 - since / 130);
  plate(c, color, lv);
  if (kind === "firewall") {
    // Ziegel, darauf ein Geschütz mit ein bis drei Rohren
    for (let row = 0; row < 4; row++) for (let i = 0; i < 4; i++) {
      const x = -15 + i * 8 - (row % 2 ? 3 : 0);
      box(c, Math.max(-15, x), -14.5 + row * 7.4, Math.min(15, x + 7) - Math.max(-15, x), 6.2, 1, (row + i) % 3 ? "#b5482a" : "#d4623a");
    }
    c.save();
    c.rotate(aim.angle);
    for (let i = 0; i < lv; i++) {
      const y = (i - (lv - 1) / 2) * 7.5;
      box(c, 2 - kick * 4, y - 2.8, 20, 5.6, 1.5, vertical(c, y - 3, y + 3, "#dee2e6", "#6c757d"), "#212529", 1);
      box(c, 18 - kick * 4, y - 3.4, 4, 6.8, 1, "#343a40");
      if (kick > 0.3) glow(c, 25, y, 9, "#ffd43b", kick);
    }
    disc(c, 0, 0, 10.5, "#212529");
    disc(c, 0, 0, 8.8, vertical(c, -9, 9, "#ffc078", "#e8590c"));
    disc(c, -2.5, -2.5, 2.6, "#fff8");
    c.restore();
  } else if (kind === "fan") {
    disc(c, 0, 0, 17, "#0b1118");
    if (on) glow(c, 0, 0, 19, color, 0.45);
    c.strokeStyle = color;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, 17, 0, TAU);
    c.stroke();
    c.save();
    c.rotate(on ? time / (150 - lv * 30) : time / 1400);
    const blades = 5 + lv;
    for (let i = 0; i < blades; i++) {
      c.rotate(TAU / blades);
      c.fillStyle = i % 2 ? "#a5d8ff" : "#d0ebff";
      c.beginPath();
      c.moveTo(3, -2);
      c.quadraticCurveTo(10, -9, 15.5, -3);
      c.quadraticCurveTo(11, 0, 4, 3);
      c.fill();
    }
    c.restore();
    disc(c, 0, 0, 5.5, "#1c2733");
    disc(c, 0, 0, 3.2, color);
  } else if (kind === "scanner") {
    disc(c, 0, 0, 16.5, "#120b26");
    c.strokeStyle = `${color}88`;
    c.lineWidth = 1;
    for (const r of [5.5, 11]) {
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.stroke();
    }
    c.save();
    c.rotate(time / (on ? 420 : 1100));
    const sweep = c.createConicGradient(0, 0, 0);
    sweep.addColorStop(0, `${color}00`);
    sweep.addColorStop(0.75, `${color}00`);
    sweep.addColorStop(1, color);
    disc(c, 0, 0, 16, sweep);
    c.restore();
    c.strokeStyle = lv > 2 ? "#ffd43b" : "#d0bfff";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(0, 0, 16.5, 0, TAU);
    c.stroke();
    for (let i = 0; i < lv; i++) disc(c, Math.cos(i * 2.4 + 0.6) * 9, Math.sin(i * 2.4 + 0.6) * 9, 1.9, "#fff");
    if (kick > 0) glow(c, 0, 0, 24, "#d0bfff", kick);
  } else if (kind === "antenna") {
    c.save();
    c.rotate(aim.angle + (on ? 0 : Math.sin(time / 1600) * 0.5));
    c.translate(-kick * 3, 0);
    // Schüssel von schräg oben, vorne der Sender
    c.fillStyle = vertical(c, -17, 17, "#f8f9fa", "#adb5bd");
    c.beginPath();
    c.moveTo(6, -17);
    c.quadraticCurveTo(-17, 0, 6, 17);
    c.quadraticCurveTo(0, 0, 6, -17);
    c.fill();
    c.strokeStyle = "#495057";
    c.lineWidth = 1.4;
    c.stroke();
    for (const y of [-12, 12]) path(c, [[3, y], [16, 0]], "#868e96", 1.6);
    path(c, [[-4, 0], [16, 0]], "#ced4da", 3);
    disc(c, 16, 0, 2.6 + lv * 0.8, color);
    glow(c, 16, 0, 9 + lv * 2, color, 0.35 + 0.65 * kick);
    c.restore();
    disc(c, -3, 0, 3.6, lv > 2 ? "#ffd43b" : "#495057");
  } else {
    // Netzteil mit Spule
    for (let i = 0; i < 5; i++) c.fillRect(-14 + i * 6, 11, 3, 5);
    for (let i = 3; i >= 0; i--) {
      disc(c, 0, -1, 7 + i * 2.7, i % 2 ? "#7a4a12" : "#e8a13a");
    }
    disc(c, 0, -1, 7, vertical(c, -8, 6, "#f8f9fa", "#868e96"));
    glow(c, 0, -1, 14 + lv * 2, color, 0.3 + 0.7 * kick + (on ? 0.12 * Math.sin(time / 90) : 0));
    if (on || kick > 0) {
      const step = Math.floor(time / 70);
      for (let i = 0; i < lv; i++) {
        const a = rand(step + i * 9) * TAU;
        bolt(c, [Math.cos(a) * 5, Math.sin(a) * 5 - 1], [Math.cos(a) * 18, Math.sin(a) * 18 - 1], step + i, 1.3, 3);
      }
    }
  }
  // Stufe als Lämpchen am unteren Rand
  for (let i = 0; i < 3; i++) box(c, -11 + i * 8, 17, 6, 3.4, 1, i < lv ? (lv > 2 ? "#ffd43b" : "#fff") : "#0b0f16");
}
function bolt(c: C, [ax, ay]: XY, [bx, by]: XY, seed: number, width: number, wild = 9) {
  const parts = Math.max(3, Math.round(Math.hypot(bx - ax, by - ay) / 14));
  const line: XY[] = [[ax, ay]];
  for (let i = 1; i < parts; i++) {
    const f = i / parts;
    line.push([ax + (bx - ax) * f + (rand(seed * 3 + i) - 0.5) * wild * 2, ay + (by - ay) * f + (rand(seed * 5 + i * 7) - 0.5) * wild * 2]);
  }
  line.push([bx, by]);
  path(c, line, "#ffe06677", width * 3.2);
  path(c, line, "#fffbe0", width);
}

// ---- Schädlinge ----

const SIZE: Record<EnemyKind, number> = { bug: 13, spam: 12, worm: 13, trojan: 17, ransom: 23 };
/** Zeichnet einen Schädling um (0, 0); er läuft in Richtung angle */
export function paintEnemy(c: C, kind: EnemyKind, time: number, id: number, angle: number, trail?: XY[]) {
  const step = time / 70 + id * 1.7;
  c.fillStyle = "#0005";
  if (kind !== "worm") {
    c.beginPath();
    c.ellipse(1, kind === "spam" ? 12 : 5, SIZE[kind], SIZE[kind] * 0.75, 0, 0, TAU);
    c.fill();
  }
  if (kind === "bug") {
    c.save();
    c.rotate(angle);
    for (let i = 0; i < 3; i++) for (const side of [-1, 1]) {
      const swing = Math.sin(step + i * 2 + (side > 0 ? Math.PI : 0)) * 3;
      path(c, [[-5 + i * 5, side * 6], [-7 + i * 6 + swing, side * 14]], "#1a1a1a", 2);
    }
    for (const side of [-1, 1]) path(c, [[11, side * 2], [16, side * 5 + Math.sin(step / 2) * 1.2]], "#1a1a1a", 1.4);
    disc(c, 9, 0, 5.6, "#212529");
    c.save();
    c.beginPath();
    c.ellipse(-1, 0, 11.5, 10, 0, 0, TAU);
    c.fillStyle = "#e03131";
    c.fill();
    c.clip();
    glow(c, -4, -5, 13, "#ffa8a8", 0.8);
    path(c, [[-14, 0], [11, 0]], "#1a1a1a", 1.7);
    for (const [x, y] of [[-6, -5], [-6, 5], [2, -5.5], [2, 5.5]]) disc(c, x, y, 2.3, "#1a1a1a");
    c.restore();
    for (const side of [-1, 1]) {
      disc(c, 11, side * 3, 1.9, "#fff");
      disc(c, 11.7, side * 3, 0.9, "#000");
    }
    c.restore();
  } else if (kind === "spam") {
    // Flatternder Brief
    const flap = Math.sin(step * 1.6);
    c.translate(0, Math.sin(step / 2) * 2 - 2);
    for (const side of [-1, 1]) {
      c.fillStyle = "#e7f5ff";
      c.strokeStyle = "#74c0fc";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(side * 11, -2);
      c.quadraticCurveTo(side * 20, -13 * flap - 3, side * 22, -5 * flap - 2);
      c.quadraticCurveTo(side * 17, 2, side * 11, 4);
      c.fill();
      c.stroke();
    }
    box(c, -13, -9, 26, 18, 2.5, vertical(c, -9, 9, "#ffffff", "#dee2e6"), "#495057", 1.3);
    path(c, [[-12, -8], [0, 2], [12, -8]], "#868e96", 1.6);
    disc(c, 9, 7, 5.2, "#e03131");
    c.fillStyle = "#fff";
    c.fillRect(8.2, 3.8, 1.7, 4);
    c.fillRect(8.2, 8.8, 1.7, 1.7);
  } else if (kind === "worm") {
    // Der Körper folgt der Leitung
    const body = trail ?? [0, 1, 2, 3, 4].map((i): XY => [-i * 7, Math.sin(step / 2 + i) * 2.5]);
    for (let i = body.length - 1; i >= 0; i--) {
      const r = i ? 9 - i * 0.9 + Math.sin(step + i) * 0.8 : 10;
      const [x, y] = body[i];
      disc(c, x + 1, y + 4, r, "#0004");
      disc(c, x, y, r, i % 2 ? "#5c940d" : "#82c91e");
      disc(c, x - r * 0.3, y - r * 0.35, r * 0.35, "#d8f5a2aa");
    }
    c.save();
    c.translate(...body[0]);
    c.rotate(angle);
    for (const side of [-1, 1]) {
      disc(c, 4.5, side * 4.2, 3.4, "#fff");
      disc(c, 5.8, side * 4.2, 1.7, "#000");
      path(c, [[-1, side * 7], [3, side * 1.5 + side * 5.6]], "#2b5000", 1.6);
    }
    c.restore();
  } else if (kind === "trojan") {
    // Holzpferd auf Rollen, von der Seite; läuft es nach links, schaut es nach links
    c.save();
    if (Math.cos(angle) < -0.1) c.scale(-1, 1);
    c.translate(0, -4 + Math.abs(Math.sin(step / 3)) * -1.2);
    c.rotate(Math.sin(step / 3) * 0.035);
    box(c, -17, 11, 32, 4, 1.5, "#5c3a17");
    for (const x of [-12, 10]) {
      disc(c, x, 16.5, 4.6, "#2b1a0a");
      disc(c, x, 16.5, 2.9, "#c08a4a");
      c.save();
      c.translate(x, 16.5);
      c.rotate(step / 3);
      path(c, [[-3, 0], [3, 0]], "#2b1a0a", 1);
      c.restore();
    }
    for (const x of [-13, 5]) box(c, x, 1, 5, 11, 1, "#8a5a28");
    box(c, -16, -7, 26, 12, 4, vertical(c, -7, 5, "#d9a05b", "#9c6a33"), "#4a2d10", 1.3);
    for (const x of [-9, -2, 4]) path(c, [[x, -6], [x, 4]], "#6b431b88", 1);
    c.fillStyle = "#c98f4c";
    c.strokeStyle = "#4a2d10";
    c.lineWidth = 1.3;
    c.beginPath();
    c.moveTo(3, -5);
    c.lineTo(7, -20);
    c.lineTo(11, -21);
    c.lineTo(20, -13);
    c.lineTo(18, -9);
    c.lineTo(12, -11);
    c.lineTo(10, -1);
    c.closePath();
    c.fill();
    c.stroke();
    path(c, [[1, -8], [5, -20]], "#6b431b", 4);
    path(c, [[-16, -4], [-21, 5]], "#6b431b", 3);
    glow(c, 12, -16, 6, "#ff6b6b", 0.8);
    disc(c, 12, -16, 1.8, "#fff");
    c.restore();
  } else {
    // Schloss mit Totenkopf
    const pulse = 0.5 + 0.5 * Math.sin(time / 220);
    glow(c, 0, 0, 40, "#f03e3e", 0.35 + 0.25 * pulse);
    c.translate(0, Math.sin(time / 300) * 2);
    c.strokeStyle = "#868e96";
    c.lineWidth = 7;
    c.beginPath();
    c.arc(0, -9, 12, Math.PI, 0);
    c.lineTo(12, -4);
    c.moveTo(-12, -9);
    c.lineTo(-12, -4);
    c.stroke();
    c.strokeStyle = "#dee2e6";
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, -9, 13, Math.PI * 1.05, Math.PI * 1.6);
    c.stroke();
    box(c, -20, -7, 40, 32, 7, vertical(c, -7, 25, "#7a1f3d", "#2b0a18"), "#0b0206", 2.5);
    box(c, -17, -4, 34, 26, 5, "#0000", "#f0628a88", 1.2);
    disc(c, 0, 6, 10, "#f1f3f5");
    box(c, -5.5, 12, 11, 7.5, 2, "#f1f3f5");
    for (const x of [-4, 4]) {
      disc(c, x, 6, 3.3, "#2b0a18");
      disc(c, x, 6, 1.4 + pulse, "#ff6b6b");
    }
    for (const x of [-2.6, 0, 2.6]) path(c, [[x, 15], [x, 19]], "#2b0a18", 1);
  }
}
/** Schädling auf der Leitung samt Eis und Lebensbalken */
export function paintRunner(c: C, map: string, e: Enemy, d: number, time: number) {
  const [x, y] = spot(defenseAt(map, d));
  const [ax, ay] = spot(defenseAt(map, d + 0.12));
  const [bx, by] = spot(defenseAt(map, Math.max(0, d - 0.12)));
  const angle = Math.atan2(ay - by, ax - bx);
  const trail = e.k === "worm" ? [0, 1, 2, 3, 4].map((i): XY => {
    const [px, py] = spot(defenseAt(map, Math.max(0, d - i * 0.15)));
    const wave = Math.sin(time / 130 + e.id + i) * 2.4;
    return [px - x - Math.sin(angle) * wave, py - y + Math.cos(angle) * wave];
  }) : undefined;
  c.save();
  c.translate(x, y);
  paintEnemy(c, e.k, time, e.id, angle, trail);
  c.restore();
  const size = SIZE[e.k];
  if (e.slow < 1) {
    glow(c, x, y, size + 9, "#66d9e8", 0.4);
    for (let i = 0; i < 3; i++) {
      const a = time / 700 + (i * TAU) / 3 + e.id;
      c.save();
      c.translate(x + Math.cos(a) * (size + 5), y + Math.sin(a) * (size + 5));
      for (let k = 0; k < 3; k++) {
        c.rotate(Math.PI / 3);
        path(c, [[-3.4, 0], [3.4, 0]], "#e3fafc", 1.2);
      }
      c.restore();
    }
  }
  if (e.hp < e.max) {
    const f = Math.max(0, e.hp / e.max);
    const wide = e.k === "ransom" ? 46 : 30;
    const top = y - size - (e.k === "ransom" ? 14 : 11);
    box(c, x - wide / 2 - 1.5, top - 1.5, wide + 3, 7, 3.5, "#000b");
    if (f > 0) box(c, x - wide / 2, top, Math.max(3, wide * f), 4, 2, f > 0.5 ? "#69db7c" : f > 0.25 ? "#fcc419" : "#ff6b6b");
  }
}

// ---- Effekte ----

export interface Shot extends DefenseShot {
  at: number;
}
/** So lange ist ein Schuss zu sehen (Millisekunden) */
export const SHOT_MS = 320;
export function paintShot(c: C, e: Shot, time: number) {
  const f = (time - e.at) / SHOT_MS;
  const from = center(e.c);
  const to = e.to.map(spot);
  c.save();
  if (e.k === "firewall") {
    const [x, y] = to[0];
    const go = Math.min(1, f / 0.35);
    if (go < 1) {
      const back = Math.max(0, go - 0.3);
      const at = (k: number): XY => [from[0] + (x - from[0]) * k, from[1] + (y - from[1]) * k];
      path(c, [at(back), at(go)], "#ffa94d88", 6);
      path(c, [at(back), at(go)], "#fff3bf", 2.4);
    } else spark(c, x, y, (f - 0.35) / 0.65, "#ffa94d", e.at, 6);
  } else if (e.k === "scanner") {
    const [x, y] = to[0];
    c.globalAlpha = 1 - f;
    disc(c, x, y, 55 * Math.min(1, 0.35 + f), "#b197fc44");
    c.strokeStyle = "#e5dbff";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(x, y, 55 * Math.min(1, 0.35 + f), 0, TAU);
    c.stroke();
    const line = y - 50 + 100 * f;
    const half = Math.sqrt(Math.max(0, 55 * 55 - (line - y) ** 2));
    path(c, [[x - half, line], [x + half, line]], "#ffffffcc", 2.5);
    path(c, [from, [x, y]], "#b197fc77", 2);
  } else if (e.k === "antenna") {
    const [x, y] = to[0];
    c.globalAlpha = 1 - f;
    path(c, [from, [x, y]], "#ff6b6b66", 13 * (1 - f));
    path(c, [from, [x, y]], "#ff8787", 6 * (1 - f));
    path(c, [from, [x, y]], "#fff", 2.2);
    glow(c, x, y, 26, "#ff8787", 1);
    spark(c, x, y, f, "#ffc9c9", e.at, 9);
  } else {
    c.globalAlpha = 1 - f;
    let last: XY = from;
    to.forEach((p, i) => {
      bolt(c, last, p, Math.floor(time / 45) + i * 13 + e.c, 2);
      glow(c, ...p, 16, "#ffe066", 0.8);
      last = p;
    });
  }
  c.restore();
}
function spark(c: C, x: number, y: number, f: number, color: string, seed: number, count: number) {
  c.save();
  c.globalAlpha *= Math.max(0, 1 - f);
  for (let i = 0; i < count; i++) {
    const a = rand((seed % 997) + i * 3) * TAU;
    const d = 5 + (10 + rand((seed % 991) + i) * 13) * f;
    disc(c, x + Math.cos(a) * d, y + Math.sin(a) * d, 2.6 * (1 - f) + 0.5, i % 2 ? color : "#fff");
  }
  c.restore();
}
export interface Gone {
  x: number;
  y: number;
  k: EnemyKind;
  /** Geld dafür, 0 = beim Server angekommen */
  money: number;
  at: number;
}
export const GONE_MS = 750;
const BITS: Record<EnemyKind, string> = { bug: "#ff6b6b", spam: "#e7f5ff", worm: "#94d82d", trojan: "#d9a05b", ransom: "#f06595" };
export function paintGone(c: C, e: Gone, time: number) {
  const f = (time - e.at) / GONE_MS;
  const quick = Math.min(1, f * 1.7);
  const big = e.k === "ransom" ? 2 : 1;
  if (quick < 1) {
    c.save();
    c.globalAlpha = 1 - quick;
    c.strokeStyle = "#fff";
    c.lineWidth = 3 * (1 - quick) + 0.5;
    c.beginPath();
    c.arc(e.x, e.y, (8 + quick * 22) * big, 0, TAU);
    c.stroke();
    // zerfällt in Datenpixel
    for (let i = 0; i < 9 * big; i++) {
      const a = rand((e.at % 977) + i) * TAU;
      const d = (6 + rand((e.at % 971) + i * 3) * 26 * quick) * big;
      const size = 5 * (1 - quick) + 1;
      c.fillStyle = i % 3 ? BITS[e.k] : "#fff";
      c.fillRect(e.x + Math.cos(a) * d - size / 2, e.y + Math.sin(a) * d - size / 2, size, size);
    }
    c.restore();
  }
  if (e.money) {
    c.save();
    c.globalAlpha = Math.min(1, 2 * (1 - f));
    c.font = "800 15px sans-serif";
    c.textAlign = "center";
    c.lineWidth = 3.5;
    c.lineJoin = "round";
    c.strokeStyle = "#000c";
    c.strokeText(`+${e.money}`, e.x, e.y - 14 - f * 22);
    c.fillStyle = "#ffe066";
    c.fillText(`+${e.money}`, e.x, e.y - 14 - f * 22);
    c.restore();
  }
}
export function paintRange(c: C, x: number, y: number, r: number, color: string, ok: boolean, time: number) {
  const g = c.createRadialGradient(x, y, r * 0.3, x, y, r);
  g.addColorStop(0, `${ok ? color : "#ff6b6b"}10`);
  g.addColorStop(1, `${ok ? color : "#ff6b6b"}45`);
  disc(c, x, y, r, g);
  c.save();
  c.strokeStyle = ok ? "#fffc" : "#ff6b6b";
  c.lineWidth = 2;
  c.setLineDash([9, 7]);
  c.lineDashOffset = -time / 60;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.stroke();
  c.restore();
}
