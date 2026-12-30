// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Zeichnungen für "Ewige Feinde": Einheiten, Türme und Festungen aus sechs Zeitaltern. Alles entsteht im Code.
// Der Ursprung liegt am Boden, oben ist negativ, alle blicken nach rechts.
import { FEUD_ROLES, FEUD_TOWERS } from "@docmost/editor-ext";

type C = CanvasRenderingContext2D;
const INK = "#1f2430";
const SKIN = "#e8b48c";

function path(c: C, points: number[], fill?: string, close = true, line = 2, ink = INK) {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c[i ? "lineTo" : "moveTo"](points[i], points[i + 1]);
  if (close) c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (line) {
    c.lineWidth = line;
    c.strokeStyle = ink;
    c.stroke();
  }
}
function oval(c: C, x: number, y: number, rx: number, ry: number, fill: string, line = 2, tilt = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (!line) return;
  c.lineWidth = line;
  c.strokeStyle = INK;
  c.stroke();
}
function box(c: C, x: number, y: number, w: number, h: number, fill: string, r = 2, line = 2) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (!line) return;
  c.lineWidth = line;
  c.strokeStyle = INK;
  c.stroke();
}
/** Linie mit dunklem Rand: Arme, Beine, Schäfte */
function limb(c: C, points: number[], width: number, color: string) {
  c.lineCap = "round";
  c.lineJoin = "round";
  path(c, points, undefined, false, width + 3);
  path(c, points, undefined, false, width, color);
}
function turned(c: C, x: number, y: number, angle: number, draw: () => void) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  draw();
  c.restore();
}
function wheel(c: C, x: number, y: number, r: number, turn: number, color: string, spokes = 6) {
  oval(c, x, y, r, r, color);
  oval(c, x, y, r * 0.7, r * 0.7, "#00000055", 0);
  c.lineWidth = 2.5;
  c.strokeStyle = color;
  c.beginPath();
  for (let i = 0; i < spokes; i++) {
    const a = turn + (i * Math.PI * 2) / spokes;
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
  }
  c.stroke();
  oval(c, x, y, r * 0.22, r * 0.22, color, 1.5);
}

export interface Pose {
  /** Weg in Einheiten, bestimmt die Beinstellung */
  way: number;
  /** 0 = Ruhe, kurz nach einem Angriff 1, dann fallend */
  hit: number;
  color: string;
}

