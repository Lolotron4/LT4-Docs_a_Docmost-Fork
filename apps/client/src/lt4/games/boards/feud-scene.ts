// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Bild von "Ewige Feinde": Landschaft je Zeitalter, Festungen, Einheiten, Geschosse und Spezialangriffe. Die eigene Festung steht
// immer links, auch wenn man auf der rechten Seite spielt.
import { feudAge, FeudEvent, FeudShot, feudSweep, FEUD_ROLES, FEUD_SPECIAL_TIME, FEUD_TOWERS, feudUnit, FEUD_W, FeudWorld } from "@docmost/editor-ext";
import { BASE_DEEP, drawBase, drawTower, drawUnit, fire, SLOTS_AT, UNIT_H } from "./feud-art";

type C = CanvasRenderingContext2D;
/** Rand hinter den Festungen */
export const EDGE = BASE_DEEP + 25;
export const WORLD = FEUD_W + 2 * EDGE;
/** Boden unter den Füßen, in Einheiten */
const SOIL = 62;
const OWN = ["#228be6", "#15aabf", "#7048e8", "#2f9e44"];
const FOE = ["#e03131", "#f76707", "#d6336c", "#a61e4d"];
/** Farbe einer Person: eigene Seite kühl, Gegenseite warm */
export function feudColor(sides: number[], s: number, home: number) {
  const n = sides.slice(0, s).filter((x) => x === sides[s]).length;
  return (sides[s] === home ? OWN : FOE)[n % 4];
}

