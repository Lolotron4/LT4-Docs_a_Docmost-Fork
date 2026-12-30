// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Sternenwacht": zeichnet Weltraum, Schiffe, Schwarm und Effekte. Alles entsteht im Browser aus Formen.
import {
  STAR_CELL, STAR_FOES, STAR_H, STAR_SHIP_Y, STAR_TWIN, STAR_W, STAR_WALL_COLS, STAR_WALL_Y, starBoss, StarEvent, StarFoe, StarShip, StarWorld, starWallX, unpackStar,
} from "@docmost/editor-ext";
import { SEAT_COLORS } from "../catalog";
import { STAR_BOSS_NAMES, STAR_DROPS } from "./starwatch-names";

type C = CanvasRenderingContext2D;
export interface StarFx { e: StarEvent; at: number }
export interface StarScene {
  back: HTMLCanvasElement;
  fx: StarFx[];
  seat: number | null;
  names?: string[];
  /** ruhigere Darstellung: kein Wackeln, kein Aufblitzen */
  calm: boolean;
  text: { level: string; boss: string; clear: string; breach: string; down: string; caught: string; rush: string; drops: Record<string, string> };
}
const FX_MS: Record<string, number> = { hit: 160, crit: 700, dead: 650, bossdead: 1700, boom: 320, nova: 700, hurt: 700, down: 1100, shield: 420, breach: 1400, twin: 900, twinlost: 700, caught: 1000, drop: 1000, mend: 600, chip: 160, slam: 420, ray: 200 };
const FOE_COLORS: Record<string, [body: string, light: string]> = {
  scout: ["#20c997", "#96f2d7"], spitter: ["#f06595", "#ffdeeb"], weaver: ["#9775fa", "#e5dbff"], shell: ["#748ffc", "#dbe4ff"], splitter: ["#ff922b", "#ffe8cc"], medic: ["#51cf66", "#ebfbee"],
  lancer: ["#ff6b6b", "#ffe3e3"], catcher: ["#fcc419", "#fff3bf"], mite: ["#ffa94d", "#fff4e6"], courier: ["#ced4da", "#f8f9fa"], queen: ["#f06595", "#ffdeeb"], prism: ["#66d9e8", "#e3fafc"], ram: ["#ff6b6b", "#ffe3e3"], core: ["#b197fc", "#f3f0ff"],
};
const SKIES = [["#0b1026", "#1b1440", "#3b1d5a"], ["#071a24", "#0c2f3a", "#125055"], ["#1c0f1f", "#3a1530", "#5c2434"], ["#0c0f1c", "#1a2140", "#27407a"]];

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
/** Vieleck aus x, y, x, y … */
const poly = (c: C, points: number[], fill?: string, stroke?: string, width = 2) => {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.lineJoin = "round";
    c.stroke();
  }
};
/** Kleiner fester Zufall für Sterne und Funken */
const speck = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};
const icons = new Map<string, Path2D>();
function icon(c: C, d: string, x: number, y: number, size: number, color: string) {
  let p = icons.get(d);
  if (!p) icons.set(d, (p = new Path2D(d)));
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 24, size / 24);
  c.strokeStyle = color;
  c.lineWidth = 2.4;
  c.lineCap = c.lineJoin = "round";
  c.stroke(p);
  c.restore();
}

