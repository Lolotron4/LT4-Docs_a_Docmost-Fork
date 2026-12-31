// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Datenputz": ein Einsatz. Der Browser rechnet mit lib/arcade/sweep und merkt sich die Eingaben, die der
// Server danach nachspielt.
import { useEffect, useReducer, useRef, useState } from "react";
import { Badge, Button, Group, Progress, Stack, Text } from "@mantine/core";
import { IconPlayerPause, IconShieldBolt } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  newSweepRun, stepSweep, sweepBossSector, sweepDrive, SWEEP_DRIVES, SweepEvent, SWEEP_H, SWEEP_HZ, sweepKey, sweepReward, SweepReward, SweepRun, SweepSave, SWEEP_W,
} from "@docmost/editor-ext";
import { formatBig } from "../big-number";
import { boardPixels } from "../full-screen";
import { playSound } from "../game-sound";
import { isTyping } from "../use-directions";
import { directionTo, fileMap, Flash, Fresh, paintDisk, paintRot, paintRun, Spark, sparkColor } from "./sweep-art";
import { BOSS_NAMES, sectorLabel, TRIAL_INFO } from "./sweep-names";
import classes from "./sweep.module.css";

const TIDY_MS = 1500;
const MOVE: Record<string, [number, number]> = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };

interface Game {
  run: SweepRun;
  keys: string;
  held: Set<string>;
  /** Ziel des Zeigers im Spielfeld, null = Tastatur */
  target: { x: number; y: number } | null;
  pulse: boolean;
  sparks: Spark[];
  flashes: Flash[];
  fresh: Fresh[];
  ended: number;
  sent: boolean;
}

