// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Neonläufer": alle Körper der 3D-Ansicht, aus einfachen Formen zusammengesetzt. Keine fremden Modelle oder Bilder.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, Material, Mesh, MeshBasicMaterial, MeshLambertMaterial, SphereGeometry, SRGBColorSpace, Sprite,
  SpriteMaterial, TorusGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { DASH_RAMP, DASH_ROOF, DashItemKind, DashKind, DashSkin } from "@docmost/editor-ext";
import { ITEM_INFO, SKIN_INFO } from "./dash-names";

/** Quader: Breite, Höhe, Tiefe, Mitte x, Unterkante y, Mitte z, Farbe. z zeigt nach hinten (in Laufrichtung negativ) */
type Part = [number, number, number, number, number, number, number];

const tint = (g: BufferGeometry, color: number) => {
  const c = new Color(color);
  const n = g.attributes.position.count;
  const data = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) data.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new BufferAttribute(data, 3));
  return g;
};
const boxes = (parts: Part[]) => parts.map(([w, h, d, x, y, z, color]) => tint(new BoxGeometry(w, h, d).translate(x, y + h / 2, z), color));

/** Zwei Materialien für alle Hindernisse: beleuchtet und leuchtend */
export const makeMaterials = (): Material[] => [new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }), new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })];
function join(lit: BufferGeometry[], glow: BufferGeometry[]) {
  const all = [mergeGeometries(lit), mergeGeometries(glow)];
  const out = mergeGeometries(all, true);
  for (const g of [...lit, ...glow, ...all]) g.dispose();
  return out;
}

