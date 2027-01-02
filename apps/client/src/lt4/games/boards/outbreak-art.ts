// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Bilder für "Sperrstunde": die Stadt bei Nacht von oben. Alles ist selbst gezeichnet, 1 Einheit = 1 Feld.
import { Building, bridgeCells, City, cityWalkable, FOLK, GROUND, isZombie, OUTBREAK_RANGE, OutbreakEvent, OutbreakWorld } from "@docmost/editor-ext";
import { SEAT_COLORS } from "../catalog";
import { HOUSE_SIGN } from "./outbreak-names";

type C = CanvasRenderingContext2D;
/** Pixel je Feld im vorgezeichneten Stadtplan */
const S = 20;
const ROOFS = ["#46526a", "#505a70", "#3f4a63", "#5a5468", "#4a5a66", "#574f5e"];
/** feste Zufallszahl je Feld, damit das Bild ruhig bleibt */
const hash = (n: number) => (Math.imul(n ^ 0x9e3779b9, 0x85ebca6b) >>> 8) % 1000;

/** Straßen, Häuser, Wasser und Bäume; nur neu gezeichnet, wenn sich das Gelände ändert */
export function drawCity(city: City): HTMLCanvasElement {
  const el = document.createElement("canvas");
  el.width = city.w * S;
  el.height = city.h * S;
  const c = el.getContext("2d")!;
  c.scale(S, S);
  const { w, h, ground, house, houses } = city;
  const g = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : ground[y * w + x]);
  const COLORS = ["#262c3a", "#343c4e", "#1f3a30", "#46526a", "#12304a", "#5b5148", "#39404a"];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = g(x, y);
    const n = hash(y * w + x);
    c.fillStyle = COLORS[k];
    c.fillRect(x, y, 1.03, 1.03);
    if (k === GROUND.plaza) {
      c.fillStyle = "#ffffff0a";
      c.fillRect(x + 0.04, y + 0.04, 0.44, 0.44);
      c.fillRect(x + 0.52, y + 0.52, 0.44, 0.44);
    } else if (k === GROUND.road) {
      // Mittelstreifen zwischen zwei Fahrspuren
      if (g(x, y + 1) === 0 && g(x, y - 1) > 0 && g(x, y + 2) > 0 && x % 2) {
        c.fillStyle = "#c9b46a55";
        c.fillRect(x + 0.1, y + 0.96, 0.8, 0.08);
      }
      if (g(x + 1, y) === 0 && g(x - 1, y) > 0 && g(x + 2, y) > 0 && y % 2) {
        c.fillStyle = "#c9b46a55";
        c.fillRect(x + 0.96, y + 0.1, 0.08, 0.8);
      }
    } else if (k === GROUND.water) {
      c.strokeStyle = "#5fa8d822";
      c.lineWidth = 0.06;
      if (n < 420) {
        c.beginPath();
        c.arc(x + (n % 10) / 10, y + 0.9, 0.35, 3.5, 5.9);
        c.stroke();
      }
    } else if (k === GROUND.bridge) {
      c.fillStyle = "#00000030";
      for (let i = 0; i < 3; i++) c.fillRect(x + 0.05 + i * 0.33, y, 0.05, 1);
    }
  }
  // Ufer und Brückengeländer
  c.lineWidth = 0.12;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = g(x, y);
    if (k === GROUND.water) continue;
    c.strokeStyle = k === GROUND.bridge ? "#c8a878" : "#6d7a72";
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (g(x + dx, y + dy) === GROUND.water) {
      c.beginPath();
      c.moveTo(x + (dx > 0 ? 1 : 0), y + (dy > 0 ? 1 : 0));
      c.lineTo(x + (dx < 0 ? 0 : 1), y + (dy < 0 ? 0 : 1));
      c.stroke();
    }
  }
  // Bäume und Felsen
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = g(x, y);
    const n = hash(y * w + x + 7);
    if ((k === GROUND.park && n < 230) || k === GROUND.rock) {
      const r = k === GROUND.rock ? 0.5 : 0.3 + (n % 5) * 0.05;
      const [cx, cy] = [x + 0.5, y + 0.5];
      c.fillStyle = "#00000040";
      c.beginPath();
      c.arc(cx + 0.12, cy + 0.14, r, 0, 7);
      c.fill();
      c.fillStyle = k === GROUND.rock ? "#4b525c" : n % 2 ? "#2f5a43" : "#28503c";
      c.beginPath();
      c.arc(cx, cy, r, 0, 7);
      c.fill();
      c.fillStyle = "#ffffff12";
      c.beginPath();
      c.arc(cx - 0.1, cy - 0.12, r * 0.55, 0, 7);
      c.fill();
    }
  }
  // Häuser: Schatten, Dach, Rand
  c.fillStyle = "#0006";
  for (let i = 0; i < house.length; i++) if (house[i] >= 0) c.fillRect((i % w) + 0.22, Math.floor(i / w) + 0.26, 1, 1);
  houses.forEach((b, i) => {
    c.fillStyle = b.use === "home" ? ROOFS[hash(i) % ROOFS.length] : b.use === "hospital" ? "#8b97a8" : b.use === "police" ? "#3f5f94" : b.use === "school" ? "#8a5f4a" : "#6c7a4c";
    for (const at of b.cells) c.fillRect(at % w, Math.floor(at / w), 1.02, 1.02);
    c.strokeStyle = "#ffffff26";
    c.lineWidth = 0.08;
    c.beginPath();
    for (const at of b.cells) {
      const [x, y] = [at % w, Math.floor(at / w)];
      if (house[at - w] !== i) { c.moveTo(x, y + 0.05); c.lineTo(x + 1, y + 0.05); }
      if (x === 0 || house[at - 1] !== i) { c.moveTo(x + 0.05, y); c.lineTo(x + 0.05, y + 1); }
    }
    c.stroke();
    c.strokeStyle = "#0005";
    c.beginPath();
    for (const at of b.cells) {
      const [x, y] = [at % w, Math.floor(at / w)];
      if (house[at + w] !== i) { c.moveTo(x, y + 0.96); c.lineTo(x + 1, y + 0.96); }
      if (x === w - 1 || house[at + 1] !== i) { c.moveTo(x + 0.96, y); c.lineTo(x + 0.96, y + 1); }
    }
    c.stroke();
    // Schornsteine und Lüftungen
    const n = hash(i + 99);
    const top = b.cells[n % b.cells.length];
    c.fillStyle = "#0004";
    c.fillRect((top % w) + 0.3, Math.floor(top / w) + 0.3, 0.45, 0.35);
    c.fillStyle = "#ffffff1c";
    c.fillRect((top % w) + 0.26, Math.floor(top / w) + 0.24, 0.45, 0.35);
  });
  return el;
}

