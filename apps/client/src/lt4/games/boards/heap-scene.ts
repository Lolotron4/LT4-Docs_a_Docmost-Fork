// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * 3D-Halle von "Strippenzieher" mit three.js: Haufen, Schränke, verlegte Kabel, Mitspielende und die Kamera der
 * eigenen Person. Alle Formen und Bilder entstehen hier im Code. Diese Datei wird erst mit dem Spiel geladen.
 */
import {
  AmbientLight, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, CatmullRomCurve3, Color, DirectionalLight, Fog, Group, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PointLight, RepeatWrapping, RingGeometry, Scene, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TorusGeometry, Vector3, WebGLRenderer, type WebGLRenderTarget,
} from "three";
import { hpAddress, hpDone, hpHall, HpHall, HP_COLS, hpInHeap, hpLost, hpPort, hpRandom, HP_RACK, hpReach, hpScanner, hpSpeed, HpWorld } from "@docmost/editor-ext";
import { CABLE_COLORS, HALL_COLORS } from "./heap-names";
import { carton, dress, fittings, glows, plugs, rackBase, rackPort, repeated, surfaces, vents } from "./heap-fine";
import { Dust, refine, reflections, Shade } from "./vault-fine";

export type HeapAim = { t: "cable"; i: number } | { t: "port"; a: number } | { t: "rack"; i: number } | null;
export interface HeapInput {
  /** vor/zurück und seitwärts, -1 … 1 */
  ahead: number;
  side: number;
}
export interface HeapMate {
  seat: number;
  color: string;
  name: string;
}
const WALL_H = 3.7;
const EYE = 1.62;
const PX = 300;
const PACKETS = 40;
const SMOOTH = 64;
type P3 = [number, number, number];

// ------------------------------------------------------------ Kabel als Schlauch
class Tubes {
  pos: number[] = [];
  normal: number[] = [];
  color: number[] = [];
  index: number[] = [];