// ------------------------------------------------------------------ Menschen
interface Man {
  legs: string;
  coat: string;
  hat: (c: C, p: Pose) => void;
  /** Waffe in der Hand, nach rechts zeigend */
  arm: (c: C, p: Pose) => void;
  /** wie die Waffe geführt wird */
  use: "swing" | "stab" | "aim" | "throw";
  shield?: (c: C, p: Pose) => void;
  skin?: string;
  over?: (c: C, p: Pose) => void;
}
const helmet = (color: string, brim = 0) => (c: C) => {
  c.beginPath();
  c.arc(0, -61, 9.5, Math.PI, 0);
  c.lineTo(9.5 + brim, -59);
  c.lineTo(-9.5 - brim, -59);
  c.closePath();
  c.fillStyle = color;
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = INK;
  c.stroke();
};
const crest = (c: C, p: Pose) => path(c, [-12, -56, -13, -72, -2, -78, 9, -73, 6, -69, -3, -71, -8, -66], p.color, true, 1.5);
const visor = (color: string) => (c: C, p: Pose) => {
  oval(c, 0, -60, 10, 10.5, "#495469");
  box(c, 0, -63, 11, 6, color, 3, 1);
  path(c, [-9, -66, -2, -74, 2, -70], p.color, true, 1.5);
};
const hair = (color: string) => (c: C) => path(c, [-10, -52, -11, -66, -4, -72, 6, -71, 9, -64, 1, -66, -4, -60, -5, -52], color, true, 1.5);
const blade = (len: number, color = "#dfe5ee", wide = 5) => (c: C) => {
  path(c, [4, -wide / 2, len - 6, -wide / 2, len, 0, len - 6, wide / 2, 4, wide / 2], color, true, 1.5);
  limb(c, [-3, 0, 4, 0], 2.5, "#6b4a2b");
  limb(c, [5, -5, 5, 5], 2, "#c9a227");
};
const pole = (from: number, to: number, tip: (c: C) => void) => (c: C) => {
  limb(c, [from, 0, to, 0], 2.5, "#8a6238");
  c.save();
  c.translate(to, 0);
  tip(c);
  c.restore();
};
const gun = (len: number, wood: string, metal: string) => (c: C, p: Pose) => {
  path(c, [-12, 1, -2, -3, 8, -3, 8, 3, 0, 4, -10, 8], wood, true, 1.5);
  box(c, 6, -3, len, 4.5, metal, 1, 1.5);
  if (p.hit > 0.6) flash(c, len + 8, -1);
};
function flash(c: C, x: number, y: number, r = 9, color = "#ffd43b") {
  path(c, [x, y - 3, x + r * 0.7, y - r * 0.6, x + r * 0.7, y - 2, x + r * 1.6, y, x + r * 0.7, y + 2, x + r * 0.7, y + r * 0.6, x, y + 3], color, true, 0);
}
const disk = (rx: number, ry: number, fill?: string) => (c: C, p: Pose) => {
  oval(c, 13, -38, rx, ry, fill ?? p.color);
  oval(c, 14, -38, rx * 0.35, ry * 0.35, "#f1d48a", 1);
};
const MEN: Record<number, Man> = {
  // Steinzeit
  0: { legs: SKIN, coat: "#a9743f", hat: hair("#5b3718"), use: "swing", arm: (c) => path(c, [-2, -2, 16, -5, 30, -7, 34, 0, 30, 7, 16, 4, -2, 2], "#8a5a2c", true, 2) },
  1: { legs: SKIN, coat: "#c08a4e", hat: hair("#2f2016"), use: "throw", arm: (c, p) => { limb(c, [0, 0, 10, -8, 16, -4], 1.5, "#5b3718"); if (p.hit < 0.4) oval(c, 17, -3, 4, 4, "#9aa0a8", 1.5); } },
  2: { legs: SKIN, coat: "#8d6239", hat: hair("#8a4b1f"), use: "stab", arm: pole(-24, 40, (c) => path(c, [0, -5, 14, 0, 0, 5], "#b9bec6", true, 1.5)) },
  // Antike
  5: { legs: SKIN, coat: "#b9a16a", hat: (c, p) => { crest(c, p); helmet("#d9b44a")(c); }, use: "stab", arm: blade(26), shield: (c, p) => { box(c, 9, -54, 11, 34, p.color, 5); oval(c, 15, -37, 3, 4, "#f1d48a", 1); } },
  6: { legs: SKIN, coat: "#e9dcc0", hat: helmet("#9c6b3c"), use: "aim", arm: (c, p) => bow(c, p) },
  7: { legs: "#d6a37c", coat: "#c8a04a", hat: (c, p) => { crest(c, p); helmet("#b8863b", 1)(c); }, use: "stab", arm: pole(-30, 48, (c) => path(c, [0, -4, 15, 0, 0, 4], "#e8d9a0", true, 1.5)), shield: disk(9, 14) },
  // Mittelalter
  10: { legs: "#6b7280", coat: "#9aa3b2", hat: helmet("#aeb6c4"), use: "swing", arm: blade(34), shield: (c, p) => path(c, [6, -54, 22, -54, 22, -36, 14, -22, 6, -36], p.color) },
  11: { legs: "#5c4630", coat: "#7d8b52", hat: helmet("#8b93a1", 5), use: "aim", arm: (c, p) => { path(c, [-10, -2, 22, -2, 22, 3, -8, 5], "#7a5230", true, 1.5); limb(c, p.hit > 0.3 ? [19, -13, 22, 0, 19, 13] : [13, -11, 22, 0, 13, 11], 2, "#59606e"); } },
  12: { legs: "#575f6d", coat: "#8790a0", hat: helmet("#9aa3b2", 3), use: "stab", arm: pole(-30, 44, (c) => { path(c, [-8, -2, -4, -16, 6, -14, 4, -2], "#d5dbe5", true, 1.5); path(c, [0, -3, 14, 0, 0, 3], "#d5dbe5", true, 1.5); }) },
  // Pulverzeit
  15: { legs: "#e9e2d0", coat: "#4a4f63", hat: (c, p) => tricorn(c, p), use: "stab", arm: (c) => { limb(c, [2, 0, 36, 0], 1, "#e6ebf2"); oval(c, 3, 0, 4, 5, "#c9a227", 1.5); } },
  16: { legs: "#efe9da", coat: "#6a4a3a", hat: (c, p) => tricorn(c, p), use: "aim", arm: gun(32, "#7a4a24", "#8d95a3") },
  17: { legs: "#d8d2c2", coat: "#5a5f49", hat: (c, p) => path(c, [-10, -60, -9, -80, 0, -86, 9, -80, 10, -60], p.color), use: "throw", arm: (c, p) => { if (p.hit > 0.5) return; oval(c, 7, -3, 6, 6, "#2b2f3a", 1.5); limb(c, [10, -8, 14, -13], 1, "#ffa94d"); } },
  // Moderne
  20: { legs: "#5a6147", coat: "#6f7758", hat: helmet("#4d543d", 2), use: "stab", arm: (c) => { gun(18, "#3b4032", "#2d3138")(c, { way: 0, hit: 0, color: "" }); path(c, [24, -2, 36, 0, 24, 2], "#dfe5ee", true, 1); } },
  21: { legs: "#5a6147", coat: "#7b8362", hat: helmet("#4d543d", 2), use: "aim", arm: (c, p) => { gun(30, "#33382c", "#23272e")(c, p); box(c, 2, 3, 9, 9, "#4d543d", 1, 1.5); } },
  22: { legs: "#50573f", coat: "#656d4f", hat: (c, p) => path(c, [-11, -62, -8, -71, 6, -71, 11, -64, 9, -61], p.color), use: "aim", arm: (c, p) => { box(c, -20, -13, 44, 8, "#4b5a3a", 3); path(c, [24, -14, 34, -9, 24, -4], p.hit > 0.4 ? "#00000000" : "#c92a2a", true, p.hit > 0.4 ? 0 : 1.5); if (p.hit > 0.7) flash(c, -22, -9, -10); } },
  // Zukunft
  25: { legs: "#77809a", coat: "#a7b0c9", hat: visor("#66d9e8"), use: "swing", arm: (c) => glow(c, "#22d3ee", [6, 0, 38, 0], 4), skin: "#8d96ad" },
  26: { legs: "#4b546c", coat: "#697490", hat: visor("#ffe066"), use: "aim", arm: (c, p) => { path(c, [-10, -4, 16, -6, 26, -3, 26, 3, 6, 5, -8, 7], "#cfd6e6", true, 1.5); glow(c, "#a3e635", [8, -1, 20, -1], 3); if (p.hit > 0.6) flash(c, 28, 0, 9, "#d9f99d"); }, skin: "#8d96ad" },
  27: { legs: "#3f465c", coat: "#59627c", hat: visor("#f783ac"), use: "stab", arm: (c) => { limb(c, [-26, 0, 34, 0], 3, "#cfd6e6"); glow(c, "#e879f9", [36, 0, 54, 0], 5); }, skin: "#8d96ad" },
};
function bow(c: C, p: Pose) {
  c.lineWidth = 5;
  c.strokeStyle = INK;
  c.beginPath();
  c.arc(-4, 0, 19, -1.25, 1.25);
  c.stroke();
  c.lineWidth = 2.5;
  c.strokeStyle = "#a8703a";
  c.stroke();
  const pull = p.hit > 0.3 ? 2 : -8;
  path(c, [2, -18, pull, 0, 2, 18], undefined, false, 1, "#f1f3f5");
  if (p.hit < 0.4) limb(c, [pull, 0, 20, 0], 1, "#f1d48a");
}
function tricorn(c: C, p: Pose) {
  path(c, [-15, -62, -6, -73, 5, -73, 15, -62, 0, -66], "#2f3340");
  path(c, [-6, -73, -14, -80, -3, -78], p.color, true, 1);
}
function glow(c: C, color: string, line: number[], width: number) {
  c.lineCap = "round";
  c.globalAlpha *= 0.35;
  path(c, line, undefined, false, width * 2.6, color);
  c.globalAlpha /= 0.35;
  path(c, line, undefined, false, width, color);
  path(c, line, undefined, false, width * 0.4, "#ffffff");
}
function man(c: C, k: number, p: Pose) {
  const m = MEN[k];
  const skin = m.skin ?? SKIN;
  const step = Math.sin(p.way / 8) * 9;
  const bob = Math.abs(Math.cos(p.way / 8)) * 2;
  limb(c, [-1, -26, -2 - step * 0.6, -13, -1 - step, -2], 6, m.legs);
  limb(c, [1, -26, 3 + step * 0.6, -13, 1 + step, -2], 6, m.legs);
  c.save();
  c.translate(m.use === "stab" ? p.hit * 5 : 0, -bob);
  // hinterer Arm
  limb(c, [-3, -46, 4, -38, 11, -37], 4.5, m.coat);
  path(c, [-9, -24, -8, -50, 7, -50, 9, -24], m.coat);
  // Schärpe in der Farbe der Person
  path(c, [-8, -36, 8, -40, 8, -33, -8, -29], p.color, true, 0);
  oval(c, 0, -58, 8, 8.5, skin);
  if (!m.skin) oval(c, 5, -58, 1.3, 1.6, INK, 0);
  m.hat(c, p);
  m.shield?.(c, p);
  const [x, y, a] =
    m.use === "swing" ? [9, -40, -1.25 + p.hit * 1.9] : m.use === "stab" ? [8 + p.hit * 12, -38, -0.05] : m.use === "throw" ? [6 + p.hit * 9, -52 + p.hit * 8, -0.9 + p.hit * 1.4] : [12 - (p.hit > 0.6 ? 3 : 0), -43, 0];
  if (m.use === "throw") limb(c, [-4, -46, x, y], 4.5, m.coat);
  turned(c, x, y, a, () => m.arm(c, p));
  if (m.use !== "throw") limb(c, [-4, -46, 1, -38, x, y], 4.5, m.coat);
  oval(c, x, y, 3, 3, skin, 1.5);
  c.restore();
}