/** Himmel mit Nebel und Planet, wechselt nach jedem Boss */
export function drawSky(depth: number, px: number): HTMLCanvasElement {
  const el = document.createElement("canvas");
  el.width = STAR_W * px;
  el.height = STAR_H * px;
  const c = el.getContext("2d")!;
  c.scale(px, px);
  const zone = Math.floor((depth - 1) / 5);
  const [a, b, glow] = SKIES[zone % SKIES.length];
  const sky = c.createLinearGradient(0, 0, 0, STAR_H);
  sky.addColorStop(0, a);
  sky.addColorStop(1, b);
  c.fillStyle = sky;
  c.fillRect(0, 0, STAR_W, STAR_H);
  for (let i = 0; i < 7; i++) {
    const [x, y, r] = [speck(i + zone * 31) * STAR_W, speck(i * 7 + zone * 17) * STAR_H, 110 + speck(i * 3 + zone) * 170];
    const fog = c.createRadialGradient(x, y, 0, x, y, r);
    fog.addColorStop(0, `${glow}66`);
    fog.addColorStop(1, `${glow}00`);
    disc(c, x, y, r, fog);
  }
  // Planet am Rand
  const [x, y, r] = [zone % 2 ? 90 : STAR_W - 100, 170 + speck(zone * 5) * 160, 50 + speck(zone * 9) * 26];
  const ball = c.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r);
  ball.addColorStop(0, `${glow}`);
  ball.addColorStop(1, a);
  disc(c, x, y, r, ball);
  c.save();
  c.translate(x, y);
  c.rotate(-0.35);
  c.scale(1, 0.28);
  c.globalAlpha = 0.35;
  ring(c, 0, 0, r * 1.55, glow, 9);
  c.restore();
  return el;
}
function stars(c: C, time: number, calm: boolean) {
  for (let i = 0; i < 90; i++) {
    const layer = 1 + (i % 3);
    const y = (speck(i * 3.7) * STAR_H + (calm ? 0 : time * 0.012 * layer)) % STAR_H;
    c.globalAlpha = 0.25 + 0.22 * layer;
    c.fillStyle = "#fff";
    c.fillRect(speck(i * 1.9) * STAR_W, y, layer * 0.7, layer * (calm ? 0.7 : 1));
  }
  c.globalAlpha = 1;
}

