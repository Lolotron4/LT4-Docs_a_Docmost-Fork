// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Neonläufer": die 3D-Ansicht. Die Figur bleibt am Nullpunkt, die Stadt kommt ihr entgegen.
import {
  BackSide, BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DirectionalLight, DynamicDrawUsage, Fog, HemisphereLight, InstancedMesh, Material, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera,
  PlaneGeometry, Points, PointsMaterial, Quaternion, RepeatWrapping, Scene, SphereGeometry, Sprite, SpriteMaterial, Texture, Vector3, WebGLRenderer,
} from "three";
import { DASH_CHASE, DASH_HZ, DASH_ITEMS, DASH_LANE, dashObjectZ, DashItemKind, DashRun, DashSkin } from "@docmost/editor-ext";
import { ZONE_LENGTH } from "./dash-names";
import { canvasTexture, itemSprite, makeDrone, makeMaterials, makeRunner, nameSprite, obstacleGeometry, Runner } from "./dash-models";

export interface GhostView { run: DashRun; name: string; color: string; skin: DashSkin }
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; born: number; life: number; color: Color }
interface Flyer { x: number; y: number; z: number; born: number }

const ROAD = 20;
const SLOT = 13;
const SLOTS = 14;
const COINS = 260;
const BITS = 160;
/** Himmel oben, Horizont und Nebel, Licht, Häuser */
const ZONES = [
  [0x0b0633, 0x7b2ff7, 0xb9a7ff, 0x8f86d8],
  [0x04263f, 0x14a3a8, 0xa8f0ee, 0x6f9fae],
  [0x3a1035, 0xf2784b, 0xffd9b0, 0xc48a7c],
  [0x02180f, 0x12b76a, 0xb0ffd8, 0x6aa58c],
].map((z) => z.map((c) => new Color(c)));
const NEON = [0xff4081, 0x18ffff, 0xffea00, 0x76ff03, 0xe040fb, 0xff9100].map((c) => new Color(c));
const hash = (n: number) => {
  let a = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  a = Math.imul(a ^ (a >>> 13), 0xc2b2ae35);
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
};
const mix = (a: number, b: number, f: number) => a + (b - a) * f;

