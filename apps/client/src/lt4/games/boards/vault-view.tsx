// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Altgeld: Bild, Steuerung mit Maus, Tastatur und Finger, Abladen und Aufheben im Vorbeigehen.
import { MutableRefObject, useEffect, useRef, useState } from "react";
import { Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { vtBag, vtCellPos, vtIntake, vtLevelOf, vtReach, VtResult, VtRun, VtStep, vtSwing, vtTube } from "@docmost/editor-ext";
import { VaultMate, VaultScene } from "./vault-scene";
import classes from "./vault.module.css";

const TURN = 2.1;
const WALK_MS = 1_000;
/** Tasten in Textfeldern gehören dem Feld; die Reiter daneben sind Auswahlknöpfe und stören nicht */
const typing = (e: KeyboardEvent) => !!(e.target as HTMLElement | null)?.closest?.("input:not([type=radio]), textarea, select, [contenteditable=true]");

export interface VaultViewProps {
  now: MutableRefObject<VtRun>;
  clock: () => number;
  me: number;
  coop: boolean;
  mates: VaultMate[];
  can: boolean;
  auto: boolean;
  /** hohe Details; ein Wechsel baut das Bild neu auf */
  fine: boolean;
  /** Ort und Blick, überleben den Wechsel */
  spot: MutableRefObject<[number, number, number, number] | null>;
  /** Knopf „Greifen“ auf dem Touchscreen gedrückt */
  hold: MutableRefObject<boolean>;
  act: (kind: VtStep[0], a?: number, b?: number) => VtResult | null;
  onKey: (key: "auto" | "overload" | "rally" | "fine") => void;
  /** Wirbel von außen auslösen (Knopf) */
  vortex: MutableRefObject<() => void>;
}

export default function VaultView(props: VaultViewProps) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef(props);
  live.current = props;
  const [failed, setFailed] = useState(false);
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);

  useEffect(() => {
    const el = canvas.current!;
    let scene: VaultScene;
    try {
      scene = new VaultScene(el, live.current.now.current, live.current.me, live.current.fine);
      const { spot } = live.current;
      if (spot.current) [scene.x, scene.z, scene.yaw, scene.pitch] = spot.current;
      spot.current = null;
    } catch {
      setFailed(true);
      return;
    }
    const keys = new Set<string>();
    let mouse = false;
    const fingers = new Map<number, { x: number; y: number; x0: number; y0: number; walk: boolean }>();
    let walk = { ahead: 0, side: 0 };
    let last = performance.now();
    let drawn: VtRun | null = null;
    let told = 0;
    let toldAt: [number, number] = [scene.x, scene.z];
    let dropped = 0;
    let frame = 0;

    const vortex = () => {
      const p = live.current;
      if (scene.aim < 0) return;
      const cell = scene.aim;
      const r = p.act("w", cell);
      if (r) scene.grab(cell, 200, false);
    };
    live.current.vortex.current = vortex;

    /** Alles, was von allein geht: greifen, abladen, Fundstücke aufheben */
    const work = () => {
      const p = live.current;
      if (!p.can) return;
      const r = p.now.current;
      const me = r.people[p.me];
      const at = p.clock();
      const reach = vtReach(r);
      const load = me.bag[0] + me.bag[1];
      const far = (x: number, z: number) => Math.hypot(x - scene.x, z - scene.z);
      if (load && at - dropped > 900) {
        for (const level of [scene.level, scene.level + 1]) {
          if (level > r.open || !vtTube(r, level) || far(...vtIntake(level)) > reach) continue;
          dropped = at;
          const done = p.act("d", level);
          if (done?.drop) scene.unload(level, done.drop);
          break;
        }
      }
      for (const [id, cell, max] of r.hidden) if (r.heap[cell] <= max && vtLevelOf(cell) <= r.open && far(...vtCellPos(cell)) < Math.min(reach, 3)) p.act("f", id);
      if ((mouse || p.hold.current || p.auto || keys.has("Space")) && scene.aim >= 0 && at >= me.hit + vtSwing(r) && load < vtBag(r)) {
        const cell = scene.aim;
        const done = p.act("s", cell);
        if (done) scene.grab(cell, done.got, done.gold > 0);
      }
      // Den anderen zeigen, wo man gerade ist
      if (p.coop && at - told > WALK_MS && far(...toldAt) > 0.6) {
        told = at;
        toldAt = [scene.x, scene.z];
        p.act("m", Math.round(scene.x * 100), Math.round(scene.z * 100));
      }
    };
    const loop = (time: number) => {
      frame = requestAnimationFrame(loop);
      const p = live.current;
      if (drawn !== p.now.current) {
        drawn = p.now.current;
        scene.setRun(drawn, p.me, p.mates);
      }
      const on = (...list: string[]) => (list.some((k) => keys.has(k)) ? 1 : 0);
      const ahead = on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown") + walk.ahead;
      const side = on("KeyD") - on("KeyA") + walk.side;
      scene.frame(time - last, { ahead, side, turn: (on("ArrowLeft") - on("ArrowRight")) * TURN }, p.can);
      last = time;
      work();
    };
    frame = requestAnimationFrame(loop);

    const size = () => scene.resize(el.clientWidth, el.clientHeight);
    const watch = new ResizeObserver(size);
    watch.observe(el);
    size();

    const locked = () => document.pointerLockElement === el;
    const down = (e: PointerEvent) => {
      el.focus({ preventScroll: true });
      if (e.pointerType === "mouse") {
        if (e.button) return;
        mouse = true;
        // Ohne Zeigersperre (z. B. verboten) bleibt Umsehen durch Ziehen
        if (!locked()) void Promise.resolve(el.requestPointerLock?.()).catch(() => {});
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: 0, y0: 0, walk: false });
        return;
      }
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      const box = el.getBoundingClientRect();
      const [x, y] = [e.clientX - box.left, e.clientY - box.top];
      const first = x < box.width * 0.45 && ![...fingers.values()].some((f) => f.walk);
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, walk: first });
      if (first) setStick({ x, y, dx: 0, dy: 0 });
    };
    const moved = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && locked()) return scene.look(e.movementX * 0.0024, e.movementY * 0.0024);
      const f = fingers.get(e.pointerId);
      if (!f) return;
      if (f.walk) {
        const [dx, dy] = [e.clientX - f.x0, e.clientY - f.y0];
        const k = Math.max(1, Math.hypot(dx, dy) / 46);
        walk = { ahead: -dy / k / 46, side: dx / k / 46 };
        setStick((s) => s && { ...s, dx: dx / k, dy: dy / k });
      } else {
        const fast = e.pointerType === "mouse" ? 0.004 : 0.0065;
        scene.look((e.clientX - f.x) * fast, (e.clientY - f.y) * fast);
      }
      Object.assign(f, { x: e.clientX, y: e.clientY });
    };
    const up = (e: PointerEvent) => {
      if (e.pointerType === "mouse") mouse = false;
      if (fingers.get(e.pointerId)?.walk) {
        walk = { ahead: 0, side: 0 };
        setStick(null);
      }
      fingers.delete(e.pointerId);
    };
    const press = (e: KeyboardEvent) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const button = !!(e.target as HTMLElement | null)?.closest?.("button, a, input[type=radio]");
      const move = /^(Key[WASD]|Arrow(Up|Down|Left|Right)|Space)$/.test(e.code);
      if (button && (e.code === "Space" || e.code.startsWith("Arrow"))) return;
      if (move) {
        keys.add(e.code);
        e.preventDefault();
      } else if (e.repeat) return;
      else if (e.code === "KeyQ") vortex();
      else if (e.code === "KeyE") live.current.onKey("overload");
      else if (e.code === "KeyR") live.current.onKey("rally");
      else if (e.code === "KeyF") live.current.onKey("auto");
      else if (e.code === "KeyG") live.current.onKey("fine");
    };
    const release = (e: KeyboardEvent) => keys.delete(e.code);
    const stop = () => {
      keys.clear();
      mouse = false;
    };
    const lost = (e: Event) => e.preventDefault();
    el.addEventListener("pointerdown", down);
    el.addEventListener("webglcontextlost", lost);
    window.addEventListener("pointermove", moved);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("keydown", press);
    window.addEventListener("keyup", release);
    window.addEventListener("blur", stop);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      if (locked()) document.exitPointerLock();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("webglcontextlost", lost);
      window.removeEventListener("pointermove", moved);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", release);
      window.removeEventListener("blur", stop);
      live.current.spot.current = [scene.x, scene.z, scene.yaw, scene.pitch];
      scene.dispose();
    };
  }, []);

  if (failed) return <div className={classes.failed}><Text ta="center">{t("This browser cannot show 3D right now. Drones and machines keep working, and you can still buy upgrades.")}</Text></div>;
  return (
    <>
      <canvas ref={canvas} className={classes.canvas} tabIndex={0} aria-label={t("View into the vault")} />
      <span className={classes.cross} aria-hidden />
      {stick && (
        <span className={classes.stick} style={{ left: stick.x, top: stick.y }} aria-hidden>
          <i style={{ transform: `translate(${stick.dx}px, ${stick.dy}px)` }} />
        </span>
      )}
    </>
  );
}
