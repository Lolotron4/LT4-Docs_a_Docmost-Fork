// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Aussehen des Flipper-Tisches. Nur Farben und Hintergrund: Bahnen, Punkte und Physik sind bei allen gleich,
// damit Ergebnisse vergleichbar bleiben. Neues Design: hier eintragen und den Namen übersetzen.
import { PINBALL_H } from "@docmost/editor-ext";

const W = 400;
type C = CanvasRenderingContext2D;
export interface PinballTheme {
  id: string;
  name: string;
  /** Verlauf von oben nach unten */
  sky: [string, string, string];
  wall: string;
  sling: string;
  target: string;
  flipper: string;
  light: string;
  bumpers: [string, string, string];
  /** Farbe der Punktzahl auf den Bumpern */
  ink: string;
  /** Leuchtende Linien */
  neon?: boolean;
  scene: (c: C) => void;
}

/** Feste Pseudozufallszahlen, damit der Hintergrund immer gleich aussieht */
const noise = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const poly = (c: C, fill: string, points: number[]) => {
  c.fillStyle = fill;
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fill();
};
const disc = (c: C, fill: string | CanvasGradient, x: number, y: number, r: number) => {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
};
const glow = (c: C, color: string, x: number, y: number, r: number) => {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "transparent");
  disc(c, g, x, y, r);
};
const curve = (c: C, color: string, width: number, p: number[]) => {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 4) c.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]);
  c.stroke();
};