// --------------------------------------------------------------- Landschaften
interface Land {
  sky: string[];
  far: string;
  mid: string;
  ground: string[];
  path: string;
}
const LANDS: Land[] = [
  { sky: ["#f2b27a", "#f8d9ac", "#fbeccb"], far: "#c08a72", mid: "#8fa35c", ground: ["#9fae5b", "#77843f"], path: "#c9a873" },
  { sky: ["#5fb4e5", "#a9dcf3", "#e6f6fb"], far: "#a9b8c4", mid: "#a8b567", ground: ["#d9c587", "#b39d5f"], path: "#e9d8a6" },
  { sky: ["#7fa3c7", "#b8cfdf", "#e3ebe9"], far: "#7c93a3", mid: "#5b8a55", ground: ["#6fa653", "#4c7a3a"], path: "#b09a72" },
  { sky: ["#e29a6a", "#f0c794", "#f9e7c5"], far: "#a58a86", mid: "#93995a", ground: ["#a3a457", "#75783c"], path: "#c4a477" },
  { sky: ["#8a9097", "#b3b5b0", "#d9d3c2"], far: "#7d8386", mid: "#6a7060", ground: ["#84805f", "#5f5c43"], path: "#8f866c" },
  { sky: ["#1b1440", "#43287a", "#a1509a"], far: "#3a2c6e", mid: "#2a2456", ground: ["#2f4d63", "#1f3445"], path: "#4a6b84" },
];
function hills(c: C, w: number, base: number, high: number, step: number, seed: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, base + 200);
  for (let x = 0; x <= w + step; x += step / 6) c.lineTo(x, base - high * (0.5 + 0.32 * Math.sin(x / step + seed) + 0.18 * Math.sin((x / step) * 2.7 + seed * 3)));
  c.lineTo(w + step, base + 200);
  c.fill();
}
/** Landschaft als Bild, w × h in Einheiten, Boden auf Höhe h - SOIL */
function drawLand(age: number, w: number, h: number, px: number): HTMLCanvasElement {
  const el = document.createElement("canvas");
  el.width = Math.max(1, Math.round(w * px));
  el.height = Math.max(1, Math.round(h * px));
  const c = el.getContext("2d")!;
  c.scale(px, px);
  const land = LANDS[age];
  const g = h - SOIL;
  const sky = c.createLinearGradient(0, 0, 0, g);
  land.sky.forEach((x, i) => sky.addColorStop(i / 2, x));
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  const at = (i: number, n: number) => ((i + 0.5) / n) * w + Math.sin(i * 7.3) * 40;
  const rect = (x: number, y: number, a: number, b: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(x, y, a, b);
  };
  const tri = (color: string, ...p: number[]) => {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    c.fill();
  };
  const ball = (x: number, y: number, r: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  };
  // Sonne oder Mond
  if (age === 5) {
    for (let i = 0; i < 90; i++) rect((i * 7919) % w, ((i * 104729) % 1000) / 1000 * g * 0.7, 2, 2, i % 3 ? "#ffffff88" : "#ffffff");
    ball(w * 0.72, g * 0.24, 46, "#f3d9fa");
    ball(w * 0.72 - 14, g * 0.24 - 8, 9, "#e0b8ec");
    c.strokeStyle = "#e599f7aa";
    c.lineWidth = 5;
    c.beginPath();
    c.ellipse(w * 0.72, g * 0.24, 82, 16, -0.3, 0, Math.PI * 2);
    c.stroke();
  } else {
    ball(w * 0.7, g * 0.28, 70, "#ffffff22");
    ball(w * 0.7, g * 0.28, 42, age === 4 ? "#f1e9cf" : "#fff6d6");
    for (let i = 0; i < 7; i++) for (const [dx, dy, r] of [[0, 0, 22], [24, 5, 17], [-24, 6, 15], [46, 10, 10]]) ball(at(i, 7) + dx, g * (0.12 + 0.05 * ((i * 5) % 6)) + dy, r, "#ffffff55");
  }
  // Ferne
  if (age === 0) {
    tri(land.far, w * 0.32 - 260, g, w * 0.32 - 42, g - 250, w * 0.32 + 42, g - 250, w * 0.32 + 280, g);
    tri("#e8590c", w * 0.32 - 42, g - 250, w * 0.32 + 42, g - 250, w * 0.32 + 16, g - 200, w * 0.32 + 4, g - 222, w * 0.32 - 14, g - 180);
    for (let i = 0; i < 6; i++) ball(w * 0.32 + i * 17, g - 275 - i * 24, 18 + i * 6, "#6b5a5a44");
  }
  hills(c, w, g + 10, 190, 210, age, land.far);
  if (age === 2) for (const x of [w * 0.27, w * 0.62]) {
    for (const [dx, a, b] of [[-46, 26, 120], [-20, 60, 90], [26, 26, 140]]) {
      rect(x + dx, g - 90 - b, a, b + 60, "#66798c");
      tri("#56697b", x + dx - 5, g - 90 - b, x + dx + a / 2, g - 130 - b, x + dx + a + 5, g - 90 - b);
    }
  }
  if (age === 4) for (let i = 0; i < 6; i++) {
    const x = at(i, 6);
    rect(x, g - 200 - (i % 3) * 30, 20, 220, "#666c6f");
    for (let j = 0; j < 5; j++) ball(x + 12 + j * 16, g - 220 - (i % 3) * 30 - j * 15, 12 + j * 5, "#5a5f6233");
    rect(x + 26, g - 120, 90, 120, "#6f7578");
    for (let j = 0; j < 8; j++) rect(x + 34 + (j % 4) * 20, g - 108 + Math.floor(j / 4) * 24, 10, 12, "#8d938f");
  }
  if (age === 5) for (let i = 0; i < 26; i++) {
    const [x, b, a] = [at(i, 26), 130 + ((i * 53) % 190), 36 + ((i * 17) % 30)];
    rect(x, g - b, a, b, i % 2 ? "#241d50" : "#30276a");
    for (let y = g - b + 10; y < g - 40; y += 13) if ((i * 31 + y) % 3 > 1) rect(x + 6, y, a - 12, 3, ["#22d3ee99", "#f783ac99", "#ffe06699"][i % 3]);
  }
  hills(c, w, g + 14, 100, 130, age * 2 + 1, land.mid);
  // Nähe
  for (let i = 0; i < 15; i++) {
    const x = at(i, 15);
    const y = g - 8 - ((i * 37) % 20);
    const s = 0.8 + ((i * 13) % 6) / 10;
    if (age === 0) {
      rect(x - 4 * s, y - 52 * s, 8 * s, 56 * s, "#7a5a35");
      for (const a of [-2.6, -2.1, -1.57, -1, -0.5]) {
        c.strokeStyle = "#5f7d36";
        c.lineWidth = 7 * s;
        c.beginPath();
        c.moveTo(x, y - 52 * s);
        c.quadraticCurveTo(x + Math.cos(a) * 26 * s, y - 72 * s + Math.sin(a) * 14, x + Math.cos(a) * 44 * s, y - 46 * s + Math.sin(a) * 18);
        c.stroke();
      }
    } else if (age === 1) {
      if (i % 5 === 2) {
        for (let j = 0; j < 5; j++) rect(x + j * 20, y - 62, 9, 62, "#f1e8d2");
        rect(x - 6, y - 72, 101, 11, "#e2d6b8");
        tri("#d6c8a4", x - 10, y - 72, x + 44, y - 98, x + 99, y - 72);
      } else tri("#4f7a4a", x - 11 * s, y, x, y - 92 * s, x + 11 * s, y);
    } else if (age === 2) {
      rect(x - 3, y - 14, 6, 18, "#5c4630");
      for (let j = 0; j < 3; j++) tri(j % 2 ? "#3f6b40" : "#35603a", x - (30 - j * 7) * s, y - (10 + j * 20) * s, x, y - (50 + j * 20) * s, x + (30 - j * 7) * s, y - (10 + j * 20) * s);
    } else if (age === 3) {
      if (i % 5 === 1) {
        tri("#d9c6a0", x - 18, y, x - 11, y - 72, x + 11, y - 72, x + 18, y);
        tri("#8a4a3a", x - 14, y - 72, x, y - 90, x + 14, y - 72);
        for (let j = 0; j < 4; j++) {
          c.save();
          c.translate(x, y - 70);
          c.rotate((j * Math.PI) / 2 + 0.5);
          rect(4, -5, 46, 10, "#f4ecd8cc");
          c.restore();
        }
      } else {
        rect(x - 3, y - 22, 6, 26, "#6b4a2b");
        ball(x, y - 38 * s, 22 * s, "#7a8a45");
        ball(x + 13 * s, y - 28 * s, 15 * s, "#6d7d3b");
      }
    } else if (age === 4) {
      if (i % 3 === 0) {
        tri("#565b52", x - 34, y + 4, x - 34, y - 66, x - 14, y - 50, x - 6, y - 74, x + 12, y - 44, x + 30, y - 56, x + 34, y + 4);
        for (const q of [-24, -4, 16]) rect(x + q, y - 34, 10, 14, "#3a3e38");
      } else {
        c.strokeStyle = "#4a4338";
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(x, y + 4);
        c.lineTo(x + 3, y - 48);
        c.moveTo(x + 2, y - 26);
        c.lineTo(x + 18, y - 42);
        c.stroke();
      }
    } else {
      rect(x - 2, y - 58 * s, 4, 60 * s, "#59627c");
      ball(x, y - 62 * s, 8, ["#22d3ee", "#f783ac", "#a3e635"][i % 3]);
      ball(x, y - 62 * s, 17, ["#22d3ee33", "#f783ac33", "#a3e63533"][i % 3]);
    }
  }
  const soil = c.createLinearGradient(0, g - 6, 0, h);
  land.ground.forEach((x, i) => soil.addColorStop(i, x));
  c.fillStyle = soil;
  c.fillRect(0, g - 6, w, SOIL + 6);
  rect(0, g + 3, w, 25, land.path);
  c.globalAlpha = 0.25;
  for (let i = 0; i < 80; i++) rect((i * 6151) % w, g + 6 + ((i * 97) % 48), 8 + (i % 4) * 5, 3, i % 2 ? "#000000" : "#ffffff");
  return el;
}