// ---------------------------------------------------------------- Schwarm
function wings(c: C, size: number, flap: number, color: string) {
  c.fillStyle = color;
  c.globalAlpha *= 0.75;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * size * 0.3, -size * 0.2);
    c.quadraticCurveTo(s * size * 1.5, -size * (0.9 + flap * 0.35), s * size * 1.35, size * (0.1 - flap * 0.3));
    c.quadraticCurveTo(s * size * 0.9, size * 0.4, s * size * 0.3, size * 0.25);
    c.fill();
  }
  c.globalAlpha /= 0.75;
}
const eye = (c: C, x: number, y: number, r: number) => {
  disc(c, x, y, r, "#fff");
  disc(c, x, y + r * 0.25, r * 0.55, "#15151f");
};
/** Gegner im Ursprung, Blick nach unten */
function creature(c: C, k: string, time: number, id: number, hurt: number, angry = false) {
  const [body, light] = FOE_COLORS[k];
  const z = STAR_FOES[k].size;
  const flap = Math.sin(time / 90 + id);
  const slow = Math.sin(time / 400 + id);
  switch (k) {
    case "scout":
      wings(c, z, flap, light);
      poly(c, [0, z, -z * 0.55, 0, 0, -z * 0.8, z * 0.55, 0], body);
      eye(c, 0, z * 0.15, z * 0.26);
      break;
    case "spitter":
      wings(c, z * 0.85, flap, light);
      disc(c, 0, -z * 0.1, z * 0.68, body);
      poly(c, [-z * 0.28, z * 0.4, z * 0.28, z * 0.4, z * 0.16, z, -z * 0.16, z], light);
      eye(c, -z * 0.27, -z * 0.12, z * 0.2);
      eye(c, z * 0.27, -z * 0.12, z * 0.2);
      break;
    case "weaver":
      c.strokeStyle = light;
      c.lineWidth = 2.2;
      c.beginPath();
      for (const s of [-1, 1]) for (const n of [0, 1, 2]) {
        c.moveTo(s * z * 0.4, (n - 1) * z * 0.35);
        c.quadraticCurveTo(s * z * 1.1, (n - 1.4) * z * 0.6, s * z * (1.05 + flap * 0.1), (n - 0.4) * z * 0.75);
      }
      c.stroke();
      disc(c, 0, -z * 0.25, z * 0.5, body);
      disc(c, 0, z * 0.35, z * 0.42, body);
      eye(c, -z * 0.17, z * 0.42, z * 0.15);
      eye(c, z * 0.17, z * 0.42, z * 0.15);
      break;
    case "shell":
      poly(c, [-z, -z * 0.35, -z * 0.55, -z * 0.95, z * 0.55, -z * 0.95, z, -z * 0.35, z * 0.75, z * 0.8, 0, z, -z * 0.75, z * 0.8], body, light, 2.5);
      c.strokeStyle = "#0005";
      c.beginPath();
      c.moveTo(0, -z * 0.9);
      c.lineTo(0, z * 0.2);
      c.moveTo(-z * 0.8, -z * 0.1);
      c.lineTo(z * 0.8, -z * 0.1);
      c.stroke();
      eye(c, 0, z * 0.42, z * 0.24);
      break;
    case "splitter":
      for (const s of [-1, 1]) {
        disc(c, s * z * 0.42, s * slow * 2, z * 0.56, body);
        eye(c, s * z * 0.42, z * 0.12 + s * slow * 2, z * 0.2);
      }
      c.fillStyle = light;
      c.fillRect(-1.5, -z * 0.6, 3, z * 1.2);
      break;
    case "medic":
      wings(c, z * 0.8, flap * 0.5, light);
      disc(c, 0, 0, z * 0.72, body);
      c.fillStyle = "#fff";
      c.fillRect(-z * 0.13, -z * 0.45, z * 0.26, z * 0.9);
      c.fillRect(-z * 0.45, -z * 0.13, z * 0.9, z * 0.26);
      break;
    case "lancer":
      poly(c, [0, z * 1.15, -z * 0.32, z * 0.1, -z, -z * 0.55, -z * 0.3, -z * 0.8, z * 0.3, -z * 0.8, z, -z * 0.55, z * 0.32, z * 0.1], body, light, 1.6);
      eye(c, 0, -z * 0.2, z * 0.24);
      break;
    case "catcher":
      poly(c, [-z, z * 0.75, -z * 0.95, -z * 0.3, -z * 0.35, -z * 0.85, z * 0.35, -z * 0.85, z * 0.95, -z * 0.3, z, z * 0.75, z * 0.55, z * 0.15, 0, z * 0.45, -z * 0.55, z * 0.15], body, light, 2);
      eye(c, -z * 0.32, -z * 0.25, z * 0.2);
      eye(c, z * 0.32, -z * 0.25, z * 0.2);
      break;
    case "mite":
      wings(c, z * 0.9, flap, light);
      disc(c, 0, 0, z * 0.62, body);
      eye(c, 0, z * 0.1, z * 0.28);
      break;
    case "courier":
      c.fillStyle = "#74c0fc";
      c.beginPath();
      c.ellipse(0, -5, z * 0.55, 9, 0, Math.PI, 0);
      c.fill();
      c.fillStyle = body;
      c.beginPath();
      c.ellipse(0, 0, z * 1.25, 7, 0, 0, 7);
      c.fill();
      for (let i = -2; i <= 2; i++) disc(c, i * 8, 1, 2, (Math.floor(time / 130) + i) % 2 ? "#ffd43b" : "#e8590c");
      break;
    case "queen":
      wings(c, z * 0.95, flap * 0.7, light);
      c.fillStyle = body;
      c.beginPath();
      c.ellipse(0, 0, z * 0.72, z * 0.92, 0, 0, 7);
      c.fill();
      c.strokeStyle = "#0004";
      c.lineWidth = 4;
      for (const y of [-0.45, -0.15, 0.55]) {
        c.beginPath();
        c.moveTo(-z * 0.55, y * z);
        c.quadraticCurveTo(0, y * z + 9, z * 0.55, y * z);
        c.stroke();
      }
      poly(c, [-22, -z * 0.8, -26, -z * 1.2, -11, -z, 0, -z * 1.32, 11, -z, 26, -z * 1.2, 22, -z * 0.8], "#ffd43b");
      eye(c, -14, 10, 9);
      eye(c, 14, 10, 9);
      break;
    case "prism": {
      c.save();
      c.rotate(time / 1900);
      poly(c, [0, -z * 1.15, z, z * 0.58, -z, z * 0.58], `${body}55`, body, 4);
      c.rotate(Math.PI / 3 - time / 950);
      poly(c, [0, -z * 1.15, z, z * 0.58, -z, z * 0.58], `${light}33`, light, 3);
      c.restore();
      disc(c, 0, 0, z * 0.42, "#0b3d49");
      eye(c, 0, 0, z * 0.27);
      break;
    }
    case "ram":
      poly(c, [-z, -z * 0.7, z, -z * 0.7, z * 1.1, z * 0.1, z * 0.62, z * 0.35, z * 0.32, z * 1.05, 0, z * 0.6, -z * 0.32, z * 1.05, -z * 0.62, z * 0.35, -z * 1.1, z * 0.1], body, light, 3);
      poly(c, [-z * 0.75, -z * 0.7, -z * 0.95, -z * 1.15, -z * 0.35, -z * 0.7], light);
      poly(c, [z * 0.75, -z * 0.7, z * 0.95, -z * 1.15, z * 0.35, -z * 0.7], light);
      poly(c, [-24, -14, -5, -3, -22, 6], angry ? "#ffd43b" : "#fff");
      poly(c, [24, -14, 5, -3, 22, 6], angry ? "#ffd43b" : "#fff");
      break;
    case "core": {
      const glow = c.createRadialGradient(0, 0, 5, 0, 0, z);
      glow.addColorStop(0, "#fff");
      glow.addColorStop(0.4, body);
      glow.addColorStop(1, "#3b2a78");
      disc(c, 0, 0, z * (0.86 + slow * 0.03), glow);
      for (let i = 0; i < 6; i++) {
        const a = time / 1300 + (i * Math.PI) / 3;
        c.save();
        c.rotate(a);
        poly(c, [z * 0.95, -9, z * 1.28, 0, z * 0.95, 9], light);
        c.restore();
      }
      eye(c, 0, 0, z * 0.24);
      break;
    }
  }
  if (hurt > 0) {
    c.globalAlpha = hurt * 0.75;
    disc(c, 0, 0, z * 0.95, "#fff");
    c.globalAlpha = 1;
  }
}
function paintFoe(c: C, f: StarFoe, x: number, y: number, time: number, flash: boolean, seat: (i: number) => string) {
  c.save();
  c.translate(x, y);
  if (f.held >= 0) hull(c, 0, STAR_FOES[f.k].size + 15, seat(f.held), 0.8, time, false);
  // Im Flug in Richtung der Bahn gedreht
  if ((f.s === 0 || f.s === 1 || f.s === 3) && f.k !== "courier") c.rotate((f.a / 128) * Math.PI - Math.PI / 2);
  creature(c, f.k, time, f.id, flash ? 1 : 0, f.hp < f.max / 2);
  if (f.frost > 0) {
    c.globalAlpha = 0.45;
    disc(c, 0, 0, STAR_FOES[f.k].size, "#a5d8ff");
    c.globalAlpha = 1;
  }
  c.restore();
  if (f.hp < f.max && !STAR_FOES[f.k].boss && f.max > 30) {
    c.fillStyle = "#0008";
    c.fillRect(x - 12, y - STAR_FOES[f.k].size - 7, 24, 3);
    c.fillStyle = "#69db7c";
    c.fillRect(x - 12, y - STAR_FOES[f.k].size - 7, (24 * Math.max(0, f.hp)) / f.max, 3);
  }
}