export const PINBALL_THEMES: PinballTheme[] = [
  {
    id: "polar", name: "Polar station", sky: ["#0b2447", "#19376d", "#0b2447"], wall: "#a5d7e8", sling: "#ff6b6b", target: "#69db7c", flipper: "#ff922b", light: "#ffd43b",
    bumpers: ["#f783ac", "#74c0fc", "#ffa94d"], ink: "#0b2447",
    scene(c) {
      for (let k = 0; k < 3; k++) curve(c, ["#63e6be22", "#74c0fc22", "#b197fc22"][k], 26, [0, 150 + k * 34, 110, 70 + k * 40, 210, 160 + k * 30, 310, 240 + k * 26, 400, 130 + k * 36]);
      poly(c, "#a5d7e822", [20, 520, 90, 380, 130, 440, 200, 330, 270, 450, 310, 390, 352, 470, 352, 520]);
      poly(c, "#ffffff44", [200, 330, 178, 370, 192, 364, 202, 376, 214, 362, 224, 372]);
      poly(c, "#ffffff44", [90, 380, 74, 409, 88, 404, 98, 412, 105, 402]);
      for (let i = 0; i < 60; i++) disc(c, "#ffffff55", noise(i) * W, noise(i + 90) * PINBALL_H, 0.8 + noise(i + 7) * 1.4);
    },
  },
  {
    id: "space", name: "Outer space", sky: ["#0d0221", "#241056", "#080414"], wall: "#c0b3ff", sling: "#ff5db1", target: "#4de8c2", flipper: "#ffd43b", light: "#8ce9ff",
    bumpers: ["#ff9f5a", "#9d7bff", "#54d1f7"], ink: "#160a3a",
    scene(c) {
      glow(c, "#d6336c44", 90, 470, 190);
      glow(c, "#3b5bdb55", 320, 250, 200);
      for (let i = 0; i < 150; i++) disc(c, `rgba(255,255,255,${0.25 + noise(i + 5) * 0.6})`, noise(i) * W, noise(i + 200) * PINBALL_H, 0.5 + noise(i + 40) * 1.3);
      // Ringplanet
      const g = c.createLinearGradient(230, 440, 320, 540);
      g.addColorStop(0, "#ffb86bbb");
      g.addColorStop(1, "#7a2f6fbb");
      disc(c, g, 275, 495, 42);
      c.save();
      c.translate(275, 495);
      c.rotate(-0.35);
      c.strokeStyle = "#ffe3a899";
      c.lineWidth = 6;
      c.beginPath();
      c.ellipse(0, 0, 72, 17, 0, -0.35, Math.PI + 0.35);
      c.stroke();
      c.restore();
      disc(c, "#adb5bd66", 78, 330, 18);
      disc(c, "#868e9666", 72, 326, 4);
      disc(c, "#868e9666", 84, 335, 3);
    },
  },
  {
    id: "jungle", name: "Jungle temple", sky: ["#0f3d2e", "#1f6b45", "#0c2b20"], wall: "#e6c983", sling: "#ff7b54", target: "#ffe066", flipper: "#f08c00", light: "#b2f2bb",
    bumpers: ["#ff8fa3", "#ffd166", "#7bdff2"], ink: "#12382a",
    scene(c) {
      glow(c, "#fff3bf33", 186, 250, 200);
      // Stufentempel
      for (let k = 0; k < 6; k++) poly(c, k % 2 ? "#d9b36b38" : "#b98f4a38", [86 + k * 15, 530 - k * 30, 286 - k * 15, 530 - k * 30, 286 - k * 15, 502 - k * 30, 86 + k * 15, 502 - k * 30]);
      poly(c, "#0b2219aa", [170, 530, 170, 472, 186, 458, 202, 472, 202, 530]);
      // Blätter an den Rändern
      for (let i = 0; i < 26; i++) {
        const left = i % 2 === 0;
        const y = 120 + i * 23;
        const x = left ? 0 : 350;
        const len = 46 + noise(i) * 34;
        const d = left ? 1 : -1;
        c.fillStyle = ["#2f9e4455", "#51cf6633", "#1b7a3b66"][i % 3];
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + d * len * 0.5, y - 30, x + d * len, y + 8);
        c.quadraticCurveTo(x + d * len * 0.4, y + 14, x, y);
        c.fill();
      }
      for (let i = 0; i < 22; i++) disc(c, "#ffec9977", 30 + noise(i) * 310, 90 + noise(i + 60) * 560, 1.6);
    },
  },
  {
    id: "neon", name: "Neon city", sky: ["#12002b", "#3a0a5e", "#0a0118"], wall: "#22e6ff", sling: "#ff2e97", target: "#c6ff3d", flipper: "#ff2e97", light: "#fff14f",
    bumpers: ["#ff4fa8", "#3df5ff", "#c6ff3d"], ink: "#1a0436", neon: true,
    scene(c) {
      // Sonne mit Streifen
      const g = c.createLinearGradient(0, 330, 0, 490);
      g.addColorStop(0, "#ffd31966");
      g.addColorStop(1, "#ff2e9766");
      c.save();
      c.beginPath();
      for (let k = 0; k < 9; k++) c.rect(90, 330 + k * 18, 200, 18 - k * 1.4);
      c.clip();
      disc(c, g, 186, 410, 80);
      c.restore();
      for (let i = 0; i < 12; i++) {
        const x = 18 + i * 28;
        const h = 40 + noise(i + 3) * 90;
        poly(c, "#170530cc", [x, 490, x, 490 - h, x + 25, 490 - h, x + 25, 490]);
        for (let k = 0; k < Math.floor(h / 14) * 2; k++) if (noise(i * 31 + k) > 0.45) poly(c, noise(k + i) > 0.5 ? "#ffe06699" : "#3df5ff88", [0, 0, 5, 0, 5, 6, 0, 6].map((v, j) => v + (j % 2 ? 496 - h + Math.floor(k / 2) * 14 : x + 5 + (k % 2) * 11)));
      }
      c.strokeStyle = "#ff2e9755";
      c.lineWidth = 1.2;
      c.beginPath();
      for (let k = -9; k <= 9; k++) {
        c.moveTo(186 + k * 10, 490);
        c.lineTo(186 + k * 62, 700);
      }
      for (let k = 0; k < 9; k++) {
        c.moveTo(0, 490 + k * k * 3.2);
        c.lineTo(W, 490 + k * k * 3.2);
      }
      c.stroke();
    },
  },
  {
    id: "volcano", name: "Volcano", sky: ["#2b0a0a", "#5c1a10", "#1a0505"], wall: "#ffc078", sling: "#ffd43b", target: "#66d9e8", flipper: "#f8f9fa", light: "#ffe066",
    bumpers: ["#ff6b3d", "#ffd43b", "#ff8fab"], ink: "#3b0d08",
    scene(c) {
      glow(c, "#ff6b1a77", 186, 345, 170);
      poly(c, "#1a0808bb", [10, 560, 140, 350, 160, 362, 186, 354, 212, 364, 232, 350, 360, 560]);
      curve(c, "#ff7b00cc", 9, [178, 358, 168, 410, 184, 450, 200, 500, 170, 560]);
      curve(c, "#ffd43bcc", 3, [178, 358, 168, 410, 184, 450, 200, 500, 170, 560]);
      curve(c, "#ff7b0099", 6, [204, 360, 226, 420, 240, 470, 246, 510, 280, 556]);
      for (let i = 0; i < 55; i++) disc(c, ["#ffd43b99", "#ff922b99", "#ff6b6b88"][i % 3], 186 + (noise(i) - 0.5) * (90 + noise(i + 50) * 260), 350 - noise(i + 50) * 260, 0.9 + noise(i + 9) * 1.9);
      poly(c, "#ff7b0033", [0, 700, 0, 640, 60, 628, 130, 645, 210, 630, 290, 646, 400, 632, 400, 700]);
    },
  },
  {
    id: "ocean", name: "Deep sea", sky: ["#0b7285", "#0b4f6c", "#04202e"], wall: "#99e9f2", sling: "#ff8787", target: "#ffd43b", flipper: "#ff922b", light: "#96f2d7",
    bumpers: ["#ffa8a8", "#ffe066", "#b2f2bb"], ink: "#083344",
    scene(c) {
      for (let k = 0; k < 5; k++) poly(c, "#ffffff0f", [40 + k * 70, 0, 80 + k * 70, 0, 30 + k * 82, 520, -40 + k * 82, 520]);
      // Korallen und Seegras
      for (let i = 0; i < 9; i++) {
        const x = 26 + i * 40;
        curve(c, ["#ff878766", "#38d9a966", "#f783ac66"][i % 3], 7, [x, 700, x - 16, 640, x + 4, 600 - noise(i) * 50, x + 20, 560 - noise(i) * 50, x + 2, 530 - noise(i) * 50]);
      }
      // Fische
      for (const [x, y, s, col] of [[90, 330, 1, "#ffa94d99"], [262, 470, -1.3, "#ffd43b99"], [120, 500, 0.8, "#74c0fc99"], [286, 340, -0.8, "#ff878799"]] as const) {
        c.fillStyle = col;
        c.beginPath();
        c.ellipse(x, y, 17 * Math.abs(s), 9 * Math.abs(s), 0, 0, 7);
        c.fill();
        poly(c, col, [x - 14 * s, y, x - 27 * s, y - 9 * Math.abs(s), x - 27 * s, y + 9 * Math.abs(s)]);
        disc(c, "#083344", x + 9 * s, y - 2, 1.8);
      }
      c.lineWidth = 1.2;
      c.strokeStyle = "#ffffff66";
      for (let i = 0; i < 34; i++) {
        c.beginPath();
        c.arc(noise(i) * W, noise(i + 70) * PINBALL_H, 2 + noise(i + 20) * 5, 0, 7);
        c.stroke();
      }
    },
  },
];

/** Hintergrund einmal malen, im Spiel wird er nur noch kopiert */
export function themeBackdrop(theme: PinballTheme, scale: number) {
  const el = document.createElement("canvas");
  el.width = W * scale;
  el.height = PINBALL_H * scale;
  const c = el.getContext("2d")!;
  c.scale(scale, scale);
  const bg = c.createLinearGradient(0, 0, 0, PINBALL_H);
  theme.sky.forEach((x, i) => bg.addColorStop(i / 2, x));
  c.fillStyle = bg;
  c.fillRect(0, 0, W, PINBALL_H);
  c.lineCap = "round";
  theme.scene(c);
  return el;
}
