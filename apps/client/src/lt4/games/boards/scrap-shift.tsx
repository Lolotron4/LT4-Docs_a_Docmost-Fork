// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Eine Schicht auf dem Schrottplatz: Der Browser rechnet mit festen Schritten und schickt die Schläge alle paar Sekunden.
import { PointerEvent, useEffect, useRef, useState } from "react";
import { Button, Group, Switch, Text } from "@mantine/core";
import { useLocalStorage, useReducedMotion } from "@mantine/hooks";
import { useTranslation } from "react-i18next";
import { newScrapWorld, playScrap, SCRAP_H, SCRAP_HZ, SCRAP_KINDS, SCRAP_W, ScrapFx, scrapHit, ScrapRun, ScrapStep, scrapTick, ScrapWorld } from "@docmost/editor-ext";
import { playSound, SoundName } from "../game-sound";
import { useMoney } from "../use-money";
import { Fx, FX_MS, paintScrap } from "./scrap-art";
import { FIND_TEXTS } from "./scrap-names";
import classes from "./scrap.module.css";

const SEND_MS = 1_500;
/** Kurz stehen lassen, was zuletzt passiert ist */
const END_MS = 1_100;
const SOUND: Record<ScrapFx["k"], SoundName> = { hit: "clack", crit: "bumper", pop: "coin", zap: "zap", drop: "boom", blast: "crash", coffee: "pour", find: "powerup" };

export function ScrapShift({ run, seed, play }: { run: ScrapRun; seed: number; play: (s: ScrapStep) => unknown }) {
  const { t } = useTranslation();
  const money = useMoney();
  const calm = useReducedMotion();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [auto, setAuto] = useLocalStorage({ key: "lt4-scrap-auto", defaultValue: false, getInitialValueInEffect: false });
  /** Erst los, wenn jemand auf das Feld drückt, auch nach einer Pause */
  const [paused, setPaused] = useState(true);
  const [over, setOver] = useState(false);
  const [resumed] = useState(run.shift!.length > 0);
  const world = useRef<ScrapWorld | null>(null);
  if (!world.current) {
    const hits = run.shift!;
    world.current = hits.length ? playScrap(run, seed, hits, hits[hits.length - 3]) : newScrapWorld(run, seed);
  }
  const s = useRef({ aim: null as { x: number; y: number } | null, down: false, hitAt: -1e9, hits: 0, fx: [] as Fx[], queue: [] as number[], sent: 0, last: 0, rest: 0, ended: 0, done: false });
  const live = useRef({ auto, paused, play, money, t, calm });
  live.current = { auto, paused, play, money, t, calm };

  const end = () => {
    const g = s.current;
    if (g.done) return;
    g.done = true;
    if (g.queue.length) live.current.play(["h", g.queue]);
    g.queue = [];
    live.current.play(["e", world.current!.t]);
  };

  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    const w = world.current!;
    let frame = 0;
    const size = () => {
      const px = Math.min(2, window.devicePixelRatio || 1);
      el.width = Math.round(el.clientWidth * px);
      el.height = Math.round((el.width * SCRAP_H) / SCRAP_W);
    };
    size();
    const watch = new ResizeObserver(size);
    watch.observe(el);
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const g = s.current;
      const { auto: hover, paused: still } = live.current;
      const dt = Math.min(100, now - (g.last || now));
      g.last = now;
      if (!still && !w.over) {
        g.rest += dt;
        while (g.rest >= 1000 / SCRAP_HZ && !w.over) {
          g.rest -= 1000 / SCRAP_HZ;
          const { aim } = g;
          if (aim && w.t >= w.ready && (g.down || (hover && w.things.some((o) => o.hp > 0 && Math.hypot(o.x - aim.x, o.y - aim.y) <= w.stats.reach)))) {
            const [x, y] = [Math.round(aim.x), Math.round(aim.y)];
            const at = w.t;
            if (scrapHit(w, x, y)) {
              g.queue.push(at, x, y);
              g.hits++;
              g.hitAt = now;
            }
          }
          scrapTick(w);
        }
        if (w.over) {
          g.ended = now;
          playSound("done");
          setOver(true);
        }
        if (g.queue.length && now - g.sent > SEND_MS) {
          g.sent = now;
          live.current.play(["h", g.queue]);
          g.queue = [];
        }
      }
      for (const f of w.fx) {
        g.fx.push({ ...f, at: now, seed: g.fx.length * 37 + Math.round(now) });
        playSound(SOUND[f.k], f.k === "pop" ? 0.8 + SCRAP_KINDS[f.kind!].tier * 0.06 + (f.gold ? 0.4 : 0) : 0.95 + Math.random() * 0.1, f.k === "hit" ? 0.5 : 1);
      }
      w.fx.length = 0;
      g.fx = g.fx.filter((f) => now - f.at < FX_MS).slice(-160);
      c.setTransform(el.width / SCRAP_W, 0, 0, el.width / SCRAP_W, 0, 0);
      paintScrap(c, w, { now, aim: g.aim, tool: run.tool, hitAt: g.hitAt, hits: g.hits, fx: g.fx, calm: live.current.calm, money: live.current.money, finds: (i) => live.current.t(FIND_TEXTS[i]).replace(/^\S+ /, "") });
      if (w.over && now - g.ended > END_MS) end();
    };
    frame = requestAnimationFrame(loop);
    const hide = () => {
      if (!document.hidden) return;
      s.current.down = false;
      setPaused(true);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "p" || e.repeat || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement)?.tagName ?? "")) return;
      setPaused((x) => !x);
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("keydown", key);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const point = (e: PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    s.current.aim = {
      x: Math.min(SCRAP_W, Math.max(0, ((e.clientX - r.left) / r.width) * SCRAP_W)),
      y: Math.min(SCRAP_H, Math.max(0, ((e.clientY - r.top) / r.height) * SCRAP_H)),
    };
  };
  return (
    <>
      <div className={classes.yard}>
        <canvas
          ref={canvas} className={classes.canvas} data-idle={paused || undefined} role="img" aria-label={t("Scrapyard: hold the mouse button and move over the devices")}
          onPointerDown={(e) => {
            if (e.button) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            point(e);
            s.current.down = true;
            setPaused(false);
          }}
          onPointerMove={point}
          onPointerUp={(e) => {
            s.current.down = false;
            if (e.pointerType !== "mouse") s.current.aim = null;
          }}
          onPointerCancel={() => (s.current.down = false)}
          onPointerLeave={() => !s.current.down && (s.current.aim = null)}
          onContextMenu={(e) => e.preventDefault()}
        />
        {(paused || over) && (
          <div className={classes.veil}>
            <div>
              <Text fw={800} size="xl">{over ? t("Out of strength, day over") : resumed || s.current.hits ? t("Paused") : t("Day {{n}}", { n: run.day })}</Text>
              {!over && <Text size="sm">{auto ? t("Press here, then keep the pointer over a device until it falls apart") : t("Press here and keep holding over a device until it falls apart")}</Text>}
            </div>
          </div>
        )}
      </div>
      <Group justify="space-between">
        <Switch size="xs" checked={auto} onChange={(e) => setAuto(e.currentTarget.checked)} label={t("Hit without holding the button")} />
        <Group gap="xs">
          <Button size="xs" variant="default" disabled={over} onClick={() => setPaused((x) => !x)}>{paused ? t("Continue") : `${t("Pause")} (P)`}</Button>
          <Button size="xs" variant="subtle" color="gray" disabled={over} onClick={end}>{t("Finish for today")}</Button>
        </Group>
      </Group>
    </>
  );
}
