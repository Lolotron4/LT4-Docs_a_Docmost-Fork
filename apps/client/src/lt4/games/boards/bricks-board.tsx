// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Steinbrecher": rechnet mit lib/arcade/bricks und schickt alle paar Sekunden die Eingaben zum Nachspielen.
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { Button, Group, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  BRICK_H, BRICK_W, bricksActive, BRICKS_BALL_R, BRICKS_COLS, BRICKS_H, BRICKS_HZ, bricksInput, BRICKS_LEVELS, BRICKS_MAX_TICKS, BRICKS_TOP, BRICKS_W, BricksRun,
  copyBricks, PADDLE_Y, paddleWidth, readBricksInput, stepBricks,
} from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { boardPixels } from "../full-screen";
import { SeatChips } from "../parts";
import { playSound } from "../game-sound";
import classes from "../games.module.css";

const COLORS = ["#f03e3e", "#f76707", "#f59f00", "#74b816", "#0ca678", "#1c7ed6", "#4263eb", "#7048e8", "#ae3ec9", "#d6336c", "#1098ad", "#f76707"];
const EXTRAS: Record<string, [string, string, string]> = {
  W: ["↔", "#2b8a3e", "Wider paddle"], M: ["⁂", "#1971c2", "Three balls"], S: ["🐢", "#0b7285", "Slower ball"], F: ["🔥", "#d9480f", "Ball goes through bricks"],
  L: ["♥", "#c2255c", "Extra life"], Z: ["⚡", "#5f3dc4", "Laser"], N: ["↮", "#495057", "Narrower paddle"],
};
const SEND_MS = 4000;
type C = CanvasRenderingContext2D;
interface Bit { x: number; y: number; vx: number; vy: number; age: number; color: string }

/** Kleine Übersicht der Steine anderer Personen */
function Mini({ cells }: { cells: string }) {
  return (
    <svg viewBox="0 0 100 60" className={classes.bricksMini} aria-hidden>
      <rect width={100} height={60} rx={4} fill="#1a1b2e" />
      {[...cells].map((v, i) => v !== "0" && <rect key={i} x={(i % BRICKS_COLS) * 10 + 0.5} y={Math.floor(i / BRICKS_COLS) * 5 + 0.5} width={9} height={4} fill={v === "9" ? "#868e96" : COLORS[Math.floor(i / BRICKS_COLS)]} />)}
    </svg>
  );
}

export function BricksBoard(p: BoardProps) {
  const { view, game, seat, myTurn, nameOf } = p;
  const { t } = useTranslation();
  const others = game.seats.map((_, i) => i).filter((i) => i !== seat);
  return (
    <Stack gap="xs">
      {game.seats.length > 1 && <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `${view.seats[i].score}${view.seats[i].done ? " ✓" : ""}`} />}
      {myTurn ? <Play {...p} /> : view.run && <Text ta="center" fw={700}>{t("{{n}} points, level {{m}}", { n: view.run.score, m: view.run.level + 1 })}</Text>}
      {others.length > 0 && (
        <Group justify="center" gap="sm">
          {others.map((i) => (
            <Stack key={i} gap={2} align="center">
              <Text size="xs">{nameOf(i)} · {t("Game level")} {view.seats[i].level + 1} {view.seats[i].endless ? "" : ` · ♥ ${view.seats[i].lives}`}</Text>
              <Mini cells={view.seats[i].cells} />
            </Stack>
          ))}
        </Group>
      )}
    </Stack>
  );
}