// ------------------------------------------------------------ Schwere Einheiten
function rider(c: C, x: number, y: number, coat: string, p: Pose, hat: (c: C, p: Pose) => void, arm: (c: C) => void, angle: number) {
  c.save();
  c.translate(x, y + 26);
  c.scale(0.9, 0.9);
  path(c, [-8, -26, -8, -50, 7, -50, 8, -26], coat);
  path(c, [-8, -36, 8, -40, 8, -33, -8, -29], p.color, true, 0);
  oval(c, 0, -58, 8, 8.5, SKIN);
  oval(c, 5, -58, 1.3, 1.6, INK, 0);
  hat(c, p);
  turned(c, 11, -40, angle, () => arm(c));
  limb(c, [-3, -46, 3, -38, 11, -40], 4.5, coat);
  c.restore();
}
function legs4(c: C, way: number, xs: number[], top: number, width: number, color: string) {
  xs.forEach((x, i) => {
    const s = Math.sin(way / 11 + (i * Math.PI) / 1.5) * 9;
    limb(c, [x, top, x + s * 0.4, top / 2, x + s, -3], width, color);
  });
}
const HEAVY: ((c: C, p: Pose) => void)[] = [
  // Mammut
  (c, p) => {
    const nod = p.hit * 0.35;
    legs4(c, p.way, [-32, 24], -34, 13, "#6b4524");
    path(c, [-50, -34, -52, -64, -34, -86, 0, -92, 28, -84, 36, -56, 30, -30, 8, -22, -30, -22], "#8a5c32");
    path(c, [-44, -30, -36, -18, -28, -29, -18, -16, -10, -28, 0, -15, 8, -27, 18, -17, 24, -30], "#734a27", true, 0);
    legs4(c, p.way + 17, [-22, 32], -32, 13, "#7d5230");
    path(c, [-30, -90, 10, -93, 14, -70, -28, -66], p.color, true, 1.5);
    rider(c, -10, -88, "#a9743f", p, hair("#5b3718"), (x) => pole(-10, 30, (q) => path(q, [0, -4, 12, 0, 0, 4], "#b9bec6", true, 1.5))(x), -0.5 + p.hit * 0.6);
    turned(c, 32, -66, nod, () => {
      oval(c, 8, -4, 21, 23, "#8a5c32");
      oval(c, -4, -2, 8, 14, "#734a27", 2, 0.3);
      limb(c, [24, 0, 32, 14, 30, 32, 36, 38], 8, "#8a5c32");
      c.lineCap = "round";
      path(c, [18, 12, 34, 24, 48, 16, 50, 4], undefined, false, 8);
      path(c, [18, 12, 34, 24, 48, 16, 50, 4], undefined, false, 5, "#f4ecd8");
      oval(c, 17, -7, 2.4, 2.8, INK, 0);
      path(c, [-6, -22, 4, -34, 14, -26, 18, -22], "#5f3d1e", true, 1.5);
    });
  },
  // Streitwagen
  (c, p) => {
    horse(c, 22, p.way, "#7a4a2a", p.color, p.hit);
    limb(c, [-34, -26, 14, -34], 3, "#8a6238");
    rider(c, -30, -36, "#e9dcc0", p, (x, q) => { crest(x, q); helmet("#d9b44a")(x); }, (x) => pole(-16, 52, (q) => path(q, [0, -4, 14, 0, 0, 4], "#e8d9a0", true, 1.5))(x), -0.15 + p.hit * 0.25);
    path(c, [-52, -18, -54, -52, -44, -50, -12, -44, -10, -18], p.color);
    path(c, [-50, -24, -14, -24, -14, -20, -50, -20], "#d9b44a", true, 0);
    wheel(c, -32, -17, 17, p.way / 17, "#b8863b", 8);
  },
  // Ritter
  (c, p) => {
    horse(c, 6, p.way, "#9aa3b2", p.color, p.hit, true);
    rider(c, -4, -56, "#aeb6c4", p, (x, q) => { oval(x, 0, -60, 10, 11, "#c3cad6"); path(x, [2, -62, 11, -62, 11, -59, 2, -59], INK, true, 0); path(x, [-3, -70, -14, -80, -4, -82, 4, -71], q.color, true, 1.5); }, (x) => { path(x, [-22, -3, 62, -1.5, 62, 1.5, -22, 3], "#e9e2d0", true, 1.5); path(x, [2, -6, 9, 0, 2, 6], "#8790a0", true, 1.5); }, 0.02 - (1 - p.hit) * 0.18);
    path(c, [0, -84, 14, -84, 14, -70, 7, -60, 0, -70], p.color);
  },
  // Feldkanone
  (c, p) => {
    const back = p.hit * 9;
    c.save();
    c.translate(-back, 0);
    limb(c, [-52, -6, -4, -30], 8, "#7a5230");
    turned(c, 0, -34, -0.08, () => {
      path(c, [-26, -11, 44, -7, 44, 7, -26, 11], "#c08a3e");
      box(c, 42, -9, 7, 18, "#a87430");
      box(c, -4, -11, 6, 22, "#a87430");
      if (p.hit > 0.65) flash(c, 52, 0, 20);
    });
    wheel(c, 0, -20, 20, p.way / 20, "#8a4a2a", 8);
    c.restore();
    c.save();
    c.translate(-40, 0);
    c.scale(0.92, 0.92);
    man(c, 16, { ...p, hit: 0 });
    c.restore();
    path(c, [-18, -64, -18, -88, 8, -82, -18, -74], p.color, true, 1.5);
  },
  // Panzer
  (c, p) => {
    path(c, [-52, -8, -44, -26, 42, -26, 54, -14, 42, -2, -44, -2], "#3a4030");
    for (let i = 0; i < 6; i++) wheel(c, -38 + i * 15.5, -11, 7.5, p.way / 7, "#7b8362", 4);
    path(c, [-52, -26, -46, -42, 40, -42, 54, -28, 48, -24, -50, -24], "#6f7758");
    turned(c, 14, -52, 0, () => {
      box(c, 4 - p.hit * 8, -4, 50, 7, "#59604a");
      box(c, 50 - p.hit * 8, -6, 9, 11, "#4d543d");
      if (p.hit > 0.65) flash(c, 62, 0, 20);
    });
    path(c, [-28, -42, -22, -62, 12, -62, 24, -50, 22, -42], "#7b8362");
    box(c, -14, -68, 16, 6, "#59604a");
    path(c, [-24, -52, 10, -52, 14, -46, -26, -46], p.color, true, 0);
    limb(c, [-20, -62, -26, -90], 1, "#59604a");
    path(c, [-26, -90, -12, -86, -25, -81], p.color, true, 1);
  },
  // Kampfläufer
  (c, p) => {
    const s = Math.sin(p.way / 13);
    for (const [n, tint] of [[-1, "#59627c"], [1, "#77809a"]] as const) {
      const f = s * n * 16;
      limb(c, [-4, -46, -20 + f * 0.4, -30, f, -6], 9, tint);
      box(c, f - 12, -7, 26, 7, tint);
    }
    c.save();
    c.translate(-p.hit * 4, Math.abs(s) * -3);
    path(c, [-36, -56, -30, -84, 14, -88, 38, -70, 30, -50, -20, -46], "#a7b0c9");
    path(c, [8, -84, 34, -70, 28, -62, 4, -66], "#66d9e8", true, 1.5);
    path(c, [-32, -66, 0, -68, 0, -60, -33, -58], p.color, true, 0);
    for (const y of [-54, -46]) {
      box(c, 8, y, 44, 6, "#59627c");
      if (p.hit > 0.5) flash(c, 54, y + 3, 14, "#a5f3fc");
    }
    box(c, -34, -98, 26, 14, "#697490", 4);
    c.restore();
  },
];
function horse(c: C, x: number, way: number, coat: string, cloth: string, hit: number, armored = false) {
  c.save();
  c.translate(x, 0);
  const dark = armored ? "#6b4a2b" : "#5f3820";
  const skin = armored ? "#8a5a34" : coat;
  legs4(c, way, [-22, 20], -34, 6, dark);
  limb(c, [-32, -48, -42, -40, -40, -22], 4, dark);
  oval(c, -2, -44, 32, 15, skin);
  legs4(c, way + 17, [-16, 26], -32, 6, skin);
  path(c, [14, -50, 32, -78, 42, -78, 38, -56, 28, -38], skin);
  turned(c, 40, -78, 0.35 - hit * 0.2, () => {
    path(c, [-8, -8, 8, -8, 24, 2, 22, 9, 8, 8, -6, 8], armored ? "#aeb6c4" : skin);
    oval(c, 7, -2, 1.8, 1.8, INK, 0);
    path(c, [-6, -8, -3, -16, 1, -8], skin, true, 1.5);
  });
  path(c, [16, -52, 30, -84, 36, -84, 26, -54], dark, true, 1.5);
  path(c, armored ? [-34, -52, 24, -56, 22, -28, 14, -24, 4, -30, -8, -24, -20, -30, -32, -24] : [-16, -59, 8, -59, 10, -42, -14, -42], cloth, true, 1.5);
  c.restore();
}
function giant(c: C, p: Pose) {
  const s = Math.sin(p.way / 18);
  for (const [n, tint] of [[-1, "#3f465c"], [1, "#59627c"]] as const) {
    const f = s * n * 20;
    limb(c, [n * 12, -72, n * 14 + f * 0.6, -38, f + n * 10, -10], 17, tint);
    box(c, f + n * 10 - 18, -13, 40, 13, tint, 4);
  }
  c.save();
  c.translate(p.hit * 5, Math.abs(s) * -4);
  limb(c, [-28, -136, -44, -104, -22, -86], 14, "#59627c");
  path(c, [-34, -72, -44, -146, 34, -150, 42, -112, 28, -70], "#a7b0c9");
  path(c, [-38, -116, 40, -122, 38, -108, -36, -102], p.color, true, 0);
  oval(c, 8, -128, 10, 10, "#22d3ee");
  oval(c, 8, -128, 5, 5, "#ffffff", 0);
  path(c, [-14, -150, -10, -174, 14, -176, 26, -164, 22, -150], "#77809a");
  box(c, 2, -168, 24, 7, "#ff6b6b", 3, 1.5);
  path(c, [-14, -170, -26, -190, -6, -176], p.color, true, 1.5);
  turned(c, 26, -134, -0.5 + p.hit * 1.1, () => {
    limb(c, [0, 0, 26, 18], 16, "#77809a");
    box(c, 22, 8, 40, 24, "#a7b0c9", 5);
    glow(c, "#ff6b6b", [66, 20, 84, 20], 6);
  });
  c.restore();
}
/** Zeichnet eine Einheit mit den Füßen am Ursprung */
export function drawUnit(c: C, k: number, p: Pose) {
  const role = k % FEUD_ROLES.length;
  if (role === 3) HEAVY[Math.floor(k / FEUD_ROLES.length)](c, p);
  else if (role === 4) giant(c, p);
  else man(c, k, p);
}
export const UNIT_H = [80, 80, 86, 112, 196];

