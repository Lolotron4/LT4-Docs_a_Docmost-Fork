// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Neonläufer": ein Lauf. Der Browser rechnet mit lib/arcade/dash und merkt sich die Eingaben, die der Server
// danach nachspielt. Diese Datei lädt erst beim Start eines Laufs, weil three.js groß ist.
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Alert, Button, Group, Stack, Text } from "@mantine/core";
import { IconPlayerPause } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  DashAction, DashEvent, dashFinish, DASH_HZ, DASH_ITEMS, dashKey, DashReward, DashRun, DashSave, dashSeed, dashTasks, newDashRun, readDashKeys, stepDash,
} from "@docmost/editor-ext";
import { SEAT_COLORS } from "../catalog";
import { playSound } from "../game-sound";
import { isTyping } from "../use-directions";
import { DASH_ZONES, ITEM_INFO, meters, TASK_TEXT, ZONE_LENGTH } from "./dash-names";
import type { DashScene } from "./dash-scene";
import { DashScene as Scene } from "./dash-scene";
import type { DashGhost } from "./dash-board";
import classes from "./dash.module.css";

const KEYS: Record<string, DashAction> = {
  arrowleft: "left", a: "left", arrowright: "right", d: "right", arrowup: "jump", w: "jump", " ": "jump", arrowdown: "roll", s: "roll", e: "shield", shift: "shield",
};
const COUNT_MS = 1500;
const SWIPE = 26;
const FALL_MS = 1100;

interface Game {
  run: DashRun;
  keys: string;
  /** Schritt der letzten aufgezeichneten Eingabe */
  noted: number;
  queue: DashAction[];
  was: { x: number; y: number; dist: number };
  ended: number;
  sent: boolean;
  /** bis dahin wird heruntergezählt */
  from: number;
  ghosts: { run: DashRun; list: { t: number; a: DashAction | null }[]; at: number; name: string; color: string }[];
}

