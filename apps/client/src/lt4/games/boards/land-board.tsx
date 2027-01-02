// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Grenzgänger": alle gleichzeitig auf einem Feld, Schritte rechnet lib/arcade/land.
import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { ActionIcon, Badge, Group, Stack, Text } from "@mantine/core";
import { IconArrowDown, IconArrowLeft, IconArrowRight, IconArrowUp } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { copyLand, LAND_H, LAND_W, landCounts, landOver, landPercent, landTicks, landTime, LandTurn, LandWorld, runLand } from "@docmost/editor-ext";
import { BoardProps } from "../board-types";
import { boardPixels } from "../full-screen";
import { SEAT_COLORS } from "../catalog";
import { formatClock, PauseBar, ReadyScreen, SeatDot } from "../parts";
import { useDirections } from "../use-directions";
import { useLiveWorld } from "../use-live-world";
import { playSound } from "../game-sound";
import classes from "../games.module.css";

const S = 20;
type C = CanvasRenderingContext2D;
const xy = (p: number): [number, number] => [(p % LAND_W) * S, Math.floor(p / LAND_W) * S];

function paint(c: C, w: LandWorld, before: LandWorld, part: number, ms: number, seat: number | null, name: (i: number) => string) {
  c.fillStyle = "#e9ecef";
  c.fillRect(0, 0, LAND_W * S, LAND_H * S);
  c.fillStyle = "#dee2e6";
  for (let y = 0; y < LAND_H; y++) for (let x = y % 2; x < LAND_W; x += 2) c.fillRect(x * S, y * S, S, S);
  w.own.forEach((o, p) => {
    if (!o) return;
    const [x, y] = xy(p);
    c.fillStyle = SEAT_COLORS[o - 1];
    c.globalAlpha = 0.72;
    c.fillRect(x, y, S, S);
    c.globalAlpha = 1;
    // Kante, wo das Gebiet endet
    c.fillStyle = "#0004";
    if (w.own[p + LAND_W] !== o) c.fillRect(x, y + S - 3, S, 3);
  });
  w.runners.forEach((r, i) => {
    if (!r.alive) return;
    c.fillStyle = SEAT_COLORS[i];
    c.globalAlpha = 0.4;
    for (const p of r.trail) c.fillRect(...xy(p), S, S);
    c.globalAlpha = 1;
  });
  w.runners.forEach((r, i) => {
    if (!r.alive) return;
    const q = before.runners[i];
    const [ax, ay] = xy(q.alive ? q.p : r.p);
    const [bx, by] = xy(r.p);
    const near = Math.abs(ax - bx) + Math.abs(ay - by) <= S;
    const f = near ? part : 1;
    const [x, y] = [ax + (bx - ax) * f + S / 2, ay + (by - ay) * f + S / 2];
    c.fillStyle = SEAT_COLORS[i];
    c.strokeStyle = i === seat ? "#212529" : "#fff";
    c.lineWidth = i === seat ? 3 : 2;
    c.beginPath();
    c.roundRect(x - 12, y - 14, 24, 24, 6);
    c.fill();
    c.stroke();
    c.fillStyle = "#fff";
    for (const d of [-5, 5]) {
      c.beginPath();
      c.arc(x + d, y - 4, 3.4, 0, 7);
      c.fill();
    }
    c.font = "700 13px sans-serif";
    c.textAlign = "center";
    c.lineWidth = 3;
    c.strokeStyle = "#000b";
    const [tx, ty] = [Math.max(44, Math.min(LAND_W * S - 44, x)), y < 34 ? y + 28 : y - 20];
    c.strokeText(name(i), tx, ty);
    c.fillText(name(i), tx, ty);
  });
  if (ms < 0) {
    c.fillStyle = "#0006";
    c.fillRect(0, 0, LAND_W * S, LAND_H * S);
    c.fillStyle = "#fff";
    c.font = "800 110px sans-serif";
    c.textAlign = "center";
    c.fillText(String(Math.ceil(-ms / 1000)), (LAND_W * S) / 2, (LAND_H * S) / 2 + 36);
  }
}

