// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Zeichnet "Vormarsch": Landkarte, Reiche mit abgeschrägten Grenzen, Bauwerke, Schiffe und Raketen.
import { MARCH_RANGE, marchDist, MarchEvent, MarchMap, marchNations, MarchShip, MarchWorld, seaRoute } from "@docmost/editor-ext";
import { EMOTES, realmColor, short, SIGNS } from "./march-names";

type C = CanvasRenderingContext2D;
/** Bildpunkte je Feld in den vorgezeichneten Ebenen */
const S = 5;
export interface Look {
  z: number;
  x: number;
  y: number;
}
export interface Fx {
  ev: MarchEvent;
  at: number;
}
export const FX_MS: Partial<Record<MarchEvent["e"], number>> = { blast: 1100, stopped: 700, shell: 260, sunk: 900, caught: 1200, landed: 700, trade: 1300 };
export interface Ghost {
  c: number;
  ok: boolean;
  r: number;
  text?: string;
}
type RGB = [number, number, number];
const hex = (v: string): RGB => [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)) as RGB;
const mix = (a: RGB, b: RGB, f: number): RGB => a.map((v, i) => v + (b[i] - v) * f) as RGB;
const SHALLOW = hex("#8fc3da");
const DEEP = hex("#3f7ba6");
const GROUND: RGB[] = [DEEP, hex("#d6dfb2"), hex("#c6b98a"), hex("#a89a86")];

/**
 * Welchem Feld gehört der Bildpunkt (i, j) von Feld c? An Ecken, an denen beide Nachbarn gleich sind, bekommt die Ecke deren
 * Wert. So werden aus Treppen schräge Kanten.
 */
function corner(m: MarchMap, value: (c: number) => number, c: number, i: number, j: number): number {
  const left = i * 2 < S;
  const up = j * 2 < S;
  const [a, b] = [left ? i : S - 1 - i, up ? j : S - 1 - j];
  if (a + b > 1) return c;
  const x = c % m.w;
  if (left ? !x : x + 1 === m.w) return c;
  const side = left ? c - 1 : c + 1;
  const over = up ? c - m.w : c + m.w;
  if (over < 0 || over >= m.ground.length) return c;
  const v = value(side);
  return v === value(over) && v !== value(c) ? side : c;
}
const canvasOf = (w: number, h: number) => Object.assign(document.createElement("canvas"), { width: w, height: h });