export default function DashStage({ save, seed, level, ghosts, nameOf, waiting, last, onEnd, onAgain, onClose }: {
  save: DashSave;
  seed: number;
  level: string;
  ghosts: DashGhost[];
  nameOf: (seat: number) => string;
  /** der Server rechnet noch nach */
  waiting: boolean;
  /** letzter Lauf dieses Spiels */
  last: boolean;
  onEnd: (keys: string, gone: boolean) => void;
  onAgain: () => void;
  onClose: (tab: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language ?? "en";
  const [, draw] = useReducer((x: number) => x + 1, 0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [paused, setPaused] = useState(false);
  const [broken, setBroken] = useState(false);
  const [result, setResult] = useState<(DashReward & { over: string; done: number[] }) | null>(null);
  const g = useRef<Game | null>(null);
  if (!g.current) {
    const start = () => newDashRun(save, dashSeed(seed, save.runs), level);
    g.current = {
      run: start(), keys: "", noted: 0, queue: [], was: { x: 0, y: 0, dist: 0 }, ended: 0, sent: false, from: performance.now() + COUNT_MS,
      ghosts: ghosts.map((x) => ({ run: newDashRun(x.gear, dashSeed(seed, x.run), level), list: readDashKeys(x.keys) ?? [], at: 0, name: nameOf(x.seat), color: SEAT_COLORS[x.seat] })),
    };
  }
  const live = useRef({ paused, onEnd, result });
  live.current = { paused, onEnd, result };
  const tasks = useMemo(() => dashTasks(save.set), [save.set]);

  /** Lauf abschließen: Ergebnis zeigen und Eingaben zum Nachspielen schicken */
  const close = (gone = false) => {
    const s = g.current!;
    if (s.sent || (gone && !s.run.t)) return;
    s.sent = true;
    if (s.run.t > s.noted) s.keys += dashKey(s.run.t - s.noted, null);
    if (!gone) {
      const copy = structuredClone(save);
      const got = dashFinish(copy, s.run);
      setResult({ ...got, over: s.run.over || "left", done: got.up ? tasks.map((x) => x.goal) : copy.done });
      if (got.record || got.up) playSound("done");
    }
    if (s.keys) live.current.onEnd(s.keys, gone);
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    const el = canvas.current!;
    const s = g.current!;
    let scene: DashScene;
    try {
      scene = new Scene(el, save.skin, s.ghosts.map((x, i) => ({ run: x.run, name: x.name, color: x.color, skin: ghosts[i].skin })));
    } catch {
      setBroken(true);
      return;
    }
    const size = () => scene.resize(el.clientWidth, el.clientHeight);
    const watch = new ResizeObserver(size);
    watch.observe(el);
    size();
    let id = 0;
    let before = performance.now();
    let rest = 0;
    let shown = "";
    let steps = 0;
    const hear = (list: DashEvent[], now: number) => {
      const r = s.run;
      for (const e of list) {
        if (e.k === "coin") {
          playSound("ping", 1 + (r.stats.coins % 8) * 0.06, 0.45);
          if (e.z - r.dist > 1.5 || Math.abs(e.y - r.y) > 1.3) scene.pull(e.lane, e.y, e.z - r.dist, now);
          else scene.spark(e.lane, e.y + 0.4, e.z - r.dist, 0xffd54f, 4, now, 1.6);
        } else if (e.k === "item") {
          playSound(e.item === "jet" ? "launch" : e.item === "box" ? "coin" : "powerup");
          scene.spark(r.lane, r.y + 0.6, 0, 0xffffff, 16, now);
        } else if (e.k === "jump") playSound(r.power.boots ? "launch" : "slide", r.power.boots ? 1.4 : 1.2, 0.6);
        else if (e.k === "roll") playSound("slide", 0.7, 0.8);
        else if (e.k === "side") playSound("step", 1.3, 0.5);
        else if (e.k === "land") playSound("step", 0.8, 0.9);
        else if (e.k === "shield") playSound("beam");
        else if (e.k === "bump") {
          playSound("hurt");
          scene.bump(0.5);
          scene.spark(r.lane, r.y + 0.8, 0, 0xffab40, 14, now);
        } else if (e.k === "smash") {
          playSound("boom", 1.2, 0.5);
          scene.bump(0.35);
          scene.spark(r.lane, r.y + 0.6, 2, 0x40c4ff, 26, now, 5);
        } else if (e.k === "over" && r.over !== "time") {
          playSound("crash");
          scene.bump(0.9);
          scene.spark(r.lane, r.y + 0.6, 0, 0xff5252, 34, now, 4.5);
        }
      }
    };
    const loop = (now: number) => {
      id = requestAnimationFrame(loop);
      const r = s.run;
      const ms = now - before;
      before = now;
      const left = s.from - now;
      const still = live.current.paused || s.sent || !!r.over || left > 0;
      if (!still) rest = Math.min(rest + (ms * DASH_HZ) / 1000, 7);
      while (!still && rest >= 1 && !r.over) {
        rest--;
        s.was = { x: r.x, y: r.y, dist: r.dist };
        const a = s.queue.shift() ?? null;
        stepDash(r, a);
        if (a) {
          s.keys += dashKey(r.t - s.noted, a);
          s.noted = r.t;
        }
        hear(r.events, now);
        r.events.length = 0;
        for (const x of s.ghosts) if (x.at < x.list.length) {
          const next = x.list[x.at];
          const due = x.run.t + 1 === next.t;
          stepDash(x.run, due ? next.a : null);
          x.run.events.length = 0;
          if (due) x.at++;
        }
        if (++steps % 21 === 0 && !r.power.jet && r.vy === 0 && !r.roll) playSound("step", 1, 0.25);
      }
      if (r.over && !s.ended) {
        s.ended = now;
        rest = 1;
      }
      if (r.over && now - s.ended > FALL_MS) closeRef.current();
      if (live.current.result) return;
      if (!live.current.paused || shown === "") scene.render(r, s.was, r.over ? 1 : Math.min(1, rest), now, ms);
      const count = left > 0 ? Math.ceil(left / (COUNT_MS / 3)) : 0;
      const info = [Math.floor(r.score / 10), Math.floor(r.dist / 5), r.stats.coins, count, r.shields, r.chase > 0, ...Object.values(r.power).map((x) => Math.ceil(x / 12))].join();
      if (info !== shown) {
        if (count && !live.current.paused && !shown.includes(`,${count},`)) playSound("count");
        shown = info;
        draw();
      }
    };
    id = requestAnimationFrame(loop);
    const pause = () => !s.sent && !s.run.over && setPaused(true);
    const hide = () => document.hidden && pause();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("blur", pause);
    return () => {
      cancelAnimationFrame(id);
      watch.disconnect();
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("blur", pause);
      scene.dispose();
      // Fenster geschlossen: Was bis hier gelaufen ist, zählt
      closeRef.current(true);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (a: DashAction) => {
    const s = g.current!;
    if (!s.sent && !live.current.paused && !s.run.over && performance.now() >= s.from && s.queue.length < 4) s.queue.push(a);
  };
  /** Nach der Pause erst herunterzählen */
  const resume = () => {
    g.current!.from = performance.now() + COUNT_MS;
    setPaused(false);
  };
  const resumeRef = useRef(resume);
  resumeRef.current = resume;
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      // Ein Knopf im Fenster hat den Fokus: Leertaste gehört ihm
      if (k === " " && (live.current.paused || live.current.result)) return;
      if (k === "p") {
        if (!e.repeat && !g.current!.sent) {
          if (live.current.paused) resumeRef.current();
          else setPaused(true);
        }
      } else if (k in KEYS) {
        if (!e.repeat) go(KEYS[k]);
      } else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);

  // Wischen zählt schon während der Bewegung, nicht erst beim Loslassen. Zweimal tippen schaltet das Schutzfeld ein
  const touch = useRef({ x: 0, y: 0, on: false, moved: false, tap: 0 });
  const swipe = {
    onPointerDown: (e: React.PointerEvent) => {
      Object.assign(touch.current, { x: e.clientX, y: e.clientY, on: true, moved: false });
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const a = touch.current;
      if (!a.on) return;
      const [dx, dy] = [e.clientX - a.x, e.clientY - a.y];
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
      const dir: DashAction = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "roll" : "jump";
      Object.assign(a, { x: e.clientX, y: e.clientY, on: false, moved: true });
      go(dir);
    },
    onPointerUp: (e: React.PointerEvent) => {
      const a = touch.current;
      if (!a.moved && a.on) {
        if (e.timeStamp - a.tap < 320) go("shield");
        a.tap = e.timeStamp;
      }
      a.on = false;
    },
    onPointerCancel: () => (touch.current.on = false),
  };

  const { run, from } = g.current;
  if (broken) {
    return (
      <Alert color="orange" title={t("3D is not available")}>
        <Text size="sm">{t("This browser cannot show 3D graphics (WebGL). Turn on hardware acceleration in the browser settings or try another browser.")}</Text>
        <Button mt="xs" size="xs" onClick={() => onClose("run")}>{t("Back")}</Button>
      </Alert>
    );
  }
  const count = paused ? 0 : Math.ceil((from - performance.now()) / (COUNT_MS / 3));
  const zone = Math.floor(run.dist / ZONE_LENGTH);
  const active = [...DASH_ITEMS.filter((k) => k !== "box").map((k) => ({ k, left: run.power[k as "jet"], all: run.seconds[k as "jet"], icon: ITEM_INFO[k].icon, color: ITEM_INFO[k].color })), { k: "shield", left: run.power.shield, all: run.seconds.shield, icon: "🛡️", color: "#0288d1" }].filter((x) => x.left > 0);
  const ahead = g.current.ghosts.filter((x) => x.run.over || x.at >= x.list.length);
  return (
    <div className={classes.stage} data-stage={result ? "over" : "run"} data-dist={Math.floor(run.dist)}>
      <canvas ref={canvas} {...swipe} role="img" aria-label={t("Neon Runner")} onContextMenu={(e) => e.preventDefault()} />
      <div className={classes.hud}>
        <div className={classes.score}>
          <b data-score>{Math.floor(run.score).toLocaleString(lang)}</b>
          <span>× {run.multi * (run.power.double ? 2 : 1)} · {meters(run.dist, lang)}</span>
        </div>
        <div className={classes.coins}>🪙 {run.stats.coins.toLocaleString(lang)}</div>
      </div>
      <div className={classes.powers}>
        {active.map((x) => (
          <span key={x.k} style={{ "--part": `${(x.left / (x.all * DASH_HZ || 1)) * 100}%`, "--tone": x.color } as React.CSSProperties}><i>{x.icon}</i></span>
        ))}
      </div>
      {run.chase > 0 && !run.over && <div className={classes.warn}>⚠ {t("Do not bump again!")}</div>}
      {zone > 0 && run.dist % ZONE_LENGTH < 40 && !run.over && <div className={classes.zone}>{t(DASH_ZONES[zone % DASH_ZONES.length])}</div>}
      {ahead.length > 0 && !result && <div className={classes.others}>{ahead.map((x) => <span key={x.name} style={{ borderColor: x.color }}>{x.name}: {meters(x.run.dist, lang)}</span>)}</div>}
      {count > 0 && !result && (
        <div className={classes.count}>
          <b>{count}</b>
          {run.t === 0 && <span className={classes.keys}>{t("Arrow keys or W A S D: change lanes, jump, slide")}</span>}
          {run.t === 0 && <span className={classes.touch}>{t("Swipe to change lanes, jump and slide")}</span>}
        </div>
      )}
      {!result && !paused && (
        <div className={classes.tools}>
          <button type="button" aria-label={t("Pause")} onClick={(e) => { e.currentTarget.blur(); if (!run.over) setPaused(true); }}><IconPlayerPause size={20} /></button>
          {run.shields > 0 && !run.power.shield && (
            <button type="button" className={classes.shield} aria-label={t("Switch on force field ({{n}} left)", { n: run.shields })} onClick={(e) => { e.currentTarget.blur(); go("shield"); }}>🛡️ {run.shields}<small className={classes.keys}>E</small></button>
          )}
        </div>
      )}
      {paused && !result && (
        <div className={classes.over}>
          <div>
            <Stack gap="xs">
              <Text fw={700}>{t("Paused")}</Text>
              <Button onClick={(e) => { e.currentTarget.blur(); resume(); }}>{t("Continue")}</Button>
              <Button variant="default" onClick={() => (run.t ? close() : onClose("run"))}>{t("End run and keep the coins")}</Button>
            </Stack>
          </div>
        </div>
      )}
      {result && (
        <div className={classes.over}>
          <div role="status" data-result={result.over}>
            <Text fw={700} size="lg">
              {result.record ? `🏆 ${t("New record!")}` : result.over === "caught" ? t("Caught by the guard drone") : result.over === "crash" ? t("Crashed!") : result.over === "time" ? t("The time is up!") : t("Run ended")}
            </Text>
            <Text fz={34} fw={800} lh={1.2}>{result.score.toLocaleString(lang)}</Text>
            <Text size="sm">{meters(result.dist, lang)} · +{result.coins.toLocaleString(lang)} 🪙</Text>
            {!result.record && save.best > 0 && <Text size="xs" c="dimmed">{t("Your record: {{n}}", { n: save.best.toLocaleString(lang) })}</Text>}
            <div className={classes.tasks}>
              {tasks.map((x, i) => (
                <div key={x.id} data-done={result.done[i] >= x.goal || undefined}><span>{result.done[i] >= x.goal ? "✓ " : ""}{t(TASK_TEXT[x.id], { n: x.goal.toLocaleString(lang) })}</span><span>{Math.floor(result.done[i]).toLocaleString(lang)}</span></div>
              ))}
            </div>
            {result.up && <Text size="sm" fw={700} c="green">{t("All three tasks done: from now on you get × {{n}} points", { n: run.multi + 1 })}</Text>}
            <Group gap="xs" justify="center" mt="sm">
              {!last && <Button size="sm" loading={waiting} onClick={onAgain} data-again>{t("Run again")}</Button>}
              {!last && <Button size="sm" variant="default" onClick={() => onClose("shop")}>{t("Upgrades")}</Button>}
              <Button size="sm" variant="subtle" onClick={() => onClose("run")}>{t("Back")}</Button>
            </Group>
          </div>
        </div>
      )}
    </div>
  );
}