export function LandBoard(p: BoardProps) {
  const { view, game, nameOf } = p;
  const { t } = useTranslation();
  const name = useCallback((i: number) => (i < game.seats.length ? nameOf(i) : t("Computer {{n}}", { n: i - game.seats.length + 1 })), [game, nameOf, t]);
  if (!view.base) {
    return <ReadyScreen {...p}>{t("Leave your area, walk around new land and come back. Whoever crosses your trail before that throws you out. Steer with the arrow keys, W A S D or by swiping.")}</ReadyScreen>;
  }
  return (
    <Stack gap="xs">
      {view.rounds > 1 && <Text ta="center" size="sm">{t("Round {{n}} of {{m}}", { n: Math.min(view.round + (view.pause || game.status !== "running" ? 0 : 1), view.rounds), m: view.rounds })} · {game.seats.map((_, i) => `${nameOf(i)}: ${view.score[i]}`).join(" · ")}</Text>}
      {view.pause && <PauseBar {...p}><Text fw={600}>{t("This round")}: {view.prev.map((x: number, i: number) => `${nameOf(i)} ${x} %`).join(" · ")}</Text></PauseBar>}
      <Arena key={view.start} {...p} name={name} />
    </Stack>
  );
}
function Arena(p: BoardProps & { name: (i: number) => string }) {
  const { seat, name, view } = p;
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useLiveWorld<LandWorld, LandTurn>(p, { copy: copyLand, run: runLand, over: landOver, ticks: (w, ms) => landTicks(w.speed, ms), time: (w, tick) => landTime(w.speed, tick) });
  const [info, setInfo] = useState<{ cells: number[]; left: number; out: boolean }>({ cells: landCounts(view.base), left: 0, out: false });
  const text = useRef(name);
  text.current = name;
  const { advance, isRunning, world, own, push } = live;
  useEffect(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    const el = canvas.current!;
    const px = boardPixels(LAND_H * S);
    el.width = LAND_W * S * px;
    el.height = LAND_H * S * px;
    const c = el.getContext("2d")!;
    let id = 0;
    let shown = "";
    let seen: { tick: number; cells: number; alive: boolean; kills: number } | null = null;
    const loop = () => {
      id = requestAnimationFrame(loop);
      const { w, before, ms, part } = advance();
      c.setTransform(px, 0, 0, px, 0, 0);
      paint(c, w, before, part, ms, seat, text.current);
      const left = Math.ceil((landTime(w.speed, w.end) - Math.max(0, ms)) / 1000);
      const next = { cells: landCounts(w), left, out: seat !== null && !w.runners[seat].alive };
      if (JSON.stringify(next) !== shown) setInfo(next);
      shown = JSON.stringify(next);
      if (seat !== null && w.tick > (seen?.tick ?? -1)) {
        const { alive, kills } = w.runners[seat];
        const cells = next.cells[seat];
        if (seen?.alive && !alive) playSound("crash");
        else if (seen && kills > seen.kills) playSound("take");
        else if (seen?.alive && cells > seen.cells) playSound("claim");
        seen = { tick: w.tick, cells, alive, kills };
      }
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [advance, seat]);
  const turn = (d: number) => {
    const w = world.current;
    if (seat === null || !isRunning() || !w.runners[seat].alive) return;
    // Zwei schnelle Tastendrücke gelten nacheinander in zwei Schritten
    const last = own.current.filter((o) => o.k >= w.tick).sort((a, b) => b.k - a.k)[0];
    const r = w.runners[seat];
    const heading = last ? last.d : r.d;
    if (heading === d || (heading >= 0 && (heading + 2) % 4 === d && (last || r.trail.length > 0))) return;
    const later = last ? last.k + 1 - w.tick : 0;
    if (later <= 2) push({ d }, later);
  };
  const playing = p.game.status === "running" && !view.pause && seat !== null && !view.gone[seat];
  const swipe = useDirections(playing, turn);
  const button = (label: string, icon: ReactNode, d: number) => (
    <ActionIcon size={54} variant="default" radius="md" aria-label={label} onPointerDown={(e) => { e.preventDefault(); turn(d); }}>{icon}</ActionIcon>
  );
  const order = info.cells.map((n, i) => ({ n, i })).sort((a, b) => b.n - a.n);
  return (
    <Stack gap="xs" align="center">
      <Group gap={6} justify="center">
        {playing && <Badge size="lg" variant="filled" color={info.left < 11 ? "red" : "dark"}>{formatClock(info.left * 1000)}</Badge>}
        {order.map(({ n, i }) => <Badge key={i} size="lg" variant="light" color="gray" tt="none" leftSection={<SeatDot seat={i} />}>{name(i)} {landPercent(n)} %</Badge>)}
      </Group>
      <canvas ref={canvas} className={classes.land} role="img" aria-label={t("Border Runner")} {...swipe} />
      {playing && <Text size="sm" fw={600} mih={22} aria-live="polite">{info.out ? t("You were thrown out. You will be back in a moment.") : ""}</Text>}
      {playing && (
        <Group gap="xs" justify="center" className={classes.touch}>
          {button(t("Left"), <IconArrowLeft />, 3)}
          {button(t("Up"), <IconArrowUp />, 0)}
          {button(t("Down"), <IconArrowDown />, 2)}
          {button(t("Right"), <IconArrowRight />, 1)}
        </Group>
      )}
    </Stack>
  );
}
