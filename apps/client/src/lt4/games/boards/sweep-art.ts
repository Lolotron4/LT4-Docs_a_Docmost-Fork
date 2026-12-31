// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Datenputz": alles auf dem Spielfeld, selbst gezeichnet. Der Boden ist die Belegungskarte des Laufwerks.
import {
  SWEEP_CELL, SWEEP_COLS, SWEEP_COS, SWEEP_DIRS, sweepDrive, SWEEP_DRIVES, SWEEP_FOES, SWEEP_H, sweepOrbit, SWEEP_PULSE_R, SweepRun, SWEEP_SIN, SWEEP_W, SweepEvent, SweepFoe, SweepFoeKind,
} from "@docmost/editor-ext";

type C = CanvasRenderingContext2D;
/** Farben je Laufwerk: Grund und vier Sorten Cluster */
const THEMES = [
  { back: "#101a2b", files: ["#1d3557", "#234a6d", "#1b4d5c", "#2a3f66"], glow: "#4dabf7" },
  { back: "#14181f", files: ["#2b3440", "#38424f", "#2c4048", "#3c3a4a"], glow: "#74c0fc" },
  { back: "#0d1f1c", files: ["#14423a", "#1b5548", "#1f4b56", "#2b5140"], glow: "#38d9a9" },
  { back: "#1c1426", files: ["#38275a", "#45306b", "#2f2f62", "#4b2a5a"], glow: "#b197fc" },
  { back: "#211612", files: ["#4c2e20", "#5b3a22", "#4a3530", "#5a4a26"], glow: "#ffa94d" },
];
export const themeOf = (sector: number) => THEMES[sweepDrive(sector) % SWEEP_DRIVES];
const BOSS_COLORS = ["#ff6b6b", "#ff922b", "#f783ac", "#da77f2", "#ffd43b"];
const FOE_COLORS: Record<SweepFoeKind, string> = { bug: "#ff6b6b", spam: "#ffa94d", spy: "#da77f2", ring: "#f783ac", worm: "#a9e34b", trojan: "#ff8787", boss: "#ff6b6b" };

/** Belegung: zusammenhängende Dateien, zersplittert; order = sortiert nach dem Aufräumen */
export function fileMap(seed: number): number[] {
  const out: number[] = [];
  let a = (seed * 7919 + 13) % 2147483647;
  const next = () => (a = (a * 48271) % 2147483647);
  while (out.length < 640) {
    const kind = next() % 5;
    for (let i = 1 + (next() % 6); i > 0 && out.length < 640; i--) out.push(kind);
  }
  return out;
}
const box = (c: C, i: number, color: string, inset = 1.5) => {
  c.fillStyle = color;
  c.fillRect((i % SWEEP_COLS) * SWEEP_CELL + inset, Math.floor(i / SWEEP_COLS) * SWEEP_CELL + inset, SWEEP_CELL - 2 * inset, SWEEP_CELL - 2 * inset);
};
/** Der ganze Boden; sorted 0–1 = so weit ist das Aufräumen am Ende */
export function paintDisk(c: C, sector: number, files: number[], sorted = 0) {
  const theme = themeOf(sector);
  c.fillStyle = theme.back;
  c.fillRect(0, 0, SWEEP_W, SWEEP_H);
  const list = sorted ? [...files].sort((a, b) => (a === 4 ? 9 : a) - (b === 4 ? 9 : b)) : files;
  const done = Math.floor(sorted * files.length);
  for (let i = 0; i < files.length; i++) {
    const kind = i < done ? list[i] : files[i];
    // Sorte 4 = freier Platz
    if (kind < 4) box(c, i, theme.files[kind]);
    else box(c, i, "#ffffff08");
  }
  if (sorted && done < files.length) box(c, done, theme.glow, 0);
}
/** Verseuchte Cluster flackern */
export function paintRot(c: C, r: SweepRun, time: number) {
  for (let i = 0; i < r.cells.length; i++) {
    if (!r.cells[i]) continue;
    const beat = (Math.floor(time / 160) + i * 7) % 11;
    box(c, i, beat < 1 ? "#a01c3a" : "#5c1226", 1);
    const x = (i % SWEEP_COLS) * SWEEP_CELL;
    const y = Math.floor(i / SWEEP_COLS) * SWEEP_CELL;
    c.fillStyle = beat < 4 ? "#ff8fa3" : "#c2255c";
    c.fillRect(x + 4 + ((i * 5 + beat) % 9), y + 4 + ((i * 3) % 8), 5, 2);
    c.fillRect(x + 3 + ((i * 11) % 8), y + 10 + ((i * 7 + beat) % 6), 7, 1.5);
  }
}