function Play({ view, busy, move }: BoardProps) {
  const { t } = useTranslation();
  const [, draw] = useReducer((x: number) => x + 1, 0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [paused, setPaused] = useState(false);
  const g = useRef<{ r: BricksRun; keys: string; base: number; sent: number; target: number; fire: boolean; held: Record<string, boolean>; bits: Bit[] } | null>(null);
  if (!g.current) {
    const r = copyBricks(view.run);
    g.current = { r, keys: "", base: r.tick, sent: 0, target: r.px, fire: false, held: {}, bits: [] };
  }
  const live = useRef({ busy, move, tick: view.run.tick, paused });
  live.current = { busy, move, tick: view.run.tick, paused };
  /** Alles ab dem Schritt schicken, den der Server schon hat */
  const send = useCallback(() => {
    const s = g.current!;
    const from = live.current.tick;
    const keys = s.keys.slice((from - s.base) * 2, (from - s.base + BRICKS_MAX_TICKS) * 2);
    if (!keys) return;
    s.sent = performance.now();
    live.current.move({ t: "run", from, keys });
  }, []);

  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    const px = boardPixels(BRICKS_H, (window.devicePixelRatio || 1) * 1.5, 2.5);
    el.width = BRICKS_W * px;
    el.height = BRICKS_H * px;
    let id = 0;
    let last = performance.now();
    let rest = 0;
    let shown = "";
    const loop = (now: number) => {
      id = requestAnimationFrame(loop);
      const s = g.current!;
      rest = Math.min(rest + (now - last) * (BRICKS_HZ / 1000), 6);
      last = now;
      while (rest >= 1) {
        rest--;
        if (live.current.paused || s.r.over) continue;
        if (s.held.left) s.target = Math.max(0, Math.min(s.target, s.r.px) - 8);
        if (s.held.right) s.target = Math.min(BRICKS_W, Math.max(s.target, s.r.px) + 8);
        const key = bricksInput(s.target, s.fire);
        const m = readBricksInput(key, 0)!;
        // Klebt der Ball noch und bewegt sich nichts, vergeht auch keine Zeit
        const half = paddleWidth(s.r) / 2;
        if (s.r.held && !m.fire && Math.abs(Math.max(half, Math.min(BRICKS_W - half, m.target)) - s.r.px) < 0.01) continue;
        s.fire = false;
        s.keys += key;
        const { cells, level, lives } = s.r;
        const before = [...cells];
        const was = { held: s.r.held, down: s.r.balls.some((b) => b.vy > 0 && b.y > PADDLE_Y - 40), shots: s.r.shots.length, until: JSON.stringify(s.r.until) };
        stepBricks(s.r, m.target, m.fire);
        // Im Endlos-Modus gibt es keine Leben: Da klebt nach einem verlorenen Ball wieder einer am Schläger
        const lost = !!s.r.endless && s.r.held && !was.held && s.r.level === level;
        if (s.r.level !== level) playSound("done");
        else if (s.r.lives < lives || lost) playSound("hurt");
        else {
          const hit = before.findIndex((v, i) => v !== s.r.cells[i]);
          if (hit >= 0) playSound(before.some((v, i) => v === 8 && !s.r.cells[i]) ? "boom" : "brick", 1.5 - Math.floor(hit / BRICKS_COLS) * 0.06);
          if (JSON.stringify(s.r.until) !== was.until || s.r.lives > lives) playSound("powerup");
          if (was.held && !s.r.held) playSound("launch");
          else if (was.down && s.r.balls.some((b) => b.vy < 0 && b.y > PADDLE_Y - 40)) playSound("bounce");
          if (s.r.shots.length > was.shots) playSound("shot");
        }
        if (s.r.level === level) {
          before.forEach((v, i) => {
            if (!v || s.r.cells[i] === v || s.bits.length > 150) return;
            for (let k = 0; k < (s.r.cells[i] ? 3 : 8); k++) {
              s.bits.push({
                x: ((i % BRICKS_COLS) + Math.random()) * BRICK_W, y: BRICKS_TOP + (Math.floor(i / BRICKS_COLS) + Math.random()) * BRICK_H,
                vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 2, age: 0, color: v === 8 ? "#ffd43b" : COLORS[Math.floor(i / BRICKS_COLS)],
              });
            }
          });
        }
        if (s.r.over || s.r.level !== level || s.r.lives !== lives || lost) send();
      }
      s.bits = s.bits.filter((b) => (b.age += 1) < 40);
      s.bits.forEach((b) => { b.x += b.vx; b.y += b.vy; b.vy += 0.12; });
      c.setTransform(px, 0, 0, px, 0, 0);
      paint(c, s.r, s.bits);
      const info = `${s.r.score}|${s.r.lives}|${s.r.level}|${s.r.held}|${s.r.over}|${Object.keys(EXTRAS).filter((k) => bricksActive(s.r, k))}`;
      if (info !== shown) {
        shown = info;
        draw();
      }
    };
    id = requestAnimationFrame(loop);
    const timer = window.setInterval(() => {
      const s = g.current!;
      const open = s.base + s.keys.length / 2 - live.current.tick;
      if (!live.current.busy && open > 0 && (performance.now() - s.sent > SEND_MS || s.r.over || open > BRICKS_MAX_TICKS)) send();
    }, 500);
    const hide = () => document.hidden && setPaused(true);
    document.addEventListener("visibilitychange", hide);
    return () => {
      cancelAnimationFrame(id);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", hide);
      if (!g.current!.r.over) send();
    };
  }, [send]);

  useEffect(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    const key = (down: boolean) => (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test((e.target as HTMLElement)?.tagName ?? "")) return;
      const k = e.key.toLowerCase();
      const s = g.current!;
      const side = k === "arrowleft" || k === "a" ? "left" : k === "arrowright" || k === "d" ? "right" : null;
      if (side) s.held[side] = down;
      else if (k === " " || k === "arrowup") s.fire = s.fire || (down && !e.repeat);
      else if (k === "p") {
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

  const { r } = g.current;
  const aim = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    g.current!.target = Math.max(0, Math.min(BRICKS_W, ((e.clientX - box.left) / box.width) * BRICKS_W));
  };
  const active = Object.keys(EXTRAS).filter((k) => bricksActive(r, k));
  return (
    <Stack gap="xs" align="center">
      <Group gap="lg" justify="center">
        <Text size="sm">{t("Points")}: <b>{r.score}</b></Text>
        <Text size="sm">{t("Game level")}: <b>{r.level + 1}{r.endless ? "" : `/${BRICKS_LEVELS.length}`}</b></Text>
        <Text size="sm" c="pink" fw={700} aria-label={t("Lives")}>♥ {r.endless ? "∞" : r.lives}</Text>
        <Button size="compact-sm" variant="default" onClick={(e) => { e.currentTarget.blur(); setPaused((x) => !x); }}>{paused ? t("Continue") : t("Pause")}</Button>
      </Group>
      <div className={classes.bricksWrap}>
        <canvas
          ref={canvas} className={classes.bricks} role="img" aria-label={t("Brick Breaker")}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            aim(e);
            // Am Handy erst zielen, dann loslassen
            if (e.pointerType === "mouse") g.current!.fire = true;
          }}
          onPointerMove={aim}
          onPointerUp={(e) => { if (e.pointerType !== "mouse") g.current!.fire = true; }}
        />
        {(paused || (r.held && !r.over)) && (
          <Text className={classes.bricksHint} fw={700} c="#fff" ta="center">
            {paused ? t("Paused game") : t("Click, release your finger or press the space bar to launch the ball")}
          </Text>
        )}
      </div>
      <Text size="xs" c="dimmed" mih={18}>{active.map((k) => `${EXTRAS[k][0]} ${t(EXTRAS[k][2])}`).join(" · ")}</Text>
    </Stack>
  );
}

