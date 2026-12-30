// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Kaltgang in 3D (three.js). Geräte bestehen aus Quadern und Zylindern, die als Instanzen gezeichnet werden: ein paar
// Zeichenaufrufe für den ganzen Raum. Neu gebaut wird nur, wenn sich etwas ändert. Diese Datei lädt erst mit dem Spiel.
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CurvePath, CylinderGeometry, DirectionalLight, EdgesGeometry, Group, HemisphereLight,
  InstancedMesh, LineBasicMaterial, LineCurve3, LineSegments, type Material, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PointLight, Points, PointsMaterial,
  QuadraticBezierCurve3, Quaternion, RepeatWrapping, Scene, SpotLight, Sprite, SpriteMaterial, SRGBColorSpace, TubeGeometry, Vector3, WebGLRenderer,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CA_DX, CA_DY, CA_HZ, CA_KINDS, CA_STAFF, caAt, CaDev, CaInfo, caIsRack, caKind, caOff, caPlace, caPlugged, caTrouble, CaWorld, caZone } from "@docmost/editor-ext";

export interface Hit {
  dev?: CaDev;
  cell?: [number, number];
  slot?: number;
}
export interface Ghost {
  k: number;
  x: number;
  y: number;
  d: number;
  ok: boolean;
}
export interface FrameState {
  w: CaWorld;
  part: number;
  dt: number;
  walk: boolean;
  hover: number | null;
  /** hervorgehobene Geräte, z. B. mögliche Ziele für ein Kabel */
  marks: number[];
  ghost: Ghost | null;
  /** Kabel in Arbeit: vom Gerät zum Zeiger */
  wire: { from: number; to: [number, number] | null; type: number; ok: boolean } | null;
  air: boolean;
  people: { seat: number; name: string; color: string; pos: number[] }[];
}
const WALL = 3;
/** Rundgang: Halbmesser der eigenen Figur; halbe Bildbreite als Tangens (etwa 92 Grad) */
const BODY = 0.23;
const WIDE = 1.04;
const H: Record<string, number> = { feed: 1.7, router: 1.25, rack: 2, bigrack: 2.3, cooler: 1.95, bigcooler: 2.3, chiller: 2.1, pdu: 1.15, bigpdu: 1.6, busbar: 2.1, switch: 1.2, bigswitch: 1.75, ups: 1.2, bigups: 1.9, generator: 1.3, biggenerator: 1.9 };
export const USE_COLORS = ["#4dabf7", "#ffa94d", "#b197fc"];
export const CABLE_COLORS = ["#f5b82e", "#3b8ef0", "#35d6c8"];
/** Farbe je Modulart: Prozessor, Grafik, Speicher, Netzteil */
export const MODULE_COLORS = ["#4c8dff", "#46c46b", "#c77dff", "#ff9f43"];
const TURN = [Math.PI / 2, 0, -Math.PI / 2, Math.PI];

type Shape = "box" | "cyl";
interface Batch {
  mesh: InstancedMesh;
  size: number;
  n: number;
}
interface Lamp {
  color: Color;
  /** 0 = ruhig, sonst Tempo */
  blink: number;
  phase: number;
}
const m4 = new Matrix4();
const local = new Matrix4();
const quat = new Quaternion();
const up = new Vector3(0, 1, 0);
const pos = new Vector3();
const scale = new Vector3();
const color = new Color();

function texture(size: number, paint: (c: CanvasRenderingContext2D, n: number) => void, repeat?: [number, number]) {
  const el = document.createElement("canvas");
  el.width = el.height = size;
  paint(el.getContext("2d")!, size);
  const t = new CanvasTexture(el);
  t.colorSpace = SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(...repeat);
  }
  t.anisotropy = 4;
  return t;
}
let noiseSeed = 1;
const noise = () => ((noiseSeed = (noiseSeed * 16807) % 2147483647) / 2147483647);
const speckle = (c: CanvasRenderingContext2D, n: number, count: number, light: string, dark: string) => {
  for (let i = 0; i < count; i++) {
    c.fillStyle = noise() < 0.5 ? light : dark;
    c.fillRect(noise() * n, noise() * n, 1 + noise() * 3, 1 + noise() * 3);
  }
};
/** Boden je Standort, eine Kachel = ein Feld (Halle, Rechenzentrum: Doppelboden) */
const floorPaint = (place: number) => (c: CanvasRenderingContext2D, n: number) => {
  noiseSeed = 11 + place;
  c.fillStyle = ["#8b8a86", "#8d7f6c", "#aab2bb", "#d3dae1"][place];
  c.fillRect(0, 0, n, n);
  speckle(c, n, place > 1 ? 160 : 900, "#ffffff14", "#00000016");
  if (place === 1) for (let i = 0; i < 4; i++) {
    c.fillStyle = i % 2 ? "#0000000d" : "#ffffff0d";
    c.fillRect(0, (i * n) / 4, n, n / 4);
    c.fillStyle = "#00000040";
    c.fillRect(0, (i * n) / 4, n, 2);
  }
  c.strokeStyle = place > 1 ? "#0000004d" : "#00000022";
  c.lineWidth = place > 1 ? 4 : 2;
  c.strokeRect(0, 0, n, n);
  if (place === 3) for (let x = 1; x < 8; x++) for (let y = 1; y < 8; y++) {
    c.fillStyle = "#00000024";
    c.fillRect((x * n) / 8 - 2, (y * n) / 8 - 2, 4, 4);
  }
};
const wallPaint = (place: number) => (c: CanvasRenderingContext2D, n: number) => {
  noiseSeed = 31 + place;
  c.fillStyle = ["#9c5f4a", "#b9ab93", "#8e9aa6", "#e6ebf0"][place];
  c.fillRect(0, 0, n, n);
  if (place === 0) {
    for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) {
      c.fillStyle = `hsl(${12 + noise() * 8} ${30 + noise() * 12}% ${36 + noise() * 12}%)`;
      c.fillRect((x + (y % 2) / 2) * (n / 4) + 2, (y * n) / 8 + 2, n / 4 - 4, n / 8 - 4);
    }
  } else {
    speckle(c, n, 300, "#ffffff12", "#00000012");
    c.fillStyle = "#00000022";
    if (place >= 2) for (let x = 0; x < 4; x++) c.fillRect((x * n) / 4, 0, 3, n);
    c.fillStyle = ["", "#6d7f5b", "#3d6fa8", "#4fb3e8"][place];
    c.fillRect(0, n * 0.66, n, n * 0.05);
  }
};