const round = (c: C, x: number, y: number, w: number, h: number, r: number) => {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
};
/** Zeichnet einen Virus um den Nullpunkt; auch für Vorschaubilder */
export function paintFoe(c: C, k: SweepFoeKind, time: number, look: { boss?: number; dash?: number; cold?: boolean; id?: number } = {}) {
  const R = SWEEP_FOES[k].r;
  const color = k === "boss" ? BOSS_COLORS[look.boss ?? 0] : FOE_COLORS[k];
  const main = look.cold ? "#99e9f2" : color;
  const t = time / 1000 + (look.id ?? 0);
  c.lineCap = "round";
  c.lineJoin = "round";
  c.strokeStyle = "#0b0b12";
  c.lineWidth = 1.5;
  c.fillStyle = main;
  const eyes = (d: number, y: number, s: number) => {
    c.fillStyle = "#fff";
    for (const x of [-d, d]) {
      c.beginPath();
      c.arc(x, y, s, 0, 7);
      c.fill();
    }
    c.fillStyle = "#111";
    for (const x of [-d, d]) {
      c.beginPath();
      c.arc(x, y + s * 0.2, s * 0.5, 0, 7);
      c.fill();
    }
  };
  if (k === "bug") {
    c.strokeStyle = main;
    c.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1;
      const y = (Math.floor(i / 2) - 1) * 5;
      c.beginPath();
      c.moveTo(side * 5, y);
      c.lineTo(side * 11, y + Math.sin(t * 14 + i) * 2.5);
      c.stroke();
    }
    c.beginPath();
    c.ellipse(0, 0, 6.5, 8.5, 0, 0, 7);
    c.fill();
    c.strokeStyle = "#0b0b1299";
    c.beginPath();
    c.moveTo(0, -1);
    c.lineTo(0, 8);
    c.stroke();
    eyes(2.6, -4, 2);
  } else if (k === "spam") {
    round(c, -7, -5, 14, 10, 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(-6, -4);
    c.lineTo(0, 1);
    c.lineTo(6, -4);
    c.stroke();
  } else if (k === "spy") {
    c.beginPath();
    c.moveTo(-12, 0);
    c.quadraticCurveTo(0, -12, 12, 0);
    c.quadraticCurveTo(0, 12, -12, 0);
    c.fill();
    c.stroke();
    c.fillStyle = "#fff";
    c.beginPath();
    c.arc(0, 0, 4.6, 0, 7);
    c.fill();
    c.fillStyle = "#111";
    c.beginPath();
    c.arc(Math.sin(t * 2) * 1.6, 0, 2.3, 0, 7);
    c.fill();
  } else if (k === "ring") {
    round(c, -13, -10, 26, 20, 3);
    c.fillStyle = "#f8f0fc";
    c.fill();
    c.stroke();
    c.fillStyle = main;
    c.fillRect(-12, -9, 24, 6);
    c.strokeStyle = "#fff";
    c.beginPath();
    c.moveTo(6.5, -8);
    c.lineTo(10, -4.5);
    c.moveTo(10, -8);
    c.lineTo(6.5, -4.5);
    c.stroke();
    c.fillStyle = "#c2255c";
    c.font = "bold 10px sans-serif";
    c.textAlign = "center";
    c.fillText("!", 0, 7);
  } else if (k === "worm") {
    for (let i = 3; i >= 0; i--) {
      c.fillStyle = main;
      c.beginPath();
      c.arc((i - 1) * 7, Math.sin(t * 6 + i) * 3, 7 - i * 0.7, 0, 7);
      c.fill();
      c.stroke();
    }
    c.translate(-7, Math.sin(t * 6) * 3);
    eyes(2.4, -2, 1.9);
  } else if (k === "trojan") {
    if (look.dash && look.dash > 14) c.translate(Math.sin(time / 18) * 1.5, 0);
    // Geschenk mit bösem Blick
    round(c, -12, -8, 24, 20, 3);
    c.fill();
    c.stroke();
    c.fillStyle = "#ffe066";
    c.fillRect(-2.5, -8, 5, 20);
    round(c, -14, -12, 28, 6, 2);
    c.fill();
    c.stroke();
    c.strokeStyle = "#ffe066";
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(-4, -15, 3.5, 0, 7);
    c.moveTo(7.5, -15);
    c.arc(4, -15, 3.5, 0, 7);
    c.stroke();
    eyes(6, 1, look.dash ? 3.2 : 2.4);
  } else {
    const kind = look.boss ?? 0;
    const spikes = 6 + kind * 2;
    c.save();
    c.rotate(t * (0.4 + kind * 0.1));
    c.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i * Math.PI) / spikes;
      const q = i % 2 ? R - 5 : R + 6;
      c.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    }
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
    c.fillStyle = "#1a1b26";
    c.beginPath();
    c.arc(0, 0, R - 9, 0, 7);
    c.fill();
    c.strokeStyle = main;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, R - 13, t * 2, t * 2 + 4.4);
    c.stroke();
    eyes(6.5, -3, 4.6);
    // zornige Brauen
    c.strokeStyle = main;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-12, -11);
    c.lineTo(-3, -7.5);
    c.moveTo(12, -11);
    c.lineTo(3, -7.5);
    c.moveTo(-6, 8);
    c.lineTo(-3, 6);
    c.lineTo(0, 8);
    c.lineTo(3, 6);
    c.lineTo(6, 8);
    c.stroke();
  }
}

