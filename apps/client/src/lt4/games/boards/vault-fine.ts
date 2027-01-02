// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Altgeld, Modus „Hohe Details“: Spiegelungen, Metall, Schatten und feiner gemalte Oberflächen. Alles ist selbst
// gemalt oder berechnet, es wird nichts nachgeladen.
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, ConeGeometry, DirectionalLight, DoubleSide, FrontSide, type Material, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshPhongMaterial,
  MeshStandardMaterial, type Object3D, PMREMGenerator, Points, PointsMaterial, RepeatWrapping, Scene, type Side, SRGBColorSpace, type Texture, type WebGLRenderer, type WebGLRenderTarget,
} from "three";

export const noise = (a: number, b: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** Malt ein quadratisches Muster; `color` aus: Höhen statt Farben */
export function paint(size: number, draw: (c: CanvasRenderingContext2D) => void, repeat = true, color = true): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d")!);
  const t = new CanvasTexture(canvas);
  if (color) t.colorSpace = SRGBColorSpace;
  t.anisotropy = size > 256 ? 8 : 4;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

/** Eine kleine Halle aus Lichtflächen, die sich im Metall spiegelt */
export function reflections(renderer: WebGLRenderer): WebGLRenderTarget {
  const hall = new Scene();
  const box = (color: number, k: number, w: number, h: number, d: number, x: number, y: number, z: number, side: Side = FrontSide) => {
    const m = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(k), side }));
    m.position.set(x, y, z);
    hall.add(m);
  };
  box(0x6f7488, 0.55, 20, 10, 20, 0, 3, 0, BackSide);
  box(0x4a3b38, 0.6, 19, 0.2, 19, 0, -1.9, 0);
  for (const z of [-6, 0, 6]) box(0xffe9c4, 11, 3, 0.2, 1.6, 0, 7.7, z);
  for (const s of [-1, 1]) for (const z of [-7, -2.5, 2.5, 7]) box(s > 0 ? 0xffd9a8 : 0xbcd4ff, 3.2, 0.2, 5, 0.7, s * 9.7, 3, z);
  const gen = new PMREMGenerator(renderer);
  const map = gen.fromScene(hall, 0.03);
  gen.dispose();
  hall.traverse((o) => {
    (o as Mesh).geometry?.dispose();
    ((o as Mesh).material as Material | undefined)?.dispose();
  });
  return map;
}

/** Macht aus den einfachen Stoffen eines Bauteils solche, die Licht und Spiegelungen richtig zeigen */
export function refine(root: Object3D, cast = true) {
  const known = new Map<Material, Material>();
  const better = (m: Material): Material => {
    const old = known.get(m);
    if (old) return old;
    let next = m;
    if (m instanceof MeshPhongMaterial || m instanceof MeshLambertMaterial) {
      const shine = m instanceof MeshPhongMaterial ? m.shininess : 0;
      const metal: number = m.userData.metal ?? (shine >= 60 ? 0.8 : 0);
      next = new MeshStandardMaterial({
        color: m.color, map: m.map, emissive: m.emissive, emissiveIntensity: 0.1, side: m.side, transparent: m.transparent, opacity: m.opacity,
        metalness: metal, roughness: m.userData.rough ?? (metal ? 0.3 : shine ? 0.6 : 0.85),
        bumpMap: m.userData.bump ?? null, bumpScale: m.userData.deep ?? 1, flatShading: !!m.userData.edges,
      });
      m.dispose();
    }
    known.set(m, next);
    return next;
  };
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    m.material = Array.isArray(m.material) ? m.material.map(better) : better(m.material);
    const first = [m.material].flat()[0];
    const solid = first instanceof MeshStandardMaterial && !first.transparent;
    m.castShadow = cast && solid && !m.userData.flat;
    m.receiveShadow = solid;
  });
}

/** Licht mit Schatten, das der Person folgt */
export class Shade {
  readonly light = new DirectionalLight(0xffe6c4, 1.9);
  constructor(renderer: WebGLRenderer, scene: Scene) {
    renderer.shadowMap.enabled = true;
    const { shadow } = this.light;
    shadow.mapSize.set(2048, 2048);
    Object.assign(shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 34 });
    shadow.bias = -0.0006;
    shadow.normalBias = 0.035;
    this.light.castShadow = true;
    scene.add(this.light, this.light.target);
  }
  follow(x: number, z: number, yaw: number) {
    // In Schritten, sonst flimmern die Kanten beim Laufen
    const snap = (n: number) => Math.round(n * 2) / 2;
    const [cx, cz] = [snap(x + Math.sin(yaw) * 7), snap(z + Math.cos(yaw) * 7)];
    this.light.target.position.set(cx, 0, cz);
    this.light.position.set(cx + 5.5, 15, cz - 5);
  }
}