export interface Fx {
  ev: OutbreakEvent;
  at: number;
}
export const FX_MS: Partial<Record<OutbreakEvent["e"], number>> = { shot: 110, bite: 500, turn: 700, die: 2600, cured: 900, boom: 900, mine: 600, cure: 1100, blast: 900, outbreak: 1400, howl: 1600, broken: 1500, lost: 500, lift: 2600 };
export interface Look {
  /** Pixel je Feld und Verschiebung */
  z: number;
  x: number;
  y: number;
}
export interface Ghost {
  cells: number[];
  ok: boolean[];
  /** Kreis um das Feld: Reichweite oder Wirkung */
  range: number;
  color: string;
}

const mid = (w: OutbreakWorld, c: number): [number, number] => [(c % w.city.w) + 0.5, Math.floor(c / w.city.w) + 0.5];
function bar(c: C, x: number, y: number, part: number) {
  c.fillStyle = "#000a";
  c.fillRect(x - 0.45, y, 0.9, 0.14);
  c.fillStyle = part > 0.5 ? "#69db7c" : part > 0.25 ? "#ffd43b" : "#ff6b6b";
  c.fillRect(x - 0.45, y, 0.9 * Math.max(0, part), 0.14);
}
const FULL: Record<string, number> = { wall: 170, gate: 130, wire: 60, tower: 160, lure: 110 };