/** Land und Wasser: ändert sich im Spiel nicht */
export function drawGround(m: MarchMap): HTMLCanvasElement {
  const el = canvasOf(m.w * S, m.h * S);
  const c = el.getContext("2d")!;
  const img = c.createImageData(el.width, el.height);
  // Entfernung zur Küste für die Wassertiefe
  const deep = new Float32Array(m.ground.length).fill(99);
  let list: number[] = [];
  m.ground.forEach((g, i) => {
    if (g) {
      deep[i] = 0;
      list.push(i);
    }
  });
  for (let d = 1; d < 12 && list.length; d++) {
    const next: number[] = [];
    for (const i of list) {
      const x = i % m.w;
      for (const n of [x ? i - 1 : -1, x + 1 < m.w ? i + 1 : -1, i - m.w, i + m.w]) {
        if (n < 0 || n >= deep.length || deep[n] <= d) continue;
        deep[n] = d;
        next.push(n);
      }
    }
    list = next;
  }
  const kind = (i: number) => m.ground[i];
  /** Wassertiefe zwischen den Feldern weich überblendet */
  const depth = (x: number, y: number) => {
    const [ax, ay] = [Math.max(0, Math.min(m.w - 2, Math.floor(x))), Math.max(0, Math.min(m.h - 2, Math.floor(y)))];
    const [fx, fy] = [Math.max(0, Math.min(1, x - ax)), Math.max(0, Math.min(1, y - ay))];
    const v = (dx: number, dy: number) => Math.min(12, deep[(ay + dy) * m.w + ax + dx]);
    return (v(0, 0) * (1 - fx) + v(1, 0) * fx) * (1 - fy) + (v(0, 1) * (1 - fx) + v(1, 1) * fx) * fy;
  };
  for (let i = 0; i < m.ground.length; i++) {
    const [x, y] = [i % m.w, Math.floor(i / m.w)];
    for (let j = 0; j < S; j++) {
      for (let k = 0; k < S; k++) {
        const at = corner(m, kind, i, k, j);
        const g = m.ground[at];
        const speck = ((x * 73 + y * 151 + k * 31 + j * 17) % 13) / 13 - 0.5;
        let rgb = g ? GROUND[g] : SHALLOW;
        if (!g) {
          const d = depth(x + (k + 0.5) / S - 0.5, y + (j + 0.5) / S - 0.5);
          rgb = mix(mix(SHALLOW, [255, 255, 255], Math.max(0, 0.45 - d * 0.35)), DEEP, Math.min(1, Math.max(0, d - 0.6) / 9));
        }
        const p = ((y * S + j) * el.width + x * S + k) * 4;
        for (let q = 0; q < 3; q++) img.data[p + q] = rgb[q] + speck * (g ? 9 : 3);
        img.data[p + 3] = 255;
      }
    }
  }
  c.putImageData(img, 0, 0);
  // Berge und Hügel als kleine Zeichen, unregelmäßig verteilt
  for (let i = 0; i < m.ground.length; i++) {
    const g = m.ground[i];
    const dice = (i * 7919 + ((i * i) % 104729)) % 97;
    if (g < 2 || dice > (g === 3 ? 13 : 4)) continue;
    const [x, y] = [((i % m.w) + 0.5) * S, (Math.floor(i / m.w) + 0.5) * S];
    const r = (g === 3 ? 1.5 : 1) * S;
    if (g === 3) {
      c.fillStyle = "#7d7060";
      c.beginPath();
      c.moveTo(x - r, y + r * 0.6);
      c.lineTo(x, y - r);
      c.lineTo(x + r, y + r * 0.6);
      c.fill();
      c.fillStyle = "#f3efe6";
      c.beginPath();
      c.moveTo(x, y - r);
      c.lineTo(x - r * 0.45, y - r * 0.28);
      c.lineTo(x + r * 0.1, y - r * 0.1);
      c.fill();
    } else {
      c.strokeStyle = "#93855ccc";
      c.lineWidth = 1.2;
      c.beginPath();
      c.arc(x, y + r * 0.4, r * 0.8, Math.PI * 1.1, Math.PI * 1.9);
      c.stroke();
    }
  }
  return el;
}

