// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Bilder für "Schrott & Schulden": Schrottplatz, Geräte, Werkzeuge und Effekte, alles selbst gezeichnet.
import { SCRAP_H, SCRAP_HZ, SCRAP_KINDS, SCRAP_MAX_TICKS, SCRAP_TOOLS, SCRAP_W, ScrapFx, ScrapWorld } from "@docmost/editor-ext";

type C = CanvasRenderingContext2D;
export const FX_MS = 900;
export interface Fx extends ScrapFx {
  at: number;
  seed: number;
}

const box = (c: C, x: number, y: number, w: number, h: number, r: number, fill: string, line?: string) => {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (line) {
    c.strokeStyle = line;
    c.stroke();
  }
};
const dot = (c: C, x: number, y: number, r: number, fill: string) => {
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fillStyle = fill;
  c.fill();
};
const line = (c: C, color: string, width: number, ...p: number[]) => {
  c.beginPath();
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
};
const label = (c: C, s: string, x: number, y: number, size: number, fill: string) => {
  c.font = `800 ${size}px system-ui, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = fill;
  c.fillText(s, x, y);
};
const DARK = "#1b2027";

/** Zeichnet ein Gerät um den Nullpunkt; Kantenlänge etwa 80 */
const DEVICES: Record<string, (c: C) => void> = {
  toaster(c) {
    box(c, -17, -36, 14, 22, 4, "#d9a066", "#7a4b22");
    box(c, 4, -36, 14, 22, 4, "#d9a066", "#7a4b22");
    box(c, -36, -22, 72, 48, 14, "#c3ccd6", DARK);
    box(c, -30, -16, 60, 7, 3, "#eef2f6");
    line(c, DARK, 3, 20, -6, 20, 14);
    box(c, 14, 0, 12, 6, 2, "#e8590c");
    box(c, -28, 26, 10, 6, 2, DARK);
    box(c, 18, 26, 10, 6, 2, DARK);
  },
  radio(c) {
    line(c, "#adb5bd", 3, 18, -22, 34, -40);
    box(c, -38, -22, 76, 46, 7, "#a5542d", DARK);
    dot(c, -16, 2, 16, "#4a2412");
    dot(c, -16, 2, 9, "#7a3e20");
    box(c, 6, -14, 26, 11, 2, "#ffe8a3");
    line(c, "#e03131", 2, 16, -14, 16, -3);
    dot(c, 12, 11, 5, "#f1d9b5");
    dot(c, 27, 11, 5, "#f1d9b5");
  },
  monitor(c) {
    box(c, -18, 26, 36, 8, 3, "#a99f8a", DARK);
    box(c, -40, -34, 80, 62, 8, "#d8cfb9", DARK);
    box(c, -32, -27, 64, 44, 10, "#12323a", DARK);
    label(c, "C:\\>_", -4, -8, 13, "#69db7c");
    line(c, "#ffffff44", 4, -24, 4, -14, -20);
    dot(c, 30, 22, 2.5, "#51cf66");
  },
  printer(c) {
    box(c, -22, -38, 44, 24, 2, "#f8f9fa", "#868e96");
    line(c, "#adb5bd", 2, -15, -30, 12, -30);
    line(c, "#adb5bd", 2, -15, -24, 6, -24);
    box(c, -36, -18, 72, 34, 8, "#5c6b7d", DARK);
    box(c, -26, 4, 52, 6, 2, DARK);
    box(c, -20, 8, 40, 16, 1, "#ffffff", "#868e96");
    // Der Drucker ahnt, was kommt
    dot(c, -10, -7, 5, "#fff");
    dot(c, 10, -7, 5, "#fff");
    dot(c, -8, -7, 2.4, DARK);
    dot(c, 12, -7, 2.4, DARK);
    line(c, DARK, 4, -22, 18, -28, 32);
    line(c, DARK, 4, 22, 18, 28, 32);
  },
  laptop(c) {
    box(c, -30, -32, 60, 42, 5, "#343a46", DARK);
    box(c, -25, -27, 50, 32, 2, "#3b82c4");
    box(c, -19, -21, 22, 14, 1, "#d0ebff");
    c.beginPath();
    c.moveTo(-30, 11);
    c.lineTo(30, 11);
    c.lineTo(40, 28);
    c.lineTo(-40, 28);
    c.closePath();
    c.fillStyle = "#8b95a3";
    c.fill();
    c.strokeStyle = DARK;
    c.lineWidth = 2.5;
    c.stroke();
    for (let i = 0; i < 3; i++) line(c, "#343a46", 2, -26 - i * 2, 15 + i * 3.5, 26 + i * 2, 15 + i * 3.5);
  },
  slot(c) {
    line(c, "#adb5bd", 5, 32, 4, 42, -14);
    dot(c, 42, -18, 6, "#fa5252");
    box(c, -32, -42, 64, 82, 10, "#ae3ec9", DARK);
    box(c, -26, -37, 52, 13, 5, "#ffd43b");
    label(c, "★ ★ ★", 0, -30, 11, "#862e9c");
    for (let i = 0; i < 3; i++) box(c, -25 + i * 17, -17, 15, 24, 2, "#fff", DARK);
    label(c, "7", -17.5, -5, 17, "#e03131");
    dot(c, 0, -5, 5, "#37b24d");
    label(c, "7", 17, -5, 17, "#e03131");
    box(c, -20, 18, 40, 13, 4, DARK);
  },
  vacuum(c) {
    dot(c, 0, 0, 38, DARK);
    dot(c, 0, 0, 35, "#e9ecef");
    dot(c, 0, 0, 24, "#ced4da");
    dot(c, 0, -6, 11, "#343a46");
    dot(c, 0, -6, 5, "#22b8cf");
    dot(c, 14, 14, 3, "#51cf66");
    line(c, "#868e96", 3, -26, 20, -38, 32);
    line(c, "#868e96", 3, 26, 20, 38, 32);
  },
  rack(c) {
    box(c, -32, -44, 64, 88, 5, "#2b3140", DARK);
    for (let i = 0; i < 5; i++) {
      box(c, -27, -39 + i * 16, 54, 12, 2, "#495569");
      dot(c, -21, -33 + i * 16, 2.4, i % 2 ? "#ffd43b" : "#51cf66");
      dot(c, -14, -33 + i * 16, 2.4, "#51cf66");
      line(c, "#1f2430", 2, -4, -35 + i * 16, 22, -35 + i * 16);
      line(c, "#1f2430", 2, -4, -31 + i * 16, 22, -31 + i * 16);
    }
  },
  safe(c) {
    box(c, -40, -38, 80, 74, 8, "#5f6f82", DARK);
    box(c, -32, -30, 64, 58, 4, "#7c8da1", DARK);
    dot(c, 2, -2, 17, DARK);
    dot(c, 2, -2, 13, "#dee2e6");
    for (const [x, y] of [[0, -9], [9, 0], [0, 9], [-9, 0]]) line(c, "#495057", 3, 2, -2, 2 + x, -2 + y);
    box(c, -31, -18, 5, 12, 1, DARK);
    box(c, -31, 8, 5, 12, 1, DARK);
    box(c, -32, 36, 12, 5, 1, DARK);
    box(c, 20, 36, 12, 5, 1, DARK);
  },
  atm(c) {
    box(c, -34, -44, 68, 84, 7, "#1971c2", DARK);
    box(c, -26, -37, 52, 28, 3, "#d0ebff", DARK);
    label(c, "€", 0, -22, 22, "#1864ab");
    for (let i = 0; i < 9; i++) box(c, -24 + (i % 3) * 9, -3 + Math.floor(i / 3) * 8, 7, 6, 1, "#e9ecef");
    box(c, 8, 0, 18, 4, 1, DARK);
    box(c, 10, 2, 14, 13, 1, "#8ce99a", "#2b8a3e");
    line(c, DARK, 5, -18, 40, -22, 47);
    line(c, DARK, 5, 18, 40, 22, 47);
  },
};
const sprites = new Map<string, HTMLCanvasElement>();
const SPRITE = 220;
/** Fertiges Bild eines Geräts, 100 Einheiten breit; Gold färbt es um */
function sprite(kind: number, gold: boolean): HTMLCanvasElement {
  const key = `${kind}${gold}`;
  let el = sprites.get(key);
  if (el) return el;
  el = document.createElement("canvas");
  el.width = el.height = SPRITE;
  const c = el.getContext("2d")!;
  c.scale(SPRITE / 100, SPRITE / 100);
  c.translate(50, 50);
  c.lineWidth = 2.5;
  c.lineCap = "round";
  DEVICES[SCRAP_KINDS[kind].id](c);
  if (gold) {
    c.globalCompositeOperation = "source-atop";
    const g = c.createLinearGradient(-40, -40, 40, 40);
    g.addColorStop(0, "#fff3bfcc");
    g.addColorStop(0.45, "#fab005d0");
    g.addColorStop(1, "#e67700d0");
    c.fillStyle = g;
    c.fillRect(-50, -50, 100, 100);
  }
  sprites.set(key, el);
  return el;
}

/** Werkzeuge: Griff im Nullpunkt, zeigt nach oben */
const TOOLS: Record<string, (c: C, spin: number) => void> = {
  wrench(c) {
    box(c, -5, -46, 10, 50, 4, "#adb5bd", DARK);
    dot(c, 0, -50, 14, "#ced4da");
    c.beginPath();
    c.arc(0, -50, 14, 0, 7);
    c.strokeStyle = DARK;
    c.stroke();
    box(c, -5, -68, 10, 17, 1, "#3a4250");
  },
  sledge(c) {
    box(c, -4, -56, 8, 62, 3, "#b5743c", DARK);
    box(c, -24, -70, 48, 24, 4, "#6c7a89", DARK);
    box(c, -24, -70, 8, 24, 3, "#aab6c3");
  },
  driver(c, spin) {
    box(c, -3, -66, 6, 26, 1, spin % 2 ? "#dee2e6" : "#adb5bd", DARK);
    box(c, -9, -44, 18, 26, 4, "#fcc419", DARK);
    box(c, -7, -22, 14, 26, 4, "#343a46", DARK);
    box(c, -11, 0, 22, 9, 2, "#fcc419", DARK);
  },
  grinder(c, spin) {
    box(c, -8, -38, 16, 46, 6, "#0ca678", DARK);
    dot(c, 0, -52, 21, DARK);
    dot(c, 0, -52, 18, "#ced4da");
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + spin * 0.7;
      line(c, "#868e96", 3, 0, -52, Math.cos(a) * 16, -52 + Math.sin(a) * 16);
    }
    dot(c, 0, -52, 5, "#343a46");
  },
  ball(c) {
    for (let i = 0; i < 5; i++) dot(c, 0, -78 + i * 12, 4, i % 2 ? "#868e96" : "#ced4da");
    dot(c, 0, 0, 32, DARK);
    dot(c, 0, 0, 29, "#4c5a6b");
    dot(c, -9, -10, 9, "#8696a8");
  },
};
/** Einzelbild für Knöpfe und Listen */
export function paintIcon(el: HTMLCanvasElement, what: { tool?: number; device?: number; gold?: boolean }) {
  const c = el.getContext("2d")!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, el.width, el.height);
  c.scale(el.width / 100, el.height / 100);
  if (what.device !== undefined) return c.drawImage(sprite(what.device, !!what.gold), 0, 0, 100, 100);
  const ball = SCRAP_TOOLS[what.tool!].id === "ball";
  c.translate(ball ? 50 : 27, ball ? 64 : 80);
  c.rotate(ball ? 0 : 0.6);
  c.lineWidth = 2.5;
  TOOLS[SCRAP_TOOLS[what.tool!].id](c, 0);
}

let ground: HTMLCanvasElement | null = null;
/** Boden des Schrottplatzes, einmal gezeichnet */
function yard(): HTMLCanvasElement {
  if (ground) return ground;
  ground = document.createElement("canvas");
  [ground.width, ground.height] = [SCRAP_W, SCRAP_H];
  const c = ground.getContext("2d")!;
  let a = 7;
  const rnd = (n: number) => ((a = (a * 48271) % 2147483647), a % n);
  c.fillStyle = "#544a40";
  c.fillRect(0, 0, SCRAP_W, SCRAP_H);
  for (let i = 0; i < 900; i++) dot(c, rnd(SCRAP_W), rnd(SCRAP_H), 1 + rnd(4), ["#4a4138", "#5f5449", "#6a5e51", "#453c33"][rnd(4)]);
  // Reifenspuren, Ölflecken, Schrauben
  for (const y of [170, 215, 430, 475]) for (let x = 0; x < SCRAP_W; x += 18) box(c, x, y + Math.round(((x - 500) * (x - 500)) / 9000), 11, 12, 2, "#463d3480");
  for (let i = 0; i < 6; i++) {
    c.beginPath();
    c.ellipse(80 + rnd(840), 80 + rnd(440), 30 + rnd(40), 16 + rnd(20), rnd(3), 0, 7);
    c.fillStyle = "#2f2a2590";
    c.fill();
  }
  for (let i = 0; i < 60; i++) {
    const [x, y] = [rnd(SCRAP_W), rnd(SCRAP_H)];
    line(c, "#8d8578", 3, x, y, x + rnd(12) - 6, y + rnd(12) - 6);
  }
  // Wellblechzaun
  for (let x = 0; x < SCRAP_W; x += 20) {
    c.fillStyle = x % 40 ? "#7b8794" : "#69747f";
    c.fillRect(x, 0, 20, 26);
  }
  c.fillStyle = "#c8553d";
  c.fillRect(0, 22, SCRAP_W, 5);
  return ground;
}

export interface ScrapLook {
  now: number;
  /** Mauszeiger im Feld, null = nicht über dem Feld */
  aim: { x: number; y: number } | null;
  tool: number;
  /** Zeitpunkt des letzten Schlags */
  hitAt: number;
  hits: number;
  fx: Fx[];
  calm: boolean;
  money: (n: number) => string;
  finds: (i: number) => string;
}
const hash = (n: number) => ((Math.imul(n ^ 0x5bd1e995, 2654435761) >>> 0) % 1000) / 1000;

export function paintScrap(c: C, w: ScrapWorld, look: ScrapLook) {
  const { now, fx, calm } = look;
  c.save();
  const boom = calm ? undefined : fx.find((f) => (f.k === "drop" || f.k === "blast") && now - f.at < 180);
  if (boom) c.translate(hash(Math.floor(now / 30)) * 8 - 4, hash(Math.floor(now / 30) + 9) * 8 - 4);
  c.drawImage(yard(), 0, 0);
  c.lineCap = "round";
  for (const o of w.things) {
    if (o.hp <= 0) continue;
    const k = SCRAP_KINDS[o.kind];
    const age = Math.min(1, (w.t - o.born + (w.t ? 0 : 99)) / 6);
    const hurt = w.t - o.hit;
    const size = k.r * 2.8 * (0.4 + 0.6 * age) * (hurt < 4 ? 1.08 : 1);
    c.save();
    c.beginPath();
    c.ellipse(o.x, o.y + k.r * 0.98, k.r, k.r * 0.28, 0, 0, 7);
    c.fillStyle = "#0000004a";
    c.fill();
    const wobble = k.speed && !calm ? Math.sin(w.t * 0.6 + o.id) * 0.07 : hurt < 5 ? (hurt % 2 ? 0.08 : -0.08) : 0;
    c.translate(o.x, o.y);
    c.rotate(wobble);
    c.drawImage(sprite(o.kind, o.gold), -size / 2, -size / 2, size, size);
    if (hurt < 3) {
      c.globalAlpha = 0.35;
      dot(c, 0, 0, k.r * 0.9, "#fff");
      c.globalAlpha = 1;
    }
    // Risse
    const broken = 1 - o.hp / o.max;
    for (let i = 0; i < Math.floor(broken * 6); i++) {
      const [x, y] = [(hash(o.id * 13 + i) - 0.5) * k.r * 1.3, (hash(o.id * 29 + i) - 0.5) * k.r * 1.3];
      line(c, "#111", 2, x - 7, y - 5, x, y, x + 3, y + 8, x + 10, y + 4);
    }
    c.restore();
    if (broken > 0) {
      box(c, o.x - k.r * 0.8, o.y - k.r * 1.35, k.r * 1.6, 7, 3, "#0008");
      box(c, o.x - k.r * 0.8, o.y - k.r * 1.35, Math.max(3, k.r * 1.6 * (1 - broken)), 7, 3, broken > 0.6 ? "#ff6b6b" : "#ffd43b");
    }
    if (o.gold && !calm) {
      const s = (now / 90 + o.id * 7) % 14;
      if (s < 5) label(c, "✦", o.x + k.r * (hash(o.id) - 0.5), o.y - k.r * 0.5, 10 + s * 3, "#fff9db");
    }
  }
  for (const f of fx) paintFx(c, f, (now - f.at) / FX_MS, look);
  c.restore();

  if (look.aim && !w.over) {
    const since = now - look.hitAt;
    const { x, y } = look.aim;
    c.beginPath();
    c.arc(x, y, w.stats.reach, 0, 7);
    c.fillStyle = since < 90 ? "#ffffff2e" : "#ffffff12";
    c.fill();
    c.setLineDash([9, 7]);
    c.strokeStyle = "#ffffffb0";
    c.lineWidth = 2.5;
    c.stroke();
    c.setLineDash([]);
    const { id } = SCRAP_TOOLS[look.tool];
    c.save();
    if (id === "ball") c.translate(x, y - 45 * Math.min(1, since / 500));
    else {
      c.translate(x + 30, y + 40);
      const swing = id === "wrench" || id === "sledge" ? Math.max(0, 1 - since / 220) : 0;
      c.rotate(-0.15 - swing * 0.9 + 0.35);
    }
    c.lineWidth = 2.5;
    TOOLS[id](c, look.hits);
    c.restore();
  }
  hud(c, w, look);
}

function paintFx(c: C, f: Fx, age: number, look: ScrapLook) {
  if (age < 0 || age >= 1) return;
  c.save();
  c.globalAlpha = age < 0.6 ? 1 : (1 - age) / 0.4;
  if (f.k === "zap" && f.to) {
    if (age < 0.3) {
      const [dx, dy] = [f.to[0] - f.x, f.to[1] - f.y];
      const p = [f.x, f.y];
      for (let i = 1; i < 6; i++) p.push(f.x + (dx * i) / 6 + (hash(f.seed + i) - 0.5) * 44, f.y + (dy * i) / 6 + (hash(f.seed + i + 50) - 0.5) * 44);
      p.push(...f.to);
      line(c, "#74c0fc", 9, ...p);
      line(c, "#fff", 3, ...p);
    }
  } else if (f.k === "drop" || f.k === "blast") {
    if (age < 0.5) {
      c.beginPath();
      c.arc(f.x, f.y, f.v * (0.4 + age * 1.2), 0, 7);
      c.strokeStyle = f.k === "drop" ? "#ffe066" : "#66d9e8";
      c.lineWidth = 12 * (1 - age * 2);
      c.stroke();
      if (f.k === "drop") {
        c.translate(f.x, f.y - Math.max(0, 0.12 - age) * 2500);
        box(c, -30, -26, 60, 46, 6, "#3b4654", DARK);
        label(c, "1 t", 0, -2, 22, "#fff");
      }
    }
  } else if (f.k === "hit" || f.k === "crit") {
    const big = f.k === "crit";
    if (age < 0.5 || big) label(c, big ? "✸" : "·", f.x + (hash(f.seed) - 0.5) * 30, f.y - 20 - age * 40, big ? 40 : 34, big ? "#ff922b" : "#fff");
  } else if (f.k === "pop") {
    if (!look.calm) for (let i = 0; i < 9; i++) {
      const a = hash(f.seed + i) * 6.3;
      const d = (30 + hash(f.seed + i + 20) * 60) * Math.sqrt(age);
      c.save();
      c.translate(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d + age * age * 60);
      c.rotate(a + age * 7);
      box(c, -5, -4, 10, 8, 2, i % 3 ? "#adb5bd" : f.gold ? "#ffd43b" : "#fab005", DARK);
      c.restore();
    }
    const size = f.gold ? 34 : 25;
    c.font = `800 ${size}px system-ui, sans-serif`;
    c.textAlign = "center";
    c.lineWidth = 6;
    c.strokeStyle = "#1b2027";
    const text = `+${look.money(f.v)}`;
    c.strokeText(text, f.x, f.y - 26 - age * 46);
    c.fillStyle = f.gold ? "#ffd43b" : "#b2f2bb";
    c.fillText(text, f.x, f.y - 26 - age * 46);
  } else {
    const text = f.k === "coffee" ? "☕" : `✨ ${look.finds(f.v)}`;
    c.lineWidth = 6;
    c.strokeStyle = "#1b2027";
    c.font = "800 28px system-ui, sans-serif";
    c.textAlign = "center";
    const y = Math.max(80, f.y - 62 - age * 46);
    const x = Math.min(SCRAP_W - 130, Math.max(130, f.x));
    c.strokeText(text, x, y);
    c.fillStyle = "#ffe066";
    c.fillText(text, x, y);
  }
  c.restore();
}

function hud(c: C, w: ScrapWorld, look: ScrapLook) {
  const part = Math.max(0, w.energy / w.stats.energy);
  box(c, 14, 12, 420, 34, 10, "#000000a0");
  box(c, 18, 16, Math.max(8, 412 * part), 26, 7, part > 0.5 ? "#40c057" : part > 0.22 ? "#fab005" : "#fa5252");
  label(c, `💪 ${Math.ceil(Math.max(0, w.energy))}`, 224, 30, 20, "#fff");
  box(c, SCRAP_W - 254, 12, 240, 34, 10, "#000000a0");
  label(c, look.money(w.earned), SCRAP_W - 134, 30, 23, "#b2f2bb");
  // Uhr erst zeigen, wenn der Feierabend näher rückt
  const left = Math.ceil((SCRAP_MAX_TICKS - w.t) / SCRAP_HZ);
  if (left <= 30) {
    box(c, SCRAP_W / 2 - 45, 12, 90, 34, 10, "#000000a0");
    label(c, `⏱ ${left}`, SCRAP_W / 2, 30, 20, left <= 10 ? "#ff8787" : "#fff");
  }
}