function structure(c: C, w: OutbreakWorld, b: Building, ms: number, aims: Map<number, number>, many: boolean) {
  const [x, y] = mid(w, b.c);
  c.save();
  c.translate(x, y);
  // Zu mehreren trägt jedes Bauwerk die Farbe der Person
  if (many && b.b !== "mine") {
    c.strokeStyle = SEAT_COLORS[b.s] ?? "#fff";
    c.lineWidth = 0.1;
    c.strokeRect(-0.5, -0.5, 1, 1);
  }
  switch (b.b) {
    case "wall":
      c.fillStyle = "#c2703a";
      c.fillRect(-0.48, -0.42, 0.96, 0.84);
      c.fillStyle = "#f3e3cf";
      for (const i of [-1, 0, 1]) {
        c.beginPath();
        c.moveTo(i * 0.34 - 0.14, 0.42);
        c.lineTo(i * 0.34 + 0.02, 0.42);
        c.lineTo(i * 0.34 + 0.16, -0.42);
        c.lineTo(i * 0.34, -0.42);
        c.fill();
      }
      break;
    case "gate":
      c.fillStyle = "#33506e";
      c.fillRect(-0.48, -0.42, 0.96, 0.84);
      c.fillStyle = "#9be7ff";
      c.fillRect(-0.3, -0.16, 0.6, 0.1);
      c.fillRect(-0.3, 0.08, 0.6, 0.1);
      break;
    case "wire":
      c.strokeStyle = "#c5ccd6";
      c.lineWidth = 0.06;
      for (const i of [-0.25, 0.05, 0.35]) {
        c.beginPath();
        c.ellipse(i, 0, 0.17, 0.32, 0, 0, 7);
        c.stroke();
      }
      break;
    case "mine":
      c.fillStyle = "#1b1f27";
      c.strokeStyle = "#e9ecef";
      c.lineWidth = 0.06;
      c.beginPath();
      c.arc(0, 0, 0.26, 0, 7);
      c.fill();
      c.stroke();
      c.fillStyle = Math.floor(ms / 600) % 2 ? "#ff6b6b" : "#7a2020";
      c.beginPath();
      c.arc(0, 0, 0.09, 0, 7);
      c.fill();
      break;
    case "tower": {
      c.fillStyle = "#5c6b80";
      c.fillRect(-0.44, -0.44, 0.88, 0.88);
      c.fillStyle = b.hot ? "#e8590c" : "#aebccd";
      c.beginPath();
      c.arc(0, 0, 0.32, 0, 7);
      c.fill();
      c.rotate(aims.get(b.id) ?? -0.8);
      c.fillStyle = b.hot ? "#ffc078" : "#e9f1fa";
      c.fillRect(0, -0.14, 0.72, 0.1);
      c.fillRect(0, 0.04, 0.72, 0.1);
      break;
    }
    case "sniper":
      c.fillStyle = "#e9f1fa";
      c.beginPath();
      c.arc(0, 0, 0.34, 0, 7);
      c.fill();
      c.strokeStyle = "#c92a2a";
      c.lineWidth = 0.08;
      c.beginPath();
      c.arc(0, 0, 0.2, 0, 7);
      c.moveTo(-0.34, 0);
      c.lineTo(0.34, 0);
      c.moveTo(0, -0.34);
      c.lineTo(0, 0.34);
      c.stroke();
      break;
    case "evac":
      c.strokeStyle = "#ffe066";
      c.lineWidth = 0.12;
      c.beginPath();
      c.arc(0, 0, 1.15, 0, 7);
      c.stroke();
      c.lineWidth = 0.2;
      c.beginPath();
      c.moveTo(-0.4, -0.55);
      c.lineTo(-0.4, 0.55);
      c.moveTo(0.4, -0.55);
      c.lineTo(0.4, 0.55);
      c.moveTo(-0.4, 0);
      c.lineTo(0.4, 0);
      c.stroke();
      break;
    case "lure": {
      c.fillStyle = "#343a46";
      c.fillRect(-0.42, -0.4, 0.84, 0.8);
      c.fillStyle = "#ff8cc6";
      const beat = 0.18 + 0.06 * Math.sin(ms / 90);
      c.beginPath();
      c.arc(-0.18, 0, beat, 0, 7);
      c.arc(0.2, 0, beat, 0, 7);
      c.fill();
      c.strokeStyle = "#ff8cc655";
      c.lineWidth = 0.08;
      const wave = (ms / 900) % 1;
      c.globalAlpha = 1 - wave;
      c.beginPath();
      c.arc(0, 0, 0.6 + wave * 3, 0, 7);
      c.stroke();
      break;
    }
  }
  c.restore();
  if (FULL[b.b] && b.hp < FULL[b.b]) bar(c, x, y - 0.68, b.hp / FULL[b.b]);
}
function helicopter(c: C, x: number, y: number, ms: number, size: number) {
  c.save();
  c.translate(x, y);
  c.fillStyle = "#0005";
  c.beginPath();
  c.ellipse(0.6, 0.9, 1.1 * size, 0.5 * size, 0, 0, 7);
  c.fill();
  c.scale(size, size);
  c.fillStyle = "#f1f3f5";
  c.beginPath();
  c.ellipse(0, 0, 0.95, 0.5, 0, 0, 7);
  c.fill();
  c.fillRect(-2, -0.1, 1.3, 0.2);
  c.fillRect(-2.1, -0.35, 0.16, 0.7);
  c.fillStyle = "#e03131";
  c.fillRect(-0.12, -0.34, 0.24, 0.68);
  c.fillRect(-0.34, -0.12, 0.68, 0.24);
  c.rotate(ms / 45);
  c.fillStyle = "#ffffff90";
  c.fillRect(-1.7, -0.06, 3.4, 0.12);
  c.fillRect(-0.06, -1.7, 0.12, 3.4);
  c.restore();
}