// ------------------------------------------------------------------- Effekte
export interface Fx {
  ev: FeudEvent;
  at: number;
  /** Beute für die eigene Person */
  gold?: number;
}
export const FX_MS: Partial<Record<FeudEvent["e"], number>> = { die: 900, strike: 480, land: 260, melee: 160, age: 1800, tower: 500, sell: 400 };

function burst(c: C, x: number, y: number, r: number, part: number, colors: string[]) {
  c.globalAlpha = 1 - part;
  colors.forEach((color, i) => {
    c.fillStyle = color;
    c.beginPath();
    for (let j = 0; j < 14; j++) {
      const q = r * (1 - i * 0.3) * (0.35 + part * 0.75) * (j % 2 ? 0.6 : 1);
      c.lineTo(x + Math.cos((j * Math.PI) / 7) * q, y + Math.sin((j * Math.PI) / 7) * q);
    }
    c.fill();
  });
  c.globalAlpha = 1;
}

export interface Scene {
  c: C;
  width: number;
  height: number;
  px: number;
  /** Bildpunkte je Einheit und linker Rand in Einheiten */
  zoom: number;
  cam: number;
  w: FeudWorld;
  before: FeudWorld;
  part: number;
  ms: number;
  /** eigene Seite */
  home: number;
  fx: Fx[];
  selected: number | null;
  /** gezeigte Landschaft und die davor; merkt sich der Aufrufer */
  land: { age: number; old: number; at: number };
}
const cache = new Map<string, HTMLCanvasElement>();