/** Farbebene der Reiche. Neu gezeichnet wird nur, was sich geändert hat. */
export class RealmLayer {
  readonly el: HTMLCanvasElement;
  private readonly c: C;
  private readonly img: ImageData;
  private readonly had: Uint8Array;
  private readonly colors: RGB[];
  private fresh = true;
  /** Beschriftung: Platz mit dem meisten Raum je Reich */
  labels: { x: number; y: number; r: number }[] = [];
  private labelled = -99;
  constructor(private readonly m: MarchMap, count: number, nations: number) {
    this.el = canvasOf(m.w * S, m.h * S);
    this.c = this.el.getContext("2d")!;
    this.img = this.c.createImageData(this.el.width, this.el.height);
    this.had = new Uint8Array(m.ground.length);
    this.colors = Array.from({ length: count }, (_, i) => hex(realmColor(i, nations)));
  }
  update(w: MarchWorld) {
    const { m, had } = this;
    const dirty = new Set<number>();
    for (let i = 0; i < had.length; i++) {
      if (had[i] === w.owner[i] && !this.fresh) continue;
      had[i] = w.owner[i];
      const x = i % m.w;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const n = i + dy * m.w + dx;
        if (x + dx >= 0 && x + dx < m.w && n >= 0 && n < had.length) dirty.add(n);
      }
    }
    this.fresh = false;
    if (dirty.size) {
      for (const i of dirty) this.cell(i);
      this.c.putImageData(this.img, 0, 0);
    }
    if (Math.abs(w.t - this.labelled) >= 10) this.place(w);
  }
  private cell(i: number) {
    const { m, had, img, colors } = this;
    // Wasser ist ein eigener Wert, damit die Küste genauso abgeschrägt wird wie auf der Karte
    const value = (c: number) => (m.ground[c] ? had[c] + 1 : 0);
    const mine = value(i);
    const [x, y] = [i % m.w, Math.floor(i / m.w)];
    const other = (n: number, ok: boolean) => ok && value(n) !== mine;
    const [l, r, u, d] = [other(i - 1, x > 0), other(i + 1, x + 1 < m.w), other(i - m.w, y > 0), other(i + m.w, y + 1 < m.h)];
    for (let j = 0; j < S; j++) {
      for (let k = 0; k < S; k++) {
        const at = corner(m, value, i, k, j);
        const p = ((y * S + j) * this.el.width + x * S + k) * 4;
        const o = m.ground[at] ? had[at] : 0;
        if (!o) {
          img.data[p + 3] = 0;
          continue;
        }
        const edge = at !== i || (l && !k) || (r && k === S - 1) || (u && !j) || (d && j === S - 1);
        const rgb = colors[o - 1];
        const dark = edge ? 0.62 : 1;
        img.data[p] = rgb[0] * dark;
        img.data[p + 1] = rgb[1] * dark;
        img.data[p + 2] = rgb[2] * dark;
        img.data[p + 3] = edge ? 245 : 158;
      }
    }
  }
  private place(w: MarchWorld) {
    this.labelled = w.t;
    const { m } = this;
    const room = new Uint16Array(w.owner.length);
    const best: { c: number; r: number }[] = w.pl.map(() => ({ c: -1, r: 0 }));
    for (let i = 0; i < room.length; i++) {
      if (!w.owner[i]) continue;
      const x = i % m.w;
      const same = (n: number, ok: boolean) => (ok && w.owner[n] === w.owner[i] ? room[n] : 0);
      room[i] = 1 + Math.min(same(i - 1, x > 0), same(i - m.w, i >= m.w), same(i - m.w - 1, x > 0 && i >= m.w), same(i - m.w + 1, x + 1 < m.w && i >= m.w));
    }
    for (let i = room.length - 1; i >= 0; i--) {
      if (!w.owner[i]) continue;
      const x = i % m.w;
      const down = i + m.w < room.length;
      const same = (n: number, ok: boolean) => (ok && w.owner[n] === w.owner[i] ? room[n] : 0);
      room[i] = Math.min(room[i], 1 + Math.min(same(i + 1, x + 1 < m.w), same(i + m.w, down), same(i + m.w + 1, down && x + 1 < m.w), same(i + m.w - 1, down && x > 0)));
      const b = best[w.owner[i] - 1];
      if (room[i] > b.r) Object.assign(b, { c: i, r: room[i] });
    }
    this.labels = best.map((b, s) => {
      const old = this.labels[s];
      const now = { x: (b.c % m.w) + 0.5, y: Math.floor(b.c / m.w) + 0.5, r: b.r };
      // Kleine Verbesserungen sind es nicht wert, dass die Schrift springt
      return old?.r && b.r < old.r * 1.25 + 1 && w.owner[Math.floor(old.y) * m.w + Math.floor(old.x)] === s + 1 && room[Math.floor(old.y) * m.w + Math.floor(old.x)] * 1.3 + 1 > b.r ? { ...old, r: room[Math.floor(old.y) * m.w + Math.floor(old.x)] } : now;
    });
  }
}

const paths = new Map<string, Path2D>();
const sign = (id: keyof typeof SIGNS) => {
  if (!paths.has(id)) paths.set(id, new Path2D(SIGNS[id]));
  return paths.get(id)!;
};
/** Platz eines Schiffs in Feldern, zwischen zwei Schritten verschoben, und seine Richtung */
export function shipSpot(w: MarchWorld, x: MarchShip, part: number): { x: number; y: number; a: number } {
  const way = seaRoute(w.map, x.a, x.z);
  const at = (i: number) => {
    const c = way[Math.max(0, Math.min(way.length - 1, i))] ?? x.a;
    return [(c % w.map.w) + 0.5, Math.floor(c / w.map.w) + 0.5];
  };
  // Schiffe fahren bei jedem zweiten Schritt weiter
  const f = Math.min(1, ((w.t + 1) % 2) / 2 + part / 2);
  const [p, q] = [at(x.i - 1), at(x.i)];
  const [from, to] = [at(x.i - 3), at(x.i + 2)];
  return { x: p[0] + (q[0] - p[0]) * f, y: p[1] + (q[1] - p[1]) * f, a: Math.atan2(to[1] - from[1], to[0] - from[0]) };
}
const outlined = (c: C, text: string, x: number, y: number, size: number, fill = "#fff") => {
  c.font = `700 ${size}px system-ui, sans-serif`;
  c.lineWidth = Math.max(2.5, size / 5);
  c.strokeStyle = "#10151ccc";
  c.strokeText(text, x, y);
  c.fillStyle = fill;
  c.fillText(text, x, y);
};