export interface Scene {
  c: C;
  /** Größe der Leinwand in CSS-Pixeln und Bildpunkte je Pixel */
  width: number;
  height: number;
  px: number;
  look: Look;
  map: HTMLCanvasElement;
  w: OutbreakWorld;
  part: number;
  ms: number;
  fx: Fx[];
  aims: Map<number, number>;
  ghost: Ghost | null;
  /** ausgewählter Trupp */
  pick: number | null;
  seat: number | null;
  many: boolean;
}
export function paintOutbreak(s: Scene) {
  const { c, w, look, part, ms } = s;
  const { w: cw, houses } = w.city;
  c.setTransform(s.px, 0, 0, s.px, 0, 0);
  c.fillStyle = "#0c1018";
  c.fillRect(0, 0, s.width, s.height);
  const k = s.px * look.z;
  c.setTransform(k, 0, 0, k, look.x * s.px, look.y * s.px);
  c.imageSmoothingEnabled = true;
  c.drawImage(s.map, 0, 0, w.city.w, w.city.h);
  c.lineJoin = "round";

  // Fenster: gelb = Menschen drin, rot = Seuche im Haus, dunkel mit Brettern = aufgebrochen
  houses.forEach((b, i) => {
    const people = w.healthyIn[i];
    const ill = w.zombiesIn[i] > 0;
    const [dx, dy] = mid(w, b.door);
    if (w.door[i] <= 0) c.fillStyle = "#c92a2a";
    else c.fillStyle = "#ffe8a3";
    // Tür als Strich an der Hauswand
    const side = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([ox, oy]) => w.city.house[b.door + ox + oy * cw] === i);
    if (side) c.fillRect(dx + side[0] * 0.5 - (side[0] ? 0.09 : 0.3), dy + side[1] * 0.5 - (side[1] ? 0.09 : 0.3), side[0] ? 0.18 : 0.6, side[1] ? 0.18 : 0.6);
    if (people || ill) {
      const lit = Math.max(1, Math.round((b.cells.length * Math.min(1, people / b.room)) / 1.6));
      const glow = ill ? (Math.floor(ms / 400) % 2 ? "#ff5252" : "#a61e1e") : "#ffd772";
      c.fillStyle = glow;
      for (let n = 0; n < lit; n++) {
        const at = b.cells[(n * 5 + i) % b.cells.length];
        c.fillRect((at % cw) + 0.2 + (n % 2) * 0.32, Math.floor(at / cw) + 0.34, 0.24, 0.3);
      }
    }
    if (w.door[i] > 0 && w.door[i] < b.hp * 0.98) bar(c, dx, dy - 0.7, w.door[i] / b.hp);
  });
  c.textAlign = "center";
  c.textBaseline = "middle";
  houses.forEach((b, i) => {
    const sign = HOUSE_SIGN[b.use];
    const x = b.cells.reduce((a, q) => a + (q % cw) + 0.5, 0) / b.cells.length;
    const y = b.cells.reduce((a, q) => a + Math.floor(q / cw) + 0.5, 0) / b.cells.length;
    if (sign) {
      c.font = `${Math.max(1.3, 15 / look.z)}px sans-serif`;
      c.fillText(sign, x, y);
    }
    // Erst nah genug sieht man, wie viele drin sind
    if (look.z >= 17 && w.healthyIn[i]) {
      c.font = "700 0.62px sans-serif";
      c.fillStyle = "#fff";
      c.strokeStyle = "#000c";
      c.lineWidth = 0.14;
      const text = `${w.healthyIn[i]}/${b.room}`;
      c.strokeText(text, x, y + (sign ? 1.1 : 0));
      c.fillText(text, x, y + (sign ? 1.1 : 0));
    }
  });

  for (const b of w.builds) if (b.b === "evac" || b.b === "wire" || b.b === "mine") structure(c, w, b, ms, s.aims, s.many);
  // Blutspuren und Funken unter den Figuren
  for (const { ev, at } of s.fx) {
    if (ev.e !== "die") continue;
    c.globalAlpha = Math.max(0, 1 - (ms - at) / FX_MS.die!) * 0.6;
    c.fillStyle = ev.z ? "#5c940d" : "#862e2e";
    c.beginPath();
    c.arc(ev.x, ev.y, 0.32, 0, 7);
    c.fill();
  }
  c.globalAlpha = 1;
  for (const b of w.builds) if (b.b !== "evac" && b.b !== "wire" && b.b !== "mine") structure(c, w, b, ms, s.aims, s.many);

  // Trupps: Ziel und Auswahl
  for (const q of w.squads) {
    const mine = q.s < 0 || q.s === s.seat || w.set.free;
    if (!mine || s.seat === w.set.horde) continue;
    const [x, y] = mid(w, q.c);
    c.strokeStyle = s.pick === q.id ? "#fff" : "#74c0fc88";
    c.lineWidth = s.pick === q.id ? 0.16 : 0.08;
    c.beginPath();
    c.arc(x, y, 0.8, 0, 7);
    c.stroke();
  }

  // Alle Figuren, nach Aussehen gesammelt gezeichnet
  const big = Math.max(1, 7 / look.z);
  const people = new Path2D();
  const scared = new Path2D();
  const sick = new Path2D();
  const troops = new Path2D();
  const picked = new Path2D();
  const zombies = new Path2D();
  const runners = new Path2D();
  const brutes = new Path2D();
  for (let i = 0; i < w.n; i++) {
    const kind = w.kind[i];
    if (!kind || kind === FOLK.saved || w.inside[i] >= 0) continue;
    const x = w.px[i] + (w.x[i] - w.px[i]) * part;
    const y = w.py[i] + (w.y[i] - w.py[i]) * part;
    const r = 0.19 * big;
    if (isZombie(kind)) {
      // Zombies sind eckig, damit man sie auch ohne Farbe erkennt
      const q = kind === FOLK.brute ? 0.62 * Math.max(1, big * 0.8) : kind === FOLK.runner ? 0.27 * big : 0.29 * big;
      const p = kind === FOLK.brute ? brutes : kind === FOLK.runner ? runners : zombies;
      if (kind === FOLK.runner) {
        p.moveTo(x, y - q * 1.25);
        p.lineTo(x + q, y + q * 0.8);
        p.lineTo(x - q, y + q * 0.8);
      } else {
        const sway = Math.sin(ms / 260 + i) * 0.25;
        const [ux, uy] = [Math.cos(sway) * q, Math.sin(sway) * q];
        p.moveTo(x + ux - uy * 0.9, y + uy + ux * 0.9);
        p.lineTo(x - ux - uy * 0.9, y - uy + ux * 0.9);
        p.lineTo(x - ux + uy * 0.9, y - uy - ux * 0.9);
        p.lineTo(x + ux + uy * 0.9, y + uy - ux * 0.9);
      }
      p.closePath();
      continue;
    }
    const p = kind === FOLK.soldier ? troops : w.fear[i] > 0 ? scared : people;
    p.moveTo(x + r, y);
    p.arc(x, y, r, 0, 7);
    if (w.sick[i]) {
      sick.moveTo(x + r * 1.9, y);
      sick.arc(x, y, r * 1.9, 0, 7);
    }
    if (kind === FOLK.soldier && w.squad[i] === s.pick) {
      picked.moveTo(x + r * 2, y);
      picked.arc(x, y, r * 2, 0, 7);
    }
  }
  const pen = 0.07 * big;
  c.lineWidth = pen;
  c.fillStyle = "#ffe3ad";
  c.fill(people);
  c.fillStyle = "#ffffff";
  c.fill(scared);
  c.strokeStyle = Math.floor(ms / 220) % 2 ? "#ff922b" : "#ffd8a8";
  c.lineWidth = pen * 1.5;
  c.stroke(sick);
  c.lineWidth = pen;
  c.fillStyle = "#4dabf7";
  c.strokeStyle = "#e7f5ff";
  c.fill(troops);
  c.stroke(troops);
  c.strokeStyle = "#fff";
  c.stroke(picked);
  c.strokeStyle = "#0b2a06";
  c.fillStyle = "#74e04a";
  c.fill(zombies);
  c.stroke(zombies);
  c.fillStyle = "#d6f536";
  c.fill(runners);
  c.stroke(runners);
  c.fillStyle = "#37b24d";
  c.strokeStyle = "#ff6b6b";
  c.lineWidth = pen * 1.6;
  c.fill(brutes);
  c.stroke(brutes);

  effects(s);

  // Angekündigte Einschläge und Ausbrüche
  for (const x of w.strikes) {
    const [sx, sy] = mid(w, x.c);
    const left = Math.max(0, x.at - w.t - part);
    if (x.b === "blast") {
      c.fillStyle = Math.floor(ms / 150) % 2 ? "#ff6b6b88" : "#ffd43b66";
      for (const q of bridgeCells(w, x.c)) c.fillRect(q % cw, Math.floor(q / cw), 1, 1);
      continue;
    }
    const r = x.b === "outbreak" ? 1.6 : OUTBREAK_RANGE[x.b];
    c.strokeStyle = x.b === "cure" ? "#66d9e8" : x.b === "bomb" ? "#ff6b6b" : "#a9e34b";
    c.lineWidth = Math.max(0.14, 2 / look.z);
    c.beginPath();
    c.arc(sx, sy, r, 0, 7);
    c.stroke();
    if (x.b === "outbreak") {
      c.beginPath();
      c.arc(sx, sy, r + (1 - ((ms / 900) % 1)) * 3, 0, 7);
      c.globalAlpha = (ms / 900) % 1;
      c.stroke();
      c.globalAlpha = 1;
      c.font = `${Math.max(1.6, 20 / look.z)}px sans-serif`;
      c.fillText("☣️", sx, sy);
      label(c, `${Math.ceil(left / 10)} s`, sx, sy + Math.max(2.4, 26 / look.z), Math.max(0.9, 12 / look.z));
    } else {
      c.beginPath();
      c.arc(sx, sy, r * Math.min(1, left / 25), 0, 7);
      c.stroke();
    }
  }
  for (const h of w.howls) {
    const [hx, hy] = mid(w, h.c);
    c.font = `${Math.max(1.6, 20 / look.z)}px sans-serif`;
    c.fillText("📢", hx, hy);
  }
  if (s.ghost) {
    const { cells, ok, range, color } = s.ghost;
    cells.forEach((q, i) => {
      c.fillStyle = ok[i] ? `${color}99` : "#ff6b6b66";
      c.fillRect((q % cw) + 0.04, Math.floor(q / cw) + 0.04, 0.92, 0.92);
    });
    if (range && cells.length) {
      const [x, y] = mid(w, cells[0]);
      c.strokeStyle = ok[0] ? color : "#ff6b6b";
      c.lineWidth = Math.max(0.1, 1.5 / look.z);
      c.setLineDash([0.5, 0.4]);
      c.beginPath();
      c.arc(x, y, range, 0, 7);
      c.stroke();
      c.setLineDash([]);
    }
  }
}
function label(c: C, text: string, x: number, y: number, size: number) {
  c.font = `700 ${size}px sans-serif`;
  c.lineWidth = size * 0.22;
  c.strokeStyle = "#000c";
  c.fillStyle = "#fff";
  c.strokeText(text, x, y);
  c.fillText(text, x, y);
}
function effects({ c, w, fx, ms, look }: Scene) {
  for (const { ev, at } of fx) {
    const p = Math.min(1, (ms - at) / (FX_MS[ev.e] ?? 1));
    c.globalAlpha = 1 - p;
    if (ev.e === "shot") {
      c.strokeStyle = ev.by === "sniper" ? "#ffffff" : "#ffec99";
      c.lineWidth = ev.by === "sniper" ? 0.12 : 0.07;
      c.beginPath();
      c.moveTo(ev.x, ev.y);
      c.lineTo(ev.tx, ev.ty);
      c.stroke();
    } else if (ev.e === "bite" || ev.e === "turn" || ev.e === "cured") {
      c.strokeStyle = ev.e === "bite" ? "#ff6b6b" : ev.e === "turn" ? "#a9e34b" : "#66d9e8";
      c.lineWidth = 0.14;
      c.beginPath();
      c.arc(ev.x, ev.y, 0.3 + p * 0.9, 0, 7);
      c.stroke();
    } else if (ev.e === "boom" || ev.e === "mine") {
      const [x, y] = mid(w, ev.c);
      const r = ev.e === "boom" ? OUTBREAK_RANGE.bomb : OUTBREAK_RANGE.mine;
      for (const [f, color] of [[1.15, "#e8590c"], [0.8, "#ffa94d"], [0.45, "#fff3bf"]] as const) {
        c.fillStyle = color;
        c.beginPath();
        c.arc(x, y, r * f * Math.min(1, 0.3 + p * 1.6), 0, 7);
        c.fill();
      }
    } else if (ev.e === "blast" || ev.e === "outbreak" || ev.e === "howl" || ev.e === "cure") {
      const [x, y] = mid(w, ev.c);
      c.strokeStyle = ev.e === "cure" ? "#66d9e8" : ev.e === "blast" ? "#ffa94d" : "#a9e34b";
      c.lineWidth = 0.4 * (1 - p) + 0.05;
      c.beginPath();
      c.arc(x, y, (ev.e === "howl" ? OUTBREAK_RANGE.howl : 4.5) * p + 0.2, 0, 7);
      c.stroke();
      if (ev.e === "cure") {
        c.fillStyle = "#66d9e833";
        c.fill();
      }
    } else if (ev.e === "broken") {
      const [x, y] = mid(w, w.city.houses[ev.house].door);
      c.strokeStyle = "#ff6b6b";
      c.lineWidth = 0.25;
      c.beginPath();
      c.arc(x, y, 0.5 + p * 3, 0, 7);
      c.stroke();
    } else if (ev.e === "lift") {
      const [x, y] = mid(w, ev.c);
      c.globalAlpha = Math.min(1, (1 - p) * 3);
      label(c, `+${ev.n}`, x, y - 2 - p * 2, Math.max(1.4, 16 / look.z));
    }
  }
  c.globalAlpha = 1;
  // Der Hubschrauber kommt drei Sekunden vor der Landung angeflogen und zieht danach ab
  for (const b of w.builds) {
    if (b.b !== "evac") continue;
    const [x, y] = mid(w, b.c);
    const come = b.cool - w.t;
    const lifted = fx.find((f) => f.ev.e === "lift" && f.ev.c === b.c);
    if (lifted) {
      const p = (ms - lifted.at) / FX_MS.lift!;
      helicopter(c, x + p * p * 40, y - p * p * 22, ms, 1.2 + p * 0.5);
    } else if (w.rule === 2 && come < 30) helicopter(c, x - (come / 30) ** 2 * 36, y - (come / 30) ** 2 * 18, ms, 1.2 + (come / 30) * 0.5);
  }
}

/** Trupp in der Nähe der Stelle, den diese Person führen darf */
export function squadAt(w: OutbreakWorld, seat: number, x: number, y: number, reach: number): number | null {
  let found: number | null = null;
  let top = reach * reach;
  for (let i = 0; i < w.n; i++) {
    if (w.kind[i] !== FOLK.soldier) continue;
    const q = w.squads.find((z) => z.id === w.squad[i]);
    if (!q || (q.s >= 0 && q.s !== seat && !w.set.free)) continue;
    const d = (w.x[i] - x) ** 2 + (w.y[i] - y) ** 2;
    if (d < top) [top, found] = [d, q.id];
  }
  return found;
}
export const openGround = (w: OutbreakWorld, c: number) => cityWalkable(w.city.ground[c]);