// ---------------------------------------------------------------- Schiffe
/** Schiff in der Farbe des Platzes */
export function hull(c: C, x: number, y: number, color: string, scale: number, time: number, flame = true, tilt = 0) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  c.rotate(tilt * 0.12);
  if (flame) {
    const l = 9 + Math.sin(time / 35) * 4;
    poly(c, [-7, 12, -4, 12 + l, -1, 12], "#ffa94d");
    poly(c, [1, 12, 4, 12 + l, 7, 12], "#ffa94d");
  }
  poly(c, [0, -19, 5, -4, 17, 8, 17, 14, 6, 11, -6, 11, -17, 14, -17, 8, -5, -4], color, "#f1f3f5", 1.6);
  poly(c, [0, -11, 3.2, 0, 0, 4, -3.2, 0], "#a5d8ff");
  c.fillStyle = "#f1f3f5";
  c.fillRect(-15.5, 1, 2.4, 8);
  c.fillRect(13.1, 1, 2.4, 8);
  c.restore();
}
function paintShip(c: C, w: StarWorld, s: StarShip, i: number, x: number, time: number, scene: StarScene) {
  if (s.gone || s.down) return;
  const color = SEAT_COLORS[i];
  const y = STAR_SHIP_Y;
  const blink = s.inv > 0 && !scene.calm && w.tick % 6 < 3;
  c.globalAlpha = blink ? 0.35 : s.inv > 0 && scene.calm ? 0.6 : 1;
  const k = unpackStar(s.i);
  const tilt = k.dir === 1 ? -1 : k.dir === 2 ? 1 : 0;
  for (let n = 0; n < (s.up.drone ?? 0); n++) {
    const dx = x + (n ? 1 : -1) * 42 + (s.twin && n ? STAR_TWIN : 0);
    poly(c, [dx, y - 9, dx + 7, y + 6, dx, y + 2, dx - 7, y + 6], color, "#fff", 1.2);
  }
  hull(c, x, y, color, 1, time, true, tilt);
  if (s.twin) hull(c, x + STAR_TWIN, y, color, 1, time, true, tilt);
  c.globalAlpha = 1;
  if (s.guard || (s.up.shield && w.tick >= s.shell)) {
    c.globalAlpha = 0.55;
    ring(c, x, y - 1, 25, s.guard ? "#fff" : "#99e9f2", 2);
    c.globalAlpha = 1;
  }
  if (scene.names && (scene.seat === null || i !== scene.seat || w.tick < 110)) {
    c.font = "600 11px system-ui, sans-serif";
    c.textAlign = "center";
    c.fillStyle = "#fffc";
    c.fillText(scene.names[i].slice(0, 14), x, y + 38);
  }
}

