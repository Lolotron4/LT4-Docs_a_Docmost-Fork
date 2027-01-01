// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Seifenblasen": zielen mit Maus, Finger oder Pfeiltasten. Bahn und Folgen stehen mit dem Schuss fest
// (lib/arcade/bubbles), hier werden sie abgespielt.
import { useEffect, useRef, useState } from "react";
import { Button, Group, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { BUBBLE_MISSES, bubblePath, BUBBLE_R, BubbleResult, BUBBLE_ROW_H, BUBBLES_PX, BUBBLES_PY, BUBBLES_ROWS, BubblesRun, BUBBLE_START, BubbleStep, bubbleStep, bubbleXY } from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { boardPixels } from "../full-screen";
import { useQueue } from "../use-queue";
import { isTyping } from "../use-directions";
import { SeatChips } from "../parts";
import { playSound } from "../game-sound";
import classes from "../games.module.css";

const COLORS: [string, string, string][] = [["", "", ""], ["#fa5252", "#c92a2a", "●"], ["#339af0", "#1864ab", "▲"], ["#fcc419", "#e67700", "■"], ["#51cf66", "#2b8a3e", "◆"], ["#cc5de8", "#862e9c", "★"], ["#ff922b", "#d9480f", "✚"]];
type C = CanvasRenderingContext2D;
/** Pfad-Schritte je Sekunde */
const FLY = 210;

function bubble(c: C, x: number, y: number, color: number, r = BUBBLE_R - 0.5, alpha = 1) {
  const [light, dark, sign] = COLORS[color];
  if (!sign || r < 1) return;
  c.globalAlpha = alpha;
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.3, light);
  g.addColorStop(1, dark);
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
  c.fillStyle = "#ffffffd0";
  c.font = `700 ${r * 0.85}px sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(sign, x, y + 1);
  c.globalAlpha = 1;
}
const size = (c: HTMLCanvasElement) => {
  const px = boardPixels(BUBBLES_PY);
  if (c.width !== Math.round(BUBBLES_PX * px)) {
    c.width = Math.round(BUBBLES_PX * px);
    c.height = Math.round(BUBBLES_PY * px);
  }
  const g = c.getContext("2d")!;
  g.setTransform(px, 0, 0, px, 0, 0);
  return g;
};
function back(c: C) {
  const g = c.createLinearGradient(0, 0, 0, BUBBLES_PY);
  g.addColorStop(0, "#1b2a49");
  g.addColorStop(1, "#30477a");
  c.fillStyle = g;
  c.fillRect(0, 0, BUBBLES_PX, BUBBLES_PY);
  c.strokeStyle = "#ff8787";
  c.setLineDash([8, 8]);
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(0, BUBBLE_R * 2 + (BUBBLES_ROWS - 2) * BUBBLE_ROW_H + 2);
  c.lineTo(BUBBLES_PX, BUBBLE_R * 2 + (BUBBLES_ROWS - 2) * BUBBLE_ROW_H + 2);
  c.stroke();
  c.setLineDash([]);
}
const field = (c: C, r: BubblesRun) => r.rows.forEach((row, y) => row.forEach((v, x) => v && bubble(c, ...bubbleXY(r, x, y), v)));

function Mini({ run }: { run: BubblesRun }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = size(ref.current!);
    back(c);
    field(c, run);
  }, [run]);
  return <canvas ref={ref} className={classes.bubblesMini} aria-hidden />;
}

interface Anim {
  /** Aufprall schon zu hören */
  heard?: boolean;
  before: BubblesRun;
  r: BubbleResult;
  t0: number;
}
export function BubblesBoard({ view, game, seat, myTurn, busy, move, nameOf }: BoardProps) {
  const { t } = useTranslation();
  const own = seat === null ? null : view.seats[seat];
  const { run, play } = useQueue<BubblesRun, BubbleStep, BubbleResult>({
    view, run: own?.run ?? null, done: !!own?.done, busy, myTurn, send: (from, q) => move({ t: "go", from, q }), apply: (r, s) => bubbleStep(r, view.seed, view.level, view.fields, s),
  });
  const canvas = useRef<HTMLCanvasElement>(null);
  const aim = useRef({ angle: -Math.PI / 2, shown: false });
  const anim = useRef<Anim | null>(null);
  const [flying, setFlying] = useState(false);
  const live = useRef({ run, myTurn });
  live.current = { run, myTurn };
  const step = (): [number, number] => [Math.round(Math.cos(aim.current.angle) * 1000), Math.round(Math.sin(aim.current.angle) * 1000)];
  const shoot = () => {
    if (!run || run.over || anim.current || !myTurn) return;
    const before = structuredClone(run);
    const r = play(step());
    if (!r) return;
    anim.current = { before, r, t0: performance.now() };
    playSound("launch", 1.3, 0.7);
    setFlying(true);
  };
  const swap = () => !anim.current && play(null) && playSound("tick");
  const keys = useRef({ shoot, swap });
  keys.current = { shoot, swap };
  useEffect(() => {
    if (!myTurn) return;
    const down = (e: KeyboardEvent) => {
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const turn = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (turn) {
        aim.current = { shown: true, angle: Math.max(-Math.PI + 0.14, Math.min(-0.14, aim.current.angle + turn * (e.shiftKey ? 0.008 : 0.03))) };
      } else if (e.repeat) return;
      else if (e.key === "ArrowUp" || (e.key === " " && (e.target as HTMLElement)?.tagName !== "BUTTON")) keys.current.shoot();
      else if (e.key === "ArrowDown" || e.key.toLowerCase() === "x") keys.current.swap();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [myTurn]);
  useEffect(() => {
    if (!canvas.current) return;
    let id = 0;
    const loop = (time: number) => {
      id = requestAnimationFrame(loop);
      const { run: r, myTurn: on } = live.current;
      const el = canvas.current;
      if (!r || !el) return;
      const c = size(el);
      back(c);
      const a = anim.current;
      const [sx, sy] = BUBBLE_START;
      if (!a) {
        field(c, r);
        if (on && !r.over) {
          const p = bubblePath(r, ...step());
          if (p && aim.current.shown) {
            p.path.forEach(([x, y], i) => {
              if (i % 4 !== 2) return;
              c.fillStyle = "#ffffffa0";
              c.beginPath();
              c.arc(x, y, 2.4, 0, 7);
              c.fill();
            });
            const [gx, gy] = bubbleXY(r, p.x, p.y);
            c.strokeStyle = "#ffffff90";
            c.lineWidth = 2;
            c.beginPath();
            c.arc(gx, gy, BUBBLE_R - 2, 0, 7);
            c.stroke();
          }
          bubble(c, sx, sy, r.now);
          bubble(c, sx - 62, sy + 4, r.next, 13);
        }
        return;
      }
      const s = (time - a.t0) / 1000;
      const k = Math.floor(s * FLY);
      const last = a.r.path.length - 1;
      if (k < last) {
        field(c, a.before);
        bubble(c, ...a.r.path[Math.max(0, k)], a.r.color);
        bubble(c, sx - 62, sy + 4, a.before.next, 13);
        return;
      }
      const after = s - last / FLY;
      if (!a.heard) {
        a.heard = true;
        const n = a.r.popped.length + a.r.dropped.length;
        for (let i = 0; i < Math.min(n, 7); i++) window.setTimeout(() => playSound("pop", 0.9 + i * 0.12), i * 55);
        if (!n) playSound("stick");
      }
      const show = a.r.popped.length ? 0.45 + (a.r.dropped.length ? 0.35 : 0) : 0.06;
      // Übrig bleibt das alte Feld ohne die geplatzten
      const out = new Set([...a.r.popped, ...a.r.dropped].map(([x, y]) => `${Math.round(x)}:${Math.round(y)}`));
      a.before.rows.forEach((row, y) => row.forEach((v, x) => {
        const [px, py] = bubbleXY(a.before, x, y);
        if (v && !out.has(`${Math.round(px)}:${Math.round(py)}`)) bubble(c, px, py, v);
      }));
      if (!a.r.popped.length) bubble(c, ...a.r.at, a.r.color);
      for (const [x, y, v] of a.r.popped) bubble(c, x, y, v, BUBBLE_R * (1 + after * 1.2), Math.max(0, 1 - after * 3));
      for (const [x, y, v] of a.r.dropped) bubble(c, x, y + 900 * after * after, v, BUBBLE_R - 1, Math.max(0, 1 - after));
      if (after < show) return;
      anim.current = null;
      setFlying(false);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [!run]); // eslint-disable-line react-hooks/exhaustive-deps
  const point = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    const k = BUBBLES_PX / r.width;
    const [dx, dy] = [(e.clientX - r.left) * k - BUBBLE_START[0], (e.clientY - r.top) * k - BUBBLE_START[1]];
    if (dy > -8) return false;
    aim.current = { shown: true, angle: Math.max(-Math.PI + 0.14, Math.min(-0.14, Math.atan2(dy, dx))) };
    return true;
  };
  const others = game.seats.map((_, i) => i).filter((i) => i !== seat);
  return (
    <Stack gap="xs" align="center">
      {game.seats.length > 1 && <SeatChips game={game} turn={null} nameOf={nameOf} info={(i) => `${view.seats[i].run.score}${view.seats[i].done ? " ✓" : ""}`} />}
      {run && (
        <>
          <Group gap="lg" justify="center">
            <Text size="sm">{t("Points")}: <b>{run.score}</b></Text>
            {view.fields > 1 && <Text size="sm">{t("Field")}: <b>{Math.min(run.field + 1, view.fields)}/{view.fields}</b></Text>}
            <Text size="sm">{t("New row in")}: <b>{BUBBLE_MISSES - run.misses}</b></Text>
          </Group>
          <canvas
            ref={canvas} className={classes.bubbles} data-ready={(myTurn && !flying) || undefined} role="img" aria-label={t("Soap Bubbles")}
            onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons) && point(e)}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); point(e); }}
            onPointerUp={(e) => point(e) && shoot()}
          />
          {myTurn && !run.over && (
            <>
              <Button size="xs" variant="default" disabled={flying || run.now === run.next} onClick={swap}>{t("Swap bubbles")}</Button>
              <Text size="xs" c="dimmed" ta="center">{t("Aim and click. On a phone drag your finger and let go. With the keyboard: left and right aim, up shoots, down swaps.")}</Text>
            </>
          )}
          {myTurn && run.over && <Text fw={600}>{t("The result is coming …")}</Text>}
        </>
      )}
      {others.length > 0 && (
        <Group justify="center" gap="md">{others.map((i) => <Stack key={i} gap={2} align="center"><Text size="xs">{nameOf(i)}</Text><Mini run={view.seats[i].run} /></Stack>)}</Group>
      )}
    </Stack>
  );
}
