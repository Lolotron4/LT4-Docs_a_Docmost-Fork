// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * 3D-Ansicht mit three.js. Alle Bausteine bestehen aus Quadern
 * (redstone-shapes.ts), die als Instanzen gezeichnet werden. Gezeichnet wird
 * nur bei Änderungen. Diese Datei wird erst geladen, wenn 3D gebraucht wird.
 */
import { useEffect, useRef, useState } from "react";
import { Text, useComputedColorScheme } from "@mantine/core";
import {
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DirectionalLight,
  DynamicDrawUsage,
  EdgesGeometry,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { type RsDir, rsInside, RS_VEC, type RsSize, rsSupportDir } from "@docmost/editor-ext";
import { type ShapeBox, shapeOf, shapesAt } from "./redstone-shapes";
import type { RedstoneSimHandle } from "./use-redstone-sim";
import type { RsCellPos, RsCursor, RsPointerEvent, RsSelection } from "./redstone-tools";
import classes from "./redstone.module.css";

/** Feines, selbst erzeugtes Pixelmuster mit dunklem Rand für ganze Blöcke */
function pixelTexture(): DataTexture {
  const n = 16;
  const data = new Uint8Array(n * n * 4);
  let seed = 7;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const edge = x === 0 || y === 0 || x === n - 1 || y === n - 1;
      const v = Math.round((edge ? 196 : 232) + ((seed >> 16) % 24));
      data.set([v, v, v, 255], (y * n + x) * 4);
    }
  const tex = new DataTexture(data, n, n, RGBAFormat);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

type Batch = { mesh: InstancedMesh; capacity: number; count: number };
type BatchKey = "full" | "fullGlow" | "lit" | "glow" | "clear";
type Pick = { pos: RsCellPos; min: [number, number, number]; max: [number, number, number] };

const tmpMatrix = new Matrix4();
const tmpColor = new Color();

class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(45, 1, 0.1, 400);
  readonly controls: OrbitControls;
  private batches: Record<BatchKey, Batch>;
  private unit = new BoxGeometry(1, 1, 1);
  private materials: Record<BatchKey, Material>;
  private texture = pixelTexture();
  private ground: Mesh | null = null;
  private grid: LineSegments | null = null;
  private frames: LineSegments[] = [];
  private edge = new EdgesGeometry(this.unit);
  private pending = 0;
  picks: Pick[] = [];
  private boxes: Record<BatchKey, { box: ShapeBox; at: [number, number, number] }[]> = { full: [], fullGlow: [], lit: [], glow: [], clear: [] };

  constructor(canvas: HTMLCanvasElement) {
    // preserveDrawingBuffer: sonst bleibt die Ansicht beim Drucken leer
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.scene.add(new AmbientLight(0xffffff, 1.5));
    const sun = new DirectionalLight(0xffffff, 2.2);
    sun.position.set(0.5, 1, 0.8);
    this.scene.add(sun);
    this.materials = {
      full: new MeshLambertMaterial({ map: this.texture }),
      fullGlow: new MeshBasicMaterial({ map: this.texture }),
      lit: new MeshLambertMaterial(),
      glow: new MeshBasicMaterial(),
      clear: new MeshLambertMaterial({ transparent: true, opacity: 0.45, depthWrite: false }),
    };
    this.batches = {
      full: this.makeBatch("full", 512),
      fullGlow: this.makeBatch("fullGlow", 64),
      lit: this.makeBatch("lit", 512),
      glow: this.makeBatch("glow", 256),
      clear: this.makeBatch("clear", 64),
    };
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 2;
    this.controls.maxDistance = 160;
    this.controls.addEventListener("change", () => this.requestRender());
  }

  private makeBatch(key: BatchKey, capacity: number): Batch {
    const mesh = new InstancedMesh(this.unit, this.materials[key], capacity);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    if (key === "clear") mesh.renderOrder = 1;
    this.scene.add(mesh);
    return { mesh, capacity, count: 0 };
  }

  setPlot(size: RsSize, dark: boolean) {
    for (const o of [this.ground, this.grid]) {
      if (!o) continue;
      this.scene.remove(o);
      o.geometry.dispose();
      (o.material as Material).dispose();
    }
    this.ground = new Mesh(
      new PlaneGeometry(size.w, size.l),
      new MeshBasicMaterial({ color: dark ? 0x24282d : 0xe3e8ec, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.set(size.w / 2, 0, size.l / 2);
    const pts: number[] = [];
    for (let x = 0; x <= size.w; x++) pts.push(x, 0, 0, x, 0, size.l);
    for (let z = 0; z <= size.l; z++) pts.push(0, 0, z, size.w, 0, z);
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(new Float32Array(pts), 3));
    this.grid = new LineSegments(geo, new LineBasicMaterial({ color: dark ? 0x3a4047 : 0xc3cad1 }));
    this.scene.add(this.ground, this.grid);
    this.requestRender();
  }

  /** Kamera so stellen, dass der Aufbau (oder der leere Platz) ins Bild passt */
  fit(size: RsSize, whole: boolean) {
    let min: [number, number, number] = [size.w / 2 - 3, 0, size.l / 2 - 3];
    let max: [number, number, number] = [size.w / 2 + 3, 1, size.l / 2 + 3];
    if (whole) {
      min = [0, 0, 0];
      max = [size.w, 2, size.l];
    } else if (this.picks.length) {
      min = [Infinity, 0, Infinity];
      max = [-Infinity, -Infinity, -Infinity];
      for (const p of this.picks)
        for (let k = 0; k < 3; k++) {
          min[k] = Math.min(min[k], p.min[k]);
          max[k] = Math.max(max[k], p.max[k]);
        }
    }
    const center = new Vector3((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
    const radius = Math.max(3, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2);
    const half = (this.camera.fov * Math.PI) / 360;
    const dist = (radius * 1.02) / Math.sin(Math.min(half, Math.atan(Math.tan(half) * this.camera.aspect)));
    this.controls.target.copy(center);
    this.camera.position.copy(center).add(new Vector3(0.28, 0.72, 0.85).normalize().multiplyScalar(dist));
    this.controls.update();
    this.requestRender();
  }

  resize(w: number, h: number) {
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.requestRender();
  }

  build(handle: RedstoneSimHandle, maxLayer: number) {
    const { sim, alpha } = handle.runner.current;
    const lists = this.boxes;
    for (const k of Object.keys(lists) as BatchKey[]) lists[k].length = 0;
    this.picks = [];
    for (let i = 0; i < sim.cells.length; i++) {
      const cell = sim.cells[i];
      if (!cell) continue;
      const pos = sim.pos(i);
      if (pos[1] > maxLayer) continue;
      for (const part of shapesAt(cell, alpha, cell.t === "dust" ? sim.dustSides(i) : undefined)) {
        const at: [number, number, number] = [pos[0] + part.offset[0], pos[1] + part.offset[1], pos[2] + part.offset[2]];
        for (const box of part.boxes) {
          const [x0, y0, z0, x1, y1, z1] = box.b;
          const full = x1 - x0 === 16 && y1 - y0 === 16 && z1 - z0 === 16;
          const key = !full || box.look === "clear" ? box.look : box.look === "glow" ? "fullGlow" : "full";
          lists[key].push({ box, at });
          this.picks.push({
            pos,
            min: [at[0] + x0 / 16, at[1] + y0 / 16, at[2] + z0 / 16],
            max: [at[0] + x1 / 16, at[1] + y1 / 16, at[2] + z1 / 16],
          });
        }
      }
    }
    for (const key of Object.keys(lists) as BatchKey[]) this.fill(key);
    this.requestRender();
  }

  private fill(key: BatchKey) {
    const list = this.boxes[key];
    let batch = this.batches[key];
    if (list.length > batch.capacity) {
      this.scene.remove(batch.mesh);
      batch.mesh.dispose();
      batch = this.batches[key] = this.makeBatch(key, Math.ceil(list.length * 1.5));
    }
    const { mesh } = batch;
    list.forEach(({ box, at }, n) => {
      const [x0, y0, z0, x1, y1, z1] = box.b;
      tmpMatrix.makeScale((x1 - x0) / 16, (y1 - y0) / 16, (z1 - z0) / 16);
      tmpMatrix.setPosition(at[0] + (x0 + x1) / 32, at[1] + (y0 + y1) / 32, at[2] + (z0 + z1) / 32);
      mesh.setMatrixAt(n, tmpMatrix);
      mesh.setColorAt(n, tmpColor.set(box.color));
    });
    mesh.count = list.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  /** Rahmen (Auswahl, Zeiger) neu setzen */
  setFrames(list: { min: number[]; max: number[]; color: number }[]) {
    for (const f of this.frames) {
      this.scene.remove(f);
      (f.material as Material).dispose();
    }
    this.frames = list.map(({ min, max, color }) => {
      const f = new LineSegments(this.edge, new LineBasicMaterial({ color }));
      f.position.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
      f.scale.set(max[0] - min[0] + 0.02, max[1] - min[1] + 0.02, max[2] - min[2] + 0.02);
      this.scene.add(f);
      return f;
    });
    this.requestRender();
  }

  /** Strahl durch den Bildpunkt: getroffener Block und Fläche, sonst Boden */
  pick(nx: number, ny: number, size: RsSize): { hit: RsCellPos | null; pos: RsCellPos; side: RsDir } | null {
    const o = this.camera.position;
    const dir = new Vector3(nx, ny, 0.5).unproject(this.camera).sub(o).normalize();
    const from = [o.x, o.y, o.z];
    const d = [dir.x, dir.y, dir.z];
    let best = Infinity;
    let hit: Pick | null = null;
    let normal: RsDir = 1;
    for (const p of this.picks) {
      let t0 = 0;
      let t1 = best;
      let face: RsDir = 1;
      for (let k = 0; k < 3 && t0 <= t1; k++) {
        if (Math.abs(d[k]) < 1e-9) {
          if (from[k] < p.min[k] || from[k] > p.max[k]) t0 = Infinity;
          continue;
        }
        const near = ((d[k] > 0 ? p.min[k] : p.max[k]) - from[k]) / d[k];
        const far = ((d[k] > 0 ? p.max[k] : p.min[k]) - from[k]) / d[k];
        if (near > t0) {
          t0 = near;
          // Normale zeigt zur Kamera
          face = (k === 0 ? (d[k] > 0 ? 4 : 5) : k === 1 ? (d[k] > 0 ? 0 : 1) : d[k] > 0 ? 2 : 3) as RsDir;
        }
        t1 = Math.min(t1, far);
      }
      if (t0 < t1 && t0 < best) {
        best = t0;
        hit = p;
        normal = face;
      }
    }
    if (hit) {
      const v = RS_VEC[normal];
      const pos: RsCellPos = [hit.pos[0] + v[0], hit.pos[1] + v[1], hit.pos[2] + v[2]];
      return { hit: hit.pos, pos, side: (normal ^ 1) as RsDir };
    }
    if (d[1] >= 0) return null;
    const t = -from[1] / d[1];
    const x = Math.floor(from[0] + d[0] * t);
    const z = Math.floor(from[2] + d[2] * t);
    return rsInside(size, x, 0, z) ? { hit: null, pos: [x, 0, z], side: 0 } : null;
  }

  requestRender() {
    if (this.pending) return;
    this.pending = requestAnimationFrame(() => {
      this.pending = 0;
      this.renderer.render(this.scene, this.camera);
    });
  }

  dispose() {
    cancelAnimationFrame(this.pending);
    this.controls.dispose();
    this.setFrames([]);
    cancelAnimationFrame(this.pending);
    for (const k of Object.keys(this.batches) as BatchKey[]) {
      this.batches[k].mesh.dispose();
      this.materials[k].dispose();
    }
    for (const o of [this.ground, this.grid]) {
      o?.geometry.dispose();
      (o?.material as Material | undefined)?.dispose();
    }
    this.edge.dispose();
    this.unit.dispose();
    this.texture.dispose();
    this.renderer.dispose();
  }
}

export interface RedstoneView3DProps {
  handle: RedstoneSimHandle;
  size: RsSize;
  /** Nur Ebenen bis hier zeigen */
  maxLayer: number;
  cursor: RsCursor;
  selection: RsSelection | null;
  marked: RsCellPos | null;
  onPointer: (e: RsPointerEvent) => void;
  onHover: (p: RsCellPos | null) => void;
  /** Hochzählen: Kamera neu ausrichten */
  fitKey: number;
  label: string;
  errorText: string;
}

export default function RedstoneView3D(props: RedstoneView3DProps) {
  const { handle, size, maxLayer, fitKey } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const [failed, setFailed] = useState(false);
  const live = useRef(props);
  live.current = props;
  const hover = useRef<ReturnType<Stage["pick"]>>(null);
  const dark = useComputedColorScheme("light") === "dark";
  const seen = useRef({ rev: -1, sim: null as unknown, alpha: 1, moving: false });
  const { visible } = handle;

  const rebuild = () => {
    const st = stage.current;
    if (!st) return;
    const { sim, alpha } = handle.runner.current;
    st.build(handle, live.current.maxLayer);
    seen.current = { rev: sim.revision, sim, alpha, moving: sim.cells.some((c) => c?.t === "moving") };
  };

  /** Mit Schleim oder Honig kann sich der Aufbau über den ganzen Platz bewegen */
  const moves = () => handle.runner.current.sim.cells.some((c) => c?.t === "slime" || c?.t === "honey");

  /** Feld, in das ein Klick bauen würde (kleine Bauteile werden ersetzt) */
  const target = (h: NonNullable<ReturnType<Stage["pick"]>>) => {
    const cell = h.hit && handle.runner.current.sim.at(...h.hit);
    return cell && rsSupportDir(cell) !== null ? { pos: h.hit!, side: undefined } : { pos: h.pos, side: h.side };
  };

  const drawFrames = () => {
    const st = stage.current;
    if (!st) return;
    const { cursor, selection, marked } = live.current;
    const list: Parameters<Stage["setFrames"]>[0] = [];
    const cellFrame = (p: RsCellPos, color: number) =>
      list.push({ min: p, max: [p[0] + 1, p[1] + 1, p[2] + 1], color });
    if (marked) cellFrame(marked, 0x339af0);
    if (selection)
      list.push({
        min: selection.a.map((v, k) => Math.min(v, selection.b[k])),
        max: selection.a.map((v, k) => Math.max(v, selection.b[k]) + 1),
        color: 0x339af0,
      });
    const h = hover.current;
    if (h) {
      if (cursor.kind === "place" || cursor.kind === "paste") {
        const t = target(h);
        for (const g of cursor.ghost(t.pos, t.side).slice(0, 60))
          for (const { b } of shapeOf(g.cell).slice(0, 3))
            list.push({
              min: [g.pos[0] + b[0] / 16, g.pos[1] + b[1] / 16, g.pos[2] + b[2] / 16],
              max: [g.pos[0] + b[3] / 16, g.pos[1] + b[4] / 16, g.pos[2] + b[5] / 16],
              color: 0x37b24d,
            });
      } else if (h.hit) cellFrame(h.hit, cursor.kind === "erase" ? 0xfa5252 : dark ? 0xced4da : 0x495057);
    }
    st.setFrames(list);
  };

  // WebGL nur aufbauen, solange der Block sichtbar ist (Browser erlauben wenige Kontexte)
  const camera = useRef<{ pos: Vector3; target: Vector3 } | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !visible) return;
    let st: Stage;
    try {
      st = new Stage(canvas);
    } catch {
      setFailed(true);
      return;
    }
    stage.current = st;
    st.resize(canvas.clientWidth, canvas.clientHeight);
    st.setPlot(size, dark);
    rebuild();
    if (camera.current) {
      st.camera.position.copy(camera.current.pos);
      st.controls.target.copy(camera.current.target);
      st.controls.update();
    } else st.fit(size, moves());
    drawFrames();
    const ro = new ResizeObserver(() => st.resize(canvas.clientWidth, canvas.clientHeight));
    ro.observe(canvas);
    // Mausrad zoomt mit Strg oder nach einem Klick in die Ansicht, sonst scrollt die Seite
    const onWheel = (e: WheelEvent) => {
      st.controls.enableZoom = e.ctrlKey || e.metaKey || document.activeElement === canvas;
    };
    canvas.addEventListener("wheel", onWheel, { capture: true, passive: true });
    return () => {
      camera.current = { pos: st.camera.position.clone(), target: st.controls.target.clone() };
      ro.disconnect();
      canvas.removeEventListener("wheel", onWheel, { capture: true });
      stage.current = null;
      st.dispose();
    };
  }, [visible]);

  useEffect(
    () =>
      handle.subscribe(() => {
        const { sim, alpha } = handle.runner.current;
        const s = seen.current;
        if (s.sim === sim && s.rev === sim.revision && !(s.moving && s.alpha !== alpha)) return;
        rebuild();
      }),
    [handle],
  );
  useEffect(() => {
    stage.current?.setPlot(size, dark);
    rebuild();
  }, [size, dark, maxLayer]);
  const firstFit = useRef(true);
  useEffect(() => {
    if (firstFit.current) {
      firstFit.current = false;
      return;
    }
    stage.current?.fit(size, moves());
  }, [fitKey, size.w, size.h, size.l]);
  useEffect(drawFrames);

  const pickAt = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return (
      stage.current?.pick(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2, size) ?? null
    );
  };
  const down = useRef<{ x: number; y: number } | null>(null);

  if (failed)
    return (
      <div className={classes.noWebgl}>
        <Text size="sm" c="dimmed">
          {props.errorText}
        </Text>
      </div>
    );
  return (
    <canvas
      // Nach dispose() ist der alte Kontext verbraucht: neues Canvas je Aufbau
      key={visible ? "on" : "off"}
      ref={canvasRef}
      className={classes.canvas}
      tabIndex={0}
      aria-label={props.label}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        canvasRef.current?.focus({ preventScroll: true });
        down.current = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
      }}
      onPointerMove={(e) => {
        if (e.buttons) return;
        const h = pickAt(e);
        if (JSON.stringify(h) === JSON.stringify(hover.current)) return;
        hover.current = h;
        props.onHover(h?.hit ?? null);
        drawFrames();
      }}
      onPointerUp={(e) => {
        const d = down.current;
        down.current = null;
        if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) return;
        const h = pickAt(e);
        if (!h) return;
        const t = target(h);
        props.onPointer({ phase: "click", pos: t.pos, hit: h.hit, side: t.side });
      }}
      onPointerLeave={() => {
        hover.current = null;
        props.onHover(null);
        drawFrames();
      }}
    />
  );
}