// ---------------------------------------------------------------- Bild
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function paintStar(c: C, w: StarWorld, before: StarWorld, part: number, scene: StarScene) {
  const now = performance.now();
  scene.fx = scene.fx.filter((f) => now - f.at < (FX_MS[f.e[0]] ?? 0));
  c.save();
  const shake = scene.calm ? 0 : Math.max(0, ...scene.fx.map((f) => (["hurt", "breach", "bossdead", "slam", "nova"].includes(f.e[0]) ? 1 - (now - f.at) / FX_MS[f.e[0]] : 0)));
  c.drawImage(scene.back, 0, 0, STAR_W, STAR_H);
  stars(c, now, scene.calm);
  if (shake > 0) c.translate(Math.sin(now / 17) * 5 * shake, Math.cos(now / 13) * 4 * shake);

  // Bodenlinie der Station
  if (w.style === "line") {
    c.strokeStyle = "#ff878755";
    c.lineWidth = 1.5;
    c.setLineDash([6, 8]);
    c.beginPath();
    c.moveTo(0, STAR_SHIP_Y - 30);
    c.lineTo(STAR_W, STAR_SHIP_Y - 30);
    c.stroke();
    c.setLineDash([]);
  }
  c.fillStyle = "#0006";
  c.fillRect(0, STAR_H - 20, STAR_W, 20);
  c.fillStyle = "#4dabf799";
  c.fillRect(0, STAR_H - 20, STAR_W, 1.5);
  w.walls.forEach((cells, i) => cells.forEach((hp, n) => {
    if (!hp) return;
    c.fillStyle = ["", "#5c7cfa", "#748ffc", "#91a7ff", "#bac8ff"][Math.min(4, hp)];
    c.fillRect(starWallX(i) + (n % STAR_WALL_COLS) * STAR_CELL, STAR_WALL_Y + Math.floor(n / STAR_WALL_COLS) * STAR_CELL, STAR_CELL - 0.6, STAR_CELL - 0.6);
  }));

  // Strahlen: erst Warnlinie, dann hell
  for (const r of w.rays) {
    if (w.tick < r.at) {
      const t = 1 - (r.at - w.tick) / 34;
      c.strokeStyle = `rgba(255,107,107,${0.25 + 0.5 * t})`;
      c.lineWidth = 1 + 2 * t;
      c.setLineDash([10, 8]);
      c.beginPath();
      c.moveTo(r.x, r.y);
      c.lineTo(r.x, STAR_H);
      c.stroke();
      c.setLineDash([]);
    } else if (r.w) {
      c.fillStyle = "#ff6b6b88";
      c.fillRect(r.x - r.w, r.y, r.w * 2, STAR_H - r.y);
      c.fillStyle = "#fff";
      c.fillRect(r.x - r.w / 3, r.y, (r.w * 2) / 3, STAR_H - r.y);
    }
  }
  const old = new Map(before.foes.map((f) => [f.id, f]));
  const flash = new Set<string>();
  for (const f of scene.fx) if ((f.e[0] === "hit" || f.e[0] === "crit") && now - f.at < 70) flash.add(`${Math.round(f.e[1] / 40)},${Math.round(f.e[2] / 40)}`);
  for (const f of w.foes) {
    if (f.s === 0 && f.t < 0) continue;
    const b = old.get(f.id);
    // Sprünge vom unteren zum oberen Rand nicht überblenden
    const jump = !b || Math.abs(b.y - f.y) > 60 || Math.abs(b.x - f.x) > 60;
    const [x, y] = jump ? [f.x, f.y] : [mix(b.x, f.x, part), mix(b.y, f.y, part)];
    if (f.s === 4 && f.t > 10 && f.t < 92) {
      const open = Math.min(1, (f.t - 10) / 10, (92 - f.t) / 8);
      const beam = c.createLinearGradient(0, y, 0, STAR_H - 20);
      beam.addColorStop(0, "#ffec99cc");
      beam.addColorStop(1, "#ffec9922");
      poly(c, [x - 8, y + 12, x + 8, y + 12, x + 40 * open, STAR_H - 20, x - 40 * open, STAR_H - 20]);
      c.fillStyle = beam;
      c.fill();
    }
    paintFoe(c, f, x, y, now, flash.has(`${Math.round(f.x / 40)},${Math.round(f.y / 40)}`), (i) => SEAT_COLORS[i]);
  }
  for (const d of w.drops) {
    const { color, icon: path } = STAR_DROPS[d.k];
    const y = d.y + 3 * (part - 1);
    c.fillStyle = "#0b1026";
    c.strokeStyle = color;
    c.lineWidth = 2.5;
    c.beginPath();
    c.roundRect(d.x - 13, y - 13, 26, 26, 9);
    c.fill();
    c.stroke();
    icon(c, path, d.x, y, 16, color);
  }
  c.lineCap = "round";
  for (const b of w.shots) {
    const [x, y] = [b.x + b.vx * (part - 1), b.y + b.vy * (part - 1)];
    if (b.m) {
      disc(c, x - b.vx * 0.6, y - b.vy * 0.6, 3, "#ffa94d99");
      disc(c, x, y, 4, "#fff");
      continue;
    }
    c.strokeStyle = SEAT_COLORS[b.o];
    c.lineWidth = 5;
    c.globalAlpha = 0.6;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x - b.vx * 0.7, y - b.vy * 0.7);
    c.stroke();
    c.globalAlpha = 1;
    c.strokeStyle = "#fff";
    c.lineWidth = 2;
    c.stroke();
  }
  // Schüsse des Schwarms: hell mit dunklem Rand, damit sie sich von allem abheben
  for (const b of w.bads) {
    const [x, y] = [b.x + b.vx * (part - 1), b.y + b.vy * (part - 1)];
    disc(c, x, y, b.r + 2.5, "#c92a2a");
    disc(c, x, y, b.r, "#ffe066");
    disc(c, x, y, b.r * 0.45, "#fff");
  }
  const past = before.ships;
  w.ships.forEach((s, i) => paintShip(c, w, s, i, mix(past[i]?.x ?? s.x, s.x, part), now, scene));
  effects(c, scene, now);
  c.restore();
}
function effects(c: C, scene: StarScene, now: number) {
  const shout = (text: string, x: number, y: number, t: number, color: string, size = 15) => {
    c.globalAlpha = Math.min(1, (1 - t) * 2);
    c.font = `800 ${size}px system-ui, sans-serif`;
    c.textAlign = "center";
    c.lineWidth = 3.5;
    c.strokeStyle = "#0b1026";
    c.lineJoin = "round";
    const at = Math.max(70, Math.min(STAR_W - 70, x));
    c.strokeText(text, at, y - t * 26);
    c.fillStyle = color;
    c.fillText(text, at, y - t * 26);
  };
  for (const { e: [kind, x, y, n = 0, k], at } of scene.fx) {
    const t = (now - at) / FX_MS[kind];
    c.globalAlpha = 1 - t;
    switch (kind) {
      case "hit":
        disc(c, x, y, 2 + 5 * t, "#fff");
        break;
      case "crit":
        shout(`${n}!`, x, y, t, "#ffd43b", 14);
        break;
      case "dead":
      case "bossdead": {
        const boss = kind === "bossdead";
        const [body, light] = FOE_COLORS[k!];
        const r = STAR_FOES[k!].size * (boss ? 4 : 2.4) * Math.sqrt(t);
        ring(c, x, y, r, light, 3 * (1 - t));
        for (let i = 0; i < (boss ? 34 : 9); i++) {
          const a = speck(i + x) * 6.28;
          const d = r * (0.5 + speck(i * 5 + y) * 0.9);
          disc(c, x + Math.cos(a) * d, y + Math.sin(a) * d, (boss ? 7 : 3.4) * (1 - t), i % 2 ? body : light);
        }
        if (n >= 40) shout(`+${n}`, x, y - 8, t, "#fff", boss ? 26 : 13);
        break;
      }
      case "boom":
        ring(c, x, y, n * Math.sqrt(t), "#ffa94d", 4 * (1 - t));
        break;
      case "nova":
        ring(c, x, y, 780 * t, "#e599f7", 16 * (1 - t));
        ring(c, x, y, 700 * t, "#fff", 5 * (1 - t));
        break;
      case "hurt":
      case "down":
      case "twinlost":
        for (let i = 0; i < 14; i++) disc(c, x + Math.cos(i * 0.45) * 60 * t, y + Math.sin(i * 0.45) * 60 * t, 5 * (1 - t), i % 2 ? "#ff8787" : "#ffd43b");
        if (kind === "hurt") shout("−1 ♥", x, y - 26, t, "#ff8787");
        break;
      case "caught":
        shout(scene.text.caught, x, y - 30, t, "#ffe066");
        break;
      case "twin":
        ring(c, x, y, 50 * t, "#ffe066", 4);
        break;
      case "shield":
        ring(c, x, y, 24 + 16 * t, "#99e9f2", 5 * (1 - t));
        break;
      case "breach":
        c.fillStyle = "#ff6b6b";
        c.globalAlpha = 0.3 * (1 - t);
        c.fillRect(0, 0, STAR_W, STAR_H);
        shout(scene.text.breach, STAR_W / 2, STAR_H / 2, t, "#ff8787", 25);
        break;
      case "drop":
        shout(scene.text.drops[k!], x, y - 28, t, STAR_DROPS[k!].color);
        break;
      case "mend":
        shout("+", x, y, t, "#69db7c", 20);
        break;
      case "chip":
        disc(c, x, y, 5 * (1 - t), "#bac8ff");
        break;
      case "slam":
        ring(c, x, y, 130 * t, "#ff6b6b", 8 * (1 - t));
        break;
    }
    c.globalAlpha = 1;
  }
}