export interface Scene {
  c: C;
  width: number;
  height: number;
  px: number;
  look: Look;
  ground: HTMLCanvasElement;
  realms: RealmLayer;
  w: MarchWorld;
  part: number;
  ms: number;
  fx: Fx[];
  seat: number | null;
  names: string[];
  ghost: Ghost | null;
  pick: number | null;
  selected: number | null;
  /** noch vor dem Start: Startplätze zeigen */
  homes: boolean;
}
export function paintMarch(q: Scene) {
  const { c, look, w, part, ms, seat } = q;
  const { map: m } = w;
  const { z } = look;
  const nations = marchNations(w);
  const color = (s: number) => realmColor(s, nations);
  const X = (x: number) => look.x + x * z;
  const Y = (y: number) => look.y + y * z;
  const mid = (cell: number): [number, number] => [X((cell % m.w) + 0.5), Y(Math.floor(cell / m.w) + 0.5)];
  c.setTransform(q.px, 0, 0, q.px, 0, 0);
  c.fillStyle = "#3f7ba6";
  c.fillRect(0, 0, q.width, q.height);
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = "high";
  c.drawImage(q.ground, look.x, look.y, m.w * z, m.h * z);
  c.drawImage(q.realms.el, look.x, look.y, m.w * z, m.h * z);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  const ring = (x: number, y: number, r: number, stroke: string, dash = true) => {
    c.setLineDash(dash ? [6, 5] : []);
    c.strokeStyle = stroke;
    c.lineWidth = 1.8;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.stroke();
    c.setLineDash([]);
  };

  for (const s of w.scars) {
    const [x, y] = mid(s.c);
    const g = c.createRadialGradient(x, y, 0, x, y, s.r * z);
    const a = 0.55 * (1 - (w.t - s.t) / 620);
    g.addColorStop(0, `rgba(40,28,20,${a})`);
    g.addColorStop(0.75, `rgba(60,42,28,${a * 0.7})`);
    g.addColorStop(1, "rgba(60,42,28,0)");
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, s.r * z, 0, 7);
    c.fill();
  }

  // Fahrtwege der eigenen Boote und des gewählten Kriegsschiffs
  for (const x of w.ships) {
    if (x.s !== seat || (x.b !== "boat" && x.id !== q.pick)) continue;
    const way = seaRoute(m, x.a, x.z).slice(x.i);
    c.strokeStyle = "#ffffffb0";
    c.lineWidth = 1.5;
    c.setLineDash([4, 4]);
    c.beginPath();
    way.forEach((n) => c.lineTo(...mid(n)));
    c.stroke();
    c.setLineDash([]);
  }
  for (const x of w.ships) {
    const p = shipSpot(w, x, part);
    const r = Math.max(x.b === "warship" ? 7 : x.b === "boat" ? 6 : 3.5, z * (x.b === "warship" ? 1.5 : x.b === "boat" ? 1.2 : 0.7));
    const [sx, sy] = [X(p.x), Y(p.y)];
    if (sx < -30 || sy < -30 || sx > q.width + 30 || sy > q.height + 30) continue;
    c.save();
    c.translate(sx, sy);
    c.rotate(p.a);
    c.fillStyle = color(x.s);
    c.strokeStyle = "#fff";
    c.lineWidth = x.b === "trade" ? 1 : 1.6;
    c.beginPath();
    c.moveTo(r * 1.35, 0);
    c.quadraticCurveTo(r * 0.5, r * 0.75, -r, r * 0.55);
    c.lineTo(-r, -r * 0.55);
    c.quadraticCurveTo(r * 0.5, -r * 0.75, r * 1.35, 0);
    c.fill();
    c.stroke();
    if (x.b === "warship") {
      c.fillStyle = "#fff";
      c.beginPath();
      c.arc(-r * 0.1, 0, r * 0.28, 0, 7);
      c.fill();
      c.fillRect(0, -r * 0.09, r * 0.85, r * 0.18);
    }
    c.restore();
    if (x.b === "boat") outlined(c, short(x.n), sx, sy - r - 7, 11);
    if (x.b === "warship" && x.hp < 10) {
      c.fillStyle = "#0008";
      c.fillRect(sx - 9, sy + r + 2, 18, 3);
      c.fillStyle = "#69db7c";
      c.fillRect(sx - 9, sy + r + 2, 1.8 * x.hp, 3);
    }
    if (x.id === q.pick) {
      ring(sx, sy, r * 1.9, "#ffe066", false);
      ring(sx, sy, MARCH_RANGE.warship * z, "#ffe066a0");
    }
  }

  const size = Math.max(7, Math.min(17, z * 1.7));
  for (const b of w.builds) {
    const [x, y] = mid(b.c);
    if (b.b === "fort" && w.t >= b.at && (z > 6 || b.s === seat)) {
      c.fillStyle = `${color(b.s)}22`;
      c.beginPath();
      c.arc(x, y, MARCH_RANGE.fort * z, 0, 7);
      c.fill();
    }
    c.fillStyle = "#fffdf6";
    c.strokeStyle = color(b.s);
    c.lineWidth = Math.max(1.6, size / 5);
    c.beginPath();
    if (b.b === "city") c.rect(x - size, y - size, size * 2, size * 2);
    else c.arc(x, y, size * 1.1, 0, 7);
    c.fill();
    c.stroke();
    const done = w.t >= b.at;
    const rests = b.b !== "harbor" && w.t < b.rest;
    c.save();
    c.translate(x - size * 0.8, y - size * 0.8);
    c.scale(size / 15, size / 15);
    c.globalAlpha = done && !rests ? 1 : 0.3;
    c.fillStyle = "#28303b";
    c.fill(sign(b.b));
    c.restore();
    if (!done) {
      c.strokeStyle = "#ffd43b";
      c.lineWidth = 3;
      c.beginPath();
      c.arc(x, y, size * 1.15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - (b.at - w.t) / 40));
      c.stroke();
    }
    for (let i = 0; b.lv > 1 && i < b.lv; i++) {
      c.fillStyle = "#ffd43b";
      c.strokeStyle = "#28303b";
      c.lineWidth = 1;
      c.beginPath();
      c.arc(x + (i - (b.lv - 1) / 2) * size * 0.75, y + size * 1.25, size * 0.28, 0, 7);
      c.fill();
      c.stroke();
    }
  }

  if (q.homes) {
    for (let s = 0; s < w.set.humans; s++) {
      const [x, y] = mid(w.set.homes[s]);
      ring(x, y, 6 * z + 3 * Math.sin(ms / 250), s === seat ? "#fff" : color(s), s !== seat);
      outlined(c, s === seat ? `★ ${q.names[s]}` : q.names[s], x, y - 7.5 * z, 14);
    }
  } else {
    w.pl.forEach((p, s) => {
      const l = q.realms.labels[s];
      if (p.dead || !l || !l.r) return;
      const [x, y] = [X(l.x), Y(l.y)];
      const small = s >= nations;
      const f = Math.min(small ? 13 : 26, l.r * z * (small ? 0.75 : 0.5));
      if (s === q.selected) ring(x, y, Math.max(16, l.r * z), "#fff");
      if (f < 7.5) return;
      if (!small) {
        const friend = seat !== null && s !== seat && (w.pacts.some((r) => (r.a === s && r.b === seat) || (r.b === s && r.a === seat)) || (p.team >= 0 && p.team === w.pl[seat].team));
        outlined(c, `${s === seat ? "★ " : friend ? "🤝 " : ""}${q.names[s]}${w.t < p.traitor ? " 🗡️" : ""}`, x, y - f * 0.55, f);
        outlined(c, short(p.troops), x, y + f * 0.5, f * 0.85, "#fff3bf");
      } else outlined(c, short(p.troops), x, y, f, "#e9ecef");
      const say = w.says.find((v) => v.s === s);
      if (say) {
        c.font = `${Math.max(24, f * 1.6)}px system-ui, sans-serif`;
        c.fillText(EMOTES[say.e], x, y - f * 1.3 - 14 - Math.sin(Math.min(1, (w.t - say.t) / 6) * 1.57) * 8);
      }
    });
    // Fronten, die einen selbst betreffen
    for (const a of w.fronts) {
      if ((a.s !== seat && a.to !== seat) || !a.cells.length) continue;
      let [sx, sy, n] = [0, 0, 0];
      let best = Infinity;
      let at = 0;
      for (const i of a.cells) {
        sx += i % m.w;
        sy += Math.floor(i / m.w);
        n++;
      }
      const goal = Math.round(sy / n) * m.w + Math.round(sx / n);
      for (const i of a.cells) {
        const d = marchDist(m, i, goal);
        if (d < best) [best, at] = [d, i];
      }
      const [x, y] = mid(at);
      const text = `⚔ ${short(a.n)}`;
      c.font = "700 12px system-ui, sans-serif";
      const wide = c.measureText(text).width + 12;
      c.fillStyle = color(a.s);
      c.strokeStyle = "#fff";
      c.lineWidth = 1.5;
      c.beginPath();
      c.roundRect(x - wide / 2, y - 10, wide, 20, 10);
      c.fill();
      c.stroke();
      c.fillStyle = "#fff";
      c.fillText(text, x, y + 0.5);
    }
  }

  for (const s of w.shots) {
    const [ax, ay] = mid(s.from);
    const [bx, by] = mid(s.to);
    const high = Math.hypot(bx - ax, by - ay) * 0.35 + 20;
    const spot = (f: number): [number, number] => [ax + (bx - ax) * f, ay + (by - ay) * f - 4 * high * f * (1 - f)];
    const f = Math.max(0, Math.min(1, (w.t + part - s.at) / (s.hit - s.at)));
    ring(bx, by, MARCH_RANGE[s.b] * z, "#ff6b6b");
    c.strokeStyle = "#ffffff90";
    c.lineWidth = s.b === "big" ? 4 : 2.5;
    c.beginPath();
    for (let i = 0; i <= 10; i++) c.lineTo(...spot(Math.max(0, f - 0.16 + i * 0.016)));
    c.stroke();
    const [x, y] = spot(f);
    c.fillStyle = "#e03131";
    c.strokeStyle = "#fff";
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(x, y, s.b === "big" ? 6 : 4, 0, 7);
    c.fill();
    c.stroke();
  }

  for (const { ev, at } of q.fx) {
    const f = Math.min(1, (ms - at) / (FX_MS[ev.e] ?? 1));
    if (ev.e === "blast") {
      const [x, y] = mid(ev.c);
      const r = MARCH_RANGE[ev.b] * z;
      c.globalAlpha = 1 - f;
      c.fillStyle = f < 0.25 ? "#fff" : "#ffa94d";
      c.beginPath();
      c.arc(x, y, r * Math.min(1, f * 2.4), 0, 7);
      c.fill();
      ring(x, y, r * (0.6 + f * 0.9), "#fff", false);
    } else if (ev.e === "stopped") {
      const [x, y] = mid(ev.c);
      c.globalAlpha = 1 - f;
      ring(x, y - 25, 8 + f * 26, "#74c0fc", false);
      outlined(c, "✸", x, y - 25, 22, "#a5d8ff");
    } else if (ev.e === "shell") {
      const [[ax, ay], [bx, by]] = [mid(ev.from), mid(ev.to)];
      c.fillStyle = "#212529";
      c.beginPath();
      c.arc(ax + (bx - ax) * f, ay + (by - ay) * f, 2.5, 0, 7);
      c.fill();
    } else if (ev.e === "sunk" || ev.e === "landed") {
      c.globalAlpha = 1 - f;
      ring(...mid(ev.c), 4 + f * 16, "#fff", false);
    } else if (ev.e === "caught" || (ev.e === "trade" && ev.s === seat)) {
      if (ev.e === "caught" && ev.by !== seat && ev.s !== seat) continue;
      const [x, y] = mid(ev.c);
      c.globalAlpha = 1 - f * f;
      outlined(c, ev.e === "trade" ? `+${ev.n}` : "⚓!", x, y - 12 - f * 18, 13, "#ffe066");
    }
    c.globalAlpha = 1;
  }

  const g = q.ghost;
  if (g) {
    const [x, y] = mid(g.c);
    const stroke = g.ok ? "#fff" : "#ff8787";
    ring(x, y, Math.max(7, z * 1.4), stroke, false);
    if (g.r) ring(x, y, g.r * z, stroke);
    if (g.text) outlined(c, g.text, x, y - Math.max(18, z * 2), 14, stroke);
  }
}
/** Reichweite für die Vorschau */
export const rangeOf = (b: string) => (MARCH_RANGE as Record<string, number>)[b] ?? 0;