export function paintFeud(s: Scene) {
  const { c, w, before, part, ms, home, zoom } = s;
  const [vw, vh] = [s.width / zoom, s.height / zoom];
  const time = before.tick + (w.tick - before.tick) * part;
  const { sides } = w.set;
  const color = (p: number) => feudColor(sides, p, home);
  /** Ort und Blickrichtung aus Sicht der eigenen Seite */
  const at = (d: number, p: number) => (d === home ? p : FEUD_W - p);
  const dir = (d: number) => (d === home ? 1 : -1);

  // Landschaft des weitesten Zeitalters, neue blenden ein
  const age = Math.max(feudAge(w, 0), feudAge(w, 1));
  const shown = s.land;
  if (shown.age !== age) Object.assign(shown, { age, old: shown.age, at: ms });
  // Beim Schwenken wandert die Ferne langsamer mit
  const wide = vw + Math.max(0, WORLD - vw) * 0.35;
  const land = (a: number) => {
    const key = `${a}-${Math.round(wide)}-${Math.round(vh)}-${s.px * zoom}`;
    let img = cache.get(key);
    if (!img) {
      if (cache.size > 3) cache.clear();
      cache.set(key, (img = drawLand(a, wide, vh, s.px * zoom)));
    }
    return img;
  };
  c.setTransform(s.px * zoom, 0, 0, s.px * zoom, 0, 0);
  const slide = -s.cam * 0.35;
  const fade = shown.old < 0 ? 1 : Math.min(1, (ms - shown.at) / 1500);
  if (fade < 1) c.drawImage(land(shown.old), slide, 0, wide, vh);
  c.globalAlpha = fade;
  c.drawImage(land(age), slide, 0, wide, vh);
  c.globalAlpha = 1;
  c.translate(EDGE - s.cam, vh - SOIL + 12);

  // Festungen
  for (const d of [0, 1]) {
    const side = w.sides[d];
    const mine = d === home;
    const flag = color(sides.indexOf(d));
    const shake = time - side.hurt < 3 ? Math.sin(ms / 18) * 2 : 0;
    c.save();
    c.translate((mine ? 0 : FEUD_W) + shake, 0);
    c.scale(mine ? 1 : -1, 1);
    drawBase(c, feudAge(w, d), side.slots, flag, ms);
    const foe = w.units.find((u) => u.d !== d);
    side.towers.forEach((x, i) => {
      if (!x) return;
      const [tx, ty] = SLOTS_AT[i];
      const goal = foe ? FEUD_W - foe.p : 700;
      c.save();
      c.translate(tx, ty);
      drawTower(c, x.k, Math.atan2(-ty - 45, Math.max(60, goal - tx)), Math.max(0, 1 - (time - x.hit) / 5), color(x.s));
      c.restore();
    });
    if (mine && s.selected !== null) {
      const [tx, ty] = SLOTS_AT[s.selected];
      c.strokeStyle = "#ffffff";
      c.lineWidth = 3;
      c.setLineDash([7, 5]);
      c.strokeRect(tx - 30, ty - 52, 60, 62);
      c.setLineDash([]);
    }
    // Je schwächer die Mauern, desto mehr brennt es
    const left = side.hp / side.max;
    if (left < 0.66) fire(c, -64, -114, ms, 1);
    if (left < 0.4) fire(c, -150, -60, ms + 300, 1.4);
    if (left < 0.2) fire(c, -20, -60, ms + 700, 1.6);
    if (w.over && side.hp <= 0) for (let i = 0; i < 5; i++) fire(c, -170 + i * 38, -20 - (i % 3) * 40, ms + i * 210, 2);
    c.restore();
  }

  // Gefallene kippen um und verblassen
  const body = (k: number, x: number, face: number, y: number, pose: { way: number; hit: number; color: string }, tilt = 0, alpha = 1) => {
    c.save();
    c.translate(x, y);
    c.scale(face, 1);
    c.rotate(tilt);
    c.globalAlpha = alpha;
    drawUnit(c, k, pose);
    c.restore();
  };
  for (const { ev, at: from, gold } of s.fx) {
    const q = (ms - from) / FX_MS[ev.e]!;
    if (ev.e !== "die" || q >= 1) continue;
    const x = at(ev.d, ev.p);
    body(ev.k, x, dir(ev.d), 6, { way: 0, hit: 0, color: "#868e96" }, -Math.min(1, q * 2.4) * 1.45, 1 - q);
    if (gold) label(c, `+${gold}`, x, -88 - q * 34, "#ffe066", 1 - q * q, 20);
  }

  // Einheiten: leicht versetzt, damit eine Schlange nicht wie ein Strich aussieht
  const old = new Map(before.units.map((u) => [u.id, u]));
  const row = (id: number) => ((id * 7) % 4) * 4 - 4;
  const feast = [0, 1].map((d) => w.fx.some((f) => f.d === d && f.a === 2));
  for (const u of [...w.units].sort((a, b) => row(a.id) - row(b.id) || a.id - b.id)) {
    const info = feudUnit(u.k);
    const was = old.get(u.id);
    const p = was ? was.p + (u.p - was.p) * part : u.p;
    const x = at(u.d, p);
    const y = row(u.id);
    if (x < s.cam - EDGE - 90 || x > s.cam - EDGE + vw + 90) continue;
    c.fillStyle = "#0000002e";
    c.beginPath();
    c.ellipse(x, y + 1, info.size * 0.48, 5, 0, 0, Math.PI * 2);
    c.fill();
    if (feast[u.d]) {
      c.fillStyle = "#ffe06655";
      c.beginPath();
      c.ellipse(x, y - 34, info.size * 0.62, 48, 0, 0, Math.PI * 2);
      c.fill();
      label(c, "+", x, y - 60 - ((ms / 14 + u.id * 23) % 50), "#51cf66", 0.9, 24);
    }
    body(u.k, x, dir(u.d), y, { way: p + u.id * 5, hit: Math.max(0, 1 - (time - u.hit) / 5), color: color(u.s) });
    if (u.hp < info.hp) {
      const long = info.size * 0.8;
      const top = y - UNIT_H[u.k % FEUD_ROLES.length] - 12;
      c.fillStyle = "#1f2430cc";
      c.fillRect(x - long / 2 - 1.5, top - 1.5, long + 3, 8);
      c.fillStyle = u.d === home ? "#51cf66" : "#ff6b6b";
      c.fillRect(x - long / 2, top, (long * Math.max(0, u.hp)) / info.hp, 5);
    }
  }
  for (const x of w.shots) paintShot(c, x, Math.max(0, Math.min(1, (time - x.t) / (x.end - x.t))), at, dir);
  for (const f of w.fx) paintSpecial(c, f.a, time - f.t, at, f.d, dir(f.d), ms, vh, color(sides.indexOf(f.d)));

  for (const { ev, at: from } of s.fx) {
    const q = (ms - from) / (FX_MS[ev.e] ?? 1);
    if (q >= 1) continue;
    if (ev.e === "strike") {
      if (ev.a === 1) {
        c.strokeStyle = "#5c4630";
        c.lineWidth = 2;
        c.globalAlpha = 1 - q;
        for (let i = -3; i <= 3; i++) {
          const x = at(ev.d, ev.p) + i * 16;
          c.beginPath();
          c.moveTo(x, 2 + (i % 2) * 5);
          c.lineTo(x - dir(ev.d) * 9, -22 + (i % 2) * 5);
          c.stroke();
        }
        c.globalAlpha = 1;
      } else burst(c, at(ev.d, ev.p), -18, ev.r, q, ["#f76707", "#ffd43b", "#fff9db"]);
    } else if (ev.e === "land") {
      const a = Math.floor((ev.k >= 100 ? (ev.k - 100) / FEUD_TOWERS : ev.k / FEUD_ROLES.length));
      if (ev.splash) burst(c, at(ev.d, ev.p), -12, ev.splash * 0.8, q, a === 5 ? ["#a3e635", "#ecfccb"] : a < 3 ? ["#a89880", "#d8cbb0"] : ["#f76707", "#ffd43b"]);
      else burst(c, at(ev.d, ev.p), -42, 11, q, a === 5 ? ["#a5f3fc"] : a > 2 ? ["#ffd43b"] : ["#e9ecef"]);
    } else if (ev.e === "melee") {
      const x = at(ev.d, ev.p) + dir(ev.d) * (feudUnit(ev.k).size / 2 + 12);
      burst(c, x, -40, ev.k % FEUD_ROLES.length > 2 ? 26 : 12, q, ["#fff3bf"]);
    } else if (ev.e === "age") {
      const x = at(ev.d, 0) - dir(ev.d) * 92;
      c.globalAlpha = (1 - q) * 0.7;
      c.fillStyle = "#ffe066";
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6 + ms / 900;
        c.beginPath();
        c.moveTo(x, -100);
        c.lineTo(x + Math.cos(a) * 260, -100 + Math.sin(a) * 260);
        c.lineTo(x + Math.cos(a + 0.2) * 260, -100 + Math.sin(a + 0.2) * 260);
        c.fill();
      }
      c.globalAlpha = 1;
    } else if (ev.e === "tower" || ev.e === "sell") burst(c, at(ev.d, 0) - dir(ev.d) * 80, -130, 70, q, ["#ffffff"]);
  }
}
function label(c: C, text: string, x: number, y: number, fill: string, alpha: number, size: number) {
  c.globalAlpha = Math.max(0, alpha);
  c.font = `800 ${size}px system-ui, sans-serif`;
  c.textAlign = "center";
  c.lineWidth = 4;
  c.strokeStyle = "#1f2430";
  c.strokeText(text, x, y);
  c.fillStyle = fill;
  c.fillText(text, x, y);
  c.globalAlpha = 1;
}
type At = (d: number, p: number) => number;
function paintShot(c: C, x: FeudShot, q: number, at: At, dir: (d: number) => number) {
  const tower = x.k >= 100;
  const k = tower ? x.k - 100 : x.k;
  const age = Math.floor(k / (tower ? FEUD_TOWERS : FEUD_ROLES.length));
  const kind = tower ? k % FEUD_TOWERS : 0;
  const [sx, sy] = tower ? SLOTS_AT[x.i] : [16, -44];
  const from = at(x.d, x.from) + dir(x.d) * (tower ? sx + 20 : sx);
  const start = tower ? sy - 18 : sy;
  const goal = at(x.d, x.goal);
  const arc = age < 3 || (kind === 2 && age < 5) ? (tower && kind === 2 ? 130 : 40) * (Math.abs(goal - from) / 500) : 0;
  const spot = (n: number): [number, number] => [from + (goal - from) * n, start + (-42 - start) * n - arc * 4 * n * (1 - n)];
  const [px, py] = spot(q);
  const [bx, by] = spot(Math.max(0, q - 0.06));
  const line = (len: number, width: number, color: string) => {
    const far = Math.hypot(px - bx, py - by) || 1;
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(px, py);
    c.lineTo(px - ((px - bx) / far) * len, py - ((py - by) / far) * len);
    c.stroke();
  };
  const dot = (r: number, color: string, rim = "#1f2430") => {
    c.fillStyle = color;
    c.strokeStyle = rim;
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(px, py, r, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  };
  if (age === 5) {
    if (tower && kind < 2) {
      const [ex, ey] = spot(1);
      c.globalAlpha = 1 - q * 0.8;
      for (const [width, color] of [[9, kind ? "#e879f955" : "#22d3ee55"], [3, "#ffffff"]] as const) {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.beginPath();
        c.moveTo(from, start);
        c.lineTo(ex, ey);
        c.stroke();
      }
      c.globalAlpha = 1;
    } else dot(tower ? 11 : 6, "#d9f99d", "#84cc16");
  } else if (kind === 2) dot(age < 3 ? 9 : 7, age < 3 ? "#868e96" : "#2b2f3a");
  else if (age === 0) (kind ? line(38, 3.5, "#8a6238") : dot(5, "#868e96"));
  else if (age < 3) line(kind ? 40 : 24, kind ? 4 : 2.5, "#5c4630");
  else if (tower && kind === 1) dot(6, "#2b2f3a");
  else line(16, 3, "#ffe066");
}
function paintSpecial(c: C, a: number, n: number, at: At, d: number, face: number, ms: number, vh: number, color: string) {
  const sky = -vh + 40;
  if (a === 0) {
    const x = feudSweep(0, n);
    for (let i = 0; i < 5; i++) {
      const p = x - i * 74 - (i % 2) * 14;
      if (p < -60 || p > FEUD_W + 20) continue;
      c.save();
      c.translate(at(d, p), 10 - (i % 3) * 7);
      c.scale(face * 1.15, 1.15);
      drawUnit(c, 3, { way: ms * 0.35 + i * 40, hit: 0, color });
      c.restore();
      burst(c, at(d, p - 62), 0, 26, ((ms / 260 + i * 0.3) % 1), ["#d8c3a0"]);
    }
  } else if (a === 1) {
    c.strokeStyle = "#4a3826";
    c.lineWidth = 2.5;
    c.beginPath();
    for (let i = 0; i < 70; i++) {
      const fall = (ms / 420 + ((i * 37) % 100) / 100) % 1;
      const x = 160 + ((i * 6151) % (FEUD_W - 200)) + fall * 90;
      const y = sky + fall * -sky;
      c.moveTo(at(d, x), y);
      c.lineTo(at(d, x - 11), y - 26);
    }
    c.stroke();
  } else if (a === 3) {
    for (let i = 0; i < 5; i++) {
      const fall = (ms / 600 + i * 0.2) % 1;
      const x = at(d, 260 + ((Math.floor(ms / 600 + i * 0.2) * 397 + i * 283) % (FEUD_W - 400)));
      c.fillStyle = "#2b2f3a";
      c.beginPath();
      c.arc(x, sky * (1 - fall), 8, 0, Math.PI * 2);
      c.fill();
    }
  } else if (a === 4) {
    const p = 120 + ((FEUD_W - 200) * n) / FEUD_SPECIAL_TIME[4] + 90;
    for (const [dx, dy] of [[0, 0], [-120, -46]]) {
      c.save();
      c.translate(at(d, p + dx), Math.max(sky + 70, -330) + dy);
      c.scale(face, 1);
      c.lineWidth = 2;
      c.strokeStyle = "#1f2430";
      for (const [fill, pts] of [["#59604a", [-54, -4, -70, -28, -56, -28, -36, -7]], ["#7b8362", [-60, 0, -40, -9, 40, -9, 62, 0, 40, 7, -44, 7]], ["#59604a", [-14, 2, -36, 20, -18, 20, 22, 2]], ["#a5d8ff", [22, -9, 32, -18, 44, -9]], [color, [-26, -9, -8, -9, -8, 7, -26, 7]]] as [string, number[]][]) {
        c.fillStyle = fill;
        c.beginPath();
        for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
        c.closePath();
        c.fill();
        c.stroke();
      }
      c.restore();
    }
    for (let i = 0; i < 4; i++) {
      const fall = (ms / 500 + i * 0.25) % 1;
      c.fillStyle = "#2b2f3a";
      c.beginPath();
      c.ellipse(at(d, p - 40 - fall * 50), -310 * (1 - fall) - 10, 4, 9, 0, 0, Math.PI * 2);
      c.fill();
    }
  } else if (a === 5) {
    const x = at(d, feudSweep(5, n));
    for (const [width, tint] of [[90, "#e879f944"], [46, "#f0abfcaa"], [16, "#ffffff"]] as const) {
      c.fillStyle = tint;
      const q = width * (0.85 + 0.15 * Math.sin(ms / 40));
      c.fillRect(x - q / 2, sky - 80, q, -sky + 84);
    }
    burst(c, x, 0, 90, (ms / 300) % 1, ["#f0abfc", "#ffffff"]);
  }
}

// -------------------------------------------------------------------- Symbole
const icons = new Map<string, string>();
const icon = (key: string, draw: (c: C) => void) => {
  let url = icons.get(key);
  if (url) return url;
  const el = document.createElement("canvas");
  el.width = el.height = 112;
  const c = el.getContext("2d")!;
  c.translate(56, 104);
  draw(c);
  url = el.toDataURL();
  icons.set(key, url);
  return url;
};
export const unitIcon = (k: number, color: string) =>
  icon(`u${k}${color}`, (c) => {
    const role = k % FEUD_ROLES.length;
    const z = [1.22, 1.22, 1.1, 0.72, 0.52][role];
    c.scale(z, z);
    c.translate(role > 2 ? 0 : -8, 0);
    drawUnit(c, k, { way: 12, hit: 0, color });
  });
export const towerIcon = (k: number, color: string) =>
  icon(`t${k}${color}`, (c) => {
    c.translate(-8, -26);
    c.scale(1.35, 1.35);
    drawTower(c, k, -0.12, 0, color);
  });