const PAINT = [0x3f51b5, 0x00838f, 0x6a3fa0, 0xad4e1e, 0x37474f];
/** Hindernis der Länge len; der Anfang liegt bei z = 0, es reicht nach hinten bis z = -len */
export function obstacleGeometry(k: DashKind, len: number, look: number): BufferGeometry {
  if (k === "low") {
    const lit: Part[] = [[0.14, 0.9, 0.3, -0.85, 0, -0.25, 0x455a64], [0.14, 0.9, 0.3, 0.85, 0, -0.25, 0x455a64]];
    for (let i = 0; i < 6; i++) lit.push([0.32, 0.34, 0.12, -0.8 + i * 0.32, 0.42, -0.25, i % 2 ? 0xf5f5f5 : 0xff5722]);
    return join(boxes(lit), boxes([[0.2, 0.14, 0.2, -0.85, 0.9, -0.25, 0xffc107], [0.2, 0.14, 0.2, 0.85, 0.9, -0.25, 0xffc107], [1.7, 0.06, 0.13, 0, 0.3, -0.25, 0xff9800]]));
  }
  if (k === "high") {
    return join(
      boxes([[0.14, 2.8, 0.14, -0.98, 0, -0.25, 0x546e7a], [0.14, 2.8, 0.14, 0.98, 0, -0.25, 0x546e7a], [1.86, 1.45, 0.16, 0, 1.2, -0.25, 0x1a237e]]),
      // Pfeile nach unten: hier drunter durch
      [...boxes([[1.9, 0.09, 0.2, 0, 1.15, -0.25, 0x18ffff], [1.9, 0.09, 0.2, 0, 2.62, -0.25, 0x18ffff]]), ...[-0.5, 0, 0.5].map((x) => tint(new ConeGeometry(0.2, 0.62, 3).rotateX(Math.PI).translate(x, 1.92, -0.14), 0x18ffff))],
    );
  }
  if (k === "wall") {
    // Warenautomat
    const c = [0xd81b60, 0x1e88e5, 0x43a047][look % 3];
    const glow: Part[] = [[1.8, 0.4, 0.06, 0, 2.85, -0.02, 0xffffff]];
    for (let i = 0; i < 12; i++) glow.push([0.3, 0.34, 0.05, -0.6 + (i % 4) * 0.37, 1.35 + Math.floor(i / 4) * 0.47, -0.03, [0xffee58, 0x80deea, 0xff8a65, 0xce93d8][(i + look) % 4]]);
    return join(boxes([[2, 3.4, 0.9, 0, 0, -0.5, c], [1.62, 1.55, 0.05, -0.05, 1.25, -0.035, 0x101828], [1.2, 0.35, 0.05, 0, 0.45, -0.03, 0x101828]]), boxes(glow));
  }
  // Schwebende Laster. ramp hat vorne eine Auffahrt, mover zeigt die Scheinwerfer
  const c = k === "mover" ? 0xb71c1c : PAINT[look % PAINT.length];
  const front = k === "ramp" ? DASH_RAMP : 0;
  const body = len - front;
  const mid = -front - body / 2;
  const lit: Part[] = [[1.95, DASH_ROOF - 0.35, body, 0, 0.35, mid, c], [1.6, 0.35, body - 0.6, 0, 0.05, mid, 0x212121]];
  for (let z = 1; z < body; z += 1.5) lit.push([2.02, DASH_ROOF - 0.55, 0.12, 0, 0.45, -front - z, new Color(c).multiplyScalar(0.72).getHex()]);
  const glow: Part[] = [[2.04, 0.07, body, 0, 0.3, mid, k === "mover" ? 0xff5252 : 0x40c4ff], [0.07, 0.07, body, -0.98, DASH_ROOF - 0.04, mid, 0xffd740], [0.07, 0.07, body, 0.98, DASH_ROOF - 0.04, mid, 0xffd740]];
  const [L, G] = [boxes(lit), boxes(glow)];
  if (k === "mover") {
    L.push(...boxes([[1.7, 0.8, 0.05, 0, 1.35, -0.01, 0x0d1b2a]]));
    G.push(...[-0.65, 0.65].map((x) => tint(new CylinderGeometry(0.26, 0.26, 0.08, 16).rotateX(Math.PI / 2).translate(x, 0.8, 0.02), 0xfffde7)), ...boxes([[1.2, 0.12, 0.06, 0, 2.2, 0.01, 0xff1744]]));
  } else if (k === "truck") {
    G.push(...boxes([[0.42, 0.2, 0.06, -0.7, 0.6, 0.01, 0xff1744], [0.42, 0.2, 0.06, 0.7, 0.6, 0.01, 0xff1744]]));
    // Warnstreifen
    for (let i = 0; i < 5; i++) L.push(...boxes([[0.38, 0.3, 0.05, -0.76 + i * 0.38, 1.5, 0.01, i % 2 ? 0x212121 : 0xffca28]]));
  } else {
    const slope = (x: number, w: number, y: number, color: number) => {
      const g = new BufferGeometry();
      const [l, r] = [x - w / 2, x + w / 2];
      g.setAttribute("position", new BufferAttribute(new Float32Array([l, y, 0, r, y, 0, r, DASH_ROOF + y, -DASH_RAMP, l, y, 0, r, DASH_ROOF + y, -DASH_RAMP, l, DASH_ROOF + y, -DASH_RAMP]), 3));
      g.setAttribute("uv", new BufferAttribute(new Float32Array(12), 2));
      g.setIndex([0, 1, 2, 3, 4, 5]);
      g.computeVertexNormals();
      return tint(g, color);
    };
    L.push(slope(0, 1.95, 0.02, 0x78909c));
    // Seitenwände der Auffahrt
    for (const x of [-0.97, 0.97]) {
      const g = new BufferGeometry();
      g.setAttribute("position", new BufferAttribute(new Float32Array([x, 0, 0, x, 0, -DASH_RAMP, x, DASH_ROOF, -DASH_RAMP]), 3));
      g.setAttribute("uv", new BufferAttribute(new Float32Array(6), 2));
      g.setIndex([0, 1, 2]);
      g.computeVertexNormals();
      L.push(tint(g, 0x37474f));
    }
    G.push(slope(-0.85, 0.14, 0.05, 0x76ff03), slope(0.85, 0.14, 0.05, 0x76ff03), slope(0, 0.3, 0.04, 0x76ff03));
  }
  return join(L, G);
}

