// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Altgeld in 3D (three.js): fünf Tresorräume im Art-déco-Stil hintereinander, Haufen aus Münzen und Scheinen,
 * Schmelze, Konfettimühle, Lieferschächte, Drohnen und die Mitspielenden. Alles ist aus einfachen Körpern und
 * selbst gemalten Mustern gebaut. Diese Datei wird erst geladen, wenn das Spiel startet.
 *
 * Die Haufen bestehen aus einer Fläche je Teil (Höhe = Stück auf dem Feld) und lose daraufliegenden Stücken.
 */
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, DynamicDrawUsage, Euler, Fog, Group,
  HemisphereLight, InstancedMesh, type Material, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshPhongMaterial, Object3D, PerspectiveCamera, PlaneGeometry, PointLight, Quaternion, RingGeometry, Scene, SphereGeometry,
  Sprite, SpriteMaterial, SRGBColorSpace, TorusGeometry, Vector3, WebGLRenderer, type WebGLRenderTarget,
} from "three";
import { Dust, fineEdge, fineFace, fineFloor, fineHeap, fineWall, lightCone, noise, paint, refine, reflections, Shade, sized } from "./vault-fine";
import { vtCellAt, vtCellPos, vtDrones, vtEmpty, vtIntake, vtLevelOf, VT_LEVELS, vtPartOf, vtReach, VtRun, VT_SIDE, vtSite, vtSpeed, VT_STEP, vtTube } from "@docmost/editor-ext";

const AREA = VT_SIDE * VT_SIDE;
const HALF = VT_SIDE / 2;
const EYE = 1.65;
const ROOM = 7;
/** Höchstens so viele lose Stücke je Feld */
const LOOSE = 12;
const LOOSE_FINE = 24;
const FLYING = 90;
const CONFETTI = 160;
const DOOR = 2;

/** Farben je Ebene: Wand, Rippen, Boden hell/dunkel */
const LOOK = [
  { wall: 0x1f5c66, rib: 0xf2b880, floor: ["#2a3f55", "#223349"], fog: 0x17323c },
  { wall: 0x5a2f5e, rib: 0x8fe3c4, floor: ["#46304f", "#392642"], fog: 0x2b1a33 },
  { wall: 0x244a86, rib: 0xe9edf5, floor: ["#2c3c63", "#233153"], fog: 0x152443 },
  { wall: 0x7a2e45, rib: 0xffc9a8, floor: ["#54303f", "#452634"], fog: 0x331722 },
  { wall: 0x33275f, rib: 0xffd45e, floor: ["#2f2850", "#251f41"], fog: 0x171130 },
];
/** Farben der Stücke je Ebene und Teil */
const PIECES = [["#d98246"], ["#7fd6ae"], ["#c9d6e6"], ["#f58e86"], ["#ffc93d", "#b497f2"]];
export const pieceColor = (level: number, part = 0) => PIECES[level][part];

/** Höhe eines Haufens in Metern bei n Stück auf dem Feld */
export const heapHeight = (n: number) => (n > 0 ? 0.03 + 0.055 * Math.sqrt(n) : -0.06);

/** Muster der Haufen: dicht übereinanderliegende Stücke, an den Rändern nahtlos */
function heapTexture(kind: 0 | 1, color: string) {
  const base = new Color(color);
  const shade = (k: number) => `#${base.clone().multiplyScalar(k).getHexString()}`;
  return paint(256, (c) => {
    c.fillStyle = shade(0.45);
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 230; i++) {
      const [x, y, a] = [noise(i, 1) * 256, noise(i, 2) * 256, noise(i, 3) * Math.PI];
      for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) {
        if (x + dx < -40 || x + dx > 296 || y + dy < -40 || y + dy > 296) continue;
        c.save();
        c.translate(x + dx, y + dy);
        c.rotate(a);
        const light = 0.72 + noise(i, 4) * 0.36;
        c.strokeStyle = shade(0.42);
        c.lineWidth = 1.6;
        c.fillStyle = shade(light);
        c.beginPath();
        if (kind === 0) c.ellipse(0, 0, 14, 14 * (0.55 + noise(i, 5) * 0.45), 0, 0, 7);
        else c.rect(-22, -11, 44, 22);
        c.fill();
        c.stroke();
        c.strokeStyle = shade(light * 0.72);
        c.beginPath();
        if (kind === 0) c.ellipse(0, 0, 9, 9 * (0.55 + noise(i, 5) * 0.45), 0, 0, 7);
        else c.ellipse(0, 0, 7, 7, 0, 0, 7);
        c.stroke();
        c.restore();
      }
    }
  });
}
/** Vorderseite eines Stücks; hell, die Farbe kommt vom Material */
const coinFace = () => paint(64, (c) => {
  c.fillStyle = "#fff";
  c.fillRect(0, 0, 64, 64);
  c.strokeStyle = "#9a9a9a";
  c.lineWidth = 4;
  c.beginPath();
  c.arc(32, 32, 25, 0, 7);
  c.stroke();
  c.fillStyle = "#8a8a8a";
  c.fillRect(20, 18, 24, 7);
  c.fillRect(28, 18, 8, 29);
}, false);
const noteFace = () => paint(128, (c) => {
  c.fillStyle = "#fff";
  c.fillRect(0, 0, 128, 128);
  c.strokeStyle = "#8c8c8c";
  c.lineWidth = 5;
  c.strokeRect(8, 14, 112, 100);
  c.fillStyle = "#b9b9b9";
  c.beginPath();
  c.ellipse(64, 64, 20, 34, 0, 0, 7);
  c.fill();
  c.fillStyle = "#777";
  c.fillRect(55, 44, 18, 8);
  c.fillRect(61, 44, 6, 40);
}, false);

function bentNote(w: number, h: number) {
  const g = new PlaneGeometry(w, h, 4, 1).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.cos((p.getX(i) / w) * Math.PI) * 0.05);
  g.computeVertexNormals();
  return g;
}

interface Heap {
  level: number;
  from: number;
  to: number;
  mesh: Mesh;
  cols: number;
  rows: number;
  loose: InstancedMesh;
}
interface Fly {
  from: Vector3;
  to: Vector3;
  t: number;
  speed: number;
  spin: number;
  color: Color;
}
export interface VaultInput {
  /** -1..1 vorwärts und seitwärts, Drehung in rad/s */
  ahead: number;
  side: number;
  turn: number;
}
export interface VaultMate {
  i: number;
  name: string;
  color: string;
}

const m4 = new Matrix4();
const v3 = new Vector3();
const q4 = new Quaternion();
const e3 = new Euler();
const one = new Vector3(1, 1, 1);
const nowhere = new Matrix4().makeScale(0, 0, 0);