/** Anzeige am oberen Rand: Level, Punkte, Leben, Novas */
export function paintStarHud(c: C, w: StarWorld, seat: number | null, scene: StarScene, score: number) {
  const { text } = scene;
  c.textBaseline = "alphabetic";
  c.font = "700 14px system-ui, sans-serif";
  c.textAlign = "right";
  c.fillStyle = "#fffd";
  c.fillText(String(score + w.score), STAR_W - 12, 22);
  const boss = w.foes.find((f) => STAR_FOES[f.k].boss);
  if (boss) {
    c.fillStyle = "#0009";
    c.fillRect(190, 10, STAR_W - 380, 12);
    c.fillStyle = "#ff6b6b";
    c.fillRect(192, 12, ((STAR_W - 384) * Math.max(0, boss.hp)) / boss.max, 8);
    c.font = "700 12px system-ui, sans-serif";
    c.textAlign = "center";
    c.fillStyle = "#fff";
    c.fillText(text.boss, STAR_W / 2, 37);
  }
  if (seat !== null) {
    const s = w.ships[seat];
    c.textAlign = "left";
    c.font = "17px system-ui, sans-serif";
    c.fillStyle = "#ff8787";
    c.fillText("♥".repeat(s.lives), 12, 23);
    const at = 12 + c.measureText("♥".repeat(s.lives)).width;
    c.fillStyle = "#fff4";
    c.fillText("♥".repeat(Math.max(0, s.max - s.lives)), at, 23);
    for (let i = 0; i < s.novas; i++) {
      disc(c, 20 + i * 18, 38, 6, "#da77f2");
      disc(c, 20 + i * 18, 38, 2.5, "#fff");
    }
    if (w.tick < s.rapid) {
      c.fillStyle = "#4dabf7";
      c.fillRect(12, 50, (90 * (s.rapid - w.tick)) / 270, 4);
    }
    if (s.down && !w.over) {
      c.textAlign = "center";
      c.font = "700 18px system-ui, sans-serif";
      c.fillStyle = "#fff";
      c.fillText(text.down, STAR_W / 2, STAR_H - 90);
    }
  }
  const big = (label: string, alpha: number, size = 40) => {
    c.globalAlpha = Math.max(0, Math.min(1, alpha));
    c.font = `800 ${size}px system-ui, sans-serif`;
    c.textAlign = "center";
    c.lineWidth = 6;
    c.strokeStyle = "#0b1026";
    c.lineJoin = "round";
    c.strokeText(label, STAR_W / 2, STAR_H / 2 + 20);
    c.fillStyle = "#fff";
    c.fillText(label, STAR_W / 2, STAR_H / 2 + 20);
    c.globalAlpha = 1;
  };
  if (w.tick < 60) big(starBoss(w.depth) ? text.boss : text.level, (60 - w.tick) / 20);
  else if (w.clear || w.over === 1) big(text.clear, 1);
  else if (w.tick > 2850 && w.tick < 2970) big(text.rush, (2970 - w.tick) / 30, 26);
}
export const starBossName = (depth: number) => STAR_BOSS_NAMES[starBoss(depth) ?? "queen"];