  /** `mark` tönt einzelne Stellen: Nummer des Punkts und der Seite */
  add(points: P3[], radius: number, color: Color, sides = 6, mark?: (i: number, k: number) => number) {
    const first = this.pos.length / 3;
    let n = new Vector3(0.31, 0.9, 0.17);
    const t = new Vector3();
    const b = new Vector3();
    const v = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))];
    points.forEach((p, i) => {
      const [a, c] = [v(i - 1), v(i + 1)];
      t.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize();
      n = n.addScaledVector(t, -n.dot(t));
      if (n.lengthSq() < 1e-4) n.set(t.y, t.z, t.x).addScaledVector(t, -(t.y * t.x + t.z * t.y + t.x * t.z));
      n.normalize();
      b.crossVectors(t, n);
      for (let k = 0; k < sides; k++) {
        const w = (k / sides) * Math.PI * 2;
        const [cos, sin] = [Math.cos(w), Math.sin(w)];
        const d = [n.x * cos + b.x * sin, n.y * cos + b.y * sin, n.z * cos + b.z * sin];
        this.normal.push(...d);
        this.pos.push(p[0] + d[0] * radius, p[1] + d[1] * radius, p[2] + d[2] * radius);
        const tone = mark?.(i, k) ?? 1;
        // über 1 heller bis Weiß, darunter dunkler
        this.color.push(...[color.r, color.g, color.b].map((n) => (tone > 1 ? n + (1 - n) * (tone - 1) : n * tone)));
        if (!i) continue;
        const [q, r] = [first + (i - 1) * sides, first + i * sides];
        const next = (k + 1) % sides;
        this.index.push(q + k, r + k, q + next, r + k, r + next, q + next);
      }
    });
  }

  /** Quader mit scharfen Kanten, `along` zeigt in Längsrichtung */
  block(at: P3, along: Vector3, w: number, h: number, l: number, color: Color) {
    const z = along.clone().normalize();
    const x = new Vector3(z.z, 0, -z.x);
    if (x.lengthSq() < 1e-4) x.set(1, 0, 0);
    x.normalize();
    const y = new Vector3().crossVectors(z, x);
    const axes: [Vector3, number][] = [[x, w / 2], [y, h / 2], [z, l / 2]];
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      const [n, p, q] = [axes[a], axes[(a + 1) % 3], axes[(a + 2) % 3]];
      const first = this.pos.length / 3;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const c = new Vector3(...at).addScaledVector(n[0], s * n[1]).addScaledVector(p[0], u * p[1]).addScaledVector(q[0], v * q[1]);
        this.pos.push(c.x, c.y, c.z);
        this.normal.push(n[0].x * s, n[0].y * s, n[0].z * s);
        this.color.push(color.r, color.g, color.b);
      }
      this.index.push(...(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((i) => first + i));
    }
  }

  into(g: BufferGeometry) {
    g.dispose();
    g.setAttribute("position", new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(this.normal), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(this.color), 3));
    g.setIndex(this.index);
    return g;
  }
}
/** Ecken leicht abrunden; `steps` = Zwischenpunkte je Ecke */
function rounded(points: P3[], steps = 1, r = 0.05): P3[] {
  const out: P3[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const [a, b] = [i - 1, i + 1].map((j): P3 => {
      const q = points[j];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      const k = len < 1e-6 ? 0 : Math.min(0.4, r / len);
      return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
    });
    for (let n = 0; n <= steps; n++) {
      const f = n / steps;
      const at = (k: number) => a[k] * (1 - f) ** 2 + p[k] * 2 * f * (1 - f) + b[k] * f * f;
      out.push([at(0), at(1), at(2)]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}
/** Hohe Details: jede Kabelart hat ein eigenes Muster auf dem Mantel (12 Seiten) */
const SKINS: ((i: number, k: number) => number)[] = [
  (i, k) => ((i * 2 + k) % 12 < 2 ? 0.45 : 1),
  (_, k) => (k % 6 ? 1 : 0.72),
  (i, k) => (k === 3 && i % 6 < 4 ? 1.75 : 1),
  (i) => (i % 9 === 4 ? 0.5 : 1),
  (i, k) => ((i + k) % 12 === 0 ? 1.8 : 1),
];
const thick = (kind: number) => 0.015 + kind * 0.0022;
/** Weg eines fertigen Kabels: am Schrank hoch, über die Rinne in der Mitte und drüben wieder hinunter */
function route(h: HpHall, i: number, steps = 1): P3[] {
  const half = (e: number): P3[] => {
    const address = h.cables[i].ends[e];
    const r = h.racks[address >> 5];
    const [x, y, z] = hpPort(h, address);
    const p = address & 31;
    const col = p % HP_COLS;
    const edge = r.z - r.dir * (col < HP_COLS / 2 ? -1 : 1) * (0.555 + (Math.floor(p / HP_COLS) % 4) * 0.012);
    const out = x + r.dir * (0.03 + (col % 2) * 0.02);
    const lane = r.x + ((i % 9) - 4) * 0.05;
    return [[x, y - 0.01, z], [out, y - 0.02, z], [out, y - 0.095, z], [out, y - 0.095, edge], [out, HP_RACK.h + 0.05, edge], [lane, HP_RACK.h + 0.1, edge], [lane, 3.02 + (i % 4) * 0.035, edge]];
  };
  const [a, b] = [half(0), half(1)];
  const [p, q] = [a[a.length - 1], b[b.length - 1]];
  const cross = ((i * 7) % 13 - 6) * 0.045;
  return rounded([...a, [p[0], p[1], cross], [q[0], p[1], cross], [q[0], p[1], q[2]], ...b.slice(0, -1).reverse()], steps);
}

// --------------------------------------------------------------- gemalte Flächen
function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  draw(el.getContext("2d")!);
  const t = new CanvasTexture(el);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const label = (text: string, color = "#fff", back = "#10151df0", sharp = 1) =>
  canvas(256 * sharp, 96 * sharp, (c) => {
    c.scale(sharp, sharp);
    c.fillStyle = back;
    c.beginPath();
    c.roundRect(4, 4, 248, 88, 18);
    c.fill();
    c.fillStyle = color;
    c.font = "700 54px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, 128, 52, 232);
  });
function floorTexture(base: string) {
  const t = canvas(256, 256, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 256, 256);
    const rnd = hpRandom(4);
    for (let i = 0; i < 1400; i++) {
      c.fillStyle = rnd(2) ? "#ffffff0c" : "#0000000f";
      c.fillRect(rnd(256), rnd(256), 1 + rnd(4), 1 + rnd(3));
    }
    c.strokeStyle = "#00000040";
    c.lineWidth = 3;
    c.strokeRect(0, 0, 256, 256);
    c.strokeRect(0, 0, 128, 128);
    c.strokeRect(128, 128, 128, 128);
  });
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

// ----------------------------------------------------------------------- Halle
interface Rack {
  canvas: HTMLCanvasElement;
  texture: CanvasTexture;
  sign: MeshBasicMaterial;
  state: string;
}
interface HeapCable {
  mesh: Mesh<BufferGeometry, MeshLambertMaterial | MeshStandardMaterial>;
  points: Float32Array;
  y: number;
}
interface Mate {
  group: Group;
  coil: Mesh;
  goal: [number, number, number];
}

export class HeapScene {
  readonly camera = new PerspectiveCamera(68, 1, 0.05, 80);
  /** Standort und Blick */
  x = 0;
  z = 0;
  yaw = 0;
  pitch = -0.12;
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private room = new Group();
  private world!: HpWorld;
  private place = 0;
  private h!: HpHall;
  /** Halle und Versuch, die gerade zu sehen sind */
  private shown = "";
  private hall = -1;
  private racks: Rack[] = [];
  private heap = new Map<number, HeapCable>();
  private state = "";
  private lines = new Map<number, P3[]>();
  private cableMaterial: MeshLambertMaterial | MeshStandardMaterial;
  private litMaterial: MeshLambertMaterial | MeshStandardMaterial;
  private laid: Mesh;
  private loose: Mesh;
  private hands = new Group();
  private handState = "";
  private mates = new Map<number, Mate>();
  private kinds = CABLE_COLORS.map((c) => new Color(c));
  private packets = new InstancedMesh(new SphereGeometry(0.022, 8, 6), new MeshBasicMaterial({ color: 0xffffff }), PACKETS);
  private trips = Array.from({ length: PACKETS }, () => ({ line: -1, at: 0 }));
  private markers: Mesh[] = [];
  private markerShape = new RingGeometry(0.08, 0.11, 24);
  private markerMaterial = new MeshBasicMaterial({ color: 0x7dff9b, transparent: true, depthTest: false });
  private ambient = new AmbientLight(0xffffff, 1);
  private sun = new DirectionalLight(0xffffff, 1);
  private alarm = new PointLight(0xff3b30, 20, 0, 1.4);
  private lamps: InstancedMesh | null = null;
  private board: { canvas: HTMLCanvasElement; texture: CanvasTexture } | null = null;
  private light = -1;
  private bob = 0;
  /** nur bei hohen Details */
  private mirror: WebGLRenderTarget | null = null;
  private shade: Shade | null = null;
  private shadeAt = "";
  private dust: Dust | null = null;
  private glow: InstancedMesh | null = null;
  private plugged: InstancedMesh | null = null;
  private ratio = Math.min(2, window.devicePixelRatio || 1);
  private slow = 0;
  private calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  private m = new Matrix4();
  private d = new Vector3();
  aim: HeapAim = null;
  /** Die Zeit ist fast um: das rote Licht pulsiert schneller */
  hurry = false;

  constructor(el: HTMLCanvasElement, private readonly fine = false) {
    this.renderer = new WebGLRenderer({ canvas: el, antialias: true, powerPreference: "high-performance" });
    const skin = (emissive = 0) => (fine ? new MeshStandardMaterial({ vertexColors: true, roughness: 0.38, emissive: emissive / 2 }) : new MeshLambertMaterial({ vertexColors: true, emissive }));
    this.cableMaterial = skin();
    this.litMaterial = skin(0x888888);
    this.laid = new Mesh(new BufferGeometry(), this.cableMaterial);
    this.loose = new Mesh(new BufferGeometry(), this.cableMaterial);
    this.camera.rotation.order = "YXZ";
    this.sun.position.set(3, 9, 5);
    this.alarm.position.set(0, 3.1, 0);
    this.packets.frustumCulled = this.laid.frustumCulled = this.loose.frustumCulled = false;
    this.camera.add(this.hands);
    this.scene.add(this.room, this.laid, this.loose, this.packets, this.ambient, this.alarm, this.camera);
    if (!fine) return void this.scene.add(this.sun);
    // Auch auf einfachen Bildschirmen mehr Punkte rechnen, als sie zeigen: glattere Kanten
    this.ratio = Math.max(1.5, this.ratio);
    this.mirror = reflections(this.renderer);
    this.scene.environment = this.mirror.texture;
    this.shade = new Shade(this.renderer, this.scene);
    // Die Halle steht still: Schatten nur neu rechnen, wenn sich etwas bewegt
    this.renderer.shadowMap.autoUpdate = false;
    this.dust = new Dust(160);
    this.scene.add(this.dust.points);
    for (const m of [this.laid, this.loose]) m.castShadow = m.receiveShadow = true;
  }

  resize(w: number, h: number) {
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Hochkant mehr Höhe zeigen
    this.camera.fov = w < h ? 80 : 68;
    this.camera.updateProjectionMatrix();
  }

  /** Neuen Spielstand übernehmen; gezeichnet wird nur, was sich geändert hat */
  setWorld(w: HpWorld, place: number, mates: HeapMate[]) {
    this.world = w;
    this.place = place;
    // Nach abgelaufener Zeit beginnt dieselbe Halle von vorn
    if (`${w.hall}:${w.lives}` !== this.shown && !(w.hall === this.hall && hpLost(w))) this.build();
    const state = `${w.c}|${w.players.map((p) => p.hold.join()).join(";")}|${w.broken}|${w.up.join()}`;
    if (state !== this.state) {
      this.state = state;
      this.refresh();
    }
    this.setMates(mates);
  }

  private clear(g: Group) {
    g.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh && !(o as Sprite).isSprite) return;
      if (m.isMesh) m.geometry.dispose();
      const mat = m.material as MeshLambertMaterial;
      if (mat === this.cableMaterial || mat === this.litMaterial) return;
      mat.map?.dispose();
      mat.bumpMap?.dispose();
      mat.dispose();
      if (o instanceof InstancedMesh) o.dispose();
    });
    g.clear();
  }

  private build() {
    const w = this.world;
    this.clear(this.room);
    this.heap.clear();
    this.lines.clear();
    this.racks = [];
    this.hall = w.hall;
    this.shown = `${w.hall}:${w.lives}`;
    this.light = -1;
    this.h = hpHall(w.seed, w.hall);
    const h = this.h;
    [this.x, this.z, this.yaw] = w.players[this.place].pos;
    this.pitch = -0.12;
    const [floor, wall, accent] = HALL_COLORS[w.hall];
    this.scene.background = new Color("#0a0c11");
    this.scene.fog = new Fog("#0a0c11", 14, 46);

    const look = this.fine ? surfaces(w.hall, floor, wall) : null;
    const tiles = look?.floor.map ?? floorTexture(floor);
    tiles.repeat.set(h.hx, h.hz);
    look?.floor.bump.repeat.set(h.hx, h.hz);
    const plane = (pw: number, ph: number, m: MeshLambertMaterial | MeshStandardMaterial | MeshBasicMaterial, x: number, y: number, z: number, rx = 0, ry = 0) => {
      const mesh = new Mesh(new PlaneGeometry(pw, ph), m);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, 0);
      this.room.add(mesh);
      return mesh;
    };
    const box = (bw: number, bh: number, bd: number, color: string, x: number, y: number, z: number) => {
      const mesh = new Mesh(new BoxGeometry(bw, bh, bd), new MeshLambertMaterial({ color }));
      mesh.position.set(x, y, z);
      this.room.add(mesh);
      return mesh;
    };
    /** Muster einer Wand oder Decke; die Werte in `userData` liest `refine` */
    const skin = (t: { map: CanvasTexture; bump: CanvasTexture }, x: number, y: number, rough: number, deep: number) => {
      const m = new MeshLambertMaterial({ map: repeated(t.map, x, y) });
      m.userData = { bump: repeated(t.bump, x, y), deep, rough };
      return m;
    };
    const ground = new MeshLambertMaterial({ map: tiles });
    if (look) ground.userData = { bump: look.floor.bump, deep: 3, rough: look.rough };
    plane(h.hx * 2, h.hz * 2, ground, 0, 0, 0, -Math.PI / 2);
    plane(h.hx * 2, h.hz * 2, look ? skin(look.ceiling, h.hx / 1.2, h.hz / 1.2, 0.9, 3) : new MeshLambertMaterial({ color: "#59606b" }), 0, WALL_H, 0, Math.PI / 2).userData.flat = true;
    for (const [len, x, z, ry] of [[h.hx * 2, 0, -h.hz, 0], [h.hx * 2, 0, h.hz, Math.PI], [h.hz * 2, -h.hx, 0, Math.PI / 2], [h.hz * 2, h.hx, 0, -Math.PI / 2]]) {
      plane(len, WALL_H, look ? skin(look.wall, len / WALL_H, 1, 0.7, look.deep) : new MeshLambertMaterial({ color: wall }), x, WALL_H / 2, z, 0, ry).userData.flat = true;
      const [nx, nz] = [Math.sin(ry) * 0.012, Math.cos(ry) * 0.012];
      plane(len, 0.16, new MeshLambertMaterial({ color: accent }), x + nx, 1.15, z + nz, 0, ry);
      plane(len, 0.12, new MeshLambertMaterial({ color: "#22262d" }), x + nx, 0.06, z + nz, 0, ry);
    }
    // Tür hinter dem Startplatz, ein paar Kisten, Kabelrinnen an der Decke
    box(1.3, 2.2, 0.06, accent, 0, 1.1, h.hz - 0.02);
    const paper = this.fine ? carton() : null;
    /** Ein Karton: bei hohen Details mit Klebeband und Aufdruck */
    const crate = (a: number, b: number, color: string, x: number, y: number, z: number) => {
      const m = box(a, b, a, paper ? "#ffffff" : color, x, y, z);
      if (paper) m.material.map = paper;
      return m;
    };
    box(0.08, 0.05, 0.1, "#dfe3e8", 0.45, 1.05, h.hz - 0.08);
    const rnd = hpRandom(w.seed + w.hall);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const s = 0.45 + rnd(30) / 100;
      crate(s, s, "#a8815a", sx * (h.hx - 0.5), s / 2, sz * (h.hz - 0.5)).rotation.y = rnd(60) / 100;
      if (rnd(2)) crate(s * 0.7, s * 0.6, "#8d6a48", sx * (h.hx - 0.5), s * 1.3, sz * (h.hz - 0.5));
    }
    const rows = [...new Set(h.racks.map((r) => r.x))];
    const span = Math.max(...h.racks.map((r) => Math.abs(r.z))) + 0.6;
    if (!this.fine) {
      for (const x of rows) box(0.62, 0.03, span * 2, "#7a828e", x, 2.96, 0);
      box(Math.max(...rows) * 2, 0.03, 0.7, "#7a828e", 0, 2.96, 0);
    }

    // Lampen gehen mit dem Fortschritt an
    const [nx, nz] = [Math.max(2, Math.round(h.hx / 1.6)), Math.max(2, Math.round(h.hz / 1.6))];
    this.lamps = new InstancedMesh(new BoxGeometry(1.1, 0.05, 0.28), new MeshBasicMaterial(), nx * nz);
    const spots = Array.from({ length: nx * nz }, (_, i): [number, number] => [((i % nx) + 0.5 - nx / 2) * ((h.hx * 2) / nx), (Math.floor(i / nx) + 0.5 - nz / 2) * ((h.hz * 2) / nz)]);
    for (let i = 0; i < nx * nz; i++) {
      this.lamps.setMatrixAt(i, this.m.makeTranslation(spots[i][0], WALL_H - 0.04, spots[i][1]));
      this.lamps.setColorAt(i, new Color("#2a2020"));
    }
    this.room.add(this.lamps);

    // Anzeigetafel gegenüber der Tür
    const el = document.createElement("canvas");
    el.width = this.fine ? 1024 : 512;
    el.height = this.fine ? 384 : 192;
    this.board = { canvas: el, texture: new CanvasTexture(el) };
    this.board.texture.colorSpace = SRGBColorSpace;
    box(2.9, 1.12, 0.06, "#15181e", 0, 2.25, -h.hz + 0.03);
    plane(2.72, 1.02, new MeshBasicMaterial({ map: this.board.texture }), 0, 2.25, -h.hz + 0.075);

    const grille = this.fine ? vents() : null;
    // Schrift und Anschlüsse schärfer; in großen Hallen etwas sparsamer, damit der Grafikspeicher reicht
    const sharp = this.fine ? (h.racks.length > 12 ? 1.5 : 2) : 1;
    for (const r of h.racks) {
      const body = box(HP_RACK.d, HP_RACK.h, HP_RACK.w, this.fine ? "#ffffff" : "#262b34", r.x, HP_RACK.h / 2, r.z);
      if (grille) {
        body.material.map = grille;
        body.material.userData = { metal: 0.5, rough: 0.5 };
      }
      const c = document.createElement("canvas");
      c.width = Math.round(HP_RACK.w * PX * sharp);
      c.height = Math.round(HP_RACK.h * PX * sharp);
      const texture = new CanvasTexture(c);
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 8;
      // Die Front leuchtet von selbst, damit man die Farben auch im Dunkeln erkennt
      const shine = { map: texture, color: 0x5a5a5a, emissiveMap: texture, emissive: 0xb4b4b4 };
      const front = plane(HP_RACK.w, HP_RACK.h, this.fine ? new MeshStandardMaterial({ ...shine, roughness: 0.45 }) : new MeshLambertMaterial(shine), r.x + r.dir * (HP_RACK.d / 2 + 0.004), HP_RACK.h / 2, r.z, 0, (r.dir * Math.PI) / 2);
      front.name = r.name;
      const sign = new MeshBasicMaterial({ map: label(r.name, undefined, undefined, sharp), transparent: true });
      for (const k of [1, -1]) plane(0.62, 0.24, sign, r.x + k * 0.33, 2.62, r.z, 0, (k * Math.PI) / 2);
      this.racks.push({ canvas: c, texture, sign, state: "" });
    }
    this.scatter();
    if (this.fine) {
      this.plugged = plugs(h.cables.length * 2);
      this.glow = glows(spots, WALL_H);
      refine(this.room);
      plane(0.46, 0.17, new MeshBasicMaterial({ map: label("↓", "#fff", "#1fae5b") }), 0, 2.44, h.hz - 0.075, 0, Math.PI);
      this.room.add(this.plugged, this.glow, fittings(h, WALL_H, accent, spots, w.seed + w.hall));
      this.shadeAt = "";
    }
  }

  /** Kabel des Haufens: jedes ein eigener kleiner Knäuel mit zwei Steckern */
  private scatter() {
    this.h.cables.forEach((c, i) => {
      const rnd = hpRandom(this.world.seed * 31 + i * 101 + this.hall);
      const f = () => rnd(1000) / 1000;
      const turn = f() * 6.28;
      const way = f() < 0.5 ? 1 : -1;
      const control = Array.from({ length: 13 }, (_, k) => {
        const a = turn + way * k * (0.55 + f() * 0.35);
        const r = 0.2 + f() * 0.5;
        return new Vector3(Math.cos(a) * r, 0.03 + f() * 0.2, Math.sin(a) * r);
      });
      const points = new CatmullRomCurve3(control).getPoints(SMOOTH).map((v): P3 => [v.x, Math.max(0.02, v.y), v.z]);
      const t = new Tubes();
      const fine = this.fine ? new CatmullRomCurve3(control).getPoints(SMOOTH * 3).map((v): P3 => [v.x, Math.max(0.02, v.y), v.z]) : null;
      if (fine) t.add(fine, thick(c.kind), this.kinds[c.kind], 12, SKINS[c.kind]);
      else t.add(points, thick(c.kind), this.kinds[c.kind]);
      const plug = new Color("#f1f3f5");
      for (const [a, b] of [[points[0], points[1]], [points[SMOOTH], points[SMOOTH - 1]]]) {
        if (fine) {
          this.plug(t, a, new Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]), this.kinds[c.kind], thick(c.kind));
          continue;
        }
        const len = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) || 1;
        t.add([a, [a[0] + ((a[0] - b[0]) / len) * 0.09, a[1] + ((a[1] - b[1]) / len) * 0.09, a[2] + ((a[2] - b[2]) / len) * 0.09]], 0.032, plug, 4);
      }
      const mesh = new Mesh(t.into(new BufferGeometry()), this.cableMaterial);
      mesh.position.set(c.x, 0, c.z);
      mesh.visible = false;
      this.room.add(mesh);
      this.heap.set(i, { mesh, points: new Float32Array(points.flat()), y: -1 });
    });
  }
  /** Stecker mit Knickschutz, Gehäuse, Rastnase und goldenen Kontakten */
  private plug(t: Tubes, at: P3, out: Vector3, color: Color, r: number) {
    const d = out.normalize();
    const on = (k: number, up = 0): P3 => [at[0] + d.x * k, at[1] + d.y * k + up, at[2] + d.z * k];
    for (const [k, w] of [[0.006, 1.25], [0.018, 1.4], [0.03, 1.55]]) t.add([on(k - 0.005), on(k + 0.005)], r * w, color, 12, () => 0.7);
    t.block(on(0.058), d, 0.044, 0.034, 0.05, new Color("#e9eef3"));
    t.block(on(0.055, 0.021), d, 0.016, 0.005, 0.045, new Color("#c6ced8"));
    for (let i = 0; i < 6; i++) {
      const side = new Vector3(d.z, 0, -d.x).normalize().multiplyScalar((i - 2.5) * 0.0065);
      const p = on(0.0735);
      t.block([p[0] + side.x, p[1] - 0.0165, p[2] + side.z], d, 0.003, 0.004, 0.02, new Color("#d9a441"));
    }
  }
  private top(n: number) {
    return 0.12 + n * 0.0046;
  }

  private refresh() {
    const { world: w, h } = this;
    const inHeap = h.cables.map((_, i) => i).filter((i) => hpInHeap(w, i));
    const shown = new Set(inHeap);
    const top = this.top(inHeap.length);
    inHeap.forEach((i, rank) => {
      const c = h.cables[i];
      const r2 = (c.x * c.x + c.z * c.z) / (h.radius * h.radius);
      const o = this.heap.get(i)!;
      const y = (top * rank * (1 - 0.75 * r2)) / Math.max(1, inHeap.length);
      if (o.y < 0 || !o.mesh.visible) o.mesh.position.y = y;
      o.y = y;
    });
    for (const [i, o] of this.heap) o.mesh.visible = shown.has(i);

    const t = new Tubes();
    h.cables.forEach((c, i) => {
      if (w.c[i] !== "3") return;
      if (!this.lines.has(i)) this.lines.set(i, route(h, i, this.fine ? 5 : 1));
      t.add(this.lines.get(i)!, thick(c.kind) * 0.8, this.kinds[c.kind], this.fine ? 10 : 6);
    });
    this.shadeAt = "";
    if (this.plugged) {
      let n = 0;
      const dark = new Color();
      h.cables.forEach((c, i) => c.ends.forEach((e, b) => {
        if (!(Number(w.c[i]) & (b + 1))) return;
        const [x, y, z] = hpPort(h, e);
        const { dir } = h.racks[e >> 5];
        // Gehäuse im Anschluss, davor der Knickschutz in der Farbe des Kabels
        this.plugged!.setMatrixAt(n, this.m.makeScale(0.03, 0.05, 0.085).setPosition(x + dir * 0.018, y - 0.027, z));
        this.plugged!.setColorAt(n++, dark.set("#dfe5ec"));
        this.plugged!.setMatrixAt(n, this.m.makeScale(0.022, 0.034, 0.05).setPosition(x + dir * 0.042, y - 0.027, z));
        this.plugged!.setColorAt(n++, dark.copy(this.kinds[c.kind]).multiplyScalar(0.75));
      }));
      this.plugged.count = n;
      this.plugged.instanceMatrix.needsUpdate = true;
      if (this.plugged.instanceColor) this.plugged.instanceColor.needsUpdate = true;
    }
    t.into(this.laid.geometry);

    const plugged = new Map<number, string>();
    h.cables.forEach((c, i) => c.ends.forEach((e, b) => plugged.set(e, `${c.kind}${Number(w.c[i]) & (b + 1) ? (w.c[i] === "3" ? 2 : 1) : 0}`)));
    this.racks.forEach((_, r) => this.paintRack(r, Array.from({ length: h.ports }, (_, p) => plugged.get(r * 32 + p)!), w.broken === r));

    const progress = hpDone(w) / h.cables.length;
    if (progress !== this.light) {
      this.light = progress;
      this.ambient.intensity = 1.35 + progress;
      this.sun.intensity = 0.7 + progress * 1.2;
      if (this.shade) {
        this.ambient.intensity = 0.7 + progress * 0.4;
        this.scene.environmentIntensity = 0.6 + progress * 0.7;
        this.shade.light.intensity = 1.4 + progress * 1.5;
      }
      const lamps = this.lamps!;
      for (let i = 0; i < lamps.count; i++) {
        const lit = (i + 1) / lamps.count <= progress + 1e-9;
        lamps.setColorAt(i, new Color(lit ? "#fff8e6" : "#3a2222"));
        for (const k of [0, 1]) this.glow?.setColorAt(i * 2 + k, new Color(lit ? (k ? "#4a4435" : "#c9b98f") : "#000"));
      }
      lamps.instanceColor!.needsUpdate = true;
      if (this.glow) this.glow.instanceColor!.needsUpdate = true;
      this.paintBoard(progress);
    }
    this.showHands();
  }

  private paintRack(r: number, ports: string[], broken: boolean) {
    const rack = this.racks[r];
    const state = `${ports.join()}${broken}`;
    if (state === rack.state) return;
    rack.state = state;
    const c = rack.canvas.getContext("2d")!;
    const sharp = rack.canvas.width / (HP_RACK.w * PX);
    const [width, height] = [HP_RACK.w * PX, HP_RACK.h * PX];
    c.setTransform(sharp, 0, 0, sharp, 0, 0);
    if (this.fine) rackBase(c, width, height, (HP_RACK.h - HP_RACK.top + Math.ceil(ports.length / HP_COLS) * HP_RACK.cellH) * PX - 34, r + 1, broken);
    else {
      c.fillStyle = "#1b2029";
      c.fillRect(0, 0, width, height);
      c.fillStyle = "#39414e";
      c.fillRect(0, 0, 9, height);
      c.fillRect(width - 9, 0, 9, height);
    }
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = broken ? "#d6332b" : "#2c3440";
    c.fillRect(9, 8, width - 18, 78);
    c.fillStyle = "#fff";
    c.font = "800 62px system-ui, sans-serif";
    c.fillText(broken ? `⚠ ${this.h.racks[r].name}` : this.h.racks[r].name, width / 2, 50);
    ports.forEach((p, i) => {
      const x = width / 2 + ((i % HP_COLS) - (HP_COLS - 1) / 2) * HP_RACK.cellW * PX;
      const y = (HP_RACK.h - HP_RACK.top + Math.floor(i / HP_COLS) * HP_RACK.cellH) * PX;
      const color = CABLE_COLORS[Number(p[0])];
      const on = Number(p[1]);
      if (this.fine) rackPort(c, x, y, i + 1, color, on);
      else {
        c.fillStyle = on ? "#222a35" : "#cfd6df";
        c.beginPath();
        c.roundRect(x - 36, y - 36, 72, 62, 8);
        c.fill();
        c.fillStyle = on ? "#7f8b9b" : "#11151b";
        c.font = "800 30px system-ui, sans-serif";
        c.fillText(String(i + 1), x, y - 19);
        c.fillStyle = "#0b0e13";
        c.fillRect(x - 21, y - 4, 42, 24);
        c.strokeStyle = color;
        c.lineWidth = 5;
        c.strokeRect(x - 21, y - 4, 42, 24);
        if (on) {
          c.fillStyle = color;
          c.fillRect(x - 13, y - 1, 26, 19);
        }
        c.fillStyle = on === 2 ? "#4dff88" : on ? "#ffd43b" : "#7a2e2e";
        c.beginPath();
        c.arc(x + 28, y + 17, 5, 0, 7);
        c.fill();
      }
      if (broken) {
        c.fillStyle = "#0a0c11a8";
        c.fillRect(x - 38, y - 38, 76, 66);
      }
    });
    rack.texture.needsUpdate = true;
  }

  private paintBoard(progress: number) {
    const { canvas: el, texture } = this.board!;
    const c = el.getContext("2d")!;
    c.setTransform(el.width / 512, 0, 0, el.width / 512, 0, 0);
    c.fillStyle = "#0b1017";
    c.fillRect(0, 0, 512, 192);
    c.fillStyle = progress === 1 ? "#4dff88" : "#ffb340";
    c.font = "800 92px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(`${Math.floor(progress * 100)} %`, 256, 72);
    c.strokeStyle = "#4b5563";
    c.lineWidth = 3;
    c.strokeRect(36, 134, 440, 28);
    c.fillRect(41, 139, 430 * progress, 18);
    if (this.fine) {
      // Raster einer Leuchttafel
      c.fillStyle = "#0b101766";
      for (let x = 0; x < 512; x += 4) c.fillRect(x, 0, 1, 192);
      for (let y = 0; y < 192; y += 4) c.fillRect(0, y, 512, 1);
    }
    texture.needsUpdate = true;
  }

  /** Aufgewickelte Kabel in der eigenen Hand */
  private showHands() {
    const hold = this.world.players[this.place].hold;
    const state = hold.join();
    if (state === this.handState) return;
    this.handState = state;
    this.clear(this.hands);
    hold.forEach((i, k) => {
      const { kind } = this.h.cables[i];
      // Drei lockere Windungen
      for (const q of [0, 1, 2]) {
        const coil = new Mesh(new TorusGeometry(0.075 + q * 0.006, 0.0055 + kind * 0.0007, this.fine ? 14 : 7, this.fine ? 96 : 40), new MeshLambertMaterial({ color: this.kinds[kind], emissive: this.kinds[kind], emissiveIntensity: 0.25 }));
        coil.position.set(0.37 - (k % 4) * 0.045, -0.29 + Math.floor(k / 4) * 0.07 - q * 0.006, -0.62 - k * 0.014 - q * 0.01);
        coil.rotation.set(-0.35 + q * 0.12, -0.5 + q * 0.1, k + q);
        coil.scale.set(1, 1.12, 1);
        this.hands.add(coil);
      }
    });
    if (!this.fine) return;
    refine(this.hands, false);
    // So nah vor dem Auge wäre das Raster des Schattens zu sehen
    this.hands.traverse((o) => (o.receiveShadow = false));
  }

  private setMates(list: HeapMate[]) {
    for (const [seat, m] of this.mates) {
      if (list.some((x) => x.seat === seat)) continue;
      this.scene.remove(m.group);
      this.clear(m.group);
      this.mates.delete(seat);
    }
    for (const { seat, color, name } of list) {
      const p = this.world.players[seat];
      let mate = this.mates.get(seat);
      if (!mate) {
        const group = new Group();
        const many = (n: number) => (this.fine ? n * 3 : n);
        const part = (g: BufferGeometry, col: string, x: number, y: number, z: number) => {
          const mesh = new Mesh(g, new MeshLambertMaterial({ color: col }));
          mesh.position.set(x, y, z);
          group.add(mesh);
          return mesh;
        };
        part(new CapsuleGeometry(0.24, 0.62, many(4), many(14)), color, 0, 0.95, 0);
        for (const s of [-1, 1]) part(new CapsuleGeometry(0.09, 0.42, many(3), many(8)), "#2b3340", s * 0.12, 0.32, 0);
        part(new SphereGeometry(0.19, many(18), many(14)), "#f0c9a4", 0, 1.62, 0);
        // Schutzhelm mit Schirm nach vorn
        part(new SphereGeometry(0.215, many(18), many(10), 0, 6.3, 0, 1.5), "#ffd43b", 0, 1.65, 0);
        part(new BoxGeometry(0.26, 0.03, 0.16), "#ffd43b", 0, 1.68, -0.22);
        const coil = part(new TorusGeometry(0.2, 0.045, many(6), many(20)), "#4dabf7", 0.3, 0.95, -0.1);
        if (this.fine) {
          dress(group);
          refine(group);
        }
        const tag = new Sprite(new SpriteMaterial({ map: label(name.length > 12 ? `${name.slice(0, 11)}…` : name, "#fff", color, this.fine ? 2 : 1) }));
        tag.scale.set(0.8, 0.3, 1);
        tag.position.y = 2.15;
        group.add(tag);
        group.position.set(p.pos[0], 0, p.pos[1]);
        this.scene.add(group);
        mate = { group, coil, goal: p.pos };
        this.mates.set(seat, mate);
      }
      mate.goal = p.pos;
      mate.coil.visible = p.hold.length > 0;
      if (p.hold.length) (mate.coil.material as MeshLambertMaterial).color.set(CABLE_COLORS[this.h.cables[p.hold[0]].kind]);
    }
  }

  // ------------------------------------------------------------------ Bewegung
  look(dx: number, dy: number) {
    this.yaw = (this.yaw - dx) % (Math.PI * 2);
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy));
  }
  private blocked(x: number, z: number) {
    const r = 0.28;
    if (Math.abs(x) > this.h.hx - r || Math.abs(z) > this.h.hz - r) return true;
    return this.h.racks.some((k) => Math.abs(x - k.x) < HP_RACK.d / 2 + r && Math.abs(z - k.z) < HP_RACK.w / 2 + r);
  }
  /** Höhe des Haufens an dieser Stelle */
  private mound(x: number, z: number) {
    const n = [...this.heap.values()].reduce((a, o) => a + (o.mesh.visible ? 1 : 0), 0);
    const r2 = (x * x + z * z) / (this.h.radius * this.h.radius);
    return n && r2 < 1 ? this.top(n) * (1 - r2) : 0;
  }

  /** Einen Augenblick weiter: laufen, zielen, zeichnen */
  frame(dt: number, input: HeapInput, now: number) {
    const len = Math.max(1, Math.hypot(input.ahead, input.side));
    const hill = this.mound(this.x, this.z);
    const step = (hpSpeed(this.world) * (hill > 0.1 ? 0.6 : 1) * dt) / len;
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const dx = (-sin * input.ahead + cos * input.side) * step;
    const dz = (-cos * input.ahead - sin * input.side) * step;
    if (!this.blocked(this.x + dx, this.z)) this.x += dx;
    if (!this.blocked(this.x, this.z + dz)) this.z += dz;
    const walking = Math.abs(dx) + Math.abs(dz) > 1e-5;
    if (walking) this.bob += dt * 9;
    const sway = this.calm ? 0 : Math.sin(this.bob) * 0.018;
    const eye = EYE + hill * 0.55 + sway;
    this.camera.position.set(this.x, this.camera.position.y + (eye - this.camera.position.y) * Math.min(1, dt * 12), this.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.hands.position.y = sway * 0.8;
    this.camera.updateMatrixWorld();

    let sinking = false;
    for (const o of this.heap.values()) if (o.mesh.visible) {
      const way = (o.y - o.mesh.position.y) * Math.min(1, dt * 7);
      o.mesh.position.y += way;
      sinking ||= Math.abs(way) > 1e-4;
    }
    this.pick();
    this.ropes();
    this.mark(now);
    this.movePackets(dt);
    for (const m of this.mates.values()) {
      const k = Math.min(1, dt * 2.2);
      const { position: p, rotation: r } = m.group;
      p.x += (m.goal[0] - p.x) * k;
      p.z += (m.goal[1] - p.z) * k;
      const turn = ((((m.goal[2] - r.y) % 6.2832) + 9.4248) % 6.2832) - 3.1416;
      r.y += turn * k;
    }
    const pulse = this.calm ? 0.6 : 0.5 + 0.5 * Math.sin(now / (this.hurry ? 160 : 550));
    this.alarm.intensity = Math.max((1 - this.light) ** 1.5, this.hurry ? 0.7 : 0) * (3 + 9 * pulse);
    if (this.shade) {
      this.shade.follow(this.x, this.z, this.yaw + Math.PI);
      const at = this.shade.light.position.toArray().join();
      // Mitspielende und hängende Kabel bewegen sich dauernd
      this.renderer.shadowMap.needsUpdate = sinking || at !== this.shadeAt || this.mates.size > 0 || this.loose.visible;
      this.shadeAt = at;
      if (!this.calm) this.dust!.move(now / 1000, this.x, this.z);
    }
    this.renderer.render(this.scene, this.camera);
    if (this.shade) this.ease(dt);
  }
  /** Hohe Details auf langsamen Geräten: erst normale Schärfe, dann ohne Schatten, danach gröber */
  private ease(dt: number) {
    // Ruckelnde Sekunden; steht das Bild fast, zählt es schneller, sonst dauert es zu lange
    this.slow = dt > 0.038 ? this.slow + dt * (dt > 0.09 ? 3 : 1) : Math.max(0, this.slow - dt / 2);
    if (this.slow <= 1.6 || this.ratio <= 0.6) return;
    this.slow = 0;
    const { light } = this.shade!;
    if (this.ratio <= 1 && light.castShadow) light.castShadow = false;
    else {
      this.ratio = Math.max(this.ratio > 1 ? 1 : 0.6, this.ratio * 0.75);
      this.renderer.setPixelRatio(this.ratio);
    }
  }

  /** Was liegt im Fadenkreuz? */
  private pick() {
    const o = this.camera.position;
    const d = this.camera.getWorldDirection(this.d);
    const reach = hpReach(this.world);
    let best: HeapAim = null;
    let near = reach + 0.4;
    // Schränke: Strahl gegen Quader, getroffen zählt nur die Vorderseite
    this.h.racks.forEach((r, i) => {
      const size: P3 = [HP_RACK.d / 2, HP_RACK.h / 2, HP_RACK.w / 2];
      const rel: P3 = [r.x - o.x, HP_RACK.h / 2 - o.y, r.z - o.z];
      const dir: P3 = [d.x, d.y, d.z];
      let [t0, t1, axis] = [0, near, -1];
      for (let k = 0; k < 3; k++) {
        const inv = 1 / (dir[k] || 1e-9);
        const [a, b] = [(rel[k] - Math.sign(inv) * size[k]) * inv, (rel[k] + Math.sign(inv) * size[k]) * inv];
        if (a > t0) [t0, axis] = [a, k];
        t1 = Math.min(t1, b);
      }
      if (t0 >= t1) return;
      near = t0;
      best = { t: "rack", i };
      if (axis !== 0 || d.x * r.dir > 0 || this.world.broken === i) return;
      const col = Math.round(((r.z - (o.z + d.z * t0)) * r.dir) / HP_RACK.cellW + (HP_COLS - 1) / 2);
      const row = Math.round((HP_RACK.top - (o.y + d.y * t0)) / HP_RACK.cellH);
      const p = row * HP_COLS + col;
      if (col >= 0 && col < HP_COLS && row >= 0 && p < this.h.ports) best = { t: "port", a: i * 32 + p };
    });
    let score = near;
    for (const [i, c] of this.heap) {
      if (!c.mesh.visible) continue;
      const { x, y, z } = c.mesh.position;
      const [rx, ry, rz] = [o.x - x, o.y - y, o.z - z];
      const mid = -(rx * d.x + ry * d.y + rz * d.z);
      if (mid < -1 || mid > reach + 1.6 || rx * rx + ry * ry + rz * rz - mid * mid > 1) continue;
      for (let k = 0; k < c.points.length; k += 3) {
        const [px, py, pz] = [c.points[k] - rx, c.points[k + 1] - ry, c.points[k + 2] - rz];
        const t = px * d.x + py * d.y + pz * d.z;
        if (t < 0.1 || t > near) continue;
        const off = Math.sqrt(Math.max(0, px * px + py * py + pz * pz - t * t));
        // Der Haufen liegt dicht: lieber das vordere Kabel, ein wenig danebenzielen ist erlaubt
        if (off > 0.09 || t + off * 5 >= score) continue;
        score = t + off * 5;
        best = { t: "cable", i };
      }
    }
    if (this.aim?.t === "cable") this.heap.get(this.aim.i)!.mesh.material = this.cableMaterial;
    this.aim = best;
    if ((best as HeapAim)?.t === "cable") this.heap.get((best as unknown as { i: number }).i)!.mesh.material = this.litMaterial;
  }

  /** Halb angeschlossene Kabel hängen vom Schrank zur Hand */
  private ropes() {
    const t = new Tubes();
    this.world.players.forEach((p, seat) => {
      const mine = seat === this.place;
      const mate = this.mates.get(seat);
      if (!mine && !mate) return;
      const [px, pz, yaw] = mine ? [this.x, this.z, this.yaw] : [mate!.group.position.x, mate!.group.position.z, mate!.group.rotation.y];
      p.hold.forEach((i, k) => {
        const s = Number(this.world.c[i]);
        if (!s || s === 3) return;
        const from = hpPort(this.h, this.h.cables[i].ends[s - 1]);
        const r = this.h.racks[this.h.cables[i].ends[s - 1] >> 5];
        const side = 0.3 + (k % 4) * 0.05;
        const hand: P3 = [px + Math.cos(yaw) * side - Math.sin(yaw) * 0.35, mine ? this.camera.position.y - 0.62 : 0.95, pz - Math.sin(yaw) * side - Math.cos(yaw) * 0.35];
        const far = Math.hypot(hand[0] - from[0], hand[2] - from[2]);
        const low = Math.max(0.03, Math.min(from[1], hand[1]) - 0.35 - far * 0.35);
        const curve = new CatmullRomCurve3(
          [from, [from[0] + r.dir * 0.12, from[1] - 0.05, from[2]], ...[0.2, 0.5, 0.8].map((q): P3 => [from[0] + r.dir * 0.12 + (hand[0] - from[0]) * q, low + (Math.abs(q - 0.5) > 0.1 ? 0.12 : 0), from[2] + (hand[2] - from[2]) * q]), hand].map((v) => new Vector3(...(v as P3))),
        );
        t.add(curve.getPoints(this.fine ? 60 : 22).map((v): P3 => [v.x, Math.max(0.02, v.y), v.z]), thick(this.h.cables[i].kind), this.kinds[this.h.cables[i].kind], this.fine ? 12 : 6);
      });
    });
    this.loose.visible = t.index.length > 0;
    if (this.loose.visible) t.into(this.loose.geometry);
  }

  /** Offene Stecker in der Hand, der nächste zuerst */
  targets(): { a: number; away: number }[] {
    const w = this.world;
    return w.players[this.place].hold
      .flatMap((i) => this.h.cables[i].ends.filter((_, b) => !(Number(w.c[i]) & (b + 1))))
      .map((a) => {
        const [x, , z] = hpPort(this.h, a);
        return { a, away: Math.hypot(x - this.x, z - this.z) };
      })
      .sort((p, q) => p.away - q.away);
  }
  /** Richtung zum Anschluss im Uhrzeigersinn, 0 = geradeaus */
  bearing(a: number) {
    const [x, , z] = hpPort(this.h, a);
    return this.yaw - Math.atan2(this.x - x, this.z - z);
  }
  address = (a: number) => hpAddress(this.h, a);

  private mark(now: number) {
    const level = hpScanner(this.world);
    const goals = level ? this.targets() : [];
    const racks = new Set(goals.map((g) => g.a >> 5));
    this.racks.forEach((r, i) => r.sign.color.set(this.world.broken === i ? 0xff6b5e : racks.has(i) ? 0x7dff9b : 0xffffff));
    const list = level > 1 ? goals : [];
    while (this.markers.length < list.length) {
      const m = new Mesh(this.markerShape, this.markerMaterial);
      m.renderOrder = 5;
      this.scene.add(m);
      this.markers.push(m);
    }
    this.markers.forEach((m, i) => {
      m.visible = i < list.length;
      if (!m.visible) return;
      const [x, y, z] = hpPort(this.h, list[i].a);
      const { dir } = this.h.racks[list[i].a >> 5];
      m.position.set(x + dir * 0.03, y, z);
      m.rotation.y = (dir * Math.PI) / 2;
      m.scale.setScalar(1.15 + (this.calm ? 0 : 0.15 * Math.sin(now / 200)));
    });
  }

  /** Datenpakete laufen über fertige Kabel */
  private movePackets(dt: number) {
    const all = [...this.lines.keys()];
    let n = 0;
    this.trips.forEach((p, k) => {
      if (k >= all.length * 2 || this.calm) return;
      let line = this.lines.get(p.line);
      if (!line || p.at >= line.length - 1) {
        p.line = all[Math.floor(Math.random() * all.length)];
        p.at = 0;
        line = this.lines.get(p.line)!;
      }
      const i = Math.floor(p.at);
      const [a, b] = [line[i], line[i + 1]];
      const f = p.at - i;
      this.packets.setMatrixAt(n++, this.m.makeTranslation(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f));
      p.at += (dt * 5) / Math.max(0.05, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    });
    this.packets.count = n;
    this.packets.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.setMates([]);
    this.clear(this.room);
    this.clear(this.hands);
    for (const o of [this.laid, this.loose, this.packets]) o.geometry.dispose();
    (this.packets.material as MeshBasicMaterial).dispose();
    this.packets.dispose();
    this.dust?.points.geometry.dispose();
    this.dust?.points.material.map?.dispose();
    this.dust?.points.material.dispose();
    this.mirror?.dispose();
    this.shade?.light.dispose();
    this.markerShape.dispose();
    for (const m of [this.markerMaterial, this.cableMaterial, this.litMaterial]) m.dispose();
    // Auf derselben Fläche zeichnet nach einem Wechsel der Ansicht ein neuer Renderer weiter
    this.renderer.resetState();
    this.renderer.dispose();
  }
}