export interface Spark { x: number; y: number; vx: number; vy: number; born: number; life: number; color: string }
export interface Flash { e: Extract<SweepEvent, { k: "zap" | "blast" }> | { k: "pulse"; x: number; y: number }; born: number }
export interface Fresh { c: number; born: number }

const mix = (a: number, b: number, p: number) => a + (b - a) * p;
/** part = Anteil des laufenden Schritts, damit 30 Schritte pro Sekunde flüssig aussehen */
export function paintRun(c: C, r: SweepRun, part: number, time: number, fx: { sparks: Spark[]; flashes: Flash[]; fresh: Fresh[] }) {
  const theme = themeOf(r.sector);
  const back = 1 - part;
  const x = mix(r.ox, r.x, part);
  const y = mix(r.oy, r.y, part);
  for (const f of fx.fresh) {
    c.globalAlpha = Math.max(0, 1 - (time - f.born) / 500);
    box(c, f.c, theme.glow, 0.5);
  }
  c.globalAlpha = 1;
  // Daten
  for (const p of r.drops) {
    c.save();
    c.translate(p.x, p.y);
    c.rotate(Math.PI / 4 + time / 900);
    c.fillStyle = "#ffe066";
    c.strokeStyle = "#7a4f00";
    c.lineWidth = 1;
    const s = p.on ? 3.2 : 4;
    c.fillRect(-s, -s, 2 * s, 2 * s);
    c.strokeRect(-s, -s, 2 * s, 2 * s);
    c.restore();
  }
  // Arm des Schreibkopfs, von einer Achse außerhalb des Felds
  c.strokeStyle = "#ced4da30";
  c.lineWidth = 9;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(SWEEP_W + 20, SWEEP_H + 20);
  c.lineTo(x, y);
  c.stroke();
  for (const f of r.foes) {
    c.save();
    c.translate(mix(f.ox, f.x, part), mix(f.oy, f.y, part));
    if (f.born > 0) {
      const p = f.born / (f.k === "boss" ? 40 : 22);
      c.globalAlpha = 0.35 + 0.65 * (1 - p);
      c.strokeStyle = FOE_COLORS[f.k];
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, SWEEP_FOES[f.k].r + 16 * p, 0, 7);
      c.stroke();
      c.scale(1 - p * 0.7, 1 - p * 0.7);
    }
    c.save();
    paintFoe(c, f.k, time, { boss: sweepDrive(r.sector) % SWEEP_DRIVES, dash: f.dash, cold: f.cold > 0, id: f.id });
    c.restore();
    if (f.hp < f.max && f.k !== "boss") {
      const w = SWEEP_FOES[f.k].r * 2;
      c.fillStyle = "#000a";
      c.fillRect(-w / 2, -SWEEP_FOES[f.k].r - 7, w, 3);
      c.fillStyle = "#ff8787";
      c.fillRect(-w / 2, -SWEEP_FOES[f.k].r - 7, w * (f.hp / f.max), 3);
    }
    c.restore();
  }
  // Schüsse
  c.lineCap = "round";
  for (const s of r.shots) {
    const sx = mix(s.ox, s.x, part);
    const sy = mix(s.oy, s.y, part);
    c.strokeStyle = s.crit ? "#fff3bf" : r.mods.frost ? "#99e9f2" : theme.glow;
    c.lineWidth = r.mods.heavy ? 6 : 3;
    c.beginPath();
    c.moveTo(sx - s.vx * 0.9, sy - s.vy * 0.9);
    c.lineTo(sx, sy);
    c.stroke();
  }
  for (const b of r.bullets) {
    const bx = b.x - b.vx * back;
    const by = b.y - b.vy * back;
    c.fillStyle = "#fff";
    c.strokeStyle = "#f03e3e";
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(bx, by, 4, 0, 7);
    c.fill();
    c.stroke();
  }
  for (const { e, born } of fx.flashes) {
    const p = (time - born) / 220;
    if (p >= 1) continue;
    c.globalAlpha = 1 - p;
    if (e.k === "zap") {
      c.strokeStyle = "#e5dbff";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(e.x, e.y);
      c.lineTo((e.x + e.tx) / 2 + Math.sin(born + e.x) * 9, (e.y + e.ty) / 2 + Math.cos(born + e.y) * 9);
      c.lineTo(e.tx, e.ty);
    } else {
      const R = e.k === "pulse" ? SWEEP_PULSE_R : e.r;
      c.strokeStyle = e.k === "pulse" ? "#74c0fc" : "#ffc078";
      c.lineWidth = e.k === "pulse" ? 6 : 3;
      c.beginPath();
      c.arc(e.x, e.y, R * (0.35 + 0.65 * p), 0, 7);
    }
    c.stroke();
  }
  c.globalAlpha = 1;
  for (const s of fx.sparks) {
    const age = time - s.born;
    c.globalAlpha = Math.max(0, 1 - age / s.life);
    c.fillStyle = s.color;
    c.fillRect(s.x + (s.vx * age) / 1000 - 1.5, s.y + (s.vy * age) / 1000 - 1.5, 3, 3);
  }
  c.globalAlpha = 1;
  // Satelliten laufen zwischen den Schritten weiter
  if (r.mods.orbit) {
    for (const p of sweepOrbit(r)) {
      c.fillStyle = "#dee2e6";
      c.strokeStyle = theme.glow;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(p.x - r.x + x, p.y - r.y + y, 6, 0, 7);
      c.fill();
      c.stroke();
    }
  }
  // Schreibkopf
  c.save();
  c.translate(x, y);
  if (r.safe > 0 && Math.floor(time / 70) % 2) c.globalAlpha = 0.35;
  c.fillStyle = "#f1f3f5";
  c.strokeStyle = "#0b0b12";
  c.lineWidth = 2;
  c.beginPath();
  c.arc(0, 0, 9, 0, 7);
  c.fill();
  c.stroke();
  c.rotate(Math.atan2(r.ay, r.ax));
  c.fillStyle = theme.glow;
  c.beginPath();
  c.moveTo(15, 0);
  c.lineTo(5, -5);
  c.lineTo(5, 5);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = "#212529";
  c.beginPath();
  c.arc(0, 0, 3.4, 0, 7);
  c.fill();
  c.restore();
  const boss = r.foes.find((f: SweepFoe) => f.k === "boss");
  if (boss) {
    c.fillStyle = "#000b";
    round(c, SWEEP_W / 2 - 152, 8, 304, 12, 6);
    c.fill();
    c.fillStyle = BOSS_COLORS[sweepDrive(r.sector) % SWEEP_DRIVES];
    round(c, SWEEP_W / 2 - 150, 10, Math.max(4, 300 * (boss.hp / boss.max)), 8, 4);
    c.fill();
  }
}
/** Richtung (0–63) von einem Punkt zu einem anderen */
export function directionTo(dx: number, dy: number): number {
  let best = 0;
  let top = -Infinity;
  for (let i = 0; i < SWEEP_DIRS; i++) {
    const v = SWEEP_COS[i] * dx + SWEEP_SIN[i] * dy;
    if (v > top) {
      top = v;
      best = i;
    }
  }
  return best;
}
export const sparkColor = (k: SweepFoeKind, sector: number) => (k === "boss" ? BOSS_COLORS[sweepDrive(sector) % SWEEP_DRIVES] : FOE_COLORS[k]);