export interface Runner {
  root: Group;
  body: Group;
  legs: Group[];
  arms: Group[];
  head: Group;
  flames: Mesh[];
  shield: Mesh;
  boots: Mesh[];
  dispose: () => void;
}
/** Der kleine Roboter. ghost = durchscheinend für die Läufe der anderen */
export function makeRunner(skin: DashSkin, ghost?: string): Runner {
  const look = SKIN_INFO[skin];
  const soft = ghost ? { transparent: true, opacity: 0.38, depthWrite: false } : {};
  const main = new MeshLambertMaterial({ color: ghost ?? look.main, ...soft });
  const dark = new MeshLambertMaterial({ color: ghost ?? look.dark, ...soft });
  const glow = new MeshBasicMaterial({ color: ghost ?? look.glow, ...soft });
  const fire = new MeshBasicMaterial({ color: 0xffab40, transparent: true, opacity: 0.85 });
  const bubble = new MeshBasicMaterial({ color: 0x40c4ff, transparent: true, opacity: 0.2, depthWrite: false });
  const trash: { dispose: () => void }[] = [main, dark, glow, fire, bubble];
  const add = (to: Group, g: BufferGeometry, m: Material, x = 0, y = 0, z = 0) => {
    trash.push(g);
    const mesh = new Mesh(g, m);
    mesh.position.set(x, y, z);
    to.add(mesh);
    return mesh;
  };
  const root = new Group();
  const body = new Group();
  body.position.y = 0.85;
  root.add(body);
  add(body, new CapsuleGeometry(0.27, 0.3, 4, 14), main, 0, 0.12, 0);
  add(body, new BoxGeometry(0.34, 0.4, 0.2), dark, 0, 0.2, 0.27);
  add(body, new BoxGeometry(0.06, 0.26, 0.03), glow, -0.08, 0.2, 0.38);
  add(body, new BoxGeometry(0.06, 0.26, 0.03), glow, 0.08, 0.2, 0.38);
  const head = new Group();
  head.position.y = 0.66;
  body.add(head);
  add(head, new SphereGeometry(0.29, 18, 14).scale(1.12, 0.92, 1), main);
  add(head, new BoxGeometry(0.44, 0.24, 0.1), dark, 0, 0, -0.22);
  add(head, new SphereGeometry(0.055, 8, 8), glow, -0.11, 0.01, -0.28);
  add(head, new SphereGeometry(0.055, 8, 8), glow, 0.11, 0.01, -0.28);
  if (look.ears === "fin") add(head, new ConeGeometry(0.1, 0.42, 4).scale(0.5, 1, 1.6), glow, 0, 0.36, 0.03);
  else if (look.ears === "cat") for (const x of [-0.19, 0.19]) add(head, new ConeGeometry(0.1, 0.24, 4), dark, x, 0.3, 0);
  else if (look.ears === "phones") {
    for (const x of [-0.33, 0.33]) add(head, new CylinderGeometry(0.13, 0.13, 0.09, 14).rotateZ(Math.PI / 2), glow, x, 0, 0);
    add(head, new TorusGeometry(0.33, 0.03, 6, 16, Math.PI), dark);
  } else if (look.ears === "crown") for (const a of [0, 1, 2, 3, 4]) add(head, new ConeGeometry(0.06, 0.2, 4), glow, Math.sin(a * 1.257) * 0.17, 0.3, Math.cos(a * 1.257) * 0.17);
  else {
    add(head, new CylinderGeometry(0.018, 0.018, 0.24, 6), dark, 0, 0.36, 0);
    add(head, new SphereGeometry(0.06, 10, 8), glow, 0, 0.5, 0);
  }
  const limb = (x: number, y: number, r: number, l: number) => {
    const g = new Group();
    g.position.set(x, y, 0);
    body.add(g);
    add(g, new CapsuleGeometry(r, l, 3, 8), dark, 0, -l / 2, 0);
    return g;
  };
  const legs = [-0.15, 0.15].map((x) => limb(x, -0.18, 0.085, 0.42));
  const boots = legs.map((g) => add(g, new BoxGeometry(0.2, 0.15, 0.34), main, 0, -0.56, -0.05));
  const arms = [-0.35, 0.35].map((x) => limb(x, 0.3, 0.07, 0.34));
  arms.forEach((g) => add(g, new SphereGeometry(0.095, 10, 8), glow, 0, -0.42, 0));
  const flames = [-0.1, 0.1].map((x) => add(body, new ConeGeometry(0.09, 0.7, 8).rotateX(Math.PI), fire, x, -0.35, 0.3));
  const shield = add(root, new SphereGeometry(1.15, 24, 16), bubble, 0, 0.95, 0);
  for (const f of flames) f.visible = false;
  shield.visible = false;
  return { root, body, legs, arms, head, flames, shield, boots, dispose: () => trash.forEach((x) => x.dispose()) };
}