/** Staub im Licht rund um die Person */
export class Dust {
  readonly points: Points<BufferGeometry, PointsMaterial>;
  private seed: Float32Array;
  constructor(n = 260) {
    this.seed = Float32Array.from({ length: n * 3 }, (_, i) => noise(i, 9));
    const dot = paint(32, (c) => {
      const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, "#fff");
      g.addColorStop(1, "#fff0");
      c.fillStyle = g;
      c.fillRect(0, 0, 32, 32);
    }, false);
    const geo = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(n * 3), 3));
    this.points = new Points(geo, new PointsMaterial({ map: dot, color: 0xffe3b0, size: 0.035, transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false }));
    this.points.frustumCulled = false;
  }
  move(time: number, x: number, z: number) {
    const at = this.points.geometry.attributes.position as BufferAttribute;
    // Jedes Korn bleibt an seinem Ort im Raum und taucht vorn wieder auf, wenn man weitergeht
    const wrap = (n: number, mid: number, size: number) => mid + ((((n - mid) % size) + size * 1.5) % size) - size / 2;
    for (let i = 0; i < at.count; i++) {
      const [a, b, c] = [this.seed[i * 3], this.seed[i * 3 + 1], this.seed[i * 3 + 2]];
      at.setXYZ(i, wrap(a * 14 + Math.sin(time * 0.2 + b * 9) * 0.6, x, 14), 0.3 + ((b * 6.2 + time * 0.04 * (0.5 + c)) % 6.2), wrap(c * 14 + time * 0.08, z, 14));
    }
    at.needsUpdate = true;
  }
}
/** Lichtkegel unter einer Deckenlampe */
export function lightCone(height: number) {
  const fade = paint(64, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, "#777");
    g.addColorStop(1, "#000");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  }, false);
  const m = new Mesh(new ConeGeometry(2.6, height, 32, 1, true), new MeshBasicMaterial({ map: fade, color: 0xffdfa6, transparent: true, opacity: 0.16, side: DoubleSide, blending: AdditiveBlending, depthWrite: false, fog: false }));
  return m;
}

// ------------------------------------------------------------- gemalte Muster

type Tone = (k: number) => string;
/** Münze von oben: Randperlen, Kerbrand, geprägtes T mit Strahlen */
function coin(c: CanvasRenderingContext2D, r: number, tone: Tone, light: number) {
  const disc = (k: number, to: number) => {
    c.fillStyle = tone(to);
    c.beginPath();
    c.arc(0, 0, r * k, 0, 7);
    c.fill();
  };
  disc(1, light * 0.62);
  disc(0.95, light * 1.08);
  disc(0.83, light * 0.66);
  disc(0.79, light * 0.88);
  c.fillStyle = tone(light * 1.12);
  for (let i = 0; i < 28; i++) {
    c.beginPath();
    c.arc(Math.cos((i / 28) * Math.PI * 2) * r * 0.71, Math.sin((i / 28) * Math.PI * 2) * r * 0.71, r * 0.032, 0, 7);
    c.fill();
  }
  c.strokeStyle = tone(light * 0.76);
  c.lineWidth = r * 0.025;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    c.beginPath();
    c.moveTo(Math.cos(a) * r * 0.44, Math.sin(a) * r * 0.44);
    c.lineTo(Math.cos(a) * r * 0.63, Math.sin(a) * r * 0.63);
    c.stroke();
  }
  const letter = (d: number, to: number) => {
    c.fillStyle = tone(to);
    c.fillRect(-r * 0.32 + d, -r * 0.36 + d, r * 0.64, r * 0.17);
    c.fillRect(-r * 0.1 + d, -r * 0.36 + d, r * 0.2, r * 0.74);
    c.fillRect(-r * 0.2 + d, r * 0.3 + d, r * 0.4, r * 0.09);
  };
  letter(r * 0.035, light * 0.5);
  letter(0, light * 1.16);
}
/** Schein: Rahmen, Wellenlinien, Medaillon und Wertfelder */
function note(c: CanvasRenderingContext2D, w: number, h: number, tone: Tone, light: number) {
  const px = h / 100;
  const box = (x: number, y: number, a: number, b: number, to: number) => {
    c.fillStyle = tone(to);
    c.fillRect(x, y, a, b);
  };
  box(-w / 2, -h / 2, w, h, light);
  c.strokeStyle = tone(light * 0.62);
  c.lineWidth = 3 * px;
  c.strokeRect(-w / 2 + 7 * px, -h / 2 + 7 * px, w - 14 * px, h - 14 * px);
  c.lineWidth = px;
  c.strokeRect(-w / 2 + 12 * px, -h / 2 + 12 * px, w - 24 * px, h - 24 * px);
  c.strokeStyle = tone(light * 0.84);
  for (let k = -3; k <= 3; k++) {
    c.beginPath();
    for (let i = 0; i <= 40; i++) {
      const x = (i / 40 - 0.5) * (w - 30 * px);
      c.lineTo(x, k * 9 * px + Math.sin((i / 40) * Math.PI * 6 + k) * 6 * px);
    }
    c.stroke();
  }
  for (const [k, to] of [[1, 0.55], [0.9, 1.06], [0.76, 0.7], [0.7, 0.92]]) {
    c.fillStyle = tone(light * to);
    c.beginPath();
    c.ellipse(0, 0, 27 * px * k, 34 * px * k, 0, 0, 7);
    c.fill();
  }
  box(-12 * px, -15 * px, 24 * px, 7 * px, light * 0.45);
  box(-4 * px, -15 * px, 8 * px, 31 * px, light * 0.45);
  for (const s of [-1, 1]) {
    box(s * (w / 2 - 28 * px) - 11 * px, -30 * px, 22 * px, 15 * px, light * 0.6);
    box(s * (w / 2 - 28 * px) - 8 * px, -27 * px, 16 * px, 9 * px, light * 1.04);
    box(s * (w / 2 - 28 * px) - 11 * px, 22 * px, 22 * px, 4 * px, light * 0.6);
  }
}
const tones = (color: string): Tone => {
  const base = new Color(color);
  return (k) => `#${base.clone().multiplyScalar(k).getHexString()}`;
};