const icons = new Map<string, CanvasTexture>();
const icon = (text: string) => {
  let t = icons.get(text);
  if (!t) icons.set(text, (t = texture(96, (c, n) => {
    c.fillStyle = "#c92a2aee";
    c.beginPath();
    c.arc(n / 2, n / 2, n / 2 - 4, 0, 7);
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = "#fff";
    c.stroke();
    c.font = `${n * 0.5}px sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, n / 2, n / 2 + 4);
  })));
  return t;
};
/** Das wichtigste Problem eines Geräts als Symbol */
export function troubleIcon(d: CaDev, x: CaInfo | undefined): string | null {
  if (!x) return null;
  const has = (text: string) => x.why.includes(text);
  if (d.o && !caKind(d).id.endsWith("generator")) return d.m ? "🔥" : "⚡";
  if (caTrouble(d)) return "🔧";
  if (d.p || (d.m && !d.m.some(Boolean))) return null;
  if (has("No power")) return "🔌";
  if (has("Power supply units too weak") || has("No power supply unit") || has("No memory")) return "❗";
  if (has("No network")) return "📡";
  if (d.m && d.T! > 3500) return "🌡️";
  return null;
}

function person(body: string, name?: string) {
  const g = new Group();
  const part = (sx: number, sy: number, sz: number, x: number, y: number, z: number, c: string) => {
    const mesh = new Mesh(new BoxGeometry(sx, sy, sz), new MeshStandardMaterial({ color: c, roughness: 0.8 }));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    g.add(mesh);
    return mesh;
  };
  const legs = [part(0.11, 0.7, 0.13, -0.08, 0.35, 0, "#2b3440"), part(0.11, 0.7, 0.13, 0.08, 0.35, 0, "#2b3440")];
  part(0.34, 0.55, 0.2, 0, 0.98, 0, body);
  part(0.08, 0.5, 0.1, -0.22, 0.98, 0, body);
  part(0.08, 0.5, 0.1, 0.22, 0.98, 0, body);
  part(0.2, 0.22, 0.2, 0, 1.39, 0, "#e8b48c");
  part(0.22, 0.07, 0.24, 0, 1.52, 0.01, body);
  if (name) {
    const tag = new Sprite(new SpriteMaterial({ map: texture(256, (c, n) => {
      c.font = "bold 38px sans-serif";
      c.textAlign = "center";
      const wide = Math.min(n, c.measureText(name).width + 28);
      c.fillStyle = "#101418cc";
      c.fillRect((n - wide) / 2, 96, wide, 56);
      c.fillStyle = "#fff";
      c.fillText(name, n / 2, 138, n - 16);
    }), depthTest: false }));
    tag.position.y = 1.85;
    tag.scale.set(1.3, 1.3, 1);
    g.add(tag);
  }
  return { g, legs };
}
type Person = ReturnType<typeof person>;
const freePerson = (p: Person) => p.g.traverse((o) => {
  const x = o as Mesh;
  x.geometry?.dispose();
  (x.material as MeshBasicMaterial | undefined)?.map?.dispose();
  (x.material as Material | undefined)?.dispose();
});

export class ColdScene {
  readonly camera = new PerspectiveCamera(50, 1, 0.05, 200);
  /** Übersicht: Blickpunkt, Abstand, Drehung, Neigung */
  view = { x: 4, z: 3, far: 11, turn: 0.55, tilt: 0.95 };
  /** Rundgang: Standort und Blick */
  me = { x: 6.5, z: 5, yaw: 0.9, pitch: -0.12 };
  /** Tempo in Metern pro Sekunde, Drehung über die Pfeiltasten, Schrittfolge */
  private speed = { x: 0, z: 0 };
  private spin = 0;
  private stride = 0;
  private sway = 0;
  private calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private boxes = new BoxGeometry(1, 1, 1);
  private tubes = new CylinderGeometry(0.5, 0.5, 1, 14);
  private lit: Record<Shape, Batch>;
  private glow: Batch;
  private lamps: Lamp[] = [];
  private zone: Batch;
  private room = new Group();
  private roomOf = -1;
  private walkOnly = new Group();
  private ceiling: MeshBasicMaterial[] = [];
  private cables: Mesh | null = null;
  private cableSize: number[] = [];
  private cableLit: boolean[] = [];
  private cableMat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  private wire: Mesh | null = null;
  private wireKey = "";
  private sky = new HemisphereLight(0xffffff, 0x6b7380, 1.7);
  private sun = new DirectionalLight(0xfff4e0, 2);
  private torch = new SpotLight(0xfff2d0, 0, 14, 0.5, 0.5, 1.2);
  private alarm = new PointLight(0xff3020, 0, 14, 1.2);
  private edges = new EdgesGeometry(this.boxes);
  private frames: LineSegments[] = [];
  private signs: Sprite[] = [];
  private wind: Points;
  private staff: Person[] = [];
  private routes: { key: string; path: [number, number][] }[] = [];
  private crowd = new Map<number, Person & { x: number; z: number; yaw: number }>();
  private keyDev = "";
  private keyCab = "";
  private keyZone = "";
  private time = 0;
  private blinkAt = 0;
  private light = 1;
  private slow = 0;
  private world: CaWorld | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.camera.rotation.order = "YXZ";
    const std = () => new MeshStandardMaterial({ roughness: 0.62, metalness: 0.12 });
    this.lit = { box: this.batch(this.boxes, std(), 1024), cyl: this.batch(this.tubes, std(), 128) };
    this.glow = this.batch(this.boxes, new MeshBasicMaterial(), 512);
    this.zone = this.batch(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false }), 128);
    for (const b of [this.lit.box, this.lit.cyl]) b.mesh.castShadow = b.mesh.receiveShadow = true;
    const air = new BufferGeometry();
    air.setAttribute("position", new BufferAttribute(new Float32Array(1200 * 3), 3));
    this.wind = new Points(air, new PointsMaterial({ color: 0xa8e4ff, size: 0.05, transparent: true, opacity: 0.55, blending: AdditiveBlending, depthWrite: false }));
    this.wind.frustumCulled = false;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.02;
    this.scene.background = new Color("#12161d");
    this.camera.add(this.torch, this.torch.target);
    this.torch.position.set(0.15, -0.15, 0);
    this.torch.target.position.set(0, 0, -4);
    this.scene.add(this.sky, this.sun, this.sun.target, this.alarm, this.camera, this.room, this.walkOnly, this.wind);
  }

  // ---------------------------------------------------------------- Stapel
  private batch(geometry: BufferGeometry, material: Material, size: number): Batch {
    const mesh = new InstancedMesh(geometry, material, size);
    mesh.count = 0;
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return { mesh, size, n: 0 };
  }
  private put(b: Batch, matrix: Matrix4, c: Color) {
    if (b.n >= b.size) {
      // Doppelt so groß neu anlegen und den bisherigen Inhalt übernehmen
      const old = b.mesh;
      const mesh = new InstancedMesh(old.geometry, old.material, b.size * 2);
      mesh.instanceMatrix.array.set(old.instanceMatrix.array);
      mesh.setColorAt(0, color);
      if (old.instanceColor) mesh.instanceColor!.array.set(old.instanceColor.array);
      Object.assign(mesh, { castShadow: old.castShadow, receiveShadow: old.receiveShadow, frustumCulled: false });
      this.scene.add(mesh);
      this.scene.remove(old);
      old.dispose();
      b.mesh = mesh;
      b.size *= 2;
    }
    b.mesh.setMatrixAt(b.n, matrix);
    b.mesh.setColorAt(b.n, c);
    b.n++;
  }
  private seal(b: Batch) {
    b.mesh.count = b.n;
    b.mesh.instanceMatrix.needsUpdate = true;
    if (b.mesh.instanceColor) b.mesh.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- Raum
  private buildRoom(place: number, w: number, h: number) {
    for (const g of [this.room, this.walkOnly]) {
      g.traverse((o) => {
        const x = o as Mesh;
        x.geometry?.dispose();
        for (const mat of [x.material ?? []].flat() as MeshStandardMaterial[]) {
          mat.map?.dispose();
          mat.dispose();
        }
      });
      g.clear();
    }
    const floor = new Mesh(new PlaneGeometry(w, h).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: texture(128, floorPaint(place), [w, h]), roughness: 0.85 }));
    floor.position.set(w / 2, 0, h / 2);
    floor.receiveShadow = true;
    // Nur Rückseiten: Wände zwischen Kamera und Raum sind dadurch unsichtbar
    const wall = (len: number) => new MeshStandardMaterial({ map: texture(256, wallPaint(place), [len / 2, WALL / 2]), roughness: 0.9, side: BackSide });
    const plain = () => new MeshStandardMaterial({ color: ["#6e675f", "#d8d0c0", "#7c858e", "#eef2f5"][place], roughness: 1, side: BackSide });
    const walls = new Mesh(new BoxGeometry(w, WALL, h), [wall(h), wall(h), plain(), plain(), wall(w), wall(w)]);
    walls.position.set(w / 2, WALL / 2 - 0.01, h / 2);
    this.room.add(floor, walls);
    const block = (to: Group, x: number, y: number, z: number, sx: number, sy: number, sz: number, c: string, glow = false) => {
      const mesh = new Mesh(new BoxGeometry(sx, sy, sz), glow ? new MeshBasicMaterial({ color: c }) : new MeshStandardMaterial({ color: c, roughness: 0.8 }));
      mesh.position.set(x, y, z);
      to.add(mesh);
      return mesh;
    };
    // Sockelleiste, Lampen, Tor
    this.ceiling = [];
    block(this.room, w / 2, 0.06, 0.02, w, 0.12, 0.04, "#30363d");
    block(this.room, 0.02, 0.06, h / 2, 0.04, 0.12, h, "#30363d");
    for (let x = 2; x < w; x += 4) for (let z = 1.5; z < h; z += 3) this.ceiling.push(block(this.walkOnly, x, WALL - 0.05, z, 1.4, 0.05, 0.18, "#fffbe8", true).material as MeshBasicMaterial);
    const gate = place === 0 ? [2.4, "#a9b4bd"] as const : [1.6, "#5b6f85"] as const;
    for (let i = 0; i < 8; i++) block(this.walkOnly, w - 1.6, 0.15 + i * 0.29, h - 0.03, gate[0], 0.27, 0.05, gate[1]);
    if (place === 0) {
      // Garage: Fenster, Regal mit Kisten und ein Fahrrad gehören dazu
      block(this.room, w - 1.6, 1.75, 0.03, 1.2, 0.7, 0.04, "#e9eef2");
      block(this.room, w - 1.6, 1.75, 0.05, 1.1, 0.6, 0.03, "#8fc7ef", true);
      block(this.room, w - 1.6, 1.75, 0.07, 0.04, 0.6, 0.03, "#e9eef2");
      for (const y of [1.9, 2.4]) block(this.room, 0.16, y, h / 2 + 0.6, 0.3, 0.04, 2.2, "#8a6a45");
      [["#c98f52", 0], ["#3f7fbf", 0.5], ["#c98f52", 1], ["#b5483a", 1.6]].forEach(([c, z], i) => block(this.room, 0.17, i % 2 ? 2.56 : 2.05, h / 2 - 0.2 + Number(z), 0.24, 0.26, 0.34, String(c)));
    } else {
      const sign = ["", "#6d7f5b", "#3d6fa8", "#4fb3e8"][place];
      block(this.room, w / 2, 2.2, 0.04, 2.6, 0.5, 0.05, "#1c232b");
      for (let i = 0; i < 9; i++) block(this.room, w / 2 - 1 + i * 0.25, 2.2, 0.08, 0.14, i % 3 ? 0.18 : 0.3, 0.03, sign, true);
    }
    // Außenboden, damit der Raum nicht im Nichts schwebt
    const yard = new Mesh(new PlaneGeometry(160, 160).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: "#1b222b", roughness: 1 }));
    yard.position.set(w / 2, -0.06, h / 2);
    this.room.add(yard);
    this.sun.position.set(w * 0.75, 13, h + 5);
    this.sun.target.position.set(w / 2, 0, h / 2);
    const cam = this.sun.shadow.camera;
    const r = Math.hypot(w, h) / 2 + 2;
    Object.assign(cam, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 50 });
    cam.updateProjectionMatrix();
    this.alarm.position.set(w / 2, 2.6, h / 2);
    if (this.roomOf < 0) Object.assign(this.me, { x: w - 0.8, z: h - 0.8 });
    this.overview(w, h);
    this.roomOf = place;
  }
  /** Ganzen Raum zeigen */
  overview(w: number, h: number) {
    Object.assign(this.view, { x: w / 2, z: h / 2, far: 8, turn: 0.55, tilt: 0.88 });
    // So weit weg, bis alle Ecken im Bild sind
    const corners = [[0, 0], [w, 0], [0, h], [w, h]].flatMap(([x, z]) => [new Vector3(x, 0, z), new Vector3(x, x === w && z === h ? 0 : WALL, z)]);
    for (; this.view.far < 120; this.view.far *= 1.04) {
      this.place(false);
      this.camera.updateMatrixWorld();
      if (corners.every((c) => {
        const q = c.clone().project(this.camera);
        return Math.abs(q.x) < 0.97 && Math.abs(q.y) < 0.97;
      })) break;
    }
  }

  // ---------------------------------------------------------------- Geräte
  private buildDevices(w: CaWorld) {
    for (const b of [this.lit.box, this.lit.cyl, this.glow]) b.n = 0;
    this.lamps = [];
    for (const d of w.s.dev) this.device(d, w.info.get(d.i));
    for (const b of [this.lit.box, this.lit.cyl, this.glow]) this.seal(b);
    this.renderer.shadowMap.needsUpdate = true;
    // Warnschilder
    let n = 0;
    for (const d of w.s.dev) {
      const text = troubleIcon(d, w.info.get(d.i));
      if (!text) continue;
      const s = this.signs[n] ?? (this.signs[n] = new Sprite(new SpriteMaterial({ depthTest: false, transparent: true })));
      if (!s.parent) this.scene.add(s);
      s.visible = true;
      s.material.map = icon(text);
      s.material.needsUpdate = true;
      s.position.set(d.x + 0.5, H[caKind(d).id] + 0.45, d.y + 0.5);
      s.userData.y = s.position.y;
      n++;
    }
    for (; n < this.signs.length; n++) this.signs[n].visible = false;
  }
  private device(d: CaDev, x?: CaInfo) {
    const id = caKind(d).id;
    const h = H[id];
    const base = new Matrix4().compose(pos.set(d.x + 0.5, 0, d.y + 0.5), quat.setFromAxisAngle(up, TURN[d.d]), scale.set(1, 1, 1));
    const lay = (px: number, py: number, pz: number, sx: number, sy: number, sz: number, turn?: Quaternion) => m4.multiplyMatrices(base, local.compose(pos.set(px, py, pz), turn ?? quat.identity(), scale.set(sx, sy, sz)));
    const box = (px: number, py: number, pz: number, sx: number, sy: number, sz: number, c: string | Color) => this.put(this.lit.box, lay(px, py, pz, sx, sy, sz), color.set(c));
    const flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
    /** Scheibe oder Rohr nach vorn (flach) bzw. stehend */
    const cyl = (px: number, py: number, pz: number, r: number, len: number, c: string, stand = false) => this.put(this.lit.cyl, stand ? lay(px, py, pz, r * 2, len, r * 2) : lay(px, py, pz, r * 2, len, r * 2, flat), color.set(c));
    const lamp = (px: number, py: number, pz: number, sx: number, sy: number, c: string, blink = 0) => {
      this.put(this.glow, lay(px, py, pz, sx, sy, 0.012), color.set(c));
      this.lamps.push({ color: new Color(c), blink, phase: ((d.i * 7 + this.lamps.length * 13) % 29) / 29 });
    };
    const on = !!x?.on;
    const OFF = "#20262c";
    const state = !on ? OFF : d.f || (x?.why.length ?? 0) > 0 ? "#ff922b" : "#51cf66";

    if (d.m) {
      const slots = d.m.length;
      const dust = Math.min(1, d.u! / 1000);
      const shell = new Color("#23292f").lerp(new Color("#8d7d66"), dust * 0.6);
      box(-0.42, h / 2, 0, 0.05, h, 0.88, shell);
      box(0.42, h / 2, 0, 0.05, h, 0.88, shell);
      box(0, h - 0.03, 0, 0.88, 0.06, 0.88, shell);
      box(0, 0.05, 0, 0.88, 0.1, 0.88, shell);
      box(0, h / 2, -0.42, 0.8, h - 0.15, 0.03, "#14181c");
      for (let i = 0; i < 5; i++) box(0, 0.3 + (i * (h - 0.5)) / 4, -0.44, 0.7, 0.06, 0.02, "#39424b");
      const step = (h - 0.32) / slots;
      const run = !!x?.run;
      const led = !on || d.o ? OFF : run ? "#51cf66" : "#ff922b";
      d.m.forEach((code, i) => {
        const y = h - 0.2 - (i + 0.5) * step;
        if (!code) return box(0, y, 0.36, 0.76, step * 0.86, 0.02, new Color("#101418"));
        const bad = code < 0;
        const [type, gen] = [Math.floor(Math.abs(code) / 10) - 1, Math.abs(code) % 10];
        const body = new Color(["#5b6672", "#4b545e", "#59616b", "#707070", "#707070", "#3f5a6b"][type]).lerp(new Color("#e8edf2"), gen * 0.07).lerp(new Color("#8d7d66"), dust * 0.5);
        const face = 0.425;
        box(0, y, 0.02, 0.76, step * 0.88, 0.8, body);
        if (type === 1) {
          // Grafikmodul: Lüfter
          const r = Math.min(0.1, step * 0.36);
          for (const fx of [-0.24, 0, 0.24]) {
            cyl(fx - 0.06, y, face, r, 0.02, "#171b1f");
            cyl(fx - 0.06, y, face + 0.008, r * 0.35, 0.02, MODULE_COLORS[1]);
          }
        } else if (type === 2) for (let k = 0; k < 9; k++) box(-0.3 + k * 0.062, y, face, 0.035, step * 0.6, 0.02, k % 2 ? "#2b3138" : MODULE_COLORS[2]);
        else if (type === 5) {
          // Rack-Switch: Reihe von Buchsen
          for (let k = 0; k < 8; k++) box(-0.3 + k * 0.07, y - step * 0.05, face, 0.05, step * 0.32, 0.02, "#12181e");
          box(-0.055, y + step * 0.3, face, 0.56, step * 0.08, 0.02, "#22b8cf");
        } else if (type >= 3) {
          cyl(-0.26, y, face, Math.min(0.09, step * 0.34), 0.02, "#171b1f");
          // Je Stromanschluss eine Buchse
          for (const fx of type === 3 ? [0.02] : [-0.05, 0.13]) box(fx, y, face, type === 3 ? 0.22 : 0.14, step * 0.3, 0.03, MODULE_COLORS[3]);
        } else {
          for (let k = 0; k < 4; k++) box(-0.27 + k * 0.15, y, face, 0.12, step * 0.56, 0.015, "#2b3138");
          box(-0.045, y - step * 0.36, face, 0.6, step * 0.08, 0.02, MODULE_COLORS[0]);
        }
        if (!bad && caOff(d, i)) return;
        lamp(0.31, y + step * 0.18, face + 0.01, 0.035, 0.03, bad ? "#ff3b30" : led, bad ? 3 : run ? 4 + (i % 3) : 0);
        lamp(0.31, y - step * 0.18, face + 0.01, 0.035, 0.03, bad ? "#ff3b30" : run && type < 2 ? "#74c0fc" : OFF, run && !bad ? 9 : 0);
      });
      // Leiste oben: Farbe der Aufgabe
      lamp(0, h - 0.09, 0.45, 0.7, 0.035, run ? USE_COLORS[d.s!] : OFF);
      return;
    }
    if (id === "feed") {
      box(0, h / 2, -0.25, 0.8, h, 0.4, "#8e979f");
      box(0, h / 2 + 0.1, -0.04, 0.68, h - 0.45, 0.03, "#a7b0b8");
      box(0, 1.2, -0.02, 0.2, 0.2, 0.02, "#ffd43b");
      for (let i = 0; i < 4; i++) box(-0.2 + i * 0.13, 0.65, -0.01, 0.07, 0.16, 0.05, i ? "#2f353b" : "#c92a2a");
      lamp(0.25, 1.45, -0.02, 0.06, 0.06, state);
    } else if (id === "router") {
      box(0, 0.4, -0.2, 0.8, 0.8, 0.5, "#8a6a45");
      box(0, 0.4, 0.06, 0.7, 0.7, 0.02, "#9c7a52");
      box(0, 0.9, -0.2, 0.6, 0.12, 0.35, "#f1f3f5");
      for (const ax of [-0.24, 0, 0.24]) box(ax, 1.1, -0.33, 0.025, 0.32, 0.025, "#2b3138");
      for (let i = 0; i < 5; i++) lamp(-0.2 + i * 0.1, 0.9, -0.018, 0.03, 0.03, "#51cf66", 3 + i);
    } else if (id === "cooler" || id === "bigcooler") {
      const big = id === "bigcooler";
      box(0, h / 2, 0, 0.9, h, 0.75, "#eef2f5");
      box(0, 0.06, 0.01, 0.92, 0.12, 0.77, "#5b6670");
      for (let i = 0; i < 9; i++) box(0, h * 0.52 + i * 0.075, 0.385, 0.74, 0.035, 0.03, "#9fb0bf");
      for (const fx of big ? [-0.2, 0.2] : [0]) {
        cyl(fx, h * 0.27, 0.385, big ? 0.18 : 0.26, 0.03, "#2f3942");
        cyl(fx, h * 0.27, 0.4, big ? 0.06 : 0.08, 0.03, "#cfd8df");
      }
      lamp(0.28, h - 0.13, 0.38, 0.22, 0.09, on && !d.f ? "#66d9ff" : d.f ? "#ff3b30" : OFF, d.f ? 3 : 0);
      if (big) box(0, h + 0.03, 0, 0.7, 0.06, 0.5, "#4dabf7");
    } else if (id === "chiller") {
      box(0, 0.1, 0, 0.95, 0.2, 0.9, "#37424d");
      for (const fx of [-0.24, 0.24]) {
        cyl(fx, 1.05, -0.1, 0.21, 1.7, "#3b8ea5", true);
        cyl(fx, 1.92, -0.1, 0.16, 0.08, "#cfd8df", true);
      }
      box(0, 0.75, 0.3, 0.8, 1.05, 0.24, "#dfe6eb");
      for (let i = 0; i < 4; i++) cyl(-0.27 + i * 0.18, 0.5, 0.43, 0.05, 0.08, "#35d6c8");
      lamp(0, 1.08, 0.425, 0.4, 0.12, on && !d.f ? "#66d9ff" : d.f ? "#ff3b30" : OFF, d.f ? 3 : 0);
    } else if (id === "pdu" || id === "bigpdu" || id === "busbar") {
      const ports = CA_KINDS[d.k].out[0];
      const tint = id === "pdu" ? "#f5b82e" : id === "bigpdu" ? "#f08c00" : "#c2571a";
      box(0, h / 2, 0, 0.72, h, 0.5, "#39424b");
      box(0, h - 0.06, 0, 0.76, 0.12, 0.54, tint);
      for (let i = 0; i < ports; i++) box(-0.22 + (i % 3) * 0.22, h - 0.3 - Math.floor(i / 3) * 0.18, 0.255, 0.13, 0.12, 0.02, "#f1f3f5");
      box(0, 0.16, 0.255, 0.5, 0.14, 0.03, d.o ? "#c92a2a" : "#1c2127");
      lamp(0.3, h - 0.06, 0.275, 0.06, 0.05, d.o ? "#ff3b30" : state, d.o ? 3 : 0);
    } else if (id === "switch" || id === "bigswitch") {
      const rows = id === "switch" ? 2 : 6;
      box(0, h / 2, -0.05, 0.8, h, 0.6, "#2b3138");
      box(0, h - 0.05, -0.05, 0.84, 0.1, 0.64, "#3b8ef0");
      for (let r = 0; r < rows; r++) {
        const y = h - 0.24 - r * 0.2;
        box(0, y, 0.26, 0.7, 0.14, 0.02, "#4a545e");
        for (let i = 0; i < 6; i++) lamp(-0.26 + i * 0.105, y, 0.275, 0.05, 0.035, d.f ? "#ff3b30" : on ? (x?.net ? "#51cf66" : "#ff922b") : OFF, on ? (d.f ? 0 : 5 + ((i + r) % 5)) : 0);
      }
    } else if (id === "ups" || id === "bigups") {
      box(0, h / 2, 0, 0.75, h, 0.7, "#1f252b");
      const full = d.b! / (CA_KINDS[d.k].cap * CA_KINDS[d.k].secs! * CA_HZ);
      for (let i = 0; i < 5; i++) lamp(0, 0.25 + i * (h - 0.4) * 0.2, 0.355, 0.4, 0.09, full > i / 5 + 0.02 ? (full < 0.35 ? "#ff6b4a" : "#69db7c") : OFF);
    } else {
      const big = id === "biggenerator";
      box(0, 0.1, 0, 0.95, 0.2, 0.9, "#2b3138");
      box(0, h * 0.5, -0.05, 0.85, h * 0.7, 0.7, big ? "#2f6f4e" : "#b5483a");
      for (let i = 0; i < 6; i++) box(-0.12, h * 0.3 + i * 0.09, 0.31, 0.45, 0.04, 0.02, "#1c2127");
      cyl(0.28, h * 0.9, -0.2, 0.06, h * 0.4, "#8e979f", true);
      lamp(0.28, h * 0.62, 0.31, 0.12, 0.12, d.o ? "#51cf66" : OFF, d.o ? 6 : 0);
    }
  }

  // ---------------------------------------------------------------- Kabel
  private path(a: { x: number; y: number; h: number }, b: { x: number; y: number; h: number }, type: number, lane: number) {
    const top = 2.45 + type * 0.13 + lane * 0.02;
    const off = (lane - 2) * 0.045;
    const [ax, az, bx, bz] = [a.x + 0.5 + off, a.y + 0.35 + type * 0.1, b.x + 0.5 + off, b.y + 0.35 + type * 0.1];
    const points = [new Vector3(ax, a.h, az), new Vector3(ax, top, az), new Vector3(bx, top, az), new Vector3(bx, top, bz), new Vector3(bx, b.h, bz)].filter((p, i, all) => !i || p.distanceTo(all[i - 1]) > 0.02);
    const curve = new CurvePath<Vector3>();
    let from = points[0];
    for (let i = 1; i < points.length; i++) {
      const p = points[i];
      const next = points[i + 1];
      if (!next) {
        curve.add(new LineCurve3(from, p));
        break;
      }
      const r = Math.min(0.14, p.distanceTo(from) / 2, p.distanceTo(next) / 2);
      const [q, e] = [p.clone().lerp(from, r / p.distanceTo(from)), p.clone().lerp(next, r / p.distanceTo(next))];
      curve.add(new LineCurve3(from, q));
      curve.add(new QuadraticBezierCurve3(q, p, e));
      from = e;
    }
    return new TubeGeometry(curve as never, Math.max(12, Math.min(70, Math.round(curve.getLength() * 7))), type === 2 ? 0.04 : 0.022, 5);
  }
  private tint(g: BufferGeometry, c: Color) {
    const n = g.attributes.position.count;
    const list = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(list, i * 3);
    g.setAttribute("color", new BufferAttribute(list, 3));
    return g;
  }
  private buildCables(w: CaWorld) {
    if (this.cables) {
      this.scene.remove(this.cables);
      this.cables.geometry.dispose();
      this.cables = null;
    }
    const at = (id: number) => {
      const d = w.byId.get(id)!;
      return { x: d.x, y: d.y, h: H[caKind(d).id] - 0.02 };
    };
    const list = w.s.cab.map(([type, a, b], i) => this.tint(this.path(at(a), at(b), type, i % 5), new Color(CABLE_COLORS[type])));
    this.cableSize = list.map((g) => g.attributes.position.count);
    this.cableLit = list.map(() => true);
    if (!list.length) return;
    this.cables = new Mesh(mergeGeometries(list), this.cableMat);
    list.forEach((g) => g.dispose());
    this.cables.frustumCulled = false;
    this.scene.add(this.cables);
  }

  /** Ausgefallene Kabel grau. Nur umfärben: Neu bauen dauert in großen Räumen mehrere Bilder lang, das ruckelt beim Laufen */
  private lightCables(w: CaWorld) {
    if (!this.cables) return;
    const colors = this.cables.geometry.attributes.color as BufferAttribute;
    const plugged = new Set(caPlugged(w));
    let at = 0;
    w.s.cab.forEach((cable, i) => {
      const [type, a] = cable;
      const x = w.info.get(a);
      const lit = plugged.has(cable) && !!(type === 1 ? x?.net : x?.on);
      if (lit !== this.cableLit[i]) {
        this.cableLit[i] = lit;
        color.set(CABLE_COLORS[type]);
        if (!lit) color.lerp(new Color("#4a4f55"), 0.75);
        for (let k = at; k < at + this.cableSize[i]; k++) color.toArray(colors.array, k * 3);
        colors.needsUpdate = true;
      }
      at += this.cableSize[i];
    });
  }

  // ---------------------------------------------------------------- Personen
  /** Weg über freie Felder, nur fürs Auge */
  private route(w: CaWorld, from: [number, number], to: CaDev): [number, number][] {
    const p = caPlace(w.s);
    const n = p.w * p.h;
    const id = (x: number, y: number) => y * p.w + x;
    const prev = new Int32Array(n).fill(-1);
    const start = id(Math.min(p.w - 1, from[0]), Math.min(p.h - 1, from[1]));
    const open = [start];
    prev[start] = start;
    const goal = new Set<number>();
    for (let k = 0; k < 4; k++) {
      const [x, y] = [to.x + CA_DX[k], to.y + CA_DY[k]];
      if (x >= 0 && y >= 0 && x < p.w && y < p.h && !caAt(w, x, y)) goal.add(id(x, y));
    }
    const face = id(to.x + CA_DX[to.d], to.y + CA_DY[to.d]);
    if (goal.has(face)) goal.clear(), goal.add(face);
    let end = -1;
    for (let i = 0; i < open.length && end < 0; i++) {
      const at = open[i];
      if (goal.has(at)) end = at;
      for (let k = 0; k < 4; k++) {
        const [x, y] = [(at % p.w) + CA_DX[k], Math.floor(at / p.w) + CA_DY[k]];
        if (x < 0 || y < 0 || x >= p.w || y >= p.h || prev[id(x, y)] >= 0 || caAt(w, x, y)) continue;
        prev[id(x, y)] = at;
        open.push(id(x, y));
      }
    }
    if (end < 0) return [from, [to.x, to.y]];
    const out: [number, number][] = [];
    for (let at = end; ; at = prev[at]) {
      out.unshift([at % p.w, Math.floor(at / p.w)]);
      if (at === start) break;
    }
    return out;
  }
  private stand(p: Person, x: number, z: number, yaw: number, moving: boolean) {
    p.g.position.set(x, 0, z);
    p.g.rotation.y = yaw;
    const swing = moving ? Math.sin(this.time * 9) * 0.5 : 0;
    p.legs[0].rotation.x = swing;
    p.legs[1].rotation.x = -swing;
  }
  private people(f: FrameState) {
    const { w } = f;
    const crew = w.s.staff;
    while (this.staff.length > crew.length) {
      const p = this.staff.pop()!;
      this.scene.remove(p.g);
      freePerson(p);
    }
    const looks = ["#e8590c", "#1c7ed6", "#2f9e44", "#7048e8"];
    crew.forEach((c, i) => {
      let p = this.staff[i];
      if (!p || p.g.userData.r !== c.r) {
        if (p) {
          this.scene.remove(p.g);
          freePerson(p);
        }
        p = this.staff[i] = person(looks[c.r]);
        p.g.userData.r = c.r;
        this.scene.add(p.g);
      }
      const target = c.to ? w.byId.get(c.to) : undefined;
      if (!target) {
        const spot = this.routes[i]?.path.at(-1);
        const [x, y] = spot ?? [Math.min(caPlace(w.s).w - 1, 1 + i), caPlace(w.s).h - 1];
        this.stand(p, x + 0.5 + (i % 3) * 0.2 - 0.2, y + 0.5, p.g.rotation.y, false);
        return;
      }
      const key = `${c.to},${c.of},${c.x},${c.y}`;
      if (this.routes[i]?.key !== key) this.routes[i] = { key, path: this.route(w, this.routes[i]?.path.at(-1) ?? [c.x, c.y], target) };
      const path = this.routes[i].path;
      const work = CA_STAFF[c.r].id === "technician" ? 40 : 20;
      const done = c.of - c.n + f.part;
      const far = Math.min(1, done / Math.max(1, c.of - work)) * (path.length - 1);
      const k = Math.min(path.length - 2, Math.floor(far));
      const [a, b] = [path[Math.max(0, k)], path[Math.max(0, k) + 1] ?? path[Math.max(0, k)]];
      const part = Math.max(0, far - Math.max(0, k));
      const walking = far < path.length - 1;
      const look = walking ? [b[0] - a[0], b[1] - a[1]] : [target.x - path.at(-1)![0], target.y - path.at(-1)![1]];
      this.stand(p, a[0] + (b[0] - a[0]) * part + 0.5, a[1] + (b[1] - a[1]) * part + 0.5, Math.atan2(look[0], look[1]), walking);
    });
    const seen = new Set(f.people.map((x) => x.seat));
    for (const [seat, p] of this.crowd) if (!seen.has(seat)) {
      this.scene.remove(p.g);
      freePerson(p);
      this.crowd.delete(seat);
    }
    for (const o of f.people) {
      const [x, z, yaw] = [o.pos[0] / 100, o.pos[1] / 100, o.pos[2] / 100];
      let p = this.crowd.get(o.seat);
      if (!p) {
        p = { ...person(o.color, o.name), x, z, yaw };
        this.crowd.set(o.seat, p);
        this.scene.add(p.g);
      }
      const far = Math.hypot(x - p.x, z - p.z);
      const step = far > 6 ? 1 : Math.min(1, (f.dt * 2.4) / Math.max(0.01, far));
      p.x += (x - p.x) * step;
      p.z += (z - p.z) * step;
      p.yaw = yaw;
      this.stand(p, p.x, p.z, yaw + Math.PI, far > 0.05);
    }
  }

  // ---------------------------------------------------------------- Bild
  resize(width: number, height: number) {
    this.renderer.setPixelRatio(this.slow > 40 ? 1 : Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }
  /** Schiebt einen Kreis (Schultern) aus Wänden und Geräten heraus. So gleitet man an Kanten und um Ecken, statt hängen zu bleiben */
  private free(x: number, z: number): [number, number] {
    const p = caPlace(this.world!.s);
    // Zweimal: Aus dem einen Gerät geschoben, kann man im nächsten stehen
    for (let n = 0; n < 2; n++) {
      const [cx, cz] = [Math.floor(x), Math.floor(z)];
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const d = caAt(this.world!, cx + dx, cz + dz);
        if (!d) continue;
        const [ox, oz] = [x - Math.max(d.x, Math.min(d.x + 1, x)), z - Math.max(d.y, Math.min(d.y + 1, z))];
        const far = Math.hypot(ox, oz);
        // Wer von einem Gerät überbaut wurde (Abstand 0), darf hinaus
        if (!far || far >= BODY) continue;
        x += (ox / far) * (BODY - far);
        z += (oz / far) * (BODY - far);
      }
    }
    return [Math.max(BODY, Math.min(p.w - BODY, x)), Math.max(BODY, Math.min(p.h - BODY, z))];
  }
  private blocked(x: number, z: number) {
    const [fx, fz] = this.free(x, z);
    return !!caAt(this.world!, Math.floor(x), Math.floor(z)) || Math.hypot(fx - x, fz - z) > 0.01;
  }
  /** Ein Bild im Rundgang: vor/zurück, seitlich, drehen (je -1 bis 1). Auch im Stand aufrufen, damit der Schritt ausläuft */
  walk(forward: number, side: number, turn: number, dt: number, fast: boolean) {
    if (!this.world) return;
    this.spin += (turn * 2.2 - this.spin) * (1 - Math.exp(-dt * 12));
    this.me.yaw += this.spin * dt;
    const top = (fast ? 5.2 : 3.1) / Math.max(1, Math.hypot(forward, side));
    const [sin, cos] = [Math.sin(this.me.yaw), Math.cos(this.me.yaw)];
    // Anlaufen und Abbremsen dauern gut eine Zehntelsekunde
    const ease = 1 - Math.exp(-dt * (forward || side ? 11 : 14));
    const go = this.speed;
    go.x += ((-sin * forward + cos * side) * top - go.x) * ease;
    go.z += ((-cos * forward - sin * side) * top - go.z) * ease;
    if (!forward && !side && Math.hypot(go.x, go.z) < 0.02) go.x = go.z = 0;
    const from = { ...this.me };
    const parts = Math.max(1, Math.ceil((Math.hypot(go.x, go.z) * dt) / 0.1));
    for (let i = 0; i < parts; i++) [this.me.x, this.me.z] = this.free(this.me.x + (go.x * dt) / parts, this.me.z + (go.z * dt) / parts);
    const [dx, dz] = [this.me.x - from.x, this.me.z - from.z];
    // An der Wand bleibt nur das Tempo, mit dem es wirklich weitergeht
    if (dt > 0 && Math.hypot(dx, dz) < Math.hypot(go.x, go.z) * dt * 0.98) Object.assign(go, { x: dx / dt, z: dz / dt });
    // Kaum merkliches Auf und Ab, ein Schritt je 80 cm
    const way = Math.hypot(dx, dz);
    this.stride += way / 0.8;
    this.sway += ((this.calm ? 0 : Math.min(1, way / Math.max(dt, 0.001) / 3)) * 0.014 - this.sway) * (1 - Math.exp(-dt * 8));
  }
  /** Freier Platz, der dem jetzigen am nächsten liegt: beim Umschalten auf den Rundgang kann dort ein Gerät stehen */
  enter() {
    Object.assign(this.speed, { x: 0, z: 0 });
    this.spin = this.sway = 0;
    if (!this.world || !this.blocked(this.me.x, this.me.z)) return;
    const p = caPlace(this.world.s);
    let best = Infinity;
    const from = { ...this.me };
    for (let x = 0; x < p.w; x++) for (let y = 0; y < p.h; y++) {
      const far = Math.hypot(x + 0.5 - from.x, y + 0.5 - from.z);
      if (far >= best || this.blocked(x + 0.5, y + 0.5)) continue;
      best = far;
      Object.assign(this.me, { x: x + 0.5, z: y + 0.5 });
    }
  }
  look(dx: number, dy: number) {
    this.me.yaw -= dx;
    this.me.pitch = Math.max(-1.4, Math.min(1.3, this.me.pitch - dy));
  }
  private place(walk: boolean) {
    // Im breiten Bild weniger Höhe, sonst zieht der Rand in die Länge und das Umsehen wirkt zu schnell
    const fov = walk ? Math.min(62, (Math.atan(WIDE / this.camera.aspect) * 360) / Math.PI) : 32;
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    if (walk) {
      this.camera.position.set(this.me.x, 1.6 + Math.sin(this.stride * 2 * Math.PI) * this.sway, this.me.z);
      this.camera.rotation.set(this.me.pitch, this.me.yaw, 0);
      return;
    }
    const v = this.view;
    const flat = Math.cos(v.tilt) * v.far;
    this.camera.position.set(v.x + Math.sin(v.turn) * flat, Math.sin(v.tilt) * v.far, v.z + Math.cos(v.turn) * flat);
    this.camera.lookAt(v.x, 0.6, v.z);
  }
  /** Was liegt unter dem Zeiger? Koordinaten von -1 bis 1 */
  pick(nx: number, ny: number, reach = 99): Hit {
    const w = this.world;
    if (!w) return {};
    this.camera.updateMatrixWorld();
    const o = this.camera.position;
    const dir = new Vector3(nx, ny, 0.5).unproject(this.camera).sub(o).normalize();
    let best = dir.y < 0 ? -o.y / dir.y : Infinity;
    let hit: Hit = {};
    if (best < reach) {
      const [x, y] = [Math.floor(o.x + dir.x * best), Math.floor(o.z + dir.z * best)];
      if (x >= 0 && y >= 0 && x < caPlace(w.s).w && y < caPlace(w.s).h) hit = { cell: [x, y] };
    }
    for (const d of w.s.dev) {
      const h = H[caKind(d).id];
      let [near, far] = [0, Math.min(best, reach)];
      for (const [from, step, lo, hi] of [[o.x, dir.x, d.x + 0.05, d.x + 0.95], [o.y, dir.y, 0, h], [o.z, dir.z, d.y + 0.05, d.y + 0.95]]) {
        const [a, b] = step ? [(lo - from) / step, (hi - from) / step] : from >= lo && from <= hi ? [-Infinity, Infinity] : [Infinity, -Infinity];
        near = Math.max(near, Math.min(a, b));
        far = Math.min(far, Math.max(a, b));
      }
      if (near > far) continue;
      best = near;
      hit = { dev: d, cell: [d.x, d.y] };
      if (!d.m) continue;
      const slot = Math.floor((h - 0.2 - (o.y + dir.y * near)) / ((h - 0.32) / d.m.length));
      if (slot >= 0 && slot < d.m.length) hit.slot = slot;
    }
    return hit;
  }
  private frame3(i: number, d: Pick<CaDev, "k" | "x" | "y">, c: string) {
    const f = this.frames[i] ?? (this.frames[i] = new LineSegments(this.edges, new LineBasicMaterial({ transparent: true })));
    if (!f.parent) this.scene.add(f);
    const h = H[CA_KINDS[d.k].id];
    f.visible = true;
    f.material = f.material as LineBasicMaterial;
    (f.material as LineBasicMaterial).color.set(c);
    f.position.set(d.x + 0.5, h / 2 + 0.01, d.y + 0.5);
    f.scale.set(0.96, h + 0.03, 0.96);
  }
  private zones(f: FrameState) {
    const { w } = f;
    const all = f.air ? w.s.dev.filter((d) => caKind(d).zone) : w.s.dev.filter((d) => caKind(d).zone && d.i === f.hover);
    const g = f.ghost && CA_KINDS[f.ghost.k].zone ? f.ghost : null;
    const hot = f.air ? w.s.dev.filter((d) => d.m && w.info.get(d.i)!.watt) : [];
    const key = JSON.stringify([all.map((d) => [d.x, d.y, d.d, d.k, w.info.get(d.i)!.on && !d.f]), g, hot.map((d) => [d.x, d.y, d.d, Math.round(d.T! / 200)]), f.ghost && caIsRackKind(f.ghost.k) ? f.ghost : 0, w.s.place]);
    if (key === this.keyZone) return;
    this.keyZone = key;
    const b = this.zone;
    b.n = 0;
    const p = caPlace(w.s);
    const paint = (x: number, y: number, c: string, lift = 0) => {
      if (x < 0 || y < 0 || x >= p.w || y >= p.h) return;
      this.put(b, m4.compose(pos.set(x + 0.5, 0.012 + lift, y + 0.5), quat.identity(), scale.set(0.96, 1, 0.96)), color.set(c));
    };
    for (const d of all) for (const [x, y] of caZone(caKind(d), d.x, d.y, d.d)) paint(x, y, w.info.get(d.i)!.on && !d.f ? "#22b8ff" : "#6b7680");
    if (g) for (const [x, y] of caZone(CA_KINDS[g.k], g.x, g.y, g.d)) paint(x, y, "#22b8ff", 0.004);
    for (const d of hot) paint(d.x - CA_DX[d.d], d.y - CA_DY[d.d], d.T! > 3500 ? "#ff3b1f" : "#ff9a3d", 0.008);
    // Beim Aufstellen eines Racks: vorn blau (saugt an), hinten rot (bläst aus)
    if (f.ghost && caIsRackKind(f.ghost.k)) {
      paint(f.ghost.x + CA_DX[f.ghost.d], f.ghost.y + CA_DY[f.ghost.d], "#22b8ff", 0.004);
      paint(f.ghost.x - CA_DX[f.ghost.d], f.ghost.y - CA_DY[f.ghost.d], "#ff6b3d", 0.004);
    }
    this.seal(b);
  }
  private breeze(w: CaWorld) {
    const list = this.wind.geometry.attributes.position as BufferAttribute;
    let n = 0;
    for (const d of w.s.dev) {
      const k = caKind(d);
      if (!k.zone || d.f || !w.info.get(d.i)?.on) continue;
      for (let i = 0; i < 14 && n < 1200; i++) {
        const way = (this.time * 0.35 + i / 14 + ((d.i * 37) % 100) / 100) % 1;
        const side = (((i * 53 + d.i * 17) % 100) / 100 - 0.5) * k.zone[1] * Math.min(1, 0.25 + way);
        const far = 0.4 + way * k.zone[0];
        list.setXYZ(n++, d.x + 0.5 + CA_DX[d.d] * far - CA_DY[d.d] * side, 0.35 + ((i * 29) % 100) / 70 + Math.sin(this.time + i) * 0.05, d.y + 0.5 + CA_DY[d.d] * far + CA_DX[d.d] * side);
      }
    }
    this.wind.geometry.setDrawRange(0, n);
    list.needsUpdate = true;
  }
  draw(f: FrameState) {
    const { w } = f;
    this.world = w;
    this.time += f.dt;
    const p = caPlace(w.s);
    if (this.roomOf !== w.s.place) this.buildRoom(w.s.place, p.w, p.h);
    const state = (d: CaDev) => {
      const x = w.info.get(d.i)!;
      return `${d.i},${d.k},${d.x},${d.y},${d.d},${d.f},${d.o},${d.s},${d.m?.join(".")},${d.p ?? 0}.${d.z ?? 0},${Math.floor((d.u ?? 0) / 120)},${d.b === undefined ? "" : Math.ceil((d.b * 5) / (caKind(d).cap * caKind(d).secs! * CA_HZ))},${x.on ? 1 : 0}${x.net ? 1 : 0}${x.run ? 1 : 0}${troubleIcon(d, x) ?? ""}`;
    };
    const keyDev = w.s.dev.map(state).join("|");
    if (keyDev !== this.keyDev) {
      this.keyDev = keyDev;
      this.buildDevices(w);
    }
    const keyCab = `${w.s.cab.join("|")}/${w.s.dev.map((d) => `${d.x},${d.y}`).join("|")}`;
    if (keyCab !== this.keyCab) {
      this.keyCab = keyCab;
      this.buildCables(w);
    }
    this.lightCables(w);
    // Lämpchen blinken zehnmal pro Sekunde weiter
    if (this.time > this.blinkAt) {
      this.blinkAt = this.time + 0.1;
      this.lamps.forEach((l, i) => {
        if (!l.blink) return;
        const lit = (Math.sin((this.time * l.blink + l.phase * 6.3) * 2.1) + Math.sin(this.time * l.blink * 1.37 + l.phase * 20)) > -0.5;
        this.glow.mesh.setColorAt(i, lit ? l.color : color.copy(l.color).multiplyScalar(0.22));
      });
      if (this.glow.mesh.instanceColor) this.glow.mesh.instanceColor.needsUpdate = true;
    }
    // Licht: bei Stromausfall dunkel, Notlicht und Taschenlampe
    const bright = w.sum.mains ? 1 : f.walk ? 0.05 : 0.2;
    this.light += (bright - this.light) * Math.min(1, f.dt * 5);
    this.sky.intensity = 1.7 * this.light;
    this.sun.intensity = 2 * this.light;
    this.alarm.intensity = w.sum.mains ? 0 : 7 + Math.sin(this.time * 4) * 4;
    this.torch.intensity = f.walk && !w.sum.mains ? 26 : 0;
    this.walkOnly.visible = f.walk;
    for (const c of this.ceiling) c.color.set("#fffbe8").multiplyScalar(this.light);
    for (const s of this.signs) if (s.visible) {
      s.position.y = s.userData.y + Math.sin(this.time * 3 + s.position.x) * 0.05;
      const k = f.walk ? 0.32 : 0.62;
      s.material.depthTest = f.walk;
      s.scale.set(k, k, 1);
    }
    let n = 0;
    for (const id of f.marks) if (w.byId.get(id)) this.frame3(n++, w.byId.get(id)!, "#ffd43b");
    const hover = f.hover !== null ? w.byId.get(f.hover) : undefined;
    if (hover) this.frame3(n++, hover, "#ffffff");
    if (f.ghost) this.frame3(n++, f.ghost, f.ghost.ok ? "#51cf66" : "#ff4d3d");
    for (; n < this.frames.length; n++) this.frames[n].visible = false;
    this.drawWire(f);
    this.zones(f);
    this.breeze(w);
    this.people(f);
    this.place(f.walk);
    this.renderer.render(this.scene, this.camera);
    // Langsame Geräte: weniger Bildpunkte, keine Schatten
    if (this.slow <= 40) {
      this.slow = Math.max(0, this.slow + (f.dt > 0.045 ? 1 : -1));
      if (this.slow > 40) {
        this.renderer.setPixelRatio(1);
        this.renderer.shadowMap.enabled = false;
        this.sun.castShadow = false;
      }
    }
  }
  private drawWire(f: FrameState) {
    const from = f.wire ? f.w.byId.get(f.wire.from) : undefined;
    const key = from && f.wire!.to ? JSON.stringify([f.wire, from.x, from.y]) : "";
    if (key === this.wireKey) return;
    this.wireKey = key;
    if (this.wire) {
      this.scene.remove(this.wire);
      this.wire.geometry.dispose();
      this.wire = null;
    }
    if (!key) return;
    const [x, y] = f.wire!.to!;
    const there = caAt(f.w, x, y);
    const g = this.path({ x: from!.x, y: from!.y, h: H[caKind(from!).id] }, { x, y, h: there ? H[caKind(there).id] : 0.05 }, f.wire!.type, 2);
    this.wire = new Mesh(this.tint(g, new Color(f.wire!.ok ? CABLE_COLORS[f.wire!.type] : "#ff4d3d")), this.cableMat);
    this.wire.frustumCulled = false;
    this.scene.add(this.wire);
  }
  dispose() {
    for (const p of [...this.staff, ...this.crowd.values()]) freePerson(p);
    this.scene.traverse((o) => {
      const x = o as Mesh;
      x.geometry?.dispose();
      for (const mat of [x.material ?? []].flat() as MeshBasicMaterial[]) {
        mat.map?.dispose();
        mat.dispose();
      }
      if (o instanceof InstancedMesh) o.dispose();
    });
    icons.clear();
    this.cableMat.dispose();
    this.renderer.dispose();
  }
}
const caIsRackKind = (k: number) => caIsRack({ k });