/** Die Wachdrohne, die nach einem Rempler hinterherfliegt */
export function makeDrone() {
  const root = new Group();
  const shell = new MeshLambertMaterial({ color: 0x37474f });
  const red = new MeshBasicMaterial({ color: 0xff1744 });
  const beam = new MeshBasicMaterial({ color: 0xff5252, transparent: true, opacity: 0.13, depthWrite: false, side: DoubleSide });
  const list = [new SphereGeometry(0.5, 20, 14).scale(1.3, 0.75, 1), new SphereGeometry(0.17, 12, 10), new TorusGeometry(0.34, 0.05, 8, 20).rotateX(Math.PI / 2), new ConeGeometry(0.9, 3.4, 20, 1, true).translate(0, -1.7, 0).rotateX(0.95)];
  root.add(new Mesh(list[0], shell));
  const eye = new Mesh(list[1], red);
  eye.position.set(0, 0.02, -0.45);
  root.add(eye);
  for (const x of [-0.85, 0.85]) {
    const ring = new Mesh(list[2], red);
    ring.position.set(x, 0.1, 0);
    root.add(ring);
  }
  root.add(new Mesh(list[3], beam));
  return { root, dispose: () => [...list, shell, red, beam].forEach((x) => x.dispose()) };
}

export function canvasTexture(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  paint(el.getContext("2d")!);
  const t = new CanvasTexture(el);
  t.colorSpace = SRGBColorSpace;
  return t;
}
export function itemSprite(k: DashItemKind) {
  const { icon, color } = ITEM_INFO[k];
  const map = canvasTexture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 20, 64, 64, 62);
    g.addColorStop(0, `${color}ff`);
    g.addColorStop(0.72, `${color}cc`);
    g.addColorStop(1, `${color}00`);
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    c.lineWidth = 5;
    c.strokeStyle = "#ffffff";
    c.beginPath();
    c.arc(64, 64, 48, 0, 7);
    c.stroke();
    c.font = "bold 56px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#ffffff";
    c.fillText(icon, 64, 68);
  });
  return new SpriteMaterial({ map, transparent: true });
}
export function nameSprite(text: string, color: string) {
  const map = canvasTexture(256, 64, (c) => {
    c.font = "600 34px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineWidth = 8;
    c.strokeStyle = "#000000aa";
    c.strokeText(text, 128, 32, 240);
    c.fillStyle = color;
    c.fillText(text, 128, 32, 240);
  });
  const material = new SpriteMaterial({ map, transparent: true, depthTest: false });
  const sprite = new Sprite(material);
  sprite.scale.set(2.2, 0.55, 1);
  return { sprite, dispose: () => { map.dispose(); material.dispose(); } };
}