/** Haufen von oben, passend zur Größe der losen Stücke; einmal als Farbe, einmal als Höhe */
export function fineHeap(kind: 0 | 1, color: string) {
  const size = 1024;
  const draw = (tone: Tone, relief: boolean) => (c: CanvasRenderingContext2D) => {
    c.fillStyle = tone(relief ? 0 : 0.25);
    c.fillRect(0, 0, size, size);
    const many = kind ? 210 : 420;
    for (let i = 0; i < many; i++) {
      const [x, y] = [noise(i, 1) * size, noise(i, 2) * size];
      // Später gemalte Stücke liegen höher
      const light = relief ? 0.35 + (i / many) * 0.5 : (kind ? 0.34 : 0.66) + (i / many) * 0.28 + noise(i, 4) * 0.12;
      const room = kind ? 100 : 64;
      for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
        if (x + dx < -room || x + dx > size + room || y + dy < -room || y + dy > size + room) continue;
        c.save();
        c.translate(x + dx, y + dy);
        c.rotate(noise(i, 3) * Math.PI * 2);
        if (!relief) {
          c.shadowColor = "#000a";
          c.shadowBlur = 9;
          c.shadowOffsetY = 4;
          c.fillStyle = tone(light * 0.6);
          c.beginPath();
          if (kind) c.rect(-82, -39, 164, 78);
          else c.arc(0, 0, 57, 0, 7);
          c.fill();
          c.shadowColor = "transparent";
        }
        if (kind) note(c, 164, 78, tone, light);
        else {
          c.scale(1, 0.72 + noise(i, 5) * 0.28);
          coin(c, 57, tone, light);
        }
        c.restore();
      }
    }
  };
  return { map: paint(size, draw(tones(color), false)), bump: paint(size, draw(tones("#ffffff"), true), true, false) };
}
/** Seiten eines losen Stücks; hell, die Farbe kommt vom Material */
export function fineFace(kind: 0 | 1) {
  const draw = (k: number) => (c: CanvasRenderingContext2D) => {
    c.fillStyle = "#fff";
    c.fillRect(0, 0, 512, 512);
    c.translate(256, 256);
    if (kind) {
      c.scale(1, 512 / 244);
      note(c, 512, 244, tones("#ffffff"), k);
    } else coin(c, 256, tones("#ffffff"), k);
  };
  return { map: paint(512, draw(kind ? 0.5 : 0.92), false), bump: paint(512, draw(0.8), false, false) };
}
/** Gerändelter Münzrand */
export const fineEdge = () => {
  const t = paint(64, (c) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? "#b4b4b4" : "#fff";
      c.fillRect(i * 8, 0, 8, 64);
    }
  });
  t.repeat.set(9, 1);
  return t;
};
/** Steinboden mit Adern und Messingleisten, zwei mal zwei Platten */
export function fineFloor(colors: string[], brass: number) {
  const metal = `#${new Color(brass).multiplyScalar(0.8).getHexString()}`;
  return paint(1024, (c) => {
    for (const [x, y] of [[0, 0], [1, 1], [1, 0], [0, 1]]) {
      const base = tones(colors[(x + y) % 2]);
      c.save();
      c.beginPath();
      c.rect(x * 512, y * 512, 512, 512);
      c.clip();
      c.fillStyle = base(1.15);
      c.fillRect(x * 512, y * 512, 512, 512);
      for (let v = 0; v < 26; v++) {
        const s = x * 71 + y * 131 + v;
        let [px, py, a] = [x * 512 + noise(s, 1) * 512, y * 512 + noise(s, 2) * 512, noise(s, 3) * 6.3];
        c.strokeStyle = base(v % 3 ? 1.5 : 0.7);
        c.globalAlpha = 0.25 + noise(s, 4) * 0.3;
        c.lineWidth = 0.8 + noise(s, 5) * 2.4;
        c.beginPath();
        c.moveTo(px, py);
        for (let i = 0; i < 26; i++) {
          a += (noise(s, i + 10) - 0.5) * 0.9;
          px += Math.cos(a) * 15;
          py += Math.sin(a) * 15;
          c.lineTo(px, py);
        }
        c.stroke();
      }
      c.restore();
      // Raute in der Mitte jeder Platte
      c.strokeStyle = metal;
      c.lineWidth = 5;
      const [mx, my] = [x * 512 + 256, y * 512 + 256];
      for (const r of [96, 72]) {
        c.beginPath();
        c.moveTo(mx, my - r);
        c.lineTo(mx + r, my);
        c.lineTo(mx, my + r);
        c.lineTo(mx - r, my);
        c.closePath();
        c.stroke();
      }
    }
    c.strokeStyle = metal;
    c.lineWidth = 9;
    c.strokeRect(0, 0, 512, 512);
    c.strokeRect(512, 512, 512, 512);
  });
}
/** Wandfeld: eingelassene Tafel mit Fächer, wie in alten Bankhallen */
function panel(c: CanvasRenderingContext2D, tone: Tone, line: string) {
  c.fillStyle = tone(1);
  c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) {
    c.fillStyle = tone(0.93 + noise(i, 3) * 0.14);
    c.fillRect(noise(i, 1) * 512, noise(i, 2) * 512, 2, 14);
  }
  c.fillStyle = tone(0.55);
  c.fillRect(34, 34, 444, 444);
  c.fillStyle = tone(0.88);
  c.fillRect(46, 46, 432, 432);
  c.strokeStyle = line;
  c.lineWidth = 5;
  c.strokeRect(66, 66, 380, 380);
  c.save();
  c.beginPath();
  c.rect(66, 66, 380, 380);
  c.clip();
  c.lineWidth = 4;
  for (const r of [90, 170, 250]) {
    c.beginPath();
    c.arc(256, 446, r, Math.PI, 0);
    c.stroke();
  }
  for (let i = 1; i < 12; i++) {
    const a = Math.PI + (i / 12) * Math.PI;
    c.beginPath();
    c.moveTo(256 + Math.cos(a) * 90, 446 + Math.sin(a) * 90);
    c.lineTo(256 + Math.cos(a) * (i % 2 ? 250 : 330), 446 + Math.sin(a) * (i % 2 ? 250 : 330));
    c.stroke();
  }
  c.restore();
}
export const fineWall = (color: number, rib: number) => ({
  map: paint(512, (c) => panel(c, tones(`#${new Color(color).getHexString()}`), `#${new Color(rib).multiplyScalar(0.45).getHexString()}`)),
  bump: paint(512, (c) => panel(c, tones("#b0b0b0"), "#fff"), true, false),
});
/** Dasselbe Muster mit anderer Wiederholung, je nach Größe der Wand */
export function sized(t: Texture, w: number, h: number) {
  const x = t.clone();
  x.repeat.set(Math.max(1, Math.round(w / 3.5)), Math.max(1, Math.round(h / 3.5)));
  return x;
}