export class VaultScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(68, 1, 0.08, 120);
  private lamp = new PointLight(0xfff1d6, 7, 20, 1.1);
  private rooms: Group[] = [];
  private doors: { pivot: Group; open: number }[] = [];
  private shafts: Group[] = [];
  private heaps: Heap[] = [];
  private heights = new Float32Array(VT_LEVELS.length * AREA);
  private shown: number[] = [];
  private ring: Mesh;
  private hands = new Group();
  private tool = -1;
  private swing = 0;
  private fly: { mesh: InstancedMesh; list: Fly[] }[] = [];
  private bits: { mesh: InstancedMesh; list: { p: Vector3; v: Vector3; age: number; r: number }[]; next: number };
  private body: InstancedMesh;
  private rotor: InstancedMesh;
  private relics = new Map<number, Group>();
  private mates = new Map<number, { body: Group; label: Sprite; x: number; z: number }>();
  private fire: MeshBasicMaterial;
  private drum: Mesh;
  private exit: Group;
  private slow = 0;
  private ratio: number;
  /** nur bei hohen Details */
  private shade: Shade | null = null;
  private dust: Dust | null = null;
  private mirror: WebGLRenderTarget | null = null;
  private time = 0;
  private run: VtRun;
  /** eigene Lage: Meter, Blickrichtung (0 = in den Tresor hinein), Neigung */
  x = 0;
  z = 2.6;
  yaw = 0;
  pitch = -0.18;
  private y = 0;
  /** Feld im Visier oder -1 */
  aim = -1;

  constructor(canvas: HTMLCanvasElement, run: VtRun, me: number, private readonly fine = false) {
    const dpr = window.devicePixelRatio || 1;
    // Bei hohen Details auch auf einfachen Bildschirmen mehr Punkte rechnen, als sie zeigen: glattere Kanten
    this.ratio = fine ? Math.min(2, Math.max(1.5, dpr)) : Math.min(1.5, dpr);
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.run = run;
    this.place(run, me);
    this.camera.rotation.order = "YXZ";
    this.scene.background = new Color(LOOK[0].fog);
    this.scene.fog = new Fog(LOOK[0].fog, 14, 48);
    this.scene.add(new HemisphereLight(0xdfe9ff, 0x5b4a63, fine ? 0.75 : 2.1), this.lamp, this.camera);
    if (fine) {
      this.mirror = reflections(this.renderer);
      this.scene.environment = this.mirror.texture;
      this.scene.environmentIntensity = 1.15;
      this.shade = new Shade(this.renderer, this.scene);
      this.dust = new Dust();
      this.scene.add(this.dust.points);
    } else {
      const sun = new DirectionalLight(0xffe6c4, 1.5);
      sun.position.set(0.5, 1, -0.35);
      this.scene.add(sun);
    }
    const coin = new CylinderGeometry(0.15, 0.15, 0.045, fine ? 24 : 10);
    const note = bentNote(0.42, 0.2);
    const plain = fine ? null : [coinFace(), noteFace()];
    const rich = fine ? [fineFace(0), fineFace(1)] : null;
    const edge = fine ? fineEdge() : null;
    /** Felder der Haufen je Meter */
    const fold = fine ? 4 : 2;
    VT_LEVELS.forEach(({ parts }, level) => {
      this.rooms.push(this.room(level));
      parts.forEach((part, k) => {
        const color = PIECES[level][k];
        const [from, to] = parts.length === 1 ? [0, VT_SIDE] : k ? [HALF, VT_SIDE] : [0, HALF];
        const cols = (to - from) * fold + 1;
        const geo = new BufferGeometry();
        const rows = VT_SIDE * fold + 1;
        const uv = new Float32Array(cols * rows * 2);
        const at: number[] = [];
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
          uv.set([(from + i / fold) / 2.6, j / fold / 2.6], (j * cols + i) * 2);
          if (i && j) {
            const c = j * cols + i;
            at.push(c, c - cols, c - 1, c - 1, c - cols, c - cols - 1);
          }
        }
        geo.setAttribute("position", new BufferAttribute(new Float32Array(cols * rows * 3), 3).setUsage(DynamicDrawUsage));
        geo.setAttribute("uv", new BufferAttribute(uv, 2));
        geo.setIndex(at);
        const skin = fine ? fineHeap(part.kind, color) : null;
        const heapLook = new MeshLambertMaterial({ map: skin?.map ?? heapTexture(part.kind, color), side: DoubleSide });
        if (skin) heapLook.userData = { bump: skin.bump, deep: 2.5, metal: part.kind ? 0 : 0.6, rough: part.kind ? 0.85 : 0.42 };
        const mesh = new Mesh(geo, heapLook);
        mesh.frustumCulled = false;
        const side = new MeshPhongMaterial({ color, map: edge, shininess: 60, specular: 0x444444 });
        const face = new MeshPhongMaterial({ color, map: rich?.[part.kind].map ?? plain![part.kind], shininess: part.kind ? 8 : 90, specular: part.kind ? 0x111111 : 0x444444, side: DoubleSide, emissive: part.kind ? new Color(color).multiplyScalar(0.3) : 0x000000 });
        if (rich) face.userData = { bump: rich[part.kind].bump, deep: part.kind ? 0.6 : 2, metal: part.kind ? 0 : 0.7, rough: part.kind ? 0.8 : 0.3 };
        const loose = new InstancedMesh(part.kind ? note : coin, part.kind ? face : [side, face, face], (to - from) * VT_SIDE * (fine ? LOOSE_FINE : LOOSE));
        loose.instanceMatrix.setUsage(DynamicDrawUsage);
        loose.frustumCulled = false;
        this.rooms[level].add(mesh, loose);
        this.heaps.push({ level, from, to, mesh, cols, rows, loose });
      });
    });
    this.ring = new Mesh(new TorusGeometry(0.55, 0.035, 6, 28).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false }));
    this.ring.renderOrder = 3;
    this.scene.add(this.ring);

    // Schmelze, Trichter und Konfettimühle vorn in Ebene 1
    this.fire = new MeshBasicMaterial({ color: 0xff8a3c });
    this.drum = new Mesh(new CylinderGeometry(0.42, 0.42, 1.9, 12, 1).rotateZ(Math.PI / 2), new MeshLambertMaterial({ color: 0xffb3c7, flatShading: true }));
    this.rooms[0].add(this.machines());
    this.exit = this.exitDoor();
    this.rooms[VT_LEVELS.length - 1].add(this.exit);

    for (const kind of [0, 1]) {
      const mesh = new InstancedMesh(kind ? note : coin, new MeshPhongMaterial({ side: DoubleSide, shininess: 60 }), FLYING);
      mesh.frustumCulled = false;
      for (let i = 0; i < FLYING; i++) mesh.setMatrixAt(i, nowhere), mesh.setColorAt(i, new Color(0xffffff));
      this.scene.add(mesh);
      this.fly.push({ mesh, list: [] });
    }
    const bits = new InstancedMesh(new PlaneGeometry(0.07, 0.045), new MeshBasicMaterial({ side: DoubleSide }), CONFETTI);
    bits.frustumCulled = false;
    const party = ["#7fd6ae", "#f58e86", "#b497f2", "#ffd45e", "#8fd3ff"];
    for (let i = 0; i < CONFETTI; i++) bits.setMatrixAt(i, nowhere), bits.setColorAt(i, new Color(party[i % party.length]));
    this.scene.add(bits);
    this.bits = { mesh: bits, next: 0, list: Array.from({ length: CONFETTI }, () => ({ p: new Vector3(), v: new Vector3(), age: 9, r: 0 })) };
    this.body = new InstancedMesh(new SphereGeometry(0.2, this.seg(10), this.seg(7)).scale(1, 0.62, 1), new MeshPhongMaterial({ color: 0xf4f1ea, shininess: 60 }), 24);
    (this.body.material as Material).userData = { metal: 0.15, rough: 0.35 };
    this.rotor = new InstancedMesh(new BoxGeometry(0.66, 0.02, 0.06), new MeshLambertMaterial({ color: 0xff7d5c }), 24);
    for (const x of [this.body, this.rotor]) {
      x.frustumCulled = false;
      this.scene.add(x);
    }
    this.camera.add(this.hands);
    if (fine) {
      for (const g of this.rooms) refine(g);
      for (const x of [...this.fly.map((f) => f.mesh), this.body, this.rotor]) refine(x);
    }
    this.setRun(run, me, []);
    for (const d of this.doors) d.pivot.rotation.y = d.open;
  }

  /** Ecken eines runden Körpers */
  private seg(n: number) {
    return this.fine ? Math.max(20, n * 3) : n;
  }
  private place(run: VtRun, me: number) {
    const p = run.people[me];
    this.x = p.x / 100;
    this.z = Math.max(2.4, p.z / 100);
    this.yaw = 0;
  }

  // ------------------------------------------------------------------ Bauten

  /** Ein Raum: Boden, Wände mit Rippen, Decke mit Lampen, vorn das Tor zur Ebene davor */
  private room(level: number): Group {
    const look = LOOK[level];
    const g = new Group();
    g.position.z = level * VT_STEP;
    const floor = this.fine ? fineFloor(look.floor, look.rib) : paint(128, (c) => {
      for (const [x, y] of [[0, 0], [1, 1], [1, 0], [0, 1]]) {
        c.fillStyle = look.floor[(x + y) % 2];
        c.fillRect(x * 64, y * 64, 64, 64);
      }
      c.strokeStyle = "#ffffff18";
      c.strokeRect(0, 0, 64, 64);
      c.strokeRect(64, 64, 64, 64);
    });
    floor.repeat.set(VT_SIDE / 3, VT_STEP / 3);
    const wall = new MeshLambertMaterial({ color: new Color(look.wall).multiplyScalar(1.35) });
    const skin = this.fine ? fineWall(look.wall, look.rib) : null;
    /** Wand mit Tafeln, die Zahl der Tafeln passt zur Größe */
    const wide = (w: number, h: number) => {
      if (!skin) return wall;
      const m = new MeshLambertMaterial({ map: sized(skin.map, w, h), color: new Color(1.5, 1.5, 1.5) });
      m.userData = { bump: sized(skin.bump, w, h), deep: 3, rough: 0.7 };
      return m;
    };
    const rib = new MeshPhongMaterial({ color: look.rib, shininess: 70 });
    const dark = new MeshLambertMaterial({ color: new Color(look.wall).multiplyScalar(0.55) });
    const add = (geo: BufferGeometry, mat: Material, x: number, y: number, z: number, flat = false) => {
      const m = new Mesh(geo, mat);
      m.position.set(x, y, z);
      // Wände und Decke werfen keinen Schatten, das Licht kommt von oben herein
      m.userData.flat = flat;
      g.add(m);
      return m;
    };
    const ground = new MeshLambertMaterial({ map: floor });
    ground.userData = { rough: 0.28, metal: 0.1 };
    add(new PlaneGeometry(VT_SIDE, VT_STEP).rotateX(-Math.PI / 2), ground, 0, 0, VT_STEP / 2, true);
    add(new PlaneGeometry(VT_SIDE, VT_STEP).rotateX(Math.PI / 2), dark, 0, ROOM, VT_STEP / 2, true);
    if (this.fine) {
      // Gesims und Deckenbalken
      for (const [h, w] of [[0.16, 0.75], [0.34, 0.5], [0.5, 0.3]]) for (const s of [-1, 1]) add(new BoxGeometry(w, h, VT_SIDE), rib, s * (HALF - w / 2), ROOM - h / 2, HALF, true);
      for (let k = 0; k < 4; k++) add(new BoxGeometry(VT_SIDE, 0.28, 0.42), dark, 0, ROOM - 0.14, 2.4 + k * 4.4, true);
    }
    for (const s of [-1, 1]) {
      add(new BoxGeometry(0.4, ROOM, VT_STEP), wide(VT_STEP, ROOM), s * (HALF + 0.2), ROOM / 2, VT_STEP / 2, true);
      add(new BoxGeometry(0.16, 0.5, VT_SIDE), rib, s * (HALF - 0.06), 0.25, HALF);
      // Pfeiler mit gestuftem Kopf und Fuß, wie in alten Bankhallen
      for (let k = 0; k < 4; k++) {
        const z = 2.4 + k * 4.4;
        add(new BoxGeometry(0.3, ROOM, 0.5), rib, s * (HALF - 0.05), ROOM / 2, z);
        for (const [h, w] of [[0.9, 0.9], [0.55, 1.35], [0.25, 1.9]]) add(new BoxGeometry(0.42, h, w), rib, s * (HALF - 0.05), ROOM - h / 2, z);
      }
    }
    for (let k = 0; k < 3; k++) {
      add(new CylinderGeometry(1.15, 0.8, 0.22, 8), rib, 0, ROOM - 0.12, 3.5 + k * 5.6);
      add(new CircleGeometry(0.78, 8).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: 0xfff3d4 }), 0, ROOM - 0.25, 3.5 + k * 5.6);
      if (this.fine) {
        const cone = lightCone(ROOM - 0.3);
        cone.position.set(0, (ROOM - 0.3) / 2, 3.5 + k * 5.6);
        g.add(cone);
      }
    }
    // Wand mit Durchgang nach vorn; in Ebene 1 ist sie geschlossen
    if (!level) add(new BoxGeometry(VT_SIDE, ROOM, 0.4), wide(VT_SIDE, ROOM), 0, ROOM / 2, -0.2, true);
    const deep = VT_STEP - VT_SIDE;
    for (const s of [-1, 1]) add(new BoxGeometry(HALF - DOOR, ROOM, deep), wide(HALF - DOOR, ROOM), s * (DOOR + (HALF - DOOR) / 2), ROOM / 2, VT_SIDE + deep / 2, true);
    add(new BoxGeometry(DOOR * 2, ROOM - 4.2, deep), wall, 0, 4.2 + (ROOM - 4.2) / 2, VT_SIDE + deep / 2, true);
    const arch = add(new TorusGeometry(2.25, 0.22, this.fine ? 14 : 6, this.fine ? 72 : 28), rib, 0, 2.05, VT_SIDE - 0.02);
    arch.scale.y = 1.02;
    // Strahlenkranz über dem Tor
    for (let k = 0; k <= 12; k++) {
      const a = (k / 12) * Math.PI;
      const long = k % 2 ? 1.5 : 2.3;
      const ray = add(new BoxGeometry(0.14, long, 0.1), rib, Math.cos(a) * (2.75 + long / 2), 2.05 + Math.sin(a) * (2.75 + long / 2), VT_SIDE - 0.04);
      ray.rotation.z = a - Math.PI / 2;
    }
    // Rundes Portal: füllt die Ecken des Durchgangs
    add(new RingGeometry(2.1, 3.2, this.fine ? 72 : 28), new MeshLambertMaterial({ color: new Color(look.wall).multiplyScalar(0.8), side: DoubleSide }), 0, 2.05, VT_SIDE + 0.02, true);
    if (level < VT_LEVELS.length - 1) {
      // Runde Tür an einer Angel
      const pivot = new Group();
      pivot.position.set(-DOOR - 0.1, 2.05, VT_SIDE + 0.2);
      const plate = new Mesh(new CylinderGeometry(2.12, 2.12, 0.34, this.fine ? 72 : 28).rotateX(Math.PI / 2), new MeshPhongMaterial({ color: LOOK[level + 1].wall, shininess: 80, specular: 0x777777 }));
      plate.position.x = DOOR + 0.1;
      const wheel = new Group();
      const metal = new MeshPhongMaterial({ color: LOOK[level + 1].rib, shininess: 90, specular: 0x999999 });
      wheel.add(new Mesh(new TorusGeometry(0.75, 0.08, this.fine ? 14 : 8, this.fine ? 48 : 24), metal));
      for (let k = 0; k < 3; k++) {
        const bar = new Mesh(new CylinderGeometry(0.06, 0.06, 1.8, this.seg(8)), metal);
        bar.rotation.z = (k * Math.PI) / 3;
        wheel.add(bar);
      }
      for (let k = 0; k < 10; k++) {
        const bolt = new Mesh(new CylinderGeometry(0.11, 0.11, 0.12, this.fine ? 6 : 8).rotateX(Math.PI / 2), metal);
        bolt.position.set(Math.cos((k * Math.PI) / 5) * 1.75, Math.sin((k * Math.PI) / 5) * 1.75, 0);
        wheel.add(bolt);
      }
      wheel.position.set(DOOR + 0.1, 0, -0.24);
      pivot.add(plate, wheel);
      g.add(pivot);
      this.doors.push({ pivot, open: 0 });
    }
    // Lieferschacht
    const shaft = new Group();
    const [sx, sz] = vtIntake(level);
    if (level) {
      shaft.position.set(sx, 0, sz - level * VT_STEP);
      const steel = new MeshPhongMaterial({ color: 0x8fa3b8, shininess: 60 });
      const parts: [BufferGeometry, Material, number][] = [
        [new CylinderGeometry(0.85, 0.55, 0.8, 8, 1, true), new MeshPhongMaterial({ color: look.rib, side: DoubleSide, shininess: 70 }), 1.1],
        [new CylinderGeometry(0.55, 0.75, 0.7, 8), steel, 0.35],
        [new TorusGeometry(0.86, 0.07, 6, 16).rotateX(Math.PI / 2), steel, 1.5],
        [new CircleGeometry(0.6, 8).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x0d0d18 }), 0.95],
      ];
      for (const [geo, mat, y] of parts) {
        const m = new Mesh(geo, mat);
        m.position.y = y;
        shaft.add(m);
      }
      const pipe = new Mesh(new CylinderGeometry(0.3, 0.3, ROOM - 0.5, this.seg(10)), new MeshPhongMaterial({ color: 0xa9d8e6, transparent: true, opacity: 0.45 }));
      pipe.position.set(-1.1, (ROOM - 0.5) / 2 + 0.5, 0);
      const knee = new Mesh(new CylinderGeometry(0.26, 0.26, 1.1, this.seg(10)).rotateZ(Math.PI / 2), steel);
      knee.position.set(-0.6, 0.45, 0);
      shaft.add(pipe, knee);
    }
    this.shafts.push(shaft);
    g.add(shaft);
    this.scene.add(g);
    return g;
  }

  private machines(): Group {
    const g = new Group();
    const add = (geo: BufferGeometry, mat: Material, x: number, y: number, z: number) => {
      const m = new Mesh(geo, mat);
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
    const copper = new MeshPhongMaterial({ color: 0xc9743f, shininess: 60, flatShading: true });
    const iron = new MeshPhongMaterial({ color: 0x3b4a63, shininess: 40, flatShading: true });
    const mint = new MeshPhongMaterial({ color: 0x7fd6ae, shininess: 30, flatShading: true });
    // Trichter
    add(new CylinderGeometry(1, 0.45, 0.9, this.seg(8), 1, true), new MeshPhongMaterial({ color: 0xf2b880, side: DoubleSide, shininess: 70, flatShading: true }), 0, 1.2, 1);
    add(new CylinderGeometry(0.42, 0.7, 0.8, 8), iron, 0, 0.4, 1);
    for (const s of [-1, 1]) add(new CylinderGeometry(0.22, 0.22, 2.4, this.seg(8)).rotateZ(Math.PI / 2), iron, s * 1.7, 0.5, 0.9);
    if (this.fine) {
      // Nietenreihen und Reifen am Kessel, Beine am Trichter
      const rivet = new SphereGeometry(0.045, 10, 6);
      for (const [y, rad] of [[0.35, 1.38], [2.15, 1.18]]) {
        add(new TorusGeometry(rad, 0.05, 8, 48).rotateX(Math.PI / 2), iron, -4, y, 1.3);
        for (let k = 0; k < 24; k++) add(rivet, copper, -4 + Math.cos((k / 24) * Math.PI * 2) * (rad + 0.05), y, 1.3 + Math.sin((k / 24) * Math.PI * 2) * (rad + 0.05));
      }
      for (let k = 0; k < 8; k++) for (const y of [0.2, 1.5]) add(rivet, iron, 2.85 + k * 0.33, y, 2.06);
    }
    // Schmelze (von innen gesehen rechts): Kessel, Feuerloch, Kamin
    add(new CylinderGeometry(1.15, 1.4, 2.4, this.seg(10)), copper, -4, 1.2, 1.3);
    add(new SphereGeometry(1.15, this.seg(10), this.seg(6), 0, 7, 0, 1.6), copper, -4, 2.4, 1.3);
    add(new CylinderGeometry(0.35, 0.45, 3.6, this.seg(8)), iron, -4, 5, 1.1);
    add(new CircleGeometry(0.5, 14), this.fire, -4, 1.1, 2.72);
    add(new TorusGeometry(0.56, 0.1, this.fine ? 12 : 6, this.seg(16)), iron, -4, 1.1, 2.68);
    // Konfettimühle: Kasten, Walze, Auswurfrohr
    add(new BoxGeometry(2.6, 1.7, 1.9), mint, 4, 0.85, 1.1);
    this.drum.position.set(4, 1.85, 1.25);
    g.add(this.drum);
    add(new BoxGeometry(0.25, 0.9, 1.3), iron, 2.9, 2, 1.2);
    add(new BoxGeometry(0.25, 0.9, 1.3), iron, 5.1, 2, 1.2);
    const horn = add(new CylinderGeometry(0.62, 0.22, 1.5, this.seg(10), 1, true), new MeshPhongMaterial({ color: 0xffb3c7, side: DoubleSide, flatShading: true }), 5.9, 2.4, 1.4);
    horn.rotation.set(0.5, 0, -0.35);
    return g;
  }

  /** Goldene Tür am Ende: dahinter wartet der nächste Tresor */
  private exitDoor(): Group {
    const g = new Group();
    const gold = new MeshPhongMaterial({ color: 0xffcf4a, shininess: 100, specular: 0xffffff });
    const plate = new Mesh(new CylinderGeometry(2.12, 2.12, 0.4, this.fine ? 72 : 28).rotateX(Math.PI / 2), gold);
    const hole = new Mesh(new CircleGeometry(0.2, 12).rotateY(Math.PI), new MeshBasicMaterial({ color: 0x1a1230 }));
    hole.position.z = -0.21;
    const slot = new Mesh(new BoxGeometry(0.16, 0.5, 0.02), hole.material);
    slot.position.set(0, -0.3, -0.21);
    g.add(plate, hole, slot);
    for (let k = 0; k < 16; k++) {
      const ray = new Mesh(new BoxGeometry(0.08, 1, 0.08), new MeshPhongMaterial({ color: 0xe0a21f }));
      ray.position.set(Math.cos((k * Math.PI) / 8) * 1.3, Math.sin((k * Math.PI) / 8) * 1.3, -0.22);
      ray.rotation.z = (k * Math.PI) / 8 - Math.PI / 2;
      g.add(ray);
    }
    g.position.set(0, 2.05, VT_SIDE + 0.25);
    return g;
  }

  /** Werkzeug in der Hand, je Stufe ein eigenes */
  private setTool(n: number) {
    if (n === this.tool) return;
    this.tool = n;
    disposeAll(this.hands);
    this.hands.clear();
    const lam = (color: number) => new MeshLambertMaterial({ color: new Color(color).multiplyScalar(this.fine ? 0.8 : 0.62), flatShading: !this.fine });
    const add = (geo: BufferGeometry, mat: Material, x: number, y: number, z: number, rx = 0, rz = 0) => {
      const m = new Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, 0, rz);
      this.hands.add(m);
      return m;
    };
    const [glove, metal, wood] = [lam(0xff9d76), lam([0, 0x5fb3a1, 0xc9d1dc, 0x8794a8, 0xf26d6d, 0x6ea8ff, 0xb497f2, 0xffcf4a][n] || 0xc9d1dc), lam(0xa86f45)];
    if (n) metal.userData = { metal: 0.75, rough: 0.32 };
    if (n === 0) {
      for (const s of [-1, 1]) {
        add(new SphereGeometry(0.095, this.seg(8), this.seg(6)).scale(1, 0.7, 1.3), glove, s * 0.2, -0.3, -0.55);
        add(new CapsuleGeometry(0.06, 0.3, 3, this.seg(8)), lam(0x2f6f8f), s * 0.25, -0.38, -0.32, 1.2);
      }
    } else if (n === 1) {
      add(new CylinderGeometry(0.17, 0.12, 0.26, this.seg(12), 1, true), new MeshPhongMaterial({ color: 0x5fb3a1, side: DoubleSide }), 0.26, -0.27, -0.6, -0.5);
      add(new CircleGeometry(0.12, 12).rotateX(-Math.PI / 2), metal, 0.26, -0.37, -0.55, -0.5);
      add(new TorusGeometry(0.17, 0.012, 8, this.seg(16), Math.PI), lam(0xeeeeee), 0.26, -0.18, -0.65, 0.4);
    } else if (n <= 4) {
      const w = [0, 0, 0.16, 0.3, 0.56][n];
      add(new CylinderGeometry(0.02, 0.02, n === 2 ? 0.25 : 0.8, this.seg(7)), wood, 0.3, -0.33, -0.45, 1.25);
      add(new BoxGeometry(w, 0.02, n === 2 ? 0.24 : 0.3), metal, 0.3, -0.24, n === 2 ? -0.68 : -0.92, 0.25);
      if (n > 2) for (const s of [-1, 1]) add(new BoxGeometry(0.02, 0.08, 0.3), metal, 0.3 + (s * w) / 2, -0.21, -0.92, 0.25);
      add(new SphereGeometry(0.06, this.seg(8), this.seg(6)), glove, 0.3, -0.36, -0.36);
    } else {
      const w = 0.07 + (n - 5) * 0.025;
      add(new CylinderGeometry(w * 0.7, w, 0.7, this.seg(10)), metal, 0.3, -0.28, -0.55, -1.35);
      add(new CylinderGeometry(w, w * 2.1, 0.22, this.seg(10), 1, true), new MeshPhongMaterial({ color: 0x2a2f45, side: DoubleSide }), 0.3, -0.18, -0.96, -1.35 + Math.PI);
      add(new TorusGeometry(w * 1.1, 0.016, 8, this.seg(14)), lam(0xffffff), 0.3, -0.27, -0.6);
      if (n === 7) for (const s of [-1, 1]) add(new ConeGeometry(0.05, 0.3, 6), lam(0xff7d5c), 0.3 + s * 0.14, -0.28, -0.5, -1.35);
    }
    if (this.fine) refine(this.hands, false);
  }

  // ------------------------------------------------------------------- Stand

  /** Neuer Stand: nur was sich geändert hat, wird neu gebaut */
  setRun(run: VtRun, me: number, mates: VaultMate[]) {
    if (run.no !== this.run.no) this.place(run, me);
    this.run = run;
    this.setTool(run.tool);
    const dirty = new Set<number>();
    for (let c = 0; c < run.heap.length; c++) {
      if (run.heap[c] === this.shown[c]) continue;
      this.heights[c] = heapHeight(run.heap[c]);
      dirty.add(vtLevelOf(c));
    }
    if (dirty.size) this.shown = [...run.heap];
    for (const h of this.heaps) if (dirty.has(h.level)) this.build(h);
    this.doors.forEach((d, i) => (d.open = run.open > i ? -1.9 : 0));
    this.shafts.forEach((s, i) => (s.visible = i > 0 && vtTube(run, i)));
    this.exit.rotation.y = 0;
    // Fundstücke, die schon herausschauen
    const seen = new Set<number>();
    for (const [id, cell, max] of run.hidden) {
      if (run.heap[cell] > max || vtLevelOf(cell) > run.open) continue;
      seen.add(id);
      let g = this.relics.get(id);
      if (!g) {
        g = new Group();
        const gem = new Mesh(new BoxGeometry(0.42, 0.34, 0.3), new MeshPhongMaterial({ color: 0xff5d8f, shininess: 80 }));
        const band = new Mesh(new BoxGeometry(0.1, 0.36, 0.32), new MeshPhongMaterial({ color: 0xffe08a, shininess: 80 }));
        const beam = new Mesh(new CylinderGeometry(0.3, 0.42, 3.4, 12, 1, true), new MeshBasicMaterial({ color: 0xffa8c5, transparent: true, opacity: 0.2, side: DoubleSide, blending: AdditiveBlending, depthWrite: false }));
        beam.position.y = 1.7;
        g.add(gem, band, beam);
        if (this.fine) refine(g);
        this.scene.add(g);
        this.relics.set(id, g);
      }
      const [x, z] = vtCellPos(cell);
      g.position.set(x, Math.max(0, this.heights[cell]) + 0.2, z);
    }
    for (const [id, g] of this.relics) if (!seen.has(id)) this.drop(g), this.relics.delete(id);
    // Mitspielende im gemeinsamen Tresor
    for (const mate of mates) {
      const p = run.people[mate.i];
      if (!p || this.mates.has(mate.i)) continue;
      const body = new Group();
      const suit = new Mesh(new CapsuleGeometry(0.28, 0.75, this.fine ? 10 : 4, this.seg(10)), new MeshLambertMaterial({ color: mate.color }));
      suit.position.y = 0.7;
      const head = new Mesh(new SphereGeometry(0.23, this.seg(12), this.seg(9)), new MeshLambertMaterial({ color: 0xffd9b8 }));
      head.position.y = 1.42;
      const hat = new Mesh(new SphereGeometry(0.27, this.seg(12), this.seg(6), 0, 7, 0, 1.5), new MeshPhongMaterial({ color: 0xffd45e, shininess: 70 }));
      hat.position.y = 1.47;
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 56;
      const c = canvas.getContext("2d")!;
      c.fillStyle = "#101426cc";
      c.fillRect(0, 0, 256, 56);
      c.fillStyle = "#fff";
      c.font = "bold 30px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(mate.name, 128, 29, 240);
      const map = new CanvasTexture(canvas);
      map.colorSpace = SRGBColorSpace;
      const label = new Sprite(new SpriteMaterial({ map }));
      label.scale.set(1.5, 0.33, 1);
      label.position.y = 2.1;
      body.add(suit, head, hat);
      if (this.fine) refine(body);
      body.add(label);
      this.scene.add(body);
      this.mates.set(mate.i, { body, label, x: p.x / 100, z: p.z / 100 });
    }
    for (const [i, mate] of this.mates) if (!mates.some((x) => x.i === i)) this.drop(mate.body), this.mates.delete(i);
  }
  private drop(g: Object3D) {
    this.scene.remove(g);
    disposeAll(g);
  }

  /** Höhe über dem Boden an einem Ort, zwischen den Feldmitten gemittelt */
  private ground(x: number, z: number): number {
    const level = Math.max(0, Math.min(VT_LEVELS.length - 1, Math.floor(z / VT_STEP)));
    const [fx, fz] = [x + HALF - 0.5, z - level * VT_STEP - 0.5];
    if (fz > VT_SIDE) return 0;
    const cut = (n: number) => Math.max(0, Math.min(VT_SIDE - 1, n));
    const [x0, z0] = [Math.floor(fx), Math.floor(fz)];
    const at = (cx: number, cz: number) => this.heights[level * AREA + cut(cz) * VT_SIDE + cut(cx)];
    const [u, v] = [fx - x0, fz - z0];
    const low = at(x0, z0) * (1 - u) + at(x0 + 1, z0) * u;
    const high = at(x0, z0 + 1) * (1 - u) + at(x0 + 1, z0 + 1) * u;
    return low * (1 - v) + high * v;
  }

  private build(h: Heap) {
    const base = h.level * VT_STEP;
    const pos = h.mesh.geometry.attributes.position as BufferAttribute;
    const fold = (h.rows - 1) / VT_SIDE;
    for (let j = 0; j < h.rows; j++) for (let i = 0; i < h.cols; i++) {
      const x = h.from + i / fold - HALF;
      const y = this.ground(x, base + j / fold);
      pos.setXYZ(j * h.cols + i, x, y > 0.05 ? y + (noise(i + h.level, j) - 0.5) * 0.07 : y, j / fold);
    }
    pos.needsUpdate = true;
    h.mesh.geometry.computeVertexNormals();
    let k = 0;
    const flat = vtPartOf(h.level * AREA + h.from).kind === 1;
    for (let cz = 0; cz < VT_SIDE; cz++) for (let cx = h.from; cx < h.to; cx++) {
      const c = h.level * AREA + cz * VT_SIDE + cx;
      const n = this.run.heap[c];
      const many = n <= 6 ? n : this.fine ? Math.min(n, LOOSE_FINE, 9 + Math.floor(Math.sqrt(n))) : Math.min(LOOSE, 5 + Math.floor(Math.sqrt(n) / 2));
      for (let a = 0; a < many; a++) {
        const x = cx + 0.08 + noise(c, a) * 0.84 - HALF;
        const z = cz + 0.08 + noise(c, a + 40) * 0.84;
        const y = Math.max(0.02, this.ground(x, base + z)) + 0.02;
        // Wenige Stücke liegen flach, auf Haufen stecken sie schräg
        const tilt = n < 12 ? 0.05 : 0.75;
        e3.set((noise(c, a + 80) - 0.5) * tilt, noise(c, a + 120) * 6.3, (noise(c, a + 160) - 0.5) * tilt);
        m4.compose(v3.set(x, y + (flat ? 0.01 : 0), z), q4.setFromEuler(e3), one);
        h.loose.setMatrixAt(k++, m4);
      }
    }
    h.loose.count = k;
    h.loose.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------------- Effekte

  private launch(kind: 0 | 1, from: Vector3, to: Vector3, color: string, speed: number) {
    const { list } = this.fly[kind];
    if (list.length < FLYING) list.push({ from, to, t: 0, speed, spin: Math.random() * 6, color: new Color(color) });
  }
  private bagPoint = () => this.camera.localToWorld(new Vector3(0.1, -0.55, -0.45));
  /** Griff: Stücke fliegen vom Feld zur Person */
  grab(cell: number, many: number, golden: boolean) {
    this.swing = 1;
    const [x, z] = vtCellPos(cell);
    const part = vtPartOf(cell);
    const level = vtLevelOf(cell);
    const color = golden ? "#fff27a" : PIECES[level][VT_LEVELS[level].parts.indexOf(part)];
    for (let i = 0; i < Math.min(18, 3 + many / 6); i++) {
      const from = new Vector3(x + (Math.random() - 0.5) * 1.2, Math.max(0, this.heights[cell]) + 0.1, z + (Math.random() - 0.5) * 1.2);
      this.launch(part.kind, from, this.bagPoint(), color, 2.6 + Math.random() * 1.6);
    }
  }
  /** Abladen: Beutel fliegt in Trichter oder Schacht */
  unload(level: number, drop: [number, number]) {
    const [x, z] = vtIntake(level);
    for (const kind of [0, 1] as const) {
      if (!drop[kind]) continue;
      const near = Math.max(0, Math.min(VT_LEVELS.length - 1, Math.floor(this.z / VT_STEP)));
      const at = VT_LEVELS[near].parts.findIndex((p) => p.kind === kind);
      const color = PIECES[at < 0 ? kind : near][Math.max(0, at)];
      for (let i = 0; i < Math.min(26, 5 + drop[kind] / 20); i++) {
        const from = this.bagPoint();
        this.launch(kind, from, new Vector3(x + (Math.random() - 0.5) * 0.7, 1.2, z + (Math.random() - 0.5) * 0.7), color, 1.3 + Math.random());
      }
    }
  }

  // --------------------------------------------------------------------- Bild

  look(dx: number, dy: number) {
    this.yaw -= dx;
    this.pitch = Math.max(-1.35, Math.min(1.1, this.pitch - dy));
  }
  private free(x: number, z: number): boolean {
    const level = Math.floor(z / VT_STEP);
    const inside = z - level * VT_STEP;
    if (z < 2.2 || level >= VT_LEVELS.length || level > this.run.open) return false;
    // Lieferschacht steht im Weg
    if (level && vtTube(this.run, level)) {
      const [sx, sz] = vtIntake(level);
      if ((x - sx) ** 2 + (z - sz) ** 2 < 1.1) return false;
    }
    if (inside <= VT_SIDE - 0.35 && (inside >= 0.35 || !level)) return Math.abs(x) < HALF - 0.45;
    return (inside < 0.35 || this.run.open > level) && Math.abs(x) < DOOR - 0.35;
  }
  get level() {
    return Math.max(0, Math.min(VT_LEVELS.length - 1, Math.floor(this.z / VT_STEP)));
  }

  frame(ms: number, input: VaultInput, live: boolean) {
    const dt = Math.min(0.1, Math.max(0, ms / 1000));
    this.time += dt;
    if (live) {
      this.yaw += input.turn * dt;
      const size = Math.hypot(input.ahead, input.side);
      if (size > 0.05) {
        const go = (vtSpeed(this.run) * dt * Math.min(1, size)) / size;
        const [s, c] = [Math.sin(this.yaw), Math.cos(this.yaw)];
        const dx = (s * input.ahead - c * input.side) * go;
        const dz = (c * input.ahead + s * input.side) * go;
        if (this.free(this.x + dx, this.z)) this.x += dx;
        if (this.free(this.x, this.z + dz)) this.z += dz;
      }
    }
    const floor = Math.max(0, this.ground(this.x, this.z));
    this.y += (floor - this.y) * Math.min(1, dt * 9);
    this.camera.position.set(this.x, this.y + EYE, this.z);
    this.camera.rotation.set(this.pitch, this.yaw + Math.PI, 0);
    this.camera.updateMatrixWorld();
    this.lamp.position.set(this.x, this.y + 2.6, this.z);

    this.findAim();
    const here = this.level;
    (this.scene.fog as Fog).color.lerp(new Color(LOOK[here].fog), Math.min(1, dt * 3));
    (this.scene.background as Color).copy((this.scene.fog as Fog).color);
    this.rooms.forEach((g, i) => (g.visible = Math.abs(i - here) <= 1 || (i < here ? here - i < 3 : i <= this.run.open + 1 && i - here < 3)));
    if (this.shade) {
      this.shade.follow(this.x, this.z, this.yaw);
      for (const h of this.heaps) {
        h.loose.castShadow = h.level === here;
        // Lose Stücke hinter verschlossenen Türen sieht niemand
        h.loose.visible = Math.abs(h.level - here) <= 1 && h.level <= this.run.open;
      }
    }
    this.dust?.move(this.time, this.x, this.z);
    for (const d of this.doors) d.pivot.rotation.y += (d.open - d.pivot.rotation.y) * Math.min(1, dt * 1.6);

    this.swing = Math.max(0, this.swing - dt * 4);
    const hit = Math.sin(this.swing * Math.PI);
    this.hands.position.set(0, -hit * 0.08, -hit * 0.16);
    this.hands.rotation.x = -hit * 0.5;
    this.work(dt);
    this.fliers(dt);
    this.drones();
    for (const g of this.relics.values()) g.rotation.y = this.time * 1.4;
    for (const [i, m] of this.mates) {
      const p = this.run.people[i];
      if (!p) continue;
      const [dx, dz] = [p.x / 100 - m.x, p.z / 100 - m.z];
      const k = Math.min(1, dt * 2.5);
      if (Math.hypot(dx, dz) > 0.15) m.body.rotation.y = Math.atan2(dx, dz);
      m.x += dx * k;
      m.z += dz * k;
      m.body.position.set(m.x, Math.max(0, this.ground(m.x, m.z)), m.z);
    }
    if (vtEmpty(this.run)) this.exit.rotation.z = Math.sin(this.time * 2) * 0.06;
    this.renderer.render(this.scene, this.camera);
    // Auf langsamen Geräten lieber etwas gröber als ruckelig
    this.slow = ms > 38 ? this.slow + 1 : Math.max(0, this.slow - 0.5);
    if (this.slow > 40 && this.ratio > 0.6) {
      this.slow = 0;
      // Bei hohen Details erst bis zur normalen Schärfe, dann ohne Schatten, erst danach gröber
      if (this.fine && this.ratio <= 1 && this.shade?.light.castShadow) this.shade.light.castShadow = false;
      else {
        this.ratio = Math.max(this.fine && this.ratio > 1 ? 1 : 0.6, this.ratio * 0.75);
        this.renderer.setPixelRatio(this.ratio);
      }
    }
  }

  /** Sucht das Feld, auf das der Blick innerhalb der Reichweite trifft */
  private findAim() {
    const reach = vtReach(this.run);
    const dir = v3.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const flat = Math.hypot(dir.x, dir.z) || 0.001;
    const p = this.camera.position;
    let [x, z] = [p.x, p.z];
    for (let d = 0; d <= reach; d += 0.12) {
      const nx = p.x + (dir.x / flat) * d;
      const nz = p.z + (dir.z / flat) * d;
      if (vtCellAt(nx, nz) < 0) {
        if (Math.floor(nz / VT_STEP) !== this.level || Math.abs(nx) >= HALF) break;
      }
      [x, z] = [nx, nz];
      if (p.y + (dir.y / flat) * d < Math.max(0, this.ground(nx, nz))) break;
    }
    let best = -1;
    let near = 1.9;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const c = vtCellAt(x + dx, z + dz);
      if (c < 0 || !this.run.heap[c] || vtLevelOf(c) > this.run.open) continue;
      const [cx, cz] = vtCellPos(c);
      const d = Math.hypot(cx - x, cz - z);
      if (d < near && Math.hypot(cx - p.x, cz - p.z) <= reach + 0.7) [best, near] = [c, d];
    }
    this.aim = best;
    this.ring.visible = best >= 0;
    if (best >= 0) {
      const [cx, cz] = vtCellPos(best);
      this.ring.position.set(cx, Math.max(0, this.heights[best]) + 0.16, cz);
    }
  }

  /** Feuer flackert, Walze dreht, Konfetti fliegt, solange etwas in den Maschinen liegt */
  private work(dt: number) {
    const [melt, mill] = this.run.hop;
    const glow = melt > 0 ? 0.85 + Math.sin(this.time * 17) * 0.15 : 0.35;
    this.fire.color.setRGB(glow, glow * 0.5, glow * 0.14);
    if (mill > 0) {
      this.drum.rotation.x += dt * 9;
      if (this.level < 2) for (let i = 0; i < 2; i++) {
        const b = this.bits.list[(this.bits.next = (this.bits.next + 1) % CONFETTI)];
        b.p.set(6.15, 3, 1.7);
        b.v.set(0.4 + Math.random() * 1.2 - 1.6 * Math.random(), 3 + Math.random() * 1.6, 1 + Math.random() * 2.4);
        b.age = 0;
        b.r = Math.random() * 6;
      }
    }
    this.bits.list.forEach((b, i) => {
      if (b.age > 3) return this.bits.mesh.setMatrixAt(i, nowhere);
      b.age += dt;
      b.v.y -= dt * 4.2;
      b.v.multiplyScalar(1 - dt * 0.9);
      b.p.addScaledVector(b.v, dt);
      if (b.p.y < 0.03) b.p.y = 0.03;
      m4.compose(b.p, q4.setFromEuler(e3.set(b.r + b.age * 5, b.age * 4, b.r)), one);
      this.bits.mesh.setMatrixAt(i, m4);
    });
    this.bits.mesh.instanceMatrix.needsUpdate = true;
  }
  private fliers(dt: number) {
    for (const { mesh, list } of this.fly) {
      for (let i = list.length - 1; i >= 0; i--) if ((list[i].t += dt * list[i].speed) >= 1) list.splice(i, 1);
      list.forEach((f, i) => {
        v3.lerpVectors(f.from, f.to, f.t);
        v3.y += Math.sin(f.t * Math.PI) * 0.7;
        m4.compose(v3, q4.setFromEuler(e3.set(f.spin + f.t * 9, f.t * 5, f.spin)), one);
        mesh.setMatrixAt(i, m4);
        mesh.setColorAt(i, f.color);
      });
      mesh.count = list.length;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }
  private drones() {
    const n = vtDrones(this.run);
    const site = n && this.run.left ? vtSite(this.run) : -1;
    this.body.count = this.rotor.count = n;
    if (!n) return;
    // Sie bringen ihre Ladung zum nächsten Schacht davor
    let to = Math.max(0, site);
    while (!vtTube(this.run, to)) to--;
    const [ix, iz] = vtIntake(to);
    for (let i = 0; i < n; i++) {
      const lap = this.time * 0.16 + i * 0.37;
      const c = Math.max(0, site) * AREA + Math.floor(noise(i, Math.floor(lap)) * 14 + 4) * VT_SIDE + Math.floor(noise(i + 50, Math.floor(lap)) * VT_SIDE);
      const [cx, cz] = site < 0 ? [((i % 6) - 2.5) * 1.1, 3 + Math.floor(i / 6)] : vtCellPos(c);
      const k = site < 0 ? 0 : 0.5 - 0.5 * Math.cos((lap % 1) * Math.PI * 2);
      const x = ix + (cx - ix) * (site < 0 ? 1 : k);
      const z = iz + (cz - iz) * (site < 0 ? 1 : k);
      const y = Math.max(0, this.ground(x, z)) + (site < 0 ? 0.2 : 1.1 + Math.sin(k * Math.PI) * 1.3 + Math.sin(this.time * 3 + i) * 0.08);
      m4.makeTranslation(x, y, z);
      this.body.setMatrixAt(i, m4);
      m4.makeRotationY(site < 0 ? i : this.time * 30 + i).setPosition(x, y + 0.17, z);
      this.rotor.setMatrixAt(i, m4);
    }
    this.body.instanceMatrix.needsUpdate = this.rotor.instanceMatrix.needsUpdate = true;
  }

  resize(w: number, h: number) {
    if (!w || !h) return;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Hochformat: mehr nach oben und unten zeigen, damit seitlich genug bleibt
    this.camera.fov = w < h ? 82 : 68;
    this.camera.updateProjectionMatrix();
  }
  dispose() {
    disposeAll(this.scene);
    this.mirror?.dispose();
    this.shade?.light.dispose();
    this.renderer.dispose();
  }
}

function disposeAll(root: Object3D) {
  root.traverse((o) => {
    const m = o as Mesh;
    m.geometry?.dispose();
    for (const mat of [m.material].flat()) {
      if (!mat) continue;
      (mat as MeshLambertMaterial).map?.dispose();
      (mat as MeshLambertMaterial).bumpMap?.dispose();
      mat.dispose();
    }
    if (o instanceof InstancedMesh) o.dispose();
  });
}