// --------------------------------------------------------------------- Türme
const STAND = ["#7d6a52", "#d8c79e", "#8d93a0", "#a87c5a", "#59604a", "#59627c"];
/** aim = Winkel zum Ziel (negativ = nach oben), Ursprung auf der Plattform */
export function drawTower(c: C, k: number, aim: number, hit: number, color: string) {
  const age = Math.floor(k / FEUD_TOWERS);
  const kind = k % FEUD_TOWERS;
  const metal = ["#8a6238", "#a8703a", "#7a5230", "#5c6472", "#3f4636", "#cfd6e6"][age];
  path(c, [-14, 0, -8, -14, 8, -14, 14, 0], STAND[age]);
  path(c, [-10, -4, 10, -4, 12, 0, -12, 0], color, true, 0);
  c.save();
  c.translate(-Math.cos(aim) * hit * 4, -17);
  if (kind === 2 && age < 3) {
    // Wurfarm
    c.rotate(-1.9 + hit * 1.5);
    limb(c, [-10, 0, 30, 0], 4, metal);
    path(c, [28, -7, 36, -4, 36, 4, 28, 7], STAND[age]);
    if (hit < 0.3) oval(c, 32, -5, 6, 6, age === 1 ? "#c9b98f" : "#868e96", 1.5);
    c.restore();
    oval(c, 0, -17, 5, 5, metal);
    return;
  }
  c.rotate(aim);
  if (age === 0) {
    if (kind) pole(-18, 26, (x) => path(x, [0, -5, 13, 0, 0, 5], "#b9bec6", true, 1.5))(c);
    limb(c, [6, -13, 0, 0, 6, 13], 4, metal);
    path(c, [6, -13, hit > 0.3 ? 4 : -10, 0, 6, 13], undefined, false, 1.5, "#f4ecd8");
    if (!kind && hit < 0.4) oval(c, -8, 0, 5, 5, "#868e96", 1.5);
  } else if (age < 3) {
    const big = kind ? 1.4 : 1;
    c.scale(big, big);
    box(c, -14, -3, 32, 6, metal);
    limb(c, [8, -14, 15, 0, 8, 14], 3, age === 1 ? "#b8863b" : "#59606e");
    path(c, [8, -14, hit > 0.3 ? 8 : -8, 0, 8, 14], undefined, false, 1.2, "#f4ecd8");
    if (hit < 0.4) limb(c, [-6, 0, 24, 0], 1, "#f1d48a");
  } else if (age === 3) {
    if (kind === 0) for (const y of [-6, 0, 6]) box(c, -8, y - 2, 34, 4, metal, 1, 1.5);
    else if (kind === 1) { path(c, [-16, -8, 34, -5, 34, 5, -16, 8], metal); box(c, 32, -7, 6, 14, "#444b58"); }
    else path(c, [-12, -11, 18, -9, 18, 9, -12, 11], metal);
    if (hit > 0.6) flash(c, kind === 2 ? 20 : 38, 0, 15);
  } else if (age === 4) {
    box(c, -14, -8, 20, 15, "#59604a", 3);
    if (kind === 0) for (const y of [-4, 3]) box(c, 4, y - 1.5, 28, 3.5, "#23272e", 1, 1.5);
    else box(c, 4, -4, kind === 1 ? 42 : 26, kind === 1 ? 7 : 11, metal);
    if (hit > 0.6) flash(c, kind === 1 ? 48 : 32, 0, 15);
  } else {
    oval(c, -2, 0, 12, 10, "#697490");
    if (kind === 1) for (const y of [-6, 5]) box(c, 4, y - 2, 42, 5, metal, 1, 1.5);
    else box(c, 6, -5, 20, 10, metal, 4);
    const light = ["#22d3ee", "#e879f9", "#a3e635"][kind];
    glow(c, light, kind === 1 ? [10, 0, 42, 0] : [24, 0, 30, 0], 4);
    if (hit > 0.6) flash(c, kind === 1 ? 48 : 32, 0, 15, light);
  }
  c.restore();
}

