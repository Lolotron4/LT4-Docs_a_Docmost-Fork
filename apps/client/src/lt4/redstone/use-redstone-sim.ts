// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Hält die laufende Simulation: Zeit, Pause, Einzelschritte. Rechnet nur,
 * solange der Block sichtbar ist. Die Ansichten hängen sich mit subscribe()
 * an und zeichnen selbst (kein React-Neuaufbau je Tick).
 */
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RedstoneSim, type RsMap, type RsSize } from "@docmost/editor-ext";
import { playRedstoneSounds } from "./redstone-sound";

export interface RedstoneRunner {
  sim: RedstoneSim;
  /** Bruchteil bis zum nächsten Tick (für fließende Kolben) */
  alpha: number;
}

export interface RedstoneSimHandle {
  runner: RefObject<RedstoneRunner>;
  /** Wird je Bild aufgerufen, wenn sich etwas geändert hat */
  subscribe: (fn: () => void) => () => void;
  use: (x: number, y: number, z: number) => boolean;
  step: (ticks: number) => void;
  reset: () => void;
  visible: boolean;
}

const MAX_TICKS_PER_FRAME = 12;

export function useRedstoneSim(opts: {
  blocks: RsMap;
  size: RsSize;
  running: boolean;
  speed: number;
  sound: boolean;
  containerRef: RefObject<HTMLElement | null>;
}): RedstoneSimHandle {
  const { blocks, size, running, speed, sound, containerRef } = opts;
  const runner = useRef<RedstoneRunner>(null as unknown as RedstoneRunner);
  const applied = useRef<{ blocks: RsMap; size: RsSize } | null>(null);
  const listeners = useRef(new Set<() => void>());
  const [visible, setVisible] = useState(false);
  const live = useRef({ blocks, size, sound });
  live.current = { blocks, size, sound };

  if (!runner.current) {
    runner.current = { sim: new RedstoneSim(blocks, size), alpha: 1 };
    applied.current = { blocks, size };
  }

  const emit = useCallback(() => {
    for (const fn of listeners.current) fn();
  }, []);
  const flushSounds = useCallback(() => {
    const { sim } = runner.current;
    if (live.current.sound) playRedstoneSounds(sim.sounds);
    sim.sounds = [];
  }, []);

  const reset = useCallback(() => {
    const { blocks: b, size: s } = live.current;
    runner.current = { sim: new RedstoneSim(b, s), alpha: 1 };
    applied.current = { blocks: b, size: s };
    emit();
  }, [emit]);

  // Umgebaut: laufende Simulation weiterführen, bei neuer Größe neu beginnen
  useEffect(() => {
    const prev = applied.current!;
    if (prev.blocks === blocks && prev.size === size) return;
    if (prev.size.w !== size.w || prev.size.h !== size.h || prev.size.l !== size.l) {
      reset();
      return;
    }
    const { sim } = runner.current;
    if (sim.overload) {
      reset();
      return;
    }
    sim.applyEdit(prev.blocks, blocks);
    applied.current = { blocks, size };
    flushSounds();
    emit();
  }, [blocks, size, reset, emit, flushSounds]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver((e) => setVisible(e[e.length - 1].isIntersecting), { rootMargin: "100px" });
    io.observe(el);
    return () => io.disconnect();
  }, [containerRef]);

  useEffect(() => {
    if (!running || !visible) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const r = runner.current;
      acc += Math.min(0.25, (now - last) / 1000) * 20 * speed;
      last = now;
      let n = 0;
      while (acc >= 1 && n < MAX_TICKS_PER_FRAME) {
        r.sim.tick();
        acc -= 1;
        n++;
      }
      if (n === MAX_TICKS_PER_FRAME) acc = 0;
      r.alpha = Math.min(1, acc);
      flushSounds();
      emit();
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      runner.current.alpha = 1;
      emit();
    };
  }, [running, visible, speed, emit, flushSounds]);

  return useMemo(
    () => ({
      runner,
      visible,
      reset,
      subscribe: (fn) => {
        listeners.current.add(fn);
        return () => {
          listeners.current.delete(fn);
        };
      },
      use: (x, y, z) => {
        const done = runner.current.sim.use(x, y, z);
        flushSounds();
        emit();
        return done;
      },
      step: (ticks) => {
        for (let i = 0; i < ticks; i++) runner.current.sim.tick();
        runner.current.alpha = 1;
        flushSounds();
        emit();
      },
    }),
    [visible, reset, emit, flushSounds],
  );
}