function paint(c: C, r: BricksRun, bits: Bit[]) {
  const sky = c.createLinearGradient(0, 0, 0, BRICKS_H);
  sky.addColorStop(0, "#1a1b3a");
  sky.addColorStop(1, "#0b0c1a");
  c.fillStyle = sky;
  c.fillRect(0, 0, BRICKS_W, BRICKS_H);
  c.fillStyle = "#ffffff18";
  for (let i = 0; i < 40; i++) c.fillRect((i * 97) % BRICKS_W, (i * 61) % BRICKS_H, 1.5, 1.5);
  r.cells.forEach((v, i) => {
    if (!v) return;
    const x = (i % BRICKS_COLS) * BRICK_W + 1;
    const row = Math.floor(i / BRICKS_COLS);
    const y = BRICKS_TOP + row * BRICK_H + 1;
    c.fillStyle = v === 9 ? "#868e96" : v === 8 ? "#ffd43b" : COLORS[row];
    c.beginPath();
    c.roundRect(x, y, BRICK_W - 2, BRICK_H - 2, 4);
    c.fill();
    c.fillStyle = "#ffffff40";
    c.fillRect(x + 4, y + 2, BRICK_W - 10, 3);
    c.fillStyle = v === 8 ? "#212529" : "#fff";
    if (v === 8 || v === 2 || v === 3) {
      // Zahl der Treffer als Punkte, Sprengstein mit Stern; nicht nur über die Farbe erkennbar
      c.font = "700 11px sans-serif";
      c.textAlign = "center";
      c.fillText(v === 8 ? "✸" : v === 3 ? "● ●" : "●", x + BRICK_W / 2 - 1, y + 13);
    } else if (v === 9) {
      c.strokeStyle = "#495057";
      c.lineWidth = 1.5;
      c.strokeRect(x + 4, y + 4, BRICK_W - 10, BRICK_H - 10);
    }
  });
  for (const b of bits) {
    c.globalAlpha = 1 - b.age / 40;
    c.fillStyle = b.color;
    c.fillRect(b.x - 2, b.y - 2, 4, 4);
  }
  c.globalAlpha = 1;
  c.fillStyle = "#ff8787";
  r.shots.forEach((s) => c.fillRect(s.x - 1.5, s.y - 8, 3, 12));
  for (const d of r.drops) {
    const [sign, color] = EXTRAS[d.k];
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(d.x - 14, d.y - 9, 28, 18, 9);
    c.fill();
    c.strokeStyle = "#fff";
    c.lineWidth = 1.5;
    c.stroke();
    c.fillStyle = "#fff";
    c.font = "700 13px sans-serif";
    c.textAlign = "center";
    c.fillText(sign, d.x, d.y + 5);
  }
  const w = paddleWidth(r);
  const laser = bricksActive(r, "Z");
  c.fillStyle = laser ? "#9775fa" : "#74c0fc";
  c.beginPath();
  c.roundRect(r.px - w / 2, PADDLE_Y, w, 12, 6);
  c.fill();
  c.fillStyle = "#ffffff70";
  c.fillRect(r.px - w / 2 + 8, PADDLE_Y + 2, w - 16, 3);
  const fire = bricksActive(r, "F");
  for (const b of r.balls) {
    if (fire) {
      c.fillStyle = "#ff922b66";
      c.beginPath();
      c.arc(b.x - b.vx, b.y - b.vy, BRICKS_BALL_R + 4, 0, 7);
      c.fill();
    }
    c.fillStyle = fire ? "#ff922b" : "#fff";
    c.beginPath();
    c.arc(b.x, b.y, BRICKS_BALL_R, 0, 7);
    c.fill();
  }
}