export function SweepStage({ save, seed, level, sector, trial, limit, waiting, onEnd, onAgain, onNext, onClose }: {
  save: SweepSave;
  seed: number;
  level: string;
  sector: number;
  trial: number;
  limit: number;
  /** der Server rechnet noch nach */
  waiting: boolean;
  onEnd: (keys: string, gone: boolean) => void;
  onAgain: () => void;
  onNext?: () => void;
  onClose: (to: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const [, draw] = useReducer((x: number) => x + 1, 0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState<(SweepReward & { over: string }) | null>(null);
  const g = useRef<Game | null>(null);
  if (!g.current) {
    g.current = { run: newSweepRun(save, seed, level, sector, trial, limit), keys: "", held: new Set(), target: null, pulse: false, sparks: [], flashes: [], fresh: [], ended: 0, sent: false };
  }
  const live = useRef({ paused, onEnd });
  live.current = { paused, onEnd };

  /** Einsatz abschließen: Ergebnis zeigen und Eingaben zum Nachspielen schicken */
  const close = (gone = false) => {
    const s = g.current!;
    if (s.sent || (gone && !s.keys)) return;
    s.sent = true;
    if (!gone) setResult({ ...sweepReward(save, s.run), over: s.run.over || "left" });
    if (s.keys) live.current.onEnd(s.keys, gone);
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    const px = boardPixels(SWEEP_H, (window.devicePixelRatio || 1) * 1.35);
    el.width = SWEEP_W * px;
    el.height = SWEEP_H * px;
    const files = fileMap(seed + sector);
    const floor = document.createElement("canvas");
    floor.width = el.width;
    floor.height = el.height;
    const f = floor.getContext("2d")!;
    f.setTransform(px, 0, 0, px, 0, 0);
    paintDisk(f, sector, files);
    let id = 0;
    let last = performance.now();
    let rest = 0;
    let shown = "";
    const hear = (list: SweepEvent[], now: number) => {
      const s = g.current!;
      for (const e of list) {
        if (e.k === "shot") playSound("shot", 1.1, 0.35);
        else if (e.k === "kill") {
          playSound(e.foe === "boss" ? "boom" : "pop", 1, e.foe === "boss" ? 1 : 0.6);
          const color = sparkColor(e.foe, sector);
          for (let i = 0; i < (e.foe === "boss" ? 60 : 9) && s.sparks.length < 260; i++) {
            const a = Math.random() * 6.3;
            const v = 40 + Math.random() * (e.foe === "boss" ? 260 : 110);
            s.sparks.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, born: now, life: 300 + Math.random() * 300, color });
          }
        } else if (e.k === "crit" && s.sparks.length < 260) for (let i = 0; i < 4; i++) s.sparks.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160, born: now, life: 220, color: "#fff3bf" });
        else if (e.k === "zap" || e.k === "blast") {
          if (s.flashes.length < 80) s.flashes.push({ e, born: now });
          playSound(e.k === "zap" ? "zap" : "drop", 1, 0.3);
        } else if (e.k === "pulse") {
          s.flashes.push({ e: { k: "pulse", x: s.run.x, y: s.run.y }, born: now });
          playSound("beam");
        } else if (e.k === "fix") s.fresh.push({ c: e.c, born: now });
        else if (e.k === "take") playSound("tick", 1.4, 0.5);
        else if (e.k === "hurt") playSound("hurt");
        else if (e.k === "backup") playSound("powerup");
        else if (e.k === "boss") playSound("cannon");
        else if (e.k === "won") playSound("done");
        else if (e.k === "dead") playSound("crash");
      }
    };
    const direction = (s: Game) => {
      let x = 0;
      let y = 0;
      for (const k of s.held) {
        x += MOVE[k][0];
        y += MOVE[k][1];
      }
      if (x || y) return directionTo(x, y);
      if (s.held.size || !s.target) return -1;
      const dx = s.target.x - s.run.x;
      const dy = s.target.y - s.run.y;
      const near = s.run.stats.speed;
      return dx * dx + dy * dy <= near * near ? -1 : directionTo(dx, dy);
    };
    const loop = (now: number) => {
      id = requestAnimationFrame(loop);
      const s = g.current!;
      const { run } = s;
      const still = live.current.paused || s.sent || !!run.over;
      if (!still) rest = Math.min(rest + ((now - last) * SWEEP_HZ) / 1000, 5);
      last = now;
      while (!still && rest >= 1 && !run.over) {
        rest--;
        const dir = direction(s);
        s.keys += sweepKey(dir, s.pulse);
        stepSweep(run, dir, s.pulse);
        s.pulse = false;
        hear(run.events, now);
        run.events.length = 0;
      }
      if (run.over && !s.ended) {
        s.ended = now;
        rest = 1;
        s.fresh = [];
      }
      // Sauber: erst ordnen sich alle Cluster, dann kommt das Ergebnis
      const tidy = run.over === "won" ? Math.min(1, (now - s.ended) / TIDY_MS) : 0;
      if (run.over && (run.over !== "won" || tidy >= 1)) closeRef.current();
      c.setTransform(px, 0, 0, px, 0, 0);
      if (tidy) paintDisk(c, sector, files, tidy);
      else {
        c.drawImage(floor, 0, 0, SWEEP_W, SWEEP_H);
        paintRot(c, run, now);
      }
      s.sparks = s.sparks.filter((p) => now - p.born < p.life);
      s.flashes = s.flashes.filter((p) => now - p.born < 220);
      s.fresh = s.fresh.filter((p) => now - p.born < 500);
      paintRun(c, tidy ? { ...run, foes: [], bullets: [], drops: [], shots: [] } : run, Math.min(1, rest), now, s);
      const info = [Math.ceil(run.hp), run.left, Math.floor(run.bits), Math.ceil((run.max - run.t) / SWEEP_HZ), Math.ceil(run.pulse / SWEEP_HZ), run.lives, run.boss].join();
      if (info !== shown) {
        shown = info;
        draw();
      }
    };
    id = requestAnimationFrame(loop);
    const hide = () => document.hidden && setPaused(true);
    const blur = () => {
      g.current!.held.clear();
      setPaused(true);
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("blur", blur);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("blur", blur);
      // Fenster geschlossen: Was bis hier eingesammelt ist, zählt
      closeRef.current(true);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const key = (down: boolean) => (e: KeyboardEvent) => {
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const s = g.current!;
      const k = e.key.toLowerCase();
      if (k in MOVE) {
        if (down) {
          s.held.add(k);
          s.target = null;
        } else s.held.delete(k);
      } else if (k === " " && !s.sent && !live.current.paused) {
        if (down && !e.repeat) s.pulse = true;
      } else if (k === "p" && !s.sent) {
        if (down && !e.repeat) setPaused((x) => !x);
      } else return;
      e.preventDefault();
    };
    const [on, off] = [key(true), key(false)];
    window.addEventListener("keydown", on);
    window.addEventListener("keyup", off);
    return () => {
      window.removeEventListener("keydown", on);
      window.removeEventListener("keyup", off);
    };
  }, []);

  const point = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    g.current!.target = { x: ((e.clientX - r.left) / r.width) * SWEEP_W, y: ((e.clientY - r.top) / r.height) * SWEEP_H };
  };
  const { run } = g.current;
  const big = (n: number) => formatBig(n, i18n.language ?? "en");
  const boss = t(BOSS_NAMES[sweepDrive(sector) % SWEEP_DRIVES]);
  const clean = Math.floor((1 - run.left / run.first) * 100);
  return (
    <Stack gap={6}>
      <div className={classes.meters}>
        <div>
          <Text size="xs">{t("Integrity")}: {big(Math.ceil(run.hp))} / {big(run.stats.hp)}{run.lives > 0 && ` · ${t("Backup copy")} × ${run.lives}`}</Text>
          <Progress size="md" color={run.hp < run.stats.hp * 0.3 ? "red" : "blue"} value={(run.hp / run.stats.hp) * 100} aria-label={t("Integrity")} transitionDuration={0} />
        </div>
        <div>
          <Text size="xs">{run.boss === "here" ? t("Defeat the boss: {{name}}", { name: boss }) : t("{{n}} % clean", { n: clean })}</Text>
          <Progress size="md" color="green" value={clean} aria-label={t("Clean clusters")} transitionDuration={0} />
        </div>
        <Group gap={6} wrap="nowrap">
          <Badge variant="light" color="yellow" c="var(--mantine-color-text)" tt="none">🔸 {big(run.bits * run.stats.bits)}</Badge>
          <Badge variant="light" color="gray" tt="none">⏱ {Math.ceil((run.max - run.t) / SWEEP_HZ)} s</Badge>
        </Group>
      </div>
      <div className={classes.stage}>
        <canvas
          ref={canvas} role="img" aria-label={t("Sector {{n}}", { n: sectorLabel(sector) })} data-stage={result ? "over" : "run"}
          onPointerMove={point}
          onPointerDown={(e) => {
            point(e);
            if (e.pointerType === "mouse") g.current!.pulse = true;
          }}
          // Finger weg: stehen bleiben
          onPointerUp={(e) => e.pointerType !== "mouse" && (g.current!.target = null)}
          onContextMenu={(e) => e.preventDefault()}
        />
        {paused && !result && (
          <div className={classes.over}>
            <div>
              <Stack gap="xs">
                <Text fw={700}>{t("Paused")}</Text>
                <Button onClick={(e) => { e.currentTarget.blur(); setPaused(false); }}>{t("Continue")}</Button>
                <Button variant="default" onClick={() => close()}>{t("Stop mission and keep the data")}</Button>
              </Stack>
            </div>
          </div>
        )}
        {result && (
          <div className={classes.over}>
            <div role="status" data-result={result.over}>
              <Text fw={700} size="lg">
                {result.over === "won" ? (trial ? t("Trial passed: {{name}}", { name: t(TRIAL_INFO[trial - 1].name) }) : t("Sector {{n}} is clean!", { n: sectorLabel(sector) })) : result.over === "dead" ? t("The write head is broken") : result.over === "time" ? t("The time is up!") : t("Mission stopped")}
              </Text>
              <Text size="sm">+{big(result.bits)} 🔸 {t("data")}{result.cores > 0 && ` · +${result.cores} 💠 ${t(result.cores === 1 ? "Core" : "Cores")}`}</Text>
              {result.over !== "won" && <Text size="sm" c="dimmed">{t("{{n}} % clean", { n: clean })}. {t("You keep your data. Upgrade your nodes and try again.")}</Text>}
              <Group gap="xs" justify="center" mt="sm">
                {result.over === "won" && onNext && limit > run.t && <Button size="sm" loading={waiting} onClick={onNext}>{t("Next sector")}</Button>}
                <Button size="sm" variant={result.over === "won" ? "default" : "filled"} onClick={() => onClose("nodes")}>{t("Upgrade nodes")}</Button>
                {limit > run.t && !(result.over === "won" && onNext) && <Button size="sm" variant="default" loading={waiting} onClick={onAgain}>{t("Once more")}</Button>}
                <Button size="sm" variant="subtle" onClick={() => onClose("sectors")}>{t("To the sectors")}</Button>
              </Group>
            </div>
          </div>
        )}
      </div>
      {!result && (
        <Group justify="center" gap="xs">
          <Button size="xs" variant="default" leftSection={<IconPlayerPause size={16} />} onClick={(e) => { e.currentTarget.blur(); setPaused(!paused); }}>{paused ? t("Continue") : t("Pause")}</Button>
          {run.stats.pulse > 0 && (
            <Button size="xs" leftSection={<IconShieldBolt size={16} />} disabled={run.pulse > 0 || paused} onClick={(e) => { e.currentTarget.blur(); g.current!.pulse = true; }}>
              {t("Quarantine")}{run.pulse > 0 && ` (${Math.ceil(run.pulse / SWEEP_HZ)} s)`}
            </Button>
          )}
          {sweepBossSector(sector) && <Text size="xs" c="dimmed">{t("Boss")}: {boss}</Text>}
          <Text size="xs" c="dimmed" className={classes.keys}>{t("P: pause")}{run.stats.pulse > 0 && ` · ${t("Space bar or click: quarantine")}`}</Text>
        </Group>
      )}
    </Stack>
  );
}