export class DashScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(62, 1, 0.1, 190);
  private trash: { dispose: () => void }[] = [];
  private materials = makeMaterials();
  private shapes = new Map<string, BufferGeometry>();
  private meshes = new Map<number, Mesh>();
  private sprites = new Map<number, Sprite>();
  private icons = Object.fromEntries(DASH_ITEMS.map((k) => [k, itemSprite(k)])) as Record<DashItemKind, SpriteMaterial>;
  private runner: Runner;
  private drone = makeDrone();
  private droneNear = 1;
  private ghosts: { view: GhostView; body: Runner; label: ReturnType<typeof nameSprite> }[] = [];
  private road: Texture;
  private walls: InstancedMesh[] = [];
  private signs: InstancedMesh;
  private lamps: InstancedMesh;
  private lights: InstancedMesh;
  private coins: InstancedMesh;
  private bitMesh: InstancedMesh;
  private sky: Mesh;
  private hemi = new HemisphereLight(0xffffff, 0x30304a, 2.4);
  private bits: Bit[] = [];
  private flyers: Flyer[] = [];
  private shake = 0;
  private slot = NaN;
  private zoneAt = -1;
  private pixels: number;
  private slow = 0;
  private frames = 0;
  private calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  private m = new Matrix4();
  private q = new Quaternion();
  private p = new Vector3();
  private s = new Vector3();
  private c = new Color();
  private tall = 0;

  constructor(canvas: HTMLCanvasElement, skin: DashSkin, ghosts: GhostView[]) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.pixels = Math.min(window.devicePixelRatio || 1, 2);
    const { scene } = this;
    scene.fog = new Fog(0x7b2ff7, 45, 125);
    scene.add(this.hemi);
    const sun = new DirectionalLight(0xffffff, 2.2);
    sun.position.set(-4, 9, 7);
    scene.add(sun);
    const keep = <T extends { dispose: () => void }>(x: T) => (this.trash.push(x), x);

    this.sky = new Mesh(keep(new SphereGeometry(170, 16, 12)), keep(new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false })));
    this.sky.geometry.setAttribute("color", new BufferAttribute(new Float32Array(this.sky.geometry.attributes.position.count * 3), 3));
    this.sky.renderOrder = -2;
    scene.add(this.sky);
    const stars = new Float32Array(260 * 3);
    for (let i = 0; i < 260; i++) {
      const a = mix(-1.5, 1.5, hash(i * 3));
      const h = 0.12 + hash(i * 3 + 1) * 1.1;
      stars.set([Math.sin(a) * Math.cos(h) * 160, Math.sin(h) * 160, -Math.cos(a) * Math.cos(h) * 160], i * 3);
    }
    const starShape = keep(new BufferGeometry());
    starShape.setAttribute("position", new BufferAttribute(stars, 3));
    const sparkle = new Points(starShape, keep(new PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8, depthWrite: false })));
    sparkle.renderOrder = -1;
    scene.add(sparkle);

    this.road = keep(canvasTexture(256, 512, (c) => {
      c.fillStyle = "#1c1b2e";
      c.fillRect(0, 0, 256, 512);
      for (let i = 0; i < 900; i++) {
        c.fillStyle = `rgba(255,255,255,${0.02 + hash(i) * 0.035})`;
        c.fillRect(hash(i + 5000) * 256, hash(i + 9000) * 512, 3, 3);
      }
      c.fillStyle = "#24233c";
      for (const x of [0, 1, 2]) c.fillRect(16 + x * 77, 0, 70, 512);
      c.shadowBlur = 14;
      for (const [x, color] of [[8, "#ff4fd8"], [248, "#ff4fd8"]] as const) {
        c.fillStyle = c.shadowColor = color;
        c.fillRect(x - 3, -20, 6, 552);
      }
      c.fillStyle = c.shadowColor = "#4ff3ff";
      for (const x of [89, 167]) for (let y = 20; y < 512; y += 128) c.fillRect(x - 2, y, 4, 70);
    }));
    this.road.wrapT = RepeatWrapping;
    this.road.repeat.set(1, 200 / ROAD);
    this.road.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const floor = new Mesh(keep(new PlaneGeometry(DASH_LANE * 3.3, 200)), keep(new MeshBasicMaterial({ map: this.road })));
    floor.rotation.x = -Math.PI / 2;
    floor.position.z = -80;
    scene.add(floor);
    const side = new Mesh(keep(new PlaneGeometry(120, 200)), keep(new MeshLambertMaterial({ color: 0x2a2942 })));
    side.rotation.x = -Math.PI / 2;
    side.position.set(0, -0.06, -80);
    scene.add(side);

    const instanced = (g: BufferGeometry, mat: Material, n: number) => {
      const mesh = new InstancedMesh(keep(g), keep(mat), n);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      this.trash.push(mesh);
      scene.add(mesh);
      return mesh;
    };
    // Drei Haustypen, die Fenster sind bei jedem gleich groß
    [11, 19, 32].forEach((h, i) => {
      const map = keep(canvasTexture(128, 256, (c) => {
        c.fillStyle = "#8c88b5";
        c.fillRect(0, 0, 128, 256);
        for (let y = 0; y < 10; y++) for (let x = 0; x < 5; x++) {
          const v = hash(i * 1000 + y * 10 + x);
          c.fillStyle = v < 0.45 ? "#1b1a33" : v < 0.75 ? "#fff1b8" : v < 0.9 ? "#8ff5ff" : "#ff9fe0";
          c.fillRect(9 + x * 23.5, 8 + y * 25, 15, 15);
        }
      }));
      map.wrapS = map.wrapT = RepeatWrapping;
      const g = new BoxGeometry(9, h, SLOT - 1.5).translate(0, h / 2, 0);
      const uv = g.attributes.uv as BufferAttribute;
      // Dach und Boden ohne Fenster
      for (let k = 0; k < uv.count; k++) uv.setXY(k, k >= 8 && k < 16 ? 0.01 : uv.getX(k) * 1.4, k >= 8 && k < 16 ? 0.01 : (uv.getY(k) * h) / 14);
      this.walls.push(instanced(g, new MeshBasicMaterial({ map }), SLOTS * 2));
    });
    this.signs = instanced(new BoxGeometry(0.25, 1, 1), new MeshBasicMaterial(), SLOTS * 2);
    this.lamps = instanced(new BoxGeometry(0.14, 5, 0.14).translate(0, 2.5, 0), new MeshLambertMaterial({ color: 0x55537a }), SLOTS * 2);
    this.lights = instanced(new BoxGeometry(1.1, 0.1, 0.3), new MeshBasicMaterial({ color: 0xfff3c4 }), SLOTS * 2);
    this.coins = instanced(new CylinderGeometry(0.3, 0.3, 0.09, 16).rotateX(Math.PI / 2), new MeshLambertMaterial({ color: 0xffc400, emissive: 0x9a6200 }), COINS);
    this.bitMesh = instanced(new BoxGeometry(0.12, 0.12, 0.12), new MeshBasicMaterial(), BITS);

    this.runner = makeRunner(skin);
    scene.add(this.runner.root, this.drone.root);
    this.ghosts = ghosts.map((view) => {
      const body = makeRunner(view.skin, view.color);
      const label = nameSprite(view.name, view.color);
      label.sprite.position.y = 2.15;
      body.root.add(label.sprite);
      scene.add(body.root);
      return { view, body, label };
    });
  }

  resize(w: number, h: number) {
    if (!w || !h) return;
    this.renderer.setPixelRatio(this.pixels);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Hochkant: so weit aufziehen, dass alle drei Spuren zu sehen sind
    this.tall = Math.max(0, Math.min(1, (1.25 - w / h) / 0.7));
    this.camera.fov = mix(60, 78, this.tall);
    this.camera.updateProjectionMatrix();
  }

  spark(lane: number, y: number, ahead: number, color: number, n: number, now: number, force = 3) {
    for (let i = 0; i < n && this.bits.length < BITS; i++) {
      const r = () => (Math.random() - 0.5) * 2 * force;
      this.bits.push({ x: (lane - 1) * DASH_LANE, y: y + Math.random(), z: -ahead, vx: r(), vy: Math.abs(r()) + 1, vz: r(), born: now, life: 350 + Math.random() * 350, color: new Color(color) });
    }
  }
  /** Eingesammelte Münze fliegt zur Figur */
  pull(lane: number, y: number, ahead: number, now: number) {
    if (this.flyers.length < 40) this.flyers.push({ x: (lane - 1) * DASH_LANE, y: y + 0.7, z: -ahead, born: now });
  }
  bump(force: number) {
    if (!this.calm) this.shake = Math.max(this.shake, force);
  }

  private place(mesh: InstancedMesh, i: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) {
    mesh.setMatrixAt(i, this.m.compose(this.p.set(x, y, z), this.q, this.s.set(sx, sy, sz)));
  }

  /** Häuser, Schilder und Laternen neu verteilen, wenn die Figur einen Abschnitt weiter ist */
  private city(dist: number) {
    const first = Math.floor(dist / SLOT) - 1;
    if (first !== this.slot) {
      this.slot = first;
      this.q.identity();
      const count = [0, 0, 0];
      let n = 0;
      for (let i = 0; i < SLOTS; i++) for (const side of [-1, 1]) {
        const at = first + i;
        const key = at * 2 + (side > 0 ? 1 : 0);
        const kind = Math.floor(hash(key) * 3);
        const h = [11, 19, 32][kind];
        const x = side * (11.2 + hash(key + 7000) * 2.5);
        const z = -at * SLOT;
        const mesh = this.walls[kind];
        this.place(mesh, count[kind], x, 0, z);
        mesh.setColorAt(count[kind]++, this.c.setHSL(0, 0, 0.72 + hash(key + 300) * 0.28).multiply(this.tone));
        // Leuchtschild an der Hauswand
        const sh = 1.2 + hash(key + 900) * 3.5;
        this.place(this.signs, n, x - side * 4.65, 3 + hash(key + 1200) * (h - 8), z + (hash(key + 1500) - 0.5) * 7, 1, sh, 0.7 + hash(key + 1800) * 2);
        this.signs.setColorAt(n, NEON[Math.floor(hash(key + 2100) * NEON.length)]);
        this.place(this.lamps, n, side * 4.7, 0, z);
        this.place(this.lights, n, side * 4.2, 5, z);
        n++;
      }
      this.walls.forEach((w, i) => (w.count = count[i]));
      for (const w of [...this.walls, this.signs, this.lamps, this.lights]) {
        w.instanceMatrix.needsUpdate = true;
        if (w.instanceColor) w.instanceColor.needsUpdate = true;
      }
    }
    for (const w of [...this.walls, this.signs, this.lamps, this.lights]) w.position.z = dist;
  }
  private tone = new Color(1, 1, 1);

  private zone(dist: number) {
    // Auf den letzten 90 Metern geht ein Viertel ins nächste über
    const k = Math.floor(dist / ZONE_LENGTH);
    const f = Math.max(0, (dist - k * ZONE_LENGTH - (ZONE_LENGTH - 90)) / 90);
    const key = k * 100 + Math.round(f * 30);
    if (key === this.zoneAt) return;
    this.zoneAt = key;
    const [a, b] = [ZONES[k % ZONES.length], ZONES[(k + 1) % ZONES.length]];
    const [top, low, light, house] = [0, 1, 2, 3].map((i) => a[i].clone().lerp(b[i], f));
    (this.scene.fog as Fog).color.copy(low).multiplyScalar(0.62);
    this.hemi.color.copy(light);
    this.tone.copy(house);
    this.slot = NaN;
    const pos = this.sky.geometry.attributes.position;
    const col = this.sky.geometry.attributes.color as BufferAttribute;
    const edge = (this.scene.fog as Fog).color;
    for (let i = 0; i < pos.count; i++) {
      const h = Math.max(0, Math.min(1, pos.getY(i) / 95));
      this.c.copy(edge).lerp(top, Math.sqrt(h));
      col.setXYZ(i, this.c.r, this.c.g, this.c.b);
    }
    col.needsUpdate = true;
  }

  private pose(b: Runner, r: DashRun, x: number, y: number, now: number) {
    const target = (r.lane - 1) * DASH_LANE;
    b.root.position.set(x, y, 0);
    const lean = Math.max(-1, Math.min(1, target - x));
    b.root.rotation.z = -lean * 0.28;
    b.root.rotation.y = -lean * 0.4;
    const fly = r.power.jet > 0;
    const air = !fly && (r.vy !== 0 || r.soon === "roll");
    b.body.rotation.set(0, 0, 0);
    b.body.position.y = 0.85;
    if (r.over && r.over !== "time") {
      b.body.rotation.x = 1.35;
      b.body.position.y = 0.3;
      b.legs.forEach((g, i) => (g.rotation.x = i ? 0.5 : -0.5));
      b.arms.forEach((g) => (g.rotation.x = 2.6));
    } else if (r.roll) {
      // Zusammengerollt rutschen
      b.body.position.y = 0.42;
      b.body.rotation.x = -(36 - r.roll) * 0.35;
      b.legs.forEach((g) => (g.rotation.x = 1.9));
      b.arms.forEach((g) => (g.rotation.x = 1.5));
    } else if (fly) {
      b.body.rotation.x = -0.75;
      b.legs.forEach((g, i) => (g.rotation.x = -0.35 + Math.sin(now / 160 + i * 2) * 0.12));
      b.arms.forEach((g) => (g.rotation.x = 2.7));
    } else if (air) {
      b.body.rotation.x = -0.12;
      b.legs.forEach((g, i) => (g.rotation.x = i ? 1.05 : -0.55));
      b.arms.forEach((g, i) => (g.rotation.x = i ? -1.2 : 2.3));
    } else {
      const a = r.dist * 1.55;
      b.body.rotation.x = -0.16;
      b.body.position.y = 0.85 + Math.abs(Math.sin(a)) * 0.07;
      b.legs.forEach((g, i) => (g.rotation.x = Math.sin(a + i * Math.PI) * 1.05));
      b.arms.forEach((g, i) => (g.rotation.x = -Math.sin(a + i * Math.PI) * 1.1 + 0.25));
    }
    b.flames.forEach((f, i) => {
      f.visible = fly;
      f.scale.y = 0.8 + Math.sin(now / 28 + i * 2) * 0.3;
    });
    b.boots.forEach((f) => f.scale.set(r.power.boots ? 1.35 : 1, r.power.boots ? 1.7 : 1, r.power.boots ? 1.25 : 1));
    b.shield.visible = r.power.shield > 0 && (r.power.shield > DASH_HZ * 2 || Math.floor(now / 120) % 2 === 0);
    b.root.visible = !(r.safe && !r.over && !fly && Math.floor(now / 90) % 3 === 0);
  }

  /** f = Anteil zwischen dem vorigen und dem aktuellen Schritt, damit es auf jedem Bildschirm ruhig läuft */
  render(r: DashRun, was: { x: number; y: number; dist: number }, f: number, now: number, ms: number) {
    const x = mix(was.x, r.x, f);
    const y = mix(was.y, r.y, f);
    const dist = mix(was.dist, r.dist, f);
    this.zone(dist);
    this.city(dist);
    this.road.offset.y = (dist / ROAD) % 1;
    this.pose(this.runner, r, x, y, now);

    // Hindernisse
    const seen = new Set<number>();
    for (const o of r.objects) {
      if (o.gone) continue;
      seen.add(o.id);
      let mesh = this.meshes.get(o.id);
      if (!mesh) {
        const look = o.id % 15;
        const key = `${o.k}|${o.len}|${o.k === "wall" ? look % 3 : o.k === "truck" || o.k === "ramp" ? look % 5 : 0}`;
        let shape = this.shapes.get(key);
        if (!shape) this.shapes.set(key, (shape = obstacleGeometry(o.k, o.len, look)));
        mesh = new Mesh(shape, this.materials);
        mesh.position.x = (o.lane - 1) * DASH_LANE;
        this.meshes.set(o.id, mesh);
        this.scene.add(mesh);
      }
      mesh.position.z = dist - dashObjectZ(o, dist);
      // Vorbei: Hohes verdeckt sonst die Figur, wenn es an der Kamera vorbeikommt
      mesh.visible = (o.k !== "wall" && o.k !== "high") || mesh.position.z < 1.4;
      if (o.k === "mover") mesh.position.y = 0.04 + Math.sin(now / 90) * 0.03;
    }
    for (const [id, mesh] of this.meshes) if (!seen.has(id)) {
      this.scene.remove(mesh);
      this.meshes.delete(id);
    }
    // Extras
    const there = new Set<number>();
    for (const c of r.items) {
      if (c.z < dist - 4) continue;
      there.add(c.id);
      let sprite = this.sprites.get(c.id);
      if (!sprite) {
        sprite = new Sprite(this.icons[c.k]);
        sprite.scale.set(1.35, 1.35, 1);
        this.sprites.set(c.id, sprite);
        this.scene.add(sprite);
      }
      sprite.position.set((c.lane - 1) * DASH_LANE, c.y + 1.05 + Math.sin(now / 250) * 0.12, dist - c.z);
    }
    for (const [id, sprite] of this.sprites) if (!there.has(id)) {
      this.scene.remove(sprite);
      this.sprites.delete(id);
    }
    // Münzen
    this.q.setFromAxisAngle(this.p.set(0, 1, 0), now / 260);
    let n = 0;
    for (const c of r.coins) if (c.z > dist - 4 && n < COINS - 40) this.place(this.coins, n++, (c.lane - 1) * DASH_LANE, c.y + 0.7, dist - c.z);
    this.flyers = this.flyers.filter((c) => now - c.born < 170);
    for (const c of this.flyers) {
      const a = (now - c.born) / 170;
      this.place(this.coins, n++, mix(c.x, x, a), mix(c.y, y + 1, a), mix(c.z, 0, a), 1 - a * 0.6, 1 - a * 0.6, 1 - a * 0.6);
    }
    this.coins.count = n;
    this.coins.instanceMatrix.needsUpdate = true;
    // Funken
    this.bits = this.bits.filter((b) => now - b.born < b.life);
    this.q.identity();
    const move = ((dist - this.lastDist) || 0);
    this.lastDist = dist;
    this.bits.forEach((b, i) => {
      const dt = Math.min(0.05, ms / 1000);
      b.x += b.vx * dt;
      b.y = Math.max(0.05, b.y + b.vy * dt);
      b.z += b.vz * dt + move * 0.5;
      b.vy -= 12 * dt;
      const size = 1 - (now - b.born) / b.life;
      this.place(this.bitMesh, i, b.x, b.y, b.z, size, size, size);
      this.bitMesh.setColorAt(i, b.color);
    });
    this.bitMesh.count = this.bits.length;
    this.bitMesh.instanceMatrix.needsUpdate = true;
    if (this.bitMesh.instanceColor) this.bitMesh.instanceColor.needsUpdate = true;

    // Geister laufen auf gleicher Höhe, bis zu ihrem Ende. Dort bleiben sie stehen
    this.ghosts.forEach(({ view, body }, i) => {
      const g = view.run;
      this.pose(body, g, g.x + (i % 2 ? 0.25 : -0.25), g.y, now);
      body.root.position.z = dist - Math.min(dist, g.over || g.dist < r.dist - 1 ? g.dist : dist);
      body.root.visible = body.root.position.z < 6;
      // Auf derselben Spur würde er die eigene Figur verdecken
      const close = Math.abs(g.x - x) < 0.8 && Math.abs(g.y - y) < 1 && body.root.position.z < 0.5;
      body.body.visible = !close;
    });

    // Drohne: am Start kurz zu sehen, nach einem Rempler dicht dran
    const caught = r.over === "crash" || r.over === "caught";
    const near = caught || r.t < 2 * DASH_HZ ? 1 : r.chase / DASH_CHASE > 0.12 ? 1 : 0;
    this.droneNear += (near - this.droneNear) * Math.min(1, ms / 260);
    this.drone.root.visible = this.droneNear > 0.03;
    this.drone.root.scale.setScalar(0.55);
    this.drone.root.position.set(x * 0.8 + (x > 1 ? -1.5 : 1.5) + Math.sin(now / 500) * 0.25, y * 0.7 + 2.5 + Math.sin(now / 320) * 0.14, mix(8, caught ? 0.7 : 1.5, this.droneNear));

    // Kamera
    const cam = this.camera;
    this.shake *= Math.exp(-ms / 130);
    const j = () => (Math.random() - 0.5) * this.shake;
    cam.position.set(x * 0.62 + j(), mix(3.9, 4.8, this.tall) + y * 0.72 + j(), mix(6.4, 7.6, this.tall));
    cam.lookAt(x * 0.72, 1.25 + y * 0.62, -7);
    this.sky.position.set(cam.position.x, 0, 0);
    this.renderer.render(this.scene, cam);
    this.watch(ms);
  }
  private lastDist = 0;

  /** Schafft das Gerät es nicht flüssig, wird die Auflösung kleiner */
  private watch(ms: number) {
    if (ms > 200) return;
    this.slow += ms;
    if (++this.frames < 50) return;
    const mean = this.slow / this.frames;
    this.slow = this.frames = 0;
    if (mean < 26 || this.pixels <= 0.6) return;
    this.pixels = Math.max(0.6, this.pixels * 0.75);
    const el = this.renderer.domElement;
    this.resize(el.clientWidth, el.clientHeight);
  }

  dispose() {
    for (const x of [...this.trash, ...this.materials, ...this.shapes.values(), this.runner, this.drone]) x.dispose();
    for (const x of Object.values(this.icons)) {
      x.map?.dispose();
      x.dispose();
    }
    for (const x of this.ghosts) {
      x.body.dispose();
      x.label.dispose();
    }
    this.renderer.dispose();
  }
}