// ----------------------------------------------------------------- Festungen
/** Plattformen der vier Türme, x = Abstand hinter der Mauer */
export const SLOTS_AT: [number, number][] = [[-30, -118], [-92, -158], [-152, -118], [-92, -226]];
export const BASE_DEEP = 185;
const STONE = [
  ["#8b7a63", "#6f604c"], ["#eadfc4", "#cdbd96"], ["#a1a8b5", "#7f8796"], ["#b98a66", "#946848"], ["#7a8272", "#5b6354"], ["#8b95b3", "#59627c"],
];
function bricks(c: C, x: number, y: number, w: number, h: number, color: string) {
  c.strokeStyle = color;
  c.lineWidth = 1.5;
  c.beginPath();
  for (let r = 0, n = 0; r < h; r += 14, n++) {
    c.moveTo(x, y + r);
    c.lineTo(x + w, y + r);
    for (let q = n % 2 ? 12 : 24; q < w; q += 26) {
      c.moveTo(x + q, y + r);
      c.lineTo(x + q, y + Math.min(h, r + 14));
    }
  }
  c.stroke();
}
function merlons(c: C, x: number, y: number, w: number, color: string) {
  const n = Math.max(2, Math.round(w / 18));
  const each = w / (n * 2 - 1);
  for (let i = 0; i < n; i++) box(c, x + i * each * 2, y - 9, each, 11, color, 0, 1.5);
}
/** Vorderkante der Mauer am Ursprung, Tor nach rechts; slots = freigeschaltete Turmplätze */
export function drawBase(c: C, age: number, slots: number, color: string, ms: number) {
  const [light, dark] = STONE[age];
  // Oberer Turm nur mit dem vierten Platz
  if (slots > 3) {
    box(c, -116, -224, 48, 80, age === 5 ? "#697490" : light);
    if (age > 0 && age < 4) bricks(c, -115, -222, 46, 70, dark);
  }
  if (age === 0) {
    path(c, [-185, 0, -188, -70, -172, -118, -120, -120, -116, -156, -66, -158, -60, -120, -8, -118, 0, -84, 0, 0], light);
    path(c, [-150, -20, -140, -80, -118, -96, -130, -40], dark, true, 0);
    path(c, [-96, -106, -80, -140, -72, -110], dark, true, 0);
    path(c, [-58, 0, -54, -46, -34, -62, -12, -48, -8, 0], "#2b211a");
    for (const x of [-60, -6]) limb(c, [x, 0, x + (x < -30 ? 6 : -6), -58], 6, "#f4ecd8");
    fire(c, -84, 0, ms);
  } else if (age === 1) {
    box(c, -185, -118, 185, 118, light, 0);
    path(c, [-122, -118, -122, -156, -62, -156, -62, -118], light);
    box(c, -190, -14, 190, 14, dark, 0);
    for (let x = -176; x < -66; x += 24) { box(c, x, -98, 11, 84, "#fff8e6", 2, 1.5); box(c, x - 3, -102, 17, 6, "#fff8e6", 1, 1.5); }
    path(c, [-128, -156, -92, -172, -56, -156], color);
    gate(c, "#7a4a24", 1);
  } else if (age === 2 || age === 3) {
    path(c, age === 2 ? [-185, 0, -185, -118, 0, -118, 0, 0] : [-198, 0, -182, -118, -4, -118, 12, 0], light);
    box(c, -122, -156, 60, 40, light, 0);
    bricks(c, -180, -110, 174, 106, dark);
    merlons(c, -185, -118, 185, light);
    if (age === 2) for (const x of [-160, -120, -80]) path(c, [x, -50, x, -74, x + 5, -82, x + 10, -74, x + 10, -50], "#2b2f3a", true, 1.5);
    else for (const x of [-165, -125, -85]) { box(c, x, -72, 20, 16, "#2b2f3a", 1, 1.5); box(c, x + 6, -68, 20, 8, "#5c6472", 1, 1.5); }
    gate(c, "#6b4423", 1);
  } else if (age === 4) {
    path(c, [-198, 0, -178, -104, -164, -118, -16, -118, -2, -104, 6, 0], light);
    box(c, -124, -156, 64, 40, light, 4);
    for (const x of [-170, -120]) { box(c, x, -84, 38, 12, "#1b1f1a", 2); box(c, x, -84, 38, 3, dark, 0, 0); }
    path(c, [-180, -30, -76, -30, -76, -22, -182, -22], "#e8b931", true, 1.5);
    for (let x = -176; x < -84; x += 16) path(c, [x, -30, x + 7, -30, x + 1, -22, x - 6, -22], INK, true, 0);
    gate(c, "#3f4636", 0);
    for (let x = -196; x < -60; x += 22) oval(c, x, -5, 13, 7, "#b5a47a", 1.5);
  } else {
    path(c, [-192, 0, -180, -100, -150, -118, -20, -118, -2, -96, 4, 0], light);
    path(c, [-126, -118, -118, -156, -66, -156, -58, -118], "#a7b0c9");
    path(c, [-176, -90, -70, -98, -70, -86, -178, -78], "#22d3ee", true, 1.5);
    const pulse = 0.55 + 0.45 * Math.sin(ms / 500);
    c.globalAlpha = pulse;
    for (let i = 0; i < 5; i++) box(c, -168 + i * 20, -56, 12, 5, "#a5f3fc", 2, 0);
    c.globalAlpha = 1;
    gate(c, "#3f465c", 0);
    glow(c, "#22d3ee", [-34, -6, -34, -52], 3);
  }
  // Fahne
  const wave = Math.sin(ms / 260) * 4;
  limb(c, [-172, -118, -172, -196], 3, "#6b4a2b");
  path(c, [-172, -196, -150, -192 + wave, -132, -196 - wave, -132, -174 - wave, -150, -170 + wave, -172, -174], color, true, 1.5);
  for (let i = 0; i < slots; i++) {
    const [x, y] = SLOTS_AT[i];
    box(c, x - 26, y, 52, 7, dark);
  }
}
function gate(c: C, wood: string, round: number) {
  c.beginPath();
  c.moveTo(-60, 0);
  c.lineTo(-60, -44);
  if (round) c.arc(-34, -44, 26, Math.PI, 0);
  else c.lineTo(-52, -62), c.lineTo(-16, -62), c.lineTo(-8, -44);
  c.lineTo(-8, 0);
  c.closePath();
  c.fillStyle = wood;
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = INK;
  c.stroke();
  c.lineWidth = 1.5;
  c.beginPath();
  for (const x of [-47, -34, -21]) {
    c.moveTo(x, -2);
    c.lineTo(x, -58);
  }
  c.stroke();
}
export function fire(c: C, x: number, y: number, ms: number, size = 1) {
  for (const [w, h, color] of [[11, 30, "#ff922b"], [7, 20, "#ffd43b"], [3.5, 11, "#fff3bf"]] as const) {
    const sway = Math.sin(ms / 110 + x + w) * 3 * size;
    c.beginPath();
    c.moveTo(x - w * size, y);
    c.quadraticCurveTo(x - w * size, y - h * 0.5 * size, x + sway, y - h * size);
    c.quadraticCurveTo(x + w * size, y - h * 0.5 * size, x + w * size, y);
    c.fillStyle = color;
    c.fill();
  }
}
